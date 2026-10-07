# Project OS — lancement parallèle local Devin

Vérifié le 7 octobre 2026 sur le poste de développement.

Le script proposé dans l'ancienne conversation n'était pas enregistré sur disque.
`launch-project-os-devin.ps1` a donc été créé à la racine du dépôt. Le lanceur
applicatif existant `tools/devin-local.ps1` a été adapté aux worktrees.

## Utilisation

Dans PowerShell, depuis le dépôt Project OS :

```powershell
# Afficher la base, les branches et les dossiers, sans rien écrire.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\launch-project-os-devin.ps1 -Action Plan

# Créer les trois worktrees isolés, sans lancer Devin.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\launch-project-os-devin.ps1 -Action Preparation

# Créer/réutiliser ces worktrees, préparer chacun et démarrer les sessions simultanément.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\launch-project-os-devin.ps1 -Action Lancement -PreparerDependances

# Consulter les phases, codes de sortie, journaux et worktrees.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\launch-project-os-devin.ps1 -Action Statut
```

`-PreparerDependances` est facultatif : il installe les dépendances et Electron puis
construit chaque copie. Sans lui, les agents signalent les dépendances absentes ou
préparent uniquement leur copie. Trois installations complètes consomment de la
mémoire, du réseau et du disque ; réduire le groupe si nécessaire.

Pour sélectionner les rôles, appeler le script depuis PowerShell directement :

```powershell
& .\launch-project-os-devin.ps1 -Action Plan -Chantiers Q,S,CTRL,K
```

Les rôles actifs sont lus dans `docs/chantiers/README.md` ; les tâches dans
`docs/coordination/SUIVI_LOCAL.md`. Les fiches et références historiques sont
conservées. Une référence historique absente provoque une erreur explicite.

## Première vague adaptée à l'état constaté

- Q : tests qualité existants sur une copie isolée, inventaire des anomalies.
- S : comparaison du guide avec « Mon travail », la charte et les icônes ; proposition de corrections.
- CTRL : revue indépendante des travaux livrés, des branches non intégrées et des prochaines attributions.

Cette première vague examine et vérifie le produit ; elle n'autorise pas de
modification des fichiers suivis. Chaque session écrit son rapport dans son
dossier de suivi local. Elle reste indépendante des deux autres.

K conserve le reste de L1 puis L2–L7 ; L5/L7 nécessitent les moments B prévus.
M et N possèdent déjà leurs branches locales. Le script refuse d'en créer des
auteurs concurrents : lors de l'inspection, M avait des modifications non
commitées dans `project-os-wt/k-retrait`, et N avait livré `8af6ecbd`.
Une autre session les a ensuite intégrées dans l'assemblage (`afef7f9e`).
Le script ne fige pas ces statuts : les références sont relues à chaque exécution.
G, L et U n'ont pas de nouvelle relance démontrée dans le suivi local ; O/P/R
nécessitent d'abord la vérification de l'inventaire. Les huit chantiers génériques
de l'ancienne proposition ne sont pas réintroduits.

## Réalisation après contrôle du périmètre

Une mission de développement doit satisfaire
`docs/chantiers/controle/PROCEDURE.md` (contrôle complet, références actualisées,
revue indépendante et attribution claire). Le lanceur accepte une revue locale
JSON avec `-RevueFile`. Elle doit citer le commit de base exact, le relecteur,
le verdict et une mission bornée avec fichiers autorisés pour chaque rôle :

```json
{
  "BaseCommit": "REMPLACER_PAR_LE_HASH_COMPLET_REEL",
  "Reviewer": "IDENTITE_DU_RELECTEUR_INDEPENDANT",
  "Verdict": "aucun chevauchement trouve",
  "Missions": [
    { "Role": "S", "Mission": "MISSION_EFFECTIVEMENT_RELUE", "Files": ["docs/guide/**", "docs/chantiers/S-guide.md"] }
  ]
}
```

