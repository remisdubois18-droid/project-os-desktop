# Nouveautés

Ce qui change pour vous d'une version à l'autre de Project OS, la plus récente en premier. Le numéro de la version
installée et sa construction sont rappelés en tête de l'onglet « Nouveautés » de l'aide et dans « Aide > À propos ».

Règle de numérotation : 0.9.N, le dernier nombre augmente à chaque installateur remis à quelqu'un ; 1.0.0 à la première
diffusion. Chaque version remise porte l'étiquette « v0.9.N » dans GitHub.

## 0.9.1 — en préparation

- La Méthode simple est plus simple : dans un projet neuf, le menu ne montre que l'essentiel (Risques, Décisions, Réunions,
  Budget, Documents, Fiche). Parties prenantes, Communications, Sondages, Schémas, Imports et Mises en production restent là :
  cochez « Afficher les outils avancés », en bas du menu du projet. Une rubrique déjà utilisée dans un projet reste toujours visible.
- En Méthode simple, la page « Risques » montre la liste des risques seule, et le Planning la frise avec Début, Fin, Responsable et
  Avancement ; chemin critique, référence, export vers MS Project et recalcul sont sous « Planification avancée ».
- La fiche d'un projet dit simplement « Méthode simple v1.15.0 · à jour ». Un bouton n'apparaît que si une nouvelle version de la
  méthode existe ; les anciennes versions sont sous « Détails et autres versions ». « Enregistrer la fiche » n'apparaît qu'après
  une modification.
- Le Planning ne répète plus « Jours comptés » sur chaque ligne, et la page « Dépendances » dit « Ce que ce projet attend » et
  « Doit être fini avant ».
- Une réunion peut se répéter : dans « Planifier une réunion », choisissez « Se répète » (chaque semaine, toutes les deux
  semaines, chaque mois) et le nombre de séances ou la date de la dernière. Toutes les séances sont créées d'un coup ; chacune
  se modifie seule. « Gérer la série… », sur la page d'une séance, change l'horaire de toutes les séances à venir ou arrête la série.
- Une réunion peut aussi se répéter « Jusqu'à la fermeture du projet » : les séances sont créées jusqu'à la date de fin prévue
  du projet (sa fiche), et toujours au moins trois mois à l'avance. Si la date est repoussée ou dépassée, les séances suivantes
  se créent toutes seules à l'ouverture de l'application ou du projet. La série s'arrête quand le projet est clôturé ou archivé,
  ou d'un geste avec « Arrêter la série… ».
- Nouvelle case « Reprendre les participants et l'ordre du jour d'une séance à la suivante » : ce que vous changez dans une séance
  passe aux séances suivantes qui n'ont pas encore été préparées. La présence n'est jamais recopiée.
- « Gérer la série… » a un bouton « Changer le rythme… » (par exemple de chaque semaine à toutes les deux semaines) : les
  séances à venir sont déplacées aux nouvelles dates en gardant tout ce que vous y avez saisi (participants, ordre du jour,
  notes, pièces jointes). Avant de valider, l'aperçu dit « déplacée du … au … » pour chaque séance, et prévient si une séance
  préparée n'a plus de date ou si deux séances tombent le même jour. Les séances passées ne bougent pas.
