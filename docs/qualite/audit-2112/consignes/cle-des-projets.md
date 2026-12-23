# Consigne de chantier — Renouveler la clé des projets

Suite de D-485 et D-505, constatée à la demande 217. Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `cle-des-projets`
- Branche : `claude/cle-des-projets` (ou celle que ta session impose), partie de `main` quand la demande 217 y est. En attendant, lis le code sur `refs/pull/217/head` et prépare la proposition du point 1.
- Modèle et effort : Opus 5.6, effort élevé (sécurité et données)
- But : une personne que l'on écarte ne peut plus ouvrir les copies à venir des projets, même si elle garde une ancienne sauvegarde de l'Espace de travail et de quoi l'ouvrir.

## Le défaut

La clé des projets (`cle_des_projets`, `src/backend/workspace/project-keys.ts`) est tirée une fois et ne change jamais. Elle ouvre le fichier de clé de chaque dossier de projet. Elle est dans la base, donc dans toute ancienne sauvegarde. Changer le mot de passe, cocher « Renouveler aussi la clé des données » ou « Changer la clé du projet » ne l'écarte pas : le fichier de clé neuf est encore fermé avec elle. Depuis D-501, une feuille de secours et une sauvegarde suffisent aussi. Le format porte déjà `projectsKeyId` pour ce renouvellement ; l'application ne sait pas encore le faire.

## Ce qu'il faut faire, dans cet ordre

1. **Une page de conception d'abord**, dans la demande en brouillon, avant le code : le geste, l'ordre des écritures, la coupure à chaque étape, ce que garde l'ancien détenteur. Attends la réponse de la coordination, elle vient vite.
2. **Renouveler.** Piste : le même geste que « Renouveler aussi la clé des données », sans case de plus. Une clé des projets neuve, puis pour chaque dossier une clé de projet neuve (l'ancienne a pu être lue) et une nouvelle copie. Les anciennes clés restent lisibles pour l'Espace de travail seul.
3. **Dossier absent.** Il garde son ancien fichier jusqu'à son retour ; l'écran nomme les projets en attente (`pending`) et ne dit jamais que c'est fini avant.
4. **Mot de passe d'un projet partagé.** Il n'est pas gardé, donc il disparaît quand la clé du projet change : à dire avant le geste, avec le nom des projets touchés.
5. **Retour à une sauvegarde d'avant le renouvellement.** Elle n'ouvre plus les dossiers avec sa clé : la feuille de secours du moment ou le mot de passe du projet le peut. À essayer pour de vrai et à dire à l'écran, au moment du renouvellement et au moment de la reprise.
6. **Textes** : retirer la limite partout où elle est écrite (`share-texts.ts`, guide 08, `GUIDE_DSI.md`, `RGPD.md`, `CLE_ET_COPIE_DU_PROJET.md`), et dire ce qui reste vrai : les copies déjà faites, et les documents en clair que seuls les droits du dossier protègent.

Essais attendus : ancienne sauvegarde rouverte ailleurs, avec son mot de passe puis avec la feuille, qui n'ouvre plus la nouvelle copie ; coupure entre la base et chaque dossier ; dossier absent puis revenu ; deux postes. Chacun doit rougir quand la correction est retirée.

## Fichiers

Attribués à ce chantier :

- src/backend/workspace/project-keys.ts, key-renewal.ts et le geste qui l'appelle
- src/backend/modules/projectcopy/ (`keys.ts`, `key-file.ts`, `take-over.ts`), src/core/contracts/project-copy.ts
- l'écran du mot de passe de l'Espace de travail et de la clé de secours, pour les phrases du geste
- docs/formats/CLE_ET_COPIE_DU_PROJET.md et les documents du point 6

À ne pas modifier (autres chantiers ouverts) :

- src/backend/workspace/contents-key.ts, content-store, documents, backup (`magasin-chiffre`)
- src/backend/shared/, projectfolder/ (`partage-coupe`) ; si `deposit.ts` ou `store.ts` doivent changer, dis-le d'abord à ce fil
- les mots des écrans hors de ce geste (`mots-finaux`)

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

