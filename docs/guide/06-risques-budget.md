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

Les risques se suivent dans la rubrique **RAID** du projet, section **Risques** (un seul lieu pour les risques) :

- **Nouvel élément : Risque** : titre, **Probabilité**, **Impact** (listes définies par la méthode), stratégie de
  traitement ;
- la **matrice** probabilité × impact et la liste de la section montrent les mêmes risques ; chaque niveau est écrit et
  coloré ; un clic sur une référence ouvre la fiche ;
- un risque incomplet apparaît parmi les « non cotés » ;
- l’explication du calcul (score, seuils) est affichée.

![Registre et matrice](images/e01-risques-matrice.webp)

Un risque clos (dans la méthode d’exemple : transition **Clore**, commentaire obligatoire) sort de la sélection par
défaut (« Ouverts ») ; le champ **Sélection** « Tous les états (y compris terminés et annulés) »
le montre. Le niveau de risque peut aussi figurer en colonne dans une liste ou sur les cartes d’un Kanban.

![Niveau de risque dans une liste](images/ec09-liste-niveau.webp)

## RAID : risques, actions, problèmes, décisions

La rubrique **RAID** d’un projet (famille « Gouverner » du menu du projet) montre en un seul endroit les **risques**, les **problèmes**, les
**décisions** et les **actions**. Il apparaît si la méthode a un type de risque, d’action ou de décision, ou un réglage
RAID.

- **Sélection** : « Ouverts (à faire et en cours) » par défaut, ou « Tous les états » ; chaque section donne son nombre
  (par exemple « 3 sur 4 » : trois ouverts sur quatre).
- **Tri** : par date (les éléments sans date à la fin) ou par référence.
- Chaque élément n’apparaît qu’une fois : un type de risque reste dans « Risques », même s’il est aussi une action.
- Colonnes : référence (un clic ouvre la fiche), titre, type, état, personne en charge, date. Pour les risques, s’y
  ajoutent la **probabilité**, l’**impact**, la **criticité**, le **niveau** et les champs de traitement du registre. Un compte qui ne peut pas lire le registre des risques
  voit les risques sans criticité ni niveau, avec une phrase qui le dit.

**Traitement.** La colonne **Traitement** relie risques, actions et problèmes : pour un risque, ses actions et ses
problèmes reliés ; pour une action, le risque qu’elle traite ; pour un problème, le risque d’origine. **Créer une action
de traitement** crée une action reliée au risque, avec son titre et ses mesures repris dans la description (la personne
en charge et l’échéance se choisissent dans la fiche). **Le risque s’est réalisé** crée un problème relié, avec le titre,
la description et les mesures du risque ; le risque garde son état : passez-le vous-même à l’état voulu (la page le
rappelle). **Annuler** met l’élément créé à la corbeille et retire le lien, sauf s’il a été modifié depuis ; si le lien
n’a pas pu être posé, **Relier à nouveau** le pose sans recréer l’élément. Ces boutons n’apparaissent que si votre compte
peut créer des éléments et des liens, sur un projet qui n’est ni clôturé ni archivé ; un compte qui ne lit pas les liens
voit une phrase à la place de la colonne.

**Problèmes.** Une méthode n’a pas de type « problème » d’office. Dans le Studio, onglet **Types d’éléments**, le cadre
**Module RAID** permet :

- de cocher les types qui sont des **problèmes** (un type de risque ou de décision ne peut pas l’être) ;
- d’**Ajouter un registre des problèmes (exemple à valider)** : un type « Problème » (description, personne en charge,
  échéance, résolution ; statuts Ouvert, En cours, Résolu, Annulé) est ajouté au brouillon. Si un type ou des statuts
  de même clé existent déjà, rien n’est remplacé et un message le dit. Rien n’est enregistré avant **Enregistrer le
  brouillon**.

**Revue des risques.** Dans le même cadre du Studio, **Revue des risques** se règle pour un type de risque déjà
configuré dans le module Risques : champ de la **prochaine revue** (date), de la **dernière revue** (date, facultatif),
**probabilité et impact résiduels** (listes avec les mêmes options, dans le même ordre, que la probabilité et l’impact ;
sinon un message le dit) et un **écart proposé** en jours pour la prochaine revue, que la personne peut toujours changer.

Dans l’onglet RAID, sous les risques, **Revues des risques** donne le nombre de revues en retard, à faire et à
planifier :

- **En retard** : la date de la prochaine revue est passée ;
- **À faire** : aujourd’hui ou dans les 3 prochains jours de travail, comptés comme dans le centre « Rappels », avec les
  jours de travail de la personne en charge, sinon ceux de l’équipe (la ligne le précise) ; si aucun calendrier ne se
  lit, l’écart est compté en jours du calendrier et une phrase le dit ;
- **À planifier** : aucune date de prochaine revue.

La colonne **Résiduel** donne la criticité et le niveau résiduels, calculés par la même règle que le registre ; « non
coté » si une valeur manque, « non coté (criticité saisie, sans formule) » si la criticité de la méthode est saisie à la
main. **Marquer revu** demande la date de la prochaine revue (proposée d’après l’écart réglé) et enregistre, en une seule
modification de l’élément visible dans son historique, la date du jour comme dernière revue. Le bouton n’apparaît que si
votre compte peut modifier les éléments du projet.

**Dans le centre « Rappels ».** Les revues **en retard** et **à faire** figurent aussi dans le centre « Rappels », dans
le groupe **Échéances des modules**, placé après les autres groupes (« Revue du risque : » suivi du titre du risque).
Elles sont comptées avec les mêmes jours de travail que les autres rappels. Un risque déjà rappelé dans un autre groupe
(par exemple « Échéances proches » pour son échéance de traitement) n’y est pas répété ; une revue à planifier (sans
date) reste seulement dans l’onglet RAID. La notification de bureau compte aussi ce groupe, par un nombre seulement
(par exemple « 2 échéances de modules »), jamais par le titre d’un risque. Sans le droit de lire le registre des risques
dans un projet, les revues de ce projet ne figurent ni dans le centre « Rappels » ni dans la notification, comme dans
l’onglet RAID.

**Décisions.** Dans le même cadre du Studio, **Décisions : champ du « pourquoi »** désigne, pour un type de décision,
le champ texte qui en donne la raison. L’onglet RAID affiche alors ce champ et signale une décision sans « pourquoi »
(« « Pourquoi » manquant ») quand elle est **ouverte ou prise** ; une décision **abandonnée** n’est pas signalée. Le nombre
annoncé en tête de section ne compte que les décisions affichées (choisissez « Tous les états » pour voir les autres). La colonne **Réunion** montre la réunion où la décision a
été prise : le lien est posé d’office quand une décision naît d’une réunion ; **Lier à une réunion** propose les
réunions du projet, **Délier** retire le lien. Chaque lien posé ou retiré figure au Journal (« décision prise en
réunion »). Ces boutons n’apparaissent que si votre compte peut créer ou retirer des liens dans le projet ; un compte qui
ne lit pas les liens ne voit pas la colonne, et une phrase le dit.

Un réglage invalide est signalé dans ce cadre et empêche la publication, comme pour les risques. Sans réglage, l’onglet
RAID fonctionne sans section « Problèmes » et le dit. Les méthodes fournies n’ont pas encore ce réglage (exemple en
attente de validation).

## Budget

Onglet **Budget** : **Nouvel élément : Ligne budgétaire** (objet de la dépense, catégorie, montants prévu, commandé,
payé). L’onglet affiche les totaux avec **leur règle de calcul**, les écarts, les alertes (dépassement, seuil
d’alerte de la méthode, enveloppe de la fiche projet, **dépassement du payé au-delà du commandé** tant qu’il n’est pas
traité) et les ventilations. Une ligne annulée est exclue des totaux, et c’est écrit.

Pour retrouver **pourquoi** le budget a bougé, la rubrique **Impacts et fins réelles** montre le bloc **Écarts au budget et décisions** :
montants de la première référence et d’aujourd’hui, part due aux décisions posées depuis (hausses approuvées reportées, prévus baissés par
une économie), et chaque demande approuvée avec l’effet posé : une économie approuvée reste « à constater plus tard » tant qu’aucun effet
n’est choisi ; libérée, elle a baissé l’enveloppe, et le prévu d’une ligne si la case a été cochée ; réaffectée, elle a déplacé du prévu
d’une ligne vers une autre, sans changer le total (sans le droit de lire tout le budget, aucun montant n’est montré).

![Budget](images/e03-budget.webp)

### Graphiques du budget

Sous les alertes, un graphique en barres montre le prévu, le commandé et le payé **par catégorie** (par état si les
lignes n’ont pas de catégorie), avec l’enveloppe de la fiche projet en trait pointillé quand elle est saisie ; seules
les mesures configurées par la méthode y figurent et ce sont les totaux de l’onglet, sans autre calcul (une ligne
annulée reste exclue). L’encart **Budget** du tableau de bord montre les mêmes totaux et l’enveloppe en petites barres,
sous la liste des montants, qui reste. Les tableaux ne changent pas : le graphique s’ajoute. **Voir les données du
graphique** ouvre un tableau des mêmes valeurs ; un lecteur d’écran lit une phrase de synthèse en français (« Budget
par catégorie : 2 catégories. Matériel : … ; dépassement. »). Les barres portent aussi des motifs, pour ne pas dépendre
de la couleur seule. Le graphique suit le thème clair ou sombre sans recharger ; à l’impression, il garde une largeur
fixe et le tableau des données est imprimé ouvert. Si le graphique ne peut pas s’afficher, un message le dit et le
tableau des données reste. Intégré et vérifié sur le produit assemblé (Linux, vérification complète du 2026-11-19) ; essayé par le chantier
(e2e `bao-6-graphiques.spec.ts`) ; Windows non vérifié.

### Prévision du budget

Sous les totaux, la section **Prévision** donne, avec leur règle écrite :

- le **coût final estimé**, montant attendu à la fin. Pour chaque ligne : la valeur que vous avez **saisie** (champ
  « Coût final estimé saisi »), sinon le montant **commandé** s’il est supérieur à 0, sinon le **montant du devis**,
  sinon le montant **prévu** ; et **jamais moins que le payé**. Exemples : prévu 10 000 €, rien d’autre → 10 000 € ;
  devis de 9 000 € reçu, rien de commandé → 9 000 € ; commandé 6 000 €, dont 3 000 € payés → 6 000 € ; commandé
  6 000 €, payé 6 500 € → 6 500 €. Si vous tapez 6 000 € alors que 6 500 € sont payés, l’outil garde 6 500 € et la ligne
  dit « valeur saisie relevée au payé ». Une ligne sans aucun montant compte 0 et c’est écrit ;
- le **reste à commander** (prévu − commandé) et le **reste à payer** (commandé − payé), ligne par ligne, ramenés à 0
  quand ils seraient négatifs : le dépassement d’une ligne ne se compense jamais avec la marge d’une autre (une ligne
  commandée 700 € pour 500 € prévus et une ligne commandée 600 € pour 1 000 € prévus laissent 400 € à commander, pas
  200 €). Le **reste à faire** du budget est le reste à commander ;
- l’**écart au coût final estimé** (prévu − coût final estimé ; négatif : dépassement attendu).

Le montant **commandé comprend le payé** : une commande de 6 000 € dont 3 000 € sont payés s’écrit commandé 6 000 €,
payé 3 000 €. Payé, commandé, reste à commander et reste à payer sont **toujours montrés** : un montant que la méthode
ne suit pas s’écrit « — », avec la mention « non suivi par la méthode ». Les **alertes de prévision** (coût final estimé
au-delà du prévu, au-delà de l’enveloppe) sont dans cette section, à part des alertes de dépassement constaté, et sans
seuil.

Le tableau des lignes gagne les colonnes **Année**, **Nature** (si la méthode en désigne une), **Coût final estimé**,
**Reste à commander**, **Reste à payer**, **Écart au coût final estimé** et **Origine du coût final estimé** (valeur
saisie, commandé, devis, prévu, payé, ou « valeur saisie relevée au payé »). Une ligne annulée reste exclue de tous les
totaux.

**Dépassement du payé au-delà du commandé.** Quand le payé d’une ligne dépasse son commandé (un commandé vide compte
0), la ligne porte un **dépassement**, et une **alerte, toujours** — que la méthode en parle ou non ; rien n’est
bloqué. Exemple : commandé 6 000 €, payé 6 500 € → dépassement de 500 €. Une ligne payée sans commande (commandé 0 €,
payé 500 €) est aussi un dépassement. L’alerte est sur l’onglet Budget, dans l’encart « Budget » du tableau de bord et
dans l’info-bulle du budget au portefeuille ; un compte qui ne lit pas la ligne ne la voit pas.

- **Cause facultative** (par défaut) : l’alerte dit « dépassement de 500 € » ; elle disparaît quand vous écrivez la
  cause ou quand vous cliquez **Marquer vu**.
- **Cause obligatoire** (la méthode le dit : Studio, bloc Finance, case « Cause du dépassement obligatoire ») : l’alerte
  dit « dépassement à expliquer (500 €) » ; seule la cause la fait disparaître (pas de « Marquer vu »).

