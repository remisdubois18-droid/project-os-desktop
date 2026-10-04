# Vérification sur Windows (sans GitHub Actions)

Vous ne disposez pas de GitHub Actions : la vérification Windows se fait donc en deux temps.

| Étape | Où | Ce qui est prouvé |
|---|---|---|
| Construction de l'installateur `Project-OS-Setup-<version>.exe` | Session Cloud (Linux + Wine) : `npm run dist:win` | L'installateur NSIS se construit à partir du code intégré. |
| Exécution de l'application Windows | **Votre PC Windows** (option A ou B ci-dessous) | Installation, lancement, parcours réels, persistance après redémarrage. |

Ce qui a été tenté puis écarté, pour mémoire : exécuter l'application Windows sous Wine dans le Cloud. L'installateur
s'y construit, mais l'application Windows n'y est pas observable (fenêtre non rendue, port de pilotage injoignable).
Un succès sous Wine n'aurait de toute façon pas valeur de preuve sur Windows.

## Recette 0.8.0 par un agent sur votre PC (2026-10-02, recommandée)

À votre demande (2026-10-02), la recette complète est décrite sous forme d'un **prompt à donner tel quel à un agent**
(ChatGPT ou autre) qui travaille sur votre PC : `docs/RECETTE_WINDOWS_AGENT.md`, avec ses outils
d'automatisation `docs/RECETTE_WINDOWS_OUTILS.md`. Il enchaîne : option B sur la tête courante (version **0.8.0**),
essais de qualité à deux instances, mesure du portefeuille, puis tous les parcours sur l'application installée — ceux
de l'option A ci-dessous, **corrigés** selon l'audit `chantiers/controle/revues/2026-10-02-audit-recette-windows.md`
(étapes 3, 16, 31, 33, 34, 62, 65 et en-tête périmés), et les parcours ajoutés depuis 0.7.0 (équipe, point sur ce
poste, deux profils, conflits, sortie, extensions à code refusées, formats et convertisseur, exports, import) —, les
points propres à Windows, et un rapport publié sur `claude/recette-windows`. L'agent ne valide rien à votre place :
il classe chaque étape (`OK`, `ÉCART`, `BLOQUÉ`, `HUMAIN`, `NON FAIT`) et vous laisse les vérifications humaines
(oreille, Office, presse-papiers, pare-feu) et le jugement final. L'option A ci-dessous décrit la version 0.7.0 et reste
pour l'historique ; les installateurs 0.7.0 (`95d065a`, `09cba6d`) sont périmés.

## Option A — Recette courte (environ 60 minutes, aucun outil de développement ; sections 1 à 3 : 15 minutes ; durées estimées)

**Version à vérifier : 0.7.0**, construite dans le Cloud depuis le commit `95d065a` de `claude/cool-curie-c6snmd`
(installateur `Project-OS-Setup-0.7.0.exe`, 112,0 Mo, SHA-256 `3E017A8832534144DC370914966E15E0669FAED03D625DFFDAF225560A04DF61`). Installateur **non signé** : si Windows affiche
« Windows a protégé votre ordinateur », cliquez **Informations complémentaires → Exécuter quand même** (aucun achat de
certificat, R-24).

Par rapport à 0.6.0, elle ajoute :
- l'**enregistrement des réunions** : section « Enregistrements » (notice aux participants rédigée par vous, durées de
  conservation — aucune par défaut —, accord d'enregistrement par réunion, import d'un fichier audio) et, dans l'écran
  de la réunion, un panneau « Enregistrement » qui **capte le micro seulement après l'accord**, avec indicateur, pause,
  reprise, arrêt et abandon (section 9) ;
- les **fournisseurs** (section « Fournisseurs ») : assistants facultatifs, désactivés par défaut, activés seulement
  après un test réussi et votre accord ; leurs clés sont gardées dans le **coffre de Windows**, jamais dans l'espace
  (section 7) ;
- de **nouveaux formats de modèles** : Word (`.dotx`, `.docm`, `.dotm`), Excel (`.xlsx`, `.xltx`, `.xlsm`, `.xltm`),
  PowerPoint (`.pptx`, `.potx`, `.ppsx`, `.pptm`, `.potm`) et LibreOffice (`.odt`, `.ott`, `.ods`, `.ots`, `.odp`,
  `.otp`, `.fodt`, `.fods`, `.fodp`) — les macros ne sont jamais exécutées, l'import d'un fichier à macros demande
  votre confirmation — ; l'écran « Formats pris en charge » ; l'**export d'une vue** (bouton « Exporter… ») en
  `.xlsx`, `.ods` ou `.csv` (section 10) ;
- la section « Membres et rôles » (passage **facultatif et réversible** en espace d'équipe, rôles personnalisables ;
  contrôle local, sans authentification) ;
- la section « Packs d'éléments » (workflows et formulaires réutilisables, importés par copie) ; au Studio, des modèles
  de workflow prédéfinis et une date de jalon suggérée ;
