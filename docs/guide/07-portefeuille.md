# 7. Portefeuille

[Retour au sommaire](README.md)


## Indicateurs

Rubrique **Vue d’ensemble** (partie **Portefeuille**, en tête du menu : la partie s’ouvre sur elle) : la page s’ouvre sur **Projets à surveiller**, sa seule vue d’arrivée. Les sept
autres vues — **Dépendances**, **Charge partagée**, **Feuille de route**, **Priorités**, **Programmes et objectifs**, **Arbitrages**,
**Choix selon le budget** — se choisissent sous **Autres vues**, à droite ; **← Projets à surveiller** y ramène. La synthèse
**Priorités par projet** vient en premier — une ligne
par projet, cinq colonnes (Projet avec son étape, Avancement avec une barre, Blocages, En retard, Prochain jalon) pour repérer
une décision sans lire douze colonnes. Les projets qui ont le plus de blocages viennent d’abord, puis ceux qui ont le plus de retards. **Chaque valeur ouvre le projet source** sur le bon onglet.

Au-dessus du tableau, une **recherche** (nom ou code de projet) et des **filtres par signal** — Éléments bloqués, En
retard, Décisions en attente, Jalon dépassé, Dépassement de budget, Dépendances en conflit, chacun avec le nombre de
projets concernés ; seuls les signaux présents sur au moins un projet sont proposés — restreignent l’affichage sans rien modifier. Le compteur reste explicite (« 3 projets affichés
sur 12 ») et **Réinitialiser**, montré dès qu’un filtre est posé, rend la liste entière. Le détail complet (méthode, étape, risques, budget,
dépendances, activité — une ligne par projet, douze colonnes) est replié sous **Détails par projet**, dont le titre dit combien de projets sont à surveiller ou en difficulté ; la recherche
et les filtres s’y appliquent aussi.

Dans la colonne **Budget** de ce détail, un projet dont une ligne a un payé au-delà du commandé qui n’est encore ni vu
ni expliqué porte une marque, à côté de « Dépassement » s’il y a lieu : « Dépassement à expliquer » quand la méthode du
projet rend la cause obligatoire, sinon « Dépassement du commandé » (un projet qui a les deux cas porte la première) ;
cette marque ne change pas le filtre « Dépassement de budget ».

![Synthèse « Priorités par projet » du portefeuille](images/ui-d-05-portefeuille-priorites.webp)

**Graphique d’avancement.** Sous le tableau, replié sous **Avancement par projet, en graphique**, dès qu’un projet du portefeuille a commencé (part terminée
au-dessus de 0 %), des barres horizontales montrent la part terminée de chaque projet affiché (en pour cent) : la recherche et les filtres s’y appliquent comme à la synthèse. Un
projet dont l’avancement est sans objet, ou qui n’a encore aucun objet de travail, n’a pas de barre (jamais « 0 % ») et
reste nommé dans **Voir les données du graphique**, avec la raison. Aucun montant n’y figure : les projets peuvent avoir
des devises différentes. Un clic sur une barre ouvre le projet ; au clavier, le même lien est dans la synthèse.

Viennent ensuite, repliées sous leur titre, les **synthèses du portefeuille**, recalculées par le noyau sur les projets retenus par le filtre du
portefeuille (actifs, ou actifs + clôturés et archivés si la case « Inclure les projets clôturés et archivés » est
cochée — le périmètre est écrit au-dessus des totaux ; la recherche et les filtres d’affichage ne modifient pas ces
valeurs). La règle de calcul de chaque synthèse est repliée sous « Comment est-ce calculé ? ». Dans la liste des
projets, la carte d’un projet indique le nombre d’éléments en retard. Un
indicateur que la méthode du projet ne permet pas est marqué « Sans objet », avec l’explication. Les retards, les blocages,
les décisions et les dépendances d’un projet clôturé ou archivé aussi : seuls son avancement et ses montants comptent encore. Quand les points d’avancement d’un projet ne
sont pas lus, une phrase sous
les synthèses le dit : les éditions diffusées de ses points restent alors comptées dans l’« Avancement global » et dans
l’avancement de ce projet.

![Portefeuille](images/f02-portefeuille.webp)