La cause s’écrit **dans l’onglet Budget**, sur la ligne : **Écrire la cause…** ouvre une boîte qui rappelle le payé, le
commandé, le reste à commander et le dépassement, avec la cause (texte) et, si vous voulez, le **coût du dépassement**
(vide : calculé, payé − commandé). Le coût est montré à côté de la ligne et n’entre dans aucun total ; le montant de
l’alerte est toujours le dépassement calculé. Les boutons n’apparaissent que si votre compte peut modifier la ligne et
que le projet est modifiable. Si la ligne a changé pendant que la boîte était ouverte, la boîte le dit et relit la
ligne.

Une cause écrite ou un « vu » valent **pour la somme du moment**. Si le dépassement **grandit** ensuite (vu pour 500 €,
puis payé 6 800 € → 800 €), l’alerte **revient** pour la somme nouvelle, et la ligne dit « revenue : traitée pour
500 € » ; s’il baisse, rien ne revient.

Si le dépassement **disparaît** par une modification de la ligne (la commande est relevée à 7 000 €, ou un avoir fait
redescendre le payé à 5 900 €), l’outil écrit sur la ligne, dans la même modification, la marque **« Dépassement
disparu »**. Un dépassement qui apparaît ensuite est **nouveau** : il donne une alerte pour sa propre somme (payé
7 300 € → « dépassement de 300 € »), et la ligne dit « nouveau : le précédent, traité pour 500 €, a disparu ». La boîte
s’ouvre alors vide ; votre cause ou votre « vu » retire la marque. Une ligne **annulée puis rétablie**, ou supprimée
puis restaurée, sans changer ses montants, garde son dépassement d’avant, déjà traité : pas de nouvelle alerte.

Si les montants reviennent exactement à ceux du « vu » ou de la cause (erreur de saisie corrigée), c’est le même
dépassement, déjà vu : la marque « dépassement disparu » est retirée, pas d’alerte, et l’historique garde la
disparition et le retour ; tout autre montant donne une alerte. Pour le reconnaître, l’outil garde avec chaque cause
ou chaque « vu » le commandé du moment (« Commandé au geste » dans l’historique).

**Rien n’est effacé de l’historique** : chaque cause, chaque coût, chaque « vu », la marque « Dépassement disparu » et
son retrait sont inscrits dans l’historique de la ligne et dans le Journal, avec l’ancienne et la nouvelle valeur
(par exemple « Cause du dépassement : Licences → Serveurs »), même après un changement de version de la méthode. La ligne peut ne plus
les montrer quand le dépassement a disparu ; l’historique les garde, sous le même droit que la ligne.

Le coût du dépassement et la somme gardée ne sont **jamais négatifs** : une valeur négative est refusée (« doit être
≥ 0 ») ; 0 est accepté.

**En équipe**, mettez à jour le point d’abord, puis tous les postes, avant d’écrire une cause, un coût ou un « vu » :
un poste resté à une version plus ancienne ne relit plus une ligne qui porte ces données (ni la liste du projet), et
ne peut pas appliquer l’opération reçue (« reçue non appliquée ici ») ; il n’écrit pas non plus la marque
« dépassement disparu », et une alerte peut y manquer.

Ancienne méthode qui désignait un champ « Cause du dépassement » : la cause déjà écrite dans ce champ reste **lue et
montrée** (« cause d’un ancien champ, à confirmer dans l’outil »), mais l’alerte reste une fois, jusqu’à ce que vous
la confirmiez dans la boîte (elle y est préremplie) ou cliquiez « Marquer vu ». Un ancien champ de coût est lu de même
tant que le coût de l’outil est vide. Une ancienne clé dont le champ a disparu est ignorée (le Studio dit « (ignoré) »).
Intégré au produit assemblé et essayé sous Linux (vérification complète du 2026-11-26) ; Windows non vérifié (chantier BAO-8, relances 1 à 3 de l’étape 4a).

### Dépassements

Sous les alertes de la rubrique « Budget », la section **« Dépassements »** liste les dépassements du payé au-delà du commandé
des lignes du budget **que votre compte lit**, par référence de ligne puis par date.

- **Repliée** (à chaque ouverture de l’onglet) : l’état présent seulement — les lignes en dépassement aujourd’hui, avec
  « présent : à expliquer », « de 300 € », « expliqué », « vu » ou « revenue ».
- **« Afficher les dépassements passés »** relit l’historique de chaque ligne et montre chaque dépassement, passé ou
  présent : sa date d’apparition, le payé et le commandé à ce moment, chaque cause écrite, chaque « vu » et chaque coût saisi
  avec sa date et **qui l’a fait**, puis sa disparition et sa raison (« commande relevée », « payé baissé ») ou « présent ».
  Exemple : « dépassement apparu le 01/03/2026 (payé 6 500 €, commandé 6 000 €), « vu » pour 500 € le 03/03/2026 par
  Compte A, disparu le 10/04/2026 (commande relevée) ; dépassement apparu le 02/05/2026 (payé 7 300 €, commandé 7 000 €),
  cause « Frais de port » le 05/05/2026 par Compte B, présent : expliqué ». Toutes les causes successives restent listées.
- Un dépassement ne prend fin que par la marque « Dépassement disparu ». Une ligne annulée puis rétablie, supprimée puis
  restaurée, ou un dépassement jamais traité qui disparaît puis revient, restent **le même dépassement**, avec une étape
  (« ligne annulée du … au … », « supprimée du … au … », « sans dépassement du … au … »). Un retour exact aux montants de
  la cause ou du « vu » aussi : « disparu du … au …, revenu aux montants du geste ».
- Un coût saisi seul, une somme gardée changée seule, une cause ou un « vu » remis à vide sont listés aussi (« coût
  saisi », « somme gardée », « geste retiré »). Une marque « Dépassement disparu » retirée à la main (sans geste ni
  changement de montant) est listée avec sa date et son auteur : « marque « dépassement disparu » retirée le … par … ».
- Une cause ou un « vu » écrits **avant** qu’un dépassement existe sont rattachés au dépassement qui suit (« écrite le …
  avant le dépassement, par … ») ; si aucun dépassement ne suit, ils sont listés sous la ligne : « geste sans dépassement ».
- **Rien n’est écrit** par cette section : tout est relu dans l’historique. Il est lu à l’ouverture de la section, puis
  seulement pour la ligne qui change ; **« Actualiser »** relit tout. Fermer la section, changer de compte ou changer les
  rôles vide ce qui avait été lu.

**Selon les droits de votre compte** :

- il lit l’historique du projet : les dépassements passés de toutes les lignes qu’il lit ;
- il lit l’historique de certaines lignes seulement (par type d’élément, ou élément par élément) : les dépassements
  passés **de ces lignes-là** ; une ligne qu’il lit sans lire son historique reste à l’état présent, avec la phrase
  « Historique de cette ligne non lu par votre compte. ». À l’écran, pour une telle ligne, la demande est refusée par l’outil et ce
  refus est inscrit au Journal (au plus une fois par ligne et par minute) : c’est attendu ; l’export du budget, lui, ne demande rien
  pour cette ligne et n’inscrit aucun refus (chantier EQUIPE-DROITS, étape 2 ; intégré et vérifié sur le produit assemblé, Linux,
  vérification complète du 2026-12-01 ; Windows non vérifié) ;
- il ne lit aucun historique : l’état présent seulement — le dépassement d’aujourd’hui, sa cause et son « vu », qui sont
  des données de la ligne — sans dates ni gestes passés, avec la phrase « L’historique des dépassements n’est pas montré :
  votre compte ne lit pas l’historique de ce projet. » ; rien n’est demandé, donc rien n’est inscrit au Journal.

Une ligne que votre compte ne lit pas n’apparaît nulle part, ni dans un nombre.

Le **même contenu** est dans l’export du budget (tableau « Dépassements », après les lignes : une ligne par geste, montants
en nombres, dates en dates), ligne par ligne selon les mêmes droits ; une ligne dont l’historique n’est pas lu y porte
l’état présent et la phrase de la ligne. Un fichier demandé sans l’historique par un compte qui le lit dit
« L’historique des dépassements n’est pas dans ce fichier. ».

Limites : une ligne **supprimée**, ou dont le type n’est plus budgétaire, sort de cette section ; ses dépassements restent
dans l’historique de la ligne et dans le Journal, et une ligne restaurée y revient. Le commandé et le payé sont lus avec
les champs de la version actuelle de la méthode : après un changement de version qui a changé ces champs, les dépassements
d’avant sont moins sûrs (la section le dit). Une ligne copiée sans son historique a un départ « non connu ».
Intégré au produit assemblé et essayé sous Linux (vérification complète du 2026-11-26) ; Windows non vérifié (chantier BAO-8, étape 4d et sa relance 1).

### Par année et par nature

Chaque ligne compte pour l’**année civile de sa date** : le champ désigné par la méthode (Studio, bloc Finance,
« Date de la ligne »), sinon la date ou l’échéance du type ; sans date, « Sans année ». Un graphique et un tableau **par année** suivent le graphique par catégorie (le coût final estimé
est dans le tableau, pas dans le graphique). Un tableau **par nature** apparaît quand la méthode désigne un champ liste de
nature (Studio, « Nature (liste) ») ; la méthode d’exemple propose « Investissement » et « Fonctionnement », options
modifiables. Comme les totaux et les ventilations par catégorie et par état, ces tableaux ne comptent, pour un compte
d’équipe qui ne lit pas toutes les lignes du budget, que les lignes que ce compte lit.
Intégré au produit assemblé et essayé sous Linux (vérification complète du 2026-11-26) ; Windows non vérifié (chantier BAO-8, étape 1).

**Une ligne sur plusieurs années.** Quand la méthode désigne une « **Fin de la ligne** » (Studio, bloc Finance, champ
date), la ligne couvre les années civiles de sa date à sa fin (sans fin, ou fin avant la date : une seule année). Son
prévu se répartit par la « **Répartition prévue** » (Studio, bloc Finance, champ texte), écrite sur la ligne sous la
forme « année : montant », séparée par « ; » ou un retour à la ligne : « 2026 : 8 000 € ; 2027 : 1 000 ». Règles de lecture :

- un montant s’écrit avec ou sans espaces des milliers, avec une virgule ou un point et **une ou deux décimales au plus**,
  et peut finir par le signe « € » (avec ou sans espace avant) ; « 8.000 » ou « 8,000 » ne sont pas lus 8 € : la
  répartition est dite **illisible** ; autres listes illisibles : une année répétée, une année hors des années de la
  ligne, un montant négatif, un autre signe ou une devise écrite (« EUR »), un signe placé avant le montant. Une
  répartition illisible n’est jamais devinée : la ligne porte « Répartition illisible » (écran et export) ;
- le prévu non couvert par la répartition va dans « **Non réparti** », jamais partagé à parts égales et jamais négatif ;
  une répartition supérieure au prévu laisse « Non réparti » à 0 et la ligne porte « Répartition supérieure au prévu de
  … » ;
- **sans répartition** (ou illisible), le prévu d’une ligne d’une seule année reste dans son année, celui d’une ligne sur
  plusieurs années va entier en « Non réparti » ; une répartition lisible sur une ligne d’une seule année est lue telle
  quelle (« 2026 : 4 000 € » sur 10 000 € prévus : 2026 : 4 000 €, Non réparti : 6 000 €) ;
- une ligne **sans date** dont la répartition est lisible prend ses années de la répartition elle-même ; sinon elle reste
  « Sans année » ;
- un prévu saisi négatif ne compte ni dans « Non réparti » ni dans les années de la répartition : il reste avec la ligne.

Le commandé et le payé d’une ligne d’une seule année restent dans son année ; ceux d’une ligne sur plusieurs années, ou
d’une ligne sans date à répartition lisible, vont en « **Année non connue** » (un montant saisi négatif y garde son signe).
La ligne entière — son nombre, son coût final estimé, ses restes et son écart — compte dans la rangée qui porte son
commandé et son payé ; les rangées nées de la seule répartition ne portent que du prévu. Pour chaque colonne, la somme des
rangées égale les totaux du projet. Les tableaux par année de l’écran et de l’export ont les mêmes rangées.
Chantier BAO-8 (sous-étape 4c-2). Intégré et vérifié sur le produit assemblé (Linux, vérification complète du 2026-11-27) ; Windows non vérifié.

**Pièces d’achat liées à une ligne.** Quand la méthode a aussi le module « Marchés et achats », les commandes et les
factures non annulées dont le champ « Ligne budgétaire » désigne une ligne sont lues avec le budget :

- **par année** : une commande compte au commandé de l’année de sa date ; une facture compte au payé de l’année de sa
  **date de paiement** ; une facture sans date de paiement n’entre dans aucun payé par année et n’ajoute rien au commandé
  par année (facturé ne vaut jamais payé). Le reste du montant saisi sur la ligne, non couvert par une pièce datée, reste
  dans l’année de la ligne si elle n’en a qu’une, sinon en « Année non connue ». Exemple : ligne 2026–2027, commandé 6 000 €
  et payé 3 000 € saisis ; commande de 6 000 € du 10/03/2026, facture de 2 000 € payée le 10/01/2027, facture de 1 000 €
  non payée → 2026 : commandé 6 000 € ; 2027 : payé 2 000 € ; Année non connue : payé 1 000 € ;
