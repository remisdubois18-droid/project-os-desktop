# 1. Installer et démarrer

Cas d’usage : UC-01, UC-04, UC-05. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Installateur Windows (version de recette 0.8.0) | Construit, non signé ; **Windows non vérifié** (recettes complètes par un agent faites le 2026-10-04 et le 2026-10-05, voir le [sommaire](README.md) ; Word, Excel, micro réel et dialogues natifs restent au propriétaire) |
| Premier lancement sans serveur, sans compte, sans IA — UC-01 | Vérifié sous Linux (sources et application empaquetée) |
| Choisir une méthode fournie ou vierge — UC-04 | Vérifié sous Linux (e2e `tranche1.spec.ts`) |
| Créer un projet, avec paramètres avancés facultatifs — UC-05 | Vérifié sous Linux (e2e `tranche1.spec.ts`) ; aide contextuelle minimale |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |
| Lot U3 du chantier U (ergonomie) : arrivée sur **Mon travail**, menu rangé et personnalisable, **Toutes les rubriques**, entrée **Réunions** de tous les projets lisibles, **Aide** | `STATUS.md`, paragraphe sur l’ergonomie : « Lot U3 de la personnalisation intégré au moment C MC73 … vérifié sous Linux seulement (e2e `ux-personnalisation.spec.ts`, essais `ui-*`) » ; arrivée sur **Mon travail** sans disposition enregistrée, « bascule intégrée au moment C MC75 » ; **préférences non synchronisées entre postes** ; **Windows non vérifié** |
| Charte appliquée et icônes du menu : barre latérale sombre, bleu sobre, une icône par entrée principale | `STATUS.md`, paragraphe sur l’ergonomie : « Charte appliquée et icônes du menu (Q-22) intégrées au moment C MC86 … une icône (`lucide-react`, Q-23) par entrée principale du menu et dans les états vides, bandeaux et notifications » ; **Windows non vérifié** |
| Lot UI (ergonomie) : panneau de premier choix du menu, projet rangé en six familles, repères de session, listes complètes de « Mon travail », réunion en trois zones, portefeuille « Priorités par projet », aide « Comprendre les champs », menu repliable sur petite fenêtre | Intégré à l’assemblage local (branche `devin/ui-tranche-d`, tranches A–C du lot UI, CH-66 à CH-75) ; vérifié par les tests automatisés du lot (e2e `ux-*.spec.ts`, essais unitaires) ; état non encore recopié dans STATUS.md ; **Windows non vérifié par la recette humaine** |

Project OS Desktop s’utilise **sur votre PC, sans serveur, sans abonnement et sans IA**.

## Installer sous Windows — Windows non vérifié

La version de recette est livrée en morceaux (`Project-OS-Setup-<version>.exe.part1` à `.partN` ; leur nombre dépend de
la taille de l’installateur) avec un script `assembler-installateur.cmd`.

1. Placez les fichiers dans un même dossier et double-cliquez `assembler-installateur.cmd` : le script vérifie
   qu’il ne manque aucun morceau, reconstitue l’installateur et vérifie son empreinte.
2. Lancez `Project-OS-Setup-<version>.exe`. L’installateur **n’est pas signé** : si Windows affiche « Windows a protégé
   votre ordinateur », cliquez **Informations complémentaires**, puis **Exécuter quand même**. L’installation se fait
   dans votre profil, sans droits d’administrateur.
3. Lancez « Project OS » depuis le menu Démarrer.

> Ces étapes sont celles de la recette humaine Windows (étapes H1 de [`VERIFICATION_WINDOWS.md`](../VERIFICATION_WINDOWS.md)),
> **pas encore faite**. L’installation silencieuse (ancienne « option B ») a été exécutée une fois par le propriétaire
> (Windows 10, 2026-09-30 ; voir le [sommaire](README.md)).
> La recette Windows de la version 0.8.0 est décrite dans [`RECETTE_WINDOWS_AGENT.md`](../RECETTE_WINDOWS_AGENT.md) :
> elle est exécutée par un agent sur le PC du propriétaire, qui constate et signale ; rien n’est validé par lui. Elle a
> été faite le 2026-10-04, puis de nouveau le 2026-10-05 (installation silencieuse réussie les deux fois ; résultats
> résumés dans le [sommaire](README.md)).
> Si vous avez un espace créé avec une version précédente, lisez d’abord le point 4 de la préparation (§3) de
> [`VERIFICATION_WINDOWS.md`](../VERIFICATION_WINDOWS.md) : au démarrage, la nouvelle version rouvre seule le dernier
> espace utilisé et le met à jour, et un espace mis à jour ne s’ouvre plus avec l’ancienne version.