**Exporter ou imprimer les indicateurs.** Sur la vue **Projets à surveiller**, **Exporter…** (barre du portefeuille, à droite)
enregistre les indicateurs dans un fichier **PDF** (page A4 en largeur) ou **Excel (.xlsx)** (une feuille, valeurs écrites
comme du texte). Le fichier reprend les **projets affichés** — la recherche et les filtres s’appliquent, comme à la
synthèse — en deux tableaux (« Priorités par projet », « Détails par projet »), puis les synthèses du portefeuille, qui
portent sur tous les projets retenus par le filtre du portefeuille (le fichier le dit), et les règles de calcul. Un
indicateur sans objet pour la méthode d’un projet est écrit « Sans objet » avec la raison, une valeur absente « — »,
jamais 0 ; chaque montant garde la devise de son projet et **des devises différentes ne sont jamais additionnées**. Les
valeurs sont recalculées au moment de l’export. Dans « Détails par projet », la colonne **Météo**, juste après « Projet », écrit la météo du
dernier point d’avancement avec les mots de l’écran (« ☀ Bon », « ⛅ À surveiller », « ⛈ En difficulté »), sans la date du
point ; elle écrit « — » pour un projet sans point, au-delà des 2 000 premiers projets du fichier. La colonne
« Dépassement du payé », après « Dépassement », reprend la marque de l’écran (« Dépassement à expliquer » ou « Dépassement du
commandé ») et écrit « — » sans marque. Le graphique d’avancement n’est pas dans le fichier. Le bouton n’apparaît que sur la vue
« Projets à surveiller », s’il y a au moins un projet affiché ; le fichier est enregistré hors du
dossier de l’Espace de travail.

**Imprimer**, à côté, imprime la vue « Projets à surveiller » telle qu’elle est affichée (recherche et filtres compris, graphique
d’avancement compris, même replié) par la fenêtre d’impression de votre système, sous le titre « Indicateurs du portefeuille » : le
menu, la barre du portefeuille et les boutons ne sortent pas.

**Météo.** Dans « Détails par projet », la colonne **Météo**, juste après « Projet », montre la météo du dernier point
d’avancement de chaque projet affiché (symbole et mot : « ☀ Bon », « ⛅ À surveiller » ou « ⛈ En difficulté », puis la date
du point) ; un clic ouvre les points d’avancement du projet (voir le [chapitre 4](04-projets-vues.md)). La météo est
posée par une personne lors d’un point, jamais calculée par le logiciel : un projet sans point montre « — ». La colonne suit la recherche et les filtres ;
au-delà des 2 000 premiers projets affichés (la borne d’une lecture de la météo, `REPORT_PROJECTS_MAX` dans le logiciel),
la météo n’est pas lue et une phrase le dit. **Exporter…** reprend cette colonne (PDF et classeur), avec la météo seule,
sans la date du point (voir plus haut).

## Toutes les tâches

Rubrique **Toutes les tâches** (partie **Portefeuille**, sous **Vue d’ensemble**) : les tâches de tous vos projets actifs sur un seul écran.
Rien n’est recopié : vous voyez et vous changez les mêmes tâches que dans chaque projet. Chaque élément dit son projet, par son code
ou, s’il n’en a pas, par son nom. En haut à droite, trois affichages :

- **Kanban** : quatre colonnes communes, **À faire**, **En cours**, **Bloqué** et **Terminé**. Une cinquième, **Sans statut**, paraît si un
  projet a des cartes sans statut. Glisser une carte change son statut dans son projet, avec les règles de ce projet. Si plusieurs statuts
  conviennent, l’écran vous demande lequel. Si aucun ne convient, la carte reste en place et la raison est écrite. Au clavier,
  **Alt + flèche** déplace la carte. Le tableau peut se ranger par projet.
- **Calendrier** : par **Mois**, par **Semaine** ou en **Liste**. Glisser un élément, ou **Alt + flèche**, change sa date dans son projet et garde
  sa durée. Une phrase sous la grille propose de repousser les tâches suivantes ou d’annuler.
- **Planning** : une partie par projet, qui se replie d’un clic. Replié, un projet dit encore combien d’éléments sont bloqués ou en
  retard. **Affichage** règle l’échelle et montre les éléments terminés. Cet affichage se lit : pour changer une date, ouvrez la fiche.

Les filtres (projet, personne, échéance, recherche) valent pour les trois affichages. Un clic sur un élément ouvre sa fiche ; la fermer vous
ramène au même endroit. Un blocage est en rouge avec une main, un retard en jaune avec le nombre de jours.

