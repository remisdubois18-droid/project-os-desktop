# Vérification sur Windows (sans GitHub Actions)

Vous ne disposez pas de GitHub Actions : la vérification Windows se fait donc en deux temps.

| Étape | Où | Ce qui est prouvé |
|---|---|---|
| Construction de l'installateur `Project-OS-Setup-<version>.exe` | Session Cloud (Linux + Wine) : `npm run dist:win` | L'installateur NSIS se construit à partir du code intégré. |
| Exécution de l'application Windows | **Votre PC Windows** (option A ou B ci-dessous) | Installation, lancement, parcours réels, persistance après redémarrage. |

Ce qui a été tenté puis écarté, pour mémoire : exécuter l'application Windows sous Wine dans le Cloud. L'installateur
s'y construit, mais l'application Windows n'y est pas observable (fenêtre non rendue, port de pilotage injoignable).
Un succès sous Wine n'aurait de toute façon pas valeur de preuve sur Windows.

## Option A — Recette courte (environ 15 minutes, aucun outil de développement)

**Version à vérifier : 0.6.0**, construite dans le Cloud depuis le commit `4ca40ef` de `claude/cool-curie-c6snmd`
(installateur `Project-OS-Setup-0.6.0.exe`, SHA-256 `32EE660137238977E28CB9A4D4413C8FDE20715C0C34887FF1BCBE465BF17189`).
Par rapport à 0.5.0, elle ajoute : un tableau de bord de projet composé par la méthode (Studio, onglet « Tableau de
bord ») ; une aide facultative à la relecture du contenu visible d'un modèle avant partage ; un connecteur vers un
classeur Excel (`.xlsx`) dont seules les cellules synchronisées changent (section 5 ci-dessous) ; l'arrêt de
l'application attendu quand un espace est en cours d'ouverture ; une sauvegarde qui contient un nom de fichier réservé
par Windows (`nul.txt`…, espace créé sous macOS ou Linux) refusée à la restauration avec une explication, avant toute
écriture. Même schéma de données que 0.5.0 : aucune mise à jour d'espace à l'ouverture. L'installateur 0.5.0 et les
précédents sont périmés : ne pas les utiliser pour cette recette.
**Rien de ce qui suit n'est vérifié sur Windows tant que vous ne l'avez pas exécuté.**

Fichiers : les morceaux `Project-OS-Setup-0.6.0.exe.part1`, `.part2`, etc., `assembler-installateur.cmd`, et
`exemple-methode-documentaire.json` (aussi dans le dépôt : `docs/exemples/`). Il vous faut Microsoft Word (et Excel pour la section 5, facultative).

### 1. Installation et parcours de base

| # | Action | Résultat attendu |
|---|---|---|
| 1 | Placer les fichiers dans un même dossier, double-cliquer `assembler-installateur.cmd` | [« Installateur reconstitué et vérifié », empreinte affichée] |
| 2 | Lancer `Project-OS-Setup-0.6.0.exe` ; si Windows affiche « Windows a protégé votre ordinateur » : **Informations complémentaires → Exécuter quand même** (installateur non signé, décision R-05) | [Installation dans votre profil, sans droits administrateur] |
| 3 | Lancer « Project OS » depuis le menu Démarrer | [Écran « Créer un espace de travail », aucune connexion demandée] |
| 4 | Créer l'espace « Recette » (dossier proposé) | [Menu latéral « Espace : Recette »] |
| 5 | « Nouveau projet » → « Méthode simple » → Continuer → nom « Essai » → Créer | [Badge « Méthode simple · v1.3.0 »] |
| 6 | « + Action » → titre « Première action », échéance = aujourd'hui → Créer ; onglet Kanban : glisser A-1 vers « En cours » | [A-1 dans « En cours »] |
| 7 | Fermer complètement l'application puis la relancer | [Espace « Recette » rouvert ; A-1 toujours « En cours » ; onglet Historique : création et passage avec votre nom] |

### 2. Document réel dans Word (UC-25, UC-26, UC-28)

