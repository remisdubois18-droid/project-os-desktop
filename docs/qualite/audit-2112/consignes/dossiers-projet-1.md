# Consigne de chantier — Un dossier par projet, lot 1 : le dossier, ses états, ses documents

Première tranche de l'étude `docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md` (tranches 2 et 3, forme 1), après les réponses du propriétaire du 22/12/2026 (D-485). Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `dossiers-projet-1`
- Branche : `claude/dossiers-projet-1` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Contrat difficile à changer ensuite et déplacement de fichiers : au niveau 3 de la grille, tenu par Opus effort élevé (choix du propriétaire : tout sous Opus 5.6).
- But : un projet peut avoir son propre dossier, où la personne veut ; ses documents, comptes rendus et pièces jointes y vivent, lisibles dans Word et l'Explorateur, sans jamais perdre un fichier.

## Ce qui est décidé, ce qui ne l'est pas

- Décidé (D-485) : forme 1 (la base reste dans l'Espace de travail) ; **toute la documentation du projet se récupère sans Project OS par une personne qui a accès au dossier** : documents, comptes rendus et pièces jointes y sont lisibles ; les anciennes versions et la copie complète du projet y seront chiffrées ; le son, les transcriptions, les notes privées, les temps, les affectations et les taux restent dans l'Espace de travail ; rien ne bouge à la mise à jour, chaque projet se déplace quand la personne le veut, avec retour possible ; la sauvegarde prend l'Espace de travail et les dossiers de projet joignables.
- **Pas dans ce lot** : tout chiffrement dans le dossier du projet, la copie complète déposée, les anciennes versions. Prévois leur place dans le contrat (`.project-os/`), sans rien y écrire.
- Les mots de l'écran « Espace de travail » et « volets » seront changés partout à la fin par un autre chantier : emploie-les dans tes textes neufs, ne reprends pas les anciens.

## Ordre de travail : trois demandes

### Demande A : le contrat et les états, sans écran

1. **Rangement** : une table de plus (un projet, son dossier, l'identifiant de la fiche, les dates utiles), dans un module à part ; jamais échangée dans le fichier d'un projet (le chemin ne vaut que sur ce poste).
2. **Fiche d'identité** `projet-project-os.json` dans le dossier : format et version, identifiant propre au dossier, identifiant et nom du projet, identifiant de l'Espace de travail d'origine, date. En clair, sans nom de compte ni d'ordinateur. Contrat strict, lecture bornée, une version plus récente est refusée sans être modifiée.
3. **Sous-dossiers** : `Documents/`, `Comptes rendus/` et `Pièces jointes/` pour la documentation lisible ; `.project-os/` pour l'application. Le dossier choisi peut déjà contenir des fichiers de l'entreprise, y compris un sous-dossier de même nom : l'application n'écrit que dans ces quatre sous-dossiers, plus la fiche, et ne touche jamais à un fichier qu'elle n'a pas posé.
4. **États d'un projet**, un seul à la fois, dits en mots simples : rangé dans l'Espace de travail ; dossier joignable ; joignable en lecture seule ; injoignable (lecteur ou serveur absent) ; introuvable (l'emplacement répond, le dossier n'y est plus) ; dossier d'un autre projet. Contrôle asynchrone et borné dans le temps : un partage coupé ne bloque ni l'ouverture ni l'écran.
5. **Choix du dossier** : règles déjà écrites pour les dossiers trop larges ou du système (`refuseBroadFolder`, D-425, D-461) et pour les accords de chemin (SAP-02, SAP-03) ; refus d'un dossier placé dans l'Espace de travail, qui le contient, ou qui recoupe celui d'un autre projet ; refus d'un dossier qui porte la fiche d'un autre projet ; dossier réseau ou synchronisé signalé, jamais refusé.
6. **« Retrouver le dossier… »** : la personne montre le nouvel endroit, la fiche d'identité est vérifiée, le chemin est repris.
7. Relecture du contrat par la coordination avant la demande B : ouvre la demande A en brouillon et préviens-moi ; commence la B sans attendre, le contrat pouvant encore bouger.

### Demande B : les documents dans le dossier, et l'écran

1. **« Choisir le dossier de ce projet… »** dans la Fiche projet : copie des documents de travail dans `Documents/`, contrôle de chaque empreinte, bascule d'un seul coup, anciens fichiers mis de côté (jamais effacés avant contrôle ; `fichiers-mis-de-cote` existe). Interrompu (arrêt, lecteur coupé, disque plein), le geste se reprend ou s'annule sans perte. Un document ouvert dans Word est nommé, avec quoi faire.
2. **Noms lisibles** : une personne sans Project OS doit reconnaître ses documents. Un nom de fichier clair (référence et titre), jamais un dossier au nom d'identifiant ; caractères interdits de Windows, longueur de chemin, majuscules et accents pris en compte ; deux noms égaux sont départagés ; un fichier déjà présent dans le dossier n'est **jamais** remplacé.
3. **Anciennes versions** : elles restent dans l'Espace de travail pour ce lot (leur rangement chiffré viendra plus tard). Dis-le à l'écran en une phrase.
4. **Dossier injoignable** : on travaille ; ouvrir ou écrire un document est refusé avec la raison, jamais replié dans l'Espace de travail ; « Fichiers à vérifier » (D-372) et les pièces perdues (D-385) ne prennent pas un dossier injoignable pour une perte.
5. **Fichier renommé, déplacé ou effacé dans l'Explorateur** : dit introuvable, avec « Retrouver le fichier… » ; jamais recréé en silence.
6. **« Ramener dans l'Espace de travail »** : le chemin inverse, avec les mêmes contrôles.
7. **Sauvegarde** : dès qu'un document vit dans un dossier de projet, la sauvegarde le prend. Un dossier injoignable est **nommé** dans le compte rendu et à l'écran, et la sauvegarde se fait quand même. La règle qui garde la dernière copie d'un projet absent viendra avec la tranche Sauvegarde ; dis dans la demande ce que le nombre de copies gardées fait en attendant.
8. **Restauration** : les documents reviennent dans l'Espace de travail (projet « rangé dans l'Espace de travail »), sans rien écrire dans un dossier de projet ; un dossier encore en place se reprend par « Retrouver le dossier… ». Si le document du dossier et celui de la sauvegarde diffèrent, aucun des deux n'est perdu et l'écran montre les deux.
9. **Effacement définitif d'un projet** (D-326, D-379) : retire ce que l'application a posé dans le dossier (fiche, `.project-os/`, documents suivis) ; les fichiers ajoutés par la personne restent et sont dits. Dossier injoignable : l'effacement le dit et ne prétend pas avoir tout retiré.
10. **Dossier des documents partagé (D-33)** : repris tel quel pour les projets sans dossier propre. Un projet déplacé quitte ce dossier commun par les mêmes contrôles.

### Demande C : comptes rendus et pièces jointes

1. **Pièces jointes** des cartes et des réunions : dans `Pièces jointes/`, sous un nom lisible qui dit à quel élément ou à quelle réunion elles appartiennent ; mêmes contrôles que les documents (copie, empreinte, bascule, retour, fichier déjà présent jamais remplacé). La marque « venu d'Internet » (D-377) suit le fichier ; les types refusés à l'ouverture le restent.
2. **Comptes rendus validés** : un fichier lisible par compte rendu dans `Comptes rendus/`, écrit par l'application à la validation (même rendu que l'export existant ; dis lequel et pourquoi). Une correction validée ajoute un fichier, elle n'efface pas le précédent. Jamais les notes privées, ni le son, ni une transcription. Au moment où le projet reçoit son dossier, les comptes rendus déjà validés y sont posés aussi.
3. **Ce que la personne lit avant de choisir un dossier** : ses documents, comptes rendus et pièces jointes seront lisibles par toute personne qui a accès à ce dossier. Une phrase, au moment du choix, et la page RGPD (`docs/exploitation/RGPD.md`).