Les exigences, les risques, les anomalies et les demandes de changement gardent leurs propres tableaux dans chaque projet. Le Calendrier et le
Planning montrent en plus les jalons, et ce que le calendrier ou le planning de chaque projet montre déjà.

## Dépendances entre projets

Dans un projet, rubrique **Dépendances** : choisissez l’**Élément du projet qui attend**, recherchez l’élément attendu dans un autre
projet, puis **Ajouter la dépendance**. Un conflit de dates est expliqué (« L’échéance de … dépasse le début
de …, qui l’attend ») ; une dépendance circulaire est refusée. Le projet de l’élément attendu voit la dépendance sous « nécessaire à ».
Les dates se comptent comme dans le Gantt, en jours de travail du responsable de l’élément attendu (sinon en jours de l’équipe ; pour un projet tenu par un prêt, en jours portés par le prêt) et dates comprises :
un élément qui commence le jour même où finit celui qu’il attend est en conflit (« 1 jour de travail de retard »), un élément qui
commence le premier jour de travail suivant (le lundi après un vendredi) ne l’est pas.
Pour une méthode sans dates, l’onglet l’indique.

**Simuler un glissement.** Dans la rubrique **Dépendances** du projet amont, chaque ligne « Nécessaire à » porte le bouton **« Simuler un
glissement »**. Saisissez de combien de jours de travail l’élément glisse (de 1 à 130) : la fenêtre montre, projet par projet, les éléments
et les jalons qui en dépendent repoussés juste assez (dates avant et après, comme dans le Gantt, en jours de travail de chaque élément), ceux
qui ne bougent pas et pourquoi (assez de marge, terminé, annulé, sans dates, supprimé), la fin de chaque projet avant et après, et la source
de chaque lien (projet qui le tient, date, auteur). Elle dit aussi la charge que portent aujourd’hui les éléments déplacés, puis la charge de chaque personne après le glissement : pour chaque
unité, un tableau « Aujourd’hui » / « Après glissement » de chaque personne qui porte une part des éléments déplacés, avec sa capacité, la
semaine en cours et les semaines en surcharge (« surcharge », précédée d’un triangle d’alerte), comptées comme la charge partagée aux dates du glissement. Un élément en
retard compte pour la personne qui en est responsable. Les fins prévues des étapes ne sont pas déplacées. Simulation : rien n’est écrit. Aucun élément, aucun lien ni aucune
charge ne change, dans ce projet comme dans les autres ; les liens entre projets sont suivis en lecture seulement.

![Dépendance en conflit](images/f01-dependances-projet.webp)

### Exporter le graphe des dépendances

Le bouton **Exporter le graphe (.vsdx)…**, dans la rubrique **Dépendances** d’un projet et dans le **Portefeuille**,
enregistre un fichier `.vsdx` : une forme par élément, une flèche de l’élément attendu vers celui qui attend, les conflits comptés. Le
fichier n’est jamais écrit dans le dossier de l’Espace de travail, et un fichier existant n’est remplacé qu’après confirmation.

![Export du graphe des dépendances](images/l13-export-vsdx-projet.webp)

## Charge partagée

Vue **Charge partagée** (sous **Autres vues**) : la charge de chaque ressource sur **tous les projets**, avec la **capacité** de chaque
personne : la seule, rangée sur sa fiche (liste des personnes), la même que dans la rubrique « Charge » de chaque projet. La saisir ou la modifier
ici la change partout. Un même nom présent dans plusieurs projets est signalé (« homonymie possible ») : le détail permet de
vérifier.

La charge de chaque projet se compte en **jours de travail** de la ressource, comme dans l’onglet Charge (voir le guide 6) : l’écran dit, sous chaque nom, quels
jours ont servi (« jours de Claire », « jours de l’équipe », « lundi à vendredi hors fériés, jours de départ »). La **capacité de chaque période** est la capacité
de la personne, réduite des jours non travaillés de la ressource ; elle est dite dans la cellule quand elle est réduite, et la surcharge se juge sur elle. Une ressource sans aucun élément compté
(capacité saisie seule) ne montre que sa capacité saisie.

**Élément en retard et temps passés.** Deux règles à connaître dans ce tableau :

