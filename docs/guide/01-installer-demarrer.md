# 1. Installer et démarrer

[Retour au sommaire](README.md)

Project OS s’utilise **sur votre PC**, même sans connexion à Internet. Il ne demande ni serveur, ni abonnement. L’assistant IA et le
travail en équipe sont facultatifs.

## Installer sous Windows

1. Double-cliquez sur le fichier qu’on vous a remis : `Project-OS-Setup-<version>.exe`.
2. Si Windows affiche « Windows a protégé votre ordinateur », cliquez **Informations complémentaires**, puis **Exécuter quand même**.
3. Suivez l’assistant. Gardez l’installation pour votre compte : elle ne demande pas de droits d’administrateur. Gardez aussi le dossier
   proposé : c’est celui du programme, pas celui de vos projets.
4. Lancez « Project OS » depuis le Bureau ou le menu Démarrer.

**Pourquoi cette alerte ?** Windows avertit pour tout programme qui n’est pas signé par un éditeur reconnu, comme celui-ci.
Installez seulement un fichier remis par une personne de confiance.

**Windows bloque le fichier sans proposer de continuer ?** C’est sans doute le **Contrôle intelligent des applications** de Windows 11.
Il refuse les programmes non signés, sans exception possible pour un seul. Pour savoir s’il est activé, ouvrez **Sécurité Windows**,
puis **Contrôle des applications et du navigateur**. Le désactiver retire une protection à tout l’ordinateur : au travail, demandez à
votre service informatique.

**Il faut** Windows 10 ou 11, en version 64 bits, et environ 1,6 Go libres le temps de l’installation.

**Votre fichier est en plusieurs morceaux ?** Rangez dans un même dossier les morceaux (`.part1`, `.part2`…) et le fichier
`assembler-installateur.cmd`. Double-cliquez sur ce fichier : il reconstitue l’installateur et vérifie qu’il est intact.

### Installer une nouvelle version