## Premier lancement : créer un espace

Au premier lancement, l’écran **Créer un espace de travail** s’affiche. Aucune connexion n’est demandée.

![Écran d’accueil](images/01-accueil.webp)

Renseignez **Nom de l’espace**, **Dossier de l’espace** (un dossier est proposé) et, si vous le souhaitez, **Votre
nom** (il signe l’historique ; modifiable plus tard par « Modifier mon nom »). Cliquez **Créer l’espace**. Le nom de
l’espace apparaît dans le menu latéral et l’application arrive sur l’écran **Mon travail** (voir ci-dessous). L’espace
est détaillé au [chapitre 2](02-espace-sauvegarde.md).

L’accueil propose aussi **Autres façons de commencer**, une ligne **repliée** que l’on ouvre d’un clic : on y trouve
**Rejoindre une équipe…** (à partir d’un point de synchronisation : voir le [chapitre 13](13-comptes-equipe.md), fonction
non prouvée de bout en bout) et l’accès au coffre des secrets de ce poste. Une personne seule n’a pas besoin de l’ouvrir
pour commencer (intégré sous Linux, A1-MENU-SIMPLE ; les captures de ce chapitre n’ont pas été refaites).

Les messages de l’application s’affichent en notifications, en bas à droite. Une erreur reste ouverte jusqu’à ce que
vous la fermiez ; les trois plus récentes sont affichées, les plus anciennes sont comptées. Les autres messages
disparaissent seuls, trois au plus à la fois. Dès deux notifications, **Tout fermer** les ferme ensemble.

## Le choix du menu au premier lancement

À la première ouverture d’un espace, tant qu’aucune disposition de menu n’est enregistrée pour votre compte, un
panneau **Choisissez votre menu** s’affiche en haut de l’écran. Il propose les modèles disponibles :

- **Personne seule** — l’essentiel au premier plan (Mon travail, Projets, Réunions, Enregistrements, Modèles de
  documents, Méthodes, Sauvegarde et restauration), le reste rangé sous **Plus** ; marqué « Conseillé pour débuter » dans
  un espace individuel, absent d’un espace d’équipe ;
- **Essentiel** — un menu court (conseillé pour débuter dans un espace d’équipe) ;
- **Complet** — toutes les rubriques ;
- les éventuels **modèles d’équipe** publiés dans l’espace (signalés « Modèle d’équipe »).

Chaque modèle tient sur une ligne ; le détail de ses rubriques est replié sous **Aperçu des rubriques** — ouvrez-le
pour voir le menu tel qu’il s’affichera pour votre compte (vos droits sont déjà pris en compte). **Choisir « … »**
enregistre le modèle : il règle aussi votre page « Mon travail ». Si votre compte ne peut pas enregistrer de
disposition, le panneau n’apparaît pas. Sur un poste synchronisé, le panneau rappelle que la disposition est gardée
sur ce poste seulement.

![Panneau de premier choix du menu, aperçus repliés](images/ui-d-01-premier-choix-menu.webp)

**Décider plus tard** écarte le panneau sans rien enregistrer : il revient à la prochaine ouverture de l’espace, tant
qu’aucun choix n’est enregistré. Sans choix enregistré, un espace individuel affiche **Personne seule** et un espace
d’équipe affiche **Complet** : ce défaut est calculé, jamais écrit ; un menu déjà enregistré n’est pas modifié. Vous
pouvez changer ce choix à tout moment par **Personnaliser le menu** (voir plus bas).

## L’écran d’arrivée : « Mon travail »

