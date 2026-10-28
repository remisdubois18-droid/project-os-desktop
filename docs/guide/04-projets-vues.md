# 4. Projets, actions et vues

Cas d’usage : UC-05, UC-08, UC-15, UC-16. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `dfb816a9`) |
|---|---|
| Actions en Liste, Kanban, Planning, Calendrier — UC-16 | Vérifié sous Linux (e2e `tranche1.spec.ts`, `kanban-scroll.spec.ts`) |
| Transition bloquée expliquée | Vérifié sous Linux (e2e `tranche1.spec.ts`, `studio.spec.ts`) |
| Tableau de bord (cockpit) — UC-15 | Vérifié sous Linux (e2e `cockpit.spec.ts`, `dashboard.spec.ts`) |
| Formulaires en sections, fiche projet — UC-08 | Vérifié sous Linux (e2e `forms.spec.ts`, `project-form.spec.ts`) |
| Export d’une vue en `.xlsx`, `.ods`, `.csv` — UC-16 | Vérifié sous Linux (e2e `documents-export-vues.spec.ts`) ; ouverture réelle dans Excel et Calc non vérifiée |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |
| Tableau de bord du projet personnalisable (lot U3) | `STATUS.md`, paragraphe sur l’ergonomie : « tableau de bord du projet personnalisable » ; vérifié sous Linux seulement (e2e `ux-personnalisation.spec.ts`) ; **Windows non vérifié** |
| Onglets du projet rangés en six familles, repères de session entre les vues, aide « Comprendre les champs » (lot UI) | Intégré à l’assemblage local (branche `devin/ui-tranche-d`, tranches A–C du lot UI) ; vérifié par les tests automatisés du lot (e2e `ux-six-familles.spec.ts`, essais unitaires) ; état non encore recopié dans STATUS.md ; **Windows non vérifié par la recette humaine** |

La création d’un projet est décrite au [chapitre 1](01-installer-demarrer.md).

Dans l’écran d’un projet, les onglets sont rangés sous **six familles nommées** : **Synthèse** (Tableau de bord),
**Travail** (les vues de la méthode : Liste, Kanban, Planning, Calendrier…), **Pilotage** (Phases et jalons,
Références, Dépendances, Propositions selon la méthode), **Réunions** (Réunions, Registre des réunions),
**Documents** (quand la méthode prévoit un type documentaire — famille masquée sinon) et **Projet** (Fiche projet,
Historique…). Une famille vide n’est pas affichée. L’onglet **Actions** du texte ci-dessous est la vue qui liste les
actions — son nom exact vient de la méthode.

![Projet rangé en six familles d’onglets](images/ui-d-02-six-familles.webp)

Les **repères de session** vous évitent de repartir de zéro : quand vous rouvrez le même projet dans la même session,
l’application reprend le dernier sous-onglet ouvert et les options de la vue en cours (recherche, éléments terminés
masqués, tri). Ces repères sont gardés **en mémoire seulement** : ils sont effacés au changement de projet ou de
compte, et ne sont **pas** retrouvés après une fermeture complète de l’application.

## Créer et modifier des actions

Onglet **Actions**, **+ Action** : **Titre**, **Responsable**, **Début**, **Échéance**, **Priorité**, puis **Créer**.
L’action reçoit une référence (A-1). Les autres types (décision, réunion, livrable…) se créent par le bouton **Autre… ▾** placé à côté (Échap ferme le menu).

![Liste des actions](images/03-liste.webp)

Cliquez sur un titre pour ouvrir la fiche, modifier, puis **Enregistrer**. Les champs calculés (par exemple une durée)
s’affichent en lecture seule. Si un champ obligatoire d’une section repliée manque, la section s’ouvre.

Dans la fiche, les boutons de **Statut** restent utilisables pendant une saisie non enregistrée : ils enregistrent
d’abord vos modifications, vérifient à nouveau les conditions, puis changent le statut, sans fermer la fiche. Pendant
cette saisie, les raisons d’un statut refusé sont précédées de « Selon la version enregistrée : ». Un compte qui ne peut pas enregistrer
change le statut de la version enregistrée, et la fiche le dit.

