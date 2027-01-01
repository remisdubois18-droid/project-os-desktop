# 6. Risques et budget

[Retour au sommaire](README.md)

Ce chapitre vous aide à suivre ce qui menace un projet, ce qui s’y décide et ce qu’il coûte. Il décrit aussi la charge des personnes, la
**Liste des personnes**, les temps passés, les marchés et les analyses du projet.

| Vous voulez… | Lisez |
|---|---|
| Suivre un risque, un problème ou une hypothèse | « Risques », puis « RAID » |
| Garder les décisions et ce qu’elles entraînent | « Registre des décisions » |
| Suivre ce qui est prévu, commandé et payé | « Budget » |
| Voir qui a trop de travail | « Charge et capacité » |
| Compter le coût des personnes | « Ressources : taux, affectations et coût » |
| Noter les heures ou les jours passés | « Temps passés » |
| Suivre un marché ou un achat | « Marchés et achats » |
| Chercher la cause d’un problème | « Analyses du projet » |

**Ce qui est déjà prêt :**

- La **Méthode simple** et la **Méthode par phases** suivent les risques, les décisions et le budget sans aucun réglage.
- Dans ces deux méthodes, l’enveloppe du budget est le champ **Budget envisagé** de la fiche du projet. Aucun seuil d’alerte n’y est réglé.
- Dans la **Méthode par phases**, une commande ou une facture reliée à une ligne du budget y est comptée.
- Les cinq méthodes prêtes **par type de projet** suivent aussi le coût d’un risque, sa revue, les virements et la réserve.
- Les dix méthodes prêtes **par façon de gérer** ont moins de champs : ni coût d’un risque, ni revue, ni virement, par exemple.
  Un champ décrit ici manque ? Voyez « Régler les risques et le RAID dans le Studio » ou « Régler le budget dans la méthode ».
- Le seuil d’alerte du budget et le suivi de la charge se règlent dans le Studio, onglet **Modules**. Voir le [chapitre 3](03-methodes-studio.md).

Les échelles, les seuils et les catégories montrés ici sont des exemples. Votre méthode peut en avoir d’autres.

## Risques

Un risque est un événement qui peut arriver et changer le projet. Ouvrez le volet **Risques et décisions** du projet, puis la rubrique **RAID**.
La section **Risques** est en haut.

### Ajouter un risque

1. Cliquez sur **+ Risque**.
2. Écrivez le titre, puis choisissez la **Probabilité** et l’**Impact**. La criticité, c’est-à-dire l’importance du risque, se calcule seule.
3. Choisissez le **Propriétaire** : la personne qui suit le risque.
4. Cliquez sur **Créer**.

Un risque commence à « Identifié ». Les boutons de sa fiche le font avancer. Dans la Méthode simple et la Méthode par phases :

- **Traiter** demande d’abord une **Stratégie de traitement**, par exemple « Réduire ». Écrivez aussi le **Plan de traitement**.
- **Clore** et **Écarter** demandent un commentaire. Le risque quitte alors la liste.
- **Rouvrir** remet un risque clos ou écarté à « Identifié », avec un commentaire.

Pour revoir les risques clos, choisissez **Tous les statuts (y compris terminés et annulés)** dans **Sélection**, en haut de la page.

### Lire la liste et la matrice

- La **liste** va du risque le plus critique au moins critique. La personne en charge est écrite sous le titre.
- La **matrice**, dessous, montre les mêmes risques selon leur probabilité et leur impact. Le niveau de chaque case est écrit et coloré.
- Cliquez sur une référence, dans la liste ou dans une case, pour ouvrir la fiche.
- **Non cotés** réunit les risques sans probabilité ou sans impact. La matrice paraît dès qu’un risque a les deux.
- **Comment la cotation et le niveau sont calculés** explique la criticité et les seuils.

![Quatre risques, du critique au faible : la liste et la matrice](images/img-risques.webp)

**Choisir les colonnes.** Au départ, la liste montre la référence, le titre, le traitement, le niveau et l’état. **Colonnes affichées**,
sous la liste, en ajoute : personne en charge, date, probabilité, impact, criticité, stratégie, famille, coût… Votre choix est gardé sur ce poste.
**Remettre les colonnes d’origine** l’annule.

**Voir le niveau ailleurs.** Dans le Studio, onglet **Vues**, une liste de risques peut recevoir la colonne **Niveau de risque**. Un Kanban de
risques écrit ce niveau sur ses cartes.

### Menace ou opportunité

Un nouveau risque est une menace. Une opportunité, elle, aide le projet si elle arrive : une aide financière, une remise, un gain de temps.
Choisissez-la dans le champ **Menace ou opportunité** de la fiche.

- Dans la liste, le mot « Opportunité » remplace le niveau.
- Elle ne figure pas dans la matrice.
- Son gain vient en moins dans le coût probable.
- Elle a ses propres stratégies : exploiter, améliorer, partager.

### Traiter un risque

La colonne **Traitement** montre les actions et les problèmes reliés au risque. Elle propose deux boutons, présents aussi sur la fiche :

- **Créer une action de traitement** crée une action reliée au risque. Sa description reprend le risque et les mesures prévues.
- **Le risque s’est réalisé** crée un problème relié, avec le titre, la description et les mesures du risque.

Ensuite, ouvrez l’élément créé pour choisir la personne et l’échéance. Le risque garde son statut : changez-le vous-même dans sa fiche.

**Annuler**, proposé juste après, met l’élément créé à la corbeille et retire le lien. Si vous l’avez déjà modifié, il est gardé.

### Avant et après traitement

La fiche dit aussi ce qui restera du risque une fois traité. Ouvrez **Après traitement**, puis remplissez **Probabilité après traitement** et
**Impact après traitement**.

Au-dessus de la matrice, les boutons **Avant traitement** et **Après traitement** montrent alors les deux situations.
Un risque sans ces deux champs garde sa case.

### Coût probable et réserve conseillée

Ces chiffres disent combien d’argent garder pour les imprévus. Remplissez sur la fiche ce que vous savez. Tout est facultatif.

| Partie de la fiche | Champs utiles au calcul |
|---|---|
| **Coût et délai** | **Coût ou gain si le risque arrive**, **Délai si le risque arrive (jours)**, **Coût du traitement** |
| **Après traitement** | **Probabilité après traitement**, **Coût ou gain après traitement** |

En haut de la section **Risques**, vous lisez l’essentiel. Seuls les chiffres utiles paraissent :

| Chiffre | Ce qu’il dit |
|---|---|
| **Risques ouverts** | Le nombre de risques à suivre, puis le nombre d’opportunités |
| **Niveau « Critique »** | Le nombre de risques au plus haut niveau |
| **Revues en retard** | Le nombre de risques à relire dont la date est passée |
| **Coût probable** | La chance de chaque risque multipliée par son coût, une fois les traitements faits. Dessous : le chiffre sans traitement |
| **Réserve conseillée** | Le montant qui suffit 8 fois sur 10. Dessous : ce que le budget garde déjà, ou ce qu’il lui manque |

Exemple : un risque de 10 000 € qui a 60 % de chances d’arriver compte pour 6 000 €.

Le détail est sous la matrice, dans **Coût probable et réserve conseillée** :

- Le premier tableau compare le coût total sans et après traitement. Il donne la moyenne, puis ce qui suffit une fois sur deux, 8 ou 9 fois
  sur 10, et le pire cas.
- La phrase dessous donne le retard probable, en jours, sans traitement.
- Le second tableau a une ligne par risque. Sa colonne « Coût probable » est le chiffre sans traitement.
- **Gain du traitement** : ce que le traitement évite, moins ce qu’il coûte. Il faut un **Coût du traitement** et une valeur après traitement.
- **À chiffrer** cite les risques sans probabilité ou sans coût.

Le budget n’a pas encore de réserve ? Cliquez sur **Ajouter cette réserve au budget**. Une ligne de budget s’ouvre déjà remplie :
relisez-la, puis cliquez sur **Créer**.

**À savoir :**

- La chance se règle dans la méthode. La Méthode simple et la Méthode par phases comptent : Rare 10 %, Possible 30 %, Probable 60 %, Quasi certain 90 %.
- Le calcul suppose que les risques ne dépendent pas les uns des autres.
- La réserve conseillée n’est jamais plus basse que le coût probable.

### Évolution sur douze mois

Ouvrez **Évolution sur douze mois**, sous la matrice. Des courbes montrent, mois par mois, les risques ouverts et ceux du plus haut niveau.
Une autre montre le coût probable, si des risques sont chiffrés. L’évolution paraît à la fin du premier mois de suivi.

### Relire les risques

Un risque change avec le temps : relisez-le régulièrement. Sur la fiche, ouvrez **Précisions et revue**, puis donnez une date de **Prochaine revue**.

Sous les risques, **Revues des risques** dit où en est chaque risque ouvert :

| Revue | Ce que cela veut dire |
|---|---|
| **En retard** | La date est passée |
| **À faire** | La date tombe aujourd’hui ou dans les 3 prochains jours de travail |
| **Prévue** | La date est plus lointaine |
| **À planifier** | Aucune date n’est donnée |

Une fois le risque relu :

1. Cliquez sur **Marquer revu**.
2. Vérifiez la date proposée pour la prochaine revue. La Méthode simple et la Méthode par phases proposent 30 jours plus tard.
3. Cliquez sur **Confirmer la revue**. La date du jour devient celle de la dernière revue.

La colonne **Après traitement** donne la criticité et le niveau après traitement. Elle écrit « non coté » s’il manque une valeur.

**À savoir :**

- Les jours de travail sont ceux de la personne en charge, sinon ceux de l’équipe.
- Les revues en retard et à faire paraissent dans les [Rappels](21-ma-journee-rappels.md), sous « À revoir dans vos
  projets ». Un risque déjà rappelé pour une autre raison n’y est pas répété.
- La notification de bureau donne seulement un nombre, jamais le titre d’un risque.

## RAID : tout ce qui peut bloquer le projet

La rubrique **RAID** ne contient pas que les risques. Elle réunit six sections :

| Section | Ce qu’elle montre |
|---|---|
| **Risques** | Ce qui peut arriver |
| **Hypothèses** | Ce que le projet tient pour vrai sans l’avoir vérifié |
| **Problèmes** | Ce qui est arrivé et gêne le projet |
| **Dépendances** | Les éléments qui en attendent un autre, même dans un autre projet |
| **Décisions** | Les décisions saisies dans le projet, avec leur raison et leur réunion |
| **Actions** | Les actions, avec le risque qu’elles traitent |

- **Sélection** montre les éléments ouverts, ou tous. À côté du titre d’une section, « 3 sur 4 » veut dire : trois montrés sur quatre.
- **Tri** range par niveau de risque, par date ou par référence. Par niveau, les autres sections suivent la date.
  Un clic sur un titre de colonne range ce seul tableau.
- Un élément ne paraît que dans une seule section.
- Une section sans aucun élément ne montre que son titre et son bouton.

**À savoir :** sur un projet clôturé ou archivé, tout se lit, mais les boutons pour créer, relier ou marquer revu disparaissent.

### Hypothèses

1. Cliquez sur **+ Hypothèse**. Écrivez ce que vous supposez, qui le vérifie et avant quelle date.
2. Si l’hypothèse est vraie, cliquez sur **Confirmer** dans sa fiche. Sinon, cliquez sur **Invalider** et dites pourquoi.
3. Pour une hypothèse invalidée, cliquez sur **Transformer en risque**, dans la section **Hypothèses**. Le risque créé lui est relié.
4. Ouvrez ce risque, puis donnez-lui une probabilité et un impact.
5. Revenez sur la fiche de l’hypothèse et cliquez sur **Marquer traitée**.

### Problèmes

1. Cliquez sur **+ Problème**. Donnez la personne en charge et l’échéance.
2. Dans sa fiche, cliquez sur **Prendre en charge** quand le travail commence.
3. Écrivez la **Résolution**, puis cliquez sur **Résoudre**.

Si le problème vient d’un risque, la colonne **Traitement** cite ce risque.

### Dépendances

Une dépendance est **bloquante** quand un élément ouvert en attend un autre, pas encore terminé. Au départ, la section ne montre que celles-là.

**Gérer les dépendances** ouvre la rubrique **Dépendances** du volet **Planning** (au besoin, sous **Voir … de plus**). C’est là que vous les ajoutez ou les retirez : voir le
[chapitre 7](07-portefeuille.md).

### Décisions dans RAID

Au départ, la section ne montre que les décisions à prendre. Pour voir aussi les autres, changez **Sélection**.

- La colonne **Pourquoi** donne la raison. La mention **« Pourquoi » manquant** signale une décision à prendre ou prise qui n’en a pas.
- La colonne **Réunion** montre où la décision a été prise. Une décision enregistrée pendant une réunion y est reliée d’office.
- **Lier à une réunion** ajoute un lien, **Délier** le retire.

Les jalons et les visas de documents n’y sont pas. Pour tout voir, cliquez sur **Ouvrir le registre des décisions**.

## Registre des décisions

Ce registre dit ce qui a été décidé, par qui, quand et pourquoi. Il est dans le volet **Risques et décisions**.

Il réunit plusieurs origines :

- les décisions que vous saisissez ;
- les jalons, les points de validation, la clôture et la réouverture du projet ;
- les visas de documents ;
- les arbitrages et les demandes du portefeuille qui touchent ce projet.

### Préparer et enregistrer une décision

1. Cliquez sur **+ Décision**. Donnez le titre, le **Décideur** et la date **À décider avant le**.
2. Ouvrez **Options, conséquences et suite**. Notez les **Options étudiées**, une par ligne, les **Conséquences** et les **Personnes consultées**.
3. Donnez une date **À relire le**, pour vérifier plus tard que la décision tient toujours. Cliquez sur **Créer**.
4. Le jour où la décision est prise, ouvrez sa fiche. Remplissez **Date de décision** et **Pourquoi**.
5. Cliquez sur **Enregistrer la décision**. Le décideur et la date de décision sont exigés.

**Abandonner** et **Rouvrir** demandent un commentaire.

Une décision prise ne peut pas dater de demain : si sa **Date de décision** est à venir, sa fiche et le registre le disent. Corrigez la date ou
le statut.

Pendant une réunion, une décision s’enregistre depuis l’ordre du jour : voir le [chapitre 9](09-reunions-enregistrements.md).

### Voir ce qui presse

En tête du registre, les chiffres montrent les décisions **À prendre**, **En retard** et **À relire**. Dans la liste, les décisions à prendre
viennent d’abord, la date limite la plus proche en premier. Les autres vont de la plus récente à la plus ancienne.

Chaque décision concernée porte une mention sous son titre :

| Mention | Ce que cela veut dire |
|---|---|
| « 3 jours de travail de retard » | La date limite est passée |
| « À prendre dans 2 jours » | La date limite est dans 3 jours ou moins |
| « À relire » | La date de relecture est arrivée |

**Détail**, dans la colonne « Pourquoi », ouvre les options, les conséquences, les dates et les actions reliées.