- un élément ouvert dont la fin (ou la seule date) est **passée** y est compté **« non planifié »**, comme dans la rubrique « Charge » du projet : son reste n’est reporté sur aucune semaine ni aucun mois. Il est listé à part, sous **« En retard, à replanifier »** (la charge sans date reste sous « Charge non planifiée (sans date) »), et chaque ligne ouvre la rubrique « Temps » du projet, section « À replanifier » ;
- les **temps passés** et les **restes à faire** saisis dans la rubrique « Temps » sont **repris** ici, comme dans la rubrique « Charge » du projet : un élément qui a des temps compte pour son reste à faire, réparti à partir d’aujourd’hui (voir le [chapitre 6](06-risques-budget.md), « Temps passés »).

**Disponible de la semaine et reste à replanifier.** Sous chaque nom, l’écran dit le **disponible sur le plan** de la semaine (ou du mois) en cours : la capacité de la période moins la charge prévue, ou la surcharge ; et, à part, le reste **en retard à replanifier**, qui n’entre pas dans ce disponible. Exemple : 4 j de capacité, 3 j prévus cette semaine et 2 j en retard donnent « 1 j disponible sur le plan » et « 2 j à replanifier ». Sans capacité saisie, le disponible n’est pas calculé. Chaque cellule sans surcharge dit aussi son disponible (une cellule en surcharge n’affiche que « surcharge », précédée d’un triangle d’alerte).

**Projet emprunté.** Dans ce tableau, un projet que l’on vous a prêté compte sa charge avec les jours de travail portés par le prêt, comme sa rubrique « Charge » ; l’écran le dit sous le tableau, dans « Règles de calcul » (« Projet emprunté « … » »), et les jours dits sous chaque nom restent ceux de votre Espace de travail : ils réduisent la capacité de chaque période, pas la charge de ce projet. Si les jours portés par le prêt ne se lisent pas, la charge de ce projet est répartie en jours du calendrier, jamais avec les jours de votre Espace de travail ; un prêt fait avant la mise à jour qui fait voyager les jours de travail (voir le [chapitre 16](16-partage-de-projet.md), « Jours de travail portés par un prêt ») ne porte aucun jour, et le projet compte alors avec les jours de votre Espace de travail.

**Simuler un arbitrage.** Sous chaque personne chargée, le bouton **« Simuler un arbitrage »** ouvre une fenêtre où l’on compose un ou deux scénarios : reporter un élément de quelques jours de travail (les tâches qui le suivent dans le même projet sont repoussées avec lui, comme dans le Gantt et le lissage), le réaffecter à une autre personne en entier ou en partie (renfort ; la personne se choisit dans la liste des personnes de l’unité, et un nom hors de cette liste est signalé), ou reprendre un reste en retard sur la semaine en cours ou les suivantes. La fenêtre compare côte à côte l’état actuel et chaque scénario : capacité, charge de la période en cours et disponible ou surcharge, reste en retard, charge par période, éléments déplacés, jalons et fin de chaque projet. À côté du reste en retard d’une personne, **« Simuler la reprise cette semaine »** ouvre la même fenêtre avec la reprise de tout ce reste déjà composée. Simulation : rien n’est écrit. Projets, éléments, personnes et capacités restent inchangés tant que vous n’appliquez pas un scénario. Fermer la fenêtre demande de confirmer si vous avez composé un scénario.

**Appliquer un scénario.** Sous chaque scénario, **« Appliquer le scénario A »** (ou B ; **« Confirmer la reprise »** pour une reprise du retard) écrit exactement ce que montre la simulation, après l’avoir refaite : si un élément ou une affectation a changé depuis, ou si un scénario contient un changement refusé, rien n’est écrit et la fenêtre dit pourquoi ; le report d’un élément déjà commencé qui repousse d’autres tâches ou la fin du projet demande de cocher une case. Un échec en cours défait ce qui avait été écrit, et un seul « Annuler » défait l’ensemble (un élément changé depuis est gardé, et dit) ; **« Consigner la décision »** (offert tant que le scénario n’est pas annulé) ouvre ensuite la fiche d’une décision préremplie (scénario, chiffres avant et après, éléments cités par leur référence) dans le projet que vous choisissez, créée seulement quand vous l’enregistrez.

