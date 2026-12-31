/**
 * Aide › « Comment faire… » (audit du 21/12/2026, NOV-02) : fiches courtes sur les tâches de base et le travail à plusieurs,
 * dans les mots de la personne. Une seule source pour l'Aide (onglet « Comment faire… ») et pour « Rechercher ou demander » (Ctrl + K), où
 * chaque fiche est proposée « Aide : … ». Données seules : aucun appel, aucune règle métier.
 *
 * `entry` : rubrique du menu où mène « Y aller » (clé du menu ; absente : pas de bouton). `from` : rubriques du menu d'où
 * l'ouverture de l'Aide montre d'emblée cette fiche. `words` : mots que la personne peut écrire pour la trouver (sans
 * accents ni majuscules, au singulier).
 */
export interface HowTo {
  id: string;
  title: string;
  steps: readonly string[];
  words: string;
  /** Phrases qui la mettent en tête de la recherche (UXE-25). */
  asked?: string;
  entry?: string;
  from?: readonly string[];
}

export const PASSWORD_FORGOTTEN_TEXT =
  'Personne ne peut retrouver ce mot de passe : ni l’application, ni le service informatique. Si vous avez imprimé la clé de secours de cet Espace de travail, elle le rouvre et vous choisissez un nouveau mot de passe. Vérifiez les majuscules et la langue du clavier. Vous pouvez aussi restaurer une sauvegarde, avec son mot de passe ou la clé de secours : vous retrouverez vos projets tels qu’ils étaient ce jour-là.';

