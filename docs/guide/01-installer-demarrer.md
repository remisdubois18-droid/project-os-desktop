# 1. Installer et démarrer

[Retour au sommaire](README.md)

Project OS Desktop s’utilise **sur votre PC, sans serveur, sans abonnement et sans IA**.

## Installer sous Windows

1. Double-cliquez sur le fichier d’installation que l’on vous a remis (`Project-OS-Setup-<version>.exe`). S’il vous a été
   remis en plusieurs morceaux (`.part1`, `.part2`…) avec un fichier `assembler-installateur.cmd`, placez-les tous dans
   un même dossier et double-cliquez `assembler-installateur.cmd` : il vérifie qu’aucun morceau ne manque, reconstitue
   l’installateur et contrôle qu’il est intact.
2. L’installateur **n’est pas signé** : si Windows affiche « Windows a protégé votre ordinateur », cliquez
   **Informations complémentaires**, puis **Exécuter quand même**. L’installation se fait dans votre profil, sans
   droits d’administrateur.
3. Lancez « Project OS » depuis le menu Démarrer.

**Pourquoi Windows affiche une alerte.** Windows avertit pour tout programme qui n’est pas signé par un éditeur
reconnu. L’alerte ne dit donc rien du contenu du fichier. Installez seulement un fichier que vous a remis une personne
de confiance.

La désinstallation propose une case, décochée, pour effacer aussi les réglages du poste ; vos Espaces de travail et vos
sauvegardes ne sont jamais touchés. Au démarrage, la nouvelle version rouvre seule le dernier Espace de travail utilisé et le met
à jour si besoin : un Espace de travail mis à jour ne s’ouvre plus avec l’ancienne version.

## Premier lancement : créer un Espace de travail

Au premier lancement, l’écran d’accueil s’affiche avec le bouton **Créer mon Espace de travail**. Aucune connexion n’est demandée.

![Écran d’accueil](images/01-accueil.webp)

