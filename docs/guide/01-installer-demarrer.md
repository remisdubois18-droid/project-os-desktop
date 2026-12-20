# 1. Installer et démarrer

Cas d’usage : UC-01, UC-04, UC-05. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, copie du 2026-12-17) |
|---|---|
| Installateur Windows (version de recette 0.8.0) | Construit, non signé ; **Windows non vérifié** (recettes complètes par un agent faites le 2026-10-04 et le 2026-10-05, voir le [sommaire](README.md) ; Word, Excel, micro réel et dialogues natifs restent au propriétaire) |
| Premier lancement sans serveur, sans compte, sans IA — UC-01 | Vérifié sous Linux (sources et application empaquetée) |
| Choisir une méthode fournie ou vierge — UC-04 | Vérifié sous Linux (e2e `tranche1.spec.ts`) |
| Créer un projet, avec paramètres avancés facultatifs — UC-05 | Vérifié sous Linux (e2e `tranche1.spec.ts`) ; aide contextuelle minimale |
| Gains rapides du lot U1 (ergonomie) | Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts` et essais unitaires) ; **Windows non vérifié** |
| Cinq parties de l’application (Ma journée, Portefeuille, Projet, Studio, Paramètres), menu de gauche propre à chaque partie, menu du projet en huit espaces (D-443), rubrique **Apparence** (D-348, remplace les menus personnalisables) | Vérifié sous Linux (e2e `d348-cinq-parties.spec.ts`, essais unitaires `spaces`) ; aucun test avec de vraies personnes ; **Windows non vérifié** |
| Charte appliquée : barre latérale sombre, bleu sobre, une icône par entrée du menu | Intégrée au moment C MC86 : une icône par entrée principale du menu, dans les états vides, les bandeaux et les notifications ; la présentation a été reprise par le nouveau design clair et aéré (D-374, voir la rubrique **Apparence**) ; **Windows non vérifié** |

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

**Pourquoi Windows affiche une alerte.** Windows avertit pour tout programme qui n’est pas signé par un éditeur
reconnu : l’installateur porte le nom, la version et l’icône de Project OS, mais aucune signature tant que la diffusion
et son certificat ne sont pas décidés. L’alerte ne dit donc rien du contenu du fichier. Pour vérifier vous-même que
l’installateur vient bien de son auteur, comparez son empreinte avec celle **publiée sur la page de la version** :
`https://github.com/remisdubois18-droid/project-os-desktop/releases/tag/v<version>` (remplacez `<version>` par le
numéro de l’installateur, par exemple `v0.9.2`). Tapez cette adresse vous-même : ne suivez pas un lien reçu avec le
fichier, qui a pu être remplacé avec lui. `assembler-installateur.cmd` affiche l’empreinte du fichier reconstitué
(« Empreinte SHA-256 ») ; si vous avez reçu l’installateur d’un seul tenant, tapez dans PowerShell
`Get-FileHash .\Project-OS-Setup-<version>.exe -Algorithm SHA256`. Une seule lettre différente, ou aucune empreinte
publiée pour ce fichier : n’installez pas, et demandez à la personne qui vous l’a remis. Un fichier dont le nom finit par
`-recette.exe` est un paquet d’essai : il n’est jamais remis, ne l’installez pas.

> Ces étapes sont celles de la recette humaine Windows (étapes H1 de `VERIFICATION_WINDOWS.md` (archivé)),
> **pas encore faite**. L’installation silencieuse (ancienne « option B ») a été exécutée une fois par le propriétaire
> (Windows 10, 2026-09-30 ; voir le [sommaire](README.md)).
> La recette Windows de la version 0.8.0 est décrite dans `RECETTE_WINDOWS_AGENT.md` (archivé) :
> elle est exécutée par un agent sur le PC du propriétaire, qui constate et signale ; rien n’est validé par lui. Elle a
> été faite le 2026-10-04, puis de nouveau le 2026-10-05 (installation silencieuse réussie les deux fois ; résultats
> résumés dans le [sommaire](README.md)).
> Si vous avez un espace créé avec une version précédente, lisez d’abord le point 4 de la préparation (§3) de
> `VERIFICATION_WINDOWS.md` (archivé) : au démarrage, la nouvelle version rouvre seule le dernier
> espace utilisé et le met à jour, et un espace mis à jour ne s’ouvre plus avec l’ancienne version.