**Relève d’une personne indisponible.** Sur la ligne d’une personne, **« Relève… »** (ou **« Relève d’une personne… »** en tête du tableau, pour une personne sans charge ni capacité) ouvre la liste des **actions ouvertes dont elle est responsable**, dans tous les projets actifs ; elles sont cochées, décochez celles qui restent à elle. Une action où elle n’est citée que dans un autre champ « personne », ou dont le responsable est un simple champ texte, est listée « à revoir dans la fiche », sans être cochée ; une action dont le responsable est une autre écriture de son nom (alias de la liste des personnes, espace en trop) est dite « au nom approchant », sans être cochée ; les actions des projets clos, archivés ou des copies ne sont pas proposées, elles sont comptées ; ses parts d’affectation sont rappelées et restent telles quelles. Choisissez la personne qui reprend dans la liste des personnes (un nom hors de la liste est permis, et signalé), puis **« Réaffecter »** : seul le champ « Responsable » de chaque action est réécrit. Avant toute écriture, chaque projet doit être modifiable ; sinon rien n’est écrit. Une action changée ou supprimée depuis la lecture est refusée et dite, les autres sont écrites (« 2 réaffectées à Marie Martin, 1 refusée : … »), et chaque ligne écrite dit « reprise par Marie Martin », comme la ligne de Marie Martin dans le tableau. Une action décochée le reste quand la liste est relue. Un seul « Annuler » défait la relève (une action changée depuis est gardée, et dite) ; « Fermer » attend la fin de l’écriture. **« Préparer le message… »** donne un texte par projet, avec les seules actions reprises dans ce projet ; **« Copier »** le met dans le presse-papiers : rien n’est envoyé.

![Charge partagée](images/f03-charge-partagee.webp)

## Feuille de route

Vue **Feuille de route** (sous **Autres vues**) : une ligne par projet que vous voyez, sur une même échelle de temps, en lecture seule. Elle
ne change rien aux projets.

- La **barre** va du plus petit début à la plus grande fin des éléments datés du projet (même règle
  que la frise du planning). Un projet sans élément daté n’a pas de barre : la ligne dit « Aucune date ».
- **▲** marque la fin prévue d’une étape (planifiée dans l’onglet Étapes du projet) ; **▲!** dit qu’elle est dépassée
  pour l’étape en cours d’un projet actif. **◆** marque un jalon daté (élément de type jalon qui a une date) ; un jalon
  sans date n’est pas placé. Un élément ou un jalon annulé ne compte plus. Le trait vertical, avec sa pastille « Aujourd’hui »,
  est la date du jour.
- Si les étapes d’un projet n’ont pas pu être lues, la ligne dit « Étapes non lues ».
- « N dépendances en conflit » reprend le nombre de la rubrique « Dépendances » et y mène d’un clic.
- Le nom du projet est un bouton : clic ou Entrée ouvre le projet. Chaque ligne a aussi une phrase lue par le lecteur
  d’écran, qui dit la même chose que le dessin (période, étape en cours, fins prévues, jalons, conflits).
- La case « Inclure les projets clôturés et archivés » s’applique comme dans les autres onglets.

## Priorités et score

Vue **Priorités** (sous **Autres vues**) : une aide pour comparer les projets selon des critères communs à l’Espace de travail. **Le score est une
aide, jamais une décision** : l’écran le rappelle en permanence (« Aide à la décision : ce classement ne change rien aux
projets. »). Le classement ne change ni le statut, ni l’étape, ni les dates d’un projet, ni la priorité de ses éléments ;
un arbitrage se consigne comme une décision dans le projet, avec les outils habituels.

- **Critères** : aucun n’est créé d’office. Ajoutez-en (nom, **poids** de 1 à 10, **sens** « plus haut = mieux » ou
  « plus haut = moins bien ») ; 20 critères actifs au plus. Un critère n’est jamais supprimé : **Mettre de côté** le
  retire du score en gardant ses notes, **Remettre** le fait compter à nouveau.
- **Notes** : de 1 à 5, une par projet et par critère, choisies dans la liste de la cellule (au clavier comme à la
  souris) ; « — » retire la note.
- **Score** : chaque note est ramenée entre 0 et 1 ((note − 1) / 4, ou 1 − cette valeur pour un critère « plus haut =
  moins bien »), puis pondérée : somme des poids × valeurs, divisée par la somme des poids, en **pour cent du score
  maximal**. Le **Détail** de chaque ligne donne la part de chaque critère.
- Une note manque sur un critère actif : **« Score incomplet »** (avec le nombre de critères notés), sans score ni rang —
  jamais 0.
- **Rang proposé** : du plus haut score au plus bas ; deux scores égaux partagent le rang (« 2e ex aequo »). Le
  graphique montre le score de chaque projet.