![Registre des décisions : en retard, à prendre bientôt, à relire](images/img-decisions.webp)

Une décision à relire paraît aussi dans les [Rappels](21-ma-journee-rappels.md), dès 3 jours avant sa date.

### Appliquer ou remplacer une décision

Dans le registre du projet, ouvrez **Détail** sur une décision prise que vous avez saisie. Deux boutons sont proposés :

- **Créer une action** crée une action reliée, dont la description reprend les conséquences. Le registre dit ensuite combien d’actions sont
  terminées.
- **Remplacer cette décision** crée une nouvelle décision à prendre, avec le même titre.

L’ancienne décision reste valable tant que la nouvelle n’est pas prise. Le registre écrit « Remplacement à l’étude », puis « Remplacée par ».
Le contenu de l’ancienne ne change pas.

### Retrouver une décision

- **Rechercher** lit le titre, la raison, le décideur, la réunion, les options et les conséquences.
- **Filtrer** propose l’origine, l’issue, les dates et **Prises en réunion seulement**. **À suivre** garde celles en retard ou à relire, s’il y en a.
- **Tout montrer** montre de nouveau toute la liste.
- Un clic sur le titre ouvre la fiche, le jalon ou l’arbitrage d’origine.

Pour voir les décisions de **tous vos projets**, ouvrez la partie **Portefeuille**, groupe **Suivi commun**, puis
**Registre des décisions**. Un filtre **Projet** s’ajoute.

## Trier un tableau et agir sur ses lignes

Les tableaux des risques, du RAID, des décisions, du budget et des personnes se rangent par leurs titres. Ceux des achats, des
livrables, des réserves, des visites, des exigences et des preuves aussi.

Dans le [portefeuille](07-portefeuille.md), c’est pareil pour la vue d’ensemble, les risques, les demandes, les priorités, les mises en
production et les dépendances. Les fournisseurs, les marchés, le matériel et les salles se trient de la même façon.

Dans un projet, c’est aussi vrai pour l’argent à recevoir, les suites, les formations, les invités, les parties prenantes, les
changements, la recette, le journal de chantier, les ressources et les éléments supprimés.

- Cliquez sur un titre pour trier. Un montant ou un niveau commence par le plus grand.
- Un deuxième clic inverse l’ordre. Un troisième rend l’ordre de départ.
- **Maj** et un clic sur un autre titre ajoutent un tri, trois au plus : par responsable, puis par échéance.
- Une ligne sans valeur reste à la fin.

Dans le budget, les risques, le RAID, les décisions, les personnes, les demandes et la vue d’ensemble, un **clic droit** sur une ligne
ouvre le menu de ses gestes, comme dans les listes ([chapitre 4](04-projets-vues.md)). Au clavier :
**Maj + F10**.

Pour changer plusieurs lignes à la fois, dans le budget, les risques, le RAID ou les décisions d’un projet :

1. Passez la souris sur une ligne et cochez la case qui paraît à gauche.
2. Cochez les autres lignes. **Maj** et un clic prennent toute une suite.
3. Choisissez un geste dans la barre qui s’ouvre : statut, responsable, échéance, autre information ou corbeille.

**Annuler** ou **Ctrl + Z** reprend tout le geste d’un coup.

**À savoir :** le tri reste en place tant que Project OS est ouvert. Dans les risques de tous les projets, les lignes choisies ensemble sont
d’un même projet. Un jalon ou un visa du registre des décisions n’a pas de case : il se change dans sa rubrique.

## Exporter un registre ou une liste

Un registre s’exporte en PDF ou en Excel, pour un comité ou pour vos archives.

| Rubrique | Ce que contient le fichier |
|---|---|
| **RAID** | Les risques seulement, avec leur niveau et leur traitement |
| **Registre des décisions** | Les décisions, leur raison et leur suite |
| **Changements** (ou **Suivi des changements**) | Les demandes de changement, leur effet sur le coût et le délai |
| **Livrables** (ou **Suivi des livrables**) | Les livrables, leur statut et leurs réserves |
| **Temps** | Le prévu et le passé par élément et par personne. Choisissez un mois pour avoir aussi son détail |
| **Parties prenantes** | Les personnes concernées, leur influence et leur rôle |
| **Communications** | Les actions du plan de communication, leur public et leur date |
| **Marchés et achats** | Les marchés, leurs montants et leurs échéances |
| **Recette** | Les exigences et leurs essais, les résultats, les anomalies et les réserves |
| **Argent à recevoir** | Voir le [chapitre 23](23-argent-a-recevoir.md) |
| **Exigences et preuves**, **Formations** | Voir le [chapitre 22](22-exigences-formations.md) |
| **Réserves et visites**, **Journal de chantier**, **Suites du projet** | Voir le [chapitre 24](24-reserves-visites-suites.md) |
| **Invités et programme** | Le programme par jour et par salle, puis chaque invité et sa réponse |
| **Déploiement** | L’avancement de chaque vague, puis chaque ligne avec ses étapes et ce qui la bloque |
| **Déroulés**, dans un déroulé ouvert | Ses étapes, avec leur heure prévue, leur responsable et leur heure réelle |
| **Points d’avancement** | Les points publiés, avec leur date et leur météo |

1. Dans la rubrique, cliquez sur **Exporter…**. Le bouton paraît dès que le registre a une ligne.
2. Choisissez **PDF** ou **Excel (.xlsx)**, puis cliquez sur **Exporter**.
3. Choisissez où ranger le fichier, hors de l’Espace de travail.

**À savoir :**

- Le fichier contient tout le registre, même si l’écran est filtré. Les risques clos y sont donc aussi.
- Dans le fichier Excel, les montants, les nombres et les dates sont de vraies valeurs : ils s’additionnent et se trient. Un retard a sa
  propre colonne.
- Une rubrique paraît seulement si la méthode du projet la suit. Voir le [chapitre 5](05-phases-jalons.md).

## Régler les risques et le RAID dans le Studio

La **Méthode simple** et la **Méthode par phases** sont déjà réglées. Ce qui suit sert à votre propre méthode.

Les méthodes prêtes **par type de projet** suivent aussi la revue et le coût des risques. Seule **Déploiement sur plusieurs sites** suit les
problèmes ; aucune ne suit les hypothèses.

Les méthodes prêtes **par façon de gérer** suivent les risques, leur niveau et le budget. Réglez une copie pour y ajouter les hypothèses,
les problèmes, les revues, le coût probable ou les dates de décision.

Ces réglages désignent des champs de vos éléments. Créez donc d’abord les champs qui manquent, par exemple une date de revue ou un coût :
Studio, **Réglages avancés**, onglet **Types d’éléments**. Voir le [chapitre 3](03-methodes-studio.md).

### Niveaux, opportunités et coûts

1. Dans le brouillon de la méthode, ouvrez **Réglages avancés**, puis l’onglet **Modules**.
2. Si **Risques** affiche « Non configuré », cliquez sur **Partir de l’exemple recommandé**.
3. Ouvrez **Réglages du module Risques**. Choisissez les champs de probabilité et d’impact, les niveaux et les colonnes de traitement.
4. Ouvrez **Opportunités, coût probable et réserve**. Désignez la liste « menace ou opportunité », la famille, les coûts et le délai.
5. Au même endroit, donnez la **chance** de chaque choix de la probabilité, en %. Sans elle, rien n’est chiffré.

### Hypothèses, problèmes, revues et décisions

Dans l’onglet **Types d’éléments**, ouvrez **Ajouts prêts à l’emploi et réglages des modules (risques, qualité, marchés…)**, en bas.
Le cadre **Module RAID** contient :

| Réglage | Ce que vous choisissez |
|---|---|
| **Types de problème** | Les types d’éléments à montrer dans la section **Problèmes** |
| **Types d’hypothèse** | Les types à montrer dans la section **Hypothèses**, et le statut qui propose **Transformer en risque** |
| **Revue des risques** | Les dates de revue, la probabilité et l’impact après traitement, l’écart proposé en jours |
| **Décisions : raison et suivi** | Les champs « pourquoi », date limite, relecture, options et conséquences |

Votre méthode n’a pas ces types ? **Ajouter un registre des problèmes (exemple à valider)** et **Ajouter un registre des hypothèses (exemple)**
les créent dans le brouillon, avec leurs statuts. Un type qui existe déjà n’est pas remplacé.

Cliquez ensuite sur **Enregistrer le brouillon**.

**À savoir :**

- Réglez d’abord les niveaux de risque : la revue des risques en a besoin.
- Les listes « après traitement » doivent avoir les mêmes choix, dans le même ordre, que la probabilité et l’impact.
- Un réglage incohérent est signalé dans le cadre et empêche de publier.
- Sans ces réglages, la rubrique **RAID** fonctionne quand même. Les sections vides disent pourquoi.

## Budget

La rubrique **Budget** montre ce que le projet doit coûter, ce qui est commandé et ce qui est payé. Elle calcule les totaux et vous alerte
en cas de dépassement. Ouvrez le projet, volet **Budget et achats**, rubrique **Budget**.

![Budget : l’enveloppe, les totaux, une alerte et quatre dépenses](images/img-budget.webp)

La rubrique n’existe que si la méthode du projet suit un budget. La Méthode vierge et le Tableau libre n’en suivent pas.

### Ajouter une dépense

1. Cliquez sur **+ Ligne budgétaire**.
2. Écrivez l’**objet de la dépense** et choisissez sa **catégorie**.
3. Saisissez les montants que vous connaissez : le prévu, le commandé et le payé.
4. Remplissez **Paiement prévu le** si vous connaissez la date : elle place la dépense sur la courbe des dépenses. Si votre fiche n’a pas ce
   champ, remplissez **Date de commande**.
5. Cliquez sur **Créer**.

Pour modifier une ligne plus tard, cliquez sur son objet dans le tableau **Lignes** : sa fiche s’ouvre.

Le **commandé comprend le payé**. Une commande de 6 000 €, dont 3 000 € déjà payés, s’écrit : commandé 6 000 €, payé 3 000 €. Remplissez les
deux montants, même si tout est déjà payé. Sinon, une alerte signale une dépense payée sans commande.

La Méthode simple et la Méthode par phases ont aussi un cadre replié, **Détail du montant**. Il contient la nature, le devis, le coût final
estimé, la quantité et le prix unitaire. Si le montant prévu est vide, il est calculé : quantité × prix unitaire.

**À savoir :**

- Changer le statut d’une ligne ne remplit aucun montant. Selon la méthode, **Commander** et **Payer** demandent d’abord le montant.
- **Annuler la dépense** demande un commentaire. La ligne reste visible, mais ne compte plus dans les totaux.
- Vous pouvez aussi importer des lignes depuis un fichier : voir [Importer](10-import.md).
- Dans un projet clôturé, ou que vous pouvez seulement lire, les boutons d’ajout ne paraissent pas.

### Lire la rubrique

En tête, de grands chiffres donnent l’enveloppe, le prévu, le commandé et le payé. Le **Reste disponible** est l’enveloppe, moins ce qui est
commandé ou payé. Un avoir reçu lui rend sa somme. Une barre montre la part de l’enveloppe déjà utilisée.

L’enveloppe est le montant total dont le projet dispose. Elle se saisit dans la fiche projet ; un lien y mène tant qu’elle est vide. Le champ
s’appelle **Budget envisagé** dans la Méthode simple, la Méthode par phases et les méthodes par type de projet. Les méthodes prêtes par façon
de gérer l’appellent **Enveloppe budgétaire**. S’il n’est pas visible dans la Méthode simple ou la
Méthode par phases, dépliez **Cadrage** dans la fiche.

Viennent ensuite les alertes, les dépassements, les lignes, puis les virements. Une alerte sur une ligne propose **Ouvrir la fiche**. Le tableau
des lignes est large : faites-le défiler vers la droite pour voir toutes ses colonnes. Une colonne où aucune ligne n’a rien à montrer ne
s’affiche pas.

| Alerte | Quand elle paraît |
|---|---|
| **Dépassement** | Le commandé ou le payé dépasse le prévu, sur une ligne ou au total |
| **Dépassement** | Un total dépasse l’enveloppe |
| **Prévu négatif** | Des virements retirent à une ligne plus que son montant prévu |
| **Dépassement du commandé** | Une ligne est payée au-delà de sa commande |
| **Attention** | Le seuil d’alerte de la méthode est atteint, par exemple 90 % du prévu |
| **Attention** | Une ligne a un montant commandé ou payé, mais pas de montant prévu |
| **Attention** | Un virement validé ne peut pas être compté |
| **Attention** | Les commandes ou factures liées donnent un autre montant que la ligne |
| **Attention** | Des factures payées ne sont rattachées à aucune ligne : elles manquent au payé |

En bas, **Détail des calculs** s’ouvre d’un clic. Il range les écarts, la prévision, les graphiques et les tableaux. Son titre donne le nombre
d’alertes qu’il contient. **Comment c’est calculé** explique chaque chiffre.

Les mêmes totaux et les premières alertes sont dans le cadre **Budget** du tableau de bord. Le [portefeuille](07-portefeuille.md) les
montre aussi, projet par projet.

### Virer un montant d’une ligne à l’autre

Un virement déplace une partie du prévu d’une ligne vers une autre. Le total du budget ne change pas.

1. Cliquez sur **Virer un montant**. Le bouton paraît dès que deux lignes ont un montant prévu.
2. Écrivez le **motif**, choisissez la **ligne d’origine** et la **ligne d’arrivée**, puis saisissez le **montant**.
3. Cliquez sur **Créer**. Le virement s’ajoute à la liste **Virements entre lignes**, avec la mention « À valider ».
4. Cliquez sur **Valider** dans cette liste, ou sur la fiche du virement. Il devient « Compté ».

Tant qu’il n’est pas validé, un virement ne change aucun montant. Une fois compté, le tableau montre le nouveau prévu de chaque ligne. Le
montant de départ est écrit dessous : « au départ 12 000,00 € ».

**À savoir :**

- **Refuser** écarte le virement. Écrivez alors un commentaire.
- Pour revenir sur un virement validé ou refusé, ouvrez sa fiche et cliquez sur **Rouvrir**, avec un commentaire. Il est de nouveau « À valider ».
- « Non compté » signale un virement impossible : ligne supprimée ou annulée, deux fois la même ligne, montant vide. Une alerte dit pourquoi.
- Deux lignes ont un montant prévu, mais le bouton n’est pas là ? La méthode du projet ne suit pas les virements : voir plus bas
  « Régler le budget dans la méthode ».

### Garder une réserve pour imprévus

Une réserve est une ligne ordinaire, avec la catégorie **Réserve pour imprévus**. Elle compte dans les totaux, comme les autres lignes.

Une phrase la suit à part, sous les grands chiffres. Elle dit ce qu’il en reste et ce que les risques chiffrés demandent. Exemple : « Réserve
pour imprévus : il reste 2 000,00 € sur 2 000,00 €. Les risques en demandent 3 000,00 €. »

Cette phrase change de couleur quand la réserve ne suffit pas aux risques. **Voir les risques** ouvre la rubrique **RAID**.