Sur les fiches qui ont des champs de risque ou de budget, le lien **Comprendre les champs** ouvre une aide hors ligne
par-dessus la fiche (votre saisie et le focus sont conservés) : elle nomme le rôle de chaque champ **dans votre
méthode** (probabilité, impact, criticité ; prévu, engagé, réalisé…), avec les libellés et options réels, puis un
exemple générique de cotation et de seuils — marqué « Exemple », car il ne vaut pas pour toutes les méthodes. La
même aide est accessible depuis l’entrée **Aide** du menu, onglet **Comprendre les champs**.

![Formulaire en sections](images/16-formulaire-sections.webp)

## Les vues

La même action apparaît, **sous la même référence**, dans toutes les vues. Un élément ouvert dont l’échéance est
passée porte la pastille **En retard** dans la liste, le Kanban et le planning, et le mot « En retard » dans le
calendrier ; le mot est toujours écrit, la couleur ne suffit pas.

- **Kanban** : glissez une carte pour la **placer où vous voulez**, dans sa colonne ou dans une autre (un trait montre
  où elle ira) ; au clavier, **Alt + flèches** ; **+ Ajouter une carte** au bas de chaque colonne ; un tableau large ou
  haut défile de lui-même près du bord (voir « Ordre des cartes, ajout rapide et refus ») ; les colonnes sont les étapes
  de la méthode, que vous pouvez renommer, ordonner, masquer ou regrouper pour ce projet, ou, quand la méthode ne fixe
  pas d’étapes, des colonnes que vous construisez vous-même (voir « Les colonnes du tableau : deux modes ») ;

![Kanban](images/04-kanban.webp)

- **Planning** : barres de début à échéance ;

![Planning](images/05-planning.webp)

- **Calendrier** : éléments à leur date.

![Calendrier](images/06-calendrier.webp)

Quand une transition est interdite par la méthode, l’application **explique pourquoi** (par exemple « Le champ
« Décideur » doit être renseigné. ») au lieu de l’appliquer.

![Transition bloquée expliquée](images/07-transition-bloquee.webp)

### Ordre des cartes, ajout rapide et refus

**Placer une carte.** Dans le Kanban, glissez une carte et lâchez-la entre deux cartes, au-dessus de la première ou en
bas d’une colonne : un trait bleu terminé par deux carrés montre l’endroit. Lâchée dans sa propre colonne, la carte
change de place ; lâchée dans une autre, elle change d’étape **à la place choisie**. Lâchée à sa place, elle ne bouge
pas et rien n’est écrit. L’ordre est gardé quand vous fermez puis rouvrez l’application. Il est propre au Kanban : la
Liste, le Planning et le Calendrier gardent leur tri (par colonne choisie, par référence, par date). Une carte créée
arrive toujours **en bas**.

**Au clavier.** Placez-vous sur une carte avec Tab, puis **Alt + ↑** ou **Alt + ↓** pour la monter ou la descendre d’une
place, **Alt + ←** ou **Alt + →** pour la passer dans la colonne voisine, **en bas**. Le focus reste sur la carte ; une
phrase lue par les aides vocales dit le résultat (« A-2 est maintenant en position 2 sur 4 dans « En cours ». »), et
aussi quand la carte est déjà à la première ou à la dernière place. Entrée ouvre toujours la fiche. Deux touches très
rapprochées : la seconde est ignorée tant que la première n’est pas enregistrée.

**Ajouter une carte.** Au bas de chaque colonne, **+ Ajouter une carte** ouvre un champ « Titre de la carte » : tapez
le titre, Entrée crée la carte (en bas de la colonne) et le champ reste ouvert pour la suivante ; Échap le ferme.
« Fiche complète… » ouvre la fiche avec le titre déjà saisi. Un type de carte qui demande d’autres informations
obligatoires passe directement par la fiche complète. L’ajout rapide **ne contourne aucune règle** de la méthode : la
carte est d’abord créée dans la première colonne, puis placée dans la colonne choisie si la méthode le permet ; sinon
elle reste dans la première colonne et le message le dit.

