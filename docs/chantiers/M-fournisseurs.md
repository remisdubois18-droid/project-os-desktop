# Chantier M — Fournisseurs : registre, connecteurs d'outils, assistants (lots P1, P2, P5)

- **Branche** : `claude/chantier-m-fournisseurs` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-39 (« Expert : connecter un outil externe. Correspondances et système maître sont explicites ; conflit,
  erreur de synchronisation et reprise sont visibles »), UC-40 (« Administrateur : brancher fournisseurs de
  stockage, documents, transcription et IA. Aucun fournisseur n'est rendu obligatoire » : partie stockage et IA dans
  cette mission, transcription aux lots P3 et P4 ; la partie « documents » — adaptateurs de formats, convertisseurs
  facultatifs — appartient au chantier L), UC-41 (« Utilisateur : utiliser des assistants facultatifs »)
- **Décisions du propriétaire** : R-18 et R-19 (`REP-20260927-2150-*`), **R-26** (`REP-20260928-0615-R-26` :
  plateforme extensible et catalogue de connecteurs, un connecteur non testé n'est jamais affiché fonctionnel,
  serveurs simulés sans identifiant), **R-27** (`REP-20260928-0615-R-27` : fournisseurs d'assistants les plus
  connus, local et adaptateur générique, modèles jamais figés), D-07 (IA facultative), D-08 (sorties d'IA =
  propositions validées), **RC-01** (écritures des connecteurs non IA : permission et politique explicites, via le
  noyau, tracées, réversibles quand c'est possible, opérations sensibles confirmées ;
  `docs/coordination/REGISTRE_DECISIONS.md`) et **RC-04** (troisième régime de la règle 5 de `docs/CONTRACTS.md` :
  application par politique). R-04 et R-23 (audio, transcription) : lots P3 et P4 suivants, pas dans cette mission.
- **Conception de référence** : `docs/conception/FOURNISSEURS.md` (§3, §3.1, §4.1, §4.3, §5).
- **Dépend de** (lecture seule) : coffre des secrets du poste pré-câblé le 2026-09-28 et tenu par la coordination
  (`src/backend/app/secrets.ts`) : chaque module n'y accède que par **sa vue**, reçue dans son contexte
  (`ctx.secrets`) — clés `providers/<nom>` pour le module `providers`, `connectors/<nom>` pour le module Connecteurs ; jamais dans l'espace ; refus sans chiffrement réel (sous Linux, le repli « texte simple »
  d'Electron est refusé) ; mécanisme de propositions du noyau (`proposals.*`, `sourceKind` libre, validation humaine
  existante), services d'objets du noyau (révision, workflows, contrôles), lecture de fichiers de l'import
  (`src/core/imports/**`, **à réutiliser, jamais à réécrire**), écriture CSV `src/core/domain/csv.ts`, utilitaire ZIP.
- **Responsable** au registre : `UC39.connecteurs` (transfert du chantier J, clos, module maintenu par COORD depuis),
  `UC40.fournisseurs` (stockage, transcription, IA), `UC41.assistants-ia`.
- **Dettes connues reprises** : chevauchement accepté CH-26 (moteur de l'import et moteur de synchronisation : les
  fonctions pures de `src/core/imports/**` sont réutilisées, jamais recopiées ; toute évolution de ces fonctions est
  une demande au coordinateur).

## Principes (confirmés par le propriétaire)

- Aucune dépendance du produit à un fournisseur, à un réseau ou à une IA pour les fonctions essentielles ; tout
  fournisseur est **désactivé par défaut** et remplaçable.
- **Plateforme extensible** : un connecteur ou un fournisseur est un module qui déclare ses capacités ; en ajouter un
  ne modifie pas le cœur (plus tard aussi par une extension, chantier N).
- **Un connecteur ou un fournisseur non testé n'est jamais affiché fonctionnel** : états « conçu », « testé sur
  serveur simulé » (test automatisé du dépôt), « vérifié sur un compte réel » (recette consignée) ; seul un état testé
  permet l'activation.