- **Pour l’utiliser** : virez un montant de la réserve vers la ligne qui en a besoin. La réserve baisse d’autant.
- **Ce qui reste** est le prévu de la réserve, virements compris, moins ce qui est commandé ou payé sur elle.
- **Le montant demandé** est la réserve conseillée, expliquée plus haut dans « Coût probable et réserve conseillée ».
- **Pas encore de réserve ?** Dans la rubrique **RAID**, **Ajouter cette réserve au budget** prépare la ligne avec le montant conseillé.

### Suivre les dépenses mois par mois

La courbe **Dépenses cumulées, mois par mois** se trouve sous **Détail des calculs**. Elle montre le prévu, le commandé et le payé qui
s’additionnent. En pointillé, elle continue avec les **dépenses à venir**, jusqu’au coût final estimé.

![Dépenses cumulées par mois, dépenses à venir en pointillé](images/img-budget-courbe.webp)

Chaque montant est placé au mois de sa date. La « date de la ligne » est sa **Date de commande**, sauf si votre méthode en a choisi une autre :

| Montant | Date utilisée |
|---|---|
| Prévu | **Paiement prévu le** ; s’il est vide, la date de la ligne |
| Commandé | La date de la commande liée ; sans commande liée, la date de la ligne |
| Payé | La date de paiement de la facture liée ; sans facture liée, la date de la ligne |

**À savoir :**

- Un montant sans date n’est pas sur la courbe : une phrase le donne dessous. Un commandé ou un payé daté d’un mois à venir non plus.
- La courbe paraît quand les dates couvrent au moins deux mois, mois en cours compris.
- Au-delà de dix ans, elle n’est pas dessinée : vérifiez les dates saisies.

### Graphiques et tableaux

Sous **Détail des calculs**, des barres comparent le prévu, le commandé et le payé par catégorie, puis par année. Les lignes sans catégorie
sont réunies sous « Sans catégorie ». Sur la courbe et sur le graphique par catégorie, l’enveloppe est un trait pointillé.

Des tableaux donnent les mêmes montants par année, par catégorie, par état et par nature.

**Voir les données du graphique** ouvre les chiffres en tableau. Un lecteur d’écran lit une phrase de synthèse. À l’impression, ce tableau est
déjà ouvert.

### Prévision du budget

La section **Prévision**, sous **Détail des calculs**, estime ce que le projet coûtera à la fin.

| Chiffre | Calcul |
|---|---|
| **Coût final estimé** | Le montant attendu à la fin, ligne par ligne |
| **Reste à commander** | Prévu − commandé |
| **Reste à payer** | Commandé − payé |
| **Écart au coût final estimé** | Prévu − coût final estimé ; négatif, il annonce un dépassement |

Pour chaque ligne, le coût final estimé prend le premier montant connu, dans cet ordre :

