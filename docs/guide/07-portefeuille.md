# 7. Portefeuille

Cas d’usage : UC-21. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Indicateurs consolidés, remontée au projet source | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Dépendances entre projets, conflits, cycles refusés | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Charge partagée et capacité appliquée | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Export du graphe des dépendances en `.vsdx` (onglet **Dépendances** d’un projet et Portefeuille) | `STATUS.md`, UC-21 : intégré ; fichier relu par le lecteur du produit (test d’intégration) ; e2e `portfolio-export-vsdx.spec.ts` ; ouverture dans Visio et LibreOffice Draw **non vérifiée** ; en mode équipe, un compte exporte les dépendances des projets qu’il lit (déclaré au catalogue des droits) ; depuis le moment C MC20, un élément d’un projet que le compte ne lit pas est masqué (« élément d’un projet non accessible », ni référence, ni titre, ni projet) dans l’onglet et dans le fichier `.vsdx` ; depuis le moment C MC25 (règle définitive), un élément n’est en clair que si le compte peut lire cet élément, ou a « Lire les dépendances » attribué sans condition sur ce projet ; « Lire les dépendances » attribué sur tout l’espace ou sous condition ne lève jamais le masque (lire l’élément, même par une permission sur tout l’espace, le met en clair ; lire seulement son projet ne suffit plus) ; les mêmes éléments sont masqués dans le portefeuille et dans l’onglet d’un projet ; un élément masqué est transmis « sans statut de projet ni « supprimé » » ; depuis le moment C MC26, un élément masqué s’affiche dans l’onglet d’un projet et dans le portefeuille par son seul libellé neutre, sans bouton vers le projet illisible, « ni projet, statut, type, état, dates ou « supprimé » » ; Windows non vérifié |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |
| Synthèse « Priorités par projet », recherche et filtres sur les indicateurs (lot UI) | Intégré à l’assemblage local (branche `devin/ui-tranche-d`, tranche C du lot UI) ; vérifié par les tests automatisés du lot (essais unitaires de U) ; état non encore recopié dans STATUS.md ; **Windows non vérifié par la recette humaine** |

## Indicateurs

Menu **Portefeuille**, onglet **Indicateurs** : la synthèse **Priorités par projet** vient en premier — une ligne
par projet, cinq colonnes (Projet, Avancement, En retard, Blocages, Prochain jalon) pour repérer une décision sans
lire douze colonnes. **Chaque valeur ouvre le projet source** sur le bon onglet.

Au-dessus du tableau, une **recherche** (nom ou code de projet) et des **filtres par signal** — En retard, Éléments
bloqués, Décisions en attente, Jalon dépassé, Dépassement de budget, Dépendances en conflit, chacun avec le nombre de
projets concernés — restreignent l’affichage sans rien modifier. Le compteur reste explicite (« 3 projets affichés
sur 12 ») et **Réinitialiser** rend la liste entière. Le détail complet (méthode, étape, risques, budget,
dépendances, activité — une ligne par projet, douze colonnes) est replié sous **Détails par projet** ; la recherche
et les filtres s’y appliquent aussi.

Dans la colonne **Budget** de ce détail, un projet dont une ligne a un payé au-delà du commandé qui n’est encore ni vu
ni expliqué porte une marque, à côté de « Dépassement » s’il y a lieu : « Dépassement à expliquer » quand la méthode du
projet rend la cause obligatoire, sinon « Dépassement du commandé » (un projet qui a les deux cas porte la première) ;
cette marque ne change pas le filtre « Dépassement de budget ». Un compte qui ne lit pas tous les éléments du projet voit la
marque de ses seules lignes, avec la mention « Lignes que vous lisez » sous les montants (chantier EQUIPE-DROITS,
étape 2 ; intégré et vérifié sur le produit assemblé, vérification complète du 2026-12-01). Le reste est intégré au produit
assemblé et essayé sous Linux (vérification complète du 2026-11-26) ; Windows non vérifié.

![Synthèse « Priorités par projet » du portefeuille](images/ui-d-05-portefeuille-priorites.webp)

**Graphique d’avancement.** Entre la barre de recherche et la synthèse, des barres horizontales montrent la part
terminée de chaque projet affiché (en pour cent) : la recherche et les filtres s’y appliquent comme à la synthèse. Un
projet dont l’avancement est sans objet, ou qui n’a encore aucun objet de travail, n’a pas de barre (jamais « 0 % ») et
reste nommé dans **Voir les données du graphique**, avec la raison. Aucun montant n’y figure : les projets peuvent avoir
des devises différentes. Un clic sur une barre ouvre le projet ; au clavier, le même lien est dans la synthèse. Chantier
BAO-6 : intégré au produit assemblé (2026-11-19) et vérifié sous Linux (e2e `bao-6-graphiques.spec.ts`) ; Windows non vérifié.