- **Auteur des critères** : chaque critère porte le nom de la personne qui l’a créé et de celle qui l’a modifié en dernier ; ces noms accompagnent le critère dans ce que lisent tous ceux qui ont accès au portefeuille (l’écran ne les affiche pas, l’historique de l’Espace de travail les montre). Ne mettez pas de remarque personnelle dans le nom d’un critère.
- Un projet clôturé ou archivé ne se note pas. Pour un projet que ce poste a prêté ou donné, l’enregistrement d’une note demande l’accord habituel de la personne ; sans lui il est refusé et l’écran le dit dans un bandeau (l’écran ne distingue pas ces projets d’avance).
- Les notes ne voyagent pas avec le fichier du projet (prêt, don, « Exporter le projet ») et l’historique du projet dit
  seulement « Note de priorité modifiée ».

## Demandes

La rubrique **Demandes** (partie **Portefeuille**, groupe **Projets** du menu de gauche) réunit les besoins reçus **avant**
qu’ils deviennent des projets : on les saisit, on les qualifie, on décide, puis on crée le projet d’une demande
acceptée. Le score reste une aide, jamais une décision.

- **Saisir.** Le bouton **Nouvelle demande** ouvre une fenêtre : **Intitulé** (obligatoire), **Besoin exprimé**,
  **Demandeur**, **Direction ou service**, **Sponsor pressenti**, **Urgence** (Faible, Normale ou Forte), **Date
  souhaitée** et **Programme** (le projet créé y sera rattaché). La partie **Réponse** donne le **Responsable**, qui
  qualifie la demande et y répond, et la date de la **Réponse promise**. La partie **Estimation** donne le **Coût prévu**
  avec sa devise, la **Charge prévue** en jours et un texte. **Enregistrer la demande** lui donne une référence et ouvre sa
  fiche. Tant qu’aucune demande n’existe, l’écran dit « Aucune demande pour l’instant ».
- **Une demande proche existe déjà.** Pendant la saisie, un cadre cite jusqu’à trois demandes dont l’intitulé
  ressemble au vôtre, avec leur statut. C’est un signalement : vous pouvez enregistrer quand même.
- **Liste ou tableau.** Deux boutons en haut changent la présentation ; votre choix est gardé sur ce poste. La **liste**
  montre le statut, la réponse promise, le responsable, le score et le coût prévu. Le **tableau** range les demandes en
  colonnes : Reçues, En qualification, Reportées, Acceptées, Terminées. Glisser une carte vers « En qualification »
  s’enregistre aussitôt. La glisser vers « Reportées », « Acceptées » ou « Terminées » ouvre sa fiche sur la décision, car
  une décision demande une justification. Au clavier, ouvrez la carte par Entrée : tous les gestes sont dans la fiche.
- **Réponses en retard.** Une demande sans décision dont la date promise est passée porte son nombre de jours de retard,
  en jaune. En tête de page, « 2 réponses en retard » ne montre que celles-là.
- **Afficher, trier, chercher.** **Afficher** choisit « À traiter » (reçues, en qualification, reportées, acceptées),
  « Réponses en retard », « Toutes » ou un statut. **Trier** met en tête ce qui est à traiter d’abord, le meilleur score, le
  coût le plus élevé ou les dernières reçues. La recherche porte sur la référence, l’intitulé, les personnes, la direction,
  le besoin, le résultat attendu et les contraintes. Sous les réglages, une ligne donne le total des coûts, par devise, et des jours. Les
  statuts sont : Reçue, En qualification, Acceptée, Traitée sans projet, Refusée, Reportée, Devenue projet.
- **Exporter…** écrit les demandes affichées en PDF ou en Excel : leurs chiffres, leurs totaux, leur besoin et leur
  dernière décision.
- **Qualifier.** Un clic sur l’intitulé ouvre la fiche. Sa section **Qualification** note la demande de 1 à 5 sur les
  mêmes critères de priorité que les projets (vue **Priorités**, voir plus haut ; sans critère, la fiche renvoie à cette
  vue). La première note, ou le bouton **Commencer la qualification**, fait passer la demande « En qualification ». Le
  **Score** s’affiche en pour cent, ou « Incomplet (n/m) » tant qu’une note manque, ou « Sans critère » ; la
  fiche le rappelle : une aide à la décision, jamais une décision. **Modifier** reprend la saisie tant que la demande
  n’est pas décidée. Si un champ a été modifié ailleurs pendant votre saisie, la fenêtre le dit avant d’enregistrer.
