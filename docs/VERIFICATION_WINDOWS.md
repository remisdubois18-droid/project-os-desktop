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

**Version à vérifier : 0.4.0**, construite dans le Cloud depuis le commit `22b9997` de `claude/cool-curie-c6snmd`
(installateur `Project-OS-Setup-0.4.0.exe`, SHA-256 `500293F2B76679AD00E248BB037E1B80E0553B37C98D58A9A9FFBA318AE2665F`). Par rapport à 0.3.0, elle ajoute l'import d'un
projet déjà commencé (CSV, XLSX), les extensions déclaratives, les connecteurs par fichiers (tableur d'échange CSV,
agenda ICS), les sections de la fiche projet, les transitions propres à certains types, le contrôle des blocs de
modules, l'unité des capacités, les dates prévues des jalons dans les références, le signalement du contenu actif
des modèles DOCX, l'export lisible complet (toutes les tables) et les relances de fiabilité. Limites connues de cette
version : pour une ligne nouvelle du tableur d'échange, les valeurs écrites dans le fichier (état initial, valeurs par
défaut) ne sont pas encore toutes annoncées avant confirmation, essayez donc ce connecteur sur une copie de votre
fichier ; une méthode dont la clé est très longue ne peut pas encore être partagée dans une extension. L'installateur 0.3.0 et les précédents
sont périmés : ne pas les utiliser pour cette recette. Un espace ouvert avec 0.4.0 est refusé par 0.3.0 (« Cet espace
a été créé ou modifié par une version plus récente du logiciel ») ; un espace de 0.3.0 est mis à jour à l'ouverture
par 0.4.0, après une sauvegarde automatique (fichier `avant-migration-….posbackup` dans le dossier `files\backup\auto` de l'espace).
**Rien de ce qui suit n'est vérifié sur Windows tant que vous ne l'avez pas exécuté.**

Fichiers : les morceaux `Project-OS-Setup-0.4.0.exe.part1`, `.part2`, etc., `assembler-installateur.cmd`, et
`exemple-methode-documentaire.json` (aussi dans le dépôt : `docs/exemples/`). Il vous faut Microsoft Word.

### 1. Installation et parcours de base

| # | Action | Résultat attendu |
|---|---|---|
| 1 | Placer les fichiers dans un même dossier, double-cliquer `assembler-installateur.cmd` | [« Installateur reconstitué et vérifié », empreinte affichée] |
| 2 | Lancer `Project-OS-Setup-0.4.0.exe` ; si Windows affiche « Windows a protégé votre ordinateur » : **Informations complémentaires → Exécuter quand même** (installateur non signé, décision R-05) | [Installation dans votre profil, sans droits administrateur] |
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
| 10 | Menu « Modèles de documents » → « Importer un modèle… » → Parcourir… → `Modèle recette.docx` ; Méthode = « Méthode simple — exemple documentaire (1.0.0) », Type de document = « Document » ; laisser la case « Retirer les métadonnées identifiantes… » telle qu'elle est proposée ; Importer | [Modèle « Modèle recette » : 2 emplacements détectés ; les métadonnées identifiantes éventuelles du fichier sont signalées] |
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