- Une invitation de calendrier (.ics) qui se répète devient une série, avec ses séances retirées ou déplacées. Si l'application
  ne sait pas reprendre sa répétition (par exemple « chaque jour »), elle le dit et ne reprend rien.
  Ses heures de début et de fin sont reprises dans « Heure de début » et « Heure de fin », avec le fuseau de l'invitation
  (une réunion à New York reste à 9 h, heure de New York, même au changement d'heure) ; une séance à d'autres heures garde les
  siennes. Une invitation sans heure reste « journée entière ».
- L'agenda exporté peut montrer une réunion qui se répète comme un seul rendez-vous qui se répète, au lieu d'un rendez-vous par
  séance : réglage « Réunions qui se répètent » de la connexion d'agenda.
- Les textes de l'application disent « tâche » pour le travail à faire : « Prochaine tâche » sur le tableau de bord,
  l'échéance qui se répète (« Créer la tâche suivante »), l'assistant de création d'une méthode (« Des tâches »), la page des
  risques, « Proposer une tâche » dans les sondages et les courriels, l'aide et le guide. « Action » reste pour un geste
  (bouton, menu, automatisme) et pour l'action de traitement d'un risque.
- Un seul mot pour le travail à faire : « Tâche ». Dans un projet neuf, le bouton dit « + Tâche » et la liste s'appelle
  « Liste des tâches » (un projet déjà créé garde « Action » tant que vous ne passez pas sa méthode à la nouvelle version).
  « Tâches » s'ouvre toujours sur la liste des tâches, même dans la méthode par phases (les livrables viennent après).
- La fiche d'une nouvelle tâche montre d'abord Responsable, Échéance, Priorité et Début ; l'étape et la description sont
  sous « Plus de détails ». Une personne ajoutée à la liste n'est plus perdue si l'on remplit l'échéance aussitôt après.
- « Mon travail » a un bouton « Ajouter une tâche » : choisissez le projet, la fiche s'ouvre.
- Les méthodes prêtes à l'emploi Étapes contrôlées, Cinq temps, Cycle en V, Services et Hybride disent aussi « Tâche »
  dans leur nouvelle version (un projet existant garde « Action » jusqu'à son changement de version).
- L'en-tête d'un projet dit « 14 éléments dans le projet » : ce nombre compte tout le projet, pas la liste affichée.
- Le bouton bleu de chaque rubrique est toujours au même endroit, en haut à droite à côté du nom du projet, et se lit
  toujours de la même façon : « + Réunion », « + Ligne budgétaire », « + Schéma »… (dans Documents, c’est « Ajouter un document… »).
- Le texte est un peu plus grand et plus régulier : cinq tailles seulement, et plus aucun texte minuscule (pastilles, en-têtes de tableaux, boutons des cartes du Kanban).
- Une action « Bloquée » a désormais une pastille orange, bien distincte de « En cours ».
- « Créer un livrable » : on choisit le livrable dans la liste, puis un seul bouton « Créer ce livrable ».
- Planning en Gantt : une seule ligne d’outils ; l’export vers MS Project, l’enregistrement d’une référence et le
  recalcul sont rangés sous « Autres commandes ».
- Planning en Gantt : quand on change d’échelle (jour, semaine, mois), le diagramme revient toujours sur aujourd’hui ;
  il restait parfois calé tout à droite, aujourd’hui hors de vue.
- « Marquer tenue », « Démarrer l’enregistrement », « Générer le brouillon » et « Publier » (commentaire) deviennent
  des boutons blancs : il ne reste qu’un bouton bleu par page et par fenêtre.
- La fiche d'une tâche est plus courte : en haut, le statut, les commentaires et les pièces jointes ; la liste à cocher,
  le découpage, l'avancement réel, la répétition, la copie, la provenance et l'historique sont rangés sous « Plus d'options ».
  Une fois ouvert, ce bloc reste ouvert pour les fiches suivantes. La fiche d'une réunion ne montre plus le découpage,
  l'avancement réel ni la copie.
- Fiche d'une tâche : quand tout est enregistré, le bas de la fiche n'affiche plus que « Fermer » ; « Annuler » et
  « Enregistrer » apparaissent dès que vous modifiez un champ. Un clic sur un statut l'enregistre aussitôt, comme avant.
  Les boutons de statut sont sur une ligne et « Publier » (commentaire) n'est plus en bleu.
- Fiche d'une tâche : la liste « Parent » ne propose plus que des éléments qui vont avec (une tâche sous une tâche ou un
  livrable), plus les risques, réunions ou décisions.
- Liste des tâches : la pastille du statut s'ouvre d'un clic sur les statuts possibles (À faire, En cours…), sans ouvrir
  la fiche. Un statut impossible est grisé avec sa raison ; « Ouvrir la fiche » reste au bas du petit menu.
- La barre de mise en forme de la description montre de petites icônes (G, I, S, listes, lien) ; leur nom s'affiche au survol.
- Page d’une réunion plus courte : l’onglet « Préparation » ne garde que les participants, l’ordre du jour (les éléments du
  projet à reprendre sont repliés sous « Reprendre depuis le dossier ») et les documents de la réunion ; l’horaire et
  l’accès à la réunion tiennent sur une ligne repliée. Le test du micro, le son d’essai, la notice et l’accord sont dans l’onglet
  « Pendant la réunion » (l’ancien onglet « Tenue »), repliés ; le bloc d’enregistrement et de transcription est replié
  tant que vous ne l’ouvrez pas.
- « Clore la réunion » et « Annuler la réunion » sont dans l’en-tête d’une réunion dès le jour de la réunion ; une réunion
  tenue passe aussitôt dans « Passées ».
- Onglet « Compte rendu » : « Rédiger le compte rendu » ouvre les sections à écrire et pose le curseur dans la première
  (au lieu de « Générer le brouillon »).
- La page Réunions ouvre d’office la prochaine réunion ; l’encart « Prochaine réunion » du tableau de bord et Mon travail
  ouvrent la page de la réunion au lieu de sa fiche ; un seul bouton bleu sur la page (« Planifier une réunion »).
- Risques et points ouverts : les tableaux des hypothèses, problèmes, décisions et actions ne montrent d’office que six
  colonnes ; « Colonnes… » affiche les autres et retient votre choix sur ce poste.
- Portefeuille et Liste des personnes : le nom du projet ou de la personne s’affiche à la taille du texte ; les chiffres
  « En retard » est aligné sous son titre, et un zéro n’est plus en bleu.
- Petite fenêtre ou écran de portable : le menu de gauche tient sans sa propre barre de défilement, et « Modifier mon nom »
  reste visible en bas ; un nom de personne ne se coupe plus sur deux lignes dans les listes.
- Studio : chaque carte de méthode n’a plus qu’un bouton (« Utiliser ») ; cliquez sur son nom pour l’ouvrir, et
  « Copier » est rangé sous « Autres choix ▾ ».
- Tableau de bord du projet plus court et sans case vide : un encart qui n’a rien à montrer (budget, marchés, documents
  à examiner, météo, blocages…) disparaît et son nom s’affiche sur une seule ligne « Rien à signaler ». « Risques
  principaux » vient juste après les retards et les décisions ; l’avancement tient en une barre et une phrase
  (« 1 sur 9 éléments terminés (11 %) », le même pourcentage que le Portefeuille), le détail est replié dessous ;
  « Prochaine action » ne répète plus une action déjà en retard ; « Dernières modifications » montre trois lignes et
  « Voir tout l’historique ». Les encarts sont sur deux colonnes et ne s’étirent plus ; Exporter, Imprimer et
  Personnaliser sont sur une seule ligne.
- Le bouton sous le tableau de bord dit ce qu’il montre : « Voir les cartes du Kanban par colonne, responsable et étiquette ».
- Pages mieux rangées. Les décisions n’ont plus qu’une liste, le « Registre des décisions » : la page « Risques et points
  ouverts » y mène par le bouton « Voir les décisions », et c’est dans le registre qu’on lie une décision à sa réunion.
  Les demandes de changement ont une seule page, « Demandes de changement » (au lieu de « Retards et impacts » et
  « Changements »), avec la liste en onglet et les effets (délai, coût, comparaison) repliés dessous ; les « Dates réelles
  de fin » sont maintenant dans « Planning ». Sur « Étapes et jalons », une phrase dit ce qu’il reste à faire pour passer
  à l’étape suivante, le bouton bleu ouvre l’élément à reprendre, et les conditions disent « Fait » ou « À faire ».
- Fichiers reçus plus sûrs : une pièce de carte ou de réunion, et un document importé d’un fichier venu d’Internet ou d’un
  courriel, gardent dans le dossier de l’espace la marque « venu d’Internet » : ouverts depuis l’Explorateur, Windows et
  Office les traitent avec la même prudence que le fichier d’origine. Les images disque (.iso, .vhd…), aides
  compilées (.chm), compléments Office (.xlam, .xll…), paquets d’application (.msix…) et connexions à distance
  (.rdp) sont refusés à l’ajout, comme les programmes.
- Sans LibreOffice, un document venu d’Internet ou d’un courriel n’est plus confié à Word, Excel ou PowerPoint en
  arrière-plan : « Voir » montre son texte seul, avec « Ouvrir dans l’éditeur du poste » (en mode protégé) ; installez
  LibreOffice pour le voir tel quel, l’exporter en PDF ou importer un ancien format (.doc, .xls, .ppt) reçu.
- « Mon travail », vue « Ce qui me concerne » : un livrable (ou tout élément daté) dont vous êtes responsable et une réunion
  de la semaine sans participant inscrit y paraissent désormais. Après « Modifier mon nom », l’écran se met à jour tout de
  suite, et il ne dit plus « aucun retard » quand vos projets ont des retards qui ne sont pas à votre nom : il donne leur nombre.
- La liste en tête de « Mon travail » s’appelle « À faire cette semaine », en deux parties : « En retard ou pour
  aujourd’hui », puis « Plus tard dans la semaine ». Quand plusieurs projets sont affichés, la référence d’un élément est
  précédée du code de son projet (« MSG A-1 »).
- À la création d’un espace, « Votre nom » est demandé directement (plus replié) et l’écran dit qu’il sert à trouver ce qui
  vous concerne ; la fenêtre « Modifier mon nom » le rappelle aussi.
- Boutons au nom plus clair : « Autre… » devient « Créer autre chose… », les menus du tableau Kanban s’appellent
  « Actions du tableau » et « Actions » (colonne), « Autres gestes » et « Autres choix ▾ » deviennent « Autres choix ». Rubriques
  renommées : « Retards et impacts » (au lieu de « Impacts et fins réelles »), « Totaux du portefeuille ». Dans une
  « Actions du tableau » et « Actions » (colonne), « Autres gestes » et « Plus ▾ » deviennent « Autres choix ». Rubrique
  renommée : « Totaux du portefeuille ». Dans une
  réunion : « Pendant la réunion », « À valider », « Documents de la réunion », « En salle ou à distance ». Dans une fiche : « Place dans le
  projet » et « Fait partie de ».
- Mots plus simples dans le Journal (« Aucune modification détectée », « code de contrôle », « Exporter pour
  Excel »), le coffre (« coffre à mots de passe ») et les exports (« Exporter le schéma pour Visio », « Importer une
  invitation de calendrier »).
- Les aides longues tiennent en une phrase ; le reste s’ouvre avec « En savoir plus » (Documents, Schémas, Références,
  Marchés et achats, Rappels, « Créer un livrable », dossier des documents, page Méthodes).
- Un message d’erreur imprévue dit maintenant quoi faire : réessayer, puis, si cela recommence, fermer et rouvrir la page
  et noter le message.

- Le mot de passe d'une sauvegarde, d'une sauvegarde programmée, d'un export chiffré, du dossier d'un projet, de l'export
  du Journal ou d'un nouveau coffre suit la même règle que celui de l'espace : 12 caractères au moins, mots de passe trop
  courants refusés, avec l'indicateur de robustesse. L'écran rappelle qu'il suffit à ouvrir toute la copie, documents
  compris, sur n'importe quel PC. Une sauvegarde déjà faite avec un mot de passe plus court s'ouvre toujours.
- En changeant le mot de passe de l'espace, la case « Changer aussi le mot de passe des copies programmées » (cochée
  d'office) protège les copies suivantes par le nouveau mot de passe.
- Quand Windows indique que le disque de l'espace n'est pas chiffré (BitLocker coupé), une pastille « Disque non
  chiffré » le rappelle en bas à gauche, et « Mot de passe de l'espace » (Paramètres › Mots de passe) le dit aussi : les fichiers de l'espace ne sont
  pas chiffrés par Project OS.
- L’empreinte de chaque installateur remis est publiée sur la page de sa version, dans GitHub : vous pouvez vérifier
  que le fichier reçu vient bien de son auteur avant de l’installer (guide, chapitre 1). Le script qui réunit les
  morceaux rappelle cette adresse.

- IA installée sur ce poste : un modèle d’Ollama dont le nom contient « cloud » tourne en ligne, pas sur le poste.
  Project OS le dit maintenant dans la liste des modèles et avant votre accord, et le traite comme une IA en ligne :
  les noms, montants et coordonnées sont masqués avant l’envoi. Un modèle téléchargé reste sur le poste comme avant.
- « Nouveau projet » : chaque méthode est présentée en une phrase simple, sans numéro de version ; la Méthode simple vient
  en premier avec l’étiquette « Conseillée si vous débutez » ; son contenu se lit en ouvrant « Que contient-elle ? ».
  L’encart des enseignements des projets clos n’apparaît que s’il y en a.
- « Liste des personnes » : cliquer sur un nom montre ses éléments ouverts dans tous les projets (recherche et filtre
  par projet compris) ; un clic sur un élément l'ouvre dans son projet.
- Page Budget : en tête, une phrase dit ce qu'il reste (« Prévu 30 000 €, déjà commandé 12 000 € : il reste… »), et une
  case « Budget du projet » se remplit directement sur la page (c'est le « Budget envisagé » de la fiche du projet). Sans
  ligne, la page explique que le prévu est la somme des lignes budgétaires.
- Les listes triées par une colonne (par exemple les actions par responsable) suivent l'ordre alphabétique français :
  « Élodie » vient avant « Thomas ».
- « Rechercher ou demander » comprend mieux vos mots : depuis « Mon travail », « ajouter un risque », « budget » ou
  « planning » proposent les gestes du dernier projet ouvert (son nom est écrit dans le chemin) ; « créer », « nouveau »
  ou « noter » valent « ajouter », « tâche » vaut « action », « copie de sécurité » trouve la sauvegarde, « compte rendu »
  et « ordre du jour » mènent aux réunions ; « planning » ouvre d’abord la page Planning.
- La recherche trouve les éléments par leur genre et leur état : « risques », « décisions », « actions de Thomas »,
  « en retard », « bloquée ». Quand vous tapez un genre (« risques »), les éléments trouvés passent avant les raccourcis.
- Page des risques (RAID) : elle s’ouvre sur la liste des risques, les plus graves en haut, en cinq colonnes (risque,
  niveau, responsable, échéance, état). La matrice de couleurs et le détail de la cotation et du traitement sont repliés
  dessous (« Voir la matrice des risques », « Voir la cotation et le traitement de chaque risque »). Les sections vides
  sont repliées, la liste des actions n’y est plus répétée (elle est dans « Tâches »), et seul le bouton bleu « + Risque »
  crée un risque.
- Portefeuille, « Priorités par projet » : chaque nombre est sous son titre de colonne, les blocages sont écrits en toutes
  lettres (« 2 éléments bloqués », « 1 décision en attente »), le texte du tableau est plus grand, et une phrase dit ce
  qu'est un jalon. Les cases de filtre comptent des projets (« En retard (1 projet) »). Le graphique d'avancement montre
  le code du projet au lieu d'un nom coupé.
- « Mes jours de travail » : la partie des jours par défaut est alignée sur la première, un seul « En savoir plus »
  réunit les explications, et chaque partie dit « Changements pas encore enregistrés » près de son propre bouton.
- Aide : « Pour commencer » montre six gestes de tous les jours (ajouter une tâche, noter un risque, préparer une
  réunion…), chacun avec un bouton qui y mène, et un champ « Chercher dans l’aide » trouve la bonne explication.
- Tableau en colonnes (Kanban) plus léger : chaque carte n’a plus qu’un petit bouton « ⋯ » qui ouvre « Étiquettes… » et
  « Archiver la carte » ; la ligne au-dessus du tableau dit en une phrase si déplacer une carte change son statut, et
  ce réglage se change dans « Actions du tableau ». Ce menu ne garde que ce qui concerne le tableau : l’export, l’historique
  et la clôture du projet restent dans la page « Passer un projet », l’onglet « Historique » et la fiche du projet.
  « Automatisations » s’appelle désormais « Boutons et cartes qui se répètent », pour ne plus se confondre avec les
  « Règles automatiques ».
- Mots plus simples, suite : la rubrique « RAID » s'appelle « Risques et points ouverts », l'onglet « Matrice RACI » s'appelle
  « Qui fait quoi », les dépendances parlent d'« élément attendu » et d'« élément qui attend » au lieu d'« amont » et d'« aval »,
  et les listes disent partout « Statut » (le journal dit « Changement de statut »). Les fenêtres en plusieurs écrans disent
  « Page 1 sur 2 », et un prérequis d'étape dit « Aucun élément sur 2 ne remplit la condition » au lieu de « 0 sur 2 conformes ».
- Nouvel onglet de l'aide, « Les mots du projet » : jalon, livrable, risque, criticité, recette… expliqués en une ou deux
  phrases. Tapez « c'est quoi un jalon » ou « aide » dans « Rechercher ou demander » pour y aller directement.
- Gantt : le rouge veut dire « en retard », comme partout ailleurs ; une tâche critique n'est plus rouge, elle est
  entourée de gris quand vous cochez « Chemin critique seulement ». Une colonne « Tâche » donne le nom de chaque ligne,
  le diagramme n'a plus de lignes vides, et le tableau en dessous montre l'essentiel (« Toutes les colonnes » pour le reste).
- Pour lier deux tâches, un seul formulaire : « Lier deux tâches », dans Planning › Dépendances (« Cette tâche attend
  la fin de… », le reste sous « Options avancées ») ; le bouton du même nom sous le Gantt y mène.
- Frise : l'échelle et le regroupement sont rangés sous « Affichage », l'explication des jours grisés sous « Pourquoi
  des jours grisés ? », et un seul bouton « Exporter… » propose aussi la frise dessinée en PDF.
- Fiche d'une tâche : une date posée un dimanche ou un autre jour non travaillé est signalée (sans rien bloquer).
- Page Documents : le bouton bleu est maintenant « Ajouter un document… ». Les trois façons de partir d’un modèle
  (générer un document, générer depuis une liste, créer un livrable) sont rangées sous « Créer à partir d’un modèle… ».
- « Générer un document » sans aucun modèle : la fenêtre propose directement « Ajouter le modèle d’exemple » au lieu de
  vous renvoyer ailleurs.
- La page Documents rappelle les livrables du projet (par exemple le cahier des charges), avec un lien vers leur fiche.
- Document déposé : sur la ligne d’une version, seul « Voir » reste affiché ; les autres gestes sont sous « Plus… ». Les
  boutons qui ne servent pas pour ce fichier (export en PDF d’un PDF, écarts avec les données d’un fichier déposé, colonne
  « Absentes ») ne sont plus montrés.
- Page Recette vide : un bouton « + Campagne » en haut et des liens pour créer la première campagne et le premier cas de
  test.
- Paramètres : les réglages rares sont rangés sous « Avancé », replié ; cliquez sur « Avancé » pour les voir. La rubrique
  « Coffre à mots de passe » s'appelle « Mots de passe » : le mot de passe de l'espace d'abord, puis celui des connexions.
- Sauvegarde : « Restaurer une sauvegarde… » est visible tout de suite, avec une ligne qui dit si une sauvegarde est
  programmée (« Programmer… » sinon).
- Enregistrements : la page s'ouvre sur le choix de la réunion ; une ligne vous invite à choisir combien de temps garder
  le son et le texte, et « Régler… » ouvre ce réglage.
- Mes jours de travail : on parle des « jours de travail par défaut », plus de « l'équipe ».
- Textes plus simples : les services d'IA non encore essayés avec un vrai compte sont marqués « À essayer avec votre
  compte » ; les versions des logiciels utilisés (Java, LibreOffice) sont rangées sous « Détails techniques » ;
  « Créer un livrable » commence par une phrase qui dit quoi faire ; la phrase d'envoi du compte rendu se lit sans
  « {{…}} » (« Modifier la phrase » pour la changer).
- Quand Word, Excel ou PowerPoint n’arrivent pas à convertir un fichier pour l’aperçu, LibreOffice installé avec Project OS
  prend le relais au lieu d’afficher une erreur.
- « Générer un document » : le titre proposé par le modèle ne vient plus se coller devant ce que vous tapez quand le
  modèle met du temps à se charger ; le champ du titre attend le modèle.
- Un fichier ou un dossier choisi dans une fenêtre « Ouvrir » ou « Enregistrer » reste accessible à l’application 2 heures
  (au lieu de 30 minutes), et chaque usage relance ces 2 heures, jusqu’à 8 heures au plus après le choix : plus besoin de
  le choisir de nouveau en cours de travail.
- Page Sauvegarde, sous « Autres gestes » : quand des fichiers ont été mis de côté après un arrêt brutal, une ligne
  dit combien et quelle place ils prennent, et « Vider… » les supprime pour de bon après confirmation. Une version
  bloquée par un fichier resté d'un arrêt brutal s'enregistre maintenant sans attendre le lendemain.
- Réimport d'un planning (Microsoft Project) dont les tâches sont déjà à jour : les liens entre tâches qui manquent sont
  créés (bouton « Créer N liens ») au lieu d'un refus ; s'il n'y a vraiment rien à faire, l'aperçu le dit clairement.
- Un espace ne peut plus être créé ou restauré dans un dossier du système, à la racine d'un disque ou dans le dossier
  qui contient votre dossier personnel : un message le dit et vous invite à choisir un dossier à vous. Le dossier des
  documents peut toujours être la racine d'un disque à part (disque USB dédié E:\), jamais celle du disque de Windows.
- Mots plus simples : « Packs d'éléments » devient « Éléments réutilisables » (page Méthodes, Studio, Journal, messages), les
  fichiers de méthode ne parlent plus de « pack », l'en-tête d'un projet n'affiche plus le numéro de version de la méthode
  (il reste dans la bulle d'aide du repère et dans la fiche du projet), et les calculs sous les montants disent
  « Total « Montant prévu » sur 3 lignes ». Le lexique de l'application est validé (docs/guide/LEXIQUE.md).
- « Voir » un document Word, Excel ou PowerPoint s'affiche en quelques secondes : sous Windows, le premier aperçu attendait
  inutilement une demi-minute avant même de commencer.
- L’avertissement « chemin du dossier long » (Windows) ne pousse plus les écrans vers le bas : c’est une petite pastille en bas
  à gauche, qu’un clic déplie ; « Ne plus afficher » s’en souvient pour ce dossier.
- « Mon travail » tient en une colonne : en tête, une seule liste « À faire aujourd’hui » (les retards d’abord, puis la
  semaine, par date) remplace les encarts « En retard » et « À faire cette semaine » ; réunions, décisions, jalons et
  propositions n’apparaissent que s’il y en a.
- Menu d'un projet en huit espaces bien séparés : Tableau de bord, Tâches, Planning, Risques et décisions, Réunions et
  communication, Budget et achats, Documents, Fiche projet. Seul l'espace ouvert montre ses rubriques : dans Planning, on ne
  voit que le planning. Revenir dans un espace rouvre la dernière page qu'on y avait ouverte.
- « Rechercher ou demander », en haut de l'écran (ou Ctrl + K) : écrivez ce que vous voulez faire (« ajouter un risque »,
  « exporter vers MS Project ») et allez-y directement ; si l'assistant IA est branché, la question peut lui être passée
  (vous la relisez avant l'envoi).
- Ouverture plus simple : au premier lancement, une seule carte pour créer son espace (l'emplacement et votre nom se
  changent dans « Changer l'emplacement ou votre nom ») ; ensuite, seulement la liste de vos espaces ou le mot de passe
  demandé. Un espace vide propose un seul bouton, « Créer mon premier projet ». « Mon travail » n'affiche plus les
  encarts vides ni « Nouveau projet » (il est dans Portefeuille › Projets).
- Assistant IA : il se branche maintenant sur votre compte Claude (par Claude Code installé sur le poste), votre compte
  ChatGPT (connexion par la page d'OpenAI, usage compté dans votre abonnement Plus ou Pro), une clé API Claude ou une IA
  installée sur le poste (Ollama, LM Studio). Le choix se fait en haut de la rubrique « Assistant IA ».
- Un seul bouton bleu par page, et c'est l'action de la page : dans un projet, le bouton « + Action » ne s'affiche
  plus sur les rubriques où il n'a rien à faire (Fiche projet, Historique, Schémas, Imports…) ni à côté du bouton de la
  page (Budget, Réunions, Documents…). Un filtre choisi (« Actifs », « Ce qui me concerne ») est marqué en bleu clair.
- Pages plus simples : chaque page garde une phrase sous son titre, les longues explications se déplient avec
  « En savoir plus » ou « Comment c’est calculé », et les blocs vides ne s’affichent plus (encarts à zéro du tableau
  de bord, matrice des risques ou carte des parties prenantes sans rien dedans, budget sans ligne, recette vide).
- Portefeuille, Méthodes et Modèles de documents vont à l’essentiel : le Portefeuille s’ouvre sur « Projets à
  surveiller » (les autres vues sont sous « Autres vues »), Méthodes a un seul bouton « Nouvelle méthode… » et des
  cartes plus courtes, Modèles de documents un seul bouton « Ajouter un modèle… » et une seule liste.
- Les autres pages suivent la même règle : Projets n’a plus qu’un bouton « Nouveau projet » (les autres façons de créer
  sont sous « Autres façons de créer ») ; Connecteurs un seul « Nouvelle connexion », qui demande ce que vous reliez ;
  Partage de projets un seul « Donner un projet… » ; Mes jours de travail commence par les jours non travaillés. Les
  filtres du registre des décisions sont sous « Filtrer », et les listes vides (réunions, prêts, jours retirés) ne
  montrent plus de filtres ni de cadre vide.
- Paramètres s’ouvre sur « Sauvegarde et restauration », qui ne montre plus que « Sauvegarder cet espace » ; vérifier,
  restaurer, exporter et la sauvegarde programmée sont sous « Autres gestes ». Les réglages rares sont rangés sous
  « Avancé ». « Types de fichiers lus » répond à « Quel fichier ? » ; « Services d’IA » et « Enregistrements » vont à
  l’essentiel.
- Journal : le contrôle d'intégrité vérifie maintenant le contenu de chaque ligne (chaîne d'empreintes) et signale une
  ligne réécrite ou ajoutée hors de Project OS ; il donne une « empreinte de fin » à noter pour comparer plus tard.
  L'ouverture d'un grand espace ne relit plus toutes ses données à chaque fois : la base refuse d'elle-même une donnée
  abîmée.
- Kanban : une colonne de centaines de cartes s'affiche plus vite et prend moins de mémoire ; les cartes éloignées
  sont dessinées quand on s'en approche.
- Portefeuille plus rapide sur un gros espace : rouvrir la synthèse, la charge partagée ou chercher une tâche à relier
  est presque immédiat tant que rien n'a changé, et après une modification seuls les projets touchés sont relus.
- Gantt : la liste « Échelle » permet de choisir l'affichage par jour, par semaine ou par mois, comme dans la frise ;
  « Automatique » reste le choix de départ.
- Enregistrements des réunions : à la mise en route, Project OS propose de les garder 12 mois (vous pouvez choisir une
  autre durée ou « sans limite » ; rien n'est réglé ni effacé avant que vous validiez). Chaque enregistrement et chaque
  transcription disent leur date d'effacement prévue. Après un effacement définitif (corbeille vidée, projet effacé,
  règle de conservation appliquée), l'écran dit quelles sauvegardes en gardent encore une copie et quand les sauvegardes
  programmées seront remplacées.
- Écrans plus nets : une notification ne cache plus les boutons « Annuler » et « Créer » d'une fenêtre ouverte ; dans
  la Liste, une référence (« A-10 ») ne se coupe plus et seule la page défile ; les barres de défilement suivent le thème
  sombre ; « Rechercher », « Modifier mon nom » et d'autres petites commandes sont plus faciles à viser ; avec un thème de
  contraste de Windows, la partie, la rubrique et la vue ouvertes sont soulignées et encadrées.
- Textes plus simples : plus de mention d'équipe ou d'autres postes ; la fiche parle d'« élément » (« Copier
  l'élément »), le mot « carte » reste au Kanban ; la vérification d'une sauvegarde dit en une phrase que le fichier est
  bon, le détail est sous « Détails des contrôles ». Les procédures d'exemple (« Procédure 1 ») sont signalées comme
  valeurs à renommer dans le Studio, et la fin d'une campagne de recette s'écrit 14/05/2027.
- Import d'un planning Microsoft Project (XML, MPX, .mpp) : les liens entre les tâches (fin → début, début → début…,
  avec leur décalage) sont recréés en même temps que les tâches. L'aperçu dit combien seront créés et combien ignorés
  (tâche absente, type inconnu, boucle), et le compte rendu redit le même bilan. Un décalage en heures suit la durée
  du jour du planning (journées de 7 h, 8 h…) ; un grand planning (2 000 tâches) s'importe en quelques secondes.
- Sécurité des fichiers : un fichier ou un dossier hors de votre espace n’est lu ou écrit que si vous l’avez choisi
  avec « Parcourir… ». Un chemin tapé ou collé fait apparaître une fenêtre « Autoriser Project OS à … ? » (Annuler par
  défaut). Un lien vers un autre fichier n’est plus ajouté aux documents : choisissez le fichier lui-même.
- Désinstallation : une case, décochée au départ, permet d'effacer aussi les réglages et les clés gardées sur le poste ; vos espaces et vos sauvegardes ne sont jamais touchés. Quatre fiches d'exploitation expliquent comment installer, mettre à jour, déplacer un espace et désinstaller.
- Désinstallation : une case, décochée au départ, permet d'effacer aussi les réglages et les clés gardées sur le poste (pas proposée pour une installation « pour tous les utilisateurs ») ; vos espaces et vos sauvegardes ne sont jamais touchés. Quatre fiches d'exploitation expliquent comment installer, mettre à jour, déplacer un espace et désinstaller.
- Disque plein ou en lecture seule : au lieu d'« Erreur interne inattendue », Project OS dit que rien n'a été enregistré,
  pourquoi, et quoi faire avant de réessayer.
- Feuille de route du portefeuille : les mois ne sont plus coupés (« juin 202 ») ; sur une longue période ils s'abrègent
  (« juin 27 », puis « juin », janvier portant l'année) et leur nom entier s'affiche au survol. Le nom entier d'un projet
  du menu de gauche s'affiche aussi au survol quand il est trop long.
- Agenda Microsoft 365 : la date proposée par défaut est celle du jour sur votre poste, même entre minuit et 2 h du
  matin. Le Journal précise ce que son contrôle d'intégrité vérifie (la numérotation et les protections, pas le contenu
  des lignes). Une phrase maladroite (« situé(e) ») est reformulée.
- « Mon travail » : sous « À faire cette semaine », une partie repliée « À venir (30 jours) » montre les échéances suivantes, et
  « Tous mes éléments ouverts » les liste toutes ; le panneau « Rappels » explique de quoi est fait son nombre.
- Réunions : une réunion passée encore « Planifiée » est marquée « À clore », avec « Marquer tenue » et « Annuler ».
- Réunions : depuis un point de l’ordre du jour qui traite une décision, « Enregistrer la décision prise en séance » la passe à
  « Prise » (le décideur est demandé s’il manque), note la réunion dans le registre des décisions et l’ajoute au compte rendu.
- L’avancement ne compte plus que le travail (actions, livrables, jalons, documents) : parties prenantes, marchés, décisions ou
  cas de test n’y entrent plus. Le tableau de bord donne un total, le même que le portefeuille et la liste des projets.
- Recherche : le groupe « Cartes » s’appelle « Éléments » ; un marché se retrouve par son numéro.
- Project OS a son icône (un « P » blanc sur fond bleu) dans le menu Démarrer, la barre des tâches et l’installateur ;
  les propriétés du programme donnent son nom et sa version. Le guide explique l’alerte de Windows et comment vérifier
  l’empreinte de l’installateur.
- Écrans du quotidien plus directs : le tableau de bord commence par les retards, les blocages, le prochain jalon et
  les décisions attendues ; le planning s'ouvre sur aujourd'hui (bouton « Aujourd'hui ») ; le bouton de création suit la
  rubrique affichée (« + Risque » dans RAID…) et « Autre… » range les types par famille ; l'élément que vous venez de
  créer est montré et surligné ; les cartes du Kanban sont plus compactes ; à la création d'un espace, la règle des
  8 caractères est écrite d'avance et chaque erreur s'affiche sous son champ, avec « Afficher le mot de passe ».
- Planning plus lisible : le Gantt choisit son échelle selon la durée du projet (jours, semaines qui commencent le
  lundi, ou mois) et commence plus haut dans l'écran ; le message après un déplacement (« Annuler ») s'affiche dans le
  bas du diagramme sans le faire bouger. Dans la fiche d'un élément, les longues explications (copie de la carte,
  répétition, liste à cocher, raccourcis du texte) se déplient à la demande.
- Méthode simple 1.12.0 et Méthode par phases 1.10.0 : le budget est suivi d’office. Rubrique « Budget » (lignes avec
  montants prévu, commandé et payé), encart au tableau de bord et colonne Budget du portefeuille ; dans la Méthode par
  phases, une commande ou une facture se relie à une ligne et y est comptée. Aucun seuil d’alerte n’est imposé.
- Plus d'informations dès le premier coup d'œil sur un portable : l'en-tête du projet est plus compact (les étapes sont
  sur la ligne de la méthode), chaque vue n'a plus qu'une ligne d'outils (« Filtrer », recherche, « Exporter… »), et les
  longues explications (planning, création de l'espace, fiche, sauvegarde) se déplient à la demande.
- Moteur d'affichage mis à jour (Electron 44.13.3) : quatre nouveaux correctifs de sécurité dans la lecture des vidéos
  et du son (FFmpeg) et un dans le moteur JavaScript. Composants de l'interface mis à jour (Gantt, éditeur de texte,
  icônes, lecteur PDF).
- Par sécurité, Project OS refuse de démarrer s'il est lancé avec une option de mise au point, qui permettrait à un autre
  programme de l'ordinateur de le piloter : un message le dit et invite à le relancer depuis son raccourci habituel.
- Le journal technique (« Exporter le journal technique ») dit maintenant quelle version tournait et note les arrêts
  inattendus d'une fenêtre ou d'une partie de l'application, pour faciliter le dépannage. Il ne contient toujours ni nom,
  ni texte, ni chemin de fichier.
- L'avis « LOGICIELS-LIBRES.txt » donne l'adresse où demander par écrit une copie des sources.
- Pièces d'une carte et pièces jointes d'une réunion : un fichier venu de l'extérieur s'ouvre en mode protégé dans Word,
  Excel ou PowerPoint, et un avis prévient avant d'ouvrir un fichier qui contient des macros ou des liaisons. Un type
  de fichier que Project OS n'ouvre pas est montré dans son dossier au lieu d'un message qui renvoyait à un bouton absent.
- Au clavier : à l'ouverture d'une fenêtre, le curseur est sur le premier champ à remplir ; à l'accueil, sur le nom de
  l'espace à créer (ou sur le dernier espace utilisé) ; l'historique d'une fiche se parcourt avec la touche Tab. Le
  bouton « Autre… » des rubriques est lu par son nom affiché.
- Le panneau « Rappels » s'ouvre de nouveau sur toute sa largeur, au lieu d'une colonne étroite où le texte et « Fermer »
  sortaient de l'écran.
- Mot de passe de l'espace mieux protégé : il fait au moins 12 caractères, un mot de passe trop courant est refusé, un
  indicateur dit s'il est robuste et conseille une phrase de quatre mots. Après plusieurs essais manqués, l'ouverture
  fait patienter un peu plus à chaque fois. Un mot de passe déjà choisi reste valable.
- En changeant le mot de passe de l'espace (Coffre à mots de passe), vous pouvez cocher « Renouveler aussi la clé » :
  une ancienne copie du fichier de clé ne permet plus alors de lire l'espace avec l'ancien mot de passe.
- La case « Se souvenir sur ce poste » dit comment la clé de l'espace sera gardée ; sur un poste qui ne sait pas la
  protéger, elle est désactivée.
- Par précaution, la fenêtre de Project OS ne peut plus lire d'autres fichiers du PC que les siens.
- Kanban : replier une colonne ne rétrécit plus les autres.
- Fenêtre « Colonnes » du Kanban : appuyer plusieurs fois de suite sur « Monter » ou « Descendre » déplace la colonne d'autant
  de places ; un appui n'est plus perdu pendant l'enregistrement du précédent.
- Au clavier, après « Prolonger » un prêt de projet, vous arrivez toujours sur le message du résultat.
- Fiche du projet et méthodes fournies (simple 1.11.0, par phases 1.9.0) : une date de fin avant la date de début est
  refusée avec une phrase claire (projet, mise en production, marché, campagne de recette) ; la fiche le signale dès la
  saisie. Les impacts en jours et en euros des demandes de changement sont comptés dans la Méthode par phases. Le champ
  libre « Participants » de la réunion disparaît : la liste de la tenue est la seule (le passage de version l'annonce).
- Créer un projet depuis une demande reprend le besoin, les contraintes, les parties prenantes et l'échéance dans la
  fiche du projet ; un nom déjà pris par un autre projet est signalé, et deux projets de même nom se distinguent par leur
  date de création. La recherche des demandes lit aussi le demandeur, le besoin et les contraintes.
- « Procès-verbal » de l'onglet « Recette » prépare seul le modèle fourni quand il manque, au lieu de renvoyer vers
  « Modèles de documents ».
- Un projet clôturé ou archivé s'ouvre en consultation seule (fiches non modifiables, phrase qui dit comment le rouvrir).
  Avant de clôturer, la fenêtre rappelle ce qui reste ouvert et ce qui est en retard. Une réouverture figure au registre
  des décisions avec son motif ; la recherche trouve aussi les valeurs de la fiche du projet et les participants.
- Sauvegarde : si une pièce conservée a disparu et que vous n'en avez aucune copie, le refus de sauvegarde la nomme et
  renvoie à « Fichiers à vérifier », où « Je n'ai aucune copie… » la déclare perdue ; la sauvegarde de tout le reste
  redevient possible (et se lance aussitôt si une sauvegarde programmée est réglée).
- Le fichier de clé de l'espace (project-os-key.json) a maintenant une copie de secours dans le même dossier : s'il est
  abîmé ou effacé, l'espace s'ouvre quand même et le fichier est remis. Si les deux sont perdus, le poste qui garde la clé
  rouvre l'espace et vous demande de choisir de nouveau un mot de passe.
- Un texte très long ou un courriel au contenu inhabituel ne fige plus l'application : le remplacement des noms avant
  l'envoi à une IA et la lecture du texte d'un courriel prennent quelques dixièmes de seconde au plus.
- Le code source des logiciels libres livrés avec Project OS (Java, LibreOffice, FFmpeg, dictionnaires) est publié en
  ligne ; l'avis « LOGICIELS-LIBRES.txt » de l'installation donne son adresse.
- Les pastilles d'état (« Bloquée », « En échec »…) restent lisibles en clair comme en sombre : la couleur de la méthode
  passe sur leur bordure et un petit rond, le texte garde la couleur du thème.
- Au clavier, après un changement de statut dans une fiche ou la vérification d'une sauvegarde, vous restez à votre place
  au lieu de repartir du haut de la page.
- Le guide d'utilisation ne décrit plus le travail en équipe, retiré ; il présente les demandes, les programmes, les
  arbitrages et les nouveautés de décembre.
- Extensions : une extension signée par une clé que vous n'avez jamais approuvée est présentée comme « éditeur non
  reconnu », même si elle se dit « officielle » ; pour l'installer, comparez l'empreinte affichée à celle que l'éditeur
  vous a donnée et cochez l'approbation. Seule une clé approuvée affiche « Éditeur vérifié ».
- Assistant IA : avant un envoi en ligne, les numéros de sécurité sociale, plaques d'immatriculation, numéros de poste et
  dates de naissance sont aussi remplacés par des étiquettes ; l'aperçu surligne les mots à majuscule restés en clair
  (un nom que le logiciel ne connaît pas se voit tout de suite).
- Remplir un champ avec l'assistant : l'aperçu prévient quand l'élément vient d'un fichier importé ou d'un outil relié,
  car son texte peut contenir des consignes piégées.
- La question « Où garder une copie de cet espace ? » ne s'affiche plus qu'une fois, à la création ; un rappel discret
  prend le relais après 7 jours. Le Kanban et le planning occupent toute la largeur de l'écran, et un clic sur une carte
  du Kanban la sélectionne pour la déplacer au clavier (Alt + flèches).
- Documents reçus de l'extérieur mieux protégés : un document téléchargé garde sous Windows sa marque « venu d'Internet »
  (Word, Excel et PowerPoint l'ouvrent en mode protégé) ; un avis prévient avant d'ouvrir un document à macros ou qui va
  chercher un élément sur un autre ordinateur ; un fichier qui n'est pas un document connu (script, aide compilée,
  connexion à distance…) n'est jamais ouvert d'un clic, il est montré dans son dossier ; sans LibreOffice, l'aperçu d'un
  document qui irait chercher un élément au dehors est refusé au lieu d'être confié à Office.
- Nouvelle apparence, plus claire et plus moderne : barres claires, police Inter, cartes et boutons plus légers, Kanban
  plus lisible (responsable et échéance en pastilles, boutons « Étiquettes » et « Archiver » visibles au survol), thème
  sombre revu.
- Toutes les rubriques du menu ont leur icône ; le thème se choisit dans « Apparence » sur un aperçu ; « Mes jours de
  travail », le Studio, les connecteurs, les imports, le budget, les sondages et la liste des personnes prennent le même
  aspect que le reste ; les cases à cocher et les groupes de champs sont modernisés.
- Un document (ou une autre pièce conservée) abîmé ou disparu n'empêche plus d'ouvrir l'espace : un panneau « Fichiers à
  vérifier » le nomme, et vous pouvez le remplacer depuis une sauvegarde ou par une copie du fichier d'origine.
- Le numéro de version, l'empreinte de la construction et sa date sont affichés dans « Aide > À propos » et dans le
  nouvel onglet « Nouveautés » de l'aide.
- Moteur d'affichage mis à jour (Electron 44.13.0) : correctifs de sécurité parus depuis novembre, dont quatre dans la
  lecture des fichiers audio et vidéo.
- À la création d'un espace, le nom que vous tapez dans « Votre nom » est gardé : sur un poste lent, il pouvait être
  remplacé par le nom du compte Windows, qui apparaissait alors dans l'historique.
- LibreOffice, proposé par l'installateur, s'installe vraiment : il était effacé juste après son extraction (message
  « LibreOffice n'a pas pu être installé (code 0) »).
- L'aperçu d'une présentation par PowerPoint du poste essaie une seconde façon d'exporter si la première échoue, et un
  fichier téléchargé n'est plus ouvert en mode protégé ; en cas d'échec, la raison donnée par Office est affichée.
- À la réouverture d'un espace protégé par mot de passe, seule la demande du mot de passe s'affiche, sans bandeau rouge.
- Le formulaire d'un nouveau risque place le curseur dans le titre, comme celui d'une action.
- La fenêtre se rouvre à la taille et à la place où vous l'avez laissée, agrandie si elle l'était.
- Déplacer une colonne du tableau plusieurs fois de suite au clavier (Alt + Maj + flèche) ne perd plus d'appui.
- Dans un sondage, ce que vous commencez à taper pendant l'enregistrement de la réponse précédente n'est plus effacé.
- Menu d'un projet plus court : chaque famille montre d'abord les rubriques de tous les jours ; les autres (Budget,
  Charge, Historique…) sont derrière « Plus », qui se souvient de votre choix.
- Réunion ouverte : « Avant », « Pendant », « Après » et l'ordre du jour tout en haut ; enregistrement, transcription,
  sondages et envois rangés dessous, dans un bloc que vous pouvez replier.
- Un espace resté « ouvert » après une coupure ou un plantage se rouvre seul ; s'il semble encore ouvert sur ce poste,
  vous pouvez le reprendre après avoir confirmé qu'aucune autre fenêtre ne l'utilise.
- Un espace qui garde beaucoup de documents s'ouvre aussi vite qu'un espace vide : les fichiers sont contrôlés en
  arrière-plan, et « Vérifier les fichiers » (page Sauvegarde) les relit tous à la demande.
- Un projet supprimé peut être effacé définitivement depuis « Projets », rubrique « Supprimés », en retapant son nom.
- Import d'un planning : deux tâches de même nom ne sont plus fusionnées ni ignorées, et l'aperçu annonce les lignes
  ignorées.
- Après un arrêt brutal pendant une copie, les fichiers que plus rien ne cite ne partent plus dans les sauvegardes ;
  au bout de 24 heures, ils sont déplacés (jamais effacés) dans le dossier « fichiers-mis-de-cote » de l’espace, et le
  journal dit combien.
- Sous Windows, un dossier d’espace au chemin très long est signalé (à la création, à la restauration et dans l’espace
  ouvert), car Word et l’Explorateur refusent les chemins trop longs. Les nouveaux documents ont un nom de fichier plus
  court (60 signes au plus).
- Créer un livrable avec son modèle, remplacer un brouillon de modèle, diffuser une édition dans un nouveau document,
  ajouter une personne avec sa capacité, ou changer l’état d’une fiche suivie sur le tableau : en cas d’arrêt en cours
  de route, rien n’est enregistré à moitié ; on recommence simplement le geste.

## 0.9.0

- Version des recettes Windows d'octobre à décembre 2026. Les changements de cette période ne sont pas détaillés ici :
  l'état de chaque fonction est dans l'onglet « État de vérification ».