Renseignez **Nom de l’Espace de travail** et **Votre nom** : écrivez votre prénom et votre nom tels que vos collègues les
connaissent ; ils disent qui a fait quoi dans l’historique et dans les fichiers que vous échangez (modifiable plus tard par
« Modifier mon nom »). Choisissez aussi le **Mot de passe de l’Espace de travail** et retapez-le dans **Confirmer le mot de passe**
(notez-le sur papier : personne ne pourra le retrouver), puis cliquez **Créer l’Espace de travail**. Un dossier est proposé d’office pour
ranger l’Espace de travail ; pour le changer, ouvrez **Changer l’emplacement** (replié), qui montre **Dossier de l’Espace de travail** et la
case **Se souvenir sur ce poste**, décochée par défaut. Vous avez le dossier d’un projet ? Voir
[Ouvrir le projet d’un dossier](08-documents-modeles.md#ouvrir-le-projet-dun-dossier). Vous changez de poste et vous avez une sauvegarde ? Le lien
**Restaurer une sauvegarde…**, sous le bouton, reprend vos projets. Le mot de passe fait au moins **12 caractères**, comptés pendant la saisie (« 5 caractères sur 12 ») ; un mot de passe
trop courant (« motdepasse2024 », « azertyuiop12 », une suite du clavier) est refusé, et un indicateur dit sa
robustesse : une **phrase de quatre mots** sans lien entre eux (« girafe cartable orage velours ») est la plus simple à
retenir et la plus difficile à deviner. À côté de la case **Se souvenir sur ce poste**, l’écran dit comment la clé de
l’Espace de travail serait gardée (protégée par votre compte Windows) ; sur un poste qui ne sait pas la protéger, la case est désactivée et le mot de passe est demandé à chaque ouverture. Après trois essais manqués du mot
de passe, l’ouverture impose une attente qui s’allonge à chaque nouvel échec. Ce mot de passe chiffre les données de vos projets (projets,
actions, décisions, notes, journal). Il **ne chiffre pas tous les fichiers** du dossier de l’Espace de travail : les
documents en cours, les pièces jointes et les fichiers échangés restent lisibles par qui ouvre ce dossier. Les anciennes
versions, le son des réunions et les fichiers importés sont chiffrés. Pour les autres, activez le chiffrement du disque de Windows et ne rangez pas l’Espace de travail dans un dossier
synchronisé. Un Espace de travail créé avant que Project OS ne protège les Espaces de travail n’est protégé qu’avec votre accord : à son
ouverture, l’accueil demande de lui choisir un mot de passe. Une base de données sans mot de passe trouvée dans un Espace de travail
déjà protégé est refusée (elle a pu être remplacée) : restaurez alors une sauvegarde. Le nom de l’Espace de travail apparaît
dans la barre de gauche et l’application s’ouvre dans la partie **Ma journée**, sur l’écran **Mon travail** (voir
ci-dessous). L’Espace de travail
est détaillé au [chapitre 2](02-espace-sauvegarde.md).

À l’arrivée dans un Espace de travail neuf, une phrase propose une **clé de secours** à imprimer : **Créer la clé de secours…**, ou
**Plus tard**. Cette feuille rouvre l’Espace de travail si vous oubliez son mot de passe (voir
[Clé de secours à imprimer](02-espace-sauvegarde.md#clé-de-secours-à-imprimer)).

Au premier lancement, le lien **J’ai déjà un Espace de travail**, **replié**, sert à ouvrir un Espace de travail existant (**Choisir le dossier
d’un Espace de travail…** ou son chemin, puis **Ouvrir**). Une personne qui commence n’a pas besoin de l’ouvrir. Une fois un Espace de travail
créé, le même lien s’appelle **Ouvrir un autre Espace de travail ou en créer un**.

## Rouvrir son Espace de travail

Aux lancements suivants, l’accueil montre **Mes Espaces de travail** : un clic sur votre Espace de travail l’ouvre. Son mot de passe est
demandé, sauf si vous avez coché **Se souvenir sur ce poste**. La case **Afficher le mot de passe** montre ce que vous
tapez. Après un mot de passe refusé, **Mot de passe oublié ?** explique quoi faire : personne ne peut retrouver ce mot de
passe, ni l’application ni le service informatique. Si l’Espace de travail a une **clé de secours**, cette aide est proposée d’emblée :
cliquez **J’ai ma clé de secours** et recopiez les mots de la feuille. Sinon, vérifiez les majuscules et la langue du clavier, ou restaurez une
sauvegarde (**Restaurer une sauvegarde…**) avec son mot de passe, ou avec la clé de secours si elle a été faite après sa création. Au cinquième essai refusé, cette aide
s’ouvre d’elle-même.

Les messages de l’application s’affichent en notifications, en bas à droite. Une erreur reste ouverte jusqu’à ce que
vous la fermiez ; les trois plus récentes sont affichées, les plus anciennes sont comptées. Les autres messages
disparaissent seuls, trois au plus à la fois. Dès deux notifications, **Tout fermer** les ferme ensemble.

## L’écran d’arrivée : « Mon travail »

À l’ouverture d’un Espace de travail — y compris au démarrage, quand l’application rouvre le dernier Espace de travail utilisé — vous
arrivez dans la partie **Ma journée**, sur **Mon travail** (toujours le même écran d’arrivée). Cet
écran réunit ce qui demande votre attention dans vos projets actifs. En tête, la date et trois nombres au plus : ce qui
est bloqué, en retard, à rendre aujourd’hui. Dessous, les **sept prochains jours** en cases, avec leurs échéances, leurs
réunions et vos jours non travaillés ; cliquez un jour pour voir ce qui y tombe. Puis, en rouge avec une main, **ce qui est
bloqué** : le projet, depuis quand, et le motif s’il a été écrit.

**Mon plan du jour** vient ensuite. C’est ce que vous choisissez de faire aujourd’hui, dans votre ordre. Il reste sur ce poste :
personne d’autre ne le voit.

- **Ajouter une tâche** : écrivez une phrase, puis Entrée. L’application reconnaît une date (« demain », « lundi », « le 12 janvier »,
  « dans 3 jours », « fin du mois ») et une durée (« 30 min », « 1h30 »). Elle reconnaît aussi un projet (`#` et son nom ou son
  code), un responsable (`@` et son nom) et `!haute`.
- Ce qui est compris s’affiche sous la phrase. Un clic dessus laisse le mot dans le titre. Dans le doute (« lundi et mardi »,
  « la réunion du 12 »), rien n’est deviné : les mots restent dans le titre.
- Sans projet, c’est une **tâche personnelle**, sans responsable. Avec un projet, la tâche est créée dans le projet, à votre nom.
- Tapez plusieurs tâches à la suite sans attendre. Si l’une est refusée, son texte vous est rendu.
- Une carte qui se répète, cochée ici, avance à sa date suivante. « Annuler » défait les deux.
- Le bouton « … » d’une ligne la place demain ou un autre jour, la monte, la descend ou la retire du plan. Vous pouvez aussi la
  faire glisser. La durée s’écrit au bout de la ligne ; le total est en haut.
- Une tâche pas faite est encore là le lendemain, avec « prévu hier ».

**À faire aujourd’hui** vient après. La case devant un élément le termine. Son bouton « … » le met dans votre plan ou reporte son
échéance. **Reporter les retards** donne une même échéance à tous les retards ; « Annuler » les remet. On y trouve : les éléments en retard, du plus ancien au plus récent, avec leur nombre de jours, puis
ceux à rendre le jour même. Un élément bloqué n’y est pas répété. Juste dessous, **Plus tard cette semaine** donne la suite des sept jours, par date. Dans ces listes, le code du projet précède la
référence (« SIRH · A-3 ») ; sans code, c’est le nom du projet. À droite (en dessous dans une petite fenêtre) ne paraissent que les familles qui ont au moins un élément : **Réunions de la semaine**,
**Décisions à prendre**, **Jalons à surveiller** et **Propositions à valider** (les propositions viennent des réunions,
des assistants et des extensions : [chapitre 9](09-reunions-enregistrements.md)). **Mes projets** ferme la colonne : pour chaque projet
actif, les éléments terminés, une barre, les blocages et les retards. Quand rien ne demande votre attention,
une seule phrase le dit.
Chaque ligne citée ouvre l’élément dans son projet. Un projet qui n’a pas pu
être lu en entier est signalé en bas de page.
« Mon travail » s’ouvre sur **Ce qui me concerne** : les éléments dont vous êtes responsable (action, document, risque,
décision…), les actions où votre nom figure, les réunions dont vous êtes participant et les propositions de ces réunions.
Le bouton **Tous mes projets** montre tout ce que
vos projets contiennent ; ce choix reste tant que l’application est ouverte. Si rien ne vous concerne, l’écran s’ouvre sur **Tous mes projets** et une note le dit.
Plus bas, le bloc **Mes temps de la semaine, tous projets** montre et saisit vos temps de la semaine sur tous vos
projets : voir « Temps passés », [chapitre 6](06-risques-budget.md).

![Mon travail](images/u3-02-mon-travail.webp)

Tant qu’aucun projet n’existe, l’écran affiche « Aucun projet pour l’instant » avec le bouton **Créer mon premier
projet** ; ensuite, un nouveau projet se crée depuis Portefeuille › **Projets**.

Le bouton **Personnaliser** de « Mon travail » ouvre une section où chaque famille peut être retirée (case à cocher) ou
réordonnée (**↑** / **↓**) ; **Enregistrer la disposition** applique, **Revenir au modèle** restaure la disposition
fournie. « À faire aujourd’hui : bloqué et en retard » et « À faire aujourd’hui : cette semaine » règlent ces deux familles,
affichées ensemble. Une famille retirée n’est plus comptée dans les cases des sept jours. « Mes projets » se retire et se déplace
de même. **À faire aujourd’hui** reste toujours à gauche, quel que soit son rang.

Une liste montre douze lignes au plus (trois pour les blocages) et propose **Voir les N éléments** : un dialogue
liste alors **tous** les éléments de la catégorie, avec le périmètre rappelé en haut. Vous pouvez **rechercher**
(par référence, titre ou nom de projet), **filtrer par projet**, puis **Réinitialiser les filtres**. Le total est
toujours lisible : « 25 éléments » sans filtre, « 12 éléments affichés sur 25 » avec un filtre. Une recherche sans
résultat dit « Aucun élément ne correspond aux filtres. » — distinct du « Aucun élément dans ce périmètre. » d’une
liste réellement vide. Cliquez un élément pour ouvrir sa fiche dans son projet : le dialogue se ferme, le même
chemin que les cartes du tableau de bord est suivi.

![Dialogue complet d’un encart de « Mon travail »](images/ui-d-03-mon-travail-liste.webp)

## Les cinq parties de l’application

L’application est rangée en **cinq parties**, choisies dans la barre de gauche, ou en haut dans une petite fenêtre (« Parties de l’application ») :

| Partie | Ce qu’on y trouve | Rubriques du menu de gauche |
|---|---|---|
| **Ma journée** | Ce que vous faites aujourd’hui. C’est la partie ouverte à l’arrivée. | **Mon travail**, **Assistant IA**, puis **Projets en cours** (vos projets actifs, ouverts d’un clic) |
| **Portefeuille** | Ce qui relie tous les projets. | groupe **Projets** : **Vue d’ensemble**, **Toutes les tâches**, **Projets**, **Demandes**, **Rapports**, **Registre des décisions**, **Liste des personnes**, **Équipe** (en construction) ; groupe **Réunions** : **Réunions**, **Enregistrements** |
| **Projet** | Le projet ouvert, avec son propre menu. | **Projet ouvert** (son nom, **Changer de projet**), puis ses huit volets (**Tableau de bord**, **Tâches**, **Planning**, **Risques et décisions**, **Réunions et communication**, **Budget et achats**, **Documents**, **Fiche projet**) ; seul le volet ouvert montre ses rubriques ([chapitre 4](04-projets-vues.md#le-menu-du-projet)) |
| **Studio** | La façon de gérer les projets. | **Méthodes**, **Modèles de documents** |
| **Paramètres** | L’application et ce qu’on y branche ; s’ouvre sur **Sauvegarde et restauration**. | groupe **Application** : **Sauvegarde et restauration**, **Apparence**, **Mes jours de travail**, **Coffre à mots de passe**, **Mises à jour** ; groupe **Services branchés** : **Services d’IA**, **Connecteurs**, **Import** ; groupe **Avancé** (réglages rares) : **Extensions**, **Partage de projets**, **Dossier des documents**, **Dossiers à autoriser**, **Types de fichiers lus**, **Durées de conservation**, **Journal** |

![Ma journée, la partie ouverte à l’arrivée](images/d348-01-ma-journee.webp)

Le menu de gauche change avec la partie choisie : il ne montre que les rubriques de cette partie, dans l’ordre du tableau. Une
rubrique ajoutée par une extension, que ce rangement ne connaît pas, va dans **Paramètres**, groupe **Autres rubriques** : elle
n’est jamais perdue. Les menus ne se personnalisent plus : chaque rubrique a une seule place, la même pour tout le monde.

Le bouton **Menu**, en haut à gauche, masque ou montre le menu de gauche ; ce choix est retenu sur ce poste. Dans une fenêtre
étroite ou au grand zoom, le menu se replie seul, les outils d’une page se rangent sous un bouton (**Outils**) et, au très grand
zoom, les cinq parties se rangent sous un bouton qui porte le nom de la partie ouverte.

![Portefeuille : les projets, les demandes, les décisions, les personnes et les réunions](images/d348-02-portefeuille.webp)

**Le projet ouvert.** Sans projet ouvert, la partie **Projet** affiche **Choisir un projet** : la liste de vos projets actifs
(« Aucun projet actif. » s’il n’y en a pas encore) et le bouton **Tous les projets**, qui mène à la rubrique **Projets** du
portefeuille. Ouvrir un projet, d’où que ce soit (**Projets en cours** de « Ma journée », rubrique **Projets**, résultat de
recherche, ligne de « Mon travail »…), bascule dans la partie **Projet**. Le haut du menu rappelle le projet ouvert ;
**Changer de projet** revient au choix d’un projet. Le menu du projet est décrit au [chapitre 4](04-projets-vues.md#le-menu-du-projet).

![Un projet ouvert et son menu](images/d348-03-projet-menu.webp)

**Retour au dernier écran.** Chaque partie garde, pendant la session, le dernier écran que vous y avez ouvert : passer de la
rubrique **RAID** d’un projet au **Studio**, puis revenir dans **Projet**, vous ramène sur **RAID**. Après une fermeture
complète de l’application, vous arrivez de nouveau sur **Mon travail**.

**Le reste de la barre de gauche.** En haut, le bouton **Rechercher ou demander**
([voir « Chercher partout »](#chercher-partout)). Sous les parties **Ma journée**, **Portefeuille** et **Projet**, le bouton **Rappels**
montre le nombre de rappels du jour. En bas, toujours visibles : **Studio**, **Paramètres** et **Aide**, puis le nom de l’Espace de
travail (**Changer** en ouvre un autre) et le vôtre (**Modifier** change votre nom). Chaque entrée du menu porte une petite icône, à
côté de son libellé ; la couleur ne remplace jamais le texte. Dans une petite fenêtre, les cinq parties, la recherche et
**Rappels** sont dans une barre en haut ; le nom de l’Espace de travail est alors en tête du menu, et le bouton du bas dit
**Changer d’Espace de travail**.

Sur une fenêtre étroite (moins d’environ 720 px de large), la barre latérale se replie derrière un bouton **Menu**
en haut du contenu : ouvrez-le (ou appuyez sur Entrée) pour déplier le menu par-dessus la page ; **Échap** ou un
clic sur le voile grisé le replie. Les tableaux larges défilent dans leur cadre, sans rapetisser le texte.

**Aide** ouvre ses pages sans changer de partie : **Pour commencer** (les cinq parties et le menu du projet, en quelques
lignes), **Comment faire…** (les tâches de base, pas à pas), **Les fonctions principales** (où trouver les fonctions les plus
utiles, avec un bouton **Y aller**), **Comprendre les champs**, **Raccourcis**, **Guide complet**, **Nouveautés** (ce qui a changé
d’une version à l’autre) et **Logiciels libres**. L’Aide s’ouvre sur la page qui répond à la rubrique d’où vous venez.

![Aide, ouverte depuis « Réunions » : la fiche « Préparer une réunion »](images/s-02-aide-pour-commencer.webp)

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

### Taille du texte

Dans la même rubrique **Apparence**, **Taille du texte** propose **Normale**, **Grande** et **Très grande**. Le choix
s’applique tout de suite et est gardé sur ce poste. Pour agrandir toute la fenêtre, et pas seulement le texte : **Ctrl** et **+**,
**Ctrl** et **-**, puis **Ctrl + 0** pour revenir (menu **Affichage**).

### Raccourcis clavier

| Touches | Effet |
| --- | --- |
| Ctrl + K | Rechercher, aller à un écran ou demander à l’assistant |
| Ctrl + N | Créer avec le bouton de l’écran : un projet, un élément, une réunion, un document… |
| Ctrl + S | Enregistrer la saisie en cours (jamais une décision, un visa ou un vote) |
| Ctrl + 1 à 5 | Ouvrir une des cinq parties, dans l’ordre du menu |
| Ctrl + Maj + 1 à 8 | Dans un projet, ouvrir une rubrique de son menu, dans l’ordre |
| Ctrl + / | Voir tous les raccourcis, sans quitter l’écran |

Sur un clavier français, **Ctrl + /** se fait avec **Ctrl + Maj + :** ou avec la touche **/** du pavé numérique. La liste
complète est aussi dans l’**Aide**, onglet **Raccourcis**.

## Chercher partout

Le bouton **Rechercher ou demander**, en haut de la barre de gauche, ouvre une petite fenêtre ; la combinaison
**Ctrl + K** (**Cmd + K** sur Mac) fait de même. Écrivez ce que vous voulez **faire** ou ce que vous **cherchez**.

- **Aller à.** En tête de la liste, les gestes qui répondent à ce que vous avez écrit, trouvés sans IA : « ajouter une
  tâche », « budget », « note de cadrage », « faire une sauvegarde », « brancher l’assistant »…
  Chaque ligne dit où elle mène (« Projet « … » › Risques et décisions › RAID ») ; un clic ou **Entrée** y va. Dans un projet
  ouvert, les gestes du projet viennent d’abord ; ailleurs, les pages de l’application.
- **Aide.** Les fiches « Comment faire… » de l’Aide qui répondent sont proposées aussi, sous la forme « Aide : Ajouter
  une tâche (une action) » : un clic ouvre l’Aide sur cette fiche. Écrire « aide » mène à l’Aide, « rappel », « automatisme » ou
  « raccourcis » à leur fiche.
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
  trouve par son nouveau texte. Une case d’une liste à cocher : son texte, avec le titre de sa liste pour aider (le titre d’une liste ne fait pas trouver une case à lui seul) ; la ligne dit « sur l’élément « … » », un clic ouvre sa fiche, et que la case soit cochée ou non ne change rien. Un document : le texte de **chacune de ses versions**, pas seulement de la dernière (le texte d’un **PDF** importé compris ; un PDF fait d’images scannées, protégé par un mot de passe ou illisible est gardé sans texte, et la note de sa version le dit), avec son titre pour aider (le titre ne fait pas trouver une version à lui seul) ; une ligne par version trouvée, qui dit « Version 1 · 1 visa sur 1 » : le numéro de la version et le décompte des visas de **cette** version (« aucun circuit de visa » s’il n’y en a pas), jamais « validé » — une phrase changée en version 2 se retrouve ainsi sur la version 1 qui la portait. Une pièce jointe d’un élément ou d’une réunion : son nom tout de suite, et son texte (PDF, Word, Excel, PowerPoint, OpenDocument, courriel, texte brut…) une fois lu, quelques instants après l’ouverture de l’Espace de travail ; la ligne dit « sur l’élément « … » » ou « sur la réunion « … » », et un clic ouvre sa fiche ou la réunion. Ce texte est lu en mémoire seulement, jamais recopié dans vos fichiers. La rubrique **Documents** d’un projet garde sa propre recherche, sur la dernière version ; les enregistrements et leurs transcriptions, les noms de colonnes,
  les étiquettes et les modèles de carte ne sont pas cherchés.
- **Comment les mots sont compris.** Tous les mots tapés doivent se trouver (ils peuvent être dans le titre et dans la
  description d’un même élément), sans tenir compte des majuscules, des accents ni de l’apostrophe ; un morceau de mot suffit
  (« réuni » trouve « réunion »). Il faut au moins deux lettres : un mot d’une seule lettre est laissé de côté, et si rien
  d’autre n’est tapé la fenêtre dit « Tapez au moins deux lettres. » La ponctuation, les guillemets et les parenthèses autour
  d’un mot ne comptent pas, et une virgule sépare deux mots (« 3,5 » reste un nombre). Les mots à écarter suivent les mêmes règles.
- **Trouver sans rien taper.** Quatre listes sous le champ gardent un type, un statut (**À faire ou en cours**, **Bloqué**,
  **En retard**, **Terminé**), un responsable ou une date. Elles se combinent entre elles et avec les mots tapés. **Plus de
  critères** ajoute le projet et les mots à écarter. Chaque ligne montre ce qui bloque, le retard, la date et la personne.
  Avec un de ces critères ou un mot à écarter, la liste ne montre que des éléments et des réunions. Un élément bloqué et en retard
  montre les deux, le blocage en premier.
- **Projets clôturés ou archivés.** Avec un statut ou une date, la recherche lit seulement les projets actifs. Pour lire aussi les autres,
  cochez **Chercher aussi dans les éléments archivés et les projets clôturés** ou choisissez le projet. Par les mots, leurs éléments restent trouvés, avec la mention
  « Projet clôturé » ou « Projet archivé ».
- **Une référence avec son projet.** « SITE · A-2 » ou « SITE A-2 » ouvre l’élément A-2 du projet de code SITE.
- **Ce qui se cherche ailleurs.** Les demandes, les rapports, les programmes et les objectifs ne se cherchent pas ici : la fenêtre dit où les
  ouvrir.
- **Enregistrer une recherche.** **Enregistrer cette recherche** la garde sous le nom de votre choix, sur cet Espace de travail.
  À l’ouverture, la fenêtre montre vos recherches et quatre recherches prêtes, comme **Ce qui est bloqué**. « Moi » désigne
  toujours la personne qui utilise l’application. 40 recherches au plus.
- **Archivées et corbeille.** Par défaut on cherche ce qui est en cours. Sous **Plus de critères**, après les résultats, les
  deux cases **Chercher aussi dans les éléments archivés et les projets clôturés** et **Chercher aussi dans la corbeille** (décochées au départ) ajoutent ces éléments ; une ligne qui en vient
  porte le mot **Archivée** ou **Dans la corbeille**. La première case ajoute aussi les versions d’un document archivé, la seconde
  celles d’un document supprimé. Cliquer un résultat de la corbeille ou des archivées ouvre l’élément sans rien restaurer ni désarchiver : la restauration reste le geste de la rubrique **Éléments supprimés** ou de la liste des projets supprimés. Rien
  n’est jamais effacé pour de bon.
- **L’ordre.** **Les plus utiles d’abord** (un mot trouvé dans le titre passe avant un mot trouvé dans la description, un mot
  entier avant un morceau de mot, puis le plus récemment modifié), **Les plus récents**, **Par projet**, **Par titre**, **Par échéance**.
- **Ouvrir un résultat.** Un clic, ou **Entrée** sur la ligne choisie avec les flèches **↑** et **↓**, ouvre la fiche, la
  réunion (rubrique **Réunions** du projet), le projet, ou pour un document la rubrique **Documents** de son projet, et ferme la fenêtre. **Échap** ferme sans rien faire et rend le
  clavier à l’endroit d’où vous veniez. Si un formulaire est commencé et pas enregistré (par exemple une méthode en brouillon dans le
  Studio), l’ouverture est refusée avec une phrase (« Terminez ou annulez ce que vous écrivez avant d’ouvrir un résultat. ») plutôt que de le
  perdre. **Ctrl + K** n’est pas pris dans un commentaire ou un champ de texte long, ni quand une autre fenêtre est
  ouverte : le bouton **Rechercher ou demander** reste le chemin sûr.
- **Ce qui ne change pas.** Chercher n’écrit rien : ni l’avancement ni l’étape d’un projet, ni les rappels, ni le tableau de
  bord, ni le portefeuille, ni la dernière activité, ni le Journal, ni le fichier du projet. **Seules les recherches que vous
  enregistrez sont gardées** : pas de recherches récentes, et la fenêtre se rouvre vide.
- **Les grands Espaces de travail.** Quelques secondes après l’ouverture d’un Espace de travail, Project OS prépare un index de tout le texte cherché,
  gardé en mémoire seulement (rien n’est ajouté à vos fichiers, et il disparaît à la fermeture) : une recherche répond alors en
  quelques centièmes de seconde, même sur des dizaines de milliers d’éléments. Il suit chaque modification aussitôt : la
  recherche est toujours à jour. Une recherche faite seulement de mots de deux lettres relit les projets, comme avant. La
  recherche s’arrête à 5 000 lignes qui correspondent : elle le dit (« Affinez votre recherche pour voir la suite. »).

## Créer un premier projet

1. **Nouveau projet** (en haut de la rubrique **Projets** de la partie **Portefeuille** ; ou **Créer mon
   premier projet** tant qu’aucun projet n’existe).
2. Choisissez une méthode (**Méthode simple** est présélectionnée). Chaque méthode est présentée en une phrase ; **Voir le
   détail**, sous la méthode choisie, dit ce qu’elle contient (types d’éléments, vues, étapes). Méthodes fournies :
   - **Méthode simple** : actions, décisions, réunions, sans étape imposée ;
   - **Méthode par phases** : étapes Cadrage → Réalisation → Clôture, livrables et jalons ;
   - **Méthode vierge** : aucune étape imposée, à compléter ;
   - **Tableau libre** : un tableau Kanban dont vous créez vous-même les colonnes, sans étapes imposées.

   Ces méthodes sont des points de départ, pas des règles : vous pouvez les copier et les modifier (chapitre 3).

![Choix de la méthode](images/02-choix-methode.webp)

3. **Continuer**, puis **Nom du projet** : le nom seul suffit.
4. Facultatif : le responsable et la date de fin, affichés directement. La **Description** et les autres champs de la
   fiche du projet (objectif, contexte…) sont sous **Compléter le cadrage maintenant (facultatif)** : vous pouvez aussi les
   remplir plus tard dans la **Fiche projet**. **Paramètres avancés** garde le **Code du projet** et la **Version de la
   méthode**.
5. **Créer le projet**. Le projet s’ouvre sur son **Tableau de bord** ; un badge rappelle la méthode et sa version (par
   exemple « Méthode simple · v1.10.0 »). Le projet reste sur cette version tant que vous n’acceptez pas un changement de version.
   Tant que le projet est vide, le tableau de bord propose **Commencez par** : ajouter un premier élément, planifier
   une réunion, compléter la fiche du projet.

La suite : [projets, actions et vues](04-projets-vues.md).