À l’ouverture d’un espace — y compris au démarrage, quand l’application rouvre le dernier espace utilisé — vous
arrivez sur **Mon travail** (écran d’arrivée par défaut, modifiable : voir « Personnaliser le menu » plus bas). Cet
écran réunit ce qui demande votre attention dans vos projets actifs, en quatre
encarts : **En retard**, **Réunions de la semaine**, **Décisions à prendre** et **Propositions à valider** (les
propositions viennent des réunions, des assistants et des extensions : [chapitre 9](09-reunions-enregistrements.md)).
Chaque ligne citée ouvre l’élément dans son projet. Un projet que votre compte ne lit qu’en partie, ou qui n’a pas pu
être lu en entier, est signalé en bas de page.
Les encarts s’ouvrent sur **Ce qui me concerne** : les actions dont le champ « personne » porte votre nom, les réunions
dont vous êtes participant, et les propositions de ces réunions. Le bouton **Tous mes projets** montre tout ce que votre
compte peut lire. Si rien ne vous concerne, l’écran s’ouvre sur **Tous mes projets** et une note le dit.
Sous les encarts, le bloc **Mes temps de la semaine, tous projets** montre et saisit vos temps de la semaine sur tous vos
projets : voir « Temps passés », [chapitre 6](06-risques-budget.md).

![Mon travail](images/u3-02-mon-travail.webp)

Tant qu’aucun projet n’existe, l’écran affiche « Aucun projet pour l’instant » avec le bouton **Créer mon premier
projet** ; ensuite le bouton **Nouveau projet** reste en haut de l’écran.

Le bouton **Personnaliser** de « Mon travail » ouvre une section où chaque encart peut être retiré (case à cocher) ou
réordonné (**↑** / **↓**) ; **Enregistrer la disposition** applique, **Revenir au modèle** restaure la disposition
fournie.

Quand un encart dépasse douze lignes, il n’en affiche que douze et propose **Voir les N éléments** : un dialogue
liste alors **tous** les éléments de la catégorie, avec le périmètre rappelé en haut. Vous pouvez **rechercher**
(par référence, titre ou nom de projet), **filtrer par projet**, puis **Réinitialiser les filtres**. Le total est
toujours lisible : « 25 éléments » sans filtre, « 12 éléments affichés sur 25 » avec un filtre. Une recherche sans
résultat dit « Aucun élément ne correspond aux filtres. » — distinct du « Aucun élément dans ce périmètre. » d’une
liste réellement vide. Cliquez un élément pour ouvrir sa fiche dans son projet : le dialogue se ferme, le même
chemin que les cartes du tableau de bord est suivi.

![Dialogue complet d’un encart de « Mon travail »](images/ui-d-03-mon-travail-liste.webp)

## Le menu latéral