- la **restauration d'une sauvegarde « Comme copie »** (nouvel identifiant, nom distinct) ou « À l'identique » ;
- les **extensions qui exécutent du code** : inspection, signature affichée, accords de permissions ; **leur exécution
  n'est pas activée sous Windows** (un refus explicite s'affiche ; l'isolation sous Windows reste à vérifier) ;
- dans le journal, des libellés lisibles pour les enregistrements.

Ce qu'elle ne contient pas encore : la **transcription locale** (moteur non inclus : votre choix après la mesure sur
votre poste, R-34) ; une transcription externe ou un assistant IA vérifiés avec un compte réel (seulement des serveurs
simulés : ne les considérez pas comme fonctionnels) ; le **travail sur un même espace depuis plusieurs PC** (l'écran
« Point de synchronisation » existe, mais rien ne permet de rejoindre un espace : c'est normal) ; le partage des
enregistrements entre postes (R-35 : conception en cours) ; l'avertissement au moment des écritures d'une extension
(R-36 : en cours) ; un connecteur WebDAV ou CalDAV vérifié sur un vrai serveur ; l'aperçu fidèle des documents ; la
signature de l'installateur.

**Attention — mise à jour d'un espace existant.** 0.7.0 fait évoluer la structure des données (14 mises à jour). À la
**première ouverture** d'un espace créé avec 0.6.0 (ou avant), elle crée d'abord une **sauvegarde de sécurité** dans le
dossier `files\backup\auto` de l'espace, en affichant la progression (fenêtre « Mise à jour de l'espace »), puis met
l'espace à jour. **Un espace mis à jour — ou créé — par 0.7.0 ne s'ouvre plus avec 0.6.0** (message « Cet espace a été
créé ou modifié par une version plus récente du logiciel… ») ; une sauvegarde faite par 0.7.0 non plus. Au démarrage,
0.7.0 **rouvre automatiquement le dernier espace utilisé** et le met donc à jour : si vous avez utilisé 0.6.0, faites
d'abord la **section 0** avant d'installer. Conseil : recette sur un **espace neuf** « Recette 0.7 » (sections 1 à 7 et
9 à 11) et sur une **copie** d'un espace 0.6.0 (section 8), jamais sur l'original. L'installateur 0.6.0 et les
précédents sont périmés : ne pas les utiliser pour cette recette.
**Les vérifications humaines ci-dessous restent à réaliser ; les résultats automatisés sont consignés dans l'option B.**

Fichiers : les morceaux `Project-OS-Setup-0.7.0.exe.part1` à `.part4`, `assembler-installateur.cmd`, et
`exemple-methode-documentaire.json` (aussi dans le dépôt : `docs/exemples/`). Il vous faut Microsoft Word et Excel
(PowerPoint facultatif), un micro (ou un casque) et Microsoft Edge pour réécouter un enregistrement. Ordre conseillé :
section 0 (si vous avez utilisé 0.6.0), sections 1 à 3, puis 9, 10, 7 et 8 (ce que Linux ne prouve pas), puis le reste
à votre convenance.

### 0. Avant d'installer 0.7.0 (seulement si vous avez un espace créé avec 0.6.0)

Avec **0.6.0 encore installée**. But : garder l'original intact et faire mettre à jour une copie.

