# Consigne de chantier — Corriger les défauts trouvés par la vérification

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `corrections-verification` · priorité sur les autres chantiers
- Branche : `claude/audit2112-corrections-verification` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2, effort élevé : notes en clair sur le disque, accès à l'espace, effacement d'un projet.
- But : Corriger les trois défauts sérieux que le chantier `verification-corrections` a reproduits dans `main`, sans attendre la fin de sa vérification.

## Ordre de travail

1) V-02 et V-03, courts et indépendants. 2) V-01, plus délicat. Une seule demande, un commit par défaut. Si le chantier `verification-corrections` ou la coordination t'écrit un autre défaut du même niveau pendant ce temps, traite-le à la suite.

## Fichiers

Attribués à ce chantier :

- src/backend/app/backend-app.ts (seulement `setWorkspacePassword`) et, si besoin, src/backend/workspace/lock.ts (lecture du verrou, sans changer son format)
- src/backend/modules/retention/service.ts
- src/main/interface-storage.ts, src/main/main.ts (seulement l'appel de la reprise de l'ancien stockage)
- src/renderer/features/meetings/common.ts (seulement les anciennes copies : `legacyKeys`, `removeLegacyCopy`)
- docs/guide/NOUVEAUTES.md (les lignes qui parlent de ces trois points)

À ne pas modifier (autre chantier) :

- src/renderer/features/projects/ItemEditor.tsx et ses fichiers `item-*` (demande 180)
- les feuilles de style (Apparence), composants communs (Accessibilité), `src/core/` hors besoin prouvé (Qualité du code)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (au moins `c931d5677`, fusion de la demande 179). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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

Les essais qui reproduisent chaque défaut sont dans la branche `claude/project-thread-11z9lf` (chantier `verification-corrections`), révision `2d56a77bc` : `git fetch origin claude/project-thread-11z9lf`, puis reprends les trois fichiers d'essai (`git checkout 2d56a77bc -- <fichier>`). Ils passent tant que le défaut existe et rougissent une fois corrigé : garde l'attente juste, retire l'enveloppe « defautConnu » ou `test.fail`, et donne-leur un nom qui dit la règle et non le défaut. Montre chaque essai rouge avant ta correction, vert après.

### V-01 — Anciennes notes de réunion encore lisibles en clair (SAP-01, SAP-11)

- Constat : les notes de réunion laissées en clair par une version précédente restent dans le profil de l'application, à l'intérieur du fichier du stockage du navigateur (`Local Storage/leveldb`), même une fois reprises et retirées. `NOUVEAUTES.md` les dit « effacées ».
- Cause : `removeItem` (src/renderer/features/meetings/common.ts) et `localStorage.clear()` (src/main/interface-storage.ts) marquent la valeur comme retirée ; Chromium ne réécrit pas le fichier.
- Essai (parcours, dossier e2e) : `verif-anciennes-notes-effacees.spec.ts`.
- Piste vérifiée dans un petit programme à part (Electron 44.13.3, Linux) : dans le processus principal, `session.clearStorageData({ storages: ['localstorage'] })` retire le texte de tous les fichiers du dossier. Il faut donc relire les valeurs à garder, vider, puis réécrire.
- À tenir :
  - Aucune préférence perdue si l'application s'arrête entre l'effacement et la réécriture : les valeurs à garder sont d'abord écrites à part (fichier du poste, tout ou rien), et relues au lancement suivant. Ce fichier ne contient jamais de texte de réunion.
  - Les anciennes copies encore en attente (projet clôturé, réunion annulée, espace pas encore rouvert) ne sont pas effacées : elles sont la seule trace d'une saisie. Tant qu'il en reste une, le nettoyage attend, ou bien elles sont mises à l'abri chiffrées avant.
  - Les profils déjà passés par la reprise (`interface-origin.json` « terminee ») sont nettoyés une fois eux aussi.
  - Rien n'empêche l'application de démarrer : un échec est remis au lancement suivant et inscrit au journal technique, sans contenu.
  - L'essai cherche le texte dans **tous** les fichiers du profil, pas seulement dans un.
  - Dis dans `NOUVEAUTES.md` ce qui est vrai : quand le texte part vraiment du disque, et ce qui reste en attente.
- Limite à écrire si elle demeure : un disque peut garder d'anciens blocs après un effacement de fichier ; ne promets pas plus que ce que l'application fait.

### V-02 — Mot de passe changé par un poste dont l'espace a été repris ailleurs (RCD-02, FSE-01, D-315, D-396)

- Constat : le poste B a repris l'espace du poste A. A, resté ouvert, change le mot de passe : A lit « rien n'a été enregistré », mais le fichier de clé est réécrit. L'ancien mot de passe n'ouvre plus l'espace. Avec le renouvellement de la clé, B ne peut en plus plus écrire.
- Cause : `setWorkspacePassword` (src/backend/app/backend-app.ts) appelle `writeKeyFile` ou `renewWorkspaceKey` avant `session.tx`, seul endroit qui relit le verrou.
- Essai (intégration) : `verif-mot-de-passe-poste-repris.test.ts`.
- Piste essayée par la vérification : contrôler le verrou au début de la fonction, avant toute écriture.
- À tenir : le contrôle est fait juste avant la première écriture, pas seulement avant la vérification du mot de passe (elle dure) ; cherche les autres écritures du fichier de clé ou du dossier de l'espace faites hors d'une transaction (adresse de secours, copie de la clé, réglages de l'espace, restauration) et donne la liste, corrigée ou justifiée. Le message dit à la personne que l'espace a été repris ailleurs, avec les mots déjà employés pour ce cas.

### V-03 — « Geler » refusé pendant la copie de sécurité, puis projet effacé (FDP-09, D-480)

- Constat : pendant la copie faite avant l'effacement d'un projet, « Geler » ou « Retirer la règle » répond « Un effacement est en cours : attendez sa fin. Rien n'a changé. », puis le projet est effacé. La copie chiffrée reste 30 jours.
- Cause : `refuseInBatch` (src/backend/modules/retention/service.ts) refuse dès que `busy` est vrai, donc pendant toute la copie.
- Essai (intégration) : `verif-gel-pendant-copie.test.ts`.
- Piste essayée par la vérification : accepter ces gestes pendant la copie, puisque la liste est relue après elle ; sortir sans rien effacer si la règle n'existe plus.
- À tenir : un geste accepté arrête vraiment l'effacement du projet visé, et seulement de lui ; un geste arrivé une fois l'effacement commencé est refusé avec une phrase vraie, qui dit où est la copie ; `setRule` (allonger la durée pendant la copie) suit la même règle ; la copie faite pour rien est retirée ou dite.

## Compte rendu attendu en plus

Pour chacun des trois : l'essai rouge avant, vert après, et une phrase pour rémis disant ce qui pouvait arriver et ce qui ne peut plus arriver.