Ce format transmet une revue déjà effectuée ; il ne remplace pas la procédure ni
une preuve de livraison. Sans revue, les sessions restent à l'inventaire et aux
tests existants. Une réalisation refuse une base avec changements non commités.
Les restrictions des missions sont des consignes aux agents ; Windows ne fournit
pas ici de confinement système distinct par worktree. Les modes de permissions
CLI habituels restent actifs (`smart` par défaut, paramétrable).

## Isolation et conservation

- Dépôt et HEAD résolus par Git ; aucune utilisation automatique de `main`.
- Racine des worktrees dérivée de ceux déjà présents près du clone. Sur ce poste :
  `C:\Users\utilisateur\Documents\devin\project-os-wt`.
- Branche dérivée de la branche historique du rôle et du commit de base ; chemin
  dérivé du rôle et de ce commit. Le plan montre les noms exacts avant création.
- Réutilisation seulement des worktrees créés par ce lanceur, propres, non
  verrouillés et encore sur leur commit initial. Toute collision est refusée.
- Chaque copie a ses propres dépendances, sorties de build, caches, profil,
  espaces et verrou applicatif. Aucun partage de `node_modules`.
- Verrou par rôle, contrôle PID/date et verrou d'orchestration pour éviter un
  second lancement accidentel, y compris sur une nouvelle base.
- Pas de stash, reset, nettoyage, merge, rebase, commit automatique ou push.
  Les modifications du clone sont signalées et conservées ; elles ne sont pas
  copiées dans les nouveaux worktrees, qui partent du commit sélectionné.

`tools/devin-local.ps1` utilise `git rev-parse --absolute-git-dir`, et non le
dossier Git commun. Le clone principal conserve exactement ses chemins
`.git/devin-local/profil` et `espaces` ; un worktree utilise son dossier Git
administratif propre. `-RepoPath` permet d'utiliser le lanceur corrigé depuis
le clone principal sans modifier les copies existantes :

```powershell
& .\tools\devin-local.ps1 -Action Verification -RepoPath 'CHEMIN_EXACT_DU_WORKTREE'
```

Missions, configuration, journaux, export de conversation et état sont dans
`<git-common-dir>/devin-parallel/<rôle>-<commit>/<identifiant-exécution>/`.
Conserver les exports comme des données de développement locales.

## CLI vérifié et validation

CLI constaté :
`C:\Users\utilisateur\AppData\Local\Programs\Devin\resources\app\extensions\windsurf\devin\bin\devin.exe`,
version `3000.10.48`. Il n'était pas dans le PATH du terminal.
Le script cherche le CLI dans le PATH puis dans l'installation Desktop du profil
courant ; `-DevinPath` permet de fournir un autre emplacement. Il vérifie les
options `--prompt-file` et `--print` dans l'aide avant de créer/lancer le groupe.
Il ne confond pas le CLI embarqué avec `Devin.exe`, l'application graphique.

Chaque enfant démarre une nouvelle session, sans `--continue` ni `--resume`, avec
un fichier de mission et un export distinct. Tous les processus sont démarrés
sans attente de la fin du précédent et restent actifs après le retour du lanceur.
Un processus créé n'est pas à lui seul la preuve d'une session Devin connectée :
la phase et les journaux exposent les échecs de connexion, de permissions ou de
préparation. Il n'y a pas de contournement des permissions `dangerous`.

Validation effectuée : syntaxe PowerShell 5.1, mode Plan sur le dépôt réel, revue
indépendante technique et essais dans un dépôt temporaire. Trois CLI simulés se
sont exécutés en parallèle ; isolation des dossiers/profils/caches, chemins avec
espaces et accents, relancement en double, worktree modifié et branche M
préexistante ont été contrôlés. Le vrai lanceur applicatif a exécuté une
vérification minimale dans un worktree avec cache npm isolé.

Aucune vraie session Devin de chantier, installation de dépendances Project OS
ou suite complète du produit n'a été lancée pour valider ce changement.
L'authentification et les limites du compte Devin restent vérifiables au lancement.
Source officielle du fonctionnement local et du mode `-p` :
[Devin CLI](https://devin.ai/cli).