- si les pièces datées dépassent le montant saisi, elles restent à leurs années et rien n’est ajouté en « Année non
  connue » ; un montant saisi négatif (un avoir) sans pièce datée garde son signe ;
- **sous la ligne**, l’onglet Budget et l’export écrivent l’explication des pièces (nombre de commandes, facturé, « dont
  payé ») et, si le montant saisi diffère des pièces, « Écart avec les pièces : commandé saisi 6 000 €, commandes liées
  5 000 € » (même forme pour le payé ; rien quand le payé des pièces n’est pas connu). L’écart est dit **sur la ligne
  seulement** : aucune alerte du projet, rien au tableau de bord, aucun total modifié ; les montants saisis ne sont jamais
  remplacés ;
- **en équipe**, un compte ne reçoit que les pièces qu’il lit, et aucune s’il n’a pas « Lire les marchés et achats » : le
  budget, ses rangées par année, l’explication et l’écart sont alors ceux du même projet sans les autres pièces. C’est
  vrai aussi pour un compte qui lit sans condition tous les éléments de l’espace : sans « Lire les marchés et achats »,
  il ne reçoit aucune pièce dans le budget.

Chantier BAO-8 (sous-étape 4c-3). Intégré et vérifié sur le produit assemblé (Linux, vérification complète du 2026-11-27) ; Windows non vérifié.

### Exporter le budget

Le bouton **Exporter…** de l’onglet Budget écrit le budget en **PDF** (A4 paysage) ou en classeur **Excel** (`.xlsx`),
à l’emplacement choisi (jamais dans le dossier de l’espace ; un fichier existant n’est remplacé que si vous le
confirmez). Le fichier reprend, par blocs : les chiffres du budget, la prévision, les alertes, les tableaux par année,
par nature, par catégorie et par état, les lignes, et l’explication des calculs. Le classeur n’a qu’une feuille.

Dans le classeur, chaque cellule garde son type : un **montant est un nombre** au format de la devise du budget
(l’euro pour un budget en euros) — Excel peut donc l’additionner —, un **nombre est un nombre** (nombre de lignes,
criticité d’un risque), une **année est un nombre entier**, une **date est une date** (date de la ligne, échéance du
traitement d’un risque), un libellé reste du texte (un libellé qui commence par « = », « + », « - » ou « @ » n’est
jamais une formule). Le PDF écrit les mêmes valeurs, mises en forme.
Un montant absent est écrit « — », jamais 0.

La case **Inclure les risques** n’apparaît que si votre compte lit le registre des risques ; cochée, le fichier
ajoute le registre (tous les risques, un tableau par type de risque). Le fichier ne contient que les lignes et les
risques que votre compte lit ; les totaux et les ventilations ne comptent que ces lignes, comme à l’écran.

L’export suit les règles de l’écran : le coût final estimé et son origine par ligne, le reste à commander et le reste à
payer côte à côte (toujours présents, « — » quand la méthode ne les suit pas), et pour chaque ligne en dépassement les
colonnes **Dépassement du commandé** (son état), **Cause du dépassement**, **Coût du dépassement** (un nombre au format
de la devise dans le classeur), **Origine du coût du dépassement** (saisi dans l’outil, ancien champ, calculé) et
**Dépassement vu** (« Oui » ou « — ») ; une ligne annulée y écrit « — ». L’alerte est nommée « Dépassement à
expliquer » (cause obligatoire) ou « Dépassement du commandé » (cause facultative) ; il n’y a pas d’enveloppe par année. Intégré au produit assemblé et essayé sous Linux (vérification complète du 2026-11-26) ; Windows non vérifié (chantier BAO-8, étape 2).

### Coût des ressources au budget

Sous la prévision, l’onglet Budget montre une section **Coût des ressources**, en **totaux seulement** : jamais le nom
d’une personne, jamais un taux, jamais le coût d’un élément.

- **Coût prévu des ressources** : charge des éléments × part × taux de chaque personne, éléments **terminés compris**,
  annulés exclus (le même calcul que l’onglet des ressources).
- **Coût restant des ressources** : le même calcul sur les seuls éléments non terminés.
- **Budget complet (lignes + ressources)** : somme des **coûts finaux estimés** des lignes + coût prévu des ressources
  (et non plus le total prévu des lignes). Exemple : 15 000 € de coûts finaux estimés + 4 000 € de ressources = 19 000 €.
  Une ligne dont le payé dépasse le commandé y compte pour son coût final estimé, qui n’est jamais moins que son payé. Il
  est calculé même quand aucun type de ligne ne suit le montant prévu. Il est montré **à part** : les totaux des lignes, le
  coût final estimé, les alertes du budget et le portefeuille ne changent pas. Si des lignes du budget comptent déjà le coût
  de personnes, ce coût est compté deux fois dans ce total.
- **Alerte « Budget complet au-delà de l’enveloppe »** : quand le budget complet dépasse l’enveloppe du projet, la section
  le dit, par exemple « le budget complet (19 000 €) dépasse « Enveloppe » (18 000 €) de 1 000 € ». À égalité, ou si
  l’enveloppe du projet n’est pas renseignée, il n’y a pas d’alerte. Cette alerte se calcule avec les taux des personnes :
  elle est lue **dans cette section seulement** et dans le bloc « Coût des ressources » de l’export (ligne « Alerte du
  budget complet »). Elle n’est ni dans les alertes du budget, ni dans les alertes de prévision, ni au tableau de bord, ni
  au point d’avancement, ni au portefeuille. Ce n’est pas un dépassement du payé : elle n’a ni cause à saisir ni « vu ».

Le taux d’une personne est une donnée personnelle, et un coût divisé par une charge le donne. Ces montants ne sont donc
montrés qu’à un compte qui lit les ressources du projet **et** les taux des personnes (droit « Lire et modifier les taux
des personnes, lire les coûts des ressources », sur l’espace). Tout autre compte lit « **Coût des ressources non montré
(droit).** », sans aucun montant ; aucun refus n’est inscrit au Journal. Ce compte lit cette phrase dans tous les cas :
elle ne dit ni s’il existe des taux, ni s’il y a de la charge, ni si la méthode configure la charge. Ce compte ne lit
pas non plus l’alerte du budget complet, ni à l’écran ni dans l’export : sa réponse est la même que le budget complet
dépasse l’enveloppe ou non.

Si votre compte ne lit qu’une partie des éléments du projet : tout le budget est calculé sur ce que votre compte lit.
Le total prévu, les autres totaux, les ventilations, les alertes et la prévision ne comptent que les lignes du budget
que votre compte lit ; le coût des ressources ne compte que les éléments que votre compte lit. Le budget complet
additionne les coûts finaux estimés de ces lignes et ce coût, et son alerte compare ce total à l’enveloppe du projet ;
l’explication de l’écran le dit. Rien n’indique s’il existe d’autres lignes.

Autres cas, toujours sans montant (jamais 0) : « non calculé (aucun taux) » quand aucun taux n’est appliqué à la charge
du projet ; « non calculé (aucune charge saisie) » ; « la méthode de ce projet ne configure pas la charge ». Quand une
partie seulement de la charge a un taux, le coût porte sur cette partie, et la charge sans taux est dite. Si la lecture
du coût échoue, un compte qui lit les taux lit « **Coût des ressources non lu : sa lecture a échoué.** » : ce n’est ni
un droit manquant ni un coût de 0, et le reste du budget est lu ; rouvrez le budget pour relire ce coût.

Le **réalisé valorisé** (temps passés × taux) n’est pas relié dans cette version : aucun montant.

L’export du budget reprend ce bloc tel que votre compte le lit. Si votre compte lit les taux, le fichier contient donc le
total du coût des ressources : transmettez-le en connaissance de cause. Le coût des ressources n’a pas d’année (aucune
ventilation par année). Intégré au produit assemblé et essayé sous Linux (vérification complète du 2026-11-26) ; Windows non vérifié (chantier BAO-8, étape 3 ; budget complet
sur les coûts finaux estimés et son alerte : sous-étape 4b).

### Valeur acquise

Sous le coût des ressources, l’onglet Budget montre une section **Valeur acquise**. Elle compare, à la **date d’état**,
ce qui était prévu, ce qui est fait et ce que cela a coûté. La date d’état est celle du jour ; elle est écrite en haut de
la section. Le jour est compté en temps universel (UTC) : entre minuit et 1 h ou 2 h du matin à Paris, la section est
encore à la date de la veille, et les temps saisis pour le nouveau jour n’y entrent pas.

Quatre montants et deux indices :

- **Valeur planifiée** : coût budgété du travail prévu jusqu’à la date d’état (la période en cours compte au prorata de
  ses jours de travail), plus le prévu des lignes du budget datées jusqu’à cette date.
- **Valeur acquise** : coût budgété du travail fait, c’est-à-dire l’avancement de chaque tâche × son coût budgété, plus
  le prévu des lignes du budget terminées.
- **Coût réel** : le **réalisé valorisé** des tâches (temps passés × taux) daté jusqu’à la date d’état, plus le **payé**
  des lignes du budget datées jusqu’à cette date.
- **Budget à l’achèvement** : coûts budgétés des tâches comptées, plus le prévu des lignes du budget comptées.
- **Indice de coût (CPI)** = valeur acquise ÷ coût réel ; « moins de 1 : plus cher que prévu ».
- **Indice de délai (SPI)** = valeur acquise ÷ valeur planifiée ; moins de 1 : en retard sur le prévu.

Un indice dont le diviseur est nul est dit « non calculable » ; il n’est jamais montré comme 0. Sous ces chiffres, la
**règle de calcul** de chaque montant est écrite en entier, avec l’écart de coût, l’écart de délai et la **projection
par la valeur acquise** (budget à l’achèvement ÷ CPI). Cette projection est un constat de plus : elle ne remplace pas le
**coût final estimé** de la section « Prévision », qui garde sa propre règle ; les deux montants peuvent différer. Ces
indices sont des constats, jamais une décision.

**Avancement d’une tâche.** Une tâche terminée compte 100 %. Sinon, son avancement est temps passé ÷ (temps passé +
reste à faire), lus dans les temps passés. Tant que la tâche n’est pas terminée et que personne n’a réestimé son reste à
faire, elle compte au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé. Exemple : la tâche
« Recette » de Paul est prévue 4 jours (2 000 €) et elle n’est pas finie. À 3,9 jours sur 4, elle compte 90 % (et non
97,5 %) ; à 4 jours sur 4, 90 %, soit 1 800 € de valeur acquise ; à 5 jours sur 4, 4 ÷ 5 = 80 %, soit 1 600 €. Si Paul
réestime lui-même son reste à faire, c’est son chiffre qui compte, même à 0 : réestimé à 0 : 100 %. Sans temps passé ni
reste à faire, une tâche non terminée compte 0 %.

Sous la règle, des précisions sont écrites telles que l’outil les calcule :

- le temps passé, le reste à faire, la charge et les **taux** sont ceux **d’aujourd’hui** ;
- une ligne du budget n’a qu’une date : son prévu et son payé sont comptés à cette date ;
- les temps passés sans taux appliqué, ou saisis dans une autre unité, sont dits en quantité et ne sont comptés dans
  aucun coût.

Le réalisé valorisé d’une tâche est la somme de ses jours ; un écart d’un centime avec un total arrondi ailleurs est
possible.

**Éléments écartés.** Une tâche annulée, sans coût budgété, sans date ou sans avancement connu, et une ligne du budget
annulée ou sans date, sont hors de la valeur planifiée, de la valeur acquise et du budget à l’achèvement. L’argent déjà dépensé sur
ces éléments reste compté dans le coût réel quand il est daté jusqu’à la date d’état : la section l’écrit
(« réalisé valorisé compté au coût réel » pour une tâche, « payé compté au coût réel » pour une ligne). Un
réalisé valorisé ou un payé **sans date** n’est pas compté : son montant est dit à part.

**Par période.** Un tableau donne, pour chaque période de la charge (semaine ou mois), la valeur planifiée et le coût
réel de la période, leurs cumuls, et la valeur acquise cumulée, connue seulement pour la période de la date d’état
(« — » ailleurs). Sous le tableau, une **courbe en S** montre les mêmes cumuls : une courbe pour la valeur planifiée
cumulée (en pointillé), une pour la valeur acquise cumulée, une pour le coût réel cumulé. La valeur acquise cumulée n’étant
connue que pour la période de la date d’état, elle y est un point seul ; une valeur absente est un trou dans la courbe,
jamais 0. « Voir les données du graphique » en donne le tableau.

**Qui lit cette section.** Ces chiffres se calculent avec les taux des personnes. La section n’apparaît que pour un
compte qui a le droit « Lire la valeur acquise » sur le projet ; aucun refus n’est inscrit au Journal pour les autres.
Un compte qui a ce droit lit, selon le cas, une phrase **sans aucun chiffre** :

- « **Valeur acquise non calculée : lecture partielle du projet.** » : le compte ne lit pas tout le projet ;
- « **Valeur acquise non calculée : votre compte ne lit pas le coût des personnes.** » : le compte ne lit pas les
  ressources du projet, ou pas les taux des personnes (droit sur l’espace). Cette phrase est la même quels que soient
  les taux, la charge et la méthode du projet ;
