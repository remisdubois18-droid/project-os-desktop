# Consigne de chantier — Corriger les défauts importants : données et exploitation

Suite de la vérification des corrections (`docs/qualite/audit-2112/VERIFICATION.md`). Chantier préparé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `corrections-donnees`
- Branche : `claude/audit2112-corrections-donnees` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2, effort élevé : sauvegardes, fichiers en clair, saisie d'une autre personne.
- But : corriger V-04, V-07, V-08, V-11 et V-13, et ajouter les essais qui manquent (V-22, partie données).

## Ordre de travail

1) V-04 et V-07. 2) V-08 et V-13 ensemble (même bandeau, mêmes données). 3) V-11. 4) V-22. Une seule demande, un commit par défaut. Pour chacun : un essai rouge avant la correction, vert après. Lis la fiche du défaut dans `VERIFICATION.md` : le geste, le résultat et la cause y sont.

## Fichiers

Attribués à ce chantier :

- src/backend/modules/backup/schedule.ts, src/backend/modules/backup/auto-copies.ts
- src/backend/modules/documents/conversions.ts et le dépôt des aperçus qu'il emploie
- src/renderer/features/locking/, src/renderer/components/typing-shelter.ts, src/backend/modules/ui/unsaved.ts
- docs/guide/NOUVEAUTES.md (lignes de ces points)

À ne pas modifier (autre chantier ouvert) :

- src/backend/workspace/lock.ts, src/backend/workspace/session.ts, src/backend/workspace/manager.ts, src/backend/app/backend-app.ts (`corrections-verification`) : les essais de V-22 se font sans toucher à ces fichiers
- les feuilles de style (Apparence), src/renderer/shell/ (Accessibilité)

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

### V-04 — Réenregistrer la sauvegarde programmée annule la sauvegarde en retard (FSE-02)

- Constat : une échéance est passée sans sauvegarde ; la personne ouvre le réglage depuis le bandeau, change seulement le nombre de copies et enregistre. Le bandeau disparaît et rien n'est sauvegardé avant l'échéance suivante.
- Cause : `storeSettings` (src/backend/modules/backup/schedule.ts) repose la date de réglage à maintenant et efface la dernière tentative ; le retard se calcule depuis cette date.
- À tenir : un réglage enregistré ne fait jamais disparaître un retard. Le plus simple pour la personne : la sauvegarde en retard se fait aussitôt après l'enregistrement, avec les nouveaux réglages. Un tout premier réglage n'est pas en retard. Un changement de rythme (chaque jour vers chaque semaine) garde un retard déjà constaté. Une série d'échecs en cours n'est pas oubliée par un simple changement du nombre de copies.

### V-07 — Aperçu PDF laissé en clair si l'on change d'espace pendant sa fabrication (FDP-05)

- Constat : « Aperçu fidèle (PDF) », puis « Changer d'espace » avant la fin : le PDF s'écrit dans le dossier temporaire après la fermeture de l'espace.
- Cause : `previewPdf` (src/backend/modules/documents/conversions.ts) écrit après une attente sans vérifier que l'espace est toujours ouvert.
- À tenir : après toute conversion, rien ne s'écrit si l'espace qui l'a demandée est fermé, verrouillé ou remplacé par un autre. Cherche toutes les écritures en clair qui suivent une attente (conversion, export, extraction, impression, pièces de réunion) et donne la liste, corrigée ou justifiée. Le dossier temporaire de la conversion est lui aussi vidé dans ce cas. Un export choisi par la personne vers son propre dossier n'est pas concerné : il va au bout ou le dit.

### V-08 — Une saisie mise à l'abri est montrée à une autre personne (FDP-04, D-481)

- Constat : Alice écrit, l'espace se verrouille ; Bob, qui connaît le mot de passe, ouvre le même espace : le bandeau lui dit « Vous étiez en train d'écrire » et montre le texte d'Alice.
- Cause : la saisie gardée ne dit pas qui l'a écrite ni sur quel poste (`LockingBanner.tsx`, `ui/unsaved.ts`).
- À tenir : la saisie gardée porte la personne (« moi » du poste, D-428 : pas de comptes) et le poste. Elle n'est proposée d'office qu'à la même personne sur le même poste. Ailleurs, elle n'est ni montrée ni perdue : une phrase dit qu'un texte non enregistré de telle personne attend, sans en donner le contenu. Aucune saisie déjà gardée (sans auteur) ne se perd. Vérifie ce qui est journalisé et ce que « Tout ce qui la concerne » (FDP-08) en dit.
- Choix du propriétaire possible : si l'autre personne doit pouvoir lire ou effacer ce texte, pose la question avec deux options au plus et prends en attendant la plus prudente.

### V-13 — Une saisie retrouvée ne dit pas à quel élément elle appartient (FDP-04)

- Constat : le bandeau donne le projet et le champ, pas l'élément ; « Ouvrir la page » n'ouvre pas la fiche.
- À tenir : référence et titre de l'élément (ou nom de la réunion, du document, du brouillon de méthode) quand ils existent, et « Ouvrir la page » mène à la fiche elle-même. Un élément supprimé entre-temps est dit supprimé, la saisie reste copiable. Relis l'effet de la fiche à enregistrement automatique (D-478, fusionnée) : beaucoup de saisies n'ont plus besoin de l'abri.

### V-11 — Des mises à jour ratées prennent les trois places de copies (RCD-09, FSE-11)

- Constat : après deux mises à jour réussies, une troisième ratée deux fois puis réussie laisse trois copies du même état ; les deux plus anciennes sont effacées.
- À tenir : plusieurs copies du même état d'avant une même mise à jour n'occupent qu'une place. La dernière copie bonne n'est jamais retirée avant qu'une autre soit prouvée bonne. Aucune copie d'un autre état n'est effacée plus tôt qu'aujourd'hui.

### V-22 — Essais qui manquent, partie données

La correction retirée, aucun essai ne rougissait :

- le contrôle précoce d'une base d'un autre espace (`manager.ts:556`, `:579`), rattrapé par le contrôle final ;
- le contrôle du verrou à la fin d'un geste en lot (`session.ts:345`).

Écris un essai qui voit chaque contrôle à lui seul, et montre qu'il rougit quand tu le retires. Si l'un des deux ne sert à rien, dis-le au lieu d'écrire un essai artificiel.

## Compte rendu attendu en plus

Pour chaque défaut : l'essai rouge avant, vert après, et une phrase pour rémis disant ce qui pouvait arriver et ce qui ne peut plus arriver.