La barre latérale, sombre, donne le nom de l’espace — sous une ligne « Espace » qui porte le bouton **Rechercher** ([voir « Chercher partout »](#chercher-partout)) — puis les rubriques rangées par groupes (avec le modèle fourni
« Complet » : **Travail**, **Réunions**, **Documents**, **Équipe**, **Réglages** ; avec « Personne seule » : **Travail**,
**Réunions**, **Documents**, **Réglages**, puis **Plus**). Le groupe **Plus** est replié : cliquez dessus pour voir les
autres rubriques ; il s’ouvre de lui-même quand la rubrique affichée en fait partie. Chaque entrée principale porte une
petite icône, toujours à côté de son libellé ; la couleur ne remplace jamais le texte.

![Menu latéral rangé en groupes, avec icônes](images/u2-charte-0-menu.webp)

- **Projets** liste vos projets actifs sous son entrée (les douze premiers) ;
- **Réunions** liste les réunions de tous les projets actifs que votre compte peut lire — par période (**Cette
  semaine**, **À venir**, **Passées**, **Toutes**) et par recherche — et ouvre la réunion choisie dans son projet
  ([chapitre 9](09-reunions-enregistrements.md)) ;
- **Toutes les rubriques** et **Aide** restent en bas du menu, toujours visibles, suivies du lien **Personnaliser le
  menu** ;
- le pied du menu rappelle votre nom (« Vous êtes : … », **Modifier mon nom**) ou votre compte en espace
  d’équipe (**Choisir mon compte** / **Changer de compte**), puis le bouton **Changer d’espace**.

Sur une fenêtre étroite (moins d’environ 720 px de large), la barre latérale se replie derrière un bouton **Menu ▾**
en haut du contenu : ouvrez-le (ou appuyez sur Entrée) pour déplier le menu par-dessus la page ; **Échap** ou un
clic sur le voile grisé le replie. Les tableaux larges défilent dans leur cadre, sans rapetisser le texte.

**Toutes les rubriques** montre chaque rubrique de l’application, même absente de votre menu, triée par nom, avec une
recherche. Pour une rubrique hors de votre menu, l’écran dit pourquoi : « Retirée de votre menu. », ou droit
insuffisant, nommé (« Vous n’avez pas le droit d’utiliser cette rubrique … ») — masquer une rubrique ne retire aucun
droit, et l’application contrôle les droits à l’usage. **Ouvrir** reste toujours proposé ; **Remettre dans mon menu**
replace une rubrique retirée par vous.

![Toutes les rubriques, une rubrique retirée du menu signalée](images/u3-04-toutes-les-rubriques.webp)

**Aide** propose deux pages : **Pour commencer** (repères) et **État de vérification**, qui affiche tel quel
l’[annexe des états de ce guide](etats.md).

![Aide : repères pour commencer](images/s-02-aide-pour-commencer.webp)

### Personnaliser le menu

**Personnaliser le menu** (bas du menu latéral) ouvre un dialogue où vous pouvez :

- **partir d’un modèle** : **Personne seule** (espace individuel ; modèle par défaut), **Essentiel** (un menu court) ou
  **Complet** (toutes les rubriques ; modèle par défaut d’un espace d’équipe), ou un modèle d’équipe s’il en existe un — un modèle remplace votre menu et votre page « Mon travail », que
  vous pouvez ensuite modifier ; quand une ancienne disposition de l’espace individuel existe, **Reprendre les
  réglages d’affichage de l’espace individuel** la retrouve ;
- retirer une rubrique de votre menu (case **Retirer du menu**) : elle reste dans **Toutes les rubriques** ;
- renommer les groupes (**Nom du groupe**), **Ajouter un groupe**, déplacer une rubrique de groupe (liste déroulante)
  ou la réordonner (**↑** / **↓**) ;
- choisir l’**Écran d’arrivée** (par exemple « Projets » au lieu de « Mon travail »), appliqué à la prochaine
  ouverture de l’espace ;
- en espace d’équipe, avec les droits suffisants : donner un nom puis **Publier le modèle d’équipe**, pour proposer
  votre disposition aux autres (proposée, jamais imposée).

**Enregistrer le menu** applique la disposition ; **Revenir au modèle** revient au modèle par défaut. Une rubrique
que votre disposition ne connaissait pas (par exemple un module ajouté depuis) est marquée « Nouveau » dans le menu,
jusqu’au prochain enregistrement de votre menu. En espace d’équipe, l’enregistrement demande d’avoir choisi son
compte ; sinon le dialogue le dit.

![Personnaliser le menu](images/u3-05-personnaliser-le-menu.webp)

> **Limite connue** : votre disposition (menu, page « Mon travail », tableaux de bord personnalisés) et les modèles
> d’équipe ne sont pas encore synchronisés entre les postes ; les dispositions enregistrées sur un poste sont
> retirées quand ce poste rejoint un point de synchronisation.

### Thème : clair, sombre ou comme le système

Dans la fenêtre **Personnaliser le menu**, la section **Thème** (en haut de la fenêtre, avant « Partir d’un modèle ») propose trois
choix : **Clair** (celui d’avant, par défaut), **Sombre** et **Comme le système** (l’application suit le thème de votre
ordinateur, y compris s’il change pendant que vous travaillez). Le choix s’applique tout de suite et est **gardé sur ce poste** :
il ne change ni vos données, ni l’affichage des autres personnes. Si l’application est ouverte dans deux fenêtres sur ce poste,
l’autre fenêtre suit le changement. Les pages de document (aperçus, images de diapositives) restent claires dans le thème
sombre : c’est la page, pas l’interface.

*Limite connue* : au démarrage, la fenêtre peut s’afficher un très bref instant sur fond clair avant que le thème sombre ne
s’applique (le fond de la fenêtre native est fixe) ; ce point est signalé à l’équipe technique.

## Chercher partout

Le bouton **Rechercher**, en haut de la barre latérale (sur la ligne « Espace »), ouvre une petite fenêtre ; la combinaison
**Ctrl + K** (**Cmd + K** sur Mac) fait de même. Tapez : les résultats apparaissent en dessous, rangés par famille —
**Projets**, **Cartes**, **Réunions**, **Commentaires**, **Cases à cocher**, **Documents**, **Pièces jointes**. Une carte est tout élément qui a une fiche (action, décision, risque…) ; son type est
écrit sur la ligne.

- **Ce qui est cherché.** Un projet : son nom, son code, sa description. Une carte : son titre, sa référence, sa description
  et son responsable. Une réunion : son titre, sa référence, son type, ses notes générales et les points de son ordre du jour (titre et
  notes) — les comptes rendus ne sont pas cherchés. Un commentaire : son texte (jamais le nom de son auteur) ; la ligne
  dit « sur la carte « … » » et un clic ouvre la carte ; un commentaire supprimé ne se trouve plus, un commentaire modifié se
  trouve par son nouveau texte. Une case d’une liste à cocher : son texte, avec le titre de sa liste pour aider (le titre d’une liste ne fait pas trouver une case à lui seul) ; la ligne dit « sur la carte « … » », un clic ouvre la carte, et que la case soit cochée ou non ne change rien. Un document : le texte de **chacune de ses versions**, pas seulement de la dernière (le texte d’un **PDF** importé compris ; un PDF fait d’images scannées, protégé par un mot de passe ou illisible est gardé sans texte, et la note de sa version le dit), avec son titre pour aider (le titre ne fait pas trouver une version à lui seul) ; une ligne par version trouvée, qui dit « Version 1 · 1 visa sur 1 » : le numéro de la version et le décompte des visas de **cette** version (« aucun circuit de visa » s’il n’y en a pas), jamais « validé » — une phrase changée en version 2 se retrouve ainsi sur la version 1 qui la portait. Une pièce jointe d’une carte ou d’une réunion : son nom tout de suite, et son texte (PDF, Word, Excel, PowerPoint, OpenDocument, courriel, texte brut…) une fois lu, quelques instants après l’ouverture de l’espace ; la ligne dit « sur la carte « … » » ou « sur la réunion « … » », et un clic ouvre la carte ou la réunion. Ce texte est lu en mémoire seulement, jamais recopié dans vos fichiers. L’onglet **Documents** d’un projet garde sa propre recherche, sur la dernière version ; les enregistrements et leurs transcriptions, les noms de colonnes,
  les étiquettes et les modèles de carte ne sont pas cherchés. Les projets que ce poste ne détient qu’en copie partielle ne
  sont pas cherchés non plus.
- **Comment les mots sont compris.** Tous les mots tapés doivent se trouver (ils peuvent être dans le titre et dans la
  description d’un même élément), sans tenir compte des majuscules, des accents ni de l’apostrophe ; un morceau de mot suffit
  (« réuni » trouve « réunion »). Il faut au moins deux lettres : un mot d’une seule lettre est laissé de côté, et si rien
  d’autre n’est tapé la fenêtre dit « Tapez au moins deux lettres. »
- **Archivées et corbeille.** Par défaut on cherche ce qui est en cours. Les deux cases **Chercher aussi dans les cartes
  archivées** et **Chercher aussi dans la corbeille** (décochées au départ) ajoutent ces éléments ; une ligne qui en vient
  porte le mot **Archivée** ou **Dans la corbeille**. La première case ajoute aussi les versions d’un document archivé, la seconde
  celles d’un document supprimé. Cliquer un résultat de la corbeille ou des archivées ouvre l’élément sans rien restaurer ni désarchiver : la restauration reste le geste de l’onglet **Éléments supprimés** ou de la liste des projets supprimés. Rien
  n’est jamais effacé pour de bon.
- **L’ordre.** **Les plus utiles d’abord** (un mot trouvé dans le titre passe avant un mot trouvé dans la description, un mot
  entier avant un morceau de mot, puis le plus récemment modifié), **Les plus récents**, **Par projet**, **Par titre**.
- **Ouvrir un résultat.** Un clic, ou **Entrée** sur la ligne choisie avec les flèches **↑** et **↓**, ouvre la fiche, la
  réunion (onglet **Réunions** du projet), le projet, ou pour un document l’onglet **Documents** de son projet, et ferme la fenêtre. **Échap** ferme sans rien faire et rend le
  clavier à l’endroit d’où vous veniez. Si un formulaire est commencé et pas enregistré (par exemple une méthode en brouillon dans le
  Studio), l’ouverture est refusée avec une phrase (« Terminez ou annulez ce que vous écrivez avant d’ouvrir un résultat. ») plutôt que de le
  perdre. **Ctrl + K** n’est pas pris dans un commentaire ou un champ de texte long, ni quand une autre fenêtre est
  ouverte : le bouton **Rechercher** reste le chemin sûr.
- **Dans une équipe**, les résultats ne montrent que ce que votre compte peut lire : ni titre, ni extrait, ni nom de projet,
  ni nombre d’un élément que vous ne lisez pas. Les commentaires et les cases d’une carte se cherchent seulement si vous pouvez les lire, et les notes d’une réunion seulement si vous
  pouvez la lire (un invité d’une réunion la retrouve par son titre, pas par ses notes). Un projet que vous ne lisez qu’en
  partie apparaît par son nom seulement ; un
  mot qui ne se trouve que dans sa description ne le fait pas apparaître. « Archivée » ne se dit qu’à qui lit le tableau
  (sinon la carte est une carte comme une autre) ; la corbeille ne se montre qu’à qui peut restaurer. Sans compte choisi sur
  ce poste, la fenêtre le dit et ne cherche pas. La famille **Documents** n’est pas proposée dans un espace d’équipe, à aucun
  compte : cherchez alors dans l’onglet **Documents** du projet, qui ne montre que les documents que votre compte peut lire.
- **Ce qui ne change pas.** Chercher n’écrit rien : ni l’avancement ni l’étape d’un projet, ni les rappels, ni le tableau de
  bord, ni le portefeuille, ni la dernière activité, ni le Journal, ni le fichier du projet. **Rien de ce que vous cherchez
  n’est gardé** : pas de recherches récentes, et la fenêtre se rouvre vide.
- **Les grands espaces.** Quelques secondes après l’ouverture d’un espace, Project OS prépare un index de tout le texte cherché,
  gardé en mémoire seulement (rien n’est ajouté à vos fichiers, et il disparaît à la fermeture) : une recherche répond alors en
  quelques centièmes de seconde, même sur des dizaines de milliers d’éléments. Il suit chaque modification aussitôt : la
  recherche est toujours à jour. Une recherche faite seulement de mots de deux lettres relit les projets, comme avant. La
  recherche s’arrête à 5 000 lignes qui correspondent : elle le dit (« Affinez votre recherche pour voir la suite. »).

## Créer un premier projet

1. **Nouveau projet** (en haut de « Mon travail » ; ou **Créer mon premier projet** tant qu’aucun projet n’existe).
2. Choisissez une méthode (**Méthode simple** est présélectionnée). Le contenu de chaque méthode est résumé (types d’éléments, étapes). Méthodes fournies :
   - **Méthode simple** : actions, décisions, réunions, sans étape imposée ;
   - **Méthode par phases** : étapes Cadrage → Réalisation → Clôture, livrables et jalons ;
   - **Méthode vierge** : aucune étape imposée, à compléter ;
   - **Tableau libre** : un tableau Kanban dont vous créez vous-même les colonnes, sans étapes imposées.

   Ces méthodes sont des points de départ, pas des règles : vous pouvez les copier et les modifier (chapitre 3).

![Choix de la méthode](images/02-choix-methode.webp)

3. **Continuer**, puis **Nom du projet** : le nom seul suffit.
4. Facultatif : **Description** et les champs de la fiche du projet prévus par la méthode (par exemple objectif,
   responsable, dates), affichés directement ; **Paramètres avancés** ne garde que le **Code du projet** et la
   **Version de la méthode**.
5. **Créer le projet**. Le projet s’ouvre sur son **Tableau de bord** ; un badge rappelle la méthode et sa version (par
   exemple « Méthode simple · v1.6.0 »). Le projet reste sur cette version tant que vous n’acceptez pas une migration.
   Tant que le projet est vide, le tableau de bord propose **Commencez par** : ajouter un premier élément, planifier
   une réunion, compléter la fiche du projet.

La suite : [projets, actions et vues](04-projets-vues.md).