- « **Valeur acquise non calculée : la méthode de ce projet ne configure pas à la fois le budget et la charge.** » ;
- « **Valeur acquise non calculée : une lecture a échoué (ni un droit manquant, ni un montant nul).** » ;
- « **Valeur acquise non lue : sa lecture a échoué. Rouvrez l’onglet Budget pour la relire.** » : la section n’a pas pu
  relire ses chiffres ; elle n’en garde aucun de la lecture précédente.

Quand aucun taux n’est appliqué, ou qu’il n’y a ni charge ni temps passé, la section montre les chiffres des seules
lignes du budget et le dit (« Coût des personnes non compté… »).

Chantier BAO-24 (étapes 2a et 2b). Intégré et vérifié sur le produit assemblé (Linux, vérification complète du 2026-12-01) ;
Windows non vérifié. Courbe en S (étape 3, chantier FINITIONS-D280) : essayée sous Linux par le chantier (e2e
`bao24-valeur-acquise.spec.ts`, thème clair et sombre), intégrée ; Windows non vérifié. La valeur acquise n'est connue qu'à la
date d'état : sa « courbe » est aujourd'hui un point seul (les valeurs prévue et réelle, elles, sont cumulées par période).

## Charge et capacité

Onglet **Charge** : charge par ressource et par période (semaine ou mois, selon la méthode), à partir des éléments (responsable, dates, charge). Saisissez
la **capacité** d’une personne ; une surcharge est signalée avec son calcul. **Une personne n’a qu’une capacité** (D-328) : elle est rangée
sur sa fiche (liste des personnes) et vaut pour **tous les projets et pour le portefeuille** ; la saisir ou la modifier ici la change partout, et
le message de confirmation le dit. Elle se saisit dans une unité (j, h…) et pour une période (semaine ou mois) : une capacité saisie dans une autre
unité ou pour une autre période que celles de la méthode du projet est signalée, jamais convertie. Elle reste sur ce poste : un projet prêté ou
envoyé à un autre poste ne l’emporte pas.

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
la charge : une phrase le dit, et la charge reste « non planifiée » si aucune autre date ne la place. L’onglet ne montre que les personnes qui ont une charge
dans le projet ; une personne dont votre compte ne lit aucun élément ne montre que sa capacité saisie, sans la capacité de la période ni l’origine de ses
jours ; jamais une date.

![Charge et surcharge](images/e04-charge.webp)

Limite : une ressource est un **nom libre** (champ personne) ; deux noms proches sont traités comme deux ressources. Changer des jours de travail (une fermeture, une
absence, la case « Alsace-Moselle ») sur une date passée recompte aussi la charge et la capacité de cette période passée.

### Lisser la charge

*Section du chantier BAO-26, étape 4 (UC-18) : intégrée et vérifiée sur le produit assemblé (Linux, vérification complète du 2026-11-27) ; Windows non vérifié.*

Onglet **Lissage** (présent quand la méthode configure la charge, comme la rubrique « Charge ») : le bouton **Proposer un lissage** cherche, pour chaque période en
surcharge de la rubrique « Charge », des éléments à repousser pour que la charge de chaque personne tienne dans sa capacité. Il ne fait que **proposer** :
chaque proposition dit l’élément, ses dates avant et après, la raison (« Surcharge de Claire — Semaine du 01/03/2027 : 8 j pour une capacité de 5 j ») et la marge
employée. Cochez ce que vous acceptez, puis **Appliquer les propositions cochées** : les dates sont écrites en une seule action, qu’un seul **Annuler** défait
(il reste offert si vous allez voir la rubrique « Charge » puis revenez). Après l’application, la charge est recalculée dans la rubrique « Charge ».

Les règles, écrites aussi à l’écran :

- Le lissage propose seulement de repousser des éléments ; il n’avance jamais une date et n’applique rien de lui-même.
- Il ne propose jamais un élément terminé ou annulé, un jalon, un élément d’un autre projet, un élément sans début ou sans fin, ni un élément qui a des
  sous-éléments.
- Un élément déjà commencé (début avant aujourd’hui, ou état de la catégorie « en cours ») n’est proposé que dans sa marge libre : aucune tâche qui suit ne
  bouge et la fin du projet non plus ; une tâche qui suit déjà commencée, ou un jalon, n’est jamais repoussée.
- Il cherche d’abord dans la marge libre de l’élément (aucune autre tâche ne bouge), puis dans sa marge totale (les tâches qui suivent sont repoussées juste
  assez, la fin du projet ne bouge pas).
- Au-delà, la proposition repousse la fin du projet : elle est montrée à part et décochée ; vous choisissez.
- La durée d’un élément repoussé est gardée en jours de travail de sa personne responsable, sinon de l’équipe ; la charge et la capacité sont comptées comme dans
  la rubrique « Charge ».

Parmi les éléments d’une période en surcharge, le moins critique (la plus grande marge totale du Gantt) est essayé d’abord, et repoussé du plus petit nombre de
jours de travail qui fait tenir la période ; un repoussement n’est retenu que s’il ne crée ni n’aggrave une autre surcharge. Une surcharge qu’aucun repoussement ne
résout est dite sous « Surcharges qui restent », avec, pour chaque élément de la période qui ne peut pas bouger, sa raison (« jalon », « a des sous-éléments »…). Un
lissage déplace au plus 50 éléments (suivantes comprises) ; au-delà, appliquez puis proposez de nouveau. Les liens de dépendance doivent être lus par votre compte :
sinon, aucun lissage n’est proposé. Le lissage ne propose rien sur un élément que votre compte ne peut pas modifier : sur une copie partielle, un projet clos, ou sans le droit de modifier
les éléments du projet, aucune proposition n’est calculée ni montrée, seule une phrase dit pourquoi ; si votre compte ne peut modifier que certains éléments,
la phrase est : « Votre compte ne peut modifier que certains éléments de ce projet : le lissage ne propose rien. »

Une tâche déjà commencée est repoussée sans changer sa durée en jours de travail, et seulement tant qu’elle reste dans sa marge libre : la ligne de la
proposition le dit (« Déjà commencée : repoussée dans sa marge libre, sans toucher aux suivantes ni à la fin du projet. »). Si elle ne peut pas bouger ainsi,
elle est dite sous « Surcharges qui restent » (« aucun jour où le repousser sans créer une autre surcharge »). Un élément pris dans une boucle de dépendances
n’est pas proposé, et il est hors du calcul de la fin du projet : cette fin peut alors être sous-estimée, et une proposition qui la dépasserait est classée
« repousse la fin du projet », donc décochée.

Limites : le lissage porte sur un projet ; la charge des autres projets n’est pas lissée. Il n’existe pas d’écriture groupée de plusieurs éléments : si
une écriture échoue en cours, la phrase dit ce qui est écrit et « Annuler » remet cette partie. Un élément suivi par une tâche d’un autre projet, ou par une tâche sans
dates, n’est jamais repoussé (le lien ne pourrait pas être vérifié). Les jours de travail sont ceux que lit votre compte : si vous ne lisez pas les jours d’une
personne, ceux de l’équipe servent au calcul, la ligne le dit (« Calculé sur les jours de l’équipe : ceux de la personne ne sont pas lisibles par votre
compte. »), et la rubrique « Charge » (compté par le logiciel avec tous les jours) peut alors différer légèrement après application.

## Ressources : taux, affectations et coût

*Paragraphe du chantier BAO-5 (UC-18) : intégré et vérifié sur le produit assemblé (Linux, vérification complète du 2026-11-20 pour l’onglet, du 2026-11-23 pour la charge partagée du portefeuille) ; Windows non vérifié
(l’état fait foi dans `STATUS.md`).*

La rubrique **Ressources** d’un projet (à côté de « Budget » et de « Charge », quand la méthode du projet compte une charge) sert à **prévoir une charge et un
coût** : qui porte quelle part de la charge d’un élément, et ce que cette charge coûte au taux de chaque personne. Il ne note ni ne classe personne, et ne
compare pas les personnes entre elles.

**Affecter plusieurs personnes à un élément.** Dans « Affectations des éléments », le bouton « Affecter » ouvre la liste des parts d’un élément : une ligne
par personne, avec sa part en %. Les personnes sont celles de la liste des personnes (voir ci-dessous) : inscrivez-y d’abord un prestataire sans compte. Le
total ne dépasse pas 100 % ; au-delà, rien n’est enregistré. Le **reste** (100 % moins le total) reste sur la personne du champ « personne » de l’élément,
sinon il est « sans ressource ». Exemple : 10 jours, Marie à 60 % et Paul à 40 %, donnent 6 jours pour Marie et 4 jours pour Paul. La rubrique « Charge » compte
alors l’élément par part, chaque part avec les jours de travail de sa personne. Sans affectation, rien ne change : la charge entière va à la personne du
champ « personne », comme avant. L’élément lui-même n’est pas modifié.

**Le taux d’une personne.** Le nom d’une personne ouvre sa **fiche ressource** : son nom, ses autres écritures, son compte lié s’il y en a un, sa **capacité**
(la seule, valable pour tous les projets et le portefeuille : elle se saisit, se modifie ou se retire aussi depuis la fiche),
ses jours de travail, et, par projet, sa charge prévue et ses affectations. On y saisit son **taux**, avec sa devise et son unité de charge : « 450 € par j ».
Un taux vaut pour tous les projets. Il n’est **appliqué** à un projet que s’il est saisi dans l’unité de charge de la méthode du projet et dans la devise de son
budget : un taux « par h » pour une charge en jours, ou en dollars pour un budget en euros, n’est ni appliqué ni converti, et l’écran le dit. Le taux n’a pas
de date d’effet : le coût prévu prend toujours le taux actuel.

**Le coût prévu.** Coût d’une personne = charge de ses éléments × sa part × son taux. L’onglet le donne par personne, par élément et pour le projet. La
charge sans taux (personne sans taux, hors de la liste des personnes, retirée de la liste, ou charge sans ressource) n’entre dans aucun coût : le montant
affiché porte sur la seule charge qui a un taux, et l’écran dit combien de charge reste sans taux. Les totaux comptent les mêmes éléments que la charge
(éléments terminés compris dans le coût total, exclus du coût restant ; jamais les éléments annulés) ; le coût d’un élément terminé reste indiqué sur sa ligne.

**Qui voit les taux et les coûts.** Le taux d’une personne dit sa rémunération ou le prix d’un prestataire, et un coût divisé par une charge donne ce taux.
En équipe, les taux et **tous** les coûts (par personne, par élément, total du projet) ne sont donc visibles et modifiables que par l’Administrateur et par
un Responsable de projet **de tout l’espace**. Un responsable limité à un projet, un Contributeur, un Valideur ou un Observateur voient les affectations et la
charge, sans taux ni coût, et l’écran le leur dit. Affecter demande le même droit que modifier le projet. Chacun ne voit que les projets et les
éléments qu’il lit. Le Journal dit qui a changé le taux de qui, jamais le montant ; aucun taux ni coût d’une personne n’est envoyé à un assistant d’IA.

**Fusion et retrait d’une personne.** Quand deux personnes sont fusionnées dans la liste des personnes, les affectations et le taux de la personne absorbée
suivent la personne gardée. Dans un projet clos, archivé ou à la corbeille, les parts de la personne absorbée se lisent sous la personne gardée (elles
restent enregistrées sous l’ancien identifiant), alors que ses temps y restent comptés sans nom et sans taux ; à la réouverture du projet, la prochaine
modification d’un taux ou d’une affectation (sur n’importe quel projet) réécrit les parts sous la personne gardée, pas les temps. Si les deux avaient un taux, **aucun n’est appliqué** tant que vous n’en avez pas choisi un seul dans la fiche ressource
(« Garder… », ou un nouveau taux) : ils ne sont jamais additionnés, et aucun n’est choisi à votre place. Quand une personne est retirée de la liste, sa part
reste comptée dans la charge, « sans ressource » et sans coût, et l’onglet la dit « personne retirée de la liste » ; son taux n’est plus affiché ni appliqué.
La réinscrire sous le même nom n’en fait pas la même personne : affectez-la de nouveau.

**Différence avec un champ calculé.** Le Studio sait déjà calculer un champ « Charge × Taux journalier » sur un élément, avec un taux saisi sur l’élément.
Cela reste valable. Ce qui est nouveau ici : le taux est celui de la **personne**, saisi une fois, et il suit ses parts.

Limites :

- Les taux et les affectations sont enregistrés **sur ce poste seulement** : ils ne sont ni dans le fichier d’un projet ni envoyés aux autres postes. Un
  projet ouvert sur un autre poste n’a ni taux ni affectations.
- **Charge partagée du portefeuille.** Elle suit les mêmes règles que la rubrique « Charge » de chaque projet : un élément affecté à plusieurs
  personnes est compté par part, chacune sous sa personne ; un élément qui a des temps passés ou un reste réestimé compte pour son reste à
  faire ; un élément ouvert dont la fin est passée est « non planifié ». Un compte qui ne lit qu’une partie d’un projet voit la même
  répartition, sur les seuls éléments qu’il lit. Les parts d’affectation d’un projet n’y sont comptées que pour un compte qui lit « Budget et
  charge » de ce projet ; sinon la charge de l’élément va en entier à la personne de son champ. Le coût des ressources compte les éléments
  terminés dans le coût total, pas dans le coût restant.
