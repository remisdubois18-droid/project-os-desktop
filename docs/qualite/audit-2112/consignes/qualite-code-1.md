# Consigne de chantier — Qualité du code, tranche 1 : barrière d'erreur et journal technique

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `qualite-code-1` · vague 3
- Branche : `claude/audit2112-qualite-code-1`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort moyen. Niveau 2, effort moyen. Plusieurs fichiers et un comportement global (erreur d'affichage, journal), sans changement de données.
- But : Qu'une erreur d'affichage ne vide plus la fenêtre entière, et que le journal technique permette de comprendre un arrêt brutal ou une erreur interne, sans donnée personnelle.

## Ordre de travail

1) RCI-02. 2) RCD-05 et FSE-13 ensemble.

## Fichiers

Attribués à ce chantier :

- src/renderer/main.tsx, src/renderer/components/error-boundary.tsx (nouveau), src/renderer/components/lazy-screen.tsx
- src/backend/api/dispatcher.ts, src/backend/app/tech-log.ts, src/main/crash-log.ts

Partagés avec un autre chantier (zone limitée) :

- src/renderer/shell/WorkspaceLayout.tsx : seulement l'enveloppe du contenu de chaque écran (Navigation et Studio touchent le menu du projet).
- Le composant Modal (ui.tsx) : seulement la barrière.
- src/main/main.ts : seulement la marque d'arrêt propre (Durcissement en est le responsable).

À ne pas modifier (autre chantier) :

- les écrans métier

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à la révision `e1751fd7b2b279fd21e278c6a09b4081e785f198` (fusion de la demande 144). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`).
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (il a pu être corrigé depuis le 21/12). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance au minimum `npm run check`. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### RCI-02 — Aucune barrière d'erreur : une erreur d'affichage laisse une fenêtre grise, sans menu ni « Recharger » en version livrée

- Gravité : Majeure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Geste rapide : à faire en premier.
- Constat : L'application est montée sans barrière d'erreur (ErrorBoundary) à la racine, autour d'une page ou d'une fenêtre. La seule barrière des écrans chargés à la demande relance toute erreur autre qu'un échec de chargement. Une exception pendant l'affichage démonte donc tout l'arbre React : la fenêtre devient grise, sans menu, sans message, et la saisie en cours est perdue.
- Preuve relevée : main.tsx:21-25 (createRoot sans barrière) ; components/lazy-screen.tsx:26 `if (error && !(error instanceof ScreenLoadError)) throw error;` ; barrières seulement dans RichEditor.tsx:14 et module-panel-list.tsx:12. Essai sondes/d-saisie-et-plantage.spec.ts : fiche ouverte avec un titre modifié, puis une lecture de items.list renvoie une forme inattendue (panne simulée par l'audit dans le processus principal). Journal : « [renderer error] TypeError: M.items.find is not a function » ; texte visible après : 0 caractère ; #root : 0 enfant. Capture d3 : fenêtre entièrement grise.
- Correction proposée par l'expert : Créer components/error-boundary.tsx (classe avec getDerivedStateFromError et componentDidCatch). La poser à trois niveaux : autour de <App/> dans main.tsx (message « Project OS a rencontré un problème » et bouton « Recharger la fenêtre »), autour du contenu de chaque route dans WorkspaceLayout.tsx:461 (le menu reste utilisable, bouton « Réessayer cet écran ») et dans Modal (ui.tsx:196). Dans componentDidCatch, écrire l'erreur au journal technique par un appel du pont. Ajouter un essai d'écran qui lance une erreur dans un onglet et vérifie que le menu reste.
- Référentiel : ISO/IEC 25010, fiabilité : tolérance aux fautes ; documentation React « Catching rendering errors with an error boundary ».

### RCD-05 — Une erreur interne est journalisée sans son type ni sa ligne de code : panne impossible à localiser

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Une erreur inattendue devient « INTERNAL ». Le journal technique et la sortie d'erreur ne gardent que le nom de l'opération et un code système. Ni la classe d'erreur, ni la pile, ni le fichier fautif ne sont conservés.
- Preuve relevée : src/backend/api/dispatcher.ts:28-31 (logInternal : method et systemCode seulement), :39-45 (printInternal : « INTERNAL » seul), :153-158 ; src/backend/app/tech-log.ts:25 (liste fermée de champs, aucun champ pour la pile).
- Correction proposée par l'expert : Ajouter au journal technique deux champs sans donnée personnelle : errorName (nom de la classe, motif /^[A-Za-z]{1,40}$/) et frames (5 lignes de pile au plus, réduites à « fichier:ligne » du code livré, sans message). Les filtrer dans sanitizeTechEvent comme les autres champs.
- Référentiel : ISO/IEC 25010 maintenabilité (analysabilité)

### FSE-13 — Le journal technique n'écrit pas de marque d'arrêt propre : un plantage ne se distingue pas d'une fermeture

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Rattaché ici (au lieu d'Installation) parce qu'il touche le même journal technique que RCD-05.
- Constat : Le journal technique n'écrit pas de marque d'arrêt propre. Un arrêt brutal ne laisse donc aucune trace. Il n'y a pas de collecteur de plantage (crashReporter). Les erreurs INTERNAL n'indiquent ni la classe ni l'endroit.
- Preuve relevée : Essai S3 : après trois arrêts forcés, le journal ne contient que des lignes APP_STARTED. Code : src/backend/app/tech-log.ts, src/main/crash-log.ts (APP_STARTED, PROCESS_GONE, UNCAUGHT_EXCEPTION).
- Correction proposée par l'expert : Écrire APP_STOPPED à la fermeture propre. Au démarrage, signaler « arrêt anormal » si la marque manque. Ajouter à INTERNAL la classe d'erreur et la commande en cause, sans donnée personnelle.
- Référentiel : ITIL — gestion des événements et des problèmes