**Quand la méthode refuse.** Un passage que la méthode ne prévoit pas donne « Cette étape n’est pas permise par votre
méthode », la phrase qui l’explique et les étapes proposées ; la carte reste en place. Un passage bloqué par une
condition garde ses explications (« Le champ « Responsable » doit être renseigné. ») ; quand la méthode permet de
passer outre, la carte porte un bouton **Déroger…** : une justification est obligatoire, puis la carte arrive à
l’endroit où vous l’aviez lâchée, et la dérogation est tracée dans l’historique. Un passage qui demande un commentaire
ouvre une fenêtre « Commentaire obligatoire » : Annuler laisse la carte en place, Confirmer la place là où vous l’aviez
lâchée.

**Les droits.** Changer la place d’une carte est une écriture du groupe « Objets » (« Changer la place d’une carte ») :
le rôle Contributeur l’a ; le rôle Valideur peut déposer une carte dans une autre colonne à une place précise (il a
« Changer l’état d’un objet ») mais pas la réordonner dans sa colonne ; l’Observateur et un compte à lecture partielle
ne la déplacent pas. Un projet clôturé, archivé ou une copie reçue est en lecture seule (aucune carte glissable, aucun
ajout).

**Ce qui n’est pas essayé.** Windows (le glisser natif n’y a jamais été mesuré), une vraie personne devant l’écran,
un lecteur d’écran, un écran tactile, de grands tableaux (des centaines de cartes), et deux postes réels (la
synchronisation de l’ordre n’a été essayée qu’avec deux postes simulés dans un seul processus). Deux postes qui
déplacent **la même carte** en même temps ne se mettent pas d’accord tout de suite : un déplacement suivant de cette
carte les remet d’accord.

### Les colonnes du tableau : deux modes

Au-dessus des colonnes, une ligne dit dans quel mode est le tableau, avec un bouton **Pourquoi ?** qui l’explique. Le mode
est celui de la **méthode** du projet : il ne se choisit pas par un bouton.

**Quand la méthode fixe des étapes** (toutes les méthodes fournies), les colonnes sont ces étapes. Le bouton **Colonnes**
ouvre une fenêtre où vous pouvez, **pour ce projet seulement** et pour toutes les personnes qui y travaillent :

- **renommer** une colonne (le tableau et ses messages emploient alors votre nom, suivi de « (étape « En cours » de la
  méthode) » quand ils parlent d’une règle de la méthode) ;
- **monter** ou **descendre** une colonne (boutons, sans glisser) ;
- **masquer** une colonne : ses cartes restent dans le projet (liste, calendrier…), elles ne s’affichent plus sur ce
  tableau ; la ligne « 2 colonnes masquées (5 cartes) · Afficher » reste toujours visible. La colonne de départ, qui reçoit
  les cartes nouvelles, ne se masque pas ;
- **regrouper** une colonne avec une autre : les cartes des deux étapes s’affichent dans une seule colonne et **chaque
  carte garde son étape visible**. Une carte déposée là depuis une autre colonne prend l’étape de la colonne qui accueille,
  **si la méthode le permet** ; déposée dans la colonne où elle est déjà, elle change seulement de place. **Défaire le
  regroupement** se fait en un geste ;
- **Revenir aux colonnes de la méthode** : noms, ordre, colonnes masquées et regroupées reprennent ceux de la méthode ;
  aucune carte n’est modifiée.

Ces réglages ne changent **ni la méthode ni ses règles de passage** : un passage que la méthode refuse reste refusé,
colonne renommée ou déplacée. **Ajouter ou retirer une étape** demande une nouvelle version de la méthode (menu
Méthodes) : ce n’est pas possible depuis le tableau.

**Quand la méthode ne fixe pas d’étapes** pour ces cartes, le tableau est **libre** : vous créez, renommez, déplacez et
retirez les colonnes. Tant qu’il n’en a aucune, une colonne « Cartes » porte toutes les cartes et le tableau propose
**Commencer avec À faire, En cours, Fait** ou **Ajouter une colonne**. Une carte sans colonne, ou dont la colonne a été
retirée, est dans la **première colonne** ; la première colonne ne se retire pas (elle reçoit les cartes nouvelles). Retirer
une colonne qui contient des cartes demande **où les mettre** ; aucune carte n’est jamais supprimée par un retrait.