- Un élément chargé qui a des sous-éléments chargés est compté deux fois dans la charge, donc dans le coût.
- Dupliquer un élément ou un projet ne copie pas ses affectations.
- Si une personne est renommée puis fusionnée avant toute nouvelle saisie dans cet onglet, ses affectations peuvent être dites « personne retirée de la
  liste » au lieu de suivre la personne gardée : affectez-la de nouveau.
- Dans la rubrique « Charge », un élément sans date affecté à deux personnes paraît deux fois dans « Charge non planifiée », une fois par part.
- Le taux d’une personne retirée de la liste n’est plus affiché ni appliqué, mais il reste enregistré sur ce poste : aucun écran ne permet encore de
  l’effacer.
- Si une personne est retirée de la liste puis que son nom devient l’autre écriture d’une autre personne (par une fusion) avant toute nouvelle saisie dans
  cet onglet, ses affectations et son taux suivent cette autre personne : vérifiez-les après une telle fusion.
- La charge de chaque part est arrondie au centième. La somme des parts d’un élément peut donc différer de sa charge d’un centième : 1 jour réparti en trois
  parts de 33,33 % donne trois fois 0,33 jour.
- Un compte dont les droits ne couvrent pas tout le projet (droits sur certains éléments, sur un type d’élément ou sur un autre projet seulement) ne lit pas
  la rubrique « Ressources » : la rubrique le lui dit. Avec la lecture « Budget et charge » du projet, il lit l’onglet pour les seuls éléments qu’il lit.

## Personnes : liste, choix et fusion confirmée

*Paragraphe du chantier RES-PERS (UC-18, UC-16) : intégré et vérifié sur le produit assemblé (Linux, vérification complète du 2026-11-18) ; Windows non vérifié
(l’état fait foi dans `STATUS.md`).*

La **Liste des personnes** (rubrique « Liste des personnes » du menu, dans « Travail », ou lien « Liste des personnes… » au-dessus de la charge du
projet et de la charge partagée du portefeuille) garde les personnes proposées dans les champs « personne » : en équipe, les comptes actifs
comme auparavant, plus les **personnes sans compte** que vous y inscrivez (un prestataire, par exemple). Une personne a un nom, un compte lié s’il y en a
un, ses autres écritures et sa **capacité** (colonne « Capacité », D-328), qui vaut pour tous les projets et le portefeuille. Dans un champ « personne », choisissez le nom dans la liste proposée : **la saisie libre n’est plus possible** (D-319, ci-dessous).

**Une personne, une fiche (D-319).** Chaque champ « personne » (responsable d’une action, propriétaire d’un risque, champs « personne » du projet) est
une liste : « — », les personnes de la liste, puis « Ajouter une personne… », qui inscrit la personne dans la liste et la choisit. Un nom très proche
d’une personne déjà inscrite (« camille auditrice » face à « Camille Auditrice ») est refusé : la fenêtre propose la personne de la liste. Une valeur
ancienne qui n’est pas dans la liste reste affichée « (hors liste) » jusqu’au prochain choix. Renommer une personne ou fusionner deux personnes met le
nom à jour partout, si bien que **Mon travail** garde toutes ses tâches ; une personne encore citée ne peut pas être retirée de la liste (choisissez une
autre personne dans ces champs, ou fusionnez). « C’est moi » marque votre propre fiche, celle que suit Mon travail (par défaut, la fiche qui porte le
nom de votre profil).

Quand un même nom est écrit de deux façons (« J. Martin » et « Jean Martin », ou une différence de casse, d’accents, de ponctuation), Project OS **propose**
de les fusionner : au-dessus de la charge du projet, de la charge partagée du portefeuille, et dans la liste des personnes. **Rien n’est jamais fusionné
d’office** : cliquez « Fusionner… », choisissez le nom gardé, puis confirmez ; « Ne rien fusionner » ne change rien. Une initiale ambiguë (« J. Martin »
devant « Jean Martin » et « Jacques Martin ») propose chaque paire : c’est vous qui savez.

*Paragraphes du chantier RES-PERS2 (UC-18, UC-16) : intégrés et vérifiés sur le produit assemblé (Linux, vérification complète du 2026-11-19) ; Windows non vérifié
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
L’**historique des liens** (qui a relié ou délié une personne et un compte, et quand) n’est lu que par l’Administrateur et les responsables de projet.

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

- dans les éléments et les projets, le nom absorbé est **remplacé par le nom gardé** dans tous les champs « personne » (D-319) ; l’autre écriture devient
  une « autre écriture » de la personne, avec le nom de qui a confirmé et la date ;
- la **charge du projet** et la **charge partagée** comptent les deux écritures avec la personne, sur une seule ligne ; une phrase le dit sous « Comment la
  charge est calculée » ;
- la **capacité** est celle de la fiche gardée ; si elle n’en avait pas (dans une unité et pour une période), elle reprend celle de la fiche absorbée ;
  les deux ne sont jamais additionnées (D-328) ;
- les **jours de travail** notés sous une autre écriture valent pour la personne tant qu’elle n’en a pas sous son nom ; s’il y en a sous les deux, ceux
  de l’autre écriture ne sont pas comptés — *règle provisoire, en attente de la décision du propriétaire* ;
- dans un champ « personne », une autre écriture est remplacée par le nom de la personne à l’enregistrement.
- les **temps passés** saisis pour une personne inscrite qui est absorbée **suivent la personne gardée** (deux temps du même élément et du même jour
  sont additionnés), sauf dans un projet **clôturé, archivé ou supprimé** : rien n’y est réécrit, ces temps restent comptés sans nom, comme ceux d’une
  personne retirée de la liste. En équipe, une fusion dans **votre propre personne** n’est plus possible (voir plus bas) ; une fusion de ce genre faite
  avant ce refus a laissé les temps de la personne absorbée comptés sans nom, et se défait comme les autres. **Défaire la fusion ne
  rend pas les temps.** Un responsable d’un seul projet qui tient la liste fusionne pour tout l’espace : les temps suivent
  aussi dans les projets qu’il ne lit pas, sans que rien lui en soit montré (voir « Temps passés »).

Une fusion se **défait** dans la liste des personnes (« Défaire la fusion ») : l’écriture redevient un nom à part et une ressource à part dans la charge.
Si cette écriture était une personne inscrite avant la fusion, défaire ne la réinscrit pas : réinscrivez-la au besoin.

**Renommer** une personne remplace son nom dans tous les champs « personne » des projets, et son ancien nom reste une autre écriture de la personne
(jours de travail notés sous l’ancien nom restent comptés ; la capacité, rangée sur la fiche, ne bouge pas) (D-319, D-328). Le renommage
réécrit aussi les rôles de projet et de jalon (et les absences et délégations), les responsables des cases de listes de contrôle et les personnes des
étapes « Affecter » des boutons ; **retirer** une personne encore citée dans l’un d’eux est refusé, et le message dit où elle est citée. En
équipe, **le nom d’un compte fait foi** : gardez-le lors d’une fusion ; deux comptes ne se fusionnent pas ; une personne inscrite sous le nom d’un compte lui
est liée ; une personne liée ne prend pas un autre nom que celui de son compte. **Lier** une personne à un compte d’un autre nom est une fusion (elle prend
le nom du compte, son ancien nom devient une autre écriture) : une fenêtre demande de la confirmer, et rien n’est lié sans cela. « Aucun compte » retire le
lien et propose de reprendre l’ancien nom, ce qui défait cette fusion. En équipe, **on ne se relie pas soi-même** à une personne de la liste, même
Administrateur : votre propre compte ne vous est pas proposé (ni accepté par le serveur), demandez-le à un autre chef de projet ou à l’administrateur ;
vous délier de votre personne reste permis. *(EQUIPE-DROITS, étape 5a : intégrée et vérifiée sur le produit assemblé (Linux, vérification complète du 2026-11-27) ; Windows non vérifié.)* De même, en équipe,
**on ne fusionne pas un nom dans sa propre personne**, même Administrateur : quand l’une des deux écritures est votre personne (ou le deviendrait, sous le
nom de votre compte), « Fusionner » est désactivé et la fenêtre le dit ; un autre chef de projet ou l’administrateur fait la fusion, et les temps de la
personne absorbée suivent alors votre personne. Un administrateur seul donne d’abord le droit de tenir la liste à un autre compte. « Ce sont deux
personnes différentes » reste permis. *(EQUIPE-DROITS, étape 5b : intégrée et vérifiée sur le produit assemblé (Linux, vérification complète du 2026-11-30) ; Windows non vérifié.)*
Chaque lien posé ou retiré entre une personne et un compte garde **qui** l’a fait et **quand** : sous « compte de l’équipe », la liste dit « liée par
Paul, le … », et « Historique du lien » déroule les changements (« reliée au compte de Tom par Paul, le … », « déliée du compte de Tom par Paul, le … »).
L’outil garde 20 lignes par personne (les plus anciennes partent) ; l’historique est effacé avec la personne retirée et suit la personne gardée lors
d’une fusion ; un lien posé avant cette version n’a pas de trace (« lien posé avant cette version »). Comme la liste, il reste sur ce poste ; un poste
dont le logiciel est plus ancien refuse l’espace ainsi mis à jour (`WORKSPACE_TOO_NEW`) : mettez ce poste à jour. *(EQUIPE-DROITS, étape 5 : livrée sur branche, vérifiée sur Linux ; non intégrée.)*

L’export des données « sans les noms des autres » remplace aussi les noms de la liste, leurs autres écritures, le nom de qui a confirmé une fusion, et,
pour les « personnes distinctes », les deux noms et le nom de qui l’a noté. Dans l’historique des liens, il remplace aussi le compte relié et le compte
qui a relié ou délié la personne ; la date du lien reste, et l’identifiant du compte qui exporte aussi.

Un compte qui ne lit qu’**une partie des éléments** d’un projet voit lui aussi la charge **regroupée par personne** (charge du projet et charge partagée),
calculée sur les seuls éléments qu’il lit.

Limites : retirer une personne, comme toute écriture de la liste, ne laisse aucune trace au Journal ; la liste et les « personnes distinctes » sont **gardées sur ce poste** et ne sont pas encore copiées
sur les autres postes de l’équipe ; « Mon travail » et la désignation d’une action lisent encore le nom exact, pas les autres écritures ; « deux personnes
différentes » ne vaut que pour les deux noms écrits ainsi ; deux homonymes restent une seule ressource (signalé au portefeuille).

## Temps passés

La rubrique **Temps** d’un projet est affichée quand la méthode du projet configure la charge. Elle sert à suivre l’**avancement** et le **reste à faire** des
éléments, pas à évaluer les personnes : il n’y a ni classement, ni alerte de feuille non remplie, ni total comparé entre personnes.

**Feuille de temps de la semaine.** Une grille : une ligne par élément qui porte une charge, une colonne par jour, du lundi au dimanche. Chaque case reçoit
le temps passé ce jour-là sur l’élément, dans l’unité de charge de la méthode (par exemple 0,5 j). « Semaine précédente », « Semaine suivante » et « Aller à
la semaine du » changent de semaine. Rien n’est enregistré avant **Enregistrer la semaine** ; une case vide ou à 0 retire le temps. La grille donne le total
de chaque jour et de chaque élément. Au clavier, Tab passe d’une case à la suivante, et les flèches haut et bas changent de ligne dans le même jour.

Les flèches sautent une case désactivée.

Un temps saisi un **jour non travaillé** de la personne (jours de travail : week-end, fermeture, absence) est accepté ; l’écran le signale seulement.

Un temps est saisi pour une **personne de la liste des personnes**. Un temps garde l’élément, la personne, le jour, la quantité, qui l’a saisi et
quand, et une **note facultative** : aucune heure de début ni de fin.

**Note facultative.** Chaque case qui porte un temps peut recevoir une note d’une ligne (500 caractères au plus) : choisissez la case dans la grille,
puis écrivez sous la grille, dans « Note de la case … ». Sous le champ, l’écran dit qui la lit : « Lue par vous et par qui gère les temps du projet ;
personne d’autre. » — la personne elle-même et un responsable du projet (droit « Saisir les temps d’une autre personne »). Une case qui porte une note
est marquée ✎, et le lecteur d’écran dit « avec une note ». Une note se saisit avec un temps : une note sur une case vide est refusée avec une phrase
(« Une note accompagne un temps : saisissez le temps, ou retirez la note ») ; retirer le temps retire sa note ; une note faite d’espaces est retirée.
La note n’est jamais dans le tableau, ni au Journal, ni dans un envoi à l’assistant ; l’export « sans les noms des autres » la retire (elle peut citer
un nom). Comme les temps, elle reste sur ce poste. La note d’un temps saisi dans une ancienne unité n’est pas affichée. Après la fusion de deux
personnes, deux notes du même jour sont jointes par « ; ». En lecture seule, les notes de la semaine sont listées sous la grille.

