# Consigne de chantier — Méthodes au format 2

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `methodes-format-2` · lots suivants
- Branche : `claude/audit2112-methodes-format-2`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2, effort élevé : touche les méthodes enregistrées et leur compatibilité, sans changer le format lui-même (il existe depuis SM-13).
- But : Que toute méthode créée ou reprise dans le Studio puisse être signée et partagée, sans manipulation technique.

## Ordre de travail

1) Conversion d'une méthode du format 1 au format 2, sans perte, essais de compatibilité. 2) Geste « Convertir au format 2 » (nom à dire en mots simples, par exemple « Préparer pour la signature »). 3) Nouvelles méthodes (assistant, copie, page blanche) créées au format 2.

## Fichiers

Attribués à ce chantier :

- src/core/domain/method-reader.ts, src/core/contracts/method-v2.ts (sans changement du format), un module neuf de conversion
- src/backend/modules/core/methods.ts, src/backend/modules/studio/
- src/renderer/features/studio/CreateMethodWizard.tsx, CreateDialogs.tsx, MethodVersions.tsx, guided-flow.ts, wizard-flow.ts

Partagés avec un autre chantier (zone limitée) :

- src/renderer/features/studio/PackDialogs.tsx : la case « Signer » et le lien vers la conversion ; les autres textes sont à Mots et messages

À ne pas modifier (autre chantier) :

- src/core/methods/builtin/ : les versions déjà livrées sont figées ; pas de nouvelle version des méthodes fournies sans accord de la coordination
- src/renderer/features/studio/labels.ts, mots-methodes.ts (Mots et messages)
- src/renderer/features/projects/ (Fiches et vues transverses)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (au moins `6805ee36a`, fusion de la demande 165). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### STU-05 — Moyenne, effort estimé M

- Constat : La case « Signer » est proposée pour les méthodes au format 1, qui ne se signent pas ; l’export échoue ensuite.
- Preuve relevée (21/12) : Capture s5-00 ; PackDialogs.tsx:95 ; guided.ts:636 ; pack.ts:244.
- Correction proposée par l'expert : Griser la case avec la raison ; créer les nouvelles méthodes au format 2.
- **Note de la coordination** : la case « Signer » est déjà grisée avec la raison (n° 158). Le propriétaire a choisi la conversion (D-470). Une version publiée ne change jamais : la conversion crée un brouillon ou une nouvelle version, et un projet en cours ne change de version que par le geste existant. Un fichier au format 1 reste lisible et importable. Vérifie aussi l'échange entre deux versions de l'application : une version qui ne connaît que le format 1 doit afficher la phrase prévue, pas une erreur.