Viennent ensuite les **synthèses du portefeuille**, recalculées par le noyau sur les projets retenus par le filtre du
portefeuille (actifs, ou actifs + clôturés et archivés si la case « Inclure les projets clôturés et archivés » est
cochée — le périmètre est écrit au-dessus des totaux ; la recherche et les filtres d’affichage ne modifient pas ces
valeurs). La règle de calcul de chaque synthèse est repliée sous « Comment est-ce calculé ? ». Dans la liste des
projets, la carte d’un projet indique le nombre d’éléments en retard, si votre compte peut lire le portefeuille. Un
indicateur sans objet est marqué « Non applicable », avec l’explication. Quand les points d’avancement d’un projet ne
sont pas lus (en équipe, votre compte ne lit pas ses points ; ou la vérification de ce droit a échoué), une phrase sous
les synthèses le dit : les éditions diffusées de ses points restent alors comptées dans l’« Avancement global » et dans
l’avancement de ce projet.

![Portefeuille](images/f02-portefeuille.webp)

**Exporter ou imprimer les indicateurs.** Sur l’onglet **Indicateurs**, **Exporter…** (barre du portefeuille, à droite)
enregistre les indicateurs dans un fichier **PDF** (page A4 en largeur) ou **Excel (.xlsx)** (une feuille, valeurs écrites
comme du texte). Le fichier reprend les **projets affichés** — la recherche et les filtres s’appliquent, comme à la
synthèse — en deux tableaux (« Priorités par projet », « Détails par projet »), puis les synthèses du portefeuille, qui
portent sur tous les projets retenus par le filtre du portefeuille (le fichier le dit), et les règles de calcul. Un
indicateur sans objet pour la méthode d’un projet est écrit « Sans objet » avec la raison, une valeur absente « — »,
jamais 0 ; chaque montant garde la devise de son projet et **des devises différentes ne sont jamais additionnées**. Les
valeurs sont recalculées au moment de l’export, sous les droits de votre compte : un projet que vous ne lisez pas n’est
jamais dans le fichier. Dans « Détails par projet », la colonne **Météo**, juste après « Projet », écrit la météo du
dernier point d’avancement avec les mots de l’écran (« ☀ Bon », « ⛅ À surveiller », « ⛈ En difficulté »), sans la date du
point ; elle écrit « — » pour un projet sans point, au-delà des 2 000 premiers projets du fichier, et partout si votre compte
ne lit pas la météo du portefeuille (le fichier est écrit quand même, et rien n’est noté au Journal). La colonne
« Dépassement du payé », après « Dépassement », reprend la marque de l’écran (« Dépassement à expliquer » ou « Dépassement du
commandé ») et écrit « — » sans marque ; pour un compte qui ne lit pas tous les éléments du projet, elle est suivie de
« (lignes lues) » (Windows non vérifié). Le graphique d’avancement n’est pas dans le fichier. Le bouton n’apparaît que sur l’onglet
« Indicateurs », s’il y a au moins un projet affiché et si votre compte peut exporter ; le fichier est enregistré hors du
dossier de l’espace.

**Imprimer**, à côté, imprime l’onglet « Indicateurs » tel qu’il est affiché (recherche et filtres compris, graphique
d’avancement compris) par la fenêtre d’impression de votre système, sous le titre « Indicateurs du portefeuille » : le
menu, la barre du portefeuille et les boutons ne sortent pas. Essayé sous Linux ; non vérifié sous Windows.

**Météo.** Dans « Détails par projet », la colonne **Météo**, juste après « Projet », montre la météo du dernier point
d’avancement de chaque projet affiché (symbole et mot : « ☀ Bon », « ⛅ À surveiller » ou « ⛈ En difficulté », puis la date
du point) ; un clic ouvre les points d’avancement du projet (voir le [chapitre 4](04-projets-vues.md)). La météo est
posée par une personne lors d’un point, jamais calculée par le logiciel : un projet sans point montre « — », comme un
projet dont votre compte ne lit pas la météo (rien n’en est dit de plus). La colonne suit la recherche et les filtres ;
au-delà des 2 000 premiers projets affichés (la borne d’une lecture de la météo, `REPORT_PROJECTS_MAX` dans le logiciel),
la météo n’est pas lue et une phrase le dit. **Exporter…** reprend cette colonne (PDF et classeur), avec la météo seule,
sans la date du point (voir plus haut).