**Qui saisit et qui voit quoi** :

- chacun voit **ses propres temps**, sur les éléments qu’il lit ;
- saisir ses temps et réestimer un reste à faire tiennent à deux **droits nommés**, « Saisir ses propres temps passés » et « Réestimer le reste à
  faire d’un élément dont on a la charge ». Un rôle les porte de deux façons : par l’écriture des éléments du projet (Contributeur, Responsable de
  projet, Administrateur), ou **par leur nom**, sans pouvoir modifier les éléments : c’est le cas du **Valideur**, qui saisit ses propres temps et
  réestime le reste des éléments dont il a la charge, jamais les temps d’une autre personne. Un rôle sur mesure suit la même règle : ajoutez-lui ces
  deux capacités dans « Membres et rôles » (groupe « Objets »). Aucune règle ne tient au nom du rôle ;
- un compte en **lecture seule** (Observateur) lit sa feuille et le tableau, sans rien saisir : les cases sont désactivées et l’écran en dit la
  raison. Si un responsable du projet a saisi des temps pour lui, il les voit ;
- **limite** : un rôle « Valideur » déjà créé dans votre espace est une copie du rôle prédéfini, faite à sa création ; il ne reçoit pas ces deux
  capacités tout seul. Une personne qui gère les droits les lui ajoute dans « Membres et rôles » ;
- un responsable du projet (droit « Saisir les temps d’une autre personne », tenu par le Responsable de projet et l’Administrateur) saisit pour toute
  personne de la liste, même sans compte, et voit les temps de toutes ;
- les autres comptes voient seulement le **total par élément**, cumulé depuis le début, jamais par jour ni par semaine. **Limite** : pour un élément
  porté par une seule personne, ce total est le sien ; et un compte qui relit ce total chaque jour en déduit, par différence d’un jour à l’autre, le
  temps saisi chaque jour par cette personne. Le cumul ne cache donc pas le détail par jour d’un élément porté par une seule personne : il le rend
  seulement moins direct. Rien ne l’empêche aujourd’hui ;
- en espace individuel, vous choisissez dans la liste la personne dont vous saisissez les temps ;
- en équipe, un compte qui n’est rattaché à aucune personne de la liste ne peut pas saisir : demandez ce rattachement dans la liste des personnes. Aucune
  personne n’est créée automatiquement.

Le Journal garde une ligne par enregistrement : qui a saisi, et pour qui. Il ne garde ni le jour, ni la quantité. L’export des données « sans les noms des autres »
remplace aussi le nom de qui a saisi un temps ou réestimé un reste à faire, et le nom cité par cette ligne du Journal. **Limite** : pour l’instant,
tout export des données, même « sans les noms des autres », garde les lignes de temps des autres personnes (élément, jour, quantité), chacune sous un
identifiant de personne **stable** : le même d’un export à l’autre et d’un projet à l’autre. Qui connaît par ailleurs le travail d’une personne peut donc
la reconnaître. Le traitement de ces lignes sera décidé avec l’export anonymisé. Sur un poste relié à un point de synchronisation, le journal de
synchronisation du poste garde une ligne locale de chaque enregistrement de temps et de chaque geste de la validation des temps (la méthode appelée,
qui, quand), jamais envoyée aux autres postes ; depuis la relance D-264, cette ligne ne garde **plus les paramètres** de l’appel : ni élément, ni
personne, ni jour, ni quantité, ni note, ni motif. Les lignes écrites avant cette version les gardent encore.

**Validation des temps.** La section **Validation des temps**, en bas de l’onglet, dit le réglage du projet à tout lecteur : « Pas de validation »
(le défaut : rien ne change) ou « Visa du chef de projet » avec une **période** — hebdomadaire (semaine du lundi au dimanche), mensuelle,
trimestrielle ou semestrielle (mois, trimestres et semestres du calendrier). Un responsable du projet (droits « Saisir les temps d’une autre
personne » et « Régler la validation des temps ») change ce réglage ; le Journal du projet en garde une ligne, « Validation des temps : réglage
changé », sans nom de personne. L’écran ne propose que les gestes que votre compte peut faire : sans le droit de régler, aucun formulaire ; un viseur
sans le droit de refuser, ou de retirer, ne voit pas ce bouton.

En mode visa, le **viseur** — un compte qui tient à la fois « Saisir les temps d’une autre personne » et « Viser les temps » sur le projet, et lit
tous ses éléments (le Responsable de projet et l’Administrateur) — lit un tableau par personne et par période : **ouverte** (en cours ou à venir),
**à viser** (finie, avec au moins un temps), **visée** (par qui, quand), **refusée** (par qui, quand, avec le motif). Le même droit sert à lire ces
états et à viser ; personne d’autre ne les lit, et une période « à viser » n’est jamais une alerte sur la personne. Les gestes :