- **Décider.** La section **Décision** propose **Accepter (devient un projet)**, **Traiter sans projet**, **Refuser** ou
  **Reporter**, avec une **Justification** obligatoire, puis **Enregistrer la décision**. Chaque décision reste écrite dans
  la fiche, avec sa date et son auteur. **Reprendre en qualification** rouvre une demande décidée.
- **Créer le projet.** Sur une demande acceptée, **Créer le projet** ouvre la création guidée d’un projet déjà remplie
  (nom, description tirée du besoin et du résultat attendu, et dans la fiche le coût et la charge prévus si la méthode a un
  champ « Moyens ») ; le projet est créé rattaché à la demande, qui passe à « Devenue
  projet ». Il reprend les notes de la demande et sa place dans les essais de **Choix selon le budget**. **Ouvrir le
  projet** y mène ensuite.
![Une demande qualifiée puis acceptée](images/demande-acceptee.webp)

## Programmes et objectifs

Un programme réunit des projets qui servent un même but. La vue **Programmes et objectifs** du Portefeuille (sous **Autres
vues**) montre une carte par programme : avancement, éléments bloqués, retards et objectifs atteints. Les projets clôturés et
archivés comptent dans l’avancement et le budget, mais plus dans les alertes.

- **Créer.** **Nouveau programme** demande un nom ; le reste est facultatif : but, commanditaire, responsable, début, fin
  prévue, enveloppe et devise. La fiche du programme s’ouvre ensuite.
- **La fiche.** Cliquez le nom d’un programme. En haut : l’avancement, les éléments bloqués et en retard, la fin prévue et le
  budget de ses projets face à l’enveloppe. Un dépassement est écrit en toutes lettres.
- **Ses projets.** Choisissez un projet, puis **Rattacher**, **Détacher** le retire sans rien effacer. Les barres placent chaque
  projet dans le temps ; le trait marque aujourd’hui.
- **Ses objectifs.** **Nouvel objectif** fixe un résultat à atteindre : un nombre (de 20 % à 80 % de dossiers en ligne) ou un oui ou
  non. Une échéance, un responsable et les projets qui y contribuent se choisissent dans la même fenêtre.
- **Noter une mesure.** Cliquez le nom d’un objectif, puis donnez la date et la valeur. La courbe montre le chemin parcouru.
  Un jour porte une seule mesure : la noter de nouveau la corrige.
- **L’état d’un objectif** se calcule seul. « À surveiller » : le chemin parcouru a plus de 10 points de retard sur le temps
  passé entre le début et l’échéance. « Dans les temps » : il suit. « En cours » : sans début ou sans échéance, rien ne se
  compare. S’y ajoutent « Pas encore mesuré », « Atteint » et « En retard ».
- **Modifier** un programme ou un objectif : si un champ a été modifié ailleurs pendant votre saisie, la fenêtre le dit avant
  d’enregistrer.
- **Exporter** (sur la fiche) : un fichier PDF ou Excel avec les chiffres, les objectifs et les projets.
- **Classer les projets** (replié) : un tableau donne, pour chaque projet, son **Programme** et sa **Direction** ; le changement
  s’enregistre aussitôt. **Totaux par direction** compte les projets, l’avancement et les retards de chaque direction.

Un programme ou un objectif n’est jamais supprimé : il se met de côté, puis se remet depuis **Mis de côté**, en bas de la vue.
![Vue « Programmes et objectifs »](images/portefeuille-programmes.webp)

## Choix selon le budget

La vue **Choix selon le budget** du Portefeuille (sous **Autres vues**) répond à une question : quels projets et quelles
demandes tiennent dans le budget ?

- **Créer un essai**, puis donner un **Budget** et, si besoin, des **Jours disponibles**. L’essai retient aussitôt
  l’ensemble qui a le plus fort total de scores sans dépasser ces limites. En tête : combien sont retenus, leur coût et leur
  part du score total. Un dépassement s’écrit en rouge.
- Chaque ligne dit **pourquoi** elle est retenue ou non. **Votre choix** l’emporte sur le calcul : **Toujours retenir** ou
  **Toujours écarter**. Un coût absent se saisit dans la ligne ; il ne change ni le projet ni la demande.
- Un projet né d’une demande garde le coût de la demande tant que son budget est vide : la ligne cite la demande.
- Un élément sans toutes ses notes ne peut pas être choisi par le calcul : **Noter les projets** ouvre les priorités.
- **Ce que rapporte chaque budget** : la courbe montre à partir de quel montant dépenser plus n’apporte presque plus rien.
- **Copier dans un nouvel essai** garde le premier et permet d’en régler un autre. **Comparer les essais** les met côte à côte ;
  ce qui change de l’un à l’autre vient en premier.