**Fiches d'exploitation** : [installer](../exploitation/INSTALLER.md), [mettre à jour](../exploitation/METTRE_A_JOUR.md),
[déplacer un espace ou changer de poste](../exploitation/DEPLACER.md), [désinstaller](../exploitation/DESINSTALLER.md)
(la désinstallation propose une case, décochée, pour effacer aussi les réglages du poste, sauf pour une installation
« pour tous les utilisateurs » ; vos espaces et vos sauvegardes ne sont jamais touchés).

## Premier lancement : créer un espace

Au premier lancement, l’écran **Créer un espace de travail** s’affiche. Aucune connexion n’est demandée.

![Écran d’accueil](images/01-accueil.webp)

Renseignez **Nom de l’espace**, **Dossier de l’espace** (un dossier est proposé) et, si vous le souhaitez, **Votre
nom** (il signe l’historique ; modifiable plus tard par « Modifier mon nom »). Choisissez aussi le **Mot de passe de l’espace** et retapez-le dans **Confirmer le
mot de passe** (sans lui, aucune récupération n’est possible ; la case **Se souvenir sur ce poste** est
décochée par défaut), puis cliquez **Créer l’espace**. Le mot de passe fait au moins **12 caractères** ; un mot de passe
trop courant (« motdepasse2024 », « azertyuiop12 », une suite du clavier) est refusé, et un indicateur dit sa
robustesse : une **phrase de quatre mots** sans lien entre eux (« girafe cartable orage velours ») est la plus simple à
retenir et la plus difficile à deviner. À côté de la case **Se souvenir sur ce poste**, l’écran dit comment la clé de
l’espace serait gardée (protégée par votre compte Windows) ; sur un poste qui ne sait pas la protéger (Linux sans
trousseau), la case est désactivée et le mot de passe est demandé à chaque ouverture. Après trois essais manqués du mot
de passe, l’ouverture impose une attente qui s’allonge à chaque nouvel échec. Ce mot de passe chiffre les données de vos projets (projets,
actions, décisions, notes, journal). Il **ne chiffre pas les fichiers** rangés dans le dossier de l’espace : documents
importés et leurs versions, enregistrements des réunions, fichiers échangés ou exportés restent lisibles par qui ouvre ce
dossier. Pour eux, activez le chiffrement du disque de Windows (BitLocker) et ne rangez pas l’espace dans un dossier
synchronisé. Quand Windows indique que le disque de l’espace n’est pas chiffré, une pastille **Disque non chiffré** le
rappelle en bas à gauche de chaque écran (« Ne plus afficher » la retire pour ce dossier) et **Chiffrement de l’espace**
le dit aussi. Si vous changez le mot de passe de l’espace alors qu’une sauvegarde programmée est réglée, **Changer aussi
le mot de passe des copies programmées** (cochée d’office) applique le nouveau aux copies suivantes. Un espace créé avant que Project OS ne protège les espaces n’est protégé qu’avec votre accord : à son
ouverture, l’accueil demande de lui choisir un mot de passe. Une base de données sans mot de passe trouvée dans un espace
déjà protégé est refusée (elle a pu être remplacée) : restaurez alors une sauvegarde. Le nom de l’espace apparaît
en haut de la barre de gauche et l’application s’ouvre dans la partie **Ma journée**, sur l’écran **Mon travail** (voir
ci-dessous). L’espace
est détaillé au [chapitre 2](02-espace-sauvegarde.md).

L’accueil propose aussi **Autres façons de commencer**, une ligne **repliée** que l’on ouvre d’un clic (« Régler les
accès enregistrés sur ce poste, ouvrir un dossier exporté. ») : on y trouve l’accès au coffre à mots de passe de ce poste et
l’ouverture d’un dossier exporté. Une personne seule n’a pas besoin de l’ouvrir pour commencer.

Les messages de l’application s’affichent en notifications, en bas à droite. Une erreur reste ouverte jusqu’à ce que
vous la fermiez ; les trois plus récentes sont affichées, les plus anciennes sont comptées. Les autres messages
disparaissent seuls, trois au plus à la fois. Dès deux notifications, **Tout fermer** les ferme ensemble.

## L’écran d’arrivée : « Mon travail »