- **Aucun identifiant réel** pour concevoir et tester : serveurs simulés locaux dans les tests ; aucun appel réseau
  vers l'extérieur dans `npm run verify`. Comptes réels, déploiements payants et données réelles : avec le
  propriétaire, jamais par le chantier.
- **Données envoyées explicites** avant activation et avant chaque envoi d'un nouveau genre de données ; clés dans le
  coffre du poste ; coûts et limites présentés à partir des informations du fournisseur ou saisis, jamais inventés.
- **Deux régimes d'écriture (RC-01)** : sortie d'un assistant destinée à l'état officiel → **proposition** validée par
  un humain ; connecteur non IA → action autorisée par une **politique explicite** de la connexion (sens, maître par
  champ, types et champs, opérations permises), exécutée **par les services du noyau**, tracée, réversible quand
  c'est possible, avec **confirmation des opérations sensibles** (suppression ou archivage, écrasement d'une valeur
  modifiée des deux côtés, décision arrivant dans un état terminé — minimum de la règle 5 —, premier envoi hors du
  poste, élargissement du périmètre). Le contrôle par compte viendra du chantier K
  (catalogue des capacités, `guardApi`) : ne pas le réimplémenter. **Tant que la règle 5 de `docs/CONTRACTS.md`
  n'était pas alignée**, l'application confirmée restait la seule permise : elle l'est désormais (RC-04, troisième
  régime « application par politique ») ; sans politique configurée, la confirmation ligne par ligne reste le régime
  par défaut.
- **Capacités de vos méthodes d'API (RC-03)** : le catalogue des permissions se déduit automatiquement de toutes les
  méthodes de `API_PARAM_SCHEMAS` ; vous ne déclarez rien ailleurs. Sans précision, une méthode relève de la règle par
  défaut (portée « espace », traitée comme une écriture). Pour une portée plus fine (projet, objet), faites une
  demande au coordinateur ; n'écrivez jamais dans `src/core/access/**` (chantier K).
- **Formats de vos modules dans la matrice (NOUVEAU-KLMN-3)** : le tableur d'échange, le CSV et l'ICS des connecteurs
  sont déclarés **par vous, dans vos fichiers**, avec le type de déclaration publié par le chantier L, une fois FMT-0
  intégré ; vous ne modifiez jamais `docs/formats/**` ni `src/core/formats/**` ; la matrice est régénérée à
  l'intégration. `src/core/documents/xml.ts` (utilisé par `src/core/connectors/xlsx-sheet.ts`) appartient à L
  (ligne `TECH.xml`) : lecture seule.

## Mission 1 (P1, puis P5 et P2)

1. **P1 — socle** : contrats de capacités (« connecteur d'outil », « assistant » ; « transcription » esquissé
   seulement), registre des fournisseurs avec états et capacités déclarées, usage du coffre des secrets, écran
   « Fournisseurs » (choix, activation, données envoyées, test de connexion, état), politique des écritures RC-01 pour
   les connexions.
2. **P5 — assistants** : contrat « assistant » ; adaptateurs **par protocole** — API compatible OpenAI (couvre les
   points d'accès compatibles, dont locaux : Ollama, LM Studio ; compatibilité de chaque fournisseur **à vérifier**,
   jamais supposée), API Anthropic, API Gemini, Azure/Foundry ; descriptions de fournisseurs (OpenAI, Anthropic
   Claude, Google Gemini, Mistral, Microsoft Azure/Foundry, xAI/Grok, DeepSeek, Ollama, LM Studio, générique) sans
   version de modèle figée ; liste de modèles lue quand l'API le permet, saisie explicite sinon ; matrice de
   capacités déclarée ou mesurée ; un premier assistant (ex. « Réunion » : propositions d'actions à partir d'un compte
   rendu) qui crée des **propositions** ; serveurs simulés par protocole.