- **Viser** une période finie qui porte au moins un temps : ses jours sont **verrouillés** pour la personne — ses cases sont désactivées, et une
  saisie est refusée avec la phrase « Période visée le … par … : demandez le retrait du visa », temps tardif sur un élément terminé compris. La
  réestimation du reste à faire n’est pas verrouillée. Dans un **espace individuel** (pas passé en équipe), vous êtes seul : vous visez aussi vos
  propres temps, et la trace le dit. Dans un **espace d’équipe**, personne ne vise, ne refuse ni ne retire une décision sur ses propres temps : la
  ligne le dit (« Vos propres temps sont visés par un autre responsable du projet. »), et la période reste « à viser » pour un autre viseur.
  Un visa ou un refus que le compte d’une personne aurait posé sur ses propres temps (compte délié de la personne, puis relié) **ne compte
  pas** en équipe : la période reste « à viser », sans verrou, la ligne le dit, et un autre viseur la vise. De même, quand un espace
  individuel passe en équipe et que votre compte est relié à votre personne, les visas que vous vous étiez posés seul **cessent de verrouiller**
  (rien n'est retiré) ; avec un seul compte, personne ne peut les reposer. Un poste dont le logiciel est plus ancien refuse la base ainsi
  migrée (« Cet espace a été créé ou modifié par une version plus récente du logiciel », `WORKSPACE_TOO_NEW`) : mettez ce poste à jour.
  En équipe, un viseur dont le compte n’est lié à **aucune personne** de la liste en est averti au-dessus du tableau (l’outil ne reconnaît pas ses
  propres temps), et la ligne d’une personne sans compte qui porte le nom de son compte le dit aussi ; rien n’est refusé, mais un visa qu’il aurait
  posé sur ses propres temps cesse de compter dès que son compte est relié à sa personne ;
- **Retirer le visa** : la période redevient « à viser » et se corrige ;
- **Refuser**, avec un **motif obligatoire** d’une ligne (500 caractères au plus) : la personne lit le motif dans sa feuille de temps ; la période
  n’est pas verrouillée ; dès qu’un temps de cette période est saisi, corrigé ou retiré, le refus est levé et la période repasse « à viser ».
  « Retirer le refus » le lève aussi. Le motif n’est lu que par la personne et par le viseur : jamais au Journal, dans un export « sans les noms
  des autres », ni dans un envoi à l’assistant.

Les temps sont **comptés tout de suite**, visés ou non : réalisé, reste à faire, charge, coût. Au responsable, le pied du tableau dit la part qui
n’est pas visée (« dont 3 h non visées », « dont 1,5 j non visé »), période refusée comprise. Le Journal du projet ne garde **aucune ligne** pour un
visa, un refus, leur retrait ou leur levée : un Observateur qui lit le Journal n’y voit ni la personne visée ni l’état ; la trace (qui, quand)
reste avec le visa. Une période d’un autre réglage reste ce qu’elle est : un visa posé à la semaine garde ses jours verrouillés si le réglage passe
au mois, et une période qui chevaucherait un visa déjà posé ne se vise pas (retirez d’abord ce visa). Une période sans aucun temps ne se vise pas.
Repasser en « Pas de validation » garde les visas comme trace et lève le verrou. Après la fusion de deux personnes, les visas suivent la personne
gardée ; une période visée qui reçoit des temps de l’autre personne perd son visa. Effacer les temps d’une personne retirée efface aussi ses visas.
**Limites** : réglage et visas sont **propres à ce poste**, comme les temps — le viseur ne vise que les temps saisis sur son poste ; la question de
qui est le « chef de projet » qui vise reste à trancher avec le sujet « équipe et droits » (aujourd’hui : le droit « Saisir les temps d’une autre
personne », sans aucun changement de rôle).

**Prévu, réalisé, reste à faire, écart.** Le tableau du bas donne, pour chaque élément que vous lisez :

- **prévu** : la charge saisie sur l’élément ;
- **réalisé** : la somme des temps saisis, toutes personnes confondues ;
- **reste à faire** : prévu moins réalisé, jamais négatif. La personne en charge de l’élément, ou un responsable du projet, peut le **réestimer** : la
  valeur réestimée passe alors avant le calcul, et le tableau dit qui l’a réestimée et quand. « Revenir au calcul » la retire ;
- **écart** : réalisé plus reste à faire, moins prévu. Il est écrit en toutes lettres (« au-delà du prévu », « en deçà du prévu »).

Un élément terminé a un reste à faire nul ; un élément annulé n’en a pas. Un temps se saisit encore sur un élément terminé ou annulé (par exemple un
temps saisi en retard, après la clôture de l’élément) : la grille range ces éléments dans le groupe **Terminés et annulés**, sous les éléments
ouverts, replié par défaut (il s’ouvre de lui-même quand il porte un temps de la semaine affichée). Un élément **terminé** compte dans la **charge
totale** (le prévu) et dans la **charge réalisée** (le réalisé), pas dans la **charge restante** : son reste est nul. Un élément **annulé** est retiré
du prévu : sa ligne garde son prévu, écrit « retiré du prévu (élément annulé) », mais il n’entre pas dans la charge totale ; les temps déjà faits
restent dans la charge réalisée ; il n’a ni reste ni écart. Par exemple, 10 h prévues et une tâche annulée après 3 h : la charge totale perd les 10 h,
la charge réalisée garde les 3 h. Le pied du tableau dit les trois chiffres : charge totale, charge réalisée, charge restante. Quand un élément annulé porte des temps, une phrase sous le tableau rappelle que l’écart total ne se recalcule donc pas à la main depuis ces trois chiffres (l’annulé n’a ni reste ni écart). Un élément sans charge prévue montre seulement son réalisé. Les temps d’un élément
mis à la corbeille ne comptent plus ; ils ne sont pas effacés et reviennent si l’élément est restauré.

Si une personne est **retirée de la liste**, ses temps restent comptés dans le réalisé, sans nom ; un responsable du projet peut les effacer. Si la méthode
du projet change d’unité de charge, les temps saisis dans l’ancienne unité ne sont ni comptés ni convertis, et l’écran le dit : saisissez-les de nouveau.

**Prévu par personne.** Quand un élément est affecté à plusieurs personnes (rubrique « Ressources »), le prévu de chacune est sa part de la charge :
10 jours, Marie à 60 % et Paul à 40 %, donnent 6 jours prévus pour Marie et 4 pour Paul ; la part non affectée revient à la personne en charge de
l’élément. Sans affectation, tout le prévu est à la personne en charge. Vous lisez votre propre prévu à côté de vos temps (« 1 sur 6 prévus pour
moi ») ; un responsable du projet lit, dans « par personne », le réalisé et le prévu de chacun (« 4 j passés, 6 j prévus »). Ce sont deux nombres côte
à côte, sans classement ni appréciation : l’écart se lit par élément. Le prévu des autres personnes vient des affectations : avec un rôle sur mesure
qui saisit pour les autres sans lire les ressources du projet, « par personne » ne donne que le réalisé ; votre propre prévu vous reste affiché.

**Le reste à faire dans la rubrique « Charge ».** Dès qu’un élément non terminé a des temps passés ou un reste à faire réestimé, la rubrique « Charge »
compte son **reste à faire** à la place de sa charge entière : 10 jours prévus et 4 jours passés comptent pour 6 jours. Ce reste est réparti à
partir d’aujourd’hui, ce jour compris, jusqu’à la fin de l’élément (un début à venir est gardé) : le travail du jour compte au jour même. Il est réparti selon les parts des personnes affectées : 6 jours restants, à 60 % et
40 %, donnent 3,6 jours et 2,4 jours. Un élément sans aucun temps compte pour sa charge entière, qui est son reste. Un élément **en retard** (sa
fin, ou sa seule date, est avant aujourd’hui ; une fin aujourd’hui reste planifiée aujourd’hui) qui garde un reste est compté « non planifié » : son reste n’est reporté sur aucune date, et une
phrase de l’onglet le dit. Il est listé à part, sous **« En retard, à replanifier »**, dont chaque ligne ouvre la rubrique « Temps », section « À replanifier » ; la charge sans date reste sous « Charge non planifiée (sans date) », et la colonne « Non planifiée » dit « dont … en retard » pour chaque personne (la fiche ressource dit aussi ce reste en retard). Chaque élément en retard est marqué par la charge du projet elle-même : l’onglet ne lit jamais la charge partagée du portefeuille, et un compte qui ne lit que ce projet, ou qu’une partie de ses éléments, voit la même séparation sur les éléments qu’il lit. Si ces marques ne redonnent pas la part en retard dite pour chaque personne, l’écran montre une seule liste « Charge non planifiée (en retard ou sans date) » qui dit la part en retard, sans distinguer les éléments. C’est vrai aussi d’un élément en retard **sans aucun temps** : sa charge entière est « non planifiée », et il figure
dans la section « À replanifier » de la rubrique « Temps » (les deux listent les mêmes éléments). Un reste nul ne compte plus. Un compte qui ne lit qu’une partie des éléments voit la même règle, sur les seuls éléments
qu’il lit. La rubrique « Charge » montre le travail qui **reste à faire** : un élément terminé n’y compte **jamais**, ni un élément annulé, même si la
méthode coche « compter les terminés » ; cette case n’a plus d’effet sur la rubrique « Charge », ni sur la charge partagée du portefeuille.

**À replanifier.** En tête de la rubrique « Temps », la section **À replanifier** liste les éléments ouverts dont la fin (ou la seule date) est
passée et qui gardent un reste à faire : « 3 éléments à replanifier : leur fin est passée et il leur reste du travail ; mettez leur date à jour
pour réduire l’écart ». Leur reste reste compté « non planifié » dans la rubrique « Charge », qui renvoie à cette section. L’alerte porte sur un
élément, jamais sur une personne. Pour chaque élément, deux **propositions de date de fin**, calculées par le produit — aucune ne vient de
l’assistant —, avec la règle et les nombres employés :

- **au rythme prévu** : le prévu divisé par les jours de travail de la période prévue (du début à la fin) donne un rythme par jour ; la date
  proposée est le jour de travail où le reste est épuisé à ce rythme, à partir d’aujourd’hui inclus. Par exemple, 10 jours prévus sur 10 jours
  de travail donnent 1 jour par jour : 6 jours restants finissent le 6e jour de travail à partir d’aujourd’hui, week-end sauté ;
- **selon la capacité** : la capacité de la personne en charge (sa fiche, même unité, même période), divisée par les
  jours de travail d’une **semaine normale** (ou d’un mois normal) de son rythme de travail, sans fermeture ni jour férié — une semaine entamée,
  fermée ou réduite fausserait le rythme ; même calcul, et les jours fermés ne comptent pas pour épuiser le reste. Par exemple, 2 jours par
  semaine de 5 jours donnent 0,4 jour par jour de travail, même si la semaine suivante est fermée du lundi au jeudi. Un rythme de deux semaines
  compte pour leur moyenne. Cette capacité ne tient pas compte des autres charges de la personne. Si la charge du projet n’est pas lisible par
  votre compte, la phrase dit « capacité non lue ».

Une proposition dont le reste ne finit pas dans les **10 ans** à partir d’aujourd’hui n’est pas faite, et la phrase le dit. La personne en
charge est reconnue sous toutes les écritures de son nom (liste des personnes) ; la mention « affecté à plusieurs personnes » vient des
affectations de la rubrique « Ressources » (lues à l’ouverture de l’onglet, et de nouveau quand une affectation du projet change).

Les jours de travail sont ceux de la personne en charge, sinon ceux de l’équipe ; s’ils ne sont pas lus, chaque jour du calendrier compte, et la
phrase le dit. Un élément affecté à plusieurs personnes est calculé avec les jours et la capacité de la personne en charge. Sans prévu, sans date
de début, sans capacité ou sans aucun jour de travail sur la période, la proposition n’est pas faite et la phrase dit pourquoi : aucune date
n’est inventée. **Appliquer cette date** écrit la nouvelle fin comme une modification ordinaire de l’élément (Journal de l’élément, copie sur
les autres postes comme tout élément) ; le bouton n’est offert qu’à un compte qui peut modifier les éléments du projet, sans condition. Un refus
(projet clos ou prêté, élément modifié entre-temps) est affiché tel quel, et rien n’est changé. **Ne pas appliquer** ferme la proposition sans
rien garder : l’élément revient dans la liste tant que sa fin reste passée. **Limite** : un compte qui ne lit qu’une partie des éléments du projet
ne voit pas cette section.

### Dans Mon travail : la semaine de tous vos projets

L’écran **Mon travail** montre, après ses encarts, le bloc **Mes temps de la semaine, tous projets** : vos propres temps de la semaine en cours,
sur tous les projets actifs que vous lisez et dont la méthode configure la charge. Seuls vos temps saisis sur ce poste, dans les projets que vous
pouvez lire, sont montrés.

Le bloc est **replié** : il donne le total de la semaine et le bouton **Saisir mes temps de la semaine**. Déplié, il montre une seule grille :

- un **groupe de lignes par projet** (rangés par nom), avec son unité ; dans chaque projet, les éléments **dont vous avez la charge** et ceux qui
  **portent déjà un temps** de la semaine ; les autres éléments que vous lisez sont dans **Autres éléments**, et les terminés ou annulés sans temps
  dans **Terminés et annulés** : dépliez ces groupes pour y saisir ;
- une colonne par jour, du lundi au dimanche ; « Semaine précédente », « Semaine suivante » et « Aller à la semaine du » changent de semaine ;
- un total par élément, par projet et par jour. Les **unités ne sont ni converties ni additionnées** : avec un projet en heures et un autre en
  jours, le total du jour se lit « 7 h · 0,5 j ».

**Enregistrer la semaine** enregistre **projet par projet**, vos temps seulement. Si un projet ne peut pas être enregistré (clôturé entre-temps,
droit retiré), les autres le sont quand même : le bloc dit lesquels sont enregistrés, lesquels ne le sont pas et pourquoi, et garde à l’écran la
saisie du projet non enregistré tant qu’il reste affiché.

Ce que le bloc ne fait pas, et ses limites :

- il ne montre rien d’un projet ou d’un élément que vous ne lisez pas : ni son nom, ni ses temps dans un total ;
- la saisie n’est offerte dans un projet que s’il se modifie encore et si l’un de vos rôles porte, sans condition, le droit « Saisir ses propres
  temps passés » dans ce projet ; sinon ses lignes se lisent, avec la raison ;
- vous ne saisissez que **vos** temps : pour une autre personne, un responsable passe par la rubrique « Temps » du projet ;
- **rien ne se vise ici** : personne n’approuve ses propres heures. Un jour couvert par un visa est verrouillé et le bloc le dit ; une période
  refusée affiche son motif ; viser, refuser ou retirer un visa se fait dans la rubrique « Temps » du projet, par un autre compte ;
- les **notes** ne se saisissent pas ici : une case qui en porte une le signale (✎), et vider cette case retire aussi sa note — le bloc le dit
  avant l’envoi ; pour écrire une note, passez par la rubrique « Temps » du projet ;
- un temps saisi un jour non travaillé est accepté et signalé, comme dans l’onglet ;
- un compte **rattaché à aucune personne** de la liste des personnes ne peut pas saisir : le bloc le dit une fois, et ne crée aucune personne ;
- les cases **non enregistrées** ne sont gardées nulle part : elles sont perdues si vous changez de semaine, quittez « Mon travail », changez de
  compte ou fermez l’application ;
- le bloc est placé **après les encarts** de « Mon travail » ; « Personnaliser » ne le déplace pas et ne le masque pas ; il se replie à chaque
  ouverture de l’écran. Il n’apparaît pas quand il n’a rien à montrer (aucun projet actif lu qui suive les temps, ou aucun droit de saisir nulle
  part et aucun temps de la semaine) ;
- les projets clôturés ou archivés n’y figurent pas ; une copie rendue non plus ; les projets dont la méthode ne configure pas la charge sont
  seulement comptés (« N projets ne suivent pas les temps ») ;
- comme tous les temps, ceux du bloc sont **propres à ce poste**.

Limites : les temps sont **gardés sur ce poste** et ne sont pas encore copiés sur les autres postes de l’équipe — la charge d’un projet peut donc
différer d’un poste à l’autre tant que les temps n’y sont pas les mêmes ; la **charge partagée du portefeuille** applique la même règle du retard
(un élément ouvert dont la fin est passée y est « non planifié », comme dans la rubrique « Charge »), et elle reprend les temps et les restes à faire (voir
« Charge partagée du portefeuille » ci-dessus) ; le Studio propose encore la case « compter les terminés », qui n’a plus d’effet ni sur la charge ni sur le coût ; la **charge totale par personne** de la rubrique « Ressources » compte, elle, les éléments **terminés**
(c’est la charge totale), alors que la rubrique « Charge » montre le reste à faire, terminés exclus : les deux chiffres diffèrent donc d’autant ; la feuille de temps commune à tous les projets est celle de « Mon travail », pour ses propres temps seulement (voir ci-dessus) ; il n’y a pas
d’export des temps ; après la fusion confirmée de deux personnes de la liste, les temps de la personne absorbée **suivent la personne gardée** (même élément et même
jour : additionnés ; ni la date ni l’auteur de la saisie ne changent ; un visa dont la période reçoit ainsi des temps est levé, sans ligne au Journal),
sauf dans un projet clôturé, archivé ou supprimé — rien n’y est réécrit, aucun visa n’y bouge, et rouvrir le projet ensuite ne rattrape rien — et, en
équipe, sauf si la personne gardée est celle du compte qui fusionne : ces temps restent alors comptés sous « personne retirée de la liste », de même
qu’un temps saisi dans une autre unité le même jour sur le même élément (jamais converti) ; défaire la fusion ne rend pas les temps, la personne ou
un responsable corrige la grille au besoin ; un compte qui tient la liste peut encore fusionner vers une personne sans compte puis lier son propre
compte à cette personne, et lire alors ces temps comme les siens (sujet « équipe et droits », non réglé) ; un projet donné à un autre poste (prêt)
n’est pas traité à part : les temps y suivent comme dans un projet actif ; une personne liée à deux comptes n’est pas reconnue ; les affectations de
la rubrique « Ressources » suivent une fusion autrement (à la lecture, par le nom), sans ces exceptions ; si un élément et ses sous-tâches portent chacun une charge, le prévu est compté deux fois dans les totaux.

## Au tableau de bord

Les encarts « Risques principaux » et « Budget » résument la situation et ouvrent les onglets détaillés. L’encart
« Budget » montre aussi l’alerte de dépassement du payé d’une ligne que votre compte lit ; l’export du tableau de bord la
nomme « Dépassement à expliquer » (cause obligatoire) ou « Dépassement du commandé » (cause facultative) (chantier BAO-8,
relance 1 de l’étape 4a : intégrée et vérifiée sur le produit assemblé (Linux, vérification complète du 2026-11-25) ; Windows non vérifié).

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

**Registre, impression et export.** L’exemple ajoute la vue liste « Registre des marchés ». Elle est un onglet de la
rubrique « Marchés et achats », à côté de « Suivi des marchés » (elle n’a plus de rubrique à elle) : on l’y imprime et on
l’exporte comme toute vue. Il n’existe pas d’export PDF ou Excel propre aux marchés.

**Échéances dans les rappels.** La date de fin du marché d’exemple est son « échéance » : un marché ouvert dont la fin
approche entre dans « Échéances proches » du centre « Rappels », puis « En retard ». **Passez un marché terminé à l’état
« Soldé »** : sinon il reste « en retard » au tableau de bord.

**Préavis dans les rappels.** La date limite de préavis d’un marché **ouvert** (ni soldé, ni annulé) figure dans le groupe
« Échéances des modules » du centre « Rappels », sous le titre « Préavis du marché : … », dès qu’elle est passée ou
qu’elle tombe aujourd’hui ou dans les 3 prochains jours de travail (même compte et même calendrier que les autres rappels :
celui de la personne responsable, sinon l’équipe). Elle compte dans la notification du bureau (« échéances de modules »).
L’horizon du préavis réglé dans la méthode ne joue que pour l’alerte de l’onglet et de l’encart, pas pour les rappels.
Un marché déjà présent dans un groupe précédent (sa fin est proche ou passée) n’y revient pas une seconde fois. Sans le
droit de lire les marchés et achats dans le projet, aucune ligne de préavis ni aucun nombre.

**Au Studio.** Dans l’onglet « Types d’éléments » du brouillon, la rubrique « Marchés et achats » propose « Partir de
l’exemple recommandé », puis le choix des champs du marché, le seuil d’alerte du plafond, l’horizon du préavis, la part
des avenants signalée, la devise et vos seuils. Les avenants, pièces et fournisseurs se règlent dans « Autres blocs
conservés tels quels ».

**Date de paiement des factures.** Le type « Facture » de l’exemple a un champ « Date de paiement ». **Écrivez la date de
paiement une fois la facture payée.** Dans le tableau des pièces d’un marché, la colonne « Remarque » dit « Payée le
JJ/MM/AAAA », ou « Non payée » si le champ est vide. Une date de paiement à venir est comptée telle qu’elle est saisie. Une
facture compte toujours dans le **facturé** du marché, payée ou non : la date de paiement ne change ni les montants ni les
alertes du marché. Au Studio, la rubrique « Marchés et achats » propose un choix « Date de paiement » (champs date) pour
chaque type de facture du bloc ; laissé vide, aucune facture de ce type n’est dite payée, et rien n’est affiché. Une
méthode qui a déjà appliqué l’exemple avant cette version n’est pas changée : ajoutez le champ au type « Facture » et
choisissez-le au Studio.

**Raccord au budget.** Les commandes et factures liées à une ligne budgétaire sont montrées **sous** la ligne, dans
l’onglet Budget et dans l’export du budget, à côté des montants saisis, qui ne sont jamais remplacés : par ligne liée, le
nombre de commandes, le facturé et la part payée (« dont payé »). Facturé ne vaut jamais payé : « dont payé :
1 000 € » ne compte que les factures qui ont une date de paiement ; « dont payé : non connu » quand aucun type de facture
lié ne désigne la date de paiement ; entre les deux, le montant payé suivi du nombre de factures d’un type sans date de
paiement. Si le montant saisi diffère des pièces, la ligne porte « Écart avec les pièces : … » ; l’écart est dit sur la
ligne seulement, sans alerte du projet ni total modifié. Cet affichage est intégré et vérifié sur le produit assemblé (chantier BAO-8, sous-étape 4c-3 ; Linux,
vérification complète du 2026-11-27 ; Windows non vérifié) : voir « Par année et par nature », « Pièces d’achat liées à une ligne ».

**Droits.** Lire les marchés et achats relève du groupe « Budget et charge » (« Lire les marchés et achats »). En équipe,
un compte ne voit que les marchés, avenants, pièces et fournisseurs qu’il a le droit de lire : un fournisseur ou un devis
illisible n’apparaît nulle part dans la réponse, et les alertes d’un objet illisible sont retirées.

**Limites.**

- Comme pour le budget, les **montants d’un marché lisible** (commandé, facturé, avenants…) restent ceux du projet entier,
  même pour un compte qui ne lit pas toutes les pièces (en attente d’une décision sur les agrégats).
- Les montants des marchés et des pièces ne sont **pas encore classés comme « montants »** pour l’envoi à une IA : seuls
  ceux désignés par le budget le sont (demande en cours). Décochez l’envoi de ces types d’éléments si besoin.
- En équipe, **mêmes versions sur tous les postes** : un poste d’une version antérieure lit un bloc qui désigne une date de
  paiement comme « configuration invalide ».
- L’assistant d’administration ne connaît pas le bloc « modules.procurement » ; au Studio, il figure parmi les « autres
  blocs conservés tels quels ».
- Export anonymisé : le **contact** d’un fournisseur (champ « personne ») est pseudonymisé, mais **le nom du fournisseur**
  (titre de l’élément, par exemple un entrepreneur individuel) et un courriel ou un téléphone saisis dans un champ texte
  restent en clair.

## Analyses du projet

La rubrique **Analyses** (famille « Piloter » du menu du projet) range des analyses du projet, **selon la méthode** du projet. Une analyse est un
**instantané** saisi par une personne : rien n’y est recalculé seul, rien n’y est décidé, rien n’est écrit dans le registre des décisions.

**Où l’onglet apparaît.** Il est présent :

- dans les projets d’une **méthode complète** de la bibliothèque (méthodes prêtes à l’emploi : Étapes contrôlées, Management de projet, Cycle en V,
  Services et changements, Agile itératif, Agile à échéance fixe, Équipes d’équipes agiles, Scrum, Kanban, Hybride), sans réglage ;
- dans les projets d’une méthode dont le Studio a coché la case **« Onglet « Analyses » dans les projets de cette méthode »** (onglet « Types
  d’éléments » du brouillon ; la case ajoute le bloc « modules.analyses », qui ne porte aucun réglage) ;
- dans tout projet qui **a déjà des analyses**, archivées comprises : aucune analyse n’est cachée.

Il est **absent par défaut** des méthodes simples fournies avec le logiciel (Méthode simple, Méthode par phases, Méthode vierge, Tableau libre) et
des méthodes de l’espace qui n’ont pas la case : un onglet de plus peut alourdir une méthode simple, surtout pour une personne qui débute.

Une **copie** d’une méthode de la bibliothèque faite dans le Studio garde l’onglet : la case y arrive cochée (décochez-la si les projets de la
copie n’en ont pas besoin).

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
  part en barres et la part cumulée en courbe (en pour cent, avec le repère des 80 %), avec ses données en tableau ; les nombres sont
  dans le tableau seulement.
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
- **Matrice de décision** : des **critères** (« Ajouter un critère » : un nom, un poids de 1 à 10, un sens « plus haut = mieux » ou « plus haut =
  moins bien », pour un coût ou un délai par exemple), des **options** (« Ajouter une option ») et une **note de 1 à 5** par option et par critère
  (case « non notée » possible). Aucun critère n’est proposé d’office. Le **score pondéré** de chaque option est calculé sur le poste, à chaque
  lecture, par la **même règle que le score des priorités du portefeuille** (chapitre 7) : valeur d’une note = (note − 1) / 4, et 1 − cette valeur
  pour un critère « plus haut = moins bien » ; score = somme des poids × valeurs, divisée par la somme des poids, en pour cent du score maximal.
  Le tableau du résultat classe les options du plus haut score au plus bas, avec un **rang proposé** ; deux scores égaux partagent le rang et sont
  dits « à égalité », dans l’ordre de saisie. Une option à qui il manque une note est dite **« incomplète »** (« Incomplète : 1 note sur 2 »), sans
  score ni rang : une note absente n’est jamais comptée comme 0.
  - **Ce score aide à comparer ; il ne décide pas.** L’écran l’écrit à côté du score. La matrice ne retient aucune option, n’a pas de bouton
    « Décider » et n’écrit rien dans le registre des décisions : la décision reste à prendre par les personnes, par le chemin habituel du projet.
    Seuls les critères, les options et les notes sont gardés ; le score n’est pas enregistré.
  - Renommer un critère garde ses notes ; retirer un critère retire ses notes. Les critères et options sans nom ni note ne sont pas gardés à
    l’enregistrement.
- **Dossier d’opportunité** : quatre sections de texte courtes (**contexte et enjeux**, **options étudiées**, **risques principaux**,
  **recommandation**), une **matrice de décision du projet citée** (facultative, choisie dans la liste des matrices du projet) et le calcul du
  **retour sur investissement**. Le dossier ne décrit pas le besoin détaillé : celui-ci reste dans la Note de cadrage.
  - **Montants tapés** : la devise (une seule, jamais convertie ; « € » proposé), l’investissement de départ, puis les gains et les coûts de
    chaque année (« Ajouter une année » ; la durée est le nombre d’années). **Rien n’est repris du budget** dans ces montants : sans
    rapprochement figé, le dossier ne contient que ce qui y a été tapé.
  - **Rapprochement avec le budget** (facultatif, seulement sur un poste en mode individuel qui lit le budget) : « Rapprocher du budget » montre
    à côté des hypothèses tapées le prévu, l’enveloppe, l’engagé, le réalisé et le coût final estimé du jour, avec l’écart à l’investissement ;
    « Figer ce rapprochement » en garde dans le dossier, et donc dans l’historique du projet, une copie datée et signée (à enregistrer), sans
    jamais remplacer les montants tapés. Sur ce poste en mode individuel, le PDF du dossier imprime aussi le rapprochement figé, avec ses montants du jour
    où il a été figé (jamais ceux du budget d’aujourd’hui). En équipe, il n’est pas offert, et l’écran comme le PDF n’en montrent que la date et
    l’auteur, même à un compte qui lit tout le budget : ses montants ne sont pas encore réservés par Project OS aux comptes qui lisent tout le
    budget.
  - Le résultat est calculé sur le poste à chaque lecture, avec ces définitions (écrites aussi à l’écran et dans le PDF) :
    - **gain net** = somme des gains − somme des coûts − investissement de départ ;
    - **retour en pour cent** = gain net ÷ (investissement + somme des coûts) ; « sans objet » si ce total est nul ;
    - **délai de retour** = premier mois où le cumul atteint ou dépasse zéro, les gains et les coûts d’une année étant répartis par douzièmes.
      Exemple : dépense 12 000 €, gain 6 000 € par an → remboursé au 24ᵉ mois. Sinon : « non remboursé sur la durée » ; « sans objet » si
      l’investissement et les coûts sont nuls (rien à rembourser) ;
    - **valeur actuelle nette** = −investissement + somme, année par année, de (gain − coût) ÷ (1 + taux)ⁿ ; calculée **seulement si un taux
      d’actualisation est saisi** (aucun taux par défaut ; taux 0 : égale au gain net). Laissé vide : « non calculée : aucun taux saisi ».
  - Un tableau donne, pour chaque année, les gains, les coûts et le **cumul en fin d’année**, investissement déduit.
  - **Exporter en PDF…** (si votre compte peut exporter le dossier) : choisissez l’emplacement ; le PDF (A4 portrait) reprend la **version
    enregistrée** (le bouton attend que vos modifications soient enregistrées) : sections, retour sur investissement, cumul par année, définitions et,
    si une matrice est citée, son classement avec la phrase « Ce score aide à comparer ; il ne décide pas. ». Une matrice citée archivée ou absente
    est dite par une phrase, sans ses scores ; un dossier archivé s’exporte, avec la mention « archivée ». Le fichier n’est jamais écrit dans le
    dossier de l’espace ; un fichier existant n’est remplacé que si vous le confirmez. Le PDF n’a pas de graphique : le cumul est un tableau.

Bornes (refus expliqué) : titre de 200 signes au plus ; ligne de 500 signes au plus ; 50 lignes par case d’une SWOT ; 50 catégories d’une Pareto, aux
libellés distincts, chacune avec un nombre entier de 0 à 1 000 000 000 ; 12 familles d’une Ishikawa, aux noms distincts, et 50 causes par famille ;
effet de 500 signes au plus ; matrice de décision de 20 critères et 20 options au plus, aux noms distincts, poids entier de 1 à 10, note entière de
1 à 5 (bornes du score des priorités du portefeuille) ; dossier d’opportunité : section de 4 000 signes au plus, durée de 1 à 30 ans, montants de 0 à
1 000 000 000 au centime, devise de 10 signes au plus, taux de 0 à 100 % (0 admis) ; contenu d’une analyse de 64 Kio au plus ; 200 analyses par
projet, archivées comprises.

**Tableau ou dessin.** Une Ishikawa et une matrice de décision portent, en haut de leur contenu, deux boutons **« Tableau »** et
**« Dessin »** (le bouton choisi est enfoncé ; utilisables au clavier, Tab puis Entrée ou Espace). Le tableau reste la vue par défaut.

- **Ishikawa en dessin** : l'effet à droite, les familles au-dessus et au-dessous, leurs causes en colonne ; une image, avec son plan textuel
  dessous. Chaque famille est reliée directement à l'effet (pas d'arête centrale au trait près). Un texte de plus de 300 signes est raccourci dans
  le dessin (« … ») : l'écran le dit, et le texte complet reste dans le tableau.