1. le coût final estimé que vous avez saisi ;
2. le montant commandé, s’il y en a un, moins les [avoirs](#ajouter-un-avoir) qui baissent le prix ;
3. le montant du devis ;
4. le montant prévu.

Il n’est jamais inférieur au payé.

| Sur la ligne | Coût final estimé |
|---|---|
| Prévu 10 000 €, rien d’autre | 10 000 € |
| Devis de 9 000 €, rien de commandé | 9 000 € |
| Commandé 6 000 €, payé 3 000 € | 6 000 € |
| Commandé 6 000 €, payé 6 500 € | 6 500 € |
| Coût saisi 6 000 €, payé 6 500 € | 6 500 €, avec la mention « Valeur saisie relevée au payé » |

Dans le tableau des lignes, la colonne **Origine du coût final estimé** dit d’où vient le montant.

**À savoir :**

- Un reste négatif compte 0. Le dépassement d’une ligne ne se compense pas avec la marge d’une autre.
- Un montant que la méthode ne suit pas s’affiche « — ».
- Les **alertes de prévision** préviennent quand le coût final estimé dépasse le prévu ou l’enveloppe. Elles restent dans cette section.

### Quand une ligne est payée au-delà de sa commande

Si le payé d’une ligne dépasse son commandé, une alerte paraît. Exemple : commandé 6 000 €, payé 6 500 €, dépassement de 500 €. Une ligne
payée sans commande est aussi en dépassement. Rien n’est bloqué.

Pour traiter l’alerte, dans le tableau **Lignes** :

- **Marquer vu** : vous avez vu le dépassement, l’alerte disparaît.
- **Écrire la cause…** : expliquez le dépassement, puis cliquez sur **Enregistrer la cause**. L’alerte disparaît aussi.

Dans la même fenêtre, le **coût du dépassement** est facultatif. S’il reste vide, il vaut le payé moins le commandé. Il n’entre dans aucun
total.

Une méthode peut rendre la cause obligatoire. L’alerte dit alors « Dépassement à expliquer » et **Marquer vu** n’est pas proposé.

**Si vous modifiez ensuite les montants de la ligne :**

| Ce qui se passe | L’alerte |
|---|---|
| Le dépassement grandit | Elle revient pour la nouvelle somme |
| Le dépassement baisse | Elle ne revient pas |
| Il disparaît, puis un autre arrive | Elle paraît pour le nouveau |
| Les montants reviennent exactement à ceux déjà traités | Elle ne revient pas |
| La ligne est annulée puis rétablie, sans autre changement | Elle ne revient pas |

La section **Payé au-delà du commandé** donne les dépassements du moment. Cliquez sur **Afficher les dépassements passés** pour voir aussi les anciens : date,
montants, causes, personne qui les a traités et fin. **Actualiser** relit la liste.

Exemple : un dépassement apparu le 01/03/2026, « vu » le 03/03/2026 par Camille Martin, disparu le 10/04/2026 (commande relevée).

**À savoir :** les causes et les « vu » restent dans l’historique de la ligne. Une ligne supprimée sort de la liste ; elle y revient si vous
la restaurez.

### Gérer la TVA

Par défaut, le logiciel additionne vos montants tels qu’écrits. Il peut aussi suivre un projet en HT ou en TTC.

1. Dans la rubrique **Budget** ou **Marchés et achats**, cliquez sur **Gérer la TVA…**
2. Choisissez **Hors taxes (HT)** ou **Toutes taxes comprises (TTC)**.
3. Dites ce que vaut un montant sans précision : c’est le cas de tous ceux déjà écrits.
4. Vérifiez le taux habituel, puis le tableau des totaux, avant et après.
5. Cliquez sur **Enregistrer**.

La devise dit alors la base : **€ HT** ou **€ TTC**.

![Le réglage de la TVA, avec les totaux avant et après](images/d1150-01-reglage.webp)

Une dépense suit une autre règle ? Ouvrez sa fiche, puis **Changer la TVA de cette fiche…** Vous y dites si ses montants sont HT ou TTC, et son taux. Pour une facture à plusieurs taux, écrivez le montant exact de la TVA.

**À savoir :**

- Les montants écrits dans les fiches ne changent jamais. Seul l’affichage est converti.
- Dans une fiche, le nom de chaque montant dit comment l’écrire : **(€ HT)** ou **(€ TTC)**.
- Un article reprend la TVA de sa commande, un avenant celle de son marché.
- Une facture se paie toujours en TTC, même dans un projet suivi en HT. Un accord porte aussi sur le TTC.
- Chaque montant converti est arrondi au centime. Un écart qui vient de cet arrondi n’ouvre aucune alerte.
- Pour revenir en arrière, choisissez **Ne pas gérer la TVA** dans la même fenêtre.
- Le logiciel ne remplace pas une comptabilité : il ne calcule ni TVA à récupérer, ni autoliquidation.

### Commandes et factures liées à une ligne

Dans la Méthode par phases, une commande ou une facture a un champ **Ligne budgétaire**. Reliée à une ligne, elle compte dans le budget :

- le **commandé** de la ligne devient le total de ses commandes passées ;
- le **payé** devient le total de ses factures qui ont une **date de paiement**.

Une facture sans date de paiement n’est pas comptée comme payée. Un devis n’est jamais compté. Les pièces annulées non plus.

Une facture sans ligne prend celle de sa commande. Si sa commande n’en a pas non plus, le budget l’écrit dans ses alertes, avec la somme qui manque et un lien vers la facture.
Ouvrez-la, puis choisissez sa **Ligne budgétaire**. Une commande ou une facture encore à payer, sans ligne, est rappelée sous les alertes.

Annuler une ligne ou une facture déjà payée retire sa somme du payé. Un message le dit avant le changement de statut, puis une alerte reste dans le budget.

Sous la ligne, une phrase donne le nombre de commandes, le montant facturé et la part payée.

Vos montants saisis restent sur la ligne, mais les pièces comptent à leur place. S’ils sont différents ou vides, une alerte donne l’écart.
**Reprendre le montant des pièces** recopie le bon montant sur la ligne et fait disparaître l’alerte.

Les commandes et les factures se créent dans la rubrique **Marchés et achats**, décrite plus loin dans ce chapitre. Pour une autre méthode,
voyez « Ajouter les marchés à votre méthode ».

### Par année et par nature

Le tableau **Par année** range chaque ligne dans l’année civile de sa date. Dans les méthodes fournies, c’est la **date de commande**.
Si **Paiement prévu le** est rempli, le prévu et le coût final vont dans l’année de ce paiement. Le commandé et le payé ne changent pas d’année.

Le tableau **Par nature** sépare par exemple « Investissement » et « Fonctionnement ». Il paraît si la méthode suit la nature.

**Une dépense sur plusieurs années.** La méthode peut suivre une **Fin de la ligne** et une **Répartition prévue**. Ce réglage est décrit plus
bas, dans « Régler le budget dans la méthode ». Vous écrivez alors la part de chaque année : « 2026 : 8 000 € ; 2027 : 1 000 € ».

- Séparez les années par un point-virgule.
- Le signe « € » est facultatif, avec deux décimales au plus. Écrivez « 8 000 » et non « 8.000 ».
- Si la somme dépasse le prévu, la ligne porte « Répartition supérieure au prévu de … ».
- « Répartition illisible » signale une erreur : année répétée ou hors de la ligne, montant négatif, autre devise.

Trois rangées du tableau peuvent surprendre :

| Rangée | Ce qu’elle contient |
|---|---|
| **Non réparti** | Le prévu que la répartition ne place dans aucune année |
| **Année non connue** | Le commandé et le payé d’une ligne sur plusieurs années, quand aucune pièce datée ne les place |
| **Sans année** | Les lignes sans date ni répartition |

Une commande liée compte à l’année de sa date, une facture à l’année de son paiement. Exemple pour une ligne de 2026 à 2027 :

| Pièce liée | Compte en |
|---|---|
| Commande de 6 000 € du 10/03/2026 | 2026, commandé 6 000 € |
| Facture de 2 000 € payée le 10/01/2027 | 2027, payé 2 000 € |
| Facture de 1 000 € non payée | Aucune année |

**À savoir :**

- L’outil ne partage jamais un montant à parts égales entre les années.
- Pour une ligne sur plusieurs années, le coût final estimé et les restes sont dans « Année non connue ».
- Le payé d’une année peut donc dépasser son coût final. Sous le montant, l’outil dit alors d’où vient l’écart : « dont 8 000 € pour des lignes
  de 2027 ».

### Comprendre pourquoi le budget a bougé

Une [demande de changement](05-phases-jalons.md) approuvée peut ajouter sa propre ligne au budget. Elle peut aussi expliquer un écart.

1. Dans le volet **Risques et décisions**, ouvrez **Changements**, ou **Suivi des changements** selon le menu et la méthode.
2. Descendez au bloc **Écarts au budget et décisions**. Il compare le budget d’aujourd’hui à celui de la première référence du projet.
3. Lisez la colonne **Reste sans décision** : c’est la part de l’écart qu’aucun changement approuvé n’explique.

**À savoir :**

- Le bloc paraît dès qu’une demande est approuvée. Prenez une référence avant : sans elle, il n’y a rien à comparer.
- Il faut une méthode avec des demandes de changement, comme la Méthode par phases. La Méthode simple n’en a pas.

### Exporter le budget

1. Cliquez sur **Exporter…**.
2. Choisissez **PDF** ou **Excel (.xlsx)**. Cochez **Inclure les risques** pour joindre le registre des risques.
3. Cliquez sur **Exporter**, puis choisissez l’emplacement du fichier.

Le fichier contient les chiffres, la prévision, les alertes, les tableaux, les lignes, les virements et les dépassements passés. Chaque calcul
y est expliqué. Dans Excel, les montants sont des nombres et les dates de vraies dates : vous pouvez les additionner et les trier.

**À savoir :**

- Un montant absent s’écrit « — », jamais 0.
- Les graphiques et la valeur acquise ne sont pas dans le fichier.
- Le fichier ne peut pas être enregistré dans le dossier de l’Espace de travail.
- Le fichier nomme les personnes qui ont traité un dépassement, avec la cause écrite. Vérifiez à qui vous le transmettez.
- Si des taux sont saisis, il contient aussi le total du coût des ressources, sans nom ni taux.

### Régler le budget dans la méthode

1. Dans le Studio, ouvrez un brouillon de la méthode, puis **Réglages avancés**, onglet **Modules**.
2. Dans le cadre **Budget et charge**, dépliez **Réglages du module Budget et charge**.
3. Choisissez ce que le budget suit, puis enregistrez et publiez. Voir [Méthodes et Studio](03-methodes-studio.md).

Si la méthode ne suit pas de budget, **Partir de l’exemple recommandé** ajoute les lignes, leurs statuts, l’enveloppe et un seuil de 90 %.

| Réglage | À quoi il sert |
|---|---|
| **Montant prévu**, **Montant commandé**, **Montant payé** | Désigner les champs qui portent les montants |
| **Catégorie (liste)**, **Nature (liste)** | Grouper les dépenses |
| **Montant du devis**, **Coût final estimé saisi** | Affiner la prévision |
| **Quantité**, **Prix unitaire** | Calculer le prévu quand il est vide |
| **Date de la ligne**, **Date du paiement prévu** | Placer les montants par année et par mois |
| **Fin de la ligne**, **Répartition prévue** | Étaler une dépense sur plusieurs années |
| **Cause du dépassement obligatoire** | Exiger une explication quand le payé dépasse le commandé |
| **Virements et réserve** | Choisir le type des virements et les catégories de réserve |
| **Devise affichée** | Changer le signe de la devise ; aucun montant n’est converti |
| **Seuil d’alerte** | Prévenir avant le dépassement, par exemple à 90 % du prévu |
| **Enveloppe (champ du projet)** | Désigner le champ qui porte l’enveloppe |

Pour suivre les virements, créez d’abord un type d’élément. Il lui faut deux liens vers une ligne budgétaire et un nombre pour le montant.

Selon la méthode, une partie est déjà réglée :

| Méthode | Déjà réglé | À régler si besoin |
|---|---|---|
| **Méthode simple**, **Méthode par phases**, méthodes par type de projet | Virements, réserve, nature, devis, quantité, paiement prévu, charge | Seuil d’alerte, plusieurs années |
| Méthodes prêtes par façon de gérer | Seuil d’alerte à 90 %, charge | Virements, réserve, nature, devis, quantité, paiement prévu, plusieurs années |

### Coût des ressources au budget

La section **Coût des ressources**, sous **Détail des calculs**, ajoute le travail des personnes aux dépenses. Elle montre des totaux
seulement : aucun nom, aucun taux.

Il faut une méthode qui suit la charge, une charge saisie sur les éléments et un taux par personne. La charge et les taux sont décrits plus
loin dans ce chapitre.

| Chiffre | Calcul |
|---|---|
| **Coût prévu des ressources** | La charge de chaque personne × son taux, éléments terminés compris |
| **Coût restant des ressources** | Le même calcul, sur les éléments non terminés |
| **Budget complet (lignes + ressources)** | Les coûts finaux estimés des lignes + le coût prévu des ressources |

Exemple : 15 000 € de dépenses et 4 000 € de ressources donnent un budget complet de 19 000 €.

Si le budget complet dépasse l’enveloppe, une alerte le dit dans cette section. Elle ne paraît pas dans les autres alertes du budget.

**À savoir :**

- Le budget complet est montré à part. Les totaux des lignes, la prévision et le portefeuille ne changent pas.
- Si une ligne du budget paie déjà une personne, ce coût est compté deux fois dans le budget complet.
- Un travail sans taux ne compte dans aucun coût. L’explication donne sa quantité.
- Quand le coût ne peut pas être calculé, une phrase dit pourquoi. Ce n’est pas un coût de 0.
- Le coût des ressources n’est pas réparti par année.
- Le coût des temps déjà passés n’est pas ici. Il compte dans la section suivante.

### Valeur acquise

La section **Valeur acquise**, sous **Détail des calculs**, répond à deux questions. Le travail fait coûte-t-il plus que prévu ? Le projet
est-il en retard ? Il faut une méthode qui suit à la fois le budget et la charge.

Le calcul s’arrête à la **date d’état**, écrite en haut de la section. C’est la date du jour au départ. Choisissez un jour passé, ou cliquez
**Fin du mois dernier** pour un point « au 31 du mois ».

**Prévu calculé sur** choisit les dates du prévu. Au départ, c’est la dernière référence enregistrée dans **Références du planning** : une tâche
ou une ligne du budget repoussée depuis garde son retard. Vous pouvez choisir une autre référence, ou **Dates actuelles du planning**. Sans
référence, le calcul suit les dates actuelles : une tâche repoussée n’y montre plus son retard, et la section le dit.

| Chiffre | Ce qu’il mesure |
|---|---|
| **Valeur planifiée** | Le coût prévu du travail qui devrait être fait à ce jour |
| **Valeur acquise** | Le coût prévu du travail vraiment fait |
| **Coût réel** | Les temps passés × les taux, plus le payé des lignes du budget |
| **Budget à l’achèvement** | Le coût prévu de tout le projet |
| **Indice de coût (CPI)** | Valeur acquise ÷ coût réel ; moins de 1 : plus cher que prévu |
| **Indice de délai (SPI)** | Valeur acquise ÷ valeur planifiée ; moins de 1 : en retard sur le prévu |

Le prévu d’une ligne du budget compte à sa date dans la référence, sinon à celle de son paiement prévu. Il est acquis quand la ligne est terminée, par exemple au statut « Payée ».
Côté payé, chaque facture liée compte le jour de son paiement. Un payé saisi sur la ligne compte à la date de la ligne.

Sous ces chiffres, **Règle de calcul** explique chaque montant. Vous y trouvez aussi l’écart de coût, l’écart de délai et la **projection par
la valeur acquise** : le budget à l’achèvement ÷ l’indice de coût. Elle peut différer du **coût final estimé** de la prévision, qui suit sa
propre règle.

**Avancement d’une tâche.** Une tâche terminée compte 100 %. Sinon, son avancement est le temps passé ÷ (temps passé + reste à faire). Tant
que personne n’a réestimé ce reste, elle compte au plus 90 %. Si le temps passé dépasse le prévu, elle compte au plus prévu ÷ passé.

Exemple : la tâche « Recette » est prévue 4 jours et 2 000 €. Elle n’est pas terminée.

| Temps passé | Avancement | Valeur acquise |
|---|---|---|
| 3,9 jours sur 4 | 90 % | 1 800 € |
| 4 jours sur 4 | 90 % | 1 800 € |
| 5 jours sur 4 | 80 % | 1 600 € |

Si la personne réestime son reste à faire, c’est son chiffre qui compte. Reste réestimé à 0 : 100 %. Sans temps passé ni reste à faire, une
tâche non terminée compte 0 %.

**Par période.** Un tableau donne la valeur planifiée et le coût réel de chaque semaine ou de chaque mois, avec leurs cumuls. Une courbe montre
les mêmes cumuls. La valeur acquise n’est connue qu’à la date d’état : elle y est un seul point.

**À savoir :**

- À la date du jour, le temps passé, le reste à faire et la charge sont ceux d’aujourd’hui, même avec une référence.
- À un jour passé, le statut et le reste à faire réestimé sont ceux de ce jour-là, relus dans le Journal. Le temps passé s’arrête à ce jour. La charge
  prévue et les montants du budget restent ceux d’aujourd’hui.
- Chaque travail est compté au taux de son jour (« Changer un taux à une date », plus bas).
- Une tâche à cheval sur deux taux a changé de dates depuis la référence ? Sa valeur planifiée est approchée : son coût est réparti également sur les dates de la référence.
- Un élément saisi dans l’application après ce jour garde son avancement d’aujourd’hui, sauf s’il a une fin réelle. La section en donne le nombre.
- Un élément ajouté après la référence, ou qui n’y avait pas de date, compte à ses dates actuelles. La section en donne le nombre.
- Un indice impossible à calculer s’affiche « — ». L’explication dit « non calculable ».
- Une tâche annulée, sans coût ou sans date est écartée. Une ligne du budget annulée ou sans date aussi.
- L’argent déjà dépensé sur un élément écarté reste dans le coût réel, s’il est daté. La section le dit.
- Sans taux ou sans charge, seules les lignes du budget sont comptées, et la section l’écrit.

Quand les chiffres manquent, une phrase dit pourquoi :

| Phrase | Que faire |
|---|---|
| « Valeur acquise non calculée : la méthode de ce projet ne configure pas à la fois le budget et la charge. » | Réglez les deux dans le Studio |
| « Valeur acquise non calculée : une lecture a échoué (ce n’est pas un montant nul). » | Rouvrez la rubrique |
| « Valeur acquise non lue : sa lecture a échoué. Rouvrez la rubrique « Budget » pour la relire. » | Rouvrez la rubrique |

## Charge et capacité

La rubrique **Charge** montre le travail prévu de chaque personne, semaine par semaine ou mois par mois. Elle signale les personnes qui en ont
trop. Elle est dans le volet **Planning** du projet, avec **Ressources**. Son autre affichage, **Lissage**, propose de repousser des tâches.
Vous ne voyez pas ces rubriques ? Cliquez sur **Voir … de plus**, sous celles du volet.

Ces rubriques paraissent quand la méthode du projet suit la charge. Sinon, voir « Suivre la charge avec votre méthode », plus bas.

### Voir qui a trop de travail

1. Sur chaque élément, renseignez la charge, le responsable, le début et l’échéance. Pour ne pas deviner la charge, voyez
   [Abaques : estimer une charge](08-documents-modeles.md#abaques--estimer-une-charge).
2. Ouvrez **Charge** (au besoin, sous **Voir … de plus**). Le tableau a une ligne par personne et une colonne par semaine ou par mois.
3. Saisissez la **capacité** de la personne : ce qu’elle peut faire en une période, par exemple 5 j par semaine. Cliquez sur **Enregistrer**.

Une charge plus grande que la capacité est marquée **surcharge**. La liste **Surcharges**, en haut, donne le calcul : « Camille Martin — Semaine
du 04/01/2027 : 7 j pour une capacité de 5 j (dépassement de 2 j) ». Passez la souris sur une case pour lire les éléments qui la composent.

![Charge de trois personnes : Camille Martin a trop de travail](images/img-charge.webp)

**À savoir :**

- Seules les personnes qui ont du travail dans ce projet ont une ligne. Sans capacité, aucune surcharge n’est signalée.
- La capacité d’une personne est la même dans tous les projets et dans la charge partagée du portefeuille. La modifier ici la modifie partout.
  Pour la retirer, videz la case et enregistrez.
- Une capacité n’est jamais convertie. Si elle est en heures ou par mois et que le projet compte en jours par semaine, elle est listée sous
  **Capacités non appliquées**. Saisissez-en une autre dans l’unité du projet.
- Les surcharges de cette rubrique comptent ce projet seul. Pour additionner tous les projets, ouvrez la **Charge partagée**
  ([chapitre 7](07-portefeuille.md)).
- Pour voir les tâches et les absences de chacun sans chiffrer de charge, utilisez le bouton **Équipe** du Planning
  ([chapitre 20](20-planning-calendrier.md)).
- **En équipe**, la capacité d’un membre se change par cette personne ou par un administrateur ([chapitre 17](17-equipe.md)).

### Comment la charge est comptée

La charge d’un élément est répartie sur les **jours de travail** de la personne, entre le début et l’échéance. Exemple : 10 jours de charge du
vendredi au lundi donnent 5 jours chaque semaine. Le week-end ne compte pas.

Les jours employés sont ceux de la personne, sinon ceux de l’équipe, sinon lundi à vendredi hors fériés, jours de départ.
« Jours de départ » veut dire que personne n’a encore réglé ces jours. L’écran dit sous chaque nom lesquels ont servi. Ils se règlent dans
**Mes jours de travail** ([chapitre 13](13-jours-de-travail.md)).

- **Capacité réduite.** Un jour férié, une fermeture ou une absence réduit la capacité de la période. La case le dit : « capacité de la période :
  3 j » pour 5 j saisis.
- **Temps partiel.** Il ne réduit rien : saisissez la capacité d’une semaine habituelle de la personne.
- **Une seule date.** Toute la charge va dans la période de cette date.
- **Aucune date.** L’élément est listé sous **Charge non planifiée (sans date)**.
- **Aucun responsable.** La charge est sur la ligne **Sans ressource**.
- **Élément en retard.** Il est listé sous **En retard, à replanifier**. Le bouton mène à la rubrique **Temps**, qui propose des dates.
- **Élément commencé.** S’il a des temps passés, un reste réestimé ou un **% achevé**, seul son reste à faire compte, à partir d’aujourd’hui
  (voir « Temps passés », plus loin). Exemple : une tâche de 10 jours faite à 80 % compte pour 2 jours.
- **Élément terminé ou annulé.** Il ne compte pas.

En bas de la rubrique, **Comment la charge est calculée** rappelle ces règles et nomme les champs que votre méthode emploie.

**À savoir :**

- La charge d’un élément et celle de ses sous-éléments s’additionnent. Renseignez l’une ou les autres, pas les deux.
- Changer un jour de travail passé recompte aussi la charge et la capacité de cette période.
- Un élément sans aucun jour de travail entre ses dates est réparti sur tous les jours du calendrier. Une phrase le dit.

### Lisser la charge

Le lissage cherche des éléments à repousser pour faire disparaître les surcharges. Il propose, vous décidez.

1. Dans la rubrique **Charge**, choisissez l’affichage **Lissage**, en haut de la page. Avec le menu **Complet**, c’est une rubrique à part.
2. Cliquez sur **Proposer un lissage**.
3. Lisez chaque ligne : l’élément, ses dates **Avant** et **Après**, la **Raison** et la **Marge** employée.
4. Cochez ce que vous acceptez, puis cliquez sur **Appliquer les propositions cochées**. La rubrique **Charge** est recalculée.
5. Un seul **Annuler** remet toutes les dates. Il reste proposé tant que vous ne fermez pas l’application.

La marge est le retard qu’une tâche peut prendre sans gêner la suite ([chapitre 20](20-planning-calendrier.md)).

| Ce que dit la colonne Marge | Ce qui bouge | La case, au départ |
|---|---|---|
| dans sa marge libre | L’élément seul | Cochée |
| dans sa marge totale | L’élément et les tâches qui le suivent, pas la fin du projet | Cochée |
| repousse la fin du projet | L’élément, parfois des tâches qui le suivent, et la fin du projet | Décochée |

Une proposition peut avoir besoin d’une autre. Si vos cases ne tiennent plus une dépendance, un message la nomme et propose de cocher ce qui
manque. Une proposition qui a besoin d’une case décochée est décochée aussi au départ.

Les règles sont rappelées à l’écran :

- Le lissage repousse seulement. Il n’avance jamais une date et n’applique rien de lui-même.
- Il essaie d’abord la tâche qui a le plus de marge, et la repousse du plus petit nombre de jours possible.
- Il ne crée ni n’aggrave jamais une autre surcharge.
- La durée de l’élément est gardée, en jours de travail de son responsable. Une contrainte de date posée sur l’élément est respectée.
- Un élément commencé reste dans sa marge libre. Commencé veut dire : début passé, ou état de la catégorie « en cours ».
- Une tâche qui suit n’est pas repoussée si elle est commencée ou si c’est un jalon.

Certains éléments ne sont jamais proposés : ceux qui sont terminés ou annulés, les jalons, et ceux qui ont des sous-éléments. Un élément sans
début ou sans fin ne l’est pas non plus. Un élément pris dans une boucle de dépendances n’est pas proposé, et la fin du projet peut alors
paraître trop proche : corrigez d’abord la boucle.

Ce que le lissage ne peut pas résoudre est listé sous **Surcharges qui restent**. Chaque élément y a sa raison, par exemple « jalon » ou « a des
sous-éléments ».

**À savoir :**

- Le lissage porte sur un seul projet. Un élément n’est pas repoussé si la tâche qui le suit est dans un autre projet ou n’a pas de dates.
- Un lissage déplace 50 éléments au plus. Au-delà, appliquez, puis proposez de nouveau.
- Sur un projet clos, rien n’est proposé.

### Suivre la charge avec votre méthode

**Méthode simple**, **Méthode par phases** et les **Méthodes prêtes à l’emploi** suivent déjà la charge. Écrivez-la dans le champ
**Charge (j)** de chaque action. Un projet plus ancien garde sa version : passez-le à la nouvelle pour l’avoir.

Pour l’ajouter à une méthode à vous, ouvrez-la dans le Studio, puis **Réglages avancés** :

1. Dans l’onglet **Types d’éléments**, ajoutez à l’action un champ **Nombre**, par exemple « Charge (j) ».
2. Dans l’onglet **Modules**, cadre **Budget et charge**, ouvrez **Réglages du module…** et cliquez sur **Suivre la charge**.
3. Vérifiez que **Charge (nombre)** montre votre champ. Le responsable, le début et l’échéance sont déjà reliés.
4. Choisissez la **Période de répartition**, **Semaine** ou **Mois**, et l’**Unité de charge**, par exemple « j ».

Publiez la méthode, puis passez-y votre projet ([chapitre 3](03-methodes-studio.md)).

## Ressources : taux, affectations et coût

La rubrique **Ressources** (volet **Planning**, au besoin sous **Voir … de plus**) dit qui porte quelle part d’un élément, et ce que ce travail coûte. Elle ne note ni ne classe
personne.

### Partager un élément entre plusieurs personnes

1. Dans **Affectations des éléments**, cliquez sur **Affecter**, au bout de la ligne de l’élément.
2. Choisissez une personne et sa part en %. **Ajouter une personne** ajoute une ligne, **Retirer** l’enlève.
3. Cliquez sur **Enregistrer**.

Le total ne dépasse pas 100 %. Le reste va au responsable de l’élément, sinon il est « sans ressource ». Exemple : 10 jours, Camille Martin à
60 % et Hugo Bernard à 40 %, donnent 6 jours et 4 jours. La rubrique **Charge** compte alors chaque part sous sa personne.

**À savoir :**

- Les personnes proposées viennent de la **Liste des personnes**. Inscrivez-y d’abord un prestataire.
- Un import qui nomme plusieurs personnes remplit ces parts (voir le [chapitre 10](10-import.md)).
- Le champ **Responsable** de l’élément ne change pas. Sans affectation, toute la charge est à cette personne.
- Dupliquer un élément ou un projet ne copie pas ses affectations.
- Dans un projet clos, les affectations se lisent sans se modifier.

### Saisir le taux d’une personne

1. Dans **Personnes du projet**, cliquez sur le nom de la personne. Sa **fiche ressource** s’ouvre.
2. Remplissez le montant, la devise et l’unité, par exemple 450 € par j.
3. Cliquez sur **Enregistrer le taux**. **Retirer le taux** l’efface.

La fiche montre aussi les autres écritures de son nom, ses jours de travail, et sa charge et son coût prévus par projet. Sa capacité s’y lit et
s’y modifie.

Un taux vaut pour tous vos projets non partagés. Un projet partagé a ses propres taux. Un taux s’applique si son unité est celle de la
charge du projet et sa devise celle du budget. Sinon, il est
listé sous **Taux non appliqués**, avec la raison. Il n’est jamais converti.

### Changer un taux à une date

Un tarif augmente le 1er janvier ? Donnez sa date au nouveau taux : le travail déjà fait garde son coût.

1. Ouvrez la fiche ressource de la personne. Sous **Nouveau taux**, écrivez le montant.
2. Dans **À partir du**, choisissez le premier jour du nouveau taux. Aujourd’hui est proposé.
3. Cliquez sur **Enregistrer le taux**.

La fiche liste alors chaque taux avec ses jours : « 500 € par j, jusqu’au 31/12/2026 », puis « 600 € par j, à partir du 01/01/2027 ».

- **Corriger** change un taux mal saisi, ou sa date. **Retirer** enlève un taux daté : le précédent se prolonge.
- **Retirer tous les taux** efface tout.
- Si votre saisie change le coût de temps déjà notés, l’écran le dit avant d’enregistrer : « 2 j déjà notés seront recomptés », avec les deux
  montants. **Revenir à la saisie** n’enregistre rien.

**Quel taux compte ?**

| Travail | Taux pris |
|---|---|
| Un temps passé | Celui du jour noté |
| Un élément avec un début et une fin | Celui de chaque jour de travail prévu, entre les deux |
| Un élément avec une seule date | Celui de cette date |
| Un élément sans date | Celui d’aujourd’hui ; terminé, celui de sa fin réelle ou, sans elle, de sa dernière modification |


### Lire le coût prévu

Le coût d’une personne est la charge de ses éléments × sa part × son taux. Il est sur sa ligne, dans **Personnes du projet**, avec sa charge
prévue et son taux.

Plus bas, **Coût prévu des ressources** donne le coût de chaque élément et deux totaux :

- **Coût total** : tous les éléments, terminés compris.
- **Coût restant** : les éléments non terminés seulement.

Les éléments annulés ne comptent pas. Une charge sans taux n’entre dans aucun coût : l’écran dit alors combien de charge reste sans taux.
La rubrique **Budget** reprend ces totaux, sans aucun nom (« Coût des ressources au budget », plus haut).

### Ce qui reste confidentiel

Un taux dit ce qu’une personne gagne, ou le prix d’un prestataire. Avec un coût et la charge qui va avec, on retrouve ce taux : montrez cette
rubrique avec prudence.

- En équipe, seuls les responsables d’un projet partagé voient ses taux ([chapitre 17](17-equipe.md)).
- Aucun taux ni coût d’une personne n’est envoyé à un assistant d’IA.
- Le Journal dit qui a changé le taux de qui, jamais le montant.
- Un projet envoyé par fichier part sans affectations, sans taux et sans capacités.

**En équipe**, les affectations d’un projet partagé et la capacité des personnes citées arrivent chez vos collègues. Si une personne n’a plus
accès au projet, la rubrique signale son travail encore ouvert. **Choisir qui reprend…** le donne à quelqu’un d’autre
([chapitre 17](17-equipe.md)).

## Liste des personnes

La liste garde toutes les personnes que vous citez dans vos projets : une personne, une fiche. Ouvrez-la par la partie **Portefeuille**, groupe
**Personnes et moyens**, rubrique **Liste des personnes**. Le lien **Liste des personnes…**, au-dessus de la charge, y mène aussi.

- **+ Personne** ajoute une personne, par exemple un prestataire.
- **Compétences** garde des mots séparés par des virgules, comme « Java, base de données ». Il n’y a ni niveau ni note.
- **Capacité (tous les projets)** se déplie pour lire, ajouter ou retirer la capacité de la personne.
- **Renommer** remplace le nom partout : champs, rôles, listes de contrôle, boutons, automatismes et vues enregistrées du Kanban.
  L’ancien nom reste sous **Autres façons d’écrire le nom**.

Le menu **…**, au bout de la ligne d’une personne, contient d’autres gestes :

- **C’est moi** marque votre propre fiche. Mon travail, vos temps passés et vos jours de travail la suivent. Sans marque, c’est la fiche qui
  porte le nom de votre profil.
- **Retirer de la liste…** enlève la personne, après confirmation. Si elle est encore choisie quelque part, le retrait est refusé et l’écran dit où.
  Il dit aussi sous quel nom, si c’est un ancien. Un projet que vous avez rendu n’empêche pas le retrait.
  Le Journal note le retrait, sans le nom.
- **C’est un profil à pourvoir** marque un poste sans personne encore. **C’est une personne, pas un profil** revient en arrière.
- **Tout ce qui la concerne** cherche une personne dans tout l’Espace de travail (voir plus bas).

**À savoir :**

- Un retrait efface aussi les autres écritures du nom. Il ne s’annule pas : il faut réinscrire la personne.
- Ses parts et ses temps passés restent comptés, sans son nom et sans coût. Dans **Charge**, ses parts passent sur la ligne **Sans ressource**.
  Une personne réinscrite est une nouvelle fiche : affectez-la de nouveau.
- Ses compétences, son taux et sa capacité sont effacés aussi.
- **En équipe**, chaque membre a sa fiche. Elle ne se retire pas, et c’est elle que l’on garde dans une fusion
  ([chapitre 17](17-equipe.md)).

### Prévoir un profil avant de connaître la personne

Vous ne savez pas encore qui fera le travail ? Inscrivez un **profil à pourvoir**, comme « Développeur ». Il se choisit ensuite comme une personne :
responsable, affectation, rôle ou charge.

1. Dans la liste des personnes, cochez **C’est un profil à pourvoir, pas encore une personne**, tapez son nom, puis cliquez sur
   **+ Profil**. La même case existe quand vous choisissez **Ajouter une personne…** dans un champ.
2. Notez ses **Compétences**, si vous voulez : ce sont celles que vous cherchez.
3. Quand vous avez trouvé quelqu’un, cliquez sur **Confier…**, sur la ligne du profil ou dans le plan de l’équipe
   ([chapitre 20](20-planning-calendrier.md)).
4. Choisissez la personne. Celles qui ont les compétences demandées sont en premier. Cliquez sur **Confier**.

Dans ce projet, le nom de la personne remplace alors celui du profil partout, éléments terminés compris. Ses affectations suivent. Les autres
projets ne changent pas, et le profil reste dans la liste.

**À savoir :**

- **Confier…** ne s’annule pas d’un clic. Il demande de pouvoir modifier tout le projet.
- Un profil ne note pas d’heures et ne peut pas être « moi ».
- Pour deux postes à pourvoir, inscrivez deux profils : « Développeur 1 » et « Développeur 2 ».
- Vos collègues d’équipe reçoivent le nom du profil, mais ni la mention « profil à pourvoir » ni les compétences : elles restent sur votre poste.

### Choisir une personne dans un champ

Un champ « personne » est une liste : on y choisit un nom, sans l’écrire. Vous y êtes en premier, sous « Moi (votre nom) ».

Si la personne manque, choisissez **Ajouter une personne…**, tapez son nom, puis cliquez sur **Ajouter à la liste**. Si ce nom ressemble à celui
d’une personne inscrite, l’écran demande « Vouliez-vous dire… » et propose de la choisir.

Un nom suivi de « (hors liste) » n’est plus dans la liste. Il reste affiché jusqu’à votre prochain choix.

Une méthode peut aussi avoir un champ **Plusieurs personnes**, par exemple pour des participants. Sur une action, chacune la retrouve dans
**Mon travail**. La charge ne compte que le responsable ([chapitre 3](03-methodes-studio.md)).

### Réunir deux écritures d’une même personne

« C. Martin » et « Camille Martin » sont peut-être la même personne. Project OS propose de les réunir, dans la liste des personnes et au-dessus de
la charge. Rien n’est fusionné sans votre accord.

1. Cliquez sur **Fusionner…** en face des deux noms.
2. Choisissez le **Nom gardé pour la personne**, puis lisez ce que la fusion va faire.
3. Cliquez sur **Fusionner**. **Ne rien fusionner** ferme la fenêtre sans rien changer.

Si les noms ne se ressemblent pas, dépliez **Fusionner deux autres écritures…**, sous le tableau, et tapez-les.

Après la fusion :

- **Projets** : le nom gardé remplace l’autre partout, comme pour un renommage.
- **Charge** : elle est comptée sur une seule ligne.
- **Capacité** : celle de la fiche gardée. Si elle n’en a pas, celle de l’autre fiche. Les deux ne s’additionnent jamais.
- **Jours de travail** : ceux du nom gardé. S’il n’en a pas, ceux de l’autre nom.
- **Affectations et temps passés** : ils suivent la personne gardée. Dans un projet clos ou archivé, les temps restent comptés sans nom.
- **Taux** : si les deux personnes en avaient un, aucun ne s’applique. Ouvrez la fiche ressource et cliquez sur **Garder** en face du bon.

**Défaire la fusion**, à côté de l’autre écriture, en refait un nom à part, hors de la liste. Les éléments et les temps ne reviennent pas à
l’ancien nom : changez-les vous-même au besoin.

**À savoir :** si la personne absorbée avait déjà d’autres écritures, comme un ancien nom, elles la suivent. Défaire la fusion les lui rend, avec
les jours de travail notés dessous. Pour une fusion faite avec une version d’avant, défaites-les une à une.

### Dire que ce sont deux personnes différentes

Dans la fenêtre de fusion proposée, cliquez sur **Ce sont deux personnes différentes**. Les deux noms restent séparés et la proposition ne
revient plus.

La liste garde ces choix sous **Personnes distinctes**, avec leur auteur et leur date. **Proposer à nouveau** lève le choix. Il vaut pour ces
deux noms écrits ainsi : si l’un change, une nouvelle proposition peut paraître.

### Répondre à une demande d’accès

Une personne peut demander quelles données vous avez sur elle. **Tout ce qui la concerne** les rassemble, sans rien modifier.

1. Dans la liste, ouvrez le menu **…** de la personne, puis cliquez sur **Tout ce qui la concerne**.
2. Relisez les données trouvées, rangées par famille : champs, commentaires, réunions, documents, temps passés, Journal…
3. Tapez deux fois un mot de passe d’au moins 12 caractères, puis cliquez sur **Enregistrer l’export chiffré…**.
4. Pour en faire une page à lire et à imprimer, dépliez **Ouvrir un export déjà enregistré**. Tapez le mot de passe de l’export, puis cliquez
   sur **Enregistrer la page lisible…**.

**La personne n’est pas dans la liste ?** Un invité, une personne inscrite à une formation ou le contact d’un fournisseur n’y sont pas toujours.
Dépliez **Répondre à une personne qui n’est pas dans la liste…**, écrivez son prénom et son nom, puis cliquez sur **Tout ce qui la concerne**.

**Ce que vous voyez :**

- La fiche entière, avec son courriel ou son téléphone, quand la fiche décrit cette personne : invité, inscrit, partie prenante, fournisseur.
- Tout ce qu’elle a dit dans une transcription, si son nom est donné à sa voix.
- Les autres messages d’un échange de commentaires où elle est nommée : une réponse parle souvent d’elle sans la nommer.
- Ailleurs, le passage qui cite son nom, son courriel ou son téléphone.

**Courriels et téléphones.** Project OS cherche aussi ceux qu’il lit dans les fiches de la personne. Ils sont écrits au-dessus des résultats.
Pour en ajouter ou en retirer, cliquez sur **Changer les courriels et téléphones…**, puis sur **Chercher de nouveau**. S’il n’y en a pas, le
bouton est **Chercher aussi un courriel ou un téléphone…** : utile quand la personne vous a écrit.

**À savoir :**

- La recherche se fait par le nom et ses autres écritures. Un surnom, une faute de frappe, un prénom seul ou des initiales ne sont pas trouvés.
  Un homonyme peut l’être à tort.
- Un nom plus long peut être celui d’une autre personne : « Anne-Marie Martin » pour « Marie Martin ». Seul le passage est montré. Si c’est
  bien elle, ouvrez la fiche pour voir le reste.
- Deux personnes peuvent partager une adresse ou un numéro : là aussi, seul le passage est montré. L’adresse d’un service, comme
  « accueil@… », ou un contact écrit aussi sur la fiche d’une autre personne n’est cherché que si vous l’ajoutez. La fenêtre dit lesquels.
- Le son et les images ne sont pas cherchés. La fenêtre nomme les pièces jointes qu’elle n’a pas pu lire.
- Les sauvegardes, les fichiers déjà exportés et les documents rangés ailleurs ne sont pas cherchés non plus.
- Vos notes privées ne vont pas dans l’export. L’écran dit combien de passages n’y sont pas : relisez-les à l’écran.
- Le résultat peut citer d’autres personnes. Relisez tout, et masquez ce qui ne la concerne pas, avant de le remettre.
- La page lisible n’a plus de mot de passe. Supprimez-la après usage.

## Temps passés

Notez le temps passé sur chaque tâche. Project OS le compare à la charge prévue et calcule le travail qui reste.

Ces écrans paraissent quand la méthode du projet suit la charge (« Charge et capacité », plus haut).

| Vous voulez | Où aller |
|---|---|
| Noter ou mesurer votre temps sur une tâche | La fiche de la tâche, partie **Temps passé** |
| Remplir la semaine d’un projet, pour vous ou pour une autre personne | Le projet, volet **Tâches**, rubrique **Temps**, au besoin sous **Voir … de plus** |
| Comparer le prévu et le passé, replanifier, viser les temps | La même rubrique **Temps** |
| Remplir votre semaine pour tous vos projets | **Ma journée**, écran **Mon travail**, en bas |

**À savoir :**

- Les temps servent à suivre les tâches, pas à évaluer les personnes. Il n’y a ni classement, ni alerte de feuille non remplie.
- Un temps garde la tâche, la personne, le jour, la durée, et qui l’a saisi. Il ne garde aucune heure de début ni de fin.
- Vos temps vont sur votre fiche de la **Liste des personnes**. Le bouton **C’est moi** dit laquelle ; sinon, c’est celle qui porte le nom de
  votre profil. Si vous n’avez pas de fiche, l’écran vous demande d’abord de vous inscrire.
- Le Journal dit qui a saisi des temps, et pour qui. Il ne dit ni le jour, ni la durée.
- Plus d’une journée le même jour, ou un jour à venir ? L’écran affiche **À vérifier**. Vous pouvez enregistrer quand même.
- Un projet envoyé par fichier part sans ses temps ([chapitre 16](16-partage-de-projet.md)).
- Un export anonymisé garde les temps des autres personnes, sous un numéro au lieu de leur nom ([chapitre 2](02-espace-sauvegarde.md)).
  Relisez-le avant de le remettre : leur travail peut suffire à les reconnaître.

### Ajouter un temps depuis la fiche

La partie **Temps passé** de la fiche montre le prévu, le passé et le reste. Elle dit « Plus que prévu » en cas de dépassement. Elle paraît sur
les éléments dont la méthode suit la charge, en général les tâches.

1. Cliquez sur **Ajouter un temps**.
2. Écrivez la **Durée** : « 45 min » ou « 1 h 30 ». Un nombre seul compte des minutes.
3. Changez le **Jour** si ce n’est pas aujourd’hui.
4. Cliquez sur **Enregistrer le temps**.

Le temps est noté à votre nom et s’ajoute à celui déjà noté ce jour-là. La fenêtre dit ce qui sera compté avant d’enregistrer.

- **Projet compté en jours.** Le champ **Heures par jour** convertit votre durée. Il vaut 7 au départ : 3 h 30 comptent alors pour 0,5 j.
  Changez ce nombre si vos journées sont plus longues ou plus courtes.
- **Projet compté dans une autre unité**, par exemple en points. Écrivez directement la quantité.
- **Temps à corriger ou à retirer.** Changez la case dans la rubrique **Temps** du projet, ou dans **Mon travail**.

### Mesurer un temps avec le minuteur

Le minuteur compte le temps pendant que vous travaillez.

1. Dans la fiche, cliquez sur **Démarrer le minuteur**. Vous pouvez aussi le lancer depuis **Mon plan du jour**, dans le menu « … » de la ligne
   ([chapitre 21](21-ma-journee-rappels.md)).
2. Travaillez. Le temps écoulé et le nom de la tâche restent en haut de tous les écrans. Un clic sur ce nom ouvre la fiche.
3. Cliquez sur **Arrêter**. Corrigez la durée ou le jour au besoin.
4. Cliquez sur **Enregistrer le temps**.

Rien n’est enregistré sans votre accord. **Laisser tourner** ferme la fenêtre et le minuteur continue. **Arrêter sans enregistrer** l’arrête et ne
garde rien.

**À savoir :**

- Un seul minuteur tourne à la fois. Arrêtez-le pour en démarrer un autre.
- Il continue quand l’application est fermée. Si vous l’arrêtez après dix heures ou plus, la fenêtre demande si vous l’avez oublié : corrigez
  alors la durée.
- Le jour proposé est celui du départ.

### Remplir la semaine d’un projet

La **Feuille de temps de la semaine** sert à saisir plusieurs jours d’un coup. Elle a une ligne par élément et une colonne par jour, du lundi
au dimanche. Les totaux se calculent pendant que vous tapez.

![Feuille de temps d’une semaine remplie, prête à enregistrer](images/img-feuille-temps.webp)

1. Choisissez la semaine : **Semaine précédente**, **Semaine suivante** ou **Aller à la semaine du**.
2. Changez la **Personne** si vous saisissez pour quelqu’un d’autre. Au départ, c’est vous, avec la mention « (moi) ».
3. Saisissez les temps dans l’unité du projet, par exemple 0,5 pour une demi-journée.
4. Cliquez sur **Enregistrer la semaine**. Une case vide ou à 0 retire le temps.

Rien n’est enregistré avant ce clic. **Annuler les modifications** efface ce que vous venez de taper. Si vous changez de semaine, de personne
ou d’écran sans enregistrer, l’application demande confirmation.

- **Au clavier.** Tab passe d’une case à la suivante. Les flèches haut et bas changent de ligne dans le même jour.
- **Jour non travaillé.** Le temps est accepté. Une phrase le signale.
- **Élément terminé ou annulé.** Vous pouvez encore y noter un temps en retard. Dépliez **Terminés et annulés**, en bas de la grille.
- **Temps changé ailleurs pendant votre saisie.** Choisissez **Garder ma saisie** ou **Prendre le temps enregistré**.
- **Projet clos ou archivé.** Les temps se lisent. Ils ne se modifient plus.

### Ajouter une note à un temps

La note est facultative. Elle tient sur une ligne, 500 caractères au plus.

1. Cliquez dans une case de la grille.
2. Écrivez sous la grille, dans « Note de la case … ».
3. Cliquez sur **Enregistrer la semaine**.

Une case avec une note porte le signe ✎. Une note accompagne toujours un temps : si vous retirez le temps, sa note part aussi.

Dans un projet partagé, la note se lit par la personne et par celle qui gère les temps. Elle n’est ni au Journal, ni dans l’export anonymisé, ni envoyée à un assistant d’IA.

### Comparer le prévu et le passé

Sous la feuille, le tableau **Prévu, réalisé, reste à faire et écart par élément** fait le point.

| Colonne | Ce qu’elle dit |
|---|---|
| **Prévu** | La charge saisie sur l’élément |
| **Réalisé** | Les temps de toutes les personnes. Dépliez « par personne » pour le détail |
| **Dont mes temps** | Vos temps, et votre part du prévu : « 1 sur 6 prévus pour moi » |
| **Reste à faire** | Prévu moins réalisé, jamais négatif |
| **Origine du reste** | « calculé », ou bien qui l’a réestimé et quand. Avec un **% achevé**, ce que la charge en compte |
| **Écart** | Réalisé + reste à faire − prévu, avec « au-delà du prévu » ou « en deçà du prévu » |

**Corriger le reste à faire.** Le calcul ne sait pas si la tâche avance bien. Écrivez votre estimation sous **Réestimer le reste à faire**, puis
cliquez sur **Réestimer**. Votre chiffre remplace le calcul. **Revenir au calcul** le retire. Un élément terminé ou annulé ne se réestime pas.

**Avancement noté.** Le tableau mesure le reste d’après les temps notés. La rubrique **Charge** et les dates proposées sous **À replanifier**
regardent aussi le **% achevé**. Des deux restes, elles prennent le plus petit. Si le temps prévu est épuisé avant la fin, elles comptent la part
qui n’est pas faite : 10 jours prévus, 10 jours passés et 50 % achevés laissent 5 jours. Votre chiffre réestimé passe toujours avant.

**Élément partagé.** Chaque personne a sa part du prévu, d’après les affectations de la rubrique **Ressources**. Exemple : 10 jours, Camille
Martin à 60 % et Hugo Bernard à 40 %, donnent 6 jours et 4 jours. La part non affectée revient au responsable de l’élément.

**Les totaux.** Le pied du tableau donne la charge totale, la charge réalisée et la charge restante.

| Élément | Charge totale | Charge réalisée | Charge restante |
|---|---|---|---|
| Terminé | Son prévu compte | Ses temps comptent | 0 |
| Annulé | Son prévu ne compte plus | Ses temps comptent | Rien |

Exemple : une tâche prévue pour 10 h est annulée après 3 h. La charge totale perd 10 h et la charge réalisée garde 3 h.

**À savoir :**

- Un élément sans charge prévue montre seulement son réalisé.
- Si un élément et ses sous-éléments portent chacun une charge, elle est comptée deux fois. Renseignez l’une ou les autres.
- Les temps d’un élément mis à la corbeille ne comptent plus. Ils reviennent si vous le restaurez.
- Les temps d’une personne retirée de la liste restent comptés, sans nom. **Effacer ces temps**, puis **Confirmer l’effacement**, les supprime
  avec leurs visas.
- Si la méthode change d’unité de charge, les anciens temps ne sont ni comptés ni convertis. L’écran le dit : saisissez-les de nouveau.
- **Exporter…** écrit les temps en PDF ou en Excel : voir [Exporter un registre ou une liste](#exporter-un-registre-ou-une-liste).

### Ce que les temps changent dans la charge

La rubrique **Charge** compte le travail qui reste. Dès qu’un élément a des temps ou un reste réestimé, elle prend ce reste à la place de la
charge entière. Exemple : 10 jours prévus et 4 jours passés comptent pour 6 jours, répartis d’aujourd’hui à la fin de l’élément.

Un élément en retard n’est placé dans aucune semaine ni aucun mois. Il est listé à part, sous **En retard, à replanifier** : voyez
« Replanifier un élément en retard », juste après.

La **Charge partagée** du portefeuille suit les mêmes règles ([chapitre 7](07-portefeuille.md)). Les temps servent aussi :

- au coût réel de la **Valeur acquise** (plus haut) ;
- au tableau de bord : l’encart **Avancement**, sous **Voir le détail**, donne la charge réalisée et le reste à faire ;
- aux points d’avancement ([chapitre 4](04-projets-vues.md)).

**À savoir :** dans la rubrique **Ressources**, la **Charge prévue** d’une personne compte aussi ses éléments terminés. Elle peut donc dépasser
celle de la rubrique **Charge**.

### Replanifier un élément en retard

Un élément est à replanifier quand sa fin est passée et qu’il lui reste du travail, même sans aucun temps noté. La section **À replanifier**
paraît alors en haut de la rubrique **Temps**, repliée, avec le nombre d’éléments. Cliquez dessus pour l’ouvrir.

Pour chaque élément, l’application calcule deux nouvelles dates de fin, sans assistant d’IA. Le détail du calcul est écrit à côté.

| Proposition | Le rythme employé | Exemple |
|---|---|---|
| **Au rythme prévu** | Le prévu, divisé par les jours de travail entre le début et la fin | 10 j prévus sur 10 jours de travail : 1 j par jour |
| **Selon la capacité** | La capacité du responsable, divisée par ses jours de travail habituels | 2 j par semaine de 5 jours : 0,4 j par jour |

Le compte part d’aujourd’hui, ce jour compris. S’il reste 6 j à faire, à raison de 1 j par jour de travail, la fin proposée est le sixième jour
de travail.

- **Appliquer cette date** change la fin de l’élément, comme dans sa fiche.
- **Ne pas appliquer** ferme la proposition. Elle revient à la prochaine ouverture de la rubrique, tant que la fin est passée.

**À savoir :**

- Les jours de travail sont ceux du responsable, sinon ceux de l’équipe. Les jours non travaillés sont sautés.
- La capacité ne tient pas compte des autres tâches du responsable.
- Pour un élément partagé, le calcul emploie seulement les jours et la capacité du responsable.
- **Au rythme prévu** demande une charge prévue et une date de début. **Selon la capacité** demande un responsable et sa capacité. S’il en
  manque un, l’écran le dit et ne propose pas la date.

### Valider les temps par un visa

Un visa dit que vous avez relu les temps d’une période. Ils ne se modifient plus ensuite. Au départ, un projet est réglé sur **Pas de
validation**, et rien n’est à viser.

1. En bas de la rubrique **Temps**, sous **Validation des temps**, choisissez **Visa du chef de projet**.
2. Choisissez la **Période du visa** : hebdomadaire, mensuelle, trimestrielle ou semestrielle.
3. Cliquez sur **Enregistrer le réglage**.

Un tableau donne alors une ligne par personne et par période, dès qu’un temps y est noté :

| État | Ce qu’il veut dire | Ce que vous pouvez faire |
|---|---|---|
| ouverte | La période n’est pas finie | Attendre sa fin |
| à viser | Elle est finie et porte au moins un temps | **Viser** ou **Refuser** |
| visée | Ses jours sont verrouillés | **Retirer le visa** pour la corriger |
| refusée | Les temps sont à corriger | **Viser** ou **Retirer le refus** |

**Pour refuser**, cliquez sur **Refuser**, écrivez le motif sur une ligne, puis cliquez sur **Confirmer le refus**. La personne lit ce motif dans
sa feuille de temps. Dès qu’un temps de cette période est corrigé, la période repasse « à viser ».

**À savoir :**

- Les temps comptent tout de suite, visés ou non. Le pied du tableau par élément dit la part non visée, par exemple « dont 3 h non visées ».
- Un jour visé est verrouillé, même pour un élément terminé. Le reste à faire se réestime encore.
- Dans un projet qui n’est pas partagé avec une équipe, vous visez aussi vos propres temps.
- Les périodes suivent le calendrier : semaine du lundi au dimanche, mois, trimestre ou semestre de l’année.
- Si vous changez la période du visa, les visas déjà posés restent. Pour viser une période qui en chevauche un, retirez d’abord l’ancien.
- **Pas de validation** déverrouille les jours visés. Les visas sont gardés et reviennent si vous rétablissez le réglage.
- Le Journal note le changement de réglage, pas les visas ni les refus. Le tableau dit qui a visé, et quand.
- Si vous réunissez deux fiches d’une même personne, leurs temps, leurs notes et leurs visas sont réunis aussi. Un visa dont la période reçoit
  d’autres temps est retiré : visez de nouveau.

### Votre semaine, tous projets

En bas de l’écran **Mon travail**, le bloc **Mes temps de la semaine, tous projets** réunit vos temps. Il couvre les projets actifs qui suivent
la charge. Replié, il donne le total de la semaine.

1. Cliquez sur **Saisir mes temps de la semaine**.
2. Remplissez la grille. Chaque projet y a son groupe de lignes, avec son unité.
3. Cliquez sur **Enregistrer la semaine**.

Vous voyez d’abord les éléments dont vous êtes responsable et ceux qui ont déjà un temps. Pour les autres, dépliez **Autres éléments** ou
**Terminés et annulés**.

Les heures et les jours ne sont jamais additionnés entre eux. Le total se lit par exemple « 7 h · 0,5 j ».

**À savoir :**

- **Cases non enregistrées.** Enregistrez avant de changer de semaine, de quitter **Mon travail** ou de fermer l’application. Sinon, elles sont
  perdues.
- **Enregistrement.** Chaque projet s’enregistre à part. Si l’un d’eux est refusé, l’écran dit lequel et pourquoi, et garde votre saisie affichée.
- **Vos temps seulement.** Pour une autre personne, une note ou un visa, ouvrez la rubrique **Temps** du projet, dans le volet **Tâches**
  (au besoin, sous **Voir … de plus**).
- **Notes.** Une case avec une note porte le signe ✎. Vider la case retire aussi la note : l’écran le dit avant d’enregistrer.
- **Visas.** Un jour visé est verrouillé. Une période refusée montre son motif.
- **Projets absents.** Les projets clos ou archivés n’y sont pas. Ceux qui ne suivent pas la charge sont seulement comptés.
- **Projet en lecture seule.** Ses lignes se lisent, avec la raison.
- **Affichage.** Le bloc n’apparaît pas s’il n’a rien à montrer. **Personnaliser** ne le déplace pas et ne le masque pas.

### Les temps en équipe

Dans un projet partagé, les temps, les restes à faire, les visas et leur réglage arrivent chez les autres membres, et sur vos autres
ordinateurs. Les notes et le minuteur, eux, restent sur l’ordinateur où vous les avez créés.

Un temps peut arriver d’un autre ordinateur après un visa. La période n’est alors plus verrouillée. Sa ligne dit « des temps ont changé depuis ce
visa : à viser de nouveau ». Relisez-la, puis cliquez sur **Viser**.

Le motif d’un refus n’est montré qu’à la personne concernée et à qui gère les temps.

Saisir pour une autre personne, réestimer un reste à faire et viser demandent le droit **Modification** sur les temps. Une autre personne vise
les vôtres, sauf si vous êtes responsable du projet.

Le [chapitre 17](17-equipe.md) détaille ces droits. Il dit aussi que faire des heures d’une personne qui n’a plus accès au projet.

## Au tableau de bord

Le tableau de bord du projet résume les risques, le budget et les marchés. Vous voyez ce qui demande votre attention sans ouvrir chaque rubrique.

| Encart | Ce qu’il montre | Son bouton |
|---|---|---|
| **Risques principaux** | Le nombre de risques ouverts et les cinq plus critiques, avec la personne en charge | **Voir la matrice et le registre** |
| **Budget** | Le prévu, le commandé, le payé, l’enveloppe et les quatre premières alertes | **Voir le budget détaillé** |
| **Marchés et achats** | Le nombre de marchés ouverts, leur consommé, leur facturé, ce qui reste à payer et quatre alertes au plus. Aussi les commandes à recevoir, s’il y en a | **Voir les marchés et achats** |

La place de ces encarts dépend de la méthode :

- dans la **Méthode simple** et la **Méthode par phases**, ils sont en bas de l’écran, sous **Voir le détail**. Son titre donne le nombre d’alertes ;
- dans les [méthodes prêtes à l’emploi](03-methodes-studio.md), ou si vous avez personnalisé votre tableau de bord, ils sont avec les autres encarts.

**À savoir :**

- Un encart paraît seulement si la méthode du projet suit ce sujet.
- L’encart des risques ne compte pas les opportunités. Il dit aussi combien de risques n’ont pas de cotation complète.
- Dans l’encart des marchés, le **consommé** est le plus grand des deux montants : commandé ou facturé.
- **Factures à payer** compte celles qui ont leur bon à payer, et ce qu’il reste à payer dessus. Celles à vérifier sont comptées à part.
- **Exporter…** met toutes les alertes dans le fichier, même celles que l’encart n’affiche pas.
- Dans ce fichier, une ligne payée au-delà de sa commande est notée « Dépassement à expliquer » ou « Dépassement du commandé ».
  La première demande une cause, la seconde non.

Pour choisir ou ranger les encarts, voyez le [chapitre 4](04-projets-vues.md).

## Marchés et achats

Cette rubrique suit vos marchés et contrats, avec leurs avenants, devis, commandes et factures. Elle calcule ce qui reste et vous prévient avant
les dates importantes.

Elle est dans le volet **Budget et achats**. La **Méthode par phases** l’a déjà. Les méthodes prêtes pour un achat, un déploiement,
des travaux ou un événement l’ont aussi. Pour une autre méthode, voyez plus bas « Ajouter les marchés à votre méthode ».

La rubrique a six onglets dans la Méthode par phases :

- **Suivi des marchés** montre chaque marché avec ses montants, ses alertes et ses pièces ;
- **Comparer les offres** met les devis reçus côte à côte ;
- **Commandes et réceptions** suit l’accord, les articles et les livraisons ;
- **Factures** suit les vérifications, les échéances et les paiements ;
- **Matériel** dit ce qui est en stock, et à qui le reste est remis ;
- **Registre des marchés** est une liste, que vous pouvez filtrer, trier et exporter en PDF ou en Excel.

### Ajouter un marché et ses pièces

1. Si le fournisseur n’existe pas encore, cliquez sur **+ Fournisseur** dans **Suivi des marchés**. Donnez son nom, puis **Créer**.
   S’il sert déjà à un autre projet, cliquez plutôt sur **Choisir dans l’annuaire…** : sa fiche montrera son téléphone et son courriel
   ([chapitre 7](07-portefeuille.md)).
2. Cliquez sur **+ Marché ou contrat**.
3. Donnez l’objet, le numéro, le fournisseur, le montant initial et, s’il existe, le plafond.
4. Remplissez les dates de début et de fin, puis le **Préavis (jours)**. Cliquez sur **Créer**.
5. Sur le marché, cliquez sur **+ Avenant**, **+ Devis**, **+ Commande** ou **+ Facture**.
   La fiche s’ouvre avec le marché déjà choisi.

**À savoir :**

- Un avenant change un marché en cours. S’il est négatif, il diminue le montant du marché.
- Sur une commande, **Devis suivi** dit quel devis elle accepte. Sur une facture, **Commande facturée** dit quelle commande elle règle.
- Écrivez la **Date de paiement** d’une facture une fois qu’elle est payée. Le tableau des pièces affiche alors « Payée le… », sinon « Non payée ».
- Les choix de **Procédure** (« Procédure 1 », « Procédure 2 »…) sont des exemples. Donnez-leur vos propres noms dans le Studio.
- Les boutons d’ajout sont absents d’un marché annulé, d’un projet clos ou archivé, et d’un projet que vous pouvez seulement lire.

### Comparer les offres reçues

Chaque offre est un devis du projet. Il en faut au moins deux.

1. Dans **Comparer les offres**, cliquez sur **Comparer des offres…**. Cochez les devis et écrivez vos critères, un par ligne.
2. Sous le tableau, donnez un poids à chaque critère et une note à chaque offre. Cliquez sur **Enregistrer**.
3. Sur l’offre choisie, cliquez sur **Retenir…** et écrivez pourquoi.
4. Laissez cochées les cases utiles : écarter les autres offres, préparer la commande. Cliquez sur **Retenir cette offre**.

**À savoir :**

- Le prix est noté d’après les montants. La moins chère a 5, une offre deux fois plus chère a 3. Vous pouvez changer chaque note.
- Si un montant change, cliquez sur **Noter le prix d’après les montants**, puis enregistrez.
- Le rang est une proposition. Vous pouvez retenir une autre offre que la première.
- Le motif reste écrit dans la fiche de chaque devis, au champ **Motif du choix**.
- Le logiciel ne connaît pas les règles d’achat de votre organisation. Vérifiez-les vous-même.

### Passer une commande et recevoir les livraisons

1. Dans **Commandes et réceptions**, cliquez sur **+ Commande**. Donnez son titre, et son montant si vous le connaissez.
2. Cliquez sur **Ajouter des articles…** : article, quantité, prix unitaire et date de livraison attendue.
3. Cliquez sur **Demander l’accord**. La personne qui décide clique ensuite sur **Donner l’accord**.
4. Une fois la commande envoyée au fournisseur, cliquez sur **Passer la commande**.
5. À chaque livraison, cliquez sur **Recevoir une livraison…**. **Tout est arrivé** remplit les quantités ; corrigez-les si besoin.
   Finissez par **Enregistrer la réception**.
6. Vous n’attendez plus rien de cette commande ? Ouvrez-la et cliquez sur **Clore**.

**À savoir :**

- Une commande pas encore passée ne compte pas dans le commandé, ni dans le budget.
- Pour une commande sans montant, cliquez sur **Prendre ce total comme montant** : elle reçoit le total de ses articles. Le bouton paraît quand
  chaque article a un prix et une quantité.
- Un article refusé reste à livrer. Exemple : 10 commandés, 8 livrés dont 1 refusé, il en reste 3 à livrer.
- Un article reçu en entier passe à « Soldée ». Si vous n’attendez plus le reste, ouvrez l’article et cliquez sur **Solder**.
- Vous pouvez joindre le bon de livraison à la réception.

### Remettre le matériel reçu

1. Sur l’article reçu, cliquez sur **Inscrire…**. Collez les numéros de série, un par ligne : chaque numéro crée une fiche.
2. Donnez la fin de garantie, puis cliquez sur **Inscrire**.
3. Dans l’onglet **Matériel**, cliquez sur **Remettre…**. Dites à qui ou dans quel lieu.
4. S’il y a un ancien matériel à reprendre, écrivez-le. Cliquez sur **Ancien repris** quand il est revenu.

**Rechercher** retrouve un matériel par son numéro, sa personne ou son lieu.

### Vérifier et payer une facture

1. Dans **Factures**, cliquez sur **+ Facture**. Donnez son montant et son **Échéance de paiement**.
2. Comparez-la à la commande et à ce qui est reçu, puis cliquez sur **Bon à payer**. Sinon, cliquez sur **Contester**.
3. Quand elle est payée, cliquez sur **Payer…** et donnez la date. L’application note le paiement, elle ne le fait pas.

La date de paiement est déjà écrite sur la fiche ? Le bouton **Passer à « Payée »** finit le geste. La clôture du projet attend la date et le statut.

Vous payez en plusieurs fois ? Écrivez la somme payée ce jour-là. La facture reste à payer pour le reste, et chaque paiement compte dans le budget à sa date. La fiche de la facture
montre alors ses paiements et ce qui reste.

La date d’un paiement ne peut pas être à venir. Écrite d’avance dans la fiche, elle ouvre une alerte : la somme compte déjà dans le payé.

**Le montant augmente après le paiement ?** La facture redevient à payer, pour la différence seulement. Redonnez l’accord si l’application le demande, puis cliquez sur **Payer le reste…** :
le premier paiement garde sa date et sa somme.

**Deux factures ont le même numéro et le même fournisseur ?** Chacune nomme l’autre, et la fenêtre de paiement le rappelle. Annulez celle qui est en trop, ou cliquez sur
**Ce n’est pas un doublon**.

Si un montant change après l’accord, l’application le signale. Cliquez sur **Redonner l’accord…** si le nouveau montant vous convient.

| Champ | Ce qu’il fait |
|---|---|
| **Acompte à déduire** | Retire une somme déjà demandée par une facture d’acompte |
| **Pénalités** | Retire une somme, par exemple pour un retard |
| **Retenue de garantie** | Garde une somme à rendre plus tard, à la date que vous donnez |

Une fois la retenue rendue au fournisseur, cliquez sur **Rendre la retenue…**. Elle compte alors comme payée dans le budget. Un projet clos ne rappelle plus rien : rendez la retenue avant, ou rouvrez
le projet.

### Ajouter un avoir

Le fournisseur vous rend une somme, ou baisse sa facture ? Notez son avoir. La facture, elle, ne change pas.

1. Dans **Factures**, sur la ligne de la facture, cliquez sur **Ajouter un avoir…**.
2. Écrivez la **Somme rendue**, sans signe. Vérifiez le nom et la date.
3. Cliquez sur **Ajouter l’avoir**. Il prend la commande, le fournisseur et la ligne de budget de la facture.
4. Vérifiez-le comme une facture. Quand la somme est remboursée ou déduite d’un paiement, cliquez sur **Régler…**.

L’avoir vient en moins dans les factures, le marché et le budget. S’il baisse le prix, sa somme n’est plus à payer.

**À savoir :**

- Un avoir égal à la facture entière l’annule : la commande reste alors à facturer. Si vous avez tout rendu, annulez aussi la commande.
- Le montant commandé affiché ne baisse pas.
- Dans la fiche d’un avoir, le montant s’écrit avec le signe moins.

### Lire une facture électronique
Une facture électronique est un PDF qui contient aussi ses données : numéro, dates, montants. On l’appelle **Factur-X**. Project OS lit ces données et remplit la facture à votre place.
1. Dans **Factures**, cliquez sur **Lire une facture électronique…**, puis choisissez le PDF reçu.
2. Comparez ce qui s’affiche avec le PDF.
3. Choisissez le fournisseur, la commande et la ligne de budget. Ce que l’application a reconnu est déjà rempli.
4. Cliquez sur **Ajouter la facture**. Le PDF est joint à sa fiche.
- Rien n’est enregistré avant le dernier clic. La facture attend ensuite son **Bon à payer**, comme les autres.
- Une facture déjà dans le projet, avec le même numéro et le même fournisseur, est signalée.
- Un acompte est déjà versé ? Cochez **Déduire l’acompte** si sa facture est dans le projet. Sinon, écrivez-le comme un premier paiement avec **Payer…**.
- Un avoir est reconnu. Choisissez la facture concernée : il vient en moins dans les achats et le budget.
- Un PDF ordinaire ou numérisé n’a pas de données à lire. Ajoutez la facture à la main.
- Le fichier XML seul se lit aussi, au format CII. Le format UBL ne se lit pas.
- Une facture dans une autre monnaie que le projet s’ajoute sans son montant : écrivez-le dans la fiche.
- Le fichier est lu sur votre ordinateur. Rien n’est envoyé.
- Les coordonnées bancaires du fichier ne sont pas lues. Elles restent seulement dans le PDF joint.

### Lire les montants d’un marché

Chaque chiffre a son explication juste dessous.

![Un marché : alerte, date de préavis, montants et pièces](images/img-marches.webp)

| Chiffre | Comment il est calculé |
|---|---|
| **Avenants** | Total des avenants signés |
| **Avenants pas encore signés** | Total des avenants dont le statut est encore « à faire » pour la méthode, comme « En préparation » |
| **Montant actuel** | Montant initial + avenants signés |
| **Part des avenants** | Total des avenants signés, en % du montant initial |
| **Commandé** et **Facturé** | Total des commandes passées et total des factures du marché, payées ou non |
| **Commandes pas encore passées** | Total des commandes en préparation ou en attente d’accord. Il ne compte pas dans **Commandé** et ne paraît que s’il y en a |
| **Reste sous le plafond** | Plafond − le plus grand des deux : commandé ou facturé |
| **Devis non suivis** | Nombre de devis qu’aucune commande n’a repris |

Exemple : un plafond de 20 000 €, 12 000 € commandés et 5 000 € facturés laissent un reste de 8 000 €.

**À savoir :**

- Sans plafond, le calcul et les alertes prennent le montant actuel. Le chiffre s’appelle alors **Reste sous le montant actuel**.
- Sans réglage de la TVA, les montants sont additionnés tels que vous les saisissez. Voir [Gérer la TVA](#gérer-la-tva).
- Un avenant ou une pièce annulés ne comptent plus. Un marché annulé ne crée plus d’alerte.
- Une pièce sans marché ne compte dans aucun marché. Elle est listée sous **Pièces sans marché lisible**.

### Comprendre les alertes

En haut du suivi, la liste **Alertes** réunit celles de tous les marchés. **Ouvrir la fiche** mène à l’élément concerné.

| Niveau | Ce qui la déclenche |
|---|---|
| **Alerte** | Le plafond est dépassé, la date limite de préavis est passée ou le montant actuel est négatif |
| **Attention** | Le facturé dépasse le commandé, ou une facture n’est liée à aucune commande |
| **Attention** | Une commande est passée ou une facture est reçue alors que le marché n’est pas encore signé |
| **Attention** | La date de paiement d’une facture est écrite, mais son statut n’a pas suivi, ou cette date est à venir |
| **Alerte** | L’échéance de paiement d’une facture est passée |
| **Attention** | Le montant d’une facture a augmenté après son paiement, ou son numéro sert deux fois chez le même fournisseur |
| **Attention** | Une facture payée est annulée, ou sa commande l’est |
| **Attention** | L’acompte ou les pénalités dépassent la facture |
| **Attention** | Une livraison est en retard, une retenue est à rendre, un ancien matériel n’est pas repris, ou un numéro de série sert deux fois |
| **Attention**, si la méthode le règle | Le plafond ou le préavis approche, le montant ou la part des avenants atteint la limite fixée |

Ces limites ne sont pas réglées d’avance. Le logiciel ne connaît aucune règle de marchés publics et ne prend aucune décision juridique. C’est à vous
de vérifier chaque alerte.

### Ne pas rater une échéance

La **Date limite de préavis** est le dernier jour pour arrêter ou renouveler le contrat à temps. Elle est calculée : date de fin moins le préavis,
en jours du calendrier. L’écran dit aussi combien de jours de travail il vous reste.

Deux dates d’un marché ouvert arrivent dans les [Rappels](21-ma-journee-rappels.md) :

- la **date de fin** paraît dans **Échéances proches**, puis dans **En retard** ;
- la **date limite de préavis** paraît dans **À revoir dans vos projets**, à partir de 3 jours de travail avant.

Une livraison attendue, une facture à payer et une retenue à rendre y arrivent aussi.

Un marché n’y est montré qu’une fois. Si sa date de fin est proche ou passée, son préavis n’est pas répété.

Une fois le marché terminé, passez-le au statut **Soldé**. Sinon, il reste en retard dans les rappels et au tableau de bord.

### Lien avec le budget

Une commande ou une facture peut porter une **Ligne budgétaire**, si la méthode a un budget. Elle compte alors dans le commandé ou le payé de cette
ligne : voyez « Commandes et factures liées à une ligne », plus haut dans ce chapitre.

### Ajouter les marchés à votre méthode

Si votre méthode doit suivre un budget, réglez-le d’abord. Les commandes et les factures reçoivent alors le champ **Ligne budgétaire**.

1. Ouvrez le brouillon de la méthode dans le [Studio](03-methodes-studio.md), puis **Réglages avancés** et l’onglet **Types d’éléments**.
2. Dépliez **Ajouts prêts à l’emploi et réglages des modules (risques, qualité, marchés…)**, puis **Marchés et achats**.
3. Cliquez sur **Partir de l’exemple recommandé**.
4. Changez si besoin les réglages ci-dessous, puis cliquez sur **Enregistrer le brouillon**.
5. Publiez la méthode. Un projet qui existe déjà doit ensuite passer à cette version.

L’exemple ajoute dix types d’éléments, leurs statuts et la vue **Registre des marchés**. Il ne remplace rien et n’ajoute pas de budget.

Votre méthode suit déjà les marchés ? Au même endroit, trois boutons la complètent :

- **Ajouter le motif du choix aux devis** ;
- **Ajouter l’accord, le bon à payer et l’échéance** ;
- **Ajouter les réceptions et le matériel remis**.

Pour vérifier les commandes et les factures à la clôture, ajoutez un prérequis dans **Clôture** : « Tous les éléments d’un type remplissent une
condition ». La Méthode par phases l’a déjà.

| Réglage | À quoi il sert |
|---|---|
| **Champs du type de marché** | Dire quel champ porte le montant initial, le plafond, le numéro, le fournisseur, le préavis et la procédure |
| **Date de paiement** | Choisir le champ qui dit qu’une facture est payée. Vide, aucune facture n’est dite payée. |
| **Seuil d’alerte du plafond (%)** | Prévenir avant que le plafond soit atteint |
| **Préavis proche : horizon (jours du calendrier)** | Prévenir avant la date limite de préavis. Les rappels gardent leur propre délai. |
| **Part des avenants signalée au-delà de (%)** | Signaler un marché dont les avenants pèsent trop lourd |
| **Devise (vide : celle du budget, sinon €)** | Changer la devise affichée |
| **Ajouter le seuil** | Signaler un marché dont le montant actuel atteint une somme. Vous donnez un nom à ce seuil. |

**Retirer les marchés et achats** enlève la rubrique de la méthode. Les types d’éléments ajoutés restent.

## Analyses du projet

Les analyses vous aident à réfléchir avant de décider : comparer des options, chercher les causes d’un problème, chiffrer un projet. Ouvrez le
volet **Tableau de bord**, rubrique **Analyses** (au besoin, sous **Voir … de plus**).

| Analyse | La question à laquelle elle répond |
|---|---|
| **SWOT** | Quelles sont nos forces, nos faiblesses, nos opportunités et nos menaces ? |
| **Pareto** | Quelles sont les quelques causes qui pèsent le plus ? |
| **Ishikawa** | D’où vient ce problème ? |
| **Matrice de décision** | Quelle option répond le mieux à nos critères ? |
| **Dossier d’opportunité** | Ce projet vaut-il son coût ? |

Une analyse garde ce que vous y écrivez. Elle ne décide rien et n’ajoute rien au registre des décisions.

**Où trouver la rubrique :**

- Les méthodes prêtes à l’emploi l’ont déjà, par exemple **Cycle en V** ou **Hybride : jalons et itérations**.
- La **Méthode simple** et la **Méthode par phases** ne l’ont pas. Dans un projet déjà commencé, cliquez sur **Ajouter une rubrique…**, sous son
  menu, puis cochez **Analyses** : voir le [chapitre 4](04-projets-vues.md#ajouter-une-rubrique). Pour l’ajouter à votre méthode, voyez « Proposer les analyses aux projets » au
  [chapitre 3](03-methodes-studio.md).
- Un projet qui a déjà des analyses garde toujours la rubrique.

### Créer et garder une analyse

1. Sous **Nouvelle analyse**, choisissez la sorte, puis cliquez sur **Créer**.
2. Changez le titre et remplissez le contenu.
3. Cliquez sur **Enregistrer**. « Enregistré. » confirme. Les lignes vides ne sont pas gardées.

Une analyse ne se supprime pas. **Archiver** la retire de la liste et la protège contre les changements. Cochez **Afficher les archivées** pour la
revoir, puis **Restaurer** pour la remettre.

Si une autre personne l’a modifiée entre-temps, votre enregistrement est refusé et votre saisie reste à l’écran. Recopiez ce que vous voulez garder,
puis cliquez sur **Reprendre la version enregistrée**.

### SWOT

Écrivez vos idées dans les quatre cases : **Forces**, **Faiblesses**, **Opportunités** et **Menaces**. **Ajouter une ligne** en ouvre une nouvelle.

Les deux premières parlent du projet lui-même. Les deux autres parlent de ce qui l’entoure.

### Pareto : ce qui pèse le plus

Un Pareto range des catégories de la plus fréquente à la moins fréquente. Deux façons de le remplir :

- **à la main** : **Ajouter une catégorie**, puis son nom et son nombre ;
- **depuis le projet** : sous **Compter depuis les éléments du projet**, choisissez ce qu’il faut compter, puis **Compter**.

Exemple : « Actions — Priorité » compte les actions pour chaque niveau de priorité.

Le tableau donne la part de chaque catégorie et la part cumulée. Un graphique montre les mêmes parts. La colonne **Repère** marque « dans les 80 % »
les premières catégories qui, ensemble, atteignent 80 % du total.

**À savoir :**

- Cliquez sur **Enregistrer** pour garder un comptage. Il porte sa date et ne change plus ensuite : **Compter à nouveau** le met à jour.
- Le comptage prend tous les éléments du type, sous-tâches comprises. Il écarte les éléments archivés et ceux de la corbeille.
- Un champ vide compte dans « Sans valeur ».
- Modifier une catégorie à la main remplace le comptage par votre saisie.
- Un champ qui donne plus de 50 catégories n’est pas repris : l’écran le dit. Choisissez un autre champ.

### Ishikawa : les causes d’un problème

1. Écrivez le problème dans **Effet étudié**.
2. Dans chaque famille utile, cliquez sur **Ajouter une cause**.
3. Au besoin, changez les familles avec **Ajouter une famille** ou **Retirer la famille**.

Six familles sont proposées : **Main-d’œuvre**, **Méthodes**, **Matériel**, **Matières**, **Milieu** et **Mesure**.

### Matrice de décision : comparer des options

1. Cliquez sur **Ajouter un critère**. Donnez son nom, son poids de 1 à 10 et son sens.
2. Pour un coût ou un délai, choisissez le sens « plus haut = moins bien ». Sinon, gardez « plus haut = mieux ».
3. Cliquez sur **Ajouter une option** pour chaque solution à comparer.
4. Donnez à chaque option une note de 1 à 5 par critère, puis cliquez sur **Enregistrer**.

Le tableau **Score pondéré et rang proposé** classe les options, de la meilleure à la moins bonne. Exemple avec deux critères :

| Option | Coût (poids 3, plus haut = moins bien) | Qualité (poids 2) | Score | Rang proposé |
|---|---|---|---|---|
| Solution A | 2 | 5 | 85 % | 1 |
| Solution B | 4 | 3 | 35 % | 2 |
| Solution C | 1 | non notée | — | — |

**À savoir :**

- Une note 1 vaut 0 et une note 5 vaut 1, ou l’inverse si « plus haut = moins bien ». Le score est la moyenne de ces valeurs, selon les poids.
- C’est le même calcul que les priorités du portefeuille, au [chapitre 7](07-portefeuille.md).
- Deux scores égaux partagent le même rang et portent la mention « à égalité ».
- Une option à laquelle il manque une note n’a ni score ni rang. L’écran le dit : « Incomplète : 1 note sur 2 ».
- Renommer un critère garde ses notes. Le retirer les efface.
- Ce score aide à comparer ; il ne décide pas. Écrivez votre décision dans le **Registre des décisions**.

### Dossier d’opportunité : le projet vaut-il son coût ?

Le dossier réunit quatre textes courts et un calcul de rentabilité. Le besoin détaillé reste dans la Note de cadrage.

1. Remplissez **Contexte et enjeux**, **Options étudiées**, **Risques principaux** et **Recommandation**.
2. Si une matrice du projet a servi à choisir, sélectionnez-la sous **Matrice de décision citée**.
3. Sous **Retour sur investissement**, vérifiez la devise et donnez l’**Investissement de départ**.
4. Saisissez les gains et les coûts de l’année 1. Cliquez sur **Ajouter une année** pour chaque année suivante.
5. Ajoutez un **Taux d’actualisation** si votre organisation en utilise un, puis cliquez sur **Enregistrer**.

| Résultat | Ce qu’il veut dire |
|---|---|
| **Gain net** | Gains − coûts − investissement de départ |
| **Retour en pour cent** | Gain net ÷ (investissement + coûts) |
| **Délai de retour** | Premier mois où les gains ont remboursé les dépenses. Sinon : « non remboursé sur la durée ». |
| **Valeur actuelle nette** | Gain net corrigé par le taux, car un gain lointain vaut moins qu’un gain proche. Sans taux, elle n’est pas calculée. |

Exemple : 12 000 € investis et 6 000 € de gains par an, pendant deux ans, donnent « remboursé au 24ᵉ mois ». La colonne **Cumul** montre où vous en
êtes à la fin de chaque année.

**Comparer avec le budget.** Les montants du dossier sont les vôtres : rien n’est repris du budget.

1. Cliquez sur **Rapprocher du budget**. L’écran montre le prévu, l’enveloppe, le commandé, le payé et le coût final estimé du jour.
2. Lisez l’écart avec votre investissement de départ. Il n’est pas calculé si les deux devises sont différentes.
3. Pour garder cette comparaison, cliquez sur **Figer ce rapprochement**, puis sur **Enregistrer**.

La copie garde sa date et son auteur. Pour l’enlever, cliquez sur **Retirer le rapprochement figé**, puis sur **Enregistrer**.

**Exporter en PDF.** Seul le dossier d’opportunité a ce bouton.

1. Enregistrez vos changements : le PDF reprend la version enregistrée.
2. Cliquez sur **Exporter en PDF…** et choisissez un dossier hors de l’Espace de travail.

Le PDF contient les textes, les résultats et le classement de la matrice citée. Il contient aussi le rapprochement figé, avec ses montants du
jour où vous l’avez figé. Il n’a pas de graphique.

### Voir une analyse en dessin

Une Ishikawa et une matrice de décision ont deux boutons : **Tableau** et **Dessin**.

- **Ishikawa** : le problème est à droite, les familles et leurs causes sont autour. Un texte très long est raccourci dans le dessin seulement.
- **Matrice de décision, Barres des scores** : une barre par option.
- **Matrice de décision, Grille colorée** : plus la case est foncée, meilleure est la note.

![Ishikawa en dessin : quatre familles de causes, le problème à droite](images/img-analyse.webp)

Pendant la saisie, vos champs restent affichés avec le dessin. Votre choix ne change rien pour les autres, et vous le retrouvez à la prochaine
ouverture.

### Limites et confidentialité

| Analyse | Ce qu’elle peut contenir au plus |
|---|---|
| **SWOT** | 50 lignes par case |
| **Pareto** | 50 catégories |
| **Ishikawa** | 12 familles et 50 causes par famille |
| **Matrice de décision** | 20 critères et 20 options |
| **Dossier d’opportunité** | 30 années et 4 000 signes par texte |

Un projet garde 200 analyses au plus, archivées comprises.

**À savoir :**

- Une analyse suit le projet : dans son fichier d’export et, en équipe, chez les personnes qui y ont accès.
- Dans un projet clos ou en lecture seule, vous lisez les analyses sans les modifier. Le PDF du dossier reste possible.
- L’historique du projet garde les textes enregistrés, avec les noms et les montants que vous y écrivez.
- Rien n’est envoyé à une IA.
- **Anonymiser les données des autres personnes**, dans l’export des données, remplace aussi leurs noms dans les analyses. Relisez toujours le
  fichier : voir le [chapitre 2](02-espace-sauvegarde.md).
