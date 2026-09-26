# Vérification sur Windows (sans GitHub Actions)

Vous ne disposez pas de GitHub Actions : la vérification Windows se fait donc en deux temps.

| Étape | Où | Ce qui est prouvé |
|---|---|---|
| Construction de l'installateur `Project-OS-Setup-<version>.exe` | Session Cloud (Linux + Wine) : `npm run dist:win` | L'installateur NSIS se construit à partir du code intégré. |
| Exécution de l'application Windows | **Votre PC Windows** (option A ou B ci-dessous) | Installation, lancement, parcours réels, persistance après redémarrage. |

Ce qui a été tenté puis écarté, pour mémoire : exécuter l'application Windows sous Wine dans le Cloud. L'installateur
s'y construit, mais l'application Windows n'y est pas observable (fenêtre non rendue, port de pilotage injoignable).
Un succès sous Wine n'aurait de toute façon pas valeur de preuve sur Windows.

## Option A — Recette manuelle (5 minutes, aucun outil de développement)

1. Récupérez l'installateur `Project-OS-Setup-<version>.exe`. La session Cloud le transmet en **morceaux de moins de
   30 Mo** (limite de transfert) accompagnés de `assembler-installateur.cmd` : placez tous les fichiers dans un même
   dossier et double-cliquez sur ce script ; il reconstitue l'installateur et **vérifie son empreinte SHA-256**
   (fichier supprimé en cas d'écart). Vous pouvez aussi le construire avec l'option B.
2. Lancez-le. L'installateur n'est pas signé (choix de distribution non arbitré) : si Windows affiche
   « Windows a protégé votre ordinateur », cliquez sur **Informations complémentaires** puis **Exécuter quand même**.
   L'installation se fait dans votre profil, **sans droits administrateur** ; vous pouvez choisir le dossier.
3. Parcours à vérifier (résultat attendu entre crochets) :

| # | Action | Résultat attendu |
|---|---|---|
| 1 | Lancer « Project OS » depuis le menu Démarrer | [Écran « Créer un espace de travail », aucune connexion demandée] |
| 2 | Créer l'espace « Test » (dossier proposé dans Documents\Project OS) | [Menu latéral « Espace : Test », « Aucun projet »] |
| 3 | « Nouveau projet » → cocher « Méthode simple » → Continuer → nom « Essai » → Créer | [Badge « Méthode simple · v1.0.0 »] |
| 4 | « + Action » → titre « Première action », Début et Échéance = aujourd'hui → Créer | [Ligne A-1 « À faire » dans l'onglet Actions] |
| 5 | Onglet Kanban : glisser A-1 vers « En cours » | [A-1 dans la colonne En cours] |
| 6 | Onglets Planning puis Calendrier | [Barre A-1 au planning ; A-1 à la date du jour] |
| 7 | Onglet Actions | [A-1 affichée « En cours »] |
| 8 | Fermer complètement l'application puis la relancer | [L'espace « Test » est rouvert automatiquement] |
| 9 | Ouvrir le projet « Essai » | [A-1 toujours « En cours »] |
| 10 | Onglet Historique | [Création et passage « À faire → En cours » avec votre nom] |

Indiquez à la session de coordination les numéros d'étape en écart (une capture d'écran suffit).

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
