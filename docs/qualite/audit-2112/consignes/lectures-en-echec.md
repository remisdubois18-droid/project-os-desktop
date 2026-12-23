# Consigne de chantier — Une lecture en échec se voit toujours

Reste de RCI-03 (audit du 21/12/2026, `VERIFICATION.md`). Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `lectures-en-echec`
- Branche : `claude/lectures-en-echec` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen
- But : quand une partie d'un écran n'a pas pu être lue, la personne le voit et peut réessayer. Un écran vide ne se confond plus avec « il n'y a rien ».

## Le défaut

`useQuery` (`src/renderer/api/hooks.ts`) rend `error` et `status`. Le tableau de bord, la fiche, la clôture et les risques disent l'échec avec « Réessayer » (`src/renderer/components/query-state.tsx`). Ailleurs, un relevé rapide de la coordination au 23/12 compte 198 lectures sur 416 dont l'erreur n'est lue nulle part. C'est un plafond : certaines passent leur état entier à un autre composant.

## Ce qu'il faut faire, dans cet ordre

1. **Relever.** Classe ces lectures : liste ou contenu principal (l'échec trompe la personne), complément (compteur, suggestion, nom), choix d'un champ. Mets le relevé dans la demande.
2. **Une réponse commune plutôt que 198 retouches.** Piste : une lecture dont l'écran ne dit pas lui-même l'échec se signale à l'encart le plus proche (page, fenêtre, volet), qui affiche une seule fois « Une partie de cet écran n'a pas pu être chargée » avec « Réessayer » pour toutes. Une lecture traitée par son écran ne s'y ajoute pas. Garde une autre voie si le code montre mieux.
3. **Listes et contenus principaux** : jamais la phrase d'un état vide quand la lecture a échoué. À corriger un par un là où l'encart commun ne suffit pas.
4. **Actions qui dépendent d'une lecture en échec** : une valeur absente ne doit pas être enregistrée comme vide. Cherche ces cas, ils comptent plus que l'affichage.
5. **Un essai qui garde la règle** : il rougit quand une nouvelle lecture n'est ni traitée par son écran, ni couverte par l'encart, avec une courte liste d'exceptions justifiées.

Un parcours dans l'application : lectures coupées dans cinq écrans au moins (liste de projets, réunions, documents, enregistrements, assistant), message vu, « Réessayer » qui rend l'écran. Clavier et lecteur d'écran : l'encart s'annonce une fois, ne vole pas le focus, et ne revient pas toutes les cinq secondes sur un écran qui se relit.

## Fichiers

Attribués à ce chantier :

- src/renderer/api/hooks.ts, src/renderer/components/query-state.tsx, le composant commun à créer et ses points d'accroche (page, fenêtre, volet)
- les écrans relevés au point 1, par des changements courts

À ne pas modifier (autres chantiers ouverts) :

- src/renderer/features/projectfolder/, backup/, documents/ : garde-les pour la fin et préviens leurs fils (`partage-coupe`, `magasin-chiffre`)
- les mots des écrans (`mots-finaux` passe après toi avec un script rejouable) ; écris « Espace de travail » en entier dans tes nouveaux textes
- src/backend/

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