3. **P2 — connecteurs d'outils** : transport réseau pour le moteur de synchronisation existant ; serveurs simulés ;
   premiers connecteurs du catalogue initial par **standard** (au moins un, par exemple agenda CalDAV ou fichiers
   WebDAV), avec import, export ou synchronisation selon ses capacités, conflits, authentification, reprise.

Hors mission : audio et transcription (P3, P4), connecteurs apportés par une extension (après le lot X3 du chantier
N), contrôle par compte (chantier K), fournisseurs vérifiés sur des comptes réels (recette avec le propriétaire).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/providers.ts` (méthodes `providers.*` ; pré-câblé vide)
- `src/core/providers/**`, `src/backend/modules/providers/**`, `src/renderer/features/providers/**`
- Module Connecteurs (transfert) : `src/core/contracts/api/connectors.ts`, `src/core/connectors/**`,
  `src/backend/modules/connectors/**`, `src/renderer/features/connectors/**`
- `tests/unit/providers*.test.ts`, `tests/integration/providers*.test.ts`, `tests/e2e/providers*.spec.ts`,
  `tests/unit/connectors*.test.ts`, `tests/unit/xlsx-sheet.test.ts`, `tests/integration/connectors*.test.ts`,
  `tests/e2e/connectors*.spec.ts`, `tests/fixtures/connectors/**`, `tests/fixtures/providers/**`,
  `tests/helpers/simulated/**` (serveurs simulés)
- `docs/chantiers/M-fournisseurs.md`

Tout autre fichier est en lecture seule, en particulier `src/backend/app/secrets.ts`, `src/core/imports/**`, le noyau
des propositions, `docs/conception/FOURNISSEURS.md` et les registres de modules.

## Résultats attendus

1. Écran « Fournisseurs » : fournisseurs déclarés avec état et capacités, activation explicite, données envoyées,
   clé dans le coffre, test de connexion contre un serveur simulé.
2. Assistant facultatif fonctionnel contre des serveurs simulés des protocoles retenus ; ses sorties sont des
   propositions à valider ; le produit reste complet sans lui.
3. Au moins un connecteur réseau par standard, testé sur serveur simulé, selon la politique RC-01.

## Critères de validation

- Unitaires : adaptateurs (requêtes, réponses, erreurs, limites) ; matrice de capacités ; politique d'écriture ;
  états (« non testé » jamais activable).
- Intégration : serveurs simulés locaux (HTTP) ; aucun secret en clair dans l'espace, la sauvegarde ou l'export ;
  panne réseau, délai, réponse invalide → rien d'écrit, cause lisible, reprise ; propositions créées et non
  appliquées sans validation.
- e2e : activation d'un fournisseur (serveur simulé), test de connexion, assistant produisant des propositions,
  validation humaine ; connecteur réseau : analyse, conflit, application confirmée.
- `npm run verify` et `npm run licenses` verts ; aucune dépendance sans revue de licence (préférer aucune).

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md` (ID stable `M-<n>`, statut exact `en attente d'une réponse`,
session, branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer).

## Journal

(à tenir par le chantier : date et heure UTC, fait, vérifié, reste à faire)

### 2026-09-28T07:48Z — lancement
- **LIV-20260928-0746-M reçu** le 2026-09-28 à 07:48Z (session du chantier M).
- Base : branche `claude/chantier-m-fournisseurs` créée depuis `origin/claude/cool-curie-c6snmd`, commit `ecc747c`
  (vérifié : `git rev-parse` identique ; `npm run verify` à relancer par le chantier sur cette base).
- Lu : `CLAUDE.md`, `docs/chantiers/README.md`, cette fiche, `docs/coordination/README.md`,
  `docs/conception/FOURNISSEURS.md`, `REGISTRE_DECISIONS.md` (RC-01 à RC-04), revue du moment A (NOUVEAU-KLMN-1 à 14),
  `REP-20260928-0615-R-26` et `R-27`.
- Reste à faire : P1, P5, P2 (voir mission).