1. Faites une sauvegarde ([chapitre 2](02-espace-sauvegarde.md)).
2. Quittez Project OS : menu **Fichier**, puis **Quitter**. La croix ne suffit pas (voir [Fermer Project OS](#fermer-project-os)).
3. Lancez le nouvel installateur et acceptez de continuer. Il remplace l’installation et garde vos données.
4. Relancez Project OS : il rouvre le dernier Espace de travail utilisé, et le met à jour si besoin.

Si l’installation est interrompue, l’ancienne version reste en place : relancez l’installateur.

**À savoir :**

- La version installée est affichée dans **Paramètres**, rubrique **Mises à jour**.
- Un Espace de travail mis à jour ne s’ouvre plus avec une version plus ancienne de Project OS.
- **Project OS est installé dans vos Documents ?** Ne désinstallez pas une version 0.10.10 ou plus ancienne : elle effacerait aussi vos
  Espaces de travail rangés au même endroit. Installez d’abord la nouvelle version par-dessus.
- La désinstallation propose une case, décochée, pour effacer aussi les réglages et les clés gardées sur ce poste.
  Vos Espaces de travail et vos sauvegardes ne sont jamais touchés.

## Premier lancement : créer un Espace de travail

L’**Espace de travail** est le dossier de votre PC où sont rangés vos projets. Au premier lancement, l’accueil montre la carte
**Créer mon Espace de travail**.

1. **Nom de l’Espace de travail** : gardez le nom proposé, ou écrivez le vôtre.
2. **Votre nom** : écrivez votre prénom et votre nom, comme vos collègues les connaissent. Ils disent qui a fait quoi.
3. **Mot de passe de l’Espace de travail** : choisissez-le, puis retapez-le dans **Confirmer le mot de passe**.
4. Cliquez **Créer l’Espace de travail**. L’application s’ouvre sur **Mon travail**.

![Créer mon Espace de travail : nom, mot de passe et dossier](images/img-accueil.webp)

**Le dossier.** Il est proposé d’office. Pour en choisir un autre, ouvrez **Changer l’emplacement**. Le dossier choisi doit être vide.
Si un service en ligne le synchronise, comme OneDrive, l’accueil vous le dit et propose un dossier du PC. Pour garder le vôtre, cochez
la case qui le confirme.

**La clé de secours.** À l’arrivée, une phrase propose **Créer la clé de secours…** ou **Plus tard**. C’est une feuille à imprimer :
elle rouvre l’Espace de travail si vous oubliez le mot de passe. Voir le [chapitre 2](02-espace-sauvegarde.md).

### Choisir le mot de passe

- Il fait au moins **12 caractères**, comptés pendant la saisie (« 5 caractères sur 12 »). Un mot de passe trop courant est refusé.
- Le plus simple à retenir est une **phrase de quatre mots** sans lien entre eux, comme « girafe cartable orage velours ».
- Notez-le sur papier et gardez-le en lieu sûr : personne ne peut le retrouver à votre place.
- **Se souvenir sur ce poste**, sous **Changer l’emplacement**, évite de le retaper. Ne cochez pas cette case sur un poste prêté ou partagé.

**À savoir :** ce mot de passe chiffre les données de vos projets, les anciennes versions, le son des réunions et les fichiers importés.
Les documents en cours, les pièces jointes et les fichiers échangés restent lisibles dans le dossier. Pour eux, activez le chiffrement
du disque de Windows et ne choisissez pas un dossier synchronisé.

### Vous avez déjà des projets

| Ce que vous avez | Ce qu’il faut cliquer |
|---|---|
| Une sauvegarde | **Restaurer une sauvegarde…** ([chapitre 2](02-espace-sauvegarde.md)) |
| Le dossier d’un projet | **Ouvrir le projet d’un dossier…** ([chapitre 8](08-documents-modeles.md)) |
| Le dossier d’un Espace de travail | **J’ai déjà un Espace de travail**, puis **Choisir le dossier d’un Espace de travail…** |

**À savoir :** pour le dossier d’un projet, créez ou ouvrez d’abord votre Espace de travail. Project OS vous demande le dossier juste après.

## Rouvrir son Espace de travail

Au lancement, Project OS rouvre le dernier Espace de travail utilisé. Il demande son mot de passe, sauf si vous avez coché
**Se souvenir sur ce poste**.

- **En ouvrir un autre** : cliquez sur son nom dans **Mes Espaces de travail**.
- **La liste n’est pas là ?** Ouvrez le lien **Ouvrir un autre Espace de travail ou en créer un**.
- **Retirer** enlève un Espace de travail de cette liste. Rien n’est effacé dans son dossier.

### Mot de passe oublié

1. Vérifiez les majuscules et la langue du clavier. **Afficher le mot de passe** montre ce que vous tapez.
2. Ouvrez **Mot de passe oublié ?**. Ce lien apparaît après un refus, ou tout de suite si une clé de secours existe.
3. Cliquez **J’ai ma clé de secours** et recopiez les mots de la feuille. Choisissez ensuite un nouveau mot de passe.
4. Sans clé de secours, cliquez **Restaurer une sauvegarde…**. Il faut connaître le mot de passe de cette sauvegarde.

**À savoir :** après plusieurs essais refusés, il faut attendre entre deux essais. L’attente s’allonge à chaque erreur, jusqu’à
30 secondes.

### Fermer Project OS

Au départ, la croix de la fenêtre ne quitte pas l’application. Elle la range près de l’horloge de Windows, pour que vos rappels
continuent d’arriver. Project OS démarre aussi avec votre session Windows.

- **Revenir dans l’application** : cliquez sur son icône près de l’horloge.
- **Quitter vraiment** : menu **Fichier**, puis **Quitter**. Ou un clic droit sur l’icône, puis **Quitter Project OS**.
- **Changer ce comportement** : ouvrez **Rappels** et décochez **Garder Project OS dans la zone de notification et le lancer à l’ouverture
  de session Windows**.

Si une saisie n’est pas enregistrée quand vous quittez, une question vous laisse la continuer ou l’abandonner. Elle propose aussi de
l’enregistrer quand c’est possible.

## L’écran d’arrivée : « Mon travail »

**Mon travail** réunit ce qui demande votre attention dans tous vos projets actifs. C’est toujours le premier écran à l’ouverture.

- En haut : ce qui est bloqué, en retard ou à rendre aujourd’hui, puis les sept prochains jours.
- Au milieu : **Mon plan du jour**, puis **À faire aujourd’hui** et **Plus tard cette semaine**.
- À droite : vos réunions, vos décisions à prendre, vos jalons (les moments clés), ce que des collègues vous ont confié et
  l’avancement de vos projets.

**Ce qui me concerne** montre les éléments dont vous êtes responsable (actions, documents, risques…)
et les réunions dont vous êtes participant.
**Tous mes projets** montre tout. Si rien ne vous concerne, l’écran passe à **Tous mes projets** et vous le dit.

![Mon travail : le plan du jour, les retards et la semaine](images/img-mon-travail.webp)

Le détail est au chapitre [Ma journée et rappels](21-ma-journee-rappels.md).

Tant que vous n’avez pas de projet, l’écran propose **Créer mon premier projet**. Ensuite, il vous demande une fois où garder une copie de
l’Espace de travail (voir le [chapitre 2](02-espace-sauvegarde.md)).

## Les cinq parties de l’application

L’application est rangée en **cinq parties**. Chacune a ses rubriques, toujours à la même place.

| Partie | Ce qu’on y trouve | Rubriques |
|---|---|---|
| **Ma journée** | Ce que vous faites aujourd’hui | **Mon travail**, **Assistant IA**, puis vos **Projets en cours** |
| **Portefeuille** | Ce qui relie tous les projets | **Vue d’ensemble**, **Toutes les tâches**, **Projets**, **Demandes**, **Rapports**, **Registre des décisions**, **Risques et problèmes**, **Fournisseurs et marchés**, **Liste des personnes**, **Matériel et salles**, **Équipe**, **Réunions** (avec les **Enregistrements**) |
| **Projet** | Le projet ouvert | **Tableau de bord**, **Tâches**, **Planning**, **Risques et décisions**, **Réunions et communication**, **Budget et achats**, **Documents**, **Fiche projet** |
| **Studio** | Votre façon de gérer les projets | **Modèles**, **Méthodes**, **Charte** |
| **Paramètres** | Les réglages et les services branchés | Trois groupes : **Application**, **Services branchés**, **Avancé** |

Au départ, trois groupes de **Portefeuille** sont fermés. Cliquez sur leur nom pour les ouvrir :

- **Suivi commun** : **Registre des décisions**, **Risques et problèmes**, **Fournisseurs et marchés**.
- **Planifier et décider** : neuf vues, décrites au [chapitre 7](07-portefeuille.md).
- **Personnes et moyens** : **Liste des personnes**, **Matériel et salles**, **Équipe**.

Dans **Paramètres**, **Services branchés** et **Avancé** s’ouvrent de même.

### La barre de gauche

Tout le menu tient dans une seule barre, à gauche de la page. De haut en bas :

- Le bouton à trois traits (**Menu**), à côté du nom « Project OS », masque la barre pour élargir la page. Votre choix est retenu sur ce
  poste.
- **Rechercher ou demander** trouve un écran, un geste ou un contenu : voir [Chercher partout](#chercher-partout).
- **Ma journée**, **Portefeuille** et **Projet**, puis **Rappels** avec le nombre de rappels du jour.
- Les rubriques de la partie ouverte. Cette zone défile si elle est longue.
- **Studio**, **Paramètres** et **Aide**.
- Le nom de l’Espace de travail, avec **Changer** pour en ouvrir un autre. Votre nom, avec **Modifier mon nom** pour le corriger.

Quand vous revenez dans une partie, vous retrouvez le dernier écran que vous y aviez ouvert. Après une fermeture complète, l’application
s’ouvre de nouveau sur **Mon travail**.

### Dans une petite fenêtre

Le menu se partage en deux quand la fenêtre est petite, quand vous agrandissez l’affichage ou quand vous masquez la barre :

- Les cinq parties, la recherche et **Rappels** passent en haut de l’écran.
- Les rubriques sont repliées. Le bouton à trois traits (**Menu**) les montre à gauche, puis les masque.
- Dans une fenêtre étroite, le menu s’ouvre par-dessus la page. **Échap** ou un clic à côté le referme.
- Au très grand zoom, les cinq parties se rangent sous un bouton qui porte le nom de la partie ouverte.

### Portefeuille

Cette partie montre tous vos projets à la fois. Le [chapitre 7](07-portefeuille.md) la décrit. Les rubriques à connaître d’abord :

- **Projets** : la liste de vos projets, où vous en créez un nouveau.
- **Toutes les tâches** : une liste, un Kanban, un calendrier et un planning pour tous vos projets actifs. Filtrez par projet, responsable ou échéance.
- **Équipe** : créez une équipe, invitez vos collègues et partagez des projets avec eux ([chapitre 17](17-equipe.md)).
- **Réunions** et **Enregistrements** : ceux de tous vos projets, réunis ([chapitre 9](09-reunions-enregistrements.md)).

### Projet

Cette partie montre le projet ouvert et son menu de huit volets. Seul le volet ouvert montre ses rubriques.

- Ouvrir un projet, d’où que ce soit, vous amène ici.
- **Autre projet**, à côté du nom du projet, revient à la page **Choisir un projet**.
- **Tous les projets**, sur cette page, mène à la liste complète.

Le menu du projet est décrit au [chapitre 4](04-projets-vues.md).

### Studio et Paramètres

**Studio** contient tous vos **Modèles** ([chapitre 8](08-documents-modeles.md#tous-vos-modèles-au-même-endroit)), les **Méthodes**
([chapitre 3](03-methodes-studio.md)) et la **Charte** de vos documents ([chapitre 8](08-documents-modeles.md)).

**Paramètres** s’ouvre sur **Sauvegarde et restauration**. Ses rubriques sont en trois groupes :

| Groupe | Rubriques | Pour en savoir plus |
|---|---|---|
| **Application** | **Sauvegarde et restauration**, **Apparence**, **Mes jours de travail**, **Raccourci d’ajout**, **Protection et mots de passe**, **Mises à jour** | [2](02-espace-sauvegarde.md), [13](13-jours-de-travail.md), [21](21-ma-journee-rappels.md#ajouter-une-tâche-depuis-un-autre-logiciel) |
| **Services branchés** | **Services d’IA**, **Lecture par une IA**, **Connecteurs**, **Import** | [12](12-connecteurs-assistants.md), [10](10-import.md) |
| **Avancé** | **Extensions**, **Partage de projets**, **Dossier des documents**, **Dossiers à autoriser**, **Types de fichiers lus**, **Durées de conservation**, **Journal** | [11](11-extensions.md), [16](16-partage-de-projet.md), [8](08-documents-modeles.md) |

### Aide

**Aide** s’ouvre sur la page qui correspond à l’écran d’où vous venez. Ses onglets :

| Onglet | Ce qu’il contient |
|---|---|
| **Pour commencer** | Les cinq parties et le menu du projet, en quelques lignes |
| **Comment faire…** | Les gestes courants, pas à pas |
| **Toutes les fonctions** | Tout ce que fait Project OS, rangé par besoin, avec un lien pour y aller |
| **Comprendre les champs** | Le sens des mots et des champs |
| **Raccourcis** | Tous les raccourcis clavier |
| **Guide complet** | Ce guide |
| **Nouveautés** | La version installée et ce qu’elle apporte |
| **Licences** | La licence de Project OS et les logiciels libres qu’il utilise |

En bas de l’Aide, **Autres gestes** contient **Exporter le journal technique**, utile si l’on vous le demande pour un dépannage.

En haut de l’Aide, **Rechercher dans le guide** cherche vos mots dans tous les chapitres. Cliquez un passage trouvé pour le lire à sa place.

![Aide, onglet « Comment faire… » : la fiche « Préparer une réunion » dépliée](images/img-aide.webp)

### Les messages en bas à droite

L’application vous répond par de petits messages, en bas à droite.

- Une erreur reste affichée jusqu’à ce que vous la fermiez.
- Une réussite disparaît seule. Si elle porte un bouton **Annuler**, elle reste au moins dix secondes.
- Dès deux messages, **Tout fermer** les ferme ensemble.
- Au clavier, **F8** mène au dernier message, par exemple pour choisir **Annuler**.
- **Ctrl + Z** fait la même chose que **Annuler**. Un nouvel appui défait le geste d’avant, tant que son message est affiché.

Dans une liste, un calendrier ou **Toutes les tâches**, vous remontez de dix gestes au plus, même une fois les messages disparus.
Ils sont oubliés quand vous quittez l’écran.

Dans le Kanban d’un projet, **Ctrl + Z** ne vaut que pour les cartes déplacées et triées. Dans le Gantt, il ne vaut que pour les gestes du planning.
Pour le reste, cliquez sur **Annuler** dans le message.

### Corriger un mot, copier et coller

Faites un clic droit dans un champ ou un texte. Au clavier : **Maj + F10**.

- **Couper**, **Copier**, **Coller** et **Tout sélectionner** sont proposés.
- Sur un mot souligné en rouge, cinq corrections au plus viennent d’abord. Cliquez sur la bonne : elle remplace le mot.
- Sur un texte qui ne se modifie pas, sélectionnez-le d’abord pour voir **Copier**.
- Sur une tâche, hors d’un texte, le clic droit ouvre le menu de la tâche ([chapitre 4](04-projets-vues.md)).

### Quitter un écran sans perdre sa saisie

Si vous changez d’écran avec une saisie non enregistrée, l’application vous demande quoi faire :

- **Continuer la saisie** vous garde sur l’écran.
- **Quitter sans enregistrer** abandonne la saisie.
- **Enregistrer et quitter** l’enregistre, puis vous emmène. Si quelque chose empêche d’enregistrer, vous restez sur l’écran, qui dit pourquoi.

Le troisième bouton n’est là que si l’écran sait enregistrer d’un coup, comme la rubrique **Temps**.

### Thème et taille du texte

Ces réglages sont dans **Paramètres**, rubrique **Apparence**. Ils s’appliquent tout de suite et restent sur ce poste.

- **Thème** : **Clair** (au départ), **Sombre** ou **Comme le système**, qui suit le réglage de Windows.
- **Taille du texte** : **Normale**, **Grande** ou **Très grande**.

![Paramètres, rubrique Apparence : le thème, la taille du texte, puis le menu de gauche](images/img-parametres.webp)

Pour agrandir toute la fenêtre, utilisez **Ctrl** et **+**, ou **Ctrl** et **-**. **Ctrl + 0** revient à la taille réelle.

**À savoir :** les pages de document restent claires dans le thème sombre.

### Présentation des écrans

Certains écrans ont plusieurs présentations. Choisissez la vôtre dans **Paramètres**, rubrique **Apparence**, sous le thème. Les gestes restent les mêmes.

| Écran | Présentations (la première est celle de départ) |
| --- | --- |
| Menu de gauche | **Groupes à ouvrir**, **Complet**, **Liste courte** ou **Deux colonnes** |
| Cases du réseau des tâches | **Carte**, **Compacte** ou **Détaillée, avec les marges** |
| Page « Modèles » du Studio | **Créer en haut, liste dessous**, **Rangée par sorte** ou **Vitrine** |
| Éditeur de modèles | **Blocs, page, réglages**, **Outils en haut** ou **Page seule** |
| Commentaires sur un PDF ou une image | **À côté de la page** ou **En bulle, sur la page** |
| Page d’un formulaire à remplir | **Feuille**, **Cartes** ou **Deux colonnes** |
| Fiche d’un élément | **Au centre** ou **À côté de la page** |
| Lignes des listes | **Normales** ou **Serrées**, pour voir plus de lignes sans faire défiler |

Pour le menu de gauche :

- **Groupes à ouvrir** range les rubriques par groupes. Un seul est ouvert à la fois : cliquez sur un nom de groupe pour l’ouvrir.
- **Complet** montre toutes les rubriques et les noms des projets en cours.
- **Liste courte** retire les noms des projets du menu de **Portefeuille** : la liste est plus courte. Ils restent dans **Projets** et dans **Ma journée**.
- **Deux colonnes** met les parties de l’application à gauche, et leurs rubriques à côté. Dans une petite fenêtre, les parties reviennent en haut.

![Les quatre menus de gauche au choix](images/img-menu-gauche.webp)

Sauf dans **Complet**, des rubriques qui se ressemblent n’en font plus qu’une, et vous choisissez l’affichage en haut de la page :

| Rubrique | Affichages |
| --- | --- |
| **Réunions**, dans **Portefeuille** | **Réunions** ou **Enregistrements** |
| **Changements**, dans un projet | **À décider et effets** (le suivi des changements) ou **Liste complète** |
| **Livrables**, dans un projet | **À valider et à produire** (le suivi des livrables) ou **Liste complète** |
| **Charge**, dans un projet | **Charge** ou **Lissage** |

Pour **Changements** et **Livrables**, cela vaut quand la méthode du projet a une liste nommée **Changements** ou **Livrables** qui montre tout. Une liste d’un autre nom, comme **Carnet de produit**, garde sa rubrique.

Un point bleu à côté d’une rubrique signale une fonction de la dernière version. Posez la souris sur la ligne pour lire son nom. Le point part quand vous ouvrez cette rubrique. La case sous **Fonctions nouvelles**, dans **Apparence**, le coupe.

La plupart des images de ce guide montrent le menu **Complet**. Le [Départ rapide](00-depart-rapide.md) montre **Groupes à ouvrir**. Avec **Groupes à ouvrir**, une rubrique que vous ne voyez pas est dans un groupe fermé. **Rechercher ou demander** l’ouvre aussi.

**À savoir :** votre choix reste sur ce poste. Un éditeur déjà ouvert et un formulaire déjà enregistré gardent leur présentation.

### Revenir à la page précédente

Dès la deuxième page ouverte, deux flèches paraissent à côté du bouton **Menu**. Cliquez **Page précédente** pour revenir d’où vous venez,
**Page suivante** pour repartir. Un projet revient sur la rubrique que vous regardiez. Si elle n’existe plus, le retour passe à la page d’avant.

Au clavier : **Alt + ←** et **Alt + →**. Les boutons de côté de la souris servent aussi. Sur une carte ou une date, ces touches la déplacent.

### Raccourcis clavier

| Touches | Effet |
| --- | --- |
| Ctrl + K | Rechercher, aller à un écran ou demander à l’assistant |
| Ctrl + N | Créer avec le bouton de l’écran : un projet, une action, une réunion, un document… |
| Ctrl + Alt + T | Ajouter une tâche, même depuis un autre logiciel ([chapitre 21](21-ma-journee-rappels.md#ajouter-une-tâche-depuis-un-autre-logiciel)) |
| Ctrl + S | Enregistrer la saisie en cours, mais jamais une décision, un visa (l’avis d’un relecteur) ou un vote |
| Ctrl + 1 à 5 | Ouvrir **Ma journée**, **Portefeuille**, **Projet**, **Studio** ou **Paramètres** |
| Ctrl + Maj + 1 à 8 | Dans un projet, ouvrir un des huit volets, dans l’ordre du menu |
| Alt + ← ou → | Revenir à la page précédente, ou aller à la suivante |
| Ctrl + / | Voir et chercher tous les raccourcis, sans quitter l’écran |
| Ctrl + Z | Annuler le dernier geste |
| Maj + F10 | Dans un texte : couper, copier, coller, ou corriger un mot |
| F8 | Aller au dernier message affiché |
| Échap | Fermer la fenêtre ou le menu ouvert |

**À savoir :** sur un clavier français, **Ctrl + /** se fait avec **Ctrl + Maj + :** ou avec la touche **/** du pavé numérique.

## Chercher partout

**Rechercher ou demander** trouve un écran, un geste ou un contenu dans tous vos projets. Cliquez ce bouton, ou faites **Ctrl + K**.

1. Écrivez ce que vous voulez **faire** ou ce que vous **cherchez**, en deux lettres au moins.
2. Cliquez la ligne voulue. Au clavier, choisissez-la avec les flèches **↑** et **↓**, puis appuyez sur **Entrée**.

**Échap** ferme la fenêtre. Pendant que vous écrivez un commentaire ou un texte long, utilisez le bouton plutôt que **Ctrl + K**.

### Ce que la fenêtre propose

- **Aller à** : les écrans et les gestes qui répondent à vos mots, six au plus, sans compter ceux de la page ouverte. Chaque ligne dit où elle mène.
  Si rien ne répond à tous vos mots, la fenêtre propose les gestes les plus proches et le dit.
  Si une rubrique manque dans le projet ouvert, elle propose de l’ajouter.
  Ouvrez d’abord un projet pour y trouver ses gestes, comme « ajouter une tâche » ou « budget ».
  Les gestes de la page ouverte passent devant, avec la mention **Sur cette page** : écrivez « exporter », « imprimer » ou « filtrer ».
- **Aide** : les fiches pas à pas, sous la forme « Aide : … ».
- **Rechercher dans le guide** : vos mots, cherchés dans le guide de l’Aide.
- **Demander à l’assistant** : ce choix paraît quand un service d’IA est branché. Vous relisez votre question avant de l’envoyer.
- **Les contenus trouvés**, rangés par famille. Un élément montre son statut, sa date, son responsable et ce qui le bloque.

![Recherche « budget » : un geste, un écran, l’aide, puis les éléments](images/img-recherche.webp)

### Ce qui est cherché

| Famille | Ce qui est lu |
|---|---|
| **Projets** | Le nom, le code, la description et les textes de la fiche |
| **Éléments** | Le titre, la référence, la description, le responsable et les autres champs de texte |
| **Réunions** | Le titre, la référence, le type, les participants, l’ordre du jour et les notes générales |
| **Dit en réunion** | Le texte parlé des enregistrements, avec le nom de la personne qui parle s’il est connu |
| **Fournisseurs** | Le nom et ses autres écritures, la personne à joindre, le téléphone, le courriel, l’adresse et les notes |
| **Salles et matériel** | Le nom, le lieu et les notes |
| **Réservations** | Le motif écrit en réservant |
| **Déroulés** | Le nom, les notes, les étapes, leurs consignes et leur responsable |
| **Formulaires** | Le nom, le texte d’accueil et les questions |
| **Sondages** | Le titre, le texte d’accueil et les questions, jamais les réponses |
| **Vos rappels** | Le texte de vos propres rappels |
| **Modèles de projet** | Le nom, la méthode, la description et les éléments posés |
| **Commentaires** | Le texte du commentaire |
| **Cases à cocher** | Le texte de chaque case, cochée ou non |
| **Documents** | Le texte de chaque version, pas seulement de la dernière |
| **Pièces jointes** | Le nom, puis le texte du fichier peu après l’ouverture de l’Espace de travail |

Un élément est tout ce qui a une fiche : une action, une décision, un risque, un marché.

**À savoir :**

- Tous les mots tapés doivent se trouver. Les accents et les majuscules ne comptent pas, et un morceau de mot suffit.
- Un document trouvé montre sa version et ses visas, par exemple « Version 1 · 1 visa sur 1 ».
- Un clic sur un commentaire, une case ou une pièce jointe ouvre l’élément ou la réunion où il se trouve.
- Un clic sur une ligne **Dit en réunion** ouvre la réunion sur le passage trouvé.
- Un clic sur une réservation ouvre le calendrier des salles à sa date. Si elle se répète, une seule ligne montre la prochaine date.
- En équipe, le motif d’une réservation faite pour un projet que vous n’avez pas ne se cherche pas.
- Le téléphone et le courriel d’un fournisseur se lisent sur sa ligne. Un clic ouvre sa fiche.
- Un clic sur une salle ou un matériel montre ses réservations de la semaine.
- Le texte d’un PDF scanné ou d’une photo de document se cherche aussi. Project OS le reconnaît sur votre ordinateur, peu à peu, pendant que
  vous travaillez : comptez une seconde par page. Il lit le français imprimé, 30 pages au plus par fichier, et peut se tromper sur un mot.
- Un enregistrement se retrouve par ce qui s’y dit, une fois transcrit, pas par son nom. Les étiquettes ne sont pas cherchées.
- Les demandes reçues se cherchent dans **Portefeuille**, rubrique **Demandes**.

### Filtrer et trier

Quatre listes, sous le champ, gardent un **type**, un **statut**, un **responsable** ou une **échéance**. Elles se combinent, et
fonctionnent même sans taper un mot.

- Les statuts proposés sont **À faire ou en cours**, **Bloqué**, **En retard** et **Terminé**.
- Le responsable peut être **Moi**, **Sans responsable** ou une personne.
- **Plus de critères**, après les résultats, ajoute **Projet** et **Sans les mots**.
- **Ordre des résultats**, au même endroit, range par utilité, date, projet, titre ou échéance.
- Au même endroit, cochez **Chercher aussi dans les éléments archivés et les projets clôturés** ou **Chercher aussi dans la corbeille**.
  Ouvrir un tel résultat ne le restaure pas. Une salle ou un matériel retiré de la liste se cherche avec les éléments archivés.
- **Tout effacer** retire tous les critères. **Voir la suite**, en bas, montre les résultats suivants.

**À savoir :** dès qu’une des quatre listes est réglée, ou qu’un mot est écarté, seuls des éléments et des réunions sont montrés.

### Garder une recherche

1. Tapez vos mots et choisissez vos critères.
2. Cliquez **Enregistrer cette recherche**, donnez-lui un nom, puis cliquez **Enregistrer**.
3. Retrouvez-la sous **Mes recherches**, dès l’ouverture de la fenêtre.

Quatre **Recherches prêtes** sont déjà là : **Ce qui est bloqué**, **Mes éléments en retard**, **À faire dans les 7 jours** et
**Ouverts sans responsable**.

**À savoir :**

- Vous pouvez renommer ou supprimer vos recherches. Un Espace de travail en garde 40 au plus.
- Une recherche que vous n’enregistrez pas n’est pas gardée.
- **Moi** désigne toujours la personne qui utilise l’application.
- Si vous avez une saisie non enregistrée, terminez-la ou annulez-la avant d’ouvrir un résultat.

## Créer un premier projet

1. Dans **Portefeuille**, ouvrez **Projets**, puis cliquez **Nouveau projet**. Pour le tout premier, **Mon travail** propose aussi
   **Créer mon premier projet**.
2. Sous **Quel est votre projet ?**, choisissez ce qui lui ressemble. **Autre projet** est déjà choisi.
3. Cliquez **Continuer**, puis écrivez le **Nom du projet**. Avec **Autre projet**, lui seul est obligatoire.
4. Si la méthode les propose, indiquez le responsable et la date de fin.
5. Cliquez **Créer le projet**.

Le projet s’ouvre sur son **Tableau de bord**. Un cadre **Commencez par** propose trois gestes : ajouter un
élément, planifier une réunion, compléter la fiche du projet. Un geste fait est coché, et le cadre dit alors ce qu’**il reste à** faire. **Masquer** ferme le cadre.

Pour regarder avant de commencer, cliquez **Ouvrir un projet d’exemple** dans **Mon travail**, tant que vous n’avez aucun projet.
Ensuite, il reste dans **Projets**, sous **Autres façons de créer**.
**Effacer l’exemple…**, en haut de ce projet, le retire pour de bon.

Le type choisi donne la méthode : étapes, rubriques et documents déjà en place. Son nom est écrit sous les choix, et **Voir le détail**
montre ce qu’elle contient.

| Type de projet | Méthode utilisée |
|---|---|
| **Achat de matériel** | Achat de matériel |
| **Déploiement** | Déploiement sur plusieurs sites |
| **Travaux** | Travaux et aménagement |
| **Événement** | Événement |
| **Nouvel outil ou nouvelle organisation** | Accompagnement d’un changement |
| **Logiciel ou application** | Agile itératif |
| **Service à mettre en place** | Services et changements (inspirée d’ITIL®) |
| **Autre projet** | Méthode simple, sans étape imposée |

![Nouveau projet : le type de projet se choisit avant la méthode](images/img-nouveau-projet.webp)

**À savoir :**

- Vos [modèles de projet](04-projets-vues.md#partir-dun-modèle-de-projet) paraissent sous leur type : choisissez-en un pour partir de ses tâches.
- **Choisir une autre méthode**, replié, montre toutes les méthodes : par phases, vierge, tableau libre, celles prêtes à l’emploi et
  vos copies. Le bouton devient **Ajouter la méthode et continuer** quand elle n’est pas encore dans l’Espace de travail.
- Vous pouvez aussi copier et adapter une méthode ([chapitre 3](03-methodes-studio.md)).
- **Compléter le cadrage maintenant (facultatif)** contient la **Description**, l’objectif et le contexte. Vous pouvez les remplir plus tard
  dans la **Fiche projet**.
- **Paramètres avancés** contient le **Code du projet** et la **Version de la méthode**.
- **Autres façons de créer**, dans la rubrique **Projets**, propose un tableau seul, un modèle, la copie d’un projet, le dossier
  d’un projet ou l’import d’un fichier Excel ou MS Project ([chapitre 10](10-import.md)).
- Le projet garde la même version de sa méthode tant que vous n’acceptez pas un changement de version.

La suite : [projets, actions et vues](04-projets-vues.md).