## Dépendances entre projets

Dans un projet, onglet **Dépendances** : choisissez l’**Élément du projet (aval)**, recherchez la cible dans un autre
projet, puis **Ajouter la dépendance**. Un conflit de dates est expliqué (« L’échéance de l’amont … dépasse le début
de l’aval … ») ; une dépendance circulaire est refusée. Le projet amont voit la dépendance sous « nécessaire à ».
Les dates se comptent comme dans le Gantt, en jours de travail du responsable de l’amont si votre compte peut lire ses
jours (sinon en jours de l’équipe ; pour un projet tenu par un prêt, en jours portés par le prêt) et dates comprises :
un aval qui commence le jour même où l’amont finit est en conflit (« 1 jour de travail de retard »), un aval qui
commence le premier jour de travail suivant (le lundi après un vendredi) ne l’est pas.
Pour une méthode sans dates, l’onglet l’indique.

**Simuler un glissement.** Dans l’onglet **Dépendances** du projet amont, chaque ligne « Nécessaire à » porte le bouton **« Simuler un
glissement »**. Saisissez de combien de jours de travail l’élément glisse (de 1 à 130) : la fenêtre montre, projet par projet, les éléments
et les jalons qui en dépendent repoussés juste assez (dates avant et après, comme dans le Gantt, en jours de travail de chaque élément), ceux
qui ne bougent pas et pourquoi (assez de marge, terminé, annulé, sans dates, supprimé), la fin de chaque projet avant et après, et la source
de chaque lien (projet qui le tient, date, auteur). Elle dit aussi la charge que portent aujourd’hui les éléments déplacés, puis la charge de chaque personne après le glissement : pour chaque
unité, un tableau « Aujourd’hui » / « Après glissement » de chaque personne qui porte une part des éléments déplacés, avec sa capacité, la
semaine en cours et les semaines en surcharge (« ▲ surcharge »), comptées comme la charge partagée aux dates du glissement. Un élément en
retard compte pour la personne qui en est responsable. Si votre compte ne lit pas tous les projets, la comparaison est calculée sur ses
seuls projets ; s’il ne lit pas la charge partagée ou pas tous les éléments des projets concernés, la charge après glissement ne lui est pas
rendue et la fenêtre le dit. Les fins prévues des étapes ne sont pas déplacées. Un élément ou un projet que votre compte ne lit pas n’est
jamais nommé : son lien est dit « non consultable ici, à vérifier ». Simulation : rien n’est écrit. Aucun élément, aucun lien ni aucune
charge ne change, dans ce projet comme dans les autres ; les liens entre projets sont suivis en lecture seulement.

![Dépendance en conflit](images/f01-dependances-projet.webp)

### Exporter le graphe des dépendances

Le bouton **Exporter le graphe (.vsdx)…**, dans l’onglet **Dépendances** d’un projet et dans le **Portefeuille**,
enregistre un fichier `.vsdx` : une forme par élément, une flèche de l’amont vers l’aval, les conflits comptés. Le
fichier n’est jamais écrit dans le dossier de l’espace, et un fichier existant n’est remplacé qu’après confirmation.
Son ouverture dans Visio ou LibreOffice Draw n’est pas encore vérifiée.

![Export du graphe des dépendances](images/l13-export-vsdx-projet.webp)

## Charge partagée

Onglet **Charge partagée** : la charge de chaque ressource sur **tous les projets**, avec une **capacité partagée**
saisie ici et nommée comme capacité appliquée. Les capacités saisies dans les projets sont rappelées sans être
appliquées. Un même nom présent dans plusieurs projets est signalé (« homonymie possible ») : le détail permet de
vérifier.

La charge de chaque projet se compte en **jours de travail** de la ressource, comme dans l’onglet Charge (voir le guide 6) : l’écran dit, sous chaque nom, quels
jours ont servi (« jours de Claire », « jours de l’équipe », « lundi à vendredi hors fériés, jours de départ »). La **capacité partagée de chaque période** est la capacité
saisie ici, réduite des jours non travaillés de la ressource ; elle est dite dans la cellule quand elle est réduite, et la surcharge se juge sur elle. Un compte
qui ne lit pas toutes les personnes ne voit, pour une ressource dont il ne lit aucun élément, que sa capacité saisie ; une ressource sans aucun élément compté
(capacité saisie seule) ne montre, elle aussi, que sa capacité saisie, quel que soit le compte.

