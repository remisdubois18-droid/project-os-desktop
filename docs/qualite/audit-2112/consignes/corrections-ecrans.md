# Consigne de chantier — Corriger les défauts importants : écrans et parcours

Suite de la vérification des corrections (`docs/qualite/audit-2112/VERIFICATION.md`). Chantier préparé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `corrections-ecrans`
- Branche : `claude/audit2112-corrections-ecrans` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen. Niveau 2 : règles métier et plusieurs écrans, sans changement de structure des données.
- But : corriger V-05, V-06, V-10, V-12, V-14, V-15, V-17, V-18, V-19 et V-20, les points d'écran de V-21, et les essais d'écran de V-22 ; confirmer que V-16 est réglé.

## Ordre de travail

1) V-05 et V-06 (un compte rendu ou un changement de version faux). 2) V-10. 3) V-12, V-14, V-15, V-17. 4) V-16, V-18 à V-22. Une seule demande, un commit par groupe. Pour chaque défaut reproductible : un essai rouge avant la correction, vert après. Lis la fiche du défaut dans `VERIFICATION.md` : le geste, le résultat et la cause y sont.

## Fichiers

Attribués à ce chantier :

- src/core/meetings/minutes.ts, src/core/domain/migration.ts (`suggestState`), src/core/ui/how-to.ts
- src/renderer/features/projects/MigrationPanel.tsx, ProjectPage.tsx (barrière d'erreur, onglet mémorisé, lien vers les éléments supprimés)
- src/renderer/features/studio/WizardPages.tsx, PackDialogs.tsx et le choix de la méthode de « Nouveau projet »
- src/renderer/features/meetings/ (étape de transcription, résumé de compte rendu)
- la page Budget et les cartes du tableau de bord, pour V-19 seulement
- docs/guide/NOUVEAUTES.md et les pages du guide touchées

Partagés avec un autre chantier (zone limitée) :

- le menu du projet dans `ProjectPage.tsx` et les attributs de lecture d'écran : Accessibilité. Garde tes changements courts et intègre `main` souvent.
- `ItemEditor.tsx` : essai seulement (V-16).

À ne pas modifier : les feuilles de style (Apparence, Accessibilité), src/backend/, `KanbanView.tsx`, le verrouillage (`corrections-donnees`).

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (au moins la fusion de la demande 180). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (les vagues 1 à 5 en ont déjà corrigé une partie, même sans le dire). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance les contrôles (`npm run typecheck`, `lint`, `lint:boundaries`, `lint:taille`, `lint:docs`) et les essais des modules touchés. La suite Vitest complète tourne sur GitHub à chaque demande : inutile de la refaire en local. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus 5.6 distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Quota : pas d'essai programmé ni récurrent, pas de passage complet répété sans raison, une seule relance d'un contrôle GitHub.
- Numéro de décision : n'en prends pas toi-même ; la coordination les attribue à l'intégration (écris le texte proposé dans la demande).
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »).


## Défauts à corriger

### V-05 — La note d'un point « incertain » manque dans le compte rendu validé (NOV-07)

- Constat : méthode « Agile itératif », réunion de planification : une note écrite sous un point coché « incertain » n'est ni dans le compte rendu ni signalée. 27 types de réunion sur 34 sont touchés : ceux sans rubrique « Points incertains ».
- Cause : la rubrique des faits (src/core/meetings/minutes.ts) écarte toujours les notes d'un point incertain ; le cas « pas de rubrique Points incertains » n'est prévu que pour la transcription (`here`).
- À tenir : une note écrite figure toujours dans le compte rendu, une seule fois, avec la mention que le point est incertain. Même règle pour les trois sources (notes, transcription, changements d'état) et pour les 34 types de réunion fournis : essai qui les parcourt tous. Les comptes rendus déjà validés ne changent pas.

### V-06 — Changer de version propose « Bloquée » pour les actions « En cours » (STU-04, non réglé)

- Constat : méthode copiée, « En cours » retiré, « Examiner le passage » : « Bloquée » est déjà choisie. Même résultat sur 12 listes de statuts fournies.
- Cause : `suggestState` prend le seul statut restant de la même catégorie ; « En cours » et « Bloquée » sont seuls dans la leur.
- À tenir : aucune présélection quand le sens peut changer. Le plus sûr : ne proposer d'office qu'un statut de même nom, et laisser la personne choisir le reste, avec le nombre d'éléments concernés. Si tu gardes une proposition par catégorie, prouve-la sur toutes les listes de statuts fournies (essai qui les parcourt), sans jamais proposer un statut d'arrêt, d'annulation ou de fin à la place d'un statut de travail.

### V-10 — Un onglet de projet en panne bloque tout le projet (RCI-02)

- Constat : l'affichage de l'onglet Historique échoue ; le menu du projet disparaît et le projet se rouvre sur l'onglet en panne jusqu'à la relance de l'application.
- À tenir : la panne reste dans l'onglet (barrière d'erreur déjà écrite, à poser autour du panneau de `ProjectPage.tsx`), le menu reste utilisable, l'onglet en panne n'est pas retenu comme onglet de réouverture. Parcours dans l'application assemblée pour un onglet et pour une fenêtre de dialogue.