| # | Action | Résultat attendu |
|---|---|---|
| 8 | Menu « Méthodes » → « Importer un pack… » → Parcourir… → `exemple-methode-documentaire.json` → Importer | [« Méthode simple — exemple documentaire » v1.0.0 au catalogue ; c'est un **exemple non validé**] |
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
| 19 | Projet « Essai » : ouvrir A-1 et lui donner une échéance dans la semaine ; menu « Connecteurs » → « Nouvelle connexion » → nom « Agenda essai », choisir « Agenda (ICS) » et le projet « Essai » → « Nouveau fichier… » → `agenda-essai.ics` dans Documents → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » | [« Synchronisation de « Agenda essai » appliquée » ; fichier `agenda-essai.ics` écrit ; synchronisation visible dans l'historique de la connexion] |
| 20 | Ouvrir `agenda-essai.ics` avec l'application Calendrier de Windows ou Outlook | [L'échéance de A-1 apparaît comme un événement « journée entière » à la bonne date] |

### 5. Classeur Excel synchronisé (UC-39, écart EC-30, facultatif)

| # | Action | Résultat attendu |
|---|---|---|
| 21 | Dans Excel : nouveau classeur, feuille renommée « Suivi » ; ligne 1 : `Référence`, `Titre`, `Statut`, `Calcul` ; ligne 2 : Titre « Première action », Statut « À faire », et dans « Calcul » une formule quelconque (par exemple `=1+1`) ; mettre la ligne 1 en gras ; enregistrer `suivi-essai.xlsx` dans Documents, fermer Excel | [Classeur enregistré] |
| 22 | Project OS : « Connecteurs » → « Nouvelle connexion » → nom « Classeur essai », « Tableur d’échange (CSV ou Excel) », projet « Essai » → « Fichier existant… » → `suivi-essai.xlsx` ; « Feuille synchronisée » = « Suivi » ; ne laisser cochés que « Titre » et « Statut » → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » | [L’analyse cite « feuille « Suivi » » et rappelle qu’une formule n’est jamais remplacée ; A-1 est reconnue par son titre ; « Synchronisation de « Classeur essai » appliquée »] |
| 23 | Ouvrir `suivi-essai.xlsx` dans Excel | [**Aucun message de réparation** ; A2 = « A-1 » ; Statut = « En cours » (état de A-1) ; la formule de « Calcul » est conservée ; la ligne 1 reste en gras] |

### 6. Espace sur un lecteur réseau (UC-02, facultatif)

| # | Action | Résultat attendu |
|---|---|---|
| 24 | Si vous disposez d'un lecteur réseau (lettre réseau ou `\\serveur\partage`) : « Changer d'espace » → créer l'espace « Réseau » dans un dossier de ce lecteur | [Bandeau « Espace rangé dans un dossier réseau. Il s'utilise par une seule personne à la fois… » ; l'espace s'utilise normalement] |
| 25 | Si un second PC voit ce lecteur : sur le premier PC, espace « Réseau » ouvert, arrêter l'application par le Gestionnaire des tâches (« Fin de tâche » : le verrou reste, comme après un arrêt brutal) ; puis ouvrir l'espace sur le second PC | [Panneau « Espace ouvert sur un autre poste » avec le nom du premier PC, votre nom et la date ; le bouton « Reprendre l'espace sur ce poste » reste inactif tant que la case de confirmation n'est pas cochée ; après reprise, le journal montre « Reprise de l'espace »] |

### 7. Coffre des secrets du poste (UC-40, facultatif ; M-4)

| # | Action | Résultat attendu |
|---|---|---|
| 26 | « Fournisseurs » → ajouter un fournisseur local (par exemple un serveur compatible installé sur ce PC) ou un fournisseur de test ; enregistrer une clé | [Clé enregistrée ; elle n'est jamais réaffichée (« clé enregistrée ») ; aucun fichier de l'espace ne la contient] |
| 27 | Fermer et relancer l'application | [La clé est toujours présente (« clé enregistrée »), relue depuis le coffre de Windows] |
| 28 | Si le coffre de Windows est indisponible (session sans profil, par exemple) | [Refus explicite d'enregistrer une clé ; rien n'est écrit en clair] |

Transmettez à la coordination les numéros d'étape en écart (une capture d'écran suffit) : c'est la preuve attendue
pour R-01 et R-10 du registre de décisions (`docs/coordination/REGISTRE_DECISIONS.md`).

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

L'application reste installée après le script ; désinstallation par *Paramètres → Applications → Project OS*.
Les données de test sont créées dans des dossiers temporaires et n'affectent pas vos espaces.

## Construire l'installateur dans une session Cloud

```bash
sudo bash scripts/cloud/install-wine.sh   # une fois par session (Wine 32/64 bits, ~1 Go)
npm run dist:win                          # → release/Project-OS-Setup-<version>.exe
node scripts/split-installer.mjs          # → release/parts/ : morceaux < 30 Mo + assembler-installateur.cmd
```

Sous Windows, `npm run dist:win` fonctionne sans Wine.

## Autres possibilités, si vous le souhaitez plus tard

Une intégration continue Windows reste possible sans GitHub Actions (par exemple Azure Pipelines, qui propose des
agents Windows), mais elle suppose de créer et relier un compte : ce n'est pas nécessaire pour avancer.