**Élément en retard et temps passés.** Deux règles à connaître dans ce tableau :

- un élément ouvert dont la fin (ou la seule date) est **passée** y est compté **« non planifié »**, comme dans l’onglet « Charge » du projet : son reste n’est reporté sur aucune semaine ni aucun mois. Il est listé à part, sous **« En retard, à replanifier »** (la charge sans date reste sous « Charge non planifiée (sans date) »), et chaque ligne ouvre l’onglet « Temps » du projet, section « À replanifier » ;
- les **temps passés** et les **restes à faire** saisis dans l’onglet « Temps » sont **repris** ici, comme dans l’onglet « Charge » du projet : un élément qui a des temps compte pour son reste à faire, réparti à partir d’aujourd’hui (voir le [chapitre 6](06-risques-budget.md), « Temps passés »).

**Disponible de la semaine et reste à replanifier.** Sous chaque nom, l’écran dit le **disponible sur le plan** de la semaine (ou du mois) en cours : la capacité partagée de la période moins la charge prévue, ou la surcharge ; et, à part, le reste **en retard à replanifier**, qui n’entre pas dans ce disponible. Exemple : 4 j de capacité, 3 j prévus cette semaine et 2 j en retard donnent « 1 j disponible sur le plan » et « 2 j à replanifier ». Sans capacité partagée saisie, le disponible n’est pas calculé. Chaque cellule sans surcharge dit aussi son disponible (une cellule en surcharge n’affiche que « ▲ surcharge »), et la capacité de chaque projet (son « enveloppe », onglet « Charge » du projet) est rappelée avec sa charge de la période, sans être appliquée ici.

**Projet emprunté.** Dans ce tableau, un projet que l’on vous a prêté compte sa charge avec les jours de travail portés par le prêt, comme son onglet « Charge » ; l’écran le dit sous le tableau, dans « Règles de calcul » (« Projet emprunté « … » »), et les jours dits sous chaque nom restent ceux de votre espace : ils réduisent la capacité partagée de chaque période, pas la charge de ce projet. Si les jours portés par le prêt ne se lisent pas, la charge de ce projet est répartie en jours du calendrier, jamais avec les jours de votre espace ; un prêt fait avant la mise à jour qui fait voyager les jours de travail (voir le [chapitre 16](16-partage-de-projet.md), « Jours de travail portés par un prêt ») ne porte aucun jour, et le projet compte alors avec les jours de votre espace.

**Simuler un arbitrage.** Sous chaque personne chargée, le bouton **« Simuler un arbitrage »** ouvre une fenêtre où l’on compose un ou deux scénarios : reporter un élément de quelques jours de travail (les tâches qui le suivent dans le même projet sont repoussées avec lui, comme dans le Gantt et le lissage), le réaffecter à une autre personne en entier ou en partie (renfort ; la personne se choisit dans la liste des personnes de l’unité, et un nom hors de cette liste est signalé), ou reprendre un reste en retard sur la semaine en cours ou les suivantes. La fenêtre compare côte à côte l’état actuel et chaque scénario : capacité, charge de la période en cours et disponible ou surcharge, reste en retard, charge par période, éléments déplacés, jalons et fin de chaque projet. À côté du reste en retard d’une personne, **« Simuler la reprise cette semaine »** ouvre la même fenêtre avec la reprise de tout ce reste déjà composée. Elle ne porte que sur les éléments que votre compte lit. Simulation : rien n’est écrit. Projets, éléments, personnes et capacités restent inchangés tant que vous n’appliquez pas un scénario.

**Appliquer un scénario.** Sous chaque scénario, **« Appliquer le scénario A »** (ou B ; **« Confirmer la reprise »** pour une reprise du retard) écrit exactement ce que montre la simulation, après l’avoir refaite : si un élément ou une affectation a changé depuis, si votre compte ne peut pas modifier tous les éléments (ou affecter des personnes) de chaque projet touché, ou si un scénario contient un changement refusé, rien n’est écrit et la fenêtre dit pourquoi ; le report d’un élément déjà commencé qui repousse d’autres tâches ou la fin du projet demande de cocher une case. Un échec en cours défait ce qui avait été écrit, et un seul « Annuler » défait l’ensemble (un élément changé depuis est gardé, et dit) ; **« Consigner la décision »** (offert tant que le scénario n’est pas annulé) ouvre ensuite la fiche d’une décision préremplie (scénario, chiffres avant et après, éléments cités par leur référence) dans le projet que vous choisissez, créée seulement quand vous l’enregistrez.