- **Matrice en dessin** : un second choix, **« Barres des scores »** (par défaut) ou **« Grille colorée »**. Les barres montrent le score pondéré
  de chaque option (même calcul que le tableau ; une option incomplète montre « — », jamais 0 ; « Ce score aide à comparer ; il ne décide pas. »
  reste écrit) ; leurs données sont sous « Voir les données du graphique ». La grille garde la note écrite dans chaque case, teintée de la moins
  bonne (claire) à la meilleure note (foncée) **dans le sens du critère**, écrit dans l'en-tête de colonne ; une case non notée est neutre (« — »).
- En lecture, le dessin remplace le tableau qu'il montre ; pendant la saisie, les champs restent et le dessin vient en plus, tel que
  l'enregistrement le garderait (lignes vides retirées) ; un contenu qui serait refusé n'est pas dessiné.
- Le choix est **le vôtre** : gardé pour votre compte (sur ce poste seulement si ce poste ne peut pas enregistrer votre disposition dans
  l'espace), retrouvé à la prochaine ouverture, jamais dans l'analyse : les autres personnes voient la vue qu'elles ont choisie. Sans compte
  choisi, le choix vaut pour la session et l'écran le dit ; un enregistrement impossible est dit aussi.

Droits : lire les analyses suit la lecture du projet ; créer, modifier, archiver et restaurer demandent le droit de modifier le projet (groupe
« Projets ») ; exporter un dossier d’opportunité en PDF est une lecture (« Exporter un dossier d’opportunité en PDF », groupe « Projets »), offerte
aussi sur un projet clos ou une copie. Un projet clos, une copie ou une copie rendue se lisent sans bouton. Une analyse voyage avec le fichier du projet (prêt). Une modification faite sur un autre poste avant la clôture du projet y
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
graphique de Pareto est en pour cent seulement (les nombres, avec leur unité, sont dans le tableau : le graphique commun n’a qu’un axe) ; le dessin de l’Ishikawa relie chaque famille directement à l’effet (pas d’arête centrale au trait près) ; le
dossier d’opportunité ne reprend aucun montant du budget (tout est tapé ; un rapprochement figé en garde une copie à part) ; ses textes, comme ceux des autres analyses, sont gardés dans
l’historique du projet à chaque modification ; la limite de l’archivage refusé (ci-dessus) vaut aussi pour un dossier ; le PDF du dossier n’a pas
de graphique.
