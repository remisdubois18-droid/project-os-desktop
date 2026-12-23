# Consigne de chantier — Restes de l'audit : documents types utiles dès la première fois

Points de l'audit du 21/12 réglés en partie et restés sans chantier : NOV-01 (point 5) et STU-08. Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `documents-types`
- Branche : `claude/documents-types` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen (règles métier sur plusieurs fichiers, méthode fournie)
- But : une note de cadrage ou un procès-verbal produit par quelqu'un qui débute se lit comme un document à compléter, pas comme un message d'erreur.

## Ce qu'il faut faire

1. **« [Valeur absente : Projet — Contexte] »** (NOV-01, point 5). Dans un document produit, écris plutôt « À compléter : contexte », toujours surligné. Le texte sert aussi de repère à la relecture (`src/core/documents/wordml.ts`, `sources.ts`, `wordml-build.ts`, `NativeCompare.tsx`, `xlsx-template.ts`) : un document déjà produit avec l'ancien texte doit rester reconnu partout, y compris après un aller et retour dans Word et dans Excel. Un texte tapé par la personne ne doit jamais être pris pour ce repère.
2. **Les autres points de NOV-01** : vérifie dans l'application assemblée ce qui est fait, surtout le point 4 (avant de produire, dire combien de rubriques de la fiche projet sont vides, avec un lien vers elles). S'il manque, fais-le, en une phrase et un lien, sans fenêtre de plus.
3. **Méthode par phases** (STU-08) : le modèle « PV de mise en production » n'y remplit que 3 rubriques sur 8, le « Dossier d'exploitation » 5 sur 16. Fais comme pour la Méthode simple 1.14.0 (`src/core/methods/builtin/simple-1.14.0.ts`) : une nouvelle version, l'ancienne gardée telle quelle, et le changement de version proposé aux projets en cours, sans perte. Au moins 80 % des rubriques, contrôlé par l'essai `stu08-methode-simple-modeles` étendu à chaque méthode fournie. N'ajoute que des champs que ces deux modèles attendent déjà.
4. **Deux textes** (V-21) : l'aide dit « Publiez-le » alors que le bouton s'appelle « Valider le compte rendu » (`src/core/ui/how-to.ts`) ; une valeur perdue s'affiche en code (« haute » au lieu de « Haute ») au changement de version (`MigrationPanel.tsx`). Vérifie d'abord qu'ils sont toujours vrais.

La méthode d'une organisation reste un pack facultatif ; `Expression_Besoin` n'est pas un livrable : ne le réintroduis pas.

## Fichiers

Attribués à ce chantier :

- src/core/documents/ (repère d'une valeur absente), src/core/spreadsheets/xlsx-template.ts, src/backend/modules/documents/service-rendering.ts
- src/core/methods/builtin/, les modèles fournis des deux méthodes
- src/renderer/features/documents/ : la fenêtre de production et la comparaison ; `MigrationPanel.tsx`
- docs/guide/, docs/guide/NOUVEAUTES.md, src/core/ui/how-to.ts

À ne pas modifier (autre chantier ouvert) :

- src/backend/modules/projectfolder/, le rangement des fichiers dans src/backend/modules/documents/ (`dossiers-projet-1`)
- les lectures communes des écrans (`qualite-code-2`) : signale un croisement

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