**Placer une carte ne la termine pas.** Dans un tableau libre, déposer une carte dans « Fait » ne change aucune étape de la
méthode : pour le tableau de bord, les retards et les rappels, la carte reste « ouverte ». Le rangement dans une colonne libre
n’apparaît que sur le tableau (ni la Liste, ni le Planning, ni le Calendrier).

**Les droits.** Placer une carte est une écriture du groupe « Objets » (rôle Contributeur) ; régler les colonnes est une
configuration du projet (groupe « Projets » : Responsable de projet et administrateur, pas le Contributeur). Un compte dont la
lecture est limitée (à un type, à des objets ou par une règle « seulement mes éléments ») voit les colonnes de la méthode sans
réglage, ou la colonne « Cartes » d’un tableau libre, avec une phrase qui le dit. Un projet clôturé, archivé ou une copie reçue
est en lecture seule : aucun réglage.

**Ce qui n’est pas essayé.** Windows (le glisser natif n’y a jamais été mesuré), une vraie personne devant l’écran, un lecteur
d’écran, de grands tableaux (des centaines de cartes, des dizaines de colonnes) et deux postes réels (la synchronisation des
colonnes n’a été essayée qu’avec deux postes simulés dans un seul processus). Deux postes qui renomment **la même colonne** en
même temps ne se mettent pas d’accord tout de suite : une écriture suivante de cette colonne les remet d’accord. Créer une
colonne libre ou régler un tableau après un changement de méthode empêche d’**annuler** ce changement de méthode d’un clic.

## Exporter une vue

Le bouton d’export d’une vue (**Exporter…**) enregistre ce qui est affiché — mêmes colonnes, filtres, recherche et tri
— en `.xlsx`, `.ods` ou `.csv`, hors du dossier de l’espace. Les valeurs sont écrites en texte, sans formule ; un
fichier existant n’est remplacé qu’après votre confirmation (décision R-41, `STATUS.md` UC-23).

![Exporter une vue](images/l03-export-vue.webp)

## Le tableau de bord

Le **Tableau de bord** du projet est calculé sur les données réelles : avancement, éléments en retard, blocages,
prochaine action, décisions attendues, prochaine réunion, prochain jalon (méthodes à phases), propositions en
attente, activité récente. Chaque élément cité s’ouvre d’un clic.

![Tableau de bord](images/09-cockpit.webp)

La méthode peut composer ce tableau de bord (encarts choisis, listes filtrées : voir le [chapitre 3](03-methodes-studio.md)).

Vous pouvez aussi l’adapter pour vous : **Personnaliser le tableau de bord** permet de retirer un encart (case à
cocher) ou de le réordonner (**↑** / **↓**) ; **Enregistrer le tableau de bord** applique votre choix à tous vos
projets de cette méthode — la méthode elle-même reste inchangée —, **Revenir à la méthode** annule votre
personnalisation. Un encart que la méthode a ajouté depuis votre enregistrement est signalé « Nouveau dans la
méthode » ; si la méthode a changé de version depuis votre personnalisation, un bandeau vous invite à vérifier votre
tableau de bord. Si le nom interne de la méthode est trop long, la personnalisation n’est pas proposée et l’écran le
dit.

![Tableau de bord composé par la méthode](images/ec13-02-projet.webp)

## Fiche projet et historique

L’onglet **Fiche projet** regroupe les informations du projet (code, objectif, dates…), éventuellement en sections, et
les commandes de migration et de clôture. L’onglet **Historique** retrace chaque modification avec son auteur ; il
est conservé après redémarrage.

![Fiche projet en sections](images/ec10-02-fiche.webp)

![Historique après redémarrage](images/08-historique-apres-redemarrage.webp)

## Éléments supprimés

Quand vous supprimez un élément depuis sa fiche, rien n’est effacé : il quitte les vues et le tableau de bord, et se
retrouve dans l’onglet **Éléments supprimés** du projet (famille « Projet », après « Historique »). Le message de
confirmation de la suppression le rappelle : « Vous pourrez le restaurer depuis l’onglet « Éléments supprimés » du
projet. »