export const HOW_TO: readonly HowTo[] = [
  {
    id: 'creer-projet',
    title: 'Créer un projet',
    words: 'creer nouveau projet demarrer lancer commencer premier',
    entry: 'shell:projects',
    from: ['shell:projects', 'shell:my-work'],
    steps: [
      'Dans la partie « Portefeuille », rubrique « Projets », cliquez « Nouveau projet ». Dans un Espace de travail tout neuf, « Créer mon premier projet » fait la même chose.',
      'Choisissez ce qui ressemble à votre projet : « Autre projet » convient pour commencer. « Voir le détail » dit ce que contient la méthode proposée. Cliquez « Continuer ».',
      'Donnez un nom au projet. Les autres champs sont facultatifs, sauf ceux que la méthode marque comme obligatoires.',
      'Cliquez « Créer le projet » : le projet s’ouvre.',
      'Le reste du cadrage (objectifs, contexte…) se complète quand vous voulez, dans le volet « Fiche projet » du projet.',
    ],
  },
  {
    id: 'ajouter-tache',
    title: 'Ajouter une tâche (une action)',
    words: 'tache action ajouter creer nouvelle faire travail todo',
    entry: 'shell:projects',
    steps: [
      'Ouvrez le projet, puis le volet « Tâches » dans le menu de gauche.',
      'Dans la rubrique « Actions », cliquez « + Action ».',
      'Écrivez un titre, choisissez le responsable (« Moi » est en tête de la liste) et l’échéance.',
      'Cliquez « Créer ». Tant que le titre est vide, « Créer » reste grisé.',
      'L’action se retrouve aussi dans les autres vues du projet, comme le Kanban et le planning.',
    ],
  },
  {
    id: 'changer-date',
    title: 'Changer la date d’une tâche',
    words: 'date tache action echeance delai changer decaler reporter repousser avancer planning calendrier',
    entry: 'all-tasks',
    steps: [
      'Cliquez la tâche pour ouvrir sa fiche, puis changez « Échéance » : la fiche s’enregistre toute seule.',
      'Dans le Calendrier ou dans le « Gantt » d’un projet, glissez la tâche vers une autre date.',
      'Si d’autres tâches attendent celle-ci, « Recalculer le planning… », dans le « Gantt », propose leurs nouvelles dates. Rien ne change sans votre accord.',
    ],
  },
  {
    id: 'joindre-fichier',
    title: 'Joindre un fichier à une tâche',
    words: 'joindre fichier piece jointe document ajouter attacher photo pdf tache fiche',
    entry: 'shell:projects',
    steps: [
      'Ouvrez la fiche de la tâche, puis cliquez « Pièces jointes », en haut.',
      'Cliquez « Ajouter un fichier… » et choisissez le fichier. Vous pouvez aussi le glisser sur la fiche.',
      'Project OS en garde une copie. Le fichier d’origine ne change pas.',
    ],
  },
  {
    id: 'temps-passe',
    title: 'Noter le temps passé',
    words: 'temps passe heure jour noter saisir ajouter pointer feuille minuteur mes',
    entry: 'shell:projects',
    steps: [
      'Ouvrez la fiche d’une tâche, partie « Temps passé ». « Démarrer le minuteur » compte pour vous, « Ajouter un temps » écrit une durée.',
      'Pour toute une semaine, ouvrez le projet, volet « Tâches », rubrique « Temps », au besoin sous « Voir … de plus ».',
      'Si la rubrique manque, cliquez « Ajouter une rubrique… », sous le menu du projet, et cochez « Temps et charge ».',
    ],
  },
  {
    id: 'cloturer-projet',
    title: 'Clôturer, archiver ou supprimer un projet',
    words: 'cloturer clore fermer terminer finir archiver supprimer effacer projet bilan',
    entry: 'shell:projects',
    steps: [
      'Ouvrez le projet, volet « Fiche projet », puis cliquez « Clôture », en haut.',
      'Cliquez « Clôturer le projet… » et donnez la décision. Le projet se lit encore, mais ne se modifie plus.',
      'Une fois le projet clôturé, « Archiver » paraît au même endroit : il le retire des listes courantes.',
      'Pour le supprimer, cliquez « Suppression », à côté de « Aller à », en haut de la « Fiche projet », puis « Supprimer le projet… ».',
    ],
  },
  {
    id: 'preparer-reunion',
    title: 'Préparer une réunion',
    words: 'reunion preparer planifier convoquer comite copil ordre jour invitation',
    entry: 'shell:meetings',
    from: ['shell:meetings'],
    steps: [
      'Ouvrez le projet, volet « Réunions et communication », rubrique « Réunions », puis « Planifier une réunion ».',
      'Donnez un objet (par exemple « Comité de suivi ») et une date ; les heures, la modalité et le lien d’accès sont facultatifs.',
      'Cliquez « Planifier » : la réunion s’ouvre.',
      'Ajoutez l’ordre du jour et les participants avant la séance.',
      'Une invitation reçue d’un partenaire (fichier .ics enregistré depuis votre messagerie) se reprend avec « Importer une invitation (.ics)… ».',
    ],
  },
  {
    id: 'compte-rendu',
    title: 'Faire le compte rendu d’une réunion',
    words: 'compte rendu reunion proces verbal pv relever note seance publier',
    entry: 'shell:meetings',
    steps: [
      'Ouvrez la réunion : depuis la rubrique « Réunions » du projet, ou depuis « Réunions » dans la partie « Portefeuille ».',
      'Pendant ou après la séance, notez les décisions et les actions. Puis, en haut de la réunion, cliquez « Fiche et statut », puis « Tenue ».',
      'Le brouillon se prépare alors tout seul, dans l’onglet « Compte rendu ». Pour l’avoir plus tôt : « Commencer le compte rendu ».',
      'Relisez-le, corrigez-le, puis « Enregistrer les corrections ».',
      '« Valider le compte rendu » le fige : il peut ensuite être exporté ou envoyé par courriel.',
    ],
  },
  {
    id: 'note-cadrage',
    title: 'Rédiger la note de cadrage',
    words: 'note cadrage livrable document rediger generer word contexte besoin objectif perimetre',
    entry: 'shell:projects',
    steps: [
      'Ouvrez le projet, volet « Documents », rubrique « Documents ».',
      'Cliquez « Ajouter », puis « Créer un livrable (note de cadrage…) » : les documents proposés s’affichent, « Note de cadrage » en fait partie.',
      'Cliquez « Créer ce livrable » : le document est préparé avec les informations déjà saisies dans le projet ; une information absente est signalée, jamais inventée. Si l’application dit que des rubriques de la fiche projet sont vides, choisissez « Remplir la fiche projet » ou « Générer quand même ».',
      'Cliquez « Modifier dans Project OS » pour compléter le document, puis « Enregistrer comme version ».',
      'Si la rubrique « Documents » n’existe pas, la méthode du projet ne prévoit pas de documents.',
    ],
  },
  {
    id: 'budget',
    title: 'Suivre le budget d’un projet',
    words: 'budget cout depense montant argent euro enveloppe ligne achat commande facture',
    entry: 'shell:projects',
    steps: [
      'Ouvrez le projet, volet « Budget et achats », rubrique « Budget ».',
      'Cliquez « + Ligne budgétaire » : ce qu’elle paie, sa catégorie, les montants prévu, commandé et payé.',
      'La rubrique fait les totaux, montre les écarts et prévient d’un dépassement.',
      'Les marchés, devis et commandes se suivent dans la rubrique voisine, quand la méthode la prévoit.',
      'Si le volet « Budget et achats » n’existe pas, la méthode du projet ne prévoit pas de budget.',
    ],
  },
  {
    id: 'sauvegarde',
    title: 'Faire une copie de sécurité (sauvegarde)',
    words: 'sauvegarde sauvegarder copie securite backup perdre cle usb disque restaurer',
    entry: 'backup',
    from: ['backup'],
    steps: [
      'Dans la partie « Paramètres », ouvrez « Sauvegarde et restauration ».',
      'Dans la carte « Sauvegarder cet Espace de travail », choisissez un mot de passe pour la sauvegarde et saisissez-le deux fois.',
      'Cliquez « Créer une sauvegarde… », puis choisissez où la ranger, hors du dossier de l’Espace de travail (clé USB, disque réseau…).',
      'L’application vérifie la copie aussitôt : « Sauvegarde créée et vérifiée ».',
      'Notez ce mot de passe en lieu sûr : sans lui ni clé de secours imprimée, la sauvegarde ne peut pas être relue. Une sauvegarde régulière se règle sous « Autres gestes ».',
    ],
  },
  {
    id: 'rouvrir',
    title: 'Rouvrir son Espace de travail',
    words: 'rouvrir ouvrir espace lancer demarrage retrouver poste changer',
    steps: [
      'Au lancement, Project OS rouvre le dernier Espace de travail utilisé. Si la liste « Mes Espaces de travail » s’affiche, cliquez sur le vôtre.',
      'Si le mot de passe de l’Espace de travail est demandé, saisissez-le. Cochez « Se souvenir sur ce poste » pour ne plus le saisir sur ce PC (seulement sur un poste qui n’est qu’à vous).',
      'Pour en ouvrir un autre pendant que le mot de passe est demandé, dépliez « Ouvrir un autre Espace de travail ou en créer un » : la liste est dessous.',
      'Un Espace de travail absent de la liste s’ouvre sous ce même lien, avec « Choisir le dossier d’un Espace de travail… ».',
      'Sur un nouveau poste, avec votre fichier de sauvegarde : « Restaurer une sauvegarde… ».',
      'Pour passer d’un Espace de travail à un autre, cliquez « Changer », à côté du nom de l’Espace de travail, en bas du menu de gauche.',
    ],
  },
  {
    id: 'mot-de-passe-oublie',
    title: 'J’ai oublié le mot de passe de l’Espace de travail',
    words: 'mot passe oublie perdu oubli retrouver deverrouiller code cle secours feuille imprimer',
    steps: [
      PASSWORD_FORGOTTEN_TEXT,
      'Avec la feuille : ouvrez l’Espace de travail, cliquez « Mot de passe oublié ? », puis « J’ai ma clé de secours », et recopiez les mots dans l’ordre.',
      'Ordinateur perdu : « Restaurer une sauvegarde… », choisissez le fichier, puis « Mot de passe oublié ? » et « J’ai ma clé de secours ». La feuille ouvre les sauvegardes faites après sa création.',
      'Si la case « Se souvenir sur ce poste » avait été cochée, l’Espace de travail s’ouvre sans mot de passe sur ce poste-là.',
      'Pour ne pas en arriver là : notez le mot de passe en lieu sûr, et créez une clé de secours dans Paramètres, « Protection et mots de passe ».',
      'Faites aussi des sauvegardes régulières (voir « Faire une copie de sécurité ») : la clé de secours ne les remplace pas.',
    ],
  },
  {
    id: 'creer-equipe',
    title: 'Créer une équipe et inviter une personne',
    words: 'equipe creer inviter invitation collegue plusieurs partager code membre ensemble dossier',
    entry: 'team',
    from: ['team'],
    steps: [
      'Préparez un dossier vide que tous vos ordinateurs peuvent ouvrir et modifier, par exemple sur un lecteur réseau.',
      'Dans la partie « Portefeuille », groupe « Personnes et moyens », ouvrez « Équipe », puis cliquez « Créer une équipe… ». Choisissez ce dossier.',
      'Cliquez « Inviter une personne… », choisissez-la, puis « Obtenir le code ». Donnez-lui le code de vive voix ou par message, jamais dans le dossier.',
      'Laissez Project OS ouvert : sa demande arrive sur cette page, sur cet ordinateur seulement, avec trois mots. Appelez-la : si elle voit les mêmes mots, cliquez « Faire entrer… ».',
      'Dans « Projets partagés », cliquez « Partager un projet… » et dites ce que cette personne peut faire. Sans cela, elle ne voit aucun projet.',
    ],
  },
  {
    id: 'rejoindre-equipe',
    title: 'Rejoindre une équipe avec un code',
    words: 'equipe rejoindre entrer code recu invitation invite collegue plusieurs mots',
    entry: 'team',
    steps: [
      'Dans la partie « Portefeuille », groupe « Personnes et moyens », ouvrez « Équipe », puis cliquez « J’ai reçu un code… ».',
      'Collez le code. Puis choisissez le dossier que l’on vous a indiqué, ou collez l’adresse du serveur.',
      'Cliquez « Demander à entrer » et gardez cet écran ouvert. Trois mots s’affichent si Project OS est ouvert chez la personne qui vous invite, sur l’ordinateur où elle a créé le code.',
      'Au téléphone, vérifiez que la personne qui vous invite voit les mêmes mots. Elle vous fait entrer.',
      'Les projets que l’on vous ouvre arrivent tout seuls dans « Projets partagés », et dans « Projets ».',
    ],
  },
  {
    id: 'toutes-taches',
    title: 'Voir les tâches de tous les projets',
    words: 'tache toute tous projet ensemble commun liste trier kanban calendrier planning vue globale',
    entry: 'all-tasks',
    from: ['all-tasks'],
    steps: [
      'Dans la partie « Portefeuille », ouvrez « Toutes les tâches ». En haut à droite, choisissez « Liste », « Kanban », « Calendrier » ou « Planning ».',
      'Filtrez par projet, par responsable ou par échéance. Dans le Kanban, « Ranger par projet » fait un tableau pour chaque projet.',
      'Dans la Liste, cliquez un titre de colonne pour trier, ou une case pour la corriger.',
      'Dans le Kanban, glissez une carte vers une autre colonne : son statut change aussi dans son projet. Dans le Calendrier, glisser change la date.',
      'Cliquez un élément pour ouvrir sa fiche. En la fermant, vous revenez ici.',
    ],
  },
  {
    id: 'tous-risques',
    title: 'Voir les risques de tous les projets',
    words: 'risque probleme opportunite incident toute tous projet ensemble commun vue globale niveau critique',
    entry: 'all-risks',
    from: ['all-risks'],
    steps: [
      'Dans la partie « Portefeuille », groupe « Suivi commun », ouvrez « Risques et problèmes ». Le niveau le plus haut est en premier.',
      'Filtrez par nature, par projet, par responsable ou par échéance. Cochez « Montrer les terminés » pour tout voir.',
      'Cliquez une ligne pour ouvrir sa fiche. En la fermant, vous revenez ici.',
      '« Exporter… » écrit ce que la page montre, en PDF ou en Excel.',
    ],
  },
  {
    id: 'fournisseurs-communs',
    title: 'Garder les coordonnées d’un fournisseur pour tous les projets',
    words: 'fournisseur prestataire annuaire contact telephone courriel mail adresse marche contrat commun tous projet montant alerte',
    entry: 'suppliers',
    from: ['suppliers'],
    steps: [
      'Dans la partie « Portefeuille », groupe « Suivi commun », ouvrez « Fournisseurs et marchés », puis l’onglet « Fournisseurs ».',
      'Les fournisseurs de vos projets sont proposés en haut : cliquez « Ajouter », ou « Tout ajouter ». Pour un nouveau : « Ajouter un fournisseur… ».',
      'Cliquez un nom pour écrire son téléphone et son courriel. Chaque projet qui a un fournisseur de ce nom les montre dans sa fiche.',
      'Dans un projet, la rubrique « Marchés et achats » a un bouton « Choisir dans l’annuaire… ».',
      'L’onglet « Marchés » réunit les marchés et les montants de tous les projets. L’onglet « Alertes » dit ce qui est à vérifier.',
    ],
  },
  {
    id: 'creer-modele',
    title: 'Créer un modèle Word, Excel, PowerPoint ou de message',
    words: 'modele template word excel powerpoint mail message courriel document creer ecrire studio',
    entry: 'studio-home',
    from: ['studio-home', 'documents'],
    steps: [
      'Dans la partie « Studio », ouvrez « Modèles », puis cliquez ce que vous voulez créer.',
      'Donnez un nom, choisissez un point de départ, puis cliquez « Créer et écrire ».',
      'Pour une donnée du projet, cliquez à l’endroit voulu, puis sur la donnée, à gauche. Dans un message, elle est à droite.',
      'Cliquez « Publier » : le modèle est proposé dans les projets. Un modèle de message l’est dès qu’il est enregistré.',
    ],
  },
  {
    id: 'ranger-modeles',
    title: 'Retrouver, copier, exporter ou importer un modèle',
    words: 'modele chercher retrouver ranger renommer dupliquer copier version precedente ancienne revenir exporter importer fichier archiver restaurer studio',
    entry: 'studio-home',
    from: ['studio-home'],
    steps: [
      'Dans la partie « Studio », ouvrez « Modèles » : tous vos modèles sont dans une seule liste. Cherchez un mot, ou cliquez une sorte.',
      'Le menu « … » d’un modèle permet de le renommer, de le dupliquer ou de l’archiver.',
      '« Versions précédentes… » montre ce qu’il contenait avant, et permet d’y revenir. Pour Word, Excel et PowerPoint, les versions sont dans la fiche.',
      '« Exporter… », dans ce même menu, écrit un fichier. Pour un modèle Word, Excel ou PowerPoint : dans sa fiche, « Versions et fichiers », puis « Récupérer le fichier… ». Sur un autre ordinateur, « Importer un modèle… » le relit et vous le montre avant de le garder.',
    ],
  },
  {
    id: 'modele-schema',
    title: 'Préparer un modèle de carte d’idées, de procédure ou de tableau blanc',
    words: 'modele schema carte idees mentale procedure tableau blanc diagramme logigramme dessin studio reutiliser',
    entry: 'studio-home',
    from: ['diagram-templates'],
    steps: [
      'Dans la partie « Studio », ouvrez « Modèles », cliquez « Schéma », puis la sorte voulue.',
      'Donnez un nom, cliquez « Créer et dessiner », dessinez, puis cliquez « Enregistrer ».',
      'Dans un projet, créez un schéma de la même sorte : votre modèle est dans « Point de départ ».',
      'Un schéma de projet devient aussi un modèle, avec « Garder comme modèle… ».',
    ],
  },
  {
    id: 'charte',
    title: 'Donner la même allure à tous mes documents (charte, logo, couleurs)',
    words: 'charte graphique logo couleur police entete pied page identite visuelle apparence documents pdf modele',
    entry: 'charter',
    from: ['charter', 'studio-home'],
    steps: [
      'Dans la partie « Studio », ouvrez « Charte ».',
      'Choisissez les couleurs, les polices et le logo : l’aperçu, à droite, change en même temps.',
      'Écrivez l’en-tête et le pied de page, puis cliquez « Enregistrer la charte ».',
      'Vos nouveaux modèles, vos PDF et vos diaporamas la prennent. Pour un modèle déjà écrit : « Modifier dans Project OS », puis « Appliquer la charte ».',
    ],
  },
  {
    id: 'modele-projet',
    title: 'Préparer un modèle de projet et s’en servir',
    words: 'modele projet type reutiliser taches durees dates enchainement role planning studio repartir copier',
    entry: 'studio-home',
    from: ['project-templates'],
    steps: [
      'Dans la partie « Studio », ouvrez « Modèles », cliquez « Projet », puis choisissez un projet ou une méthode comme point de départ.',
      'Nommez les rôles, puis ajoutez les éléments : leur jour, leur durée, ce qu’ils attendent, où ils se rangent et qui les tient.',
      'Cliquez « Enregistrer », puis « Retour aux modèles ».',
      'Dans le menu « … » du modèle, cliquez « Créer un projet… » : donnez la date de début et la personne de chaque rôle.',
    ],
  },
  {
    id: 'autre-modele',
    title: 'Préparer un modèle de page, de rapport, de sondage ou de tâche',
    words: 'modele reutiliser page rapport sondage questionnaire tache sous-taches copier studio autre projet garder',
    entry: 'studio-home',
    from: ['work-templates'],
    steps: [
      'Dans la partie « Studio », ouvrez « Modèles », puis cliquez « Page », « Rapport », « Sondage » ou « Tâche ».',
      'Donnez un nom et un point de départ, écrivez, puis cliquez « Enregistrer ».',
      'Vous pouvez aussi partir de l’existant : « Garder comme modèle… » dans une page, un rapport ou un sondage. Dans une tâche : « Plus d’options », puis « Garder pour tous les projets… ».',
      'Pour vous en servir, créez une page, un rapport ou un sondage : vos modèles sont proposés. Pour une tâche, cliquez « Autre élément… », puis « Depuis un modèle… ».',
    ],
  },
  {
    id: 'estimer-charge',
    title: 'Estimer la charge d’une tâche avec un abaque',
    words: 'abaque estimer estimation charge taille complexite chiffrer chiffrage jour heure duree grille',
    entry: 'studio-home',
    from: ['work-templates'],
    steps: [
      'Un abaque est une grille : une charge par taille et par complexité. Dans la partie « Studio », ouvrez « Modèles », puis cliquez « Abaque ».',
      'Donnez un nom, remplissez les cases avec vos chiffres, puis cliquez « Enregistrer ».',
      'Dans la fiche d’une tâche, sous la charge, cliquez « Estimer avec un abaque… ».',
      'Cliquez la case qui décrit le travail, dites combien de fois, puis cliquez « Reprendre cette charge ».',
    ],
  },
  {
    id: 'corbeille',
    title: 'Retrouver un élément supprimé (corbeille)',
    words: 'corbeille supprime efface restaurer recuperer annuler perdu',
    entry: 'shell:projects',
    steps: [
      'Un élément supprimé n’est pas effacé : il est rangé dans la rubrique « Éléments supprimés » du projet, volet « Fiche projet ».',
      'Cliquez « Restaurer » sur sa ligne : il revient à sa place, avec ses valeurs et ses pièces jointes.',
      '« Ce projet » et « Tous les projets » choisissent la liste montrée.',
      'Rien ne s’efface tout seul. « Vider la corbeille » efface pour de bon : à n’utiliser qu’en connaissance de cause.',
    ],
  },
  {
    id: 'changer-nom',
    title: 'Changer son nom',
    words: 'nom changer modifier prenom auteur profil moi identite',
    steps: [
      'En bas du menu de gauche, cliquez « Modifier », à côté de votre nom.',
      'Écrivez votre prénom et votre nom, puis « Enregistrer ».',
      'Le nouveau nom vaut pour les prochaines modifications ; l’historique déjà écrit n’est pas changé.',
      'Après votre premier partage de projet par fichier, le nom est confirmé : il ne se change plus qu’une fois, dans la rubrique « Partage de projets ».',
    ],
  },
  {
    id: 'imprimer',
    title: 'Imprimer un état',
    words: 'imprimer impression etat rapport pdf exporter papier tableau bord synthese',
    entry: 'shell:projects',
    steps: [
      'Tableau de bord d’un projet ou Portefeuille : « Imprimer » ouvre la boîte d’impression de Windows.',
      'Pour un fichier à joindre ou à imprimer plus tard, « Exporter… » enregistre le tableau de bord en PDF ou en Excel.',
      'Un tableau Kanban s’imprime en colonnes avec « Imprimer en colonnes… ».',
    ],
  },
  {
    id: 'me-rappeler',
    title: 'Me faire rappeler quelque chose',
    words: 'rappel rappeler rappelle alerte alarme prevenir notification oublier echeance memo',
    steps: [
      'Sur un élément : ouvrez sa fiche, puis « Me le rappeler ». Choisissez un moment proposé, ou « Choisir la date et l’heure… ».',
      'Sans élément : cliquez « Rappels », puis « Nouveau rappel ».',
      'Pour choisir quand Project OS vous prévient : « Rappels », puis « Réglages ».',
      'Le moment venu, le rappel s’affiche si l’Espace de travail est ouvert. Sinon, il attend dans « Rappels ».',
      'Il disparaît avec « Fait », ou revient au moment choisi avec « Plus tard ».',
    ],
  },
  {
    id: 'automatiser',
    title: 'Automatiser un geste répété',
    words: 'automatisme automatiser automatique automatisation regle declencher modele repeter',
    entry: 'shell:projects',
    steps: [
      'Ouvrez le projet, volet « Fiche projet », rubrique « Automatismes », au besoin sous « Voir … de plus ».',
      'Choisissez une phrase sous « Modèles prêts », ou cliquez « + Automatisme ».',
      'Dites quand il agit et ce qu’il fait, puis enregistrez.',
      'Chaque passage est écrit dans la rubrique et dans l’historique de l’élément. Annuler votre geste défait aussi ce que l’automatisme avait fait.',
      '« Mettre les automatismes en pause » les arrête tous dans ce projet.',
    ],
  },
  {
    id: 'annuler',
    title: 'Annuler un geste',
    words: 'annuler defaire revenir arriere erreur trompe retablir ctrl z',
    asked: 'annuler',
    steps: [
      'Dans une liste, un calendrier, le Kanban ou le Gantt, Ctrl + Z défait votre dernier geste. L’annonce en bas de l’écran a aussi un bouton « Annuler ».',
      'Dans une fiche, l’historique garde les valeurs d’avant.',
      'Un élément supprimé se retrouve dans la rubrique « Éléments supprimés » du projet, volet « Fiche projet ».',
    ],
  },
  {
    id: 'langue',
    title: 'Changer la langue',
    words: 'langue anglais english francais traduire traduction international',
    asked: 'langue',
    steps: [
      'Project OS est en français. Une autre langue n’est pas proposée pour l’instant.',
      'Pour un enregistrement, la langue parlée se choisit au moment de le transcrire : « Langue de l’enregistrement ».',
      'Vos textes, vos documents et vos modèles s’écrivent dans la langue que vous voulez.',
    ],
  },
  {
    id: 'raccourcis-clavier',
    title: 'Aller plus vite avec le clavier',
    words: 'raccourci clavier touche ctrl vite',
    steps: [
      'Ctrl + / montre tous les raccourcis, depuis n’importe quel écran. Sur un clavier français : Ctrl + Maj + : ou la touche / du pavé numérique.',
      'Ctrl + K cherche partout et mène à un écran ou à un geste.',
      'Ctrl + N crée avec le bouton de l’écran ; Ctrl + S enregistre la saisie en cours.',
      'La même liste est dans l’Aide, onglet « Raccourcis ».',
    ],
  },
];