**Relève d’une personne indisponible.** Sur la ligne d’une personne, **« Relève… »** (ou **« Relève d’une personne… »** en tête du tableau, pour une personne sans charge ni capacité) ouvre la liste des **actions ouvertes dont elle est responsable**, dans tous les projets actifs que votre compte lit ; elles sont cochées, décochez celles qui restent à elle. Une action où elle n’est citée que dans un autre champ « personne », ou dont le responsable est un simple champ texte, est listée « à revoir dans la fiche », sans être cochée ; une action dont le responsable est une autre écriture de son nom (alias de la liste des personnes, espace en trop) est dite « au nom approchant », sans être cochée ; les actions des projets clos, archivés ou des copies ne sont pas proposées, elles sont comptées ; ses parts d’affectation sont rappelées et restent telles quelles. Choisissez la personne qui reprend dans la liste des personnes (un nom hors de la liste est permis, et signalé), puis **« Réaffecter »** : seul le champ « Responsable » de chaque action est réécrit. Avant toute écriture, chaque projet doit être modifiable et votre compte doit pouvoir modifier tous ses éléments ; sinon rien n’est écrit. Une action changée ou supprimée depuis la lecture est refusée et dite, les autres sont écrites (« 2 réaffectées à Marie Martin, 1 refusée : … »), et chaque ligne écrite dit « reprise par Marie Martin », comme la ligne de Marie Martin dans le tableau. Une action décochée le reste quand la liste est relue. Un seul « Annuler » défait la relève (une action changée depuis est gardée, et dite) ; « Fermer » attend la fin de l’écriture. **« Préparer le message… »** donne un texte par projet, avec les seules actions reprises dans ce projet ; **« Copier »** le met dans le presse-papiers : rien n’est envoyé.

![Charge partagée](images/f03-charge-partagee.webp)

## Feuille de route

Onglet **Feuille de route** : une ligne par projet que vous voyez, sur une même échelle de temps, en lecture seule. Elle
ne change rien aux projets.

- La **barre** va du plus petit début à la plus grande fin des éléments datés que vous lisez dans le projet (même règle
  que la frise du planning). Un projet sans élément daté n’a pas de barre : la ligne dit « Aucune date ».
- **▲** marque la fin prévue d’une étape (planifiée dans l’onglet Étapes du projet) ; **▲!** dit qu’elle est dépassée
  pour l’étape en cours d’un projet actif. **◆** marque un jalon daté (élément de type jalon qui a une date) ; un jalon
  sans date n’est pas placé. Le trait pointillé est **aujourd’hui**.
- Les étapes et leurs fins prévues ne sont montrées que pour les projets dont vous lisez la fiche ; sinon la ligne dit
  « Étapes non lues ». Un projet que vous ne voyez pas n’a pas de ligne, et ses dates ne comptent pas dans l’échelle.
- « ⚠ N dépendances en conflit » reprend le nombre de l’onglet « Dépendances » et y mène d’un clic.
- Le nom du projet est un bouton : clic ou Entrée ouvre le projet. Chaque ligne a aussi une phrase lue par le lecteur
  d’écran, qui dit la même chose que le dessin (période, étape en cours, fins prévues, jalons, conflits).
- La case « Inclure les projets clôturés et archivés » s’applique comme dans les autres onglets.

## Priorités et score

Onglet **Priorités** : une aide pour comparer les projets selon des critères communs à l’espace. **Le score est une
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
- **Auteur des critères** : chaque critère porte le nom de la personne qui l’a créé et de celle qui l’a modifié en dernier ; ces noms accompagnent le critère dans ce que lisent tous ceux qui ont accès au portefeuille (l’écran ne les affiche pas, l’historique de l’espace les montre). Ne mettez pas de remarque personnelle dans le nom d’un critère.
- Droits : sans le droit d’écrire, l’onglet est en lecture seule et le dit. Les notes et le score d’un projet ne sont
  montrés qu’à qui lit sa fiche (« Notes non lues » sinon). Un projet clôturé ou archivé ne se note pas. Pour un projet que ce poste a prêté ou donné, l’enregistrement d’une note demande l’accord habituel de la personne ; sans lui il est refusé et l’écran le dit dans un bandeau (l’écran ne distingue pas ces projets d’avance).
- En équipe, critères et notes sont partagés par la synchronisation ; les notes ne voyagent pas avec le fichier du
  projet (prêt, don, « Exporter le projet ») et l’historique du projet dit seulement « Note de priorité modifiée ».