À l’ouverture d’un espace — y compris au démarrage, quand l’application rouvre le dernier espace utilisé — vous
arrivez dans la partie **Ma journée**, sur **Mon travail** (toujours le même écran d’arrivée). Cet
écran réunit, en une colonne, ce qui demande votre attention dans vos projets actifs. En tête, une liste unique
**À faire cette semaine**, en deux parties : **En retard ou pour aujourd’hui** (les retards marqués « En retard »),
puis **Plus tard dans la semaine** (échéances des six jours suivants), chacune par date. Quand plusieurs projets sont
affichés, la référence d’un élément est précédée du code de son projet (« MSG A-1 ») pour ne pas confondre deux « A-1 ». En dessous ne paraissent que les familles qui ont au moins un élément : **Réunions de la semaine**,
**Décisions à prendre**, **Jalons à surveiller** et **Propositions à valider** (les propositions viennent des réunions,
des assistants et des extensions : [chapitre 9](09-reunions-enregistrements.md)). Quand rien ne demande votre attention,
une seule phrase le dit.
Chaque ligne citée ouvre l’élément dans son projet. Un projet qui n’a pas pu
être lu en entier est signalé en bas de page.
« Mon travail » s’ouvre sur **Ce qui me concerne** : les actions dont le champ « personne » porte votre nom, les éléments
datés dont vous êtes responsable (un livrable par exemple), les réunions dont vous êtes participant ou qui n’ont encore
aucun participant, et les propositions de ces réunions. C’est **votre nom** (demandé à la création de l’espace, modifiable
par « Modifier mon nom » en bas du menu) qui sert à les reconnaître ; après un changement, l’écran se relit aussitôt.
Quand des éléments sont en retard dans vos projets sans être à votre nom, l’écran le dit plutôt que d’écrire « aucun retard ». Le bouton **Tous mes projets** montre tout ce que
vos projets contiennent. Si rien ne vous concerne, l’écran s’ouvre sur **Tous mes projets** et une note le dit.
Plus bas, le bloc **Mes temps de la semaine, tous projets** montre et saisit vos temps de la semaine sur tous vos
projets : voir « Temps passés », [chapitre 6](06-risques-budget.md).

![Mon travail](images/u3-02-mon-travail.webp)

Tant qu’aucun projet n’existe, l’écran affiche « Aucun projet pour l’instant » avec le bouton **Créer mon premier
projet** ; ensuite, un nouveau projet se crée depuis Portefeuille › **Projets**.

Le bouton **Personnaliser** de « Mon travail » ouvre une section où chaque famille peut être retirée (case à cocher) ou
réordonnée (**↑** / **↓**) ; **Enregistrer la disposition** applique, **Revenir au modèle** restaure la disposition
fournie. « À faire cette semaine : en retard » et « À faire cette semaine : échéances de la semaine » règlent les deux parties de la
liste unique, qui prend la place de la première des deux.

Quand une liste dépasse douze lignes, elle n’en affiche que douze et propose **Voir les N éléments** : un dialogue
liste alors **tous** les éléments de la catégorie, avec le périmètre rappelé en haut. Vous pouvez **rechercher**
(par référence, titre ou nom de projet), **filtrer par projet**, puis **Réinitialiser les filtres**. Le total est
toujours lisible : « 25 éléments » sans filtre, « 12 éléments affichés sur 25 » avec un filtre. Une recherche sans
résultat dit « Aucun élément ne correspond aux filtres. » — distinct du « Aucun élément dans ce périmètre. » d’une
liste réellement vide. Cliquez un élément pour ouvrir sa fiche dans son projet : le dialogue se ferme, le même
chemin que les cartes du tableau de bord est suivi.

![Dialogue complet d’un encart de « Mon travail »](images/ui-d-03-mon-travail-liste.webp)

## Les cinq parties de l’application

L’application est rangée en **cinq parties**, choisies dans la barre du haut (« Parties de l’application ») :

