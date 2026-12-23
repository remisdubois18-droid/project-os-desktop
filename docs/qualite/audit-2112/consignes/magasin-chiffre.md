# Consigne de chantier — Un dossier par projet : les anciennes versions chiffrées, gardées une fois

Tranche 9 de l'étude `docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md` (partie 4.4), après les réponses du propriétaire (D-485) ; règle les constats FDP-03 et RCD-13 de l'audit. Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `magasin-chiffre`
- Branche : `claude/magasin-chiffre` (ou celle que ta session impose), partie de `main` à jour, avec `etat-depose` (demande A), `partage-coupe` (deux premières demandes) et `sauvegarde-ensemble` (demande A)
- Modèle et effort : Opus 5.6, effort élevé (changement de rangement des fichiers, format de sécurité, risque de perdre une version)
- But : ce que l'application garde pour elle ne se lit plus sans elle, et un même contenu n'est pas gardé deux fois.

## Ce qui est décidé, ce qui ne l'est pas

- Décidé (D-485) : documents de travail, comptes rendus et pièces jointes restent **en clair** dans le dossier du projet, lisibles sans Project OS. Les anciennes versions et la copie complète y sont chiffrées. Le son reste dans l'Espace de travail.
- L'étude chiffre les pièces jointes : **D-485 l'emporte**. Seul leur contenu d'origine, gardé à part par l'application, est concerné ici.
- La clé vient de `etat-depose` (clé du projet, une clé dérivée par fichier). N'en crée pas une autre pour un projet.

## Où en est le code au lancement (23/12/2026)

- Dans `main` (da50abd3d) : clé d'un projet et format des fichiers chiffrés (197 et 204, D-492 et D-498, `docs/formats/CLE_ET_COPIE_DU_PROJET.md`). Le genre `version` y est déjà prévu pour l'ancienne version d'un document. Dossiers partagés atteints par un programme à part (200, D-496). Sauvegarde de l'ensemble, contenu identique écrit une fois (202, D-497). Contrat des documents et lecture Word découpés (206).
- La deuxième demande de `partage-coupe` (D-499) arrive. Elle fait passer tous les accès disque des services de documents par `src/backend/util/` et une vue tenue sur le poste, et garde l'ancien contenu d'un fichier remplacé dans un carnet chiffré. C'est là que la lecture à travers le chiffrement a le plus de chances de se poser une seule fois : lis son code avant de choisir. Copie à lire : `/mnt/project-files/audit-2112/partage-coupe/ordre3.bundle`, ou sa branche dès qu'elle est envoyée.
- L'étape 1 se fait tout de suite. **L'étape 2 attend que cette demande soit dans `main`**, car elle touche les mêmes fichiers.
- `reprise-projet` est ouvert en même temps : il lit la copie et la clé d'un projet, et ne touche pas aux versions des documents.

## Étape 1 : le choix, avant le code

Une page dans `docs/conception/`, envoyée à la coordination, dont l'accord ouvre l'étape 2. Elle répond à ces points, mesures à l'appui :

1. **Où vivent les anciennes versions** d'un projet qui a son dossier : dans son dossier seulement, dans l'Espace de travail seulement, ou aux deux. Dis ce qui arrive dossier absent (relire, comparer, « Le recréer »), serveur perdu, et projet repris sur un autre poste (`reprise-projet`).
2. **Ce qui est chiffré dans l'Espace de travail** : versions et originaux des projets sans dossier, contenus gardés par empreinte (`files/.contents`), modèles, imports, son. Avec quelle clé, et ce qui reste en clair avec sa raison.
3. **Le nom des fichiers** : une empreinte calculée avec la clé, jamais l'empreinte simple du contenu, ni un titre.
4. **Lire à travers le chiffrement** : aperçu, comparaison, conversion, recherche dans les pièces, « Fichiers à vérifier » (D-372), sauvegarde. Un passage unique, contrôlé par `lint:boundaries` ou par un essai.
5. **La copie en clair le temps d'un geste** : où, combien de temps, qui l'efface après un arrêt brutal. Dis les limites sans les cacher : antivirus, indexation de Windows, fichiers provisoires de Word, disque qui garde des traces.
6. **La version en cours d'un document** existe en deux exemplaires, celui que Word modifie et celui qui fait preuve. Dis si tu y touches.
7. **Le passage des fichiers existants** : sans geste de la personne, repris après un arrêt, contrôlé fichier par fichier avant de retirer l'ancien, sans doubler la place prise. Durée mesurée sur un Espace de travail de 5 Go.

## Étape 2 : la mise en œuvre

En demandes courtes, chacune laissant l'application en état de marche. Une version plus ancienne de l'application refuse l'Espace de travail sans rien abîmer. Les anciennes sauvegardes restent lisibles et se restaurent dans le nouveau rangement.

## Essais attendus

- Passage de l'Espace de travail réaliste de la 0.9.0 : toutes les lignes et toutes les empreintes comparées avant et après, arrêt à chaque étape compris.
- Une recherche dans les fichiers chiffrés et dans leurs noms ne trouve ni titre, ni texte, ni empreinte simple d'un contenu connu.
- Fichier chiffré abîmé, tronqué, échangé avec un autre, ou venu d'un autre projet : refusé et dit, jamais rendu.
- Clé de la base renouvelée, mot de passe changé, clé de secours refaite : tout se relit.
- Effacement définitif d'un projet (D-326, D-379) : ses contenus partent, ceux qu'un autre projet emploie restent.
- Aucune copie en clair ne reste après la fermeture, ni après un arrêt brutal suivi d'une ouverture.
- Aperçu et recherche : temps avant et après sur de gros fichiers.
- Un parcours à l'écran dans l'application assemblée : modifier un document, comparer, revenir à une ancienne version, dossier absent puis revenu.

## Fichiers

Attribués à ce chantier :

- src/backend/content-store/, src/backend/workspace/layout.ts et integrity.ts, un module neuf pour le chiffrement des fichiers
- src/backend/modules/documents/ (versions, originaux, modèles), recordings/ et imports/ pour leurs fichiers seulement, search/attachment-text.ts
- src/backend/modules/projectfolder/ : seulement ce qui range les anciennes versions
- docs/formats/, docs/exploitation/RGPD.md, docs/guide/, docs/guide/NOUVEAUTES.md

À ne pas modifier sans prévenir le fil concerné :

- src/backend/modules/backup/ : signale ce qu'elle doit lire autrement
- le module de la clé du projet et de la copie déposée, le module des dossiers partagés, src/backend/workspace/keys.ts et recovery-key.ts

## Règles d'écran depuis D-488

Lis `docs/ergonomie/CHARTE.md`. Une feuille de style neuve va dans `@layer ecrans { … }` ; tailles et graisses par les jetons `--size-*` et `--weight-*` ; dates par `src/renderer/components/dates.ts` ; pas de caractère à la place d'une icône (`<Sign kind=…/>`).

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement. Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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