- **Enregistrer la décision…** prépare un arbitrage avec les projets retenus et non retenus. L’essai y est joint avec tous ses
  chiffres : le modifier ensuite ne change pas la décision gardée. Une demande retenue reste à accepter dans sa fiche.
- **Exporter…** donne l’essai en PDF ou en Excel. **Mettre cet essai de côté** le range ; **Remettre** le fait revenir.

Les réglages d’un essai s’enregistrent tout seuls, et deux essais n’ont jamais le même nom. Si un projet né d’une demande est
effacé pour de bon, votre choix revient à la demande. Rien ne change dans les projets ni dans les demandes.

## Rapports

La rubrique **Rapports** (partie **Portefeuille**) montre tous les projets en une page.

- La première fois, choisissez un modèle : **Santé des projets**, **Qui fait quoi** ou **Budget et demandes**. **Rapport vide**
  laisse tout composer. **Nouveau rapport** en ajoute un autre ; le dernier ouvert revient à la visite suivante.
- **Filtrer** : les listes en haut (projet, programme, direction, personne) agissent sur toute la page. Un clic sur une barre fait la
  même chose avec sa valeur ; un second clic ou **Tout afficher** revient à l’ensemble. Un encart qui ne connaît pas un filtre le dit.
- **Voir d’où vient un nombre** : un clic sur le nombre, ou **Voir les lignes**, ouvre la liste. Ce qui est bloqué vient d’abord, puis
  ce qui est en retard. Un clic sur une ligne ouvre la tâche, le projet ou la demande.
- **Modifier** ouvre la composition : **Ajouter un encart**, **Régler**, déplacer avec les flèches, **Retirer**, qui demande de
  confirmer. Un encart est un nombre, des barres, une courbe ou un tableau. L’aperçu suit chaque réglage. Tout s’enregistre tout seul ; **Terminer** revient à la lecture.
- **Garder ces filtres dans le rapport** les applique à chaque ouverture. Un filtre sur une personne ne se garde jamais.
  Si le projet gardé est clôturé depuis, le rapport le dit et propose **Compter aussi les projets clôturés**.
- **Exporter…** donne le rapport en PDF ou en Excel, avec les filtres affichés. **Mettre ce rapport de côté** le range ; **Remettre** le
  fait revenir. Deux rapports n’ont jamais le même nom.

Les projets clôturés et archivés ne comptent pas, sauf si vous cochez la case ; leurs éléments ne sont alors ni bloqués ni en
retard. Un tiret remplace le nombre quand la méthode du projet ne suit pas les retards ou les blocages, comme un tableau libre. Les
montants d’une autre devise ne sont pas convertis : l’encart dit combien de lignes manquent.

## Arbitrages

La vue **Arbitrages** du Portefeuille (sous **Autres vues**) garde les décisions de comité qui touchent plusieurs projets, avec les priorités
du jour. **Un arbitrage enregistré ne se modifie ni ne se supprime** : une décision qui change s’enregistre comme un
nouvel arbitrage.

- **Enregistrer un arbitrage** ouvre une fenêtre : **Intitulé** (par exemple « comité de pilotage de décembre »),
  **Décidé le**, **Décision** (obligatoire), **Motifs**, puis **Projets concernés et effet sur chacun** (on coche un
  projet et on écrit son effet : prioritaire, reporté, arrêté…). Les priorités du jour (critères, notes, scores et rangs des
  projets actifs) sont gardées avec l’arbitrage. **Enregistrer l’arbitrage** le valide ; la fenêtre rappelle qu’il ne se
  modifie plus.
- **Depuis la simulation de charge** (vue **Charge partagée**), le bouton **Enregistrer comme arbitrage** ouvre la même
  fenêtre avec la case **Joindre la simulation de charge**.
- **Lire.** Chaque arbitrage est une fiche (référence, intitulé, date de la décision, décision, motifs, projets et effet
  sur chacun ; un clic sur le nom d’un projet ouvre son historique). **Voir les données d’entrée** montre les priorités telles
  qu’elles étaient (rang, projet, programme, direction, note de chaque critère, score) et, s’il y en a une, la simulation de
  charge jointe.
![Onglet « Arbitrages »](images/portefeuille-arbitrage.webp)