### V-12 — « À quels projets s'applique-t-elle ? » se perd sans avertissement (STU-02)

- À tenir : le texte est gardé dans le brouillon quand la méthode a une place pour lui ; sinon l'avertissement déjà en place pour les autres réponses le cite.

### V-14 — Le lieu de traitement manque avant deux envois (FDP-07)

- Envoi de la voix (étape de transcription) et résumé de compte rendu : employer le bloc déjà commun (`ProcessingPlace.tsx`). Cherche les autres envois à un service extérieur et donne la liste, avec ou sans le bloc.

### V-15 — « Voir les éléments supprimés » ne marche qu'une fois (NOV-19)

- À tenir : suivre deux fois le même lien change deux fois l'écran, pour ce lien et pour tout lien direct vers une rubrique du projet déjà ouvert.

### V-16 — Supprimer une fiche perd la saisie non enregistrée (NOV-19) : à confirmer

- La demande 180 (D-478) enregistre la fiche avant de la supprimer. Vérifie-le dans l'application assemblée : saisir, supprimer aussitôt, « Annuler » : la saisie est là. Un essai le garde. Corrige seulement s'il échoue.

### V-17 — Deux méthodes de même nom restent possibles à l'import (STU-06)

- À tenir : l'aperçu de l'import prévient et propose un autre nom, comme la copie ; « Nouveau projet » dit l'origine des deux cartes de même nom, comme la galerie.

### V-18 — Des fiches des réglages avancés restent très longues (ERG-01)

- Commence par l'essai : il mesure la version 1.0.0, il doit mesurer la version livrée. Puis replie par groupes les fiches qui dépassent (jusqu'à 5,7 écrans et 92 champs dans la Méthode par phases). Ne relève pas la limite de l'essai pour le faire passer ; si une fiche ne peut pas tenir, explique pourquoi et cite-la.

### V-19 — Des alertes sont repliées sans signal (NOV-12, ERG-11)

- À tenir : tout bloc replié qui contient une alerte le dit sur sa ligne de titre, avec le nombre. Budget (« Détail des calculs »), cartes Budget et Risques du tableau de bord, et l'état des projets sous « Détails par projet » (NOV-13).

### V-20 — Une page vide garde son long texte (NOV-05)

- Une rubrique sans donnée montre une phrase et son geste, le reste dans le repli d'aide déjà commun (`MoreHelp`). Pars de « Communications » (1 145 px, 263 mots), puis mesure les autres rubriques du projet sur un projet neuf et traite celles qui dépassent un écran.

### V-21 — Points d'écran sans conséquence immédiate

- une valeur perdue s'affiche en code (« haute » au lieu de « Haute ») au changement de version (`MigrationPanel.tsx`) ;
- l'aide dit « Publiez-le » alors que le bouton s'appelle « Valider le compte rendu » (`how-to.ts:74`) : relis les douze fiches contre les boutons réels, et écris un essai qui compare les noms cités ;
- « Votre méthode est à jour » ne s'affiche pas quand la lecture des versions a échoué ;
- au Planning, un filtre qui cache tout le dit et propose de le retirer.

### V-22 — Essais qui manquent, partie écrans

- « Annuler » après une suppression : vérifier l'élément revenu, pas seulement le message ;
- l'accueil d'un poste neuf qui propose la restauration (`Welcome.tsx`).

## Compte rendu attendu en plus

Pour V-05, V-06 et V-10 : une phrase pour rémis disant ce qui pouvait arriver et ce qui ne peut plus arriver.