| Partie | Ce qu’on y trouve | Rubriques du menu de gauche |
|---|---|---|
| **Ma journée** | Ce que vous faites aujourd’hui. C’est la partie ouverte à l’arrivée. | **Mon travail**, **Assistant IA**, puis **Projets en cours** (vos projets actifs, ouverts d’un clic) |
| **Portefeuille** | Ce qui relie tous les projets. | groupe **Projets** : **Projets**, **Demandes**, **Portefeuille**, **Registre des décisions**, **Liste des personnes** ; groupe **Réunions** : **Réunions**, **Enregistrements** |
| **Projet** | Le projet ouvert, avec son propre menu. | **Projet ouvert** (son nom, **Changer de projet**), puis ses huit espaces (**Tableau de bord**, **Tâches**, **Planning**, **Risques et décisions**, **Réunions et communication**, **Budget et achats**, **Documents**, **Fiche projet**) ; seul l’espace ouvert montre ses rubriques ([chapitre 4](04-projets-vues.md#le-menu-du-projet)) |
| **Studio** | La façon de gérer les projets. | **Méthodes**, **Modèles de documents** |
| **Paramètres** | L’application et ce qu’on y branche ; s’ouvre sur **Sauvegarde et restauration**. | groupe **Application** : **Sauvegarde et restauration**, **Apparence**, **Mes jours de travail**, **Mots de passe** (celui de l’espace, puis le coffre des connexions), **Mises à jour** ; groupe **Services branchés** : **Services d’IA**, **Connecteurs**, **Import** ; groupe **Avancé** (réglages rares, replié : cliquez sur « Avancé » pour le déplier) : **Extensions**, **Partage de projets**, **Dossier des documents**, **Dossiers à autoriser**, **Types de fichiers lus**, **Journal** |

![Ma journée, la partie ouverte à l’arrivée](images/d348-01-ma-journee.webp)

Le menu de gauche change avec la partie choisie : il ne montre que les rubriques de cette partie, dans l’ordre du tableau. Une
rubrique ajoutée par une extension, que ce rangement ne connaît pas, va dans **Paramètres**, groupe **Autres rubriques** : elle
n’est jamais perdue. Les menus ne se personnalisent plus : chaque rubrique a une seule place, la même pour tout le monde.

![Portefeuille : les projets, les demandes, les décisions, les personnes et les réunions](images/d348-02-portefeuille.webp)

**Le projet ouvert.** Sans projet ouvert, la partie **Projet** affiche **Choisir un projet** : la liste de vos projets actifs
(« Aucun projet actif. » s’il n’y en a pas encore) et le bouton **Tous les projets**, qui mène à la rubrique **Projets** du
portefeuille. Ouvrir un projet, d’où que ce soit (**Projets en cours** de « Ma journée », rubrique **Projets**, résultat de
recherche, ligne de « Mon travail »…), bascule dans la partie **Projet**. Le haut du menu rappelle le projet ouvert ;
**Changer de projet** revient au choix d’un projet. Le menu du projet est décrit au [chapitre 4](04-projets-vues.md#le-menu-du-projet).

![Un projet ouvert et son menu (capture d’avant les huit espaces, à refaire)](images/d348-03-projet-menu.webp)

**Retour au dernier écran.** Chaque partie garde, pendant la session, le dernier écran que vous y avez ouvert : passer de la
rubrique **Risques et points ouverts** d’un projet au **Studio**, puis revenir dans **Projet**, vous ramène sur **Risques et points ouverts**. Après une fermeture
complète de l’application, vous arrivez de nouveau sur **Mon travail**.

**Le reste de la barre de gauche.** En haut, le nom de l’espace. Le bouton **Rechercher ou demander** est dans la barre du
haut, à droite des parties ([voir « Chercher partout »](#chercher-partout)). En bas, toujours visible quelle que soit la partie : **Aide**, puis votre nom
(« Vous êtes : … », **Modifier mon nom**) et le bouton **Changer d’espace**. Chaque entrée du menu porte une petite icône, à
côté de son libellé ; la couleur ne remplace jamais le texte. En haut à droite du contenu, le bouton **Rappels** montre le
nombre de rappels du jour.

Sur une fenêtre étroite (moins d’environ 720 px de large), la barre latérale se replie derrière un bouton **Menu ▾**
en haut du contenu : ouvrez-le (ou appuyez sur Entrée) pour déplier le menu par-dessus la page ; **Échap** ou un
clic sur le voile grisé le replie. Les tableaux larges défilent dans leur cadre, sans rapetisser le texte.

**Aide** ouvre ses pages sans changer de partie : **Pour commencer** (les cinq parties et le menu du projet, en quelques
lignes), **Les fonctions principales** (où trouver les fonctions les plus utiles, avec un bouton **Y aller** ; c’est la page
ouverte quand vous venez d’une rubrique qui y correspond), **Comprendre les champs** et **État de vérification**, qui affiche
tel quel l’[annexe des états de ce guide](etats.md).

![Aide, ouverte sur « Les fonctions principales »](images/s-02-aide-pour-commencer.webp)

### Studio et Paramètres

**Studio** réunit ce qui règle la façon de gérer les projets : les **Méthodes** ([chapitre 3](03-methodes-studio.md)) et les
**Modèles de documents** ([chapitre 8](08-documents-modeles.md)).

![Studio : méthodes et modèles de documents](images/d348-02-studio.webp)

**Paramètres** réunit les réglages de l’application et de ce poste : services d’IA et connecteurs
([chapitre 12](12-connecteurs-assistants.md)), extensions ([chapitre 11](11-extensions.md)), import
([chapitre 10](10-import.md)), dossiers et partage ([chapitre 8](08-documents-modeles.md),
[chapitre 16](16-partage-de-projet.md)), sauvegarde ([chapitre 2](02-espace-sauvegarde.md)), jours de travail, coffre à mots
de passe, journal.

![Paramètres, rangés en trois groupes](images/d348-02-parametres.webp)

### Thème : clair, sombre ou comme le système

La rubrique **Apparence** (partie **Paramètres**, groupe **Application**) propose trois choix : **Clair** (par défaut),
**Sombre** et **Comme le système** (l’application suit le thème de votre ordinateur, y compris s’il change pendant que vous
travaillez). Le choix s’applique tout de suite et est **gardé sur ce poste** : il ne change pas vos données. Si l’application
est ouverte dans deux fenêtres sur ce poste, l’autre fenêtre suit le changement. Les pages de document (aperçus, images de
diapositives) restent claires dans le thème sombre : c’est la page, pas l’interface.

*Limite connue* : au démarrage, la fenêtre peut s’afficher un très bref instant sur fond clair avant que le thème sombre ne
s’applique (le fond de la fenêtre native est fixe).

## Chercher partout

Le bouton **Rechercher ou demander**, dans la barre du haut, ouvre une petite fenêtre ; la combinaison
**Ctrl + K** (**Cmd + K** sur Mac) fait de même. Écrivez ce que vous voulez **faire** ou ce que vous **cherchez**.

- **Aller à.** En tête de la liste, les gestes qui répondent à ce que vous avez écrit, trouvés sans IA : « ajouter un
  risque », « exporter vers MS Project », « clôturer le projet », « faire une sauvegarde », « brancher l’assistant »…
  Chaque ligne dit où elle mène (« Projet « … » › Risques et décisions › Risques et points ouverts ») ; un clic ou **Entrée** y va. Dans un projet
  ouvert, les gestes du projet viennent d’abord ; ailleurs, les pages de l’application.
- **Demander à l’assistant.** Quand l’assistant IA est branché, le bouton **Demander à l’assistant : « … »** recopie ce
  que vous avez écrit dans la rubrique **Assistant IA** : vous relisez la question et voyez ce qui part avant de l’envoyer.
  Rien n’est envoyé tout seul.

Les éléments trouvés apparaissent ensuite, rangés par famille —
**Projets**, **Éléments**, **Réunions**, **Commentaires**, **Cases à cocher**, **Documents**, **Pièces jointes**. Un élément est tout ce qui a une fiche (action, décision, risque, marché, carte du tableau…) ; son type est
écrit sur la ligne.

- **Ce qui est cherché.** Un projet : son nom, son code, sa description. Un élément : son titre, sa référence, sa description,
  son responsable et ses autres champs texte (le numéro d’un marché, par exemple « 2026-DSI-014 », une référence…). Une réunion : son titre, sa référence, son type, ses notes générales et les points de son ordre du jour (titre et
  notes) — les comptes rendus ne sont pas cherchés. Un commentaire : son texte (jamais le nom de son auteur) ; la ligne
  dit « sur l’élément « … » » et un clic ouvre sa fiche ; un commentaire supprimé ne se trouve plus, un commentaire modifié se
  trouve par son nouveau texte. Une case d’une liste à cocher : son texte, avec le titre de sa liste pour aider (le titre d’une liste ne fait pas trouver une case à lui seul) ; la ligne dit « sur l’élément « … » », un clic ouvre sa fiche, et que la case soit cochée ou non ne change rien. Un document : le texte de **chacune de ses versions**, pas seulement de la dernière (le texte d’un **PDF** importé compris ; un PDF fait d’images scannées, protégé par un mot de passe ou illisible est gardé sans texte, et la note de sa version le dit), avec son titre pour aider (le titre ne fait pas trouver une version à lui seul) ; une ligne par version trouvée, qui dit « Version 1 · 1 visa sur 1 » : le numéro de la version et le décompte des visas de **cette** version (« aucun circuit de visa » s’il n’y en a pas), jamais « validé » — une phrase changée en version 2 se retrouve ainsi sur la version 1 qui la portait. Une pièce jointe d’un élément ou d’une réunion : son nom tout de suite, et son texte (PDF, Word, Excel, PowerPoint, OpenDocument, courriel, texte brut…) une fois lu, quelques instants après l’ouverture de l’espace ; la ligne dit « sur l’élément « … » » ou « sur la réunion « … » », et un clic ouvre sa fiche ou la réunion. Ce texte est lu en mémoire seulement, jamais recopié dans vos fichiers. La rubrique **Documents** d’un projet garde sa propre recherche, sur la dernière version ; les enregistrements et leurs transcriptions, les noms de colonnes,
  les étiquettes et les modèles de carte ne sont pas cherchés.
- **Comment les mots sont compris.** Tous les mots tapés doivent se trouver (ils peuvent être dans le titre et dans la
  description d’un même élément), sans tenir compte des majuscules, des accents ni de l’apostrophe ; un morceau de mot suffit
  (« réuni » trouve « réunion »). Il faut au moins deux lettres : un mot d’une seule lettre est laissé de côté, et si rien
  d’autre n’est tapé la fenêtre dit « Tapez au moins deux lettres. »
- **Archivées et corbeille.** Par défaut on cherche ce qui est en cours. Les deux cases **Chercher aussi dans les cartes
  archivées** et **Chercher aussi dans la corbeille** (décochées au départ) ajoutent ces éléments ; une ligne qui en vient
  porte le mot **Archivée** ou **Dans la corbeille**. La première case ajoute aussi les versions d’un document archivé, la seconde
  celles d’un document supprimé. Cliquer un résultat de la corbeille ou des archivées ouvre l’élément sans rien restaurer ni désarchiver : la restauration reste le geste de la rubrique **Éléments supprimés** ou de la liste des projets supprimés. Rien
  n’est jamais effacé pour de bon.
- **L’ordre.** **Les plus utiles d’abord** (un mot trouvé dans le titre passe avant un mot trouvé dans la description, un mot
  entier avant un morceau de mot, puis le plus récemment modifié), **Les plus récents**, **Par projet**, **Par titre**.
- **Ouvrir un résultat.** Un clic, ou **Entrée** sur la ligne choisie avec les flèches **↑** et **↓**, ouvre la fiche, la
  réunion (rubrique **Réunions** du projet), le projet, ou pour un document la rubrique **Documents** de son projet, et ferme la fenêtre. **Échap** ferme sans rien faire et rend le
  clavier à l’endroit d’où vous veniez. Si un formulaire est commencé et pas enregistré (par exemple une méthode en brouillon dans le
  Studio), l’ouverture est refusée avec une phrase (« Terminez ou annulez ce que vous écrivez avant d’ouvrir un résultat. ») plutôt que de le
  perdre. **Ctrl + K** n’est pas pris dans un commentaire ou un champ de texte long, ni quand une autre fenêtre est
  ouverte : le bouton **Rechercher ou demander** reste le chemin sûr.
- **Ce qui ne change pas.** Chercher n’écrit rien : ni l’avancement ni l’étape d’un projet, ni les rappels, ni le tableau de
  bord, ni le portefeuille, ni la dernière activité, ni le Journal, ni le fichier du projet. **Rien de ce que vous cherchez
  n’est gardé** : pas de recherches récentes, et la fenêtre se rouvre vide.
- **Les grands espaces.** Quelques secondes après l’ouverture d’un espace, Project OS prépare un index de tout le texte cherché,
  gardé en mémoire seulement (rien n’est ajouté à vos fichiers, et il disparaît à la fermeture) : une recherche répond alors en
  quelques centièmes de seconde, même sur des dizaines de milliers d’éléments. Il suit chaque modification aussitôt : la
  recherche est toujours à jour. Une recherche faite seulement de mots de deux lettres relit les projets, comme avant. La
  recherche s’arrête à 5 000 lignes qui correspondent : elle le dit (« Affinez votre recherche pour voir la suite. »).

## Créer un premier projet

1. **Nouveau projet** (en haut de « Mon travail », ou de la rubrique **Projets** de la partie **Portefeuille** ; ou **Créer mon
   premier projet** tant qu’aucun projet n’existe).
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
   exemple « Méthode simple · v1.10.0 »). Le projet reste sur cette version tant que vous n’acceptez pas une migration.
   Tant que le projet est vide, le tableau de bord propose **Commencez par** : ajouter un premier élément, planifier
   une réunion, compléter la fiche du projet.

La suite : [projets, actions et vues](04-projets-vues.md).