| # | Action | Résultat attendu |
|---|---|---|
| P1 | 0.6.0, espace « Recette » ouvert : menu « Sauvegarde et restauration » → « Créer une sauvegarde… » → enregistrer `recette-0.6.0.posbackup` dans Documents | [« Sauvegarde créée et vérifiée »] |
| P2 | Menu latéral « Changer d’espace » (l'écran d'accueil s'affiche), puis fermer l'application | [Au prochain démarrage, aucun espace ne sera rouvert automatiquement : 0.7.0 ne mettra rien à jour sans que vous l'ayez choisi] |
| P3 | Explorateur de fichiers : `Documents\Project OS\` → copier le dossier `Recette` → coller | [Nouveau dossier `Recette - Copie` ; le dossier `Recette` reste l'original, à ne pas ouvrir avec 0.7.0] |

### 1. Installation et parcours de base

| # | Action | Résultat attendu |
|---|---|---|
| 1 | Placer les fichiers dans un même dossier, double-cliquer `assembler-installateur.cmd` | [« Installateur reconstitué et vérifié », empreinte affichée] |
| 2 | Lancer `Project-OS-Setup-0.7.0.exe` ; si Windows affiche « Windows a protégé votre ordinateur » : **Informations complémentaires → Exécuter quand même** (installateur non signé) | [Installation dans votre profil, sans droits administrateur ; si 0.6.0 était installée, elle est remplacée ; vos espaces ne sont pas touchés] |
| 3 | Lancer « Project OS » depuis le menu Démarrer ; menu « Aide » → « À propos de Project OS » | [Écran « Créer un espace de travail », aucune connexion demandée (aucun espace rouvert si vous avez fait P2) ; « Project OS 0.7.0 »] |
| 4 | Créer l'espace « Recette 0.7 » (dossier proposé) — ne pas réutiliser le nom « Recette » si vous avez utilisé 0.6.0 (le dossier existe déjà) | [Menu latéral « Espace : Recette 0.7 »] |
| 5 | « Nouveau projet » → « Méthode simple » → Continuer → « Nom du projet » = « Essai » → « Créer le projet » | [Badge « Méthode simple · v1.3.0 »] |
| 6 | « + Action » → titre « Première action », échéance = aujourd'hui → Créer ; onglet Kanban : glisser A-1 vers « En cours » | [A-1 dans « En cours »] |
| 7 | Fermer complètement l'application puis la relancer | [Espace « Recette 0.7 » rouvert ; A-1 toujours « En cours » ; onglet Historique : création et passage avec votre nom] |

### 2. Document réel dans Word (UC-25, UC-26, UC-28)

| # | Action | Résultat attendu |
|---|---|---|
| 8 | Menu « Méthodes » → « Importer un pack… » (celui du menu « Méthodes », pas celui de la section « Packs d'éléments ») → Parcourir… → `exemple-methode-documentaire.json` → Importer | [« Méthode simple — exemple documentaire » v1.0.0 au catalogue ; c'est un **exemple non validé**] |
| 9 | Dans Word : nouveau document contenant deux lignes `Projet : {{projet}}` et `Rédacteur : {{redacteur}}` ; enregistrer en `Modèle recette.docx` | [Fichier .docx enregistré] |
| 10 | Menu « Modèles de documents » → « Importer un modèle… » → Parcourir… → `Modèle recette.docx` ; Méthode = « Méthode simple — exemple documentaire (1.0.0) », Type de document = « Document » ; laisser la case « Retirer les métadonnées identifiantes… » telle qu'elle est proposée ; Importer | [Avant l'import, le dialogue avertit : « Retirer les métadonnées ne rend pas le modèle anonyme… Relisez-le avant de le partager… » ; modèle « Modèle recette » : 2 emplacements détectés ; les métadonnées identifiantes du fichier (auteur…) sont signalées] |
| 11 | « Donnée pour « projet » » = « Projet — Nom » ; « Donnée pour « redacteur » » = « Document — Rédacteur » ; « Enregistrer les correspondances » puis « Publier la version 1 » | [« Publiée v1 »] |
| 12 | « Nouveau projet » → « Méthode simple — exemple documentaire » → nom « Recette Word » → Créer ; onglet « Documents » → « Générer un document » → Générer | [DOC-1, version 1 ; « Rédacteur » signalé comme valeur absente] |
| 13 | « Ouvrir pour modifier » | [**Word s'ouvre** sur le document : « Projet : Recette Word » et un marqueur surligné « [Valeur absente : Document — Rédacteur] »] |
| 14 | Dans Word, remplacer « Recette Word » par « Recette Word modifiée » (à l'intérieur de la zone du champ), enregistrer, fermer Word, revenir dans Project OS (sinon bouton « Vérifier les fichiers modifiés ») | [Version 2 « Modifiée hors application » ; écart « projet » présenté avec sa provenance, sans correction automatique] |
| 15 | Fermer puis relancer Project OS, rouvrir le projet, onglet Documents, sélectionner DOC-1 | [Versions 1 et 2 conservées ; « Consulter la version 1 » l'ouvre dans Word en lecture seule] |

### 3. Modèle générique de la bibliothèque dans Word (UC-23, décision R-16)

Ces modèles sont fabriqués par l'application elle-même : c'est leur première ouverture dans Word.

| # | Action | Résultat attendu |
|---|---|---|
| 16 | « Modèles de documents » → « Bibliothèque générique » → « Aperçu » de « Note (modèle générique) » → « Ajouter à mes modèles » | [Modèle ajouté « Sans association », origine « Bibliothèque générique (generique.note v1) »] |
| 17 | Dans ce modèle : Méthode = « Méthode simple — exemple documentaire (1.0.0) », Type de document = « Document » → « Associer ». Relier `titre` → « Document — Titre », `projet` → « Projet — Nom », `reference` → « Document — Référence », `redacteur` → « Document — Rédacteur », `date` → « Date de génération », `objet` → « Document — Description », `contenu` → « Projet — Description » ; « Enregistrer les correspondances » puis « Publier la version 1 » | [« Publiée v1 »] |
| 18 | Projet « Recette Word » → Documents → « Générer un document » avec ce modèle → « Ouvrir pour modifier » ; dans Word : Fichier → Informations | [Word ouvre le document **sans message de réparation** ; aucun auteur ni société renseignés dans les propriétés] |

### 4. Agenda ICS dans un outil réel (UC-39, facultatif)

| # | Action | Résultat attendu |
|---|---|---|
| 19 | Projet « Essai » : ouvrir A-1 et lui donner une échéance dans la semaine ; menu « Connecteurs » → « Nouvelle connexion » → nom « Agenda essai » (« Emplacement du fichier » : laisser « Sur ce poste »), choisir « Agenda (ICS) » et le projet « Essai » → « Nouveau fichier… » → `agenda-essai.ics` dans Documents → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » | [« Synchronisation de « Agenda essai » appliquée » ; fichier `agenda-essai.ics` écrit ; synchronisation visible dans l'historique de la connexion] |
| 20 | Ouvrir `agenda-essai.ics` avec l'application Calendrier de Windows ou Outlook | [L'échéance de A-1 apparaît comme un événement « journée entière » à la bonne date] |

### 5. Classeur Excel synchronisé (UC-39, écart EC-30, facultatif)

| # | Action | Résultat attendu |
|---|---|---|
| 21 | Dans Excel : nouveau classeur, feuille renommée « Suivi » ; ligne 1 : `Référence`, `Titre`, `Statut`, `Calcul` ; ligne 2 : Titre « Première action », Statut « À faire », et dans « Calcul » une formule quelconque (par exemple `=1+1`) ; mettre la ligne 1 en gras ; enregistrer `suivi-essai.xlsx` dans Documents, fermer Excel | [Classeur enregistré] |
| 22 | Project OS : « Connecteurs » → « Nouvelle connexion » → nom « Classeur essai » (« Emplacement du fichier » : laisser « Sur ce poste »), « Tableur d’échange (CSV ou Excel) », projet « Essai » → « Fichier existant… » → `suivi-essai.xlsx` ; « Feuille synchronisée » = « Suivi » ; ne laisser cochés que « Titre » et « Statut » → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » | [L’analyse cite « feuille « Suivi » » et rappelle qu’une formule n’est jamais remplacée ; A-1 est reconnue par son titre ; « Synchronisation de « Classeur essai » appliquée »] |
| 23 | Ouvrir `suivi-essai.xlsx` dans Excel | [**Aucun message de réparation** ; A2 = « A-1 » ; Statut = « En cours » (état de A-1) ; la formule de « Calcul » est conservée ; la ligne 1 reste en gras] |

### 6. Espace sur un lecteur réseau (UC-02, facultatif)

| # | Action | Résultat attendu |
|---|---|---|
| 24 | Si vous disposez d'un lecteur réseau (lettre réseau ou `\\serveur\partage`) : « Changer d'espace » → créer l'espace « Réseau » dans un dossier de ce lecteur | [Bandeau « Espace rangé dans un dossier réseau. Il s'utilise par une seule personne à la fois… » ; l'espace s'utilise normalement] |
| 25 | Si un second PC voit ce lecteur : sur le premier PC, espace « Réseau » ouvert, arrêter l'application par le Gestionnaire des tâches (« Fin de tâche » : le verrou reste, comme après un arrêt brutal) ; puis ouvrir l'espace sur le second PC | [Panneau « Espace ouvert sur un autre poste » avec le nom du premier PC, votre nom et la date ; le bouton « Reprendre l'espace sur ce poste » reste inactif tant que la case de confirmation n'est pas cochée ; après reprise, le journal montre « Reprise de l'espace »] |

### 7. Coffre des secrets du poste (UC-40 ; M-4)

Aucune connexion réseau n'est faite : on n'appuie jamais sur « Tester la connexion ». La clé saisie est fausse.

| # | Action | Résultat attendu |
|---|---|---|
| 26 | Menu « Fournisseurs » → tableau « Assistants », ligne « OpenAI » → « Configurer… » → laisser les champs proposés → « Enregistrer le réglage » | [Le titre devient « Réglage : OpenAI » ; cadre « Clé du fournisseur (coffre du poste) » : « Aucune clé » et « Gardée dans le coffre de ce poste, jamais dans l’espace ni ses sauvegardes. » — **écart à signaler** si le cadre affiche « Le chiffrement des secrets n’est pas disponible sur ce poste : aucune clé ne peut être enregistrée (jamais en clair)… »] |
| 27 | « Nouvelle clé » : taper `cle-essai-recette-0123456789` → « Enregistrer la clé » → « Fermer » | [« Clé enregistrée » ; la clé n'est jamais réaffichée ; tableau « Connexions de l’espace », ligne « OpenAI » : colonne « Clé » = « dans le coffre du poste », « État » = « Désactivée »] |
| 28 | Fermer complètement l'application, la relancer, menu « Fournisseurs » | [Ligne « OpenAI » : toujours « dans le coffre du poste » (la clé est relue et déchiffrée par le coffre de Windows à chaque affichage) ; « Régler » → « Clé enregistrée »] |
| 29 | Facultatif : Bloc-notes → ouvrir `%APPDATA%\Project OS\secrets.json` → Ctrl+F `cle-essai` | [Introuvable : le fichier ne contient que des données chiffrées] |
| 30 | « Régler » → « Effacer la clé » → « Fermer » → bouton « Retirer » de la ligne « OpenAI » | [« Aucune clé » ; la connexion quitte la liste ou est marquée retirée : noter lequel] |

### 8. Mise à jour d'un espace créé avec 0.6.0 (UC-02, UC-03 ; EC-25, EC-35)

Seulement si vous avez fait la section 0. On travaille sur `Recette - Copie`, jamais sur `Recette`.

| # | Action | Résultat attendu |
|---|---|---|
| 31 | Écran d'accueil de 0.7.0 → « Choisir le dossier d’un espace… » → `Documents\Project OS\Recette - Copie` | [Fenêtre « Mise à jour de l’espace » (elle peut n'apparaître qu'un instant, l'espace étant petit) : chemin du dossier, « Sauvegarde de sécurité avant mise à jour… », un pourcentage, bouton « Annuler l’ouverture » ; puis « Mise à jour de l’espace… » avec « 14 évolutions de la structure des données » et « Mise à jour en cours : ne fermez pas l’application. » ; puis l'espace s'ouvre, nommé « Recette »] |
| 32 | Parcourir l'espace : projets « Essai » et « Recette Word », A-1, onglet Documents de « Recette Word », onglet Historique | [Tout est présent comme en 0.6.0 : A-1 « En cours », DOC-1 versions 1 et 2, historique complet] |
| 33 | Menu « Sauvegarde et restauration » → cadre « Sauvegardes automatiques » ; puis, dans l'Explorateur, `Recette - Copie\files\backup\auto\` | [Une ligne : « Version du logiciel » = « 0.7.0 » ; « Mises à jour prévues » = les 14 identifiants, de `core.0007_proposal_kinds` à `packs.0001_versions` ; un fichier `avant-migration-<date>.posbackup` dans le dossier] |
| 34 | « Vérifier » sur cette ligne | [« Sauvegarde valide » ; parmi les contrôles : « Compatible : 14 mise(s) à jour de structure seront appliquées à l’ouverture. »] |
| 35 | Fermer l'application, la relancer | [`Recette - Copie` rouverte **sans** fenêtre de mise à jour (faite une seule fois)] |
| 36 | « Sauvegarde et restauration » → « Restaurer… » sur la ligne de la sauvegarde automatique → laisser « Comme copie » coché, « Nom de la copie » = « Recette (copie) » et le « Dossier du nouvel espace » proposé → « Restaurer » → « Ouvrir l’espace restauré » | [Dialogue « Espace restauré » : « Copie « Recette (copie) » de l’espace « Recette » restaurée dans : … » ; à l'ouverture, de nouveau « Mise à jour de l’espace » (la copie est dans l'état 0.6.0) ; menu « Journal » : une ligne « Restauration comme copie »] |
| 37 | Constat, sans action | [Le dossier original `Recette` n'a jamais été ouvert par 0.7.0 : il reste utilisable par 0.6.0. Ne l'ouvrez pas avec 0.7.0 avant la fin de la recette] |

### 9. Micro réel et accord avant capture (UC-30 ; décision R-31)

Dans l'espace neuf « Recette 0.7 », projet « Essai ». Règle vérifiée : **rien n'est enregistré sans accord**, un
indicateur est visible pendant la capture, et on peut toujours arrêter.

| # | Action | Résultat attendu |
|---|---|---|
| 38 | Projet « Essai » → onglet « Réunions » → « Planifier une réunion » → « Objet » = « Réunion enregistrée » → « Planifier » | [R-1 affichée ; panneau « Enregistrement » : « Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » **inactif** ; l'icône du micro de Windows (zone de notification) **n'apparaît pas**] |
| 39 | Menu « Enregistrements » | [Titre « Enregistrements » ; « Aucune durée de conservation n’est réglée par défaut… » ; cadres « Conservation — Audio des enregistrements » et « Conservation — Transcriptions » : « aucune (rien n’est supprimé) »] |
| 40 | Cadre « Notice aux participants » : remplir « Finalité » (« Essai de recette »), « Responsable », « Destinataires (dont un moteur de transcription externe, s’il est utilisé) », « À qui s’adresser » → « Enregistrer la notice » | [Aucun message d'erreur ; texte conservé] |
| 41 | Cadre « Choisir une réunion » : « Projet » = « Essai », « Réunion » = « R-1 — Réunion enregistrée » | [Cadre « Réunion « Réunion enregistrée » » avec la notice affichée ; « Accorder l’enregistrement » inactif tant que la case n'est pas cochée] |
| 42 | Cocher « Les participants ont reçu l’information ci-dessus » → « Accorder l’enregistrement » | [« Enregistrement accordé le <date> par <votre nom> »] |
| 43 | Menu « Projets » → « Essai » → onglet « Réunions » → R-1 → « Démarrer l’enregistrement » ; parler une dizaine de secondes | [« ● Enregistrement en cours — 00:10 — … Ko écrits », le compteur avance ; l'icône du micro de Windows apparaît. Si « Micro indisponible ou refusé : … » s'affiche : Paramètres Windows → Confidentialité → Microphone → autoriser les applications de bureau, puis recommencer ; noter le message] |
| 44 | « Pause », attendre 5 secondes | [« ❚❚ Capture en pause (micro coupé) », le compteur s'arrête ; **noter** si l'icône du micro de Windows reste affichée pendant la pause] |
| 45 | « Reprendre », parler 5 secondes → « Arrêter et conserver » | [L'indicateur disparaît ; l'icône du micro de Windows disparaît ; une fiche « capture-<date>.webm — … Ko — importé le … par <votre nom> » apparaît, avec « Aucun moteur de transcription activé (section « Fournisseurs »). La transcription reste facultative. »] |
| 46 | Explorateur : `Documents\Project OS\Recette 0.7\files\recordings\<dossier de la réunion>\` → glisser le fichier `.webm` dans une fenêtre de Microsoft Edge | [On entend votre voix d'avant et d'après la pause ; rien de la pause] |
| 47 | « Démarrer l’enregistrement », attendre 3 secondes → « Abandonner » | [Aucune nouvelle fiche ; l'icône du micro disparaît] |
| 48 | « Démarrer l’enregistrement », parler 10 secondes ; Gestionnaire des tâches → « Project OS » → « Fin de tâche » ; relancer l'application, revenir à R-1 | [Bandeau « Capture interrompue le … : … Ko déjà écrits sur le disque. » avec « Conserver la partie enregistrée » et « Supprimer » ; le micro ne se rouvre pas tout seul ; « Conserver la partie enregistrée » → nouvelle fiche « capture-…-partielle.webm », audible (étape 46)] |
| 49 | Menu « Enregistrements » → réunion R-1 → « Retirer l’accord » ; revenir à R-1 dans le projet | [« Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » inactif ; « Historique des accords (2) » : « enregistrement : accordé » et « enregistrement : retiré » ; les fiches déjà conservées restent (leur suppression suit la règle de conservation)] |

### 10. Nouveaux formats dans Word, Excel et PowerPoint (UC-16, UC-23 à UC-28 ; chantier L)

Dans « Recette 0.7 », après les étapes 8 à 12 (méthode d'exemple importée, projet « Recette Word »). Pour chaque
modèle : Méthode = « Méthode simple — exemple documentaire (1.0.0) », Type de document = « Document » ;
« Donnée pour « projet » » = « Projet — Nom » ; « Donnée pour « redacteur » » = « Document — Rédacteur ».

| # | Action | Résultat attendu |
|---|---|---|
| 50 | Word : nouveau document, deux lignes `Projet : {{projet}}` et `Rédacteur : {{redacteur}}` ; Fichier → Enregistrer sous → type « Modèle Word (*.dotx) » ; **choisir le dossier Documents** (Word propose un dossier de modèles) ; nom `Modèle recette dotx` | [Fichier `Modèle recette dotx.dotx` dans Documents] |
| 51 | « Modèles de documents » → « Importer un modèle… » → « Parcourir… » → ce fichier ; Méthode et Type de document comme ci-dessus → « Importer » | [Avant l'import : « 2 emplacement(s) détecté(s). » ; modèle « Modèle recette dotx » créé] |
| 52 | Relier les deux emplacements → « Enregistrer les correspondances » → « Publier la version 1 » | [« Publiée v1 »] |
| 53 | Projet « Recette Word » → onglet « Documents » → « Générer un document » → « Modèle » = « Modèle recette dotx (v1, Document) » → « Générer » → « Ouvrir pour modifier » | [Word ouvre un **document `.docx`** (barre de titre), pas un nouveau « Document1 » ; **aucun message de réparation** ; « Projet : Recette Word »] |
| 54 | Excel : nouveau classeur ; A1 `Projet`, B1 `{{projet}}` ; A2 `Rédacteur`, B2 `{{redacteur}}` ; A3 `Calcul`, B3 `=1+1` ; colonne A en gras ; enregistrer `Classeur recette.xlsx` dans Documents ; fermer Excel | [Classeur enregistré] |
| 55 | Importer `Classeur recette.xlsx` comme à l'étape 51, relier, publier | [« 2 emplacement(s) détecté(s). » ; « Publiée v1 »] |
| 56 | « Recette Word » → « Générer un document » → « Modèle » = « Classeur recette (v1, Document) » → « Générer » → « Ouvrir pour modifier » | [Excel s'ouvre **sans message de réparation** ; B1 = « Recette Word » ; B2 = « [Valeur absente : Document — Rédacteur] » (non surligné) ; B3 affiche 2 (formule conservée) ; colonne A toujours en gras] |
| 57 | Dans Excel : B1 → « Recette Word modifiée », enregistrer, fermer ; revenir dans Project OS (sinon « Vérifier les fichiers modifiés ») | [Nouvelle version « Modifiée hors application » ; écart « projet » présenté avec sa provenance, sans correction automatique — **ou** un message disant que la relecture n'est pas possible : **noter lequel** (conservation par Excel des repères de relecture non vérifiée)] |
| 58 | Facultatif (LibreOffice ou Word) : Word → Enregistrer sous → « Texte OpenDocument (*.odt) » → `Modèle recette odt.odt` ; importer, relier, publier, générer, « Ouvrir pour modifier » | [« 2 emplacement(s) détecté(s). » (Word peut couper un emplacement : noter le nombre) ; le document `.odt` s'ouvre sans erreur (noter le logiciel qui l'ouvre) ; « Projet : Recette Word »] |
| 59 | Facultatif (PowerPoint) : diapositive avec une zone de texte `{{projet}}` → `Présentation recette.pptx` ; importer, relier « projet », publier, générer, « Ouvrir pour modifier » | [« 1 emplacement(s) détecté(s). » (même remarque : noter le nombre) ; PowerPoint ouvre **sans message de réparation** ; la diapositive affiche « Recette Word »] |
| 60 | Projet « Essai » → onglet « Actions » → « Exporter… » → « Format » = « Classeur Excel (.xlsx) » → « Choisir l’emplacement et exporter » → Documents, nom proposé → Enregistrer ; ouvrir le fichier dans Excel | [« Vue exportée : … ligne(s), 6 colonne(s) — <chemin> » ; Excel **sans message de réparation** ; ligne d'en-têtes de la vue puis A-1 ; aucune formule] |
| 61 | Même export en « Classeur ODF (.ods) » puis en « Valeurs séparées par « ; » (.csv) » ; ouvrir chacun par double-clic | [`.ods` ouvert sans erreur ; `.csv` : une colonne par champ, accents corrects] |
| 62 | « Exporter… » en `.xlsx` vers le fichier déjà créé à l'étape 60 ; Windows demande s'il faut le remplacer → « Oui » | [Project OS refuse : « Un fichier porte déjà ce nom à cet emplacement : choisissez un autre nom. » ; le fichier existant est intact (message contradictoire connu, écart EC-51 : à signaler tel quel)] |
| 63 | Menu « Formats pris en charge » → filtre « Famille » = « Tableur » | [Tableau en lecture seule ; lignes `.xlsx`, `.xltx`, `.ods`… avec leur état « couvert F… »] |

### 11. Nouvelles sections (aperçu)

| # | Action | Résultat attendu |
|---|---|---|
| 64 | Menu « Membres et rôles » (ne pas passer en équipe dans « Recette 0.7 ») | [« Mode individuel » ; note « Contrôle local : il guide chaque membre et trace les refus, mais il ne protège pas contre une personne qui accède directement aux fichiers de l’espace… »] |
| 65 | Menu « Point de synchronisation » | [« Point de synchronisation de l’équipe » ; « Espace individuel : rien n’est activé (aucun point de synchronisation ; passage en équipe dans « Membres et rôles »). » — normal : le travail à plusieurs postes n'est pas utilisable dans 0.7.0] |
| 66 | Menu « Fournisseurs » → cadre « Transcription » | [« Transcription locale (moteur à choisir) » à l'état « conçu », sans bouton ; la transcription externe est « testé sur serveur simulé »] |
| 67 | Menu « Packs d’éléments » | [Titre « Packs d’éléments » ; boutons « Importer un pack… » et « Créer un pack… »] |

Transmettez à la coordination les numéros d'étape en écart (une capture d'écran suffit) et vos notes des étapes 44,
57, 58, 59 et 62. C'est la preuve attendue pour R-01 et R-10 du registre de décisions
(`docs/coordination/REGISTRE_DECISIONS.md`), pour EC-01 et EC-02, pour la capture du micro (UC-30, R-31), le coffre
des secrets (UC-40), l'ouverture des nouveaux formats (UC-23 à UC-28) et la mise à jour d'un espace 0.6.0 (EC-25).

## Option B — Vérification automatisée (recommandée pour un développeur)

Prérequis : **Node.js 24 LTS** (https://nodejs.org) et **Git** (https://git-scm.com). Aucune autre installation.

```powershell
git clone https://github.com/remisdubois18-droid/project-os-desktop.git
cd project-os-desktop
git checkout claude/cool-curie-c6snmd
powershell -ExecutionPolicy Bypass -File scripts\windows\verifier-windows.ps1
```

Le script exécute : installation des dépendances, contrôle des types, frontières d'architecture, tests unitaires et
d'intégration, parcours e2e sur les sources, construction de l'installateur, **installation silencieuse** puis
**parcours e2e sur l'application installée**. Il s'arrête à la première erreur et écrit `verification-windows.txt`
à la racine du dépôt : c'est la preuve à transmettre (copier-coller ou commit sur la branche).
Option `-SansInstallateur` : vérification des sources uniquement.

Correction du 2026-09-30 (chantier N) : les deux parcours e2e des extensions à code qui arrêtaient le script sous
Windows ont été corrigés (vérifié sous Linux, plateforme Windows simulée ; **non encore exécuté sous Windows**) ;
l'option B est de nouveau utilisable depuis la branche `claude/cool-curie-c6snmd`. L'option B ne remplace pas les sections 7 à 10 de l'option A : ses
parcours utilisent une source audio simulée, ne gardent aucun secret dans le coffre de Windows, n'ouvrent ni Word ni
Excel et simulent l'espace à mettre à jour.

L'application reste installée après le script ; désinstallation par *Paramètres → Applications → Project OS*.
Les données de test sont créées dans des dossiers temporaires et n'affectent pas vos espaces.

### Résultat rapporté par le propriétaire (2026-09-30)

Source : rapport du propriétaire, exécuté sur son poste ; **non rejoué par la coordination**.
- **Poste** : Windows 10 Famille 10.0.19045, Node.js v24.21.0, npm 11.19.0, dans une copie isolée du dépôt.
- **Base** : `09cba6d`, version 0.7.0, **avec des corrections locales**. Patch publié sur la branche `claude/recette-windows` (`3f70b1d`, `rapports/2026-09-30-09cba6d-correctifs-windows.patch`), puis intégré par la coordination le 2026-09-30 : il s'applique sans conflit sur `cdcdb77` ; la section de résultats du patch est remplacée par celle-ci.
- **Option B complète** : sortie 0, huit étapes réussies :
  - `npm ci`, contrôle des types, frontières ;
  - tests : 1 843 réussis, 9 ignorés ;
  - e2e sur les sources : 76 réussis, 1 ignoré (scénario Linux en root) ;
  - installateur construit ;
  - installation silencieuse ;
  - e2e sur l'application installée : 76 réussis, 1 ignoré.
- **Installateur** : `Project-OS-Setup-0.7.0.exe`, 112 039 889 octets, non signé, SHA-256 `EE765D4450BADBF8F1F1150236AFCFFC2A953DB83C762E0D1051675326544FB8`.
- **Corrections locales annoncées** :
  - tests : fermeture enregistrée des instances `BackendApp` supplémentaires, avec trois tentatives de nettoyage des verrous SQLite ;
  - fermeture de la base avant de relancer une erreur d'initialisation ;
  - script : outils de Git for Windows (OpenSSL, unzip) et npm ajoutés au PATH de la seule session ;
  - `.gitattributes` : fins de ligne LF pour la matrice et les modèles LibreOffice plats ;
  - assertion d'un test de simulation Linux sur un volume Windows ;
  - Vitest limité à quatre processus sous Windows ;
  - installation silencieuse avec fenêtre masquée.
- **Reste à faire** : une nouvelle exécution de l'option B sur la tête courante, avec ces corrections et les apports de R, Q, N, G et L, qui ne sont pas encore vérifiés sous Windows.
- **Recette humaine** : sections 0 à 11 de l'option A, **non faite**. L'option B ne la remplace pas.

## Construire l'installateur dans une session Cloud

```bash
sudo bash scripts/cloud/install-wine.sh   # une fois par session (Wine 32/64 bits, ~1 Go)
npm run dist:win                          # → release/Project-OS-Setup-<version>.exe (version de package.json)
node scripts/split-installer.mjs          # → release/parts/ : morceaux < 30 Mo + assembler-installateur.cmd
```

Sous Windows, `npm run dist:win` fonctionne sans Wine. Depuis le 2026-10-02 (`publish: null` dans
`electron-builder.yml`), la construction marche aussi depuis un worktree git ou une archive ZIP des sources : aucune
information de mise à jour n'est produite (ni `latest.yml`, ni `resources/app-update.yml` ; l'application n'a pas de mise
à jour automatique). Avant, l'échec (code 1 après la production de l'installateur, constaté le 2026-09-30) demandait
deux conditions : un jeton `GH_TOKEN` ou `GITHUB_TOKEN` dans l'environnement et aucun dépôt détecté par `.git/config`
(revue `revues/2026-10-02-revue-paquet-P13.md`, PKG-3). Dans une session Cloud, ne redirigez pas `TMPDIR` vers un
chemin très long : Wine échoue alors à lancer l'installateur pendant la construction (constaté le 2026-10-02).

## Autres possibilités, si vous le souhaitez plus tard

Une intégration continue Windows reste possible sans GitHub Actions (par exemple Azure Pipelines, qui propose des
agents Windows), mais elle suppose de créer et relier un compte : ce n'est pas nécessaire pour avancer.
