# Relance 1 de la tranche s36a2 (moment C, CH-359)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-s36a2` (tête `e2ef19490`).
Verdict : **prête avec corrections**, aucun point bloquant. Sur l'essentiel, la relecture est sûre : aucune écriture hors du temporaire,
noms d'entrée contrôlés, aucun lien suivi, aucune écriture dans un espace, mot de passe jamais journalisé ; `verifyProjectDossier` suit
le modèle de `backup.inspect`.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/s36a2.md`. Commence par fusionner
`origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce que chaque
point touche, puis tout le § 5 de ta consigne, `npm run lint:boundaries` (conforme attendu) et tout `tests/unit/`.

**Extension d'attribution (CH-359)** : `src/renderer/features/backup/index.tsx` (entrées `welcomeActions` et `projectSheetPanels`
seulement) ; `src/renderer/shell/welcome-actions.tsx` (la phrase d’explication de l’accueil, l. 19 environ, seulement) ;
`src/backend/modules/backup/archive.ts` (export de `freeSpace` et de la borne totale, sans changer leur règle).

## R1. Sécurité : borne de taille avant toute lecture ou extraction

Aucune borne avant lecture (`project-dossier.ts:727-783`) : un `.zip` forgé qui déclare 200 Go (flux de zéros) et qu'on choisit
d'extraire remplit le disque. La restauration a déjà la borne et le contrôle de place (`archive.ts:661-690`).
- Pièce dont la taille déclarée par l'archive diffère de `size` dans `dossier.json` : « altérée » sans la lire (taille d'abord, comme
  x-b1 et s36a1).
- Total déclaré (entrées fixes et pièces) au-delà de `BACKUP_MAX_TOTAL_BYTES` : refus avant toute écriture.
- Place libre insuffisante pour l'extraction : refus clair, par `freeSpace` exporté d'`archive.ts` (aucune copie).
- `index.html`, `journal.csv` et `dossier.json` bornés de même ; `dossier.json` au-delà de 64 Mo : « trop volumineux » (pas
  « endommagé »).
- Essais et mutations (borne retirée → rouge).

## R2. Pannes disque traduites

`mkdirSync(temp)` (`:776`) et `readdirSync(path)` (`:636`) entrent dans le `try` qui traduit les pannes (ou passent par
`explainDestinationFailure`). Messages justes aussi pour : parent de la destination qui est un lien (`:638-639`), « chemin complet du
fichier » dit pour un dossier (`:630`), deux noms de même casse (« deux fichiers portent le même nom », `:712`).

## R3. Archive déchiffrée en `.zip` et entrées inattendues

En mode `.zip`, une archive qui porte des entrées refusées (`../evade.txt`, absolues, lecteurs) n'est pas recopiée : refus dit
(« ce dossier contient des fichiers hors de sa structure ; utilisez « L'extraire dans un dossier » »). Destination `.zip` égale au fichier
lu : refus.

## R4. Frontières et accueil (passages n° 3 et n° 4)

La coordination a ajouté le point d'extension `FeatureModule.projectSheetPanels` (`ProjectSheetPanel`, contexte `{ project:
ProjectContext }`) et `projectSheetPanels()` du registre.
- `ProjectSheet.tsx` rend `projectSheetPanels()` près de « Clôturer » au lieu d'importer `features/backup`.
- `backup/index.tsx` déclare le raccourci (`projectSheetPanels`) et le bouton de l'accueil sans espace (`welcomeActions`,
  `WelcomeDossierOpen`) ; phrase d'explication de l'accueil à jour.
- e2e du poste B : bouton de l'accueil, puis la même fenêtre (plus l'appel du pont).

## R5. Essai croisé avec r3-avant

`tests/integration/mandat-s36a2-pieces-jointes.test.ts:57` crée `access_link` par `ALTER TABLE` ; r3-avant l'ajoute par migration :
sur l'assemblage, « duplicate column ». Ne crée la colonne que si elle manque (`PRAGMA table_info`). La coordination ajoutera l'essai sur
la vraie colonne par l'API des réunions (passage n° 5) ; écris dans ta note sa forme exacte, événements et `journal.csv` compris.

## R6. Réplication : chemin local

`tests/unit/capture-declarations.test.ts` est rouge sur l'assemblage : `backup.verifyProjectDossier.output.destination` est un chemin
local imbriqué. Déclare la méthode non captée (comme les méthodes qui examinent une sauvegarde) ou retiens le paramètre, selon la règle
du fichier ; rejoue l'essai.

## R7. Note et textes

- « Relance au milieu » de l'e2e : entre deux opérations seulement ; dis-le (ou joue un arrêt pendant l'extraction).
- Passage n° 4 : décrit le point d'extension retenu.
- Texte de la carte d'export (`ProjectDossierExport.tsx:126`) : cite les pièces jointes.
- Limites : pièce altérée extraite à côté des conformes sans marque écrite dans le dossier ; `index.html` sans empreinte.
- Statut : plus « partiel » si R4 est vert.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