## Fichiers

Attribués à ce chantier :

- un module neuf pour les dossiers de projet (contrat dans src/core/contracts/, partie locale dans src/backend/modules/, écran dans src/renderer/features/)
- src/backend/modules/documents/ (résolution des chemins, `folder.ts`), src/backend/modules/cardfiles/ et, pour les pièces et les comptes rendus validés seulement, src/backend/modules/meetings/, src/backend/workspace/integrity.ts et src/backend/workspace/orphan-files.ts pour ce besoin
- src/backend/modules/backup/archive.ts : seulement la prise et la remise des documents d'un dossier de projet
- la Fiche projet (src/renderer/features/projects/ProjectSheet.tsx) : la carte « Dossier du projet »
- docs/formats/ (fiche d'identité), docs/guide/, docs/guide/NOUVEAUTES.md

À ne pas modifier (autre chantier ouvert) :

- src/backend/workspace/lock.ts, src/backend/workspace/session.ts, src/backend/workspace/manager.ts, `setWorkspacePassword` (`corrections-verification`)
- src/backend/modules/documents/conversions.ts, src/backend/modules/backup/schedule.ts, src/backend/modules/backup/auto-copies.ts, src/renderer/features/locking/ (`corrections-donnees`)
- src/renderer/features/projects/ProjectPage.tsx (`corrections-ecrans`), les feuilles de style (Apparence)
- les restes du mode équipe dans src/backend/ (`qualite-code-2`) : signale un croisement au lieu de le nettoyer

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (au moins `99899410b`, fusion de la demande 180). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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

## Preuves attendues

- L'espace réaliste de la 0.9.0 (essai `rcd08-espace-livre-090`) : s'ouvre, rien n'a bougé ; chaque projet déplacé puis ramené, toutes les lignes et toutes les empreintes comparées avant et après.
- Une coupure à chaque étape du déplacement (arrêt du processus, dossier retiré, disque plein, fichier tenu) : aucun fichier perdu, un état dit et réparable.
- Parcours d'écran dans l'application assemblée : choisir, travailler, dossier retiré, retrouver, ramener, sauvegarder et restaurer. Vérifie aussi en profil d'application installée (`PROJECT_OS_E2E_COMME_INSTALLE=1`) : le choix d'un dossier passe par la règle des chemins.
- Les règles venues du chantier `essai-dossier-partage` (vrai partage Windows) sont reprises dès qu'il a rendu ; en attendant, écris tes hypothèses sur le renommage et les délais, à un seul endroit.
- Aucun essai sur un vrai serveur de fichiers n'est prétendu fait.

## Compte rendu attendu en plus

La liste de ce qui reste pour la forme 1 complète (état déposé, clé du projet, sauvegarde de l'ensemble, reprise, clé de secours, magasin), avec ce que ton contrat prévoit déjà pour chacun.