Chaque ligne indique la référence, le titre, le type, puis « le … par … » (la date et le nom de la personne qui l’a
supprimé). Le bouton **Restaurer** (nommé avec la référence, par exemple « Restaurer A-1 ») remet l’élément en place en
un clic, sans confirmation : il retrouve sa référence, son état, ses valeurs, ses cases à cocher et ses dépendances, et
reparaît dans toutes ses vues. Un message dit où il est revenu : « A-1 « Titre » est revenu dans le projet « Nom ». ».
Les boutons **Ce projet** et **Tous les projets** choisissent l’étendue de la liste.

À savoir :

- Dans un projet clôturé ou archivé, « Restaurer » est désactivé et l’écran en dit la raison : rouvrez ou désarchivez le
  projet d’abord.
- Si votre compte n’a pas le droit de restaurer, le bouton est désactivé et l’écran le dit ; la lecture de l’onglet
  n’inscrit aucun refus au Journal.
- Seuls les éléments supprimés depuis leur fiche se retrouvent ici. Les dépendances retirées, les cases à cocher
  retirées, les points d’ordre du jour, les participants et les pièces jointes d’une réunion supprimés ne passent pas
  par cet onglet.
- Rien ne se vide et rien ne s’efface tout seul : aucune suppression définitive n’est proposée. Un projet ne se supprime
  pas : il se clôture, puis s’archive.
- L’Historique du projet garde la suppression puis la restauration.

## Rappels et notifications

Le bouton **Rappels**, en haut de l’écran de l’espace, affiche le nombre de rappels du jour. Il ouvre le panneau
« Rappels du jour », qui donne la date en toutes lettres puis les éléments à regarder, en cinq groupes (un groupe vide
n’est pas affiché) :

- **En retard** : les éléments ouverts dont l’échéance est passée ;
- **Jalons** : les jalons de la méthode proches ou dépassés, et la sortie de la phase courante quand sa date prévue est
  dépassée ou proche (sans date prévue, rien) ;
- **Réunions** : celles d’aujourd’hui et de demain, ni tenues ni annulées ;
- **Échéances proches** : aujourd’hui, demain et jusqu’à 3 jours ;
- **Décisions à prendre** : les décisions encore ouvertes.

Un élément n’apparaît qu’une fois, dans le premier groupe qui le concerne. Chaque ligne donne la référence, le titre, le
projet et l’échéance en toutes lettres (« en retard de 3 jours », « aujourd’hui », « demain », « dans 2 jours ») ; un clic
ouvre l’élément (ou l’onglet « Phases et jalons »). Échap ferme le panneau. Un élément supprimé n’est pas compté ; restauré,
il l’est de nouveau. Les copies partielles reçues n’ont pas de rappel. Quand votre compte ne lit pas un projet, le panneau
le dit au lieu d’afficher une liste vide.

Dans le même panneau, **Réglages des rappels** : la case **Notification de bureau** (l’interrupteur) et deux choix,
**Au lancement de l’application** (une notification à chaque lancement) et **Une fois par jour** (une par jour et par
espace, au premier moment où l’application est ouverte ce jour-là, y compris si elle reste ouverte la nuit). Le texte du
panneau le précise : « Les rappels ne s’affichent que lorsque l’application est ouverte. Rien n’est envoyé hors de ce
poste. » et « Ce réglage vaut pour ce poste. » Hors de l’application de bureau, ces réglages sont grisés.

À savoir :

- **Rien n’est rappelé quand l’application est fermée** : aucun service, aucun démarrage automatique, aucune tâche
  planifiée.
- La notification de bureau ne contient que des nombres (par exemple « 1 élément en retard, 1 échéance proche »), jamais
  un titre : les titres ne se lisent que dans l’application.
- Il n’y a ni report ni acquittement d’un rappel, ni courriel : la liste du jour est recalculée à chaque lecture.
- Le réglage vaut pour le poste, pas pour un compte, et n’est jamais synchronisé.
