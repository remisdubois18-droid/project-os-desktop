# Chantier M — Fournisseurs : registre, connecteurs d'outils, assistants (lots P1, P2, P5)

- **Branche** : `claude/chantier-m-fournisseurs` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-39 (« Expert : connecter un outil externe. Correspondances et système maître sont explicites ; conflit,
  erreur de synchronisation et reprise sont visibles »), UC-40 (« Administrateur : brancher fournisseurs de
  stockage, documents, transcription et IA. Aucun fournisseur n'est rendu obligatoire » : partie stockage et IA dans
  cette mission, transcription aux lots P3 et P4 ; la partie « documents » — adaptateurs de formats, convertisseurs
  facultatifs — appartient au chantier L), UC-41 (« Utilisateur : utiliser des assistants facultatifs ») ; mission 2 : UC-30 (enregistrement audio d'une
  réunion, sans capture) et UC-31 (transcription)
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
  `UC40.fournisseurs` (stockage, transcription, IA), `UC41.assistants-ia`. **2026-10-20** : `UC39.connecteurs`,
  `UC39.agenda-entrant` et `TECH.xlsx-ecriture` passent à CF, `UC40.fournisseurs` et `UC41.assistants-ia` à AP (réalisées par M) ;
  le moteur local de transcription reste à M (`UC31.moteur-local`, `UC31.transcription`).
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

## Mission 2 (UC-30, UC-31) — audio et transcription selon R-31, sans capture ni écran de réunion

Moment A du 2026-09-28 : `docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md` (décisions D2-1 à
D2-10 de la coordination, choix techniques réversibles ; revues publiées dans `docs/chantiers/controle/revues/`).
Préalables faits : relance 2 intégrée (`e716b89`, `d705e04`) ; contrat, module et module d'interface `recordings`
pré-câblés vides et inscrits ; `copyFileAtomic` et `sha256File` pré-câblés.

1. **Module `recordings`** : accords tracés (enregistrement, par réunion ; envoi externe, à chaque envoi), notice aux
   participants (champs, rappel, sans texte juridique), réglages de conservation de l'audio et de la transcription
   **séparés et sans durée par défaut**, justification, aperçu de ce qui serait supprimé, application explicite tracée
   (méthodes `recordings.setRetention` et `recordings.applyRetention` : noms fixés, D2-10) ; stockage sous
   `files/recordings/<réunion>/` par `copyFileAtomic` avec une taille maximale fixée et affichée, noms par
   `portableFileName` ; métadonnées dans les tables du module, `project_id` enregistré à la création (lu par
   `meetings.get` via le dispatcher) ; import d'un fichier audio existant (pour tester sans micro) ; pas de pièce
   jointe de réunion (D2-2).
2. **Transcription** (D2-7) : types de `src/core/providers/catalog.ts` étendus, jamais réécrits ailleurs ; moteurs
   **simulés** local et externe pour les tests ; envoi à un moteur externe par une méthode `providers.*` (par exemple
   `providers.transcribe`) appelée par `recordings` via le dispatcher, accord tracé à chaque envoi ; cette méthode ne
   reçoit qu'une référence d'enregistrement (jamais un chemin libre) et refuse tout appel sans un accord tracé pour cet
   envoi (jeton ou empreinte émis par `recordings`) : test d'un appel direct refusé ; moteur local seulement « conçu »
   tant qu'aucun composant n'est évalué (licence, taille) : l'écran le signale.
3. **Extraction d'actions** par l'assistant « Réunion — actions » existant (P5) : propositions du noyau seulement
   (`sourceKind: 'ai'`, source = la réunion), circuit unique des sorties d'IA (D2-6) ; une extraction déjà faite pour
   la même version d'une transcription est signalée avant d'être refaite ; aucune seconde logique d'extraction ; une
   transcription longue dépasse la limite de texte de `providers.run` (20 000 caractères) : étends le contrat de P5
   (limite ou découpage), doublons contrôlés par `recordings`.
4. **Cible d'accès** du module (`resolveAccessTarget`) sur sa propre table (D2-2) ; la précision « administration,
   portée espace » des méthodes de conservation est demandée à K (D2-10) : ta mission n'est intégrée qu'avec elle ;
   teste en mode individuel en attendant.

- **Hors mission** : capture du micro et panneau de l'écran de réunion (pré-câblage ultérieur de la coordination) ;
  moteur local réel (mission 3, revue de licence) ; application automatique de la conservation ; affichage des
  propositions d'IA dans l'écran de la réunion (pré-câblage ultérieur).
- **Limites à écrire** : seul un moteur externe (testé sur serveur simulé) est activable après la mission ; la
  transcription reste facultative (R-19) ; un audio peut déjà entrer comme pièce jointe ou document, hors accord et
  hors conservation (toute passerelle : décision de la coordination) ; appliquer la conservation ne modifie pas une
  sauvegarde déjà faite (l'écran le dit).
- **Critères** : rien d'enregistré ni d'envoyé sans accord (tests) ; aucune durée par défaut ; aucun minimum légal
  codé ; aperçu et trace de l'application ; aucun fragment de clé dans les messages ; comportement en mode équipe
  décrit ; état « testé sur serveur simulé » prouvé par un test ; `npm run verify` et `npm run licenses`.

## Mission 3 (UC-30 capture, UC-31 moteur local ; UC-39, UC-41 adaptations) — lancée le 2026-09-29 (LIV-20260929-0830-M)

Moment A du 2026-09-29 : `docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md` (version 2, §5 ; choix réversibles D3-1 à D3-10 ; revue indépendante
`docs/chantiers/controle/revues/2026-09-29-moment-A-missions3.md`). Mission 2 close le 2026-09-29 (décision du
propriétaire R-32, périmètre de la mission seulement : ni validation finale du chantier, ni validation des cas
d'usage, ni diffusion). **Rien n'est à faire avant la livraison du lancement** (accord du propriétaire, vérification de
levée, pré-câblages nommés pour les parties qui en dépendent). Contenu, préalables, critères et hors mission : document
du moment A ; résumé et limites conservées (R-32) ci-dessous.

- **Contenu** : capture du micro selon R-31 (armée par le module, indicateur, morceaux bornés écrits en flux, reprise
  sans perte) après le pré-câblage P3-3 ; panneau d'enregistrement dans l'écran de réunion (point d'extension
  pré-câblé ; propositions d'IA de la réunion affichées par la coordination) ; ADR et, si l'évaluation le permet,
  **évaluation des moteurs de transcription locale** présentée au propriétaire (décision R-34 : l'installateur final
  contiendra le moteur et au moins un modèle hors ligne ; pour chaque candidat : taille ajoutée à l'installateur,
  processeur, mémoire, GPU éventuel, vitesse, qualité en français, Windows, licences du programme et du modèle ; aucun
  plafond de ressources fixé à la place du propriétaire ; intégration après son choix) ; conservation automatique seulement si
  le responsable l'active ; liste commune des opérations sensibles adoptée (P3-5) ; adaptation des connecteurs et de
  l'assistant au crochet d'autorisation des écritures (P3-2) ; points d'information des revues.
- **Limites et suites conservées** : ordre des décisions d'accord en mode équipe synchronisé (après C3 de K) ; audio
  entré comme pièce jointe ou document hors accord et hors conservation (décision D2-2 à écrire par la coordination,
  D3-10) ; `providers.run` direct sans garde (M2R2-M-5) ; M2R4-M-3, M2R4-M-4, M2R4-M-7, M2R5-M-3, M2R6-M-3 ; M2R4-M-6
  attribué à K ; secrets WebDAV à ressaisir (M2-M-9) ; listes de modèles : première page seulement (m6) ; seule la
  signature du format audio contrôlée ; transcription facultative (R-19) ; connecteurs suivants (EC-41) et autres
  assistants (EC-42) hors mission ; envoi, transcription et extraction non vérifiés à l'écran (sans coffre en e2e) ;
  Windows, micro réel, coffre réel et services réels non vérifiés.

## Fichiers attribués (seuls modifiables)

> **Transfert du 2026-10-20 (moment B de la coordination, demandes O-11 de la session AP et ouverture de la session CF)** : les zones
> `src/core/contracts/api/providers.ts`, `src/core/providers/**`, `src/backend/modules/providers/**`, `src/renderer/features/providers/**`
> et les essais `providers*` passent à la session de domaine **AP** (`claude/chantier-ap-assistants`), **sauf** le moteur local de
> transcription (`src/backend/modules/providers/localEngine.ts`, `src/core/providers/localStt.ts`, `src/core/providers/transcription.ts`,
> chemin `providers.transcribe`) et la trousse R-34, qui restent à M. Les zones Connecteurs (`src/core/connectors/**`,
> `src/backend/modules/connectors/**`, `src/renderer/features/connectors/**`, essais `connectors*`) passent à la session **CF**
> (`claude/chantier-cf-connecteurs`). `tests/helpers/simulated/**` devient partagé, une tranche à la fois. Les puces ci-dessous ne valent
> plus, pour ces chemins, que pour M sur le moteur local.

- `src/backend/modules/providers/localEngine.ts`, `src/core/providers/localStt.ts`, `src/core/providers/transcription.ts` : seulement le moteur local de transcription (UC-31, R-34 ; chemin `providers.transcribe`)
- `src/backend/modules/providers/service.ts` (méthodes `transcribe` et `transcribeLocal`), `src/backend/modules/providers/index.ts` (entrée `providers.transcribe`) : seulement le chemin `providers.transcribe` du moteur local, une tranche à la fois selon la table d'ordre de passage du registre (CH-104)
- `tests/unit/local-stt.test.ts`, `tests/integration/local-transcription.test.ts`, `tests/e2e/local-stt.spec.ts`
- `tests/helpers/simulated/**` : seulement une tranche à la fois, sauf `rest-server.ts` et `rest-profiles/**`, à CF (fichiers nouveaux de CF1a ; point 52 de la fiche `connecteurs-familles`, choix de la coordination du 2026-10-20 ; registre, CH-105)
- Mission 2 (UC-30, UC-31) : `src/core/contracts/api/recordings.ts` (méthodes `recordings.*` ; pré-câblé vide),
  chemin transféré le 2026-10-12 (voir CORR-DATA/IDENTITE/AUDIO), `src/backend/modules/recordings/shares.ts`, chemin transféré le 2026-10-12 (voir CORR-DATA/IDENTITE/AUDIO),
  `tests/unit/recordings*.test.ts`, `tests/integration/recordings*.test.ts`, `tests/e2e/recordings-shares.spec.ts`, `tests/e2e/recordings.spec.ts`,
  `tests/fixtures/recordings/**`
- Lot K-14 (cession de la coordination, LIV-20261002-1135-M) : `src/core/contracts/api/recordingShares.ts` ; test de
  rendu de l'écran des enregistrements `tests/unit-web/recordings*.test.ts` (MC30-M-4)
- `docs/chantiers/M-fournisseurs.md`

Tout autre fichier est en lecture seule, en particulier `src/backend/app/secrets.ts`, `src/core/imports/**`, le noyau
des propositions, `src/backend/util/files.ts` et `src/backend/util/hash.ts` (`copyFileAtomic`, `sha256File`), le module Réunions, `docs/conception/FOURNISSEURS.md` et les registres de modules.

- `src/core/recordings/audio.ts`, `src/core/recordings/wav.ts`
- `src/renderer/features/recordings/decodeAudio.ts`, `src/renderer/features/recordings/index.tsx`, `src/renderer/features/recordings/reads.ts`, `src/renderer/features/recordings/RecordingShares.tsx`, `src/renderer/features/recordings/recordings.css`, `src/renderer/features/recordings/TranscriptExcerpts.tsx`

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

### M-1 — Libellés du journal et du tableau de bord pour les fournisseurs et les politiques
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — commit d8a187e — 2026-09-28T08:16Z
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Pouvez-vous ajouter les libellés des genres d'entités `provider`, `provider_run` (et, pour les connecteurs, les actions `secret_set`, `secret_cleared`, `policy_set`) dans `src/renderer/features/history/JournalPage.tsx` et `src/renderer/features/projects/history-text.ts`, et afficher « assistant » au lieu de `ai` dans l'encart « Propositions à valider » de `CockpitView.tsx` ? »
- Contexte : Les événements des modules portent un résumé français (`data.summary`), affiché ; mais le genre d'entité et l'action restent bruts dans le journal (ex. « provider », « key_set »), et le tableau de bord affiche `ai` comme origine d'une proposition (la fiche d'un objet, elle, dit déjà « assistant » : `SOURCE_LABELS` de `ItemEditor.tsx`). Fichiers de la coordination : lecture seule pour M.
- Options : (a) libellés ajoutés par la coordination à l'intégration (recommandé) ; (b) laisser les valeurs brutes (le résumé reste lisible).
- Bloqué : rien (présentation seulement).
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-M-1
- Historique des réponses : REP-20260928-0900-M-1

### M-2 — Portée des capacités `providers.*` et `connectors.*` (RC-03)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — commit d8a187e — 2026-09-28T08:16Z
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Pouvez-vous transmettre au chantier K les précisions de portée suivantes pour les méthodes de M : `providers.preview`, `providers.run`, `providers.runs` → portée « projet » (paramètre `projectId`) ; `connectors.*` → portée « projet » de la connexion (paramètre `id` → projet de la connexion, `projectId` pour `list`, `inspect`, `create`) ; `providers.setKey`, `providers.enable`, `providers.create`, `providers.update`, `providers.archive`, `connectors.setPolicy`, `connectors.setSecret` → nature « administration » ; `providers.catalog`, `connectors.catalog` → lecture ? »
- Contexte : RC-03 : sans précision, chaque méthode reste sous la règle par défaut (portée « espace », écriture), ce qui convient pour la sécurité mais empêche d'accorder l'usage d'un assistant ou d'un connecteur projet par projet. RC-01 : « qui peut configurer une politique relève des droits » (R-21). M n'écrit jamais dans `src/core/access/**`.
- Options : (a) précisions ci-dessus transmises à K (recommandé) ; (b) règle par défaut conservée.
- Bloqué : rien (la règle par défaut s'applique).
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-M-2
- Historique des réponses : REP-20260928-0900-M-2

### M-3 — Migrations nouvelles à figer à l'intégration (règle 11)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — commit d8a187e — 2026-09-28T08:16Z
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « À l'intégration, pouvez-vous ajouter `providers.0001_init` et `connectors.0002_transport_politique` à la liste `INTEGRATED` de `tests/unit/migrations-frozen.test.ts` ? »
- Contexte : Deux migrations nouvelles, jamais diffusées (M ne les modifiera plus après intégration) ; le test figé appartient à la coordination.
- Options : (a) ajout à l'intégration (recommandé).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-M-3
- Historique des réponses : REP-20260928-0900-M-3

### M-4 — Documentation partagée et recette Windows
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — commit d8a187e — 2026-09-28T08:16Z
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « À l'intégration, pouvez-vous mettre à jour `docs/conception/FOURNISSEURS.md` §2 (état du code), `docs/STATUS.md` (UC-39, UC-40, UC-41), `docs/coordination/ECARTS.md` (EC-41, EC-42) et ajouter à `docs/VERIFICATION_WINDOWS.md` une étape « clé enregistrée dans le coffre du poste (protection des données de Windows), relue après redémarrage ; refus explicite si indisponible » ? »
- Contexte : Ces documents sont tenus par la coordination. Le comportement réel d'Electron `safeStorage` n'est vérifié ni sous Linux sans trousseau ni sous Windows par ce chantier (les tests utilisent un coffre en mémoire ; l'e2e n'enregistre aucun secret).
- Options : (a) mise à jour à l'intégration (recommandé), avec les résultats du compte rendu de cette fiche.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-M-4
- Historique des réponses : REP-20260928-0900-M-4

### M-5 — Intégration de la mission 2 (UC-30, UC-31) : migration à figer, portée d'accès, libellés, documentation
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — commit 07f603d — 2026-09-28T11:55Z (heure corrigée d'après le commit `55f52b6`, LM3-6)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « À l'intégration de la mission 2, pouvez-vous (1) ajouter `recordings.0001_init` à la liste `INTEGRATED` de `tests/unit/migrations-frozen.test.ts` ; (2) transmettre à K la précision D2-10 « administration, portée espace » pour `recordings.setRetention`, `recordings.applyRetention` et `recordings.setNotice`, « lecture » pour `recordings.settings`, `recordings.previewRetention`, `recordings.meeting`, `recordings.list`, `recordings.transcript`, `recordings.previewSend`, `recordings.previewExtraction`, portée « projet » (cible résolue par `resolveAccessTarget` du module) pour les autres méthodes `recordings.*` ; (3) ajouter les libellés des genres d'entités `recording`, `recording_consent`, `recording_transcript`, `recording_retention` au journal ; (4) mettre à jour `docs/STATUS.md` (UC-30, UC-31) et `docs/conception/FOURNISSEURS.md` (transcription externe « testée sur serveur simulé », moteur local « conçu ») ? »
- Contexte : Fichiers tenus par la coordination ou par K (lecture seule pour M). Sans (2), la règle par défaut (portée espace, écriture) s'applique, ce qui est sûr mais ne distingue pas l'administration de la conservation. `recordings.redeemSendConsent` n'a de sens qu'en appel imbriqué depuis `providers.transcribe` ; il est protégé par le jeton à usage unique quel que soit le droit.
- Options : (a) points 1 à 4 faits à l'intégration (recommandé) ; (b) point 2 reporté : règle par défaut conservée.
- Complément corrigé (relance 2, 2026-09-28T13:05Z) selon les **décisions de la coordination** (à transmettre tel
  quel à K après l'intégration de M) ; remplace le complément de la relance 1. Compte : **16 méthodes `recordings.*`**
  (dont `recordings.redeemSendConsent`, toujours permise, et `recordings.sendAllowed`, classement retenu par la
  décision M2R2-M-1 : « lecture », portée projet, cible par `transcriptId`) **plus `providers.transcribe`** :
  - « administration », portée espace : `recordings.setRetention`, `recordings.applyRetention`, `recordings.setNotice` ;
  - « lecture », portée espace : `recordings.settings`, `recordings.previewRetention` ;
  - « lecture », portée projet facultative (résultat filtré, comme `providers.runs`) : `recordings.list` ;
  - « lecture », portée projet : `recordings.meeting`, `recordings.transcript`, `recordings.previewSend`,
    `recordings.previewExtraction`, et `recordings.sendAllowed` (ajoutée à la relance 2 : relue par `providers.run`
    avant chaque partie d'une extraction ; cible résolue par `transcriptId`) ;
  - « écriture », portée projet (cible par `resolveAccessTarget` du module) : `recordings.recordConsent`,
    `recordings.importAudio` (plus `sources: ['sourcePath']`), `recordings.transcribe`, `recordings.extractActions` ;
  - `providers.transcribe` et `recordings.redeemSendConsent` : « toujours permises », l'autorisation étant portée par
    le jeton d'accord à usage unique émis par `recordings.transcribe` (contrôlé à la portée du projet).
- Bloqué : rien côté M (D2-10 révisée : intégration avec la règle par défaut, prudente).
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-1240-M-5
- Historique des réponses : REP-20260928-1240-M-5

### M-6 — Mission 3 : précision d'accès de `recordings.setAutoRetention`, libellés du journal, décision du modèle local
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — commit c57e9b1 — 2026-09-29T10:37Z (heure corrigée d'après le commit `10313d8` qui l'introduit, M3-M-4)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Pouvez-vous (1) transmettre à K la précision d'accès de la méthode neuve `recordings.setAutoRetention` : « administration », portée espace (comme `recordings.setRetention`) ; (2) ajouter au journal les libellés des actions neuves `recording_retention` : `auto_enabled`, `auto_disabled`, `applied_auto`, `auto_failed`, et `recording_transcript` : `discarded` si ce n'est déjà fait ; (3) transmettre au propriétaire le rapport « Évaluation des moteurs de transcription locale — pour le propriétaire » de cette fiche, avec la demande d'ouvrir, s'il souhaite une mesure complémentaire, les hôtes `huggingface.co`, `alphacephei.com` et `www.openslr.org` (refusés par la politique réseau de la session) ? »
- Contexte : R-31 et mission 3 point 4 : l'application automatique d'une règle n'est jamais activée par défaut ; méthode neuve sous la règle par défaut (écriture, portée espace) en attendant K. R-34 et D3-7 : le choix du modèle revient au propriétaire ; aucune intégration à l'installateur avant ce choix (ensuite, demande de construction à la coordination). Fichiers de K, de la coordination et du journal : lecture seule pour M.
- Options : (a) points 1 à 3 (recommandé) ; (b) point 3 seul, les précisions suivant l'ordre de D2-10 révisée.
- Bloqué : l'intégration du moteur local (attend le choix du propriétaire) ; rien d'autre.
- Peut continuer : tout le reste de la mission 3 (points 1, 2 et 7 après leurs pré-câblages).
- Réponse en vigueur : REP-20260929-1050-M-6
- Historique des réponses : REP-20260929-1050-M-6

### M-7 — Mission 3, points 1, 2 et 7 : test `meetings.spec.ts`, précisions d'accès des captures, déclaration de réplication
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — commit 73dc439 — 2026-09-29T11:01Z (heure corrigée d'après le commit `4b37c2e` qui l'introduit, M3-M-4)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Pouvez-vous, à l'intégration, (1) adapter `tests/e2e/meetings.spec.ts:53` : la mention « aucun enregistrement audio ni transcription » disparaît parce que le panneau « Enregistrement » est déclaré ; texte attendu à la place : `await expect(r1.locator('[data-recording-panel]')).toContainText('Aucun accord d’enregistrement en vigueur');` ; (2) transmettre à K les précisions d'accès des méthodes neuves : `recordings.startCapture`, `appendCapture`, `pauseCapture`, `resumeCapture`, `stopCapture`, `abortCapture`, `recoverCapture` : « écriture », portée projet (cible par `resolveAccessTarget` du module : `meetingId` ou `captureId`) ; `recordings.captures` : « lecture », portée projet ; (3) noter que `recordings.appendCapture` porte des octets (`chunk`, raison de non-capture `binary`) ? »
- Contexte : Fichier `tests/e2e/meetings.spec.ts` de la coordination (livraison LIV-20260929-0850-M : « quand ton panneau le rend faux, écris-le dans « Demandes au coordinateur » avec le texte attendu »). Seul échec de `npm run verify` sur `73dc439` (65 parcours e2e réussis, 1 échoué : celui-ci). Méthodes neuves sous la règle par défaut (écriture, portée espace) en attendant K. Aucune déclaration `replication` n'est faite par M dans cette partie (point 7 : non exigée) : les méthodes de M restent `undeclared`.
- Options : (a) points 1 à 3 à l'intégration (recommandé) ; (b) point 1 seul.
- Bloqué : `npm run verify` vert sur la branche de M (le test à adapter appartient à la coordination).
- Peut continuer : tout.
- Réponse en vigueur : REP-20260929-1255-M-7
- Historique des réponses : REP-20260929-1255-M-7

### M-8 — Évaluation Windows de la transcription locale (R-34 précisée) : trousse de mesure à présenter au propriétaire
- Statut : répondue
- Répondant attendu : coordination (vérification ciblée de la trousse corrigée, puis présentation au propriétaire)
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — commit `8e32c3f` — 2026-09-29T12:32Z ; **reposée** après les corrections TW-1 à TW-19 (LIV-20260929-1615-M) puis TW2-1 à TW2-10 (LIV-20260929-2345-M) ; **trousse à remettre : commit `dc749da`** (après TW5-1 à TW5-12, revue `2026-09-30-trousse-windows-M8-TW5.md` ; précédemment `03472bf`, `f93bb7e`, `f9faa76`), **nouvelle vérification ciblée attendue avant remise** (`tests/fixtures/recordings/stt-eval/**`, branche claude/chantier-m-fournisseurs), trousse jugée remettable (revue `2026-09-30-trousse-windows-M8-levee2.md`), mineurs TW3 corrigés
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Pouvez-vous faire vérifier la trousse corrigée (revue `2026-09-29-trousse-windows-M8.md`, constats TW-1 à TW-19), puis la présenter au propriétaire (`tests/fixtures/recordings/stt-eval/windows/LISEZMOI.md`, résumé ci-dessous) et lui demander : (1) un **poste Windows représentatif** (bureautique courant, sans GPU dédié), branché sur secteur, dont le Contrôle intelligent des applications n'est pas activé (sinon un autre poste : aucune désactivation demandée) et, pour la configuration « 8 Go sans AVX-512 », un poste dont le processeur n'a pas AVX-512 (la trousse le relève) limité à 8 Go (poste de 8 Go, ou option « Mémoire maximale » de `msconfig` qu'il applique et annule) ; (2) de **vrais enregistrements de réunions en français** (1 à 3 h, accord des personnes à sa charge), déposés avant la première mesure, avec transcriptions de référence faites par une personne selon `CONSIGNES-TRANSCRIPTION.md` (brouillon d'un moteur permis mais déclaré) ; (3) s'il exécute lui-même la trousse (double-clic sur `1-preparer.cmd` réseau actif, puis `2-mesurer.cmd` réseau coupé, environ une journée par configuration, reprise automatique, et `3-essai-manuel.cmd`, 5 min) ou s'il préfère une session Claude Code lancée sur ce poste, **qui n'ouvre que `travail\resultats`** (jamais `enregistrements` ni `travail\prive`, où se trouvent les morceaux audio, les références, les textes produits et les journaux) ; (4) de relire puis transmettre les fichiers `travail\resultats\*.json` (chiffres et description du poste seulement) ; (5) d'ouvrir à la session de M les hôtes `huggingface.co` (fiches des modèles Parakeet et Canary, conditions des fichiers GGML de whisper.cpp, corpus public SUMM-RE à examiner) et `alphacephei.com` (licences et empreintes des modèles Vosk), et, pour mémoire, `www.openslr.org`, afin de lire ces licences à la source ; sur le poste de mesure, les hôtes à laisser joignables pendant la préparation sont : `github.com`, `release-assets.githubusercontent.com`, `api.nuget.org`, `pypi.org`, `files.pythonhosted.org`, `registry.npmjs.org`, `huggingface.co` (et ses serveurs de fichiers), `alphacephei.com` ; (6) s'il le souhaite, d'installer le runtime Visual C++ de Microsoft si la trousse signale son absence (whisper.cpp non mesurable sinon) — décision et droits d'administrateur à lui ? »
- Contexte : REP-20260929-1200-R-34 (aucun choix sur les mesures Linux ; évaluation complétée sous Windows) ; aucune mesure Windows possible dans les sessions Cloud (conteneurs Linux). Revue de la trousse : « à corriger avant remise » (TW-1 à TW-3 bloquants) ; corrections faites et essayées sous Linux (fiche M, comptes rendus des relances LIV-20260929-1615-M, « Trousse de mesure Windows (TW-1 à TW-19) », et LIV-20260929-2345-M, TW2-1 à TW2-10). Résumé du mode d'emploi : rien installé dans Windows ni droits d'administrateur ; suppression = effacer le dossier ; mise en veille empêchée (sans droits), veille détectée = passage invalidé et refait ; environ 8 Go de disque, 3,5 Go téléchargés depuis les sources officielles avec contrôle d'empreinte ; enregistrements lus en flux (mémoire bornée) ; mesure réseau coupé (refusée sinon, recontrôlée avant chaque exécution ; route par défaut décisive ; mandataire réglé sur le poste essayé, même s'il refuse ; fichier PAC non lu, couvert par la route par défaut ; préparation par un accès direct à Internet) ; résultats : chiffres et description du poste, garde-fou contre toute suite de 4 mots d'un texte ; SmartScreen, Contrôle intelligent des applications et antivirus documentés, jamais contournés (aucun certificat acheté) ; R-31 : rien n'est envoyé. Non essayé sous Windows : voir la fiche.
- Options : (a) le propriétaire exécute la trousse sur son poste (recommandé : aucun accès distant) ; (b) session Claude Code sur ce poste, limitée à `travail\resultats` ; (c) corpus public seul (si sa licence le permet) en plus du corpus de synthèse, sans enregistrements du propriétaire (moins représentatif).
- Bloqué : la section « Évaluation Windows — pour le propriétaire » (résultats, limites, recommandation) et, après son choix, l'intégration du moteur et du modèle ; la lecture à la source des licences des modèles NVIDIA, GGML et Vosk.
- Peut continuer : tous les autres points de la mission 3.
- Réponse en vigueur : REP-20260930-1255-M-8 (PC personnel ; corpus mixte ; session Claude Code sur le poste, limitée à `travail\resultats` ; `huggingface.co` et `alphacephei.com` ouverts) ; suites TW4-1 à TW4-4 faites (compte rendu du 2026-09-30, LIV-20260930-1300-M et LIV-20260930-1320-M) ; vérification ciblée de la coordination attendue avant remise
- Historique des réponses : REP-20260930-1255-M-8

### M-9 — `docs/formats/MATRICE.md` régénérée (une ligne) après la limite de l'agenda `.ics`
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-09-30 (commit de la mission 4 (b), CalDAV)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « La limite déclarée du format `ics` (`src/core/connectors/formats.ts`, fichier de M) change avec CalDAV et l'import `.ics` (lecture et rapport) ; la matrice générée `docs/formats/MATRICE.md`, qui n'est pas un fichier de M, a été régénérée par `npm run formats:matrice` (une seule ligne changée), faute de quoi `tests/unit/formats-matrix.test.ts` échoue. Acceptez-vous cette ligne à l'intégration, ou préférez-vous la régénérer vous-même ? »
- Contexte : LIV-20260930-1540-M, mission 4 (b) ; ligne ancienne « Import d’un fichier .ics : non prévu dans ce lot (… connecteur CalDAV, « conçu ») », nouvelle « Import d’un fichier .ics : lecture et rapport seulement (…) ; Project OS reste maître de l’agenda. »
- Options : (a) garder la ligne régénérée (recommandé : produite par l'outil du dépôt) ; (b) la régénérer à l'intégration.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### M-10 — Messagerie IMAP/SMTP : précisions d'accès des méthodes `connectors.mail*` et migration `connectors.0003_messagerie` à figer
- Statut : répondue
- Répondant attendu : coordination (avec K pour le catalogue d'accès)
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-09-30 (mission 4 (b), messagerie)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Les nouvelles méthodes `connectors.mailAccounts`, `mailCreate`, `mailArchive`, `mailSetSecret`, `mailTest`, `mailMessages`, `mailPropose`, `mailPreviewSend`, `mailSend`, `mailSends` relèvent aujourd'hui de la règle d'accès par défaut (`src/core/access/catalog.ts`, fichier de K). Proposition de M, alignée sur les connexions : lecture pour `mailAccounts`, `mailSends` ; écriture sur le projet pour `mailCreate`, `mailArchive`, `mailTest`, `mailMessages`, `mailPropose`, `mailPreviewSend`, `mailSend` ; administration (comme `connectors.setSecret`) pour `mailSetSecret`. Pouvez-vous faire poser ces précisions, et figer à l'intégration la nouvelle migration `connectors.0003_messagerie` (règle 11) ? »
- Contexte : LIV-20260930-1845-M ; espace `connectors.*` non capté (aucune déclaration de réplication du module) : comptes, propositions et envois restent sur le poste ; les propositions créées passent par le noyau (règle des écritures de service, opération `connector`).
- Options : (a) précisions ci-dessus (recommandé) ; (b) règle par défaut conservée.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260930-2130-MC11 (lecture pour `mailAccounts`, `mailSends` ; administration pour les huit autres ; migration figée)
- Historique des réponses : REP-20260930-2130-MC11

### M-11 — ADR-K8 : écarts de fond entre la partie de M (`dc749da`) et la table de K r4 (`8a41fb8`)
- Statut : répondue
- Répondant attendu : coordination (avec K)
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-09-30 (MC10-M-2)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « La table de K r4 fait foi et est reproduite dans la fiche M. Restent quatre écarts de fond (pas de nom), à trancher avant le contrat : (1) la table des copies reçues est **écrite et vidée par `sync` seul** (K) alors que M la voyait écrite par M (affichage, échéance) : M lit seulement, et le retrait d'une copie échue passe par `retire` dans la file — d'accord ? (2) **compteur à l'écran d'arrêt** : M affiche « remises : N ; suppressions confirmées : inconnu » faute d'accusé de suppression au point — K prévoit-il un accusé (`/v1/contents/<id>/ack`) ? (3) **identité de l'auteur** (ADK9-4) : la colonne `author_account_id` imposée par K suppose la migration `recordings.0003` de M (`created_by_account_id`, règle prudente pour les anciennes lignes) — à inscrire dans le lot ? (4) **citation dans tous les modes** (ADK9-6) : la migration de M écrit dans `proposals` (table de la coordination) — accord écrit attendu. »
- Contexte : LIV-20260930-1920-M, MC10-M-2 ; revue `2026-09-30-revue-ADR-K8-r3.md`.
- Options : (a) réponses de K r4 appliquées telles quelles (recommandé) ; (b) autre.
- Bloqué : le code du partage (aucun avant le contrat et la revue).
- Peut continuer : tout le reste.
- Réponse en vigueur : REP-20260930-2130-MC11 (table de K à `b30795c` ; (1) à (4) appliqués dans l'ADR ci-dessous)
- Historique des réponses : REP-20260930-2130-MC11

### M-12 — Registre : `recordingShares.ts` cédé à M ; test de rendu `tests/unit-web/recordings*.test.ts`
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-10-02 (LIV-20261002-1135-M)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « La livraison LIV-20261002-1135-M cède `src/core/contracts/api/recordingShares.ts` à M ; je l'ai ajouté à mes fichiers attribués, mais `check-overlaps` signale encore « responsabilité TECH.contrat-k14-c5 (ligne 251) de la coordination sur ce fichier » (à examiner). Pouvez-vous mettre le registre à jour ? Même question pour le test de rendu de mon écran `tests/unit-web/recordings-excerpts.test.ts` (MC30-M-4), ajouté à mes fichiers attribués (motif `tests/unit-web/recordings*.test.ts`). »
- Contexte : LIV-20261002-1135-M (parties 1 et 3) ; `docs/CONTRACTS.md` §9.4 point 2.
- Options : (a) registre mis à jour comme ci-dessus (recommandé) ; (b) autre attribution.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### M-13 — `check-overlaps` : `tests/unit/contrat-k14.test.ts` signalé « hors attribution » (lignes autorisées)
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-10-02 (LIV-20261002-1430-M)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Les livraisons LIV-20261002-1330-M (MC31-M-1) et LIV-20261002-1430-M (MC32-M-1, M-2) m'autorisent à adapter les seules lignes de `tests/unit/contrat-k14.test.ts` (fichier de la coordination) qui portent les champs changés. Depuis la poussée de `4ae30b0`, `check-overlaps --chantier M` compte un **bloquant nouveau** `HORS_ATTRIBUTION` sur ce fichier. Pouvez-vous inscrire l'autorisation au registre (exception bornée à ces lignes) ou reprendre ces lignes vous-même à l'intégration ? »
- Contexte : MC31 et MC32 ; lignes touchées : fixture `publish` (`coveringScope`, `authorizationRef`), cas refusés `date`, `heure`, `portee`, `sansReference`, formes de `requestGrant` (`meetingId`).
- Options : (a) exception inscrite au registre (recommandé) ; (b) lignes reprises par la coordination.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### M-14 — Gestionnaires `recordingShares.*` livrés : test « méthodes non livrées » de la coordination et liste de Q
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-10-02 (LIV-20261002-1430-M, point 3)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Les 16 gestionnaires `recordingShares.*` sont enregistrés par le module `recordings` (commit séparé de celui des migrations). Le test de la coordination `tests/unit/contrat-k14.test.ts` › « K-14 : méthodes non livrées sur l’application réelle » (attente `UNSUPPORTED` pour `publish`, `list`, `retire`) échoue donc sur ma branche, et `npm run verify` s'arrête sur lui. Je ne le modifie pas (fichier de la coordination, hors des lignes autorisées). Pouvez-vous, à l'intégration des gestionnaires, remplacer ce test (par exemple : refus `individual_mode` en mode individuel, rien d'écrit) et livrer à Q la sortie de ces 16 méthodes de sa liste « non livrée » (§9.1 point 11) ? »
- Contexte : `docs/CONTRACTS.md` §9.1 point 11, §9.4 point 5 ; la coordination intègre d'abord les migrations (`5804da2`).
- Options : (a) test remplacé et liste de Q mise à jour à l'intégration des gestionnaires (recommandé) ; (b) autorisation donnée à M d'adapter ce seul test.
- Bloqué : `npm run verify` vert sur la branche de M tant que les gestionnaires y sont.
- Peut continuer : tout (écrans, conservation portée).
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### M-15 — Source du rejeu reçu : `station` (§9.4 point 5) ou `received` (§9.1 point 12 et code) ?
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-10-02 (LIV-20261002-1700-M, MC34-M-3)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « La relance et le §9.4 point 5 nomment la source d'un rejeu reçu `station` (« `point` au point, `station` sur un poste qui reçoit »), alors que le contrat codé (`ReplayRequest.source`, `SessionCallInfo.replaySource` : `'point' | 'received' | null`, fichier figé `src/backend/workspace/session.ts`) et le §9.1 point 12 disent `received`. J'applique `received` (seule valeur que le code accepte ; choix réversible, à revoir). Pouvez-vous corriger le §9.4 point 5, ou dire si le contrat doit changer ? »
- Contexte : MC34-M-3 ; `shares.ts` (`checkedHere`), `index.ts` (divergence signalée).
- Options : (a) §9.4 point 5 corrigé en `received` (recommandé) ; (b) contrat changé en `station` par la coordination, puis M suit.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : LIV-20261002-1800-M (MC35-M-3 : `received`, §9.4 point 5 corrigé)
- Historique des réponses : LIV-20261002-1800-M

### M-16 — `setAuthorization` : dates d'effet facultatives dans le schéma, exigées par le gestionnaire
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-10-02 (LIV-20261002-1800-M, MC35-M-2)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « MC35-M-2 fait porter les dates d'effet par l'opération (`futureSince`, `pastSince`). Les rendre **obligatoires** dans le schéma ferait échouer la ligne de `tests/unit/contrat-k14.test.ts` qui accepte `{ future: true, past: false }` (hors exception CH-47). J'ai donc pris le choix réversible le plus sûr : facultatives dans le schéma, **exigées par le gestionnaire** à l'origine et au point (`VALIDATION`), reprises telles quelles au rejeu reçu (absentes : calcul local, forme ancienne). Pouvez-vous adapter cette ligne (dates présentes) pour que je les rende obligatoires dans le schéma, ou garder ce choix ? »
- Contexte : `src/core/contracts/api/recordingShares.ts` (`setAuthorization`, `authorizationSinces`) ; `shares.ts` (`checkSince`).
- Options : (a) ligne du test de contrat adaptée par la coordination, puis dates obligatoires dans le schéma (recommandé) ; (b) choix actuel gardé.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : LIV-20261003-1739-M (option (a) : ligne du test de contrat à la forme complète ; dates obligatoires ; refus de la forme ancienne ; CH-47 étendue à cette ligne)
- Historique des réponses : LIV-20261003-1739-M

### M-17 — Libellés d'historique du partage (`src/renderer/features/projects/action-labels.ts`, `history-text.ts`)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-10-03 (LIV-20261003-1739-M, MC36-M-1)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Le garde-fou `tests/unit-web/history-libelles.test.ts` exige un libellé pour toute action inscrite. L'écart appliqué au rejeu reçu (genre propre au poste `recording_share_gap`) est inscrit avec l'action existante `updated` (« Modification ») et un résumé « Écart avec le point : … » (choix réversible). Pouvez-vous ajouter un libellé propre (proposition : action `gap`, « Écart avec le point ») ? Par ailleurs, les actions des genres du partage, passées en 4ᵉ argument de l'aide d'écriture (donc non lues par le garde-fou), n'ont pas de libellé : `set`, `requested`, `refused`, `stopped`, `purged`, `consent_withdrawn`, `retired` (`accepted` et `published` en ont un, d'un autre sens). Proposition : « Autorisation de partage réglée », « Demande de partage », « Demande refusée », « Partage arrêté », « Partage supprimé partout », « Partage arrêté (accord retiré) », « Copie échue retirée ». »
- Contexte : `src/backend/modules/recordings/shares.ts` (`record`, `recordGap`) ; fichiers de libellés de la coordination (CH-46).
- Options : (a) libellés ajoutés par la coordination, puis M passe l'écart à `gap` (recommandé) ; (b) libellés génériques gardés.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : LIV-20261003-1935-M (option (a) : libellés ajoutés par la coordination à son prochain passage ; M passe l'écart à `gap` après leur intégration)
- Historique des réponses : LIV-20261003-1935-M

### M-18 — SMTP par nodemailer : un destinataire refusé n'empêche plus la remise aux autres
- Statut : répondue
- Répondant attendu : coordination (règle du produit : propriétaire si besoin)
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-10-06 (LIV-20261006-1450-M, Q-23)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « nodemailer 10.0.15 envoie `DATA` dès qu'un destinataire au moins est accepté (`smtp-connection/index.js`, `_actionRCPT` : « if (envelope.rejected.length < envelope.to.length) … DATA ») ; aucune option ne l'empêche, et l'importation racine `nodemailer` (seule permise, `scripts/dependency-scopes.mjs`) n'offre pas de commande SMTP au détail. La règle actuelle du produit est « un refus du serveur signifie que rien n'est remis » (un destinataire refusé arrête l'envoi avant le texte). Que retenir ? »
- Contexte : `src/backend/modules/connectors/mail-wire.ts` (`smtpSendSession`) ; essais `tests/integration/connectors-mail.test.ts` (refus du destinataire, MC13-M-1) ; décision Q-23 (« la politique du produit ne se délègue pas »). Le reste de la politique SMTP se garde avec nodemailer : grammaire stricte relue sur `err.response`, issue inconnue après la fin du texte (flux du message entièrement lu), masquage des secrets, délai, liaison.
- Options : (a) garder le client SMTP du projet (nodemailer non employé pour l'envoi) ; (b) nodemailer, en acceptant la remise partielle, avec un résultat qui nomme les destinataires refusés et une trace exacte ; (c) nodemailer avec un seul destinataire par envoi (l'écran l'imposerait) ; (d) autre.
- Bloqué : le passage de SMTP à nodemailer seulement.
- Peut continuer : tout le reste (IMAP passé à imapflow dans ce lot ; SMTP inchangé en attendant, choix réversible R-42).
- Réponse en vigueur : REP-20261006-1630-M-18 (R-42, option (a) : le client SMTP du projet est gardé ; la règle « tout ou rien » de l'envoi ne change pas ; `nodemailer` reste déclaré mais non employé, dit dans `docs/DEPENDENCIES.md`)
- Historique des réponses : REP-20261006-1630-M-18 (LIV-20261006-1610-M)

### M-19 — Tables du module `providers` propres au poste : déclaration qui touche un essai de la coordination
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier M — session session_015EgUvDUdQDKJrC8snxCeFb — branche claude/chantier-m-fournisseurs — 2026-10-06 (LIV-20261006-1610-M, R-48)
- Session destinataire : session_015EgUvDUdQDKJrC8snxCeFb
- Question exacte : « Mon choix pour `provider_configs`, `provider_tests` et `provider_runs` est « propres au poste ». Le déclarer exige `replication: { stationTables: [...], uncapturedMethods: ['providers.*'] }` dans `src/backend/modules/providers/index.ts` (aucune méthode captée, comme aujourd'hui). Cela fait échouer deux essais de la coordination qui prennent `providers` comme exemple de module sans déclaration (`tests/integration/capture-precablage.test.ts:183` attend `undeclared` pour `providers.run` ; `:319`, écrivain d'un module non déclaré appelé en imbriqué, avec `providers.create`). Pouvez-vous changer l'exemple de ces essais (un module resté sans déclaration), ou me dire de garder `providers` sans déclaration ? »
- Contexte : LIV-20261006-1610-M, point 4 ; `docs/chantiers/K-collaboration.md` (étude courte §1) ; effet signalé : une table propre au poste est retirée de l'état initial.
- Options : (a) la coordination change l'exemple de ses deux essais, puis M déclare `providers` (recommandé) ; (b) `providers` reste sans déclaration (tables copiées dans l'état initial, comportement actuel) ; (c) portées espace (`provider_configs`, `provider_tests`) et projet (`provider_runs`), sans table propre au poste.
- Bloqué : la déclaration de `providers` seulement.
- Peut continuer : tout le reste (portées de `recordings` et de `connectors` déclarées dans ce lot).
- Réponse en vigueur : REP-20261006-1720-M-19 (R-42, option (a) : les deux essais de la coordination prennent `portfolio` comme exemple ; M déclare `providers`)
- Historique des réponses : REP-20261006-1720-M-19 (LIV-20261006-1800-M)

## ADR proposées (choix techniques réversibles du chantier)

- **ADR-M1 — Contrat « assistant » par protocole, fournisseurs décrits.** Quatre adaptateurs purs
  (`src/core/providers/protocols.ts` : compatible OpenAI, Anthropic, Gemini, Azure OpenAI) ; chaque fournisseur de la
  liste R-27 est une description (`catalog.ts`) ; le réseau est dans le module backend (`providers/http.ts` : délai,
  taille bornée, redirections jamais suivies). Aucun modèle figé ; version de l'API Anthropic envoyée dans l'en-tête
  `anthropic-version` = version du protocole, pas d'un modèle ; version d'API Azure saisie, jamais supposée.
- **ADR-M2 — L'état d'un fournisseur ou d'un connecteur est justifié par un test nommé.** `evidence` cite le test ;
  un test unitaire vérifie que tout état testé en cite un et qu'aucun n'est « vérifié sur un compte réel » (recette
  avec le propriétaire, jamais par un chantier). Fichiers locaux : « testé (tests automatisés du dépôt) ».
- **ADR-M3 — Activation.** Désactivée par défaut ; activable seulement si : état testé, adresse valide (http hors du
  poste refusé sans accord explicite), modèle choisi, clé présente si exigée, **test réussi du réglage courant**
  (adresse, modèle, version d'API, liaison — empreinte du réglage, pas la révision), accord explicite tracé (auteur,
  date, destination, données envoyées). Changer d'adresse ou de modèle désactive et retire l'accord.
- **ADR-M4 — Envoi d'un assistant = aperçu confirmé.** `providers.preview` rend le corps exact et une empreinte ;
  `providers.run` refuse (CONFLICT) si l'envoi diffère ; seules des propositions (`sourceKind: 'ai'`) sont créées, en
  une transaction après la réponse ; un échec (réseau, délai, erreur, réponse illisible) n'écrit que sa trace.
- **ADR-M5 — Transport WebDAV du moteur existant, application en deux temps.** Les transactions SQLite étant
  synchrones, l'application distante fait un passage à blanc (transaction annulée) qui calcule le contenu exact, un
  PUT conditionnel (`If-Match` / `If-None-Match: *`), puis refait l'application et ne la valide que si elle produit le
  même contenu ; tout échec après le PUT remet la version précédente sur le serveur (PUT ou DELETE conditionnel), sinon
  la cause est tracée. Serveur sans ETag : relecture et comparaison juste avant l'écriture (fenêtre de concurrence
  réduite, limite écrite). Lecture par `readExchangeBytes` : même code que le fichier local (aucune copie de
  `src/core/imports/**`).
- **ADR-M6 — Politique d'écriture (RC-04).** `confirm` par défaut ; `policy` accorde un périmètre (report dans le
  projet, créations, réécriture du fichier) ; toujours confirmés : première synchronisation (premier envoi hors du
  poste), conflit (valeur modifiée des deux côtés), décision arrivant dans un état terminé, suppression ou retrait,
  connexion modifiée depuis la politique (empreinte du périmètre). La politique est revérifiée sur l'analyse
  exactement appliquée ; chaque application porte `mode: 'policy'`, l'auteur et la date de la politique.
- **ADR-M7 — Accord d'envoi = jeton à usage unique (mission 2).** `recordings.transcribe` trace l'accord d'envoi
  (auteur, date, destination, données envoyées, empreinte de l'aperçu) et produit un jeton aléatoire de 32 octets dont
  seule l'empreinte SHA-256 est gardée ; il expire après 15 minutes et ne sert qu'une fois. `providers.transcribe` ne
  reçoit qu'une **référence** (`recordingId`, `configId`, jeton) et l'échange contre le chemin du fichier par
  `recordings.redeemSendConsent`, appelé par le dispatcher (contrôles d'accès compris), jamais par import de service.
  Un appel direct sans jeton valide est refusé (test). Le fichier est ensuite vérifié (sous `files/recordings` après
  résolution des liens, taille et SHA-256 inchangées) avant l'envoi.
- **ADR-M8 — Stockage des enregistrements.** Tables propres au module (`recordings.0001_init`) ; audio copié par
  `copyFileAtomic` sous `files/recordings/<réunion>/<id>-<nom portable>` ; transcriptions versionnées (texte,
  segments, moteur, modèle, destination) ; le projet est lu par `meetings.get` via le dispatcher ; aucune pièce jointe
  de réunion créée.
- **ADR-M9 — Conservation explicite.** Deux règles séparées (audio, transcription), **aucune par défaut**, durée en
  jours avec justification obligatoire, aperçu à empreinte puis application confirmée et tracée ; audio : fichier
  supprimé après la transaction, ligne conservée (« audio supprimé ») ; transcription : texte et segments effacés,
  métadonnées conservées. Aucun minimum légal codé ; aucune application automatique.
- **ADR-M10 — Textes longs découpés pour l'assistant.** Au-delà de 20 000 caractères, le texte est découpé en parties
  (`splitForAssistant`, coupure de préférence en fin de paragraphe ou de phrase) jusqu'à 200 000 caractères ; chaque
  partie est une requête affichée dans l'aperçu (« en N parties ») ; les actions sont fusionnées sans doublon de titre
  (`mergeActions`), l'usage additionné.

- **ADR-M11 — Moteur de transcription locale : exécution isolée et bornée (mission 3, proposé ; choix du modèle au
  propriétaire, R-34).** Programme envisagé : **sherpa-onnx** (Apache-2.0) avec **ONNX Runtime** (MIT), qui exécute
  tous les candidats mesurés (Whisper, Parakeet, Canary, Zipformer) avec un seul environnement (paquet npm
  `sherpa-onnx-node` + `sherpa-onnx-win-x64`, extension N-API). Exécution **hors du processus principal** : un
  processus enfant dédié (`utilityProcess` d'Electron ou `child_process`), une transcription à la fois, lancé à la
  demande et arrêté après ; l'audio est lu par ce processus depuis `files/recordings/` seulement (mêmes contrôles qu'à
  la remise du jeton : dossier, taille, SHA-256) ; découpage par détection de parole (Silero, MIT, 0,6 Mo) en morceaux
  de 20 s au plus ; durée bornée (délai proportionnel à la durée de l'audio, arrêt du processus au-delà, annulation par
  l'utilisateur) ; nombre de fils et mémoire **réglables**, sans plafond fixé à la place du propriétaire (la mémoire
  mesurée de chaque modèle est affichée) ; aucun accès réseau (le moteur local n'envoie rien : pas d'accord d'envoi,
  l'accord d'enregistrement suffit, R-31) ; résultat enregistré comme une transcription (même table, moteur « local »).
  Le moteur reste « conçu » et non activable tant que le propriétaire n'a pas choisi un modèle et que l'intégration
  n'est pas testée (état « testé » seulement sur exécution réelle). Intégration à l'installateur : demande à la
  coordination après le choix (`package.json`, `electron-builder.yml`, `DEPENDENCIES.md`, CH-13), revue de licence
  avant adoption, mentions de licence à faire valider (R-25).

## Évaluation des moteurs de transcription locale — pour le propriétaire

> **Première mesure, Linux** : le propriétaire ne choisit pas de modèle sur cette base (REP-20260929-1200-R-34) ;
> l'évaluation est complétée sous Windows (section « Évaluation Windows — préparation » ci-dessous).
> **Recalcul (2026-09-29, TW-12)** : avec la normalisation corrigée (grands nombres, décimales, heures, hésitations
> retirées des deux côtés), les TEM ci-dessous bougent d'au plus 0,4 point (Parakeet long 2,3 → 2,0 %, synthèse propre
> 2,9 → 2,7 % ; Whisper turbo long 2,6 → 2,3 %, propre 3,0 → 2,7 % ; medium, small, base : − 0,1 à − 0,4 ; Canary et
> Zipformer inchangés) ; classement inchangé. L'audio n'a pas été retraité : cette mesure a rééchantillonné le corpus
> par interpolation linéaire sans filtre (TW-10) ; la trousse et les scripts utilisent désormais un filtre.

Mission 3, point 3 (décision R-34 ; D3-7). **Faits mesurés, sans plafond de ressources fixé ; le choix revient au
propriétaire.** Mesures du 2026-09-29, chantier M (session Cloud Linux) ; prototype de mesure :
`tests/fixtures/recordings/stt-eval/` (corpus rédigé, scripts ; aucun modèle, binaire ni audio dans le dépôt).

**Machine** : machine virtuelle Linux, 4 cœurs Intel Xeon à 2,1 GHz (AVX-512), 16 Go de mémoire, **sans GPU**.
Programme : sherpa-onnx 1.13.8 (paquet Python, ONNX Runtime inclus), modèles quantifiés int8 publiés par sherpa-onnx.
Une exécution par modèle dans un processus séparé ; mémoire = pic de mémoire résidente du processus de mesure (Python
compris, environ 30 Mo de plus que le moteur seul).

**Corpus** (tout hors du dépôt, sauf le texte) :
- *réel* : 3 extraits Common Voice FR (**CC0**, 17 s, 36 mots) fournis avec le modèle zipformer-fr — trop peu pour un
  chiffre fiable ; indicatif seulement, et ce modèle a été entraîné sur Common Voice FR (avantage possible) ;
- *synthèse* : 48 phrases de réunion **rédigées pour le projet** (`corpus-reunion.txt`, 611 mots, nombres, dates,
  noms), lues par 4 voix de synthèse françaises Piper (gilles : jeu de données CC0 ; siwis : CC-BY 4.0 ; upmc,
  2 locuteurs : CC-BY-SA 4.0) : 192 extraits, 13 min ; version **bruitée** (réverbération courte et bruit blanc à
  15 dB) sur 2 voix, 96 extraits, 6,6 min ; **enregistrement long** de 3 min 50 (48 phrases enchaînées) découpé par
  la détection de parole Silero comme le ferait le produit. La synthèse est plus nette que la parole réelle : les taux
  mesurés sur elle sont **optimistes** ; ils servent à comparer les candidats entre eux. La voix gilles saute le tilde
  nasal (U+0303) : diction dégradée, gardée telle quelle pour tous les candidats.
- Taux d'erreur sur les mots (TEM) après normalisation (minuscules, ponctuation, apostrophes, nombres en chiffres
  convertis en lettres).

**Résultats** (TEM : plus bas = meilleur ; facteur temps réel : temps de calcul / durée de l'audio, < 1 = plus rapide
que le temps réel ; vitesse mesurée au calme sur l'enregistrement long et les extraits réels, 247 s d'audio) :

| Candidat (programme sherpa-onnx) | Taille ajoutée à l'installateur : compressée / installée | Mémoire max | GPU | Facteur temps réel 4 fils / 1 fil | TEM réel (36 mots) | TEM synthèse propre (2 444 mots) | TEM synthèse bruitée (1 222 mots) | TEM enregistrement long (611 mots) |
|---|---|---|---|---|---|---|---|---|
| **Parakeet TDT 0.6B v3** (NVIDIA, int8) | 459 Mo / 695 Mo | 0,9 Go | non | 0,065 / 0,128 | 8,3 % | 2,9 % | 13,8 % | **2,3 %** |
| **Canary 180M Flash** (NVIDIA, int8) | 146 Mo / 231 Mo | 0,48 Go | non | 0,086 / 0,173 | 13,9 % | **2,7 %** | 11,1 % | 2,6 % |
| **Whisper large-v3-turbo** (OpenAI, int8) | 540 Mo / 1 061 Mo | 1,65 Go | non | 0,260 / 0,749 | 8,3 % | 3,0 % | **10,5 %** | 2,6 % |
| Whisper medium (OpenAI, int8) | 552 Mo / 970 Mo | 2,4 Go | non | **1,146** / 1,773 | 8,3 % | 3,5 % | 17,3 % | 3,3 % |
| Whisper small (OpenAI, int8) | 209 Mo / 400 Mo | 0,95 Go | non | 0,303 / 0,516 | 16,7 % | 7,0 % | 25,3 % | 6,1 % |
| Zipformer FR en flux (icefall, int8) | 114 Mo / 152 Mo | 0,24 Go | non | 0,120 / 0,072 | 11,1 % | 9,0 % | 29,6 % | 6,1 % |
| Whisper base (OpenAI, int8) | 85 Mo / 185 Mo | 0,48 Go | non | 0,102 / 0,182 | 44,4 % | 16,4 % | 57,4 % | 13,7 % |
| Whisper tiny (OpenAI, int8) | 56 Mo / 128 Mo | 0,33 Go | non | 0,065 / 0,111 | 97,2 % | 24,5 % | 83,1 % | 19,8 % |

- **Taille ajoutée** = fichiers du modèle (int8 + jetons) + environnement d'exécution Windows (`sherpa-onnx-win-x64`
  1.13.8 : `onnxruntime.dll`, `sherpa-onnx-c-api.dll`, extension `sherpa-onnx.node` ; 23,5 Mo installés, 5,9 Mo
  compressés) + détection de parole Silero (0,6 Mo). Compression LZMA (`xz -6`, proche de celle de l'installateur
  NSIS) ; Mo = 10⁶ octets. Un seul modèle livré ; un second modèle ajouterait sa propre taille.
- **Chargement** du modèle : 0,4 s (tiny) à 5 s (medium). Whisper medium est **plus lent que le temps réel** sur cette
  machine (1 h d'audio ≈ 1 h 10 de calcul avec 4 cœurs) ; Parakeet et Canary transcrivent 1 h d'audio en 4 à 5 min
  (4 cœurs) ou 8 à 10 min (1 cœur). Zipformer (modèle en flux) est plus rapide avec 1 fil qu'avec 4 sur cette machine
  (mesuré deux fois).
- **Bruit** : tous les candidats se dégradent nettement ; les Whisper petits « inventent » du texte sur le bruit.
- **GPU** : aucun nécessaire ; tout a été mesuré sur processeur seul.

**Fonctionnement sous Windows : non mesuré** (aucun poste Windows dans cette session). Connu : sherpa-onnx publie un
paquet Windows x64 (npm `sherpa-onnx-win-x64`, contenu listé ci-dessus, non exécuté) ; les fichiers de modèle ONNX sont
identiques sur toutes les plates-formes ; la vitesse et la mémoire sous Windows restent à mesurer en recette, sur un poste
représentatif.

**Licences** (textes lus à la source quand elle était joignable) :
- Programme : **sherpa-onnx** — Apache-2.0 (fichier `LICENSE` du dépôt `k2-fsa/sherpa-onnx`, révision `040afe3` ;
  paquets npm et PyPI : Apache-2.0) ; **ONNX Runtime** — MIT (`LICENSE` de `microsoft/onnxruntime`, `c2650cc` ; ses
  avis de tiers sont à joindre). Redistribution permise avec le texte de la licence et les avis (NOTICE) ; pas de
  copyleft.
- Modèles **Whisper** (tiny à turbo) : MIT — « Whisper's code and model weights are released under the MIT License »
  (`README.md` et `LICENSE` de `openai/whisper`, `8609812`) ; conversion ONNX par sherpa-onnx.
- **Parakeet TDT 0.6B v3** et **Canary 180M Flash** (NVIDIA) : CC-BY-4.0 selon leurs fiches de modèle — **non lues ici**
  (huggingface.co refusé par la politique réseau de la session) ; attribution obligatoire ; à vérifier à la source avant
  toute adoption.
- **Zipformer FR** (icefall, entraîné sur Common Voice FR) : Apache-2.0 selon le `README.md` joint au modèle
  (« license: apache-2.0 ») ; source d'origine (huggingface.co) non lue.
- Conditions de redistribution à faire valider par un professionnel du droit avant diffusion (R-25).

**Non mesurés** (hôte refusé par la politique réseau de la session, ou trop lourd) : whisper.cpp (MIT ; mêmes poids
Whisper en format GGML sur huggingface.co) ; faster-whisper / CTranslate2 (MIT ; modèles sur huggingface.co) ; Vosk
(moteur Apache-2.0, lu ; modèles français sur alphacephei.com) ; Whisper large-v3 complet (~3 Go ; turbo en donne une
idée). Hôtes refusés : `huggingface.co`, `alphacephei.com`, `www.openslr.org` (corpus). Un corpus réel plus grand
(Common Voice FR, CC0 ; FLEURS, CC-BY 4.0) donnerait des chiffres plus fiables : possible si ces hôtes sont ouverts.

**Empreintes des fichiers mesurés** (SHA-256 ; archives de `github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-<nom>.tar.bz2`, paquet npm du registre) : nemo-parakeet-tdt-0.6b-v3-int8 `5793d0fd397c5778d2cf2126994d58e9d56b1be7c04d13c7a15bb1b4eafb16bf` ; nemo-canary-180m-flash-en-es-de-fr-int8 `7a38ed8b13f014ad632b09ff8d22e0c6f1359dd046af9235d281dfae841b9ab9` ; whisper-turbo `b11acbbcd660b44a8e0df33724feb5aaa709cf65668f2823d59f656312544f22` ; whisper-medium `614b1172557049069d846c29d9399640bce83a4dd6c580decebd9ce2a4f32c33` ; whisper-small `486a46afbb7ba798507190ffe02fea2dd726049af212e774537efac6afb210a6` ; whisper-base `911b2083efd7c0dca2ac3b358b75222660dc09fb716d64fbfc417ba6c99ff3de` ; whisper-tiny `c46116994e539aa165266d96b325252728429c12535eb9d8b6a2b10f129e66b1` ; streaming-zipformer-fr-2023-04-14 `77d4cbd61dcfa55fd2c14efc0ce5c6798be5931c05f35df5bab60c921950bb8c` ; silero_vad.onnx `9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6` ; npm sherpa-onnx-win-x64-1.13.8.tgz `fe522f02a5c113c2567a43982107ef41ae517f9a431931e90731e7e4d4341073`.

**Options présentées au propriétaire** (aucune n'est recommandée à sa place ; toutes respectent R-34 : moteur et modèle
dans l'installateur, hors ligne) :
1. **Compromis léger** — Canary 180M Flash : +146 Mo à l'installateur, 0,5 Go de mémoire, rapide, qualité proche des
   meilleurs sur le corpus de réunion ; licence CC-BY-4.0 (attribution).
2. **Qualité et vitesse** — Parakeet TDT 0.6B v3 : +459 Mo, 0,9 Go, le plus rapide, le meilleur sur l'enregistrement long ;
   CC-BY-4.0 (attribution).
3. **Licence MIT pour le modèle** — Whisper large-v3-turbo : +540 Mo, 1,65 Go, 3 à 4 fois plus lent que les deux
   précédents, le moins mauvais sur la synthèse bruitée ; ou Whisper small : +209 Mo, 0,95 Go, qualité nettement moindre.
4. **Petit et en flux** — Zipformer FR : +114 Mo, 0,24 Go, transcription pendant la capture possible ; qualité moindre
   hors de son domaine d'entraînement.
5. Avant de choisir : compléter la mesure (corpus réel plus grand, poste Windows représentatif, whisper.cpp et Vosk)
   si les hôtes nécessaires sont ouverts.

Écartés par la mesure : Whisper tiny et base (taux d'erreur trop élevés en français réel) ; Whisper medium (plus lent que
le temps réel ici, sans gain de qualité sur turbo).

## Évaluation Windows — préparation (précision R-34, LIV-20260929-1205-M)

Décision : REP-20260929-1200-R-34 (poste Windows bureautique courant, sans GPU dédié ; **aucun choix sur les mesures
Linux** ; Canary et Parakeet avec sherpa-onnx, whisper.cpp et Vosk si licences et intégration le permettent ; 8 Go et
sans AVX-512). **Aucune mesure Windows n'est faite dans la session de M** (conteneur Linux) : la mesure se fait sur un
poste du propriétaire avec la trousse `tests/fixtures/recordings/stt-eval/windows/`. La section « Évaluation Windows —
pour le propriétaire » sera écrite après sa mesure.

### Licences et intégration des candidats (point 3 a)

Lu à la source le 2026-09-29 (dépôts clonés à la révision indiquée, archives publiées téléchargées, en-têtes
d'importation des DLL lus avec `objdump -p`, instructions comptées par désassemblage `objdump -d`) ; « non lu » :
source sur un hôte refusé à la session de M.

| | sherpa-onnx + **Parakeet TDT 0.6B v3** | sherpa-onnx + **Canary 180M Flash** | **whisper.cpp** + Whisper large-v3-turbo q5_0 | **Vosk** + modèle français 0.22 (grand ou petit) |
|---|---|---|---|---|
| Licence du programme | Apache-2.0, lu (`LICENSE` de `k2-fsa/sherpa-onnx` `040afe3` ; `licenses/LICENSE` du paquet PyPI 1.13.8) ; ONNX Runtime MIT, lu (`c2650cc`) | idem | **MIT**, lu (`LICENSE` de `ggml-org/whisper.cpp` v1.9.4, `927cfce`, « Copyright (c) 2023-2026 The ggml authors ») | **Apache-2.0**, lu (`COPYING` de `alphacep/vosk-api`, `a7bf6a5` = v0.3.50 et `05adbfc` = master) |
| Licence du modèle | CC-BY-4.0 selon la fiche NVIDIA : **non lu** (ouvrir `huggingface.co/nvidia/parakeet-tdt-0.6b-v3`) | CC-BY-4.0 selon la fiche NVIDIA : **non lu** (ouvrir `huggingface.co/nvidia/canary-180m-flash`) | poids Whisper **MIT**, lu (`openai/whisper` `8609812`) ; fichier GGML hébergé sur `huggingface.co/ggerganov/whisper.cpp` : conditions de ce dépôt **non lues** ; SHA-1 publié, lu (`models/README.md` v1.9.4) | **non lu** (ouvrir `alphacephei.com/vosk/models`) |
| Binaire Windows x64 publié | oui : npm `sherpa-onnx-win-x64` 1.13.8 (extension N-API `sherpa-onnx.node`, `onnxruntime.dll`, `sherpa-onnx-c-api.dll`) ; paquet PyPI `win_amd64` (trousse) | idem | oui : `whisper-bin-x64.zip` de la publication `b5130` (= v1.9.4, même révision `927cfce` ; le fichier n'est pas joint à l'étiquette `v1.9.4` : 404 vérifié) | oui mais **ancien** : `vosk-win64-0.3.45.zip` (fichiers du 2022-12-14) ; aucune archive Windows pour v0.3.50 (404 vérifié) ; PyPI : 0.3.45 ; npm `vosk` : 0.3.39 (2022-05-24) |
| Dépendances système | aucune hors Windows (imports de `onnxruntime.dll` : KERNEL32, ADVAPI32, dbghelp, SETUPAPI, dxgi, api-ms-win-core-path) | idem | **runtime Visual C++** non joint à l'archive : `MSVCP140.dll`, `VCRUNTIME140.dll`, `VCRUNTIME140_1.dll`, `VCOMP140.DLL` (OpenMP) importés par `whisper.dll` et `ggml-cpu-*.dll` ; à livrer avec le produit (DLL redistribuables de Microsoft) ou à éviter par une construction statique | `msvcrt.dll` (Windows) ; bibliothèques MinGW jointes : `libstdc++-6.dll`, `libgcc_s_seh-1.dll`, `libwinpthread-1.dll` |
| Liaison avec Electron | extension N-API publiée (déjà évaluée en mission 2, ADR-M11) ; processus enfant possible | idem | pas d'extension N-API publiée (exemple `examples/addon.node` du dépôt, à construire avec cmake-js) ; **processus enfant** `whisper-cli.exe` ou `whisper-server.exe` publié | liaison npm `vosk` fondée sur `ffi-napi` (compatibilité avec l'Electron du projet non vérifiée) ; sinon extension N-API à écrire sur l'API C (`vosk_api.h`) ou processus enfant (aucun programme en ligne de commande publié pour Windows) |
| Maintenance | publications régulières (1.13.8 : fichiers du 2026-09-10) | idem | publications régulières (v1.9.4 : fichiers du 2026-09-10/11) | dépôt actif (dernier commit 2026-08-09) ; **binaires Windows figés depuis 2022-12** |
| Taille du moteur (Windows) | 23,5 Mo installés / 5,9 Mo compressés (mesure Linux, fichiers identiques) | idem | DLL du moteur (`whisper.dll`, `ggml.dll`, `ggml-base.dll`, 9 `ggml-cpu-*.dll`) : **10,0 Mo / 1,2 Mo** (xz -6) + runtime Visual C++ + extension ou programme de liaison (non mesurés) | `libvosk.dll` + 3 DLL MinGW : **54,0 Mo / 7,8 Mo** |
| Jeu d'instructions minimal | ONNX Runtime choisit ses noyaux à l'exécution ; minimum non vérifié ici (à relever par la trousse sur un poste sans AVX-512) | idem | **AVX2 non exigé** : construction `GGML_BACKEND_DL` + `GGML_CPU_ALL_VARIANTS` (`release.yml`), 9 variantes chargées selon le processeur, dont `ggml-cpu-x64.dll` (aucune instruction AVX-512 au désassemblage, 8 lignes seulement sur des registres de 256 bits) et `ggml-cpu-sse42.dll` ; la variante chargée est relevée par la trousse | `libvosk.dll` contient des chemins AVX, AVX2 et AVX-512 et des appels `cpuid` (choix à l'exécution probable) ; minimum **non vérifié** |
| Fils de calcul | réglables | réglables | réglables | un fil par reconnaisseur |

- **Aucun candidat n'est écarté** à ce stade : les quatre sont intégrables techniquement (processus enfant au minimum)
  et aucune licence lue n'interdit la redistribution. Points bloquants possibles, à trancher par la mesure et par le
  propriétaire : licences non lues (modèles NVIDIA, modèles Vosk, fichiers GGML) ; runtime Visual C++ de whisper.cpp ;
  liaison et ancienneté des binaires de Vosk.
- Constat annexe : l'archive whisper.cpp v1.9.4 contient aussi `parakeet-cli.exe` (Parakeet au format GGML) ; non
  demandé, non évalué.
- **Points de licence à faire valider par un professionnel du droit (R-25), listés, non tranchés** : (1) CC-BY-4.0 des
  modèles NVIDIA : forme de l'attribution dans le produit, mention des modifications (conversion int8 par sherpa-onnx) ;
  (2) conditions du dépôt `ggerganov/whisper.cpp` pour les fichiers GGML convertis ; (3) licence des modèles Vosk
  français ; (4) DLL MinGW jointes à Vosk (`libstdc++`, `libgcc_s` : GPL-3.0 avec l'exception de la bibliothèque
  d'exécution GCC ; `libwinpthread`) et absence de textes de licence dans l'archive Vosk ; (5) conditions de
  redistribution des DLL Visual C++ de Microsoft (whisper.cpp) ; (6) avis de tiers d'ONNX Runtime et de ggml à joindre ;
  (7) corpus public éventuel (SUMM-RE : licence non lue). Aucune licence définitive n'est rédigée.
- Outils de la trousse seulement (jamais livrés) : Python 3.12.10 (PSF-2.0), numpy, soundfile (libsndfile LGPL-2.1),
  cffi, pycparser, voix Piper (données `espeak-ng`, GPL-3.0, utilisées pour fabriquer le corpus de synthèse).

### Protocole de l'évaluation Windows (point 3 b) — unique pour tous les candidats et toutes les configurations

1. **Corpus identique** pour tous les candidats d'une configuration :
   - (i) **vrais enregistrements de réunions en français fournis par le propriétaire**, avec transcriptions de référence
     faites par une personne (`windows/CONSIGNES-TRANSCRIPTION.md` : hésitations non écrites, paroles simultanées,
     nombres en chiffres ou en lettres, noms propres avec majuscule ; un brouillon produit par un moteur est permis mais
     **déclaré**, et le biais en faveur de ce moteur est écrit dans les résultats) ;
   - (ii) corpus public de réunions réelles en français **si** sa licence le permet : **SUMM-RE** à examiner, licence
     **non lue** (hébergé sur `huggingface.co`, refusé à la session de M) ; rien n'est présumé ; non intégré à la trousse
     tant que sa licence n'est pas lue ;
   - (iii) **corpus de la mesure Linux**, reconstruit sous Windows par le même script (`build_corpus.py` : mêmes phrases,
     mêmes voix, même graine) ; la trousse compare son empreinte et sa durée à celles du corpus Linux ; plus 3 extraits
     Common Voice FR (CC0), 30 s de silence et 30 s de bruit faible.
   - Les enregistrements longs sont découpés **une fois** par la détection de parole Silero (réglages de `run_model.py`),
     et le même découpage sert à tous les candidats (whisper.cpp et Vosk compris).
2. **Mesures** :
   - *qualité* : TEM avec la normalisation de `score.py` (vérifiée mot pour mot), par condition, par enregistrement et
     global ; **intervalle à 95 %** par tirage avec remise (1 000 tirages) des extraits, ou de blocs de 50 mots pour un
     long enregistrement ; substitutions, suppressions, insertions ; part des **nombres** et des **noms propres**
     reconnus ; **mots inventés** sur 30 s de silence et 30 s de bruit ; sorties identiques ou non entre passages ;
   - *durée* : chargement du modèle, facteur temps réel (calcul / audio), durée totale du processus ramenée à **1 h
     d'audio** ;
   - *mémoire* : pic de mémoire de travail et pic de mémoire engagée (privée) du processus du moteur, relevés par le
     système ; mémoire physique minimale restée disponible sur le poste ;
   - *processeur* : charge moyenne et pointe (fenêtres de 1 s), en pourcentage de tout le processeur ;
   - *usage simultané* : sonde de réactivité (retard au réveil d'une attente de 50 ms, durée d'un petit calcul fixe :
     médiane, 95e et 99e centiles, maximum) **au repos** puis **pendant** la transcription d'un sous-ensemble
     (enregistrement long de synthèse + 5 min du premier enregistrement réel), avec plusieurs réglages : fils de la
     passe A en priorité normale, mêmes fils en **priorité basse**, **2 fils en priorité basse**, tous les cœurs en
     priorité normale (si plus de 4) ; plus un **relevé manuel** de 5 min du propriétaire (gêne notée de 0 à 3 :
     saisie, fenêtres, navigateur, Project OS) ;
   - *taille de l'installateur* : fichiers que le produit livrerait (modèle ; moteur de Windows), installés et compressés
     LZMA preset 6 (même méthode que la mesure Linux) ; construction d'essai de l'installateur : non faite (permise hors
     dépôt, à faire après le choix si utile) ;
   - *fonctionnement sans téléchargement* : préparation en ligne une fois ; **mesure refusée tant que le réseau n'est
     pas coupé** (contrôle par tentative de connexion de la trousse elle-même) ; relevé, toutes les 0,25 s, des sockets
     TCP et UDP ouverts par chaque processus de moteur (tables du système, sans droits d'administrateur).
3. **Configurations** : le poste **tel quel** (processeur, cœurs, AVX/AVX2/AVX-512, mémoire visible et installée,
   disques, version de Windows, secteur ou batterie, mode d'alimentation, antivirus, carte graphique notée, machine
   virtuelle ou non) ; **8 Go sans AVX-512** : processeur dépourvu d'AVX-512 (sinon autre poste, ou machine virtuelle au
   processeur masqué, déclarée « moins représentative ») ; 8 Go réels ou « Mémoire maximale » de `msconfig` (appliquée
   et annulée par le propriétaire ; mode d'emploi) ; **applications bureautiques ordinaires ouvertes** pendant la mesure
   (déclaré par le propriétaire au lancement).
4. **Répétitions** : au moins **deux passages** (médiane, minimum, maximum) ; chaque moteur dans un **processus
   séparé** ; **processeur seul** (aucun GPU utilisé ; présence notée).
5. **Sorties** : `travail/resultats/resultats-<configuration>-<date>-<suffixe>.json` : chiffres et description du poste
   seulement ; garde-fou qui refuse d'écrire si une suite de 4 mots d'une référence ou d'un texte produit se trouvait
   dans un champ libre des résultats (textes fixes de la trousse exclus, TW2-2) ; extraits, références, textes produits
   et journaux restent dans `travail/prive/` sur le poste (R-31) ; seul `travail/resultats` est à ouvrir.
6. **Conditions de chaque exécution** (TW-1, TW-3, TW-5) : veille empêchée pendant tout le lancement, veille ou
   suspension détectée = exécution invalide et refaite ; réseau contrôlé avant chaque exécution (route par défaut
   décisive, connexions directes, mandataire du poste, HTTPS) ; une exécution n'est réutilisée que dans un contexte
   identique (extraits au bit près, mode, fils, priorité, réseau, `sources.json`) ; la synthèse ne retient que les
   exécutions du lancement courant (TW2-3).

### Trousse de mesure Windows (point 3 c)

`tests/fixtures/recordings/stt-eval/windows/` (fichiers attribués à `UC31.moteur-local`) : `LISEZMOI.md` (mode d'emploi
pour une personne non spécialiste), `CONSIGNES-TRANSCRIPTION.md`, lanceurs `1-preparer.cmd`, `2-mesurer.cmd`,
`3-essai-manuel.cmd` (fins de ligne CRLF, `.gitattributes`), `sources.json` (adresses officielles, SHA-256 relevés par
M, licences déclarées), `requirements-windows.txt` (paquets figés par empreinte), `trousse/*.py`, `.gitignore` (rien de
`travail/` ni des enregistrements n'entre dans le dépôt). `run_model.py` expose désormais le découpage par détection de
parole (`vad_segments`) et n'exige plus `resource` (absent sous Windows) ; résultats Linux inchangés (même découpage,
même ordre).

- **Préparation** : Python 3.12.10 officiel (paquet NuGet, sans installation, SHA-256 vérifié par `Get-FileHash`),
  paquets par `pip --require-hashes --no-deps --only-binary`, puis moteurs, modèles, voix : SHA-256 relevé par M, ou
  SHA-1 publié par la source (whisper.cpp), ou, faute d'empreinte connue (modèles Vosk sur `alphacephei.com`),
  empreinte relevée à la première préparation et **signalée** dans les résultats ; fichiers de licence trouvés dans
  les archives copiés dans `travail/licences/`. Place disque : environ 8 Go ; téléchargement : environ 3,5 Go.
- **Rien dans le système** : aucun droit d'administrateur, pas de cache pip, pas de registre ; suppression = effacer le
  dossier. Avertissements SmartScreen, Contrôle intelligent des applications et antivirus **documentés, jamais
  contournés** ; aucun certificat acheté.
- **R-31** : enregistrements et textes restent sur le poste, dans `travail/prive/` (extraits, références, textes
  produits, journaux) ; aucun texte transcrit dans la console ; journal de whisper.cpp réduit à ses lignes techniques ;
  enregistrements désignés `enregistrement-1…` dans les résultats ; « n'ouvrir que `travail\resultats` ».
- **État à la remise** : corrections TW-1 à TW-19 (compte rendu de la relance LIV-20260929-1615-M) et TW2-1 à TW2-10
  (compte rendu de la relance LIV-20260929-2345-M) ; lecture en flux et rééchantillonnage filtré
  (`stt-eval/reechantillonnage.py`) ; veille empêchée et détectée ; reprise sur contexte identique.

### Essai de la trousse dans la session de M — **Linux, non Windows** (points 3 c et 3 d)

Sert à valider la méthode et la trousse, **pas au choix**. Machine virtuelle Linux, 4 cœurs Xeon (AVX-512), processus
de mesure placés dans un groupe de contrôle limité à **8 Go** (`memory.limit_in_bytes`) ; mode `--rapide` (un
passage, sous-ensemble) ; réseau de la session actif (option d'essai `--reseau-autorise`, relevé « réseau non coupé »
dans les résultats) ; enregistrement « réel » **simulé** (20 phrases du corpus lues par une voix de synthèse, 1,7 min).

- **Préparation réelle** (`preparer.py`, sources officielles) : 10 fichiers téléchargés, **empreintes conformes** ;
  `huggingface.co` et `alphacephei.com` refusés (403 de la politique réseau) : whisper.cpp turbo et Vosk non préparés,
  les autres candidats prêts ; corpus de synthèse reconstruit.
- **Mesure** (`mesurer.py`) : sonde au repos, passe A et trois réglages de passe B pour Canary et Parakeet (moteur réel) ;
  **whisper.cpp v1.9.4 construit sans AVX-512** (`GGML_NATIVE=OFF`, `GGML_AVX512=OFF`) et exécuté avec le modèle
  d'essai aléatoire du dépôt (`for-tests-ggml-tiny.bin`) : chaîne complète validée (lots, lecture des textes, temps,
  jeu d'instructions relevé `AVX2 = 1 …`), **qualité sans signification (TEM 100 %)** ; Vosk : bibliothèque Linux
  officielle 0.3.45 chargée, modèle absent : échec **consigné** (code de sortie, extraits sans texte), la mesure
  continue. Tailles, qualité et résultats écrits ; garde-fou R-31 passé ; aucun texte dans la console.
- Chiffres de l'essai (Linux, sous-ensemble de 6,5 min, un passage) : Canary facteur temps réel 0,102, mémoire max
  785 Mo, TEM enregistrement simulé 2,7 % [1,2 ; 4,1] ; Parakeet 0,082, 1 252 Mo, 1,9 % [0,8 ; 3,0] ; aucune connexion
  réseau ouverte par les moteurs ; sonde au repos : retard au réveil p99 0,27 ms ; pendant Parakeet 4 fils priorité
  normale : p99 6,2 ms, en priorité basse : 3,1 ms. Tailles recalculées par la trousse : Canary modèle 207 Mo installés
  / 139 Mo compressés, Parakeet 671 / 452 Mo, moteur sherpa-onnx Windows 24,1 / 6,3 Mo, moteur whisper.cpp 10,7 / 1,5 Mo,
  moteur Vosk 54,7 / 8,2 Mo (avec la détection de parole).
- Constats utiles pour la mesure Windows : la synthèse Piper (VITS) **n'est pas déterministe** : le corpus reconstruit
  diffère octet pour octet du corpus Linux (écart de durée 2,9 s sur 1 405 s) ; la comparaison avec la mesure Linux est
  donc statistique, pas identique. Sous Linux, la mémoire disponible relevée ignore la limite du groupe de contrôle.
- **Non essayé sous Windows** (aucun poste) : lanceurs `.cmd` (téléchargement de Python par `curl.exe`, `Get-FileHash`,
  `tar.exe`, `pip`), relevés propres à Windows (`GetProcessMemoryInfo`, `GetProcessTimes`, tables TCP/UDP,
  `IsProcessorFeaturePresent`, commandes CIM, `powercfg`), priorité `BELOW_NORMAL`, chargement de `libvosk.dll`,
  `whisper-cli.exe` et ses DLL, chemins accentués, SmartScreen et Contrôle intelligent des applications ; whisper.cpp et
  Vosk avec leurs vrais modèles (hôtes fermés).

## ADR commune du partage des enregistrements (R-35, ADR-K8) — partie de M

Statut : **proposée, sans code**. **Table qui fait foi : celle de la fiche de K à `b30795c` (`recordingShares.*`), identique
à celle de M à `7574d01`, reproduite ci-dessous** (réponse M-11, REP-20260930-2130-MC11 ; elle **remplace** la réponse
donnée à MC10-M-2 et la reprise de K r4 faite le 2026-09-30 à 19:06Z, MC11-M-5). Décisions du propriétaire :
REP-20260929-2215-R-35 et REP-20260930-1255-R-35. Réponses de M-11 appliquées : (1) `sync` écrit et vide les copies
reçues, M les lit ; retrait d'une copie échue par `retire` ; (2) pas d'accusé de suppression dans ce lot : l'écran dit
« suppressions confirmées : inconnu » ; (3) migration `recordings.0003` (`created_by_account_id`) dans le lot ;
(4) **aucune écriture de M dans `proposals`** : la citation va dans `recording_excerpts`, propre au poste. Aucun code de
partage avant le contrat unique.

### Table d'alignement (à reproduire à l'identique dans la fiche de K, ADK9-1)

| Élément | Nom retenu | Forme, droits, répliqué ou propre au poste |
|---|---|---|
| Espace de méthodes | `recordingShares.*` (distinct de `recordings.*`, qui reste non capté) | nouvelle clé de l'index de l'API et nouveau fichier de contrat attribué à M, préparés par la coordination (ADK9-3) ; précisions d'accès au catalogue de K |
| Autoriser (Q1) | `recordingShares.setAuthorization { future: bool, past: bool }` | administration de l'espace ; ligne unique répliquée `recording_share_authorizations` (future, past, date d'effet de chaque portée, compte, date) |
| Demander / accorder un enregistrement choisi | `recordingShares.requestGrant { recordingId, projectId, meetingTitle, meetingDate }` ; `recordingShares.decideGrant { grantId, accepted }` | demande : auteur du partage (compte, ADK9-4) ; décision : administration ; table répliquée `recording_share_grants` (sans texte) |
| Partager (Q1) | `recordingShares.publish { shareId, recordingId, projectId, kind: 'transcript', version, sizeBytes, textSha256, meetingTitle, meetingDate, recordingCreatedAt, authorAccountId, retention }` | compte = auteur déclaré (`created_by_account_id`, ADK9-4) ; une portée active couvre l'enregistrement ; pas d'« accord retiré » ; ligne répliquée `recording_shares` (métadonnées seulement) |
| Mettre à jour | nouveau `publish`, puis `stop` de l'ancien partage (forme de K) | l'écran le fait en un geste (« partager la nouvelle version ») |
| Arrêter (Q4) | `recordingShares.stop { shareId }` ; `recordingShares.stopAsManager { shareId }` | `stop` : écriture sur le projet, le gestionnaire vérifie « auteur » ; `stopAsManager` : administration (ADK9-10) ; copies gardées et signalées |
| Faire supprimer partout (Q4) | `recordingShares.purge { shareId }` ; `recordingShares.purgeAsManager { shareId }` | mêmes droits ; copies supprimées, poste hors ligne à la reconnexion |
| Retrait d'accord (Q5) | `recordingShares.flagConsentWithdrawn { shareId }` | émis depuis la file ; admis au rejeu pour l'auteur déclaré de la ligne (ADK9-9) |
| Copie échue (R-31) | `recordingShares.retire { shareId }` | admis au rejeu, quel que soit le compte, **seulement** quand l'échéance portée par la ligne répliquée est atteinte (ADK9-7) |
| Publier les actions extraites (EC-54) | `recordingShares.publishProposals { … }` | droit de proposer sur le type visé ; voir EC-54 |
| Contenus reçus ou publiés | `recording_share_contents` (share_id, project_id, author_account_id, kind, sha256, size, content, received_at, state) | **propre au poste** ; `sharedContent.contentTable` |
| File durable | `recording_share_outbox` (id, method, params, account_id, account_name, created_at) | **propre au poste** ; `sharedContent.outboxTable` ; méthodes admises : `flagConsentWithdrawn`, `purge`, `retire` (`outboxMethods`, ADK9-9) |
| Citation (Q3) | `recording_excerpts` (proposal_id, excerpt, recording_id, created_at) | **propre au poste**, dans tous les modes (ADK9-6) |
| Contrat | `ReplicationDeclaration.sharedContent` de K, corrigé par ADK9-2 (méthodes en listes pour `stop`/`purge`, `outboxMethods`) | décidé et écrit par la coordination seule |

Divergences de la révision précédente de M abandonnées : `recordingsTeam.*`, `recording_share_policy`,
`recording_received_copies`, `recording_share_retractions`, `ctx.capture.enqueue` et le geste « mettre à jour la copie ».

### Partie de M (écrans, tables, conservation, identité, citation)

- **(b1) écartée — confirmé** : une déclaration conditionnelle obligerait à répliquer `recording_consents` (R-31, K-12).
- **(d) Autorisation du responsable** : trois portées, combinables : `future` (enregistrements créés après la date
  d'effet), `past` (créés avant), « un enregistrement choisi » (demande de l'auteur, décision du responsable, car le
  responsable ne voit pas les enregistrements d'un autre poste). Sans autorisation : partage refusé. **Retrait d'une
  portée** (ADK9-17, forme de K) : plus aucun nouveau partage qu'elle couvrait ; partages en cours **inchangés, listés et
  signalés** à l'auteur et au responsable, qui peuvent les arrêter — *choix réversible, à revoir* (à signaler au
  propriétaire). **Nouvel accord après un retrait** (ADK9-17) : il ne rouvre le partage que pour les enregistrements
  faits après lui — *choix réversible, à revoir*.
- **(a) Choix de l'auteur** : panneau « Enregistrement » de la réunion (`MeetingRecordingPanel`) ; les choix
  n'apparaissent qu'au compte auteur (`created_by_account_id`) et ne sont activables que sous une portée active ;
  sinon « partage non autorisé par le responsable de l'espace » (et « demander l'autorisation pour cet enregistrement »).
  « Partager la transcription » ; « Partager l'audio » désactivé jusqu'à C5. Défaut : non partagé. Avant confirmation
  (ADK8-8, ADK9-1, ADK9-15) : destinataires de la notice ; **profil et adresse du point** ; nombre de comptes qui lisent
  le projet ; taille ; règle de conservation portée (dont « application automatique : oui/non ») ; limites écrites
  (copie recopiée hors de Project OS non rattrapable ; **métadonnées** — projet, titre et date de la réunion, auteur,
  taille — **présentes sur tous les postes**, texte seulement chez les lecteurs ; sur un poste, seul le titulaire du
  jeton partage et reçoit, ADK9-18). Mode individuel : choix absent.
- **(a2) Arrêt** : deux boutons (« Arrêter » ; « Arrêter et faire supprimer les copies reçues »), pour l'auteur
  (`stop`, `purge`) ou le responsable (`stopAsManager`, `purgeAsManager`). **Compteur** (ADK9-14) : « remises : N ;
  suppressions confirmées : inconnu » (le point ne trace que les remises) — *choix réversible, à revoir* si K ajoute un
  accusé de suppression.
- **(b) Contenu de la copie** : dernière version non supprimée au moment du partage ; texte seul (segments : non,
  *choix réversible, à revoir*) ; métadonnées de la table ; `text_sha256` vérifiée avant l'émission. **Taille** : refus
  **avant** l'envoi au-delà de la limite du canal de K (**4 Mio**, `SHARED_CONTENT_MAX_BYTES` de
  `src/core/sync/protocol.ts` ; texte périmé « 64 Kio … `server.ts:136,177` » corrigé, K14-11), valeur lue dans le
  contrat commun, jamais une borne propre à M.
- **(b2) Réception (Q2)** : forme de K ((b) points 2 et 3) ; M range le texte dans `recording_share_contents`, le montre
  « partagée par X le … » ; retrait annoncé à la perte du droit ; les motifs de K (ADK9-8 : sens des réponses du point)
  fixent le texte de l'annonce.
  Réponses du point et action du poste : **table de K à `24013e0`, reprise à l'identique** (MC13-M-2) :

| Réponse | Action du poste |
|---|---|
| 404 `unknown_content` (droit de lecture perdu, ou contenu inconnu : la route ne les distingue pas) | copie retirée, annonce « contenu plus disponible pour ce compte » (MC12-K-6) |
| compte désactivé (403) | copie retirée, annonce exacte |
| jeton refusé (403 « Jeton refusé ») | copies **masquées** jusqu'à un jeton valable, annonce exacte (jamais retirées pour cette cause : un nouveau jeton révoque l'ancien) |
| `share_stopped` (410) | copie gardée, signalée « partage arrêté » |
| `share_purged` (410) | copie supprimée, annonce |
| 5xx, réseau coupé | inchangée, nouvel essai à la synchronisation suivante |

- **(c) Conservation (R-31, ADK9-7)** : la copie porte sa règle **complète** : sorte, durée, justification, échéance et
  « application automatique active » au moment du partage. Chez le destinataire : **retrait automatique seulement si la
  règle portée est automatique** ; sinon la copie est présentée « copie échue » et retirée par une application
  **explicite** (aperçu, trace) par le détenteur de la capacité de conservation ; dans les deux cas, `retire` part par
  la file. À l'origine, une purge (manuelle, ou automatique si elle est activée) dépose `purge` dans la file, dans la
  même transaction que la suppression locale. Aucune suppression automatique n'est ajoutée par défaut (R-31).
- **(e) Retrait d'accord (Q5)** : refus de tout nouveau `publish` (transaction qui relit l'accord) ;
  `flagConsentWithdrawn` déposé dans la file pour chaque partage actif ; copies signalées « accord retiré » ;
  suppression partout **proposée** à l'auteur (bouton de (a2), présenté d'office, décision de l'auteur).
- **(f) Identité de l'auteur (ADK9-4)** : nouvelle migration de M `recordings.0003_author_account` : colonne
  `created_by_account_id` sur `recordings` et `recording_transcripts`, remplie à chaque création par le compte de
  l'appel. Anciennes lignes, règle prudente de la coordination (*choix réversible, à revoir*, à signaler au
  propriétaire) : créée avant le passage en équipe de ce poste → compte dont l'identifiant est celui du profil
  (premier compte) ; créée en mode équipe → compte dont le nom est unique et identique au moment de la migration (sans
  tenir compte de la casse ni des espaces de bord, homonymes compris, MC30-M-8) ;
  sinon « auteur inconnu » : partage impossible, arrêt et suppression par le responsable seulement, dit à l'écran.
- **(g) Trace du choix (ADK9-13)** : la trace vit dans les lignes répliquées `recording_shares` et
  `recording_share_authorizations`/`grants` (qui, quand, quoi, état) et dans le journal des remises du point (K) ;
  **aucune ligne d'historique** n'est écrite par `recordingShares.*` ; la demande de libellés du journal est retirée.
  Historique des enregistrements hors de l'historique commun : forme de K, sous réserve d'ADK9-5 (K).
- **(h) Citation (Q3, ADK9-6 ; réponse M-11 (4))** : **dans tous les modes**, l'extraction range la citation dans
  `recording_excerpts` (propre au poste ; fichier de M : `src/backend/modules/providers/service.ts`, création des
  propositions) ; la proposition ne porte que la mention « issue d'un enregistrement non partagé ». **Aucune migration
  de M n'écrit dans `proposals`** (réponse de la coordination). *Point pour le contrat* : les propositions déjà créées
  avec une citation avant cette version la gardent dans `proposals` (répliquée) ; leur traitement relève de la
  coordination (limite écrite, *choix réversible, à revoir*). Affichage chez l'auteur : dans les écrans de M (panneau de
  la réunion), *choix réversible, à revoir*.
- **Tests de M** (en plus de la liste de K, (i) de sa révision 3) : portées `future`, `past`, choisie (demande,
  accord, refus ; retrait d'une portée) ; auteur par compte (renommage, homonyme, anciennes lignes, « auteur
  inconnu ») ; `stop`/`purge` par l'auteur et `…AsManager` par le responsable, autre compte refusé ; refus au-delà de la
  limite du canal, avant envoi ; conservation portée : automatique (retrait à l'ouverture) et non automatique (« copie
  échue », application explicite) ; `retire` admis seulement échéance atteinte ; retrait d'accord ; citation absente
  de `proposals` en mode individuel **et** équipe (recherche brute au point après l'archive) ; mention sans « Extrait » ;
  aucune ligne d'historique écrite par `recordingShares.*`. **Aucun code avant la nouvelle revue.**

## EC-54 — actions extraites après l'inscription du poste (conception, M responsable, K consulté)

Constat (ADK8-9, vérifié par le relecteur) : en mode équipe, `recordings.extractActions` n'est pas capté (espace
`recordings.*`) ; les propositions qu'il crée (appel imbriqué `providers.run`) restent sur le poste ; leur acceptation
est refusée au point (« Proposition introuvable ») et les autres postes ne reçoivent rien. **Conception, sans code**
(alignée sur la révision 3 de K et ADK9-6, ADK9-12).

- **Principe** : l'extraction reste locale et non captée (elle envoie le texte à un moteur ; accord d'envoi à chaque
  fois, R-31). En mode équipe, ses propositions ne sont pas créées par l'appel imbriqué : elles sont présentées, puis
  **publiées** par un appel de premier niveau **capté**
  `recordingShares.publishProposals { extractionId, projectId, proposals: [{ proposalId, targetTypeKey, payload: { title, fields } }] }`,
  qui crée les propositions du noyau (identifiants imposés au rejeu ; décision d'accès des écritures de service au nom
  du compte qui publie).
- **Citation (Q3, ADK9-6)** : jamais dans les paramètres ni dans `proposals` : rangée dans `recording_excerpts` dès
  l'extraction, **dans tous les modes** ; la proposition porte la mention « issue d'un enregistrement non partagé »
  ((h) de l'ADR).
- **(i) Source** (ADK9-12) : la réunion n'est pas répliquée ; en mode équipe, `sourceId` est mis à `null`
  (`sourceKind = 'ai'`), l'objet de la décision d'accès est le projet ; le lien vers la réunion reste sur le poste
  (`recording_excerpts.recording_id`) — *choix réversible, à revoir*.
- **(ii) Une seule transaction** : toutes les propositions d'une publication sont créées dans la transaction de l'appel
  (une opération à plusieurs transactions resterait locale).
- **(iii) Rejeu** : le gestionnaire ignore les tables propres au poste quand `callInfo().replayed` est vrai et
  n'appelle jamais `newEntityId()` pour une ligne propre au poste (identifiants imposés : ceux des paramètres).
- **(iv) Actions extraites non publiées** : gardées dans une table propre au poste (`recording_extractions`, état « à
  publier »), entre deux lancements.
- **(v) Refus partiel** : si une proposition est refusée (droit, type), **toute la publication est refusée** ; rien au
  point ; l'écran dit laquelle — *choix réversible, à revoir*.
- **Acceptation au point** : `proposals.accept` sur un autre poste est rejouée normalement ; droit de proposer sur le
  type visé pour publier, droit d'accepter pour accepter (règles de K, P36-1, P36-2).
- **Mode individuel** : l'extraction crée ses propositions comme aujourd'hui, **mais** la citation va dans
  `recording_excerpts` (ADK9-6).
- **Tests prévus** : poste inscrit, extraction puis publication → propositions au point et sur le second poste ;
  acceptation sur le second poste répliquée ; octets de la citation absents de `sync_ops`, du journal du point et de la
  base du second poste (recherche brute), en mode individuel puis équipe (archive d'état initial) ; compte sans droit
  de proposer : toute la publication refusée ; publication rejouée deux fois : pas de doublon ; réunion créée après
  l'inscription (scénario K8-1) ; extraction jamais captée.
- **Dépend de** : l'espace capté `recordingShares.*` et le lot de contrat de la coordination ; nouvelle revue avant
  tout code.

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

### 2026-09-28T08:16Z — P1, P5, P2 réalisés
- **Fait** (commits `917b778`, `a7c16f9`, `170eca9`, fusion de la coordination `e6e3490` → `d8a187e`) :
  - P1 : contrats de capacités (`src/core/providers/` : états, catalogue, contrat « assistant », esquisse
    « transcription ») ; module `providers` (migration `providers.0001_init`, 14 méthodes `providers.*`) ; clé dans la
    vue du coffre `ctx.secrets` (`providers/<connexion>`) ; écran « Fournisseurs » ; politique d'écriture des
    connexions (`connectors.setPolicy`, `connectors.run`, `src/core/connectors/policy.ts`).
  - P5 : adaptateurs compatible OpenAI, Anthropic, Gemini, Azure ; 10 fournisseurs décrits (liste R-27) + 2
    transcriptions « conçues » ; liste des modèles lue, saisie explicite, matrice de capacités (déclarée par le
    fournisseur, par l'utilisateur, ou mesurée par le test) ; test de connexion ; assistant « Réunion — actions »
    (propositions seulement) ; onglet de projet « Assistants » (aperçu exact, envoi, validation ou rejet humains).
  - P2 : transport WebDAV du moteur existant (`src/backend/modules/connectors/remote.ts`, migration
    `connectors.0002_transport_politique`) ; catalogue des connecteurs (WebDAV testé sur serveur simulé ; CalDAV,
    IMAP/SMTP, CardDAV, LDAP, Graph, Google, Jira, Trello, GitHub/GitLab, Confluence/Notion « conçus ») ; formulaire,
    secret, test et politique dans l'interface.
- **Vérifié** : voir l'entrée suivante (`npm run verify`).
- **Reste à faire** : réponses M-1 à M-4 ; déclaration des formats CSV, XLSX, ICS des connecteurs avec le type de L
  quand FMT-0 sera intégré (NOUVEAU-KLMN-3 : absent de la branche de coordination au 2026-09-28T08:16Z).

### 2026-09-28T08:19Z (heure corrigée d'après `3417022`, LM3-6) — vérification et compte rendu final (mission 1)
- **Vérifié** sur `d8a187e` (fusion de `origin/claude/cool-curie-c6snmd` `e6e3490` comprise), sous Linux :
  - `npm run verify` : types, frontières (conformes), contrôle statique des chevauchements, **815 tests unitaires et
    d'intégration réussis** (4 ignorés, comme sur la base ; base `ecc747c` : 744), **52 parcours e2e réussis** (base :
    50) ; code de sortie 0.
  - `npm run licenses` : conforme ; **aucune dépendance ajoutée** (`package.json`, `package-lock.json` inchangés).
  - `node scripts/controle/check-overlaps.mjs --chantier M` : 0 bloquant, 0 à examiner, 0 information.
  - Aucun appel réseau vers l'extérieur : les serveurs simulés écoutent sur 127.0.0.1 (`tests/helpers/simulated/`).

## Compte rendu final — mission 1 (P1, P5, P2)

**UC couverts** (développés et testés sur l'assemblage de la branche ; intégration par la coordination à faire) :
- **UC-40** (stockage et IA) : registre des fournisseurs avec états « conçu », « testé sur serveur simulé », « vérifié
  sur un compte réel » (aucun ne l'est) ; un fournisseur conçu n'est ni configurable ni activable ; aucun fournisseur
  obligatoire, tous désactivés par défaut ; stockage par fichiers WebDAV. Transcription : contrat esquissé, « conçu ».
- **UC-41** : assistant facultatif « Réunion — actions » par 4 protocoles (10 fournisseurs décrits), propositions
  seulement, validées ou rejetées par un humain ; produit complet sans lui (onglet absent sans assistant activé).
- **UC-39** : connecteur réseau standard WebDAV sur le moteur existant (analyse, maître par champ, conflits,
  authentification, reprise) ; politique d'écriture RC-04 ; catalogue des connecteurs avec états.

**Fichiers** : voir `git diff --name-status ecc747c d8a187e` — tous dans l'attribution de la fiche (cœur
`src/core/providers/**`, `src/core/connectors/{catalog,policy}.ts`, contrats `providers.ts` et `connectors.ts`,
modules backend `providers` et `connectors` (`remote.ts`, migrations `providers.0001_init`,
`connectors.0002_transport_politique`), interfaces `features/providers/**` et `features/connectors/**`, tests
`tests/{unit,integration,e2e}/providers*`, `connectors-*`, `tests/helpers/simulated/**`).

**Tests ajoutés** : unitaires `providers.test.ts` (17), `connectors-policy.test.ts` (6) ; intégration
`providers.test.ts` (20 : activation, coffre absent de l'espace/sauvegarde/export, refus sans chiffrement, pannes
erreur/limite/JSON invalide/sans texte/redirection/délai/injoignable → rien créé, cause lisible, reprise ;
persistance), `providers-simulated.test.ts` (11 : chaque fournisseur contre son protocole simulé),
`connectors-webdav.test.ts` (17 : test en lecture seule, secret, première synchronisation, conflit, concurrence ETag,
412, échec après PUT → fichier distant remis en état, pannes, serveur sans ETag, agenda ICS, politique) ; e2e
`providers.spec.ts`, `connectors-webdav.spec.ts`.

**Limites** :
- Aucun fournisseur ni connecteur **vérifié sur un compte réel** (recette avec le propriétaire) ; points d'accès
  proposés tirés de la documentation publique telle que connue, **non consultée** depuis l'environnement.
- Coffre réel (Electron `safeStorage`) non exercé : tests avec le coffre en mémoire ; l'e2e WebDAV utilise un serveur
  sans authentification ; Windows non vérifié (M-4).
- WebDAV : classeur XLSX distant — feuille à nommer à la création, pas d'inspection des colonnes avant la première
  analyse ; serveur sans ETag : fenêtre de concurrence réduite, non nulle ; aucune pagination ni quota propre à un
  serveur réel.
- Assistant : texte seulement ; un seul assistant ; réponses non sourcées au-delà de l'extrait rendu par le modèle ;
  coûts « inconnus » sauf saisie.
- Formats CSV, XLSX, ICS des connecteurs non encore déclarés dans la matrice de L (FMT-0 non intégré).
- Contrôle par compte : règle par défaut de RC-03 (M-2).

**Questions ouvertes** : M-1 à M-4 (ci-dessus, `en attente d'une réponse`). Décisions encore réservées au
propriétaire : recette sur comptes réels, R-23 (accord et conservation, lots P3 et P4).

### 2026-09-28T09:33Z — relance 1
- **LIV-20260928-0915-M reçu** le 2026-09-28 à 09:33Z. Fusion de `origin/claude/cool-curie-c6snmd` (`1bf81ba` : K et L
  intégrés, libellés M-1 présents). Réponses REP-20260928-0900-M-1 à M-4 lues.
- Reste à faire : B1, C1 (CH-36), C2, C3, m1 à m4, m7, déclarations des formats (NOUVEAU-C-M-3).

## Relance 1 (LIV-20260928-0915-M) — compte rendu

**Fait** (commits `2240ccb`, `acd9c9b` ; base fusionnée `1bf81ba`) :
- **B1** — classeur XLSX sur WebDAV : les entrées de l'archive sont datées par l'horodatage de la synchronisation,
  porté du passage à blanc à l'application (`renderWorkbook(…, mtime)`, `files.ts`) : deux rendus de la même
  synchronisation donnent les mêmes octets. Test « B1 » (`connectors-webdav.test.ts`) : création puis réécriture d'un
  classeur distant avec 2,5 s de latence sur l'écriture ; **il échoue sans le correctif** (vérifié en rétablissant
  l'ancienne date : refus « le projet a changé pendant l'écriture »), réussit avec. L'état « testé sur serveur simulé »
  du XLSX distant est désormais justifié.
- **C1 / CH-36** — un seul transport HTTP borné (`src/core/providers/transport.ts`, `boundedFetch`, `fetch` injecté par
  le module : le cœur n'appelle aucune E/S globale) pour les fournisseurs (`providers/http.ts`) et WebDAV
  (`connectors/remote.ts`) ; un seul délai couvre en-têtes **et corps** ; taille bornée ; redirections jamais suivies.
  Délai réglable par connexion WebDAV (`remote.timeoutSeconds`, défaut 30 s). Tests « corps lent » : fournisseur
  (`providers.test.ts`, C1), WebDAV (`connectors-webdav.test.ts`, C1), unitaires (`providers.test.ts`).
- **C2** — l'échec d'une application par politique est tracé `mode: 'policy'`, avec l'auteur et la date de la
  politique, dans la trace et l'historique (test C2).
- **C3** — aucun secret ni fragment reconnaissable dans un message conservé : `scrubSecrets` (secret entier, fragment de
  6 caractères, fragment de 3 caractères dans un mot masqué « **** » ou « … » ; pour un texte venu d'un fournisseur,
  tout mot à l'allure de clé) appliqué aux étapes et erreurs des tests de connexion, aux échecs des assistants, aux
  causes des échecs et aux tests des connexions WebDAV. Test : fournisseur simulé qui renvoie la clé tronquée
  (« sk-mau****QXZW ») ; aucun fragment dans le résultat, la liste, l'historique, la sauvegarde ni l'export.
- **m2** — (texte de la relance 1, **inexact** : relevé R1-M-1, corrigé par la relance 2 ci-dessous) une clé ou un
  secret modifié sur **le même poste** est effacé du coffre quand l'hôte (ou l'identifiant WebDAV) change ; un
  changement fait sur un autre poste n'était pas couvert. **m3** — la première synchronisation d'une connexion WebDAV rappelle le serveur et
  l'envoi hors du poste (avertissement de l'analyse, avant confirmation). **m4** — « % » isolé dans l'adresse : erreur
  de validation lisible (plus d'exception de décodage). **m7** — test : secret d'une connexion absent de la
  sauvegarde, de l'export, de l'espace, de l'historique et des messages. **m1** — limite écrite (`remote.ts`, ci-dessous).
- **Formats (NOUVEAU-C-M-3)** — `src/core/connectors/formats.ts` (`CONNECTORS_FORMATS`) : CSV import et export (F2),
  XLSX import et export (F2 ; la cible de l'inventaire est F3 pour l'export, non revendiquée), ICS export (F2) ; preuves
  `tests/integration/connectors-formats.test.ts` (marques `formats:<format>:<opération>`, en local et sur WebDAV) et
  test de cohérence avec l'inventaire de L. **Import `.ics` : non prévu dans ce lot** (agenda sortant ; l'import
  d'événements relève du connecteur CalDAV, « conçu »). Branchement dans `src/core/formats/declarations.ts` et
  régénération de la matrice : par la coordination (fichiers de L, non modifiés).
- **NOUVEAU-C-M-2 / K-5** — rien de contourné : `connectors.run` et `providers.run` appliquent par les services du noyau,
  contrôlés à l'entrée par le dispatcher ; le contrôle objet par objet viendra avec EC-44.

**Vérifié** (Linux, `acd9c9b`) : `npm run verify` — 906 tests unitaires et d'intégration réussis (4 ignorés), 54
parcours e2e réussis, code 0 ; `npm run licenses` conforme, aucune dépendance ajoutée ;
`check-overlaps --chantier M` : 0 bloquant, 0 à examiner.

**Limites** : serveur WebDAV sans ETag — relecture et comparaison juste avant l'écriture, fenêtre de concurrence réduite
mais non nulle (m1) ; masquage des secrets par motifs : un fournisseur qui transformerait la clé autrement
(encodage) ne serait pas reconnu ; export XLSX déclaré F2 ; coffre réel (`safeStorage`), serveurs et fournisseurs réels,
Windows : non vérifiés.

**Questions** : aucune nouvelle. Pour l'intégration : `CONNECTORS_FORMATS` à brancher dans la liste agrégée ; les migrations
`providers.0001_init` et `connectors.0002_transport_politique` (M-3) sont inchangées depuis la mission 1.

### 2026-09-28T09:49Z (heure corrigée d'après `98c46ee`, LM3-6) — R-31
- **LIV-20260928-0950-M reçu** le 2026-09-28 (heure nominale de la livraison : 09:50Z ; entrée écrite à 09:49Z, commit `98c46ee`, LM4-4) (R-31, REP-20260928-0934-R-31 ; information).
- Contrôle de la mission 1 et de la relance 1 : **aucun texte ni réglage contraire à R-31** — aucun enregistrement,
  aucun envoi d'audio, aucune durée de conservation par défaut ; les deux fournisseurs de transcription restent
  « conçus », jamais activables. Seule leur note de catalogue citait encore « accord et conservation en attente
  (R-23) » : mise à jour pour citer R-31 (`src/core/providers/catalog.ts`). Les règles R-31 s'appliqueront aux lots P3
  et P4 quand ils seront confiés.

### 2026-09-28T10:24Z — relance 2
- **LIV-20260928-1030-M reçu** le 2026-09-28 à 10:24Z. Fusion de `origin/claude/cool-curie-c6snmd` (`cc752ce`). Rapport
  lu : `docs/chantiers/controle/revues/2026-09-28-moment-C-relance1-M.md` (R1-M-1 à R1-M-12).

## Relance 2 (LIV-20260928-1030-M) — compte rendu

**Fait** (commit `d366ad3` ; base fusionnée `cc752ce`) :
- **R1-M-1 (sécurité)** — le secret est **lié à son adresse dans la valeur du coffre** (vue `ctx.secrets`, sans toucher
  `secrets.ts`) : `{ v, origin, username, secret }` (`src/core/providers/secret-binding.ts`). À l'usage (`secretOf`,
  `secretFor`, `prepare`, `hasKey`/`hasSecret`), un secret lié à une autre origine (protocole, hôte, port) ou, pour
  WebDAV, à un autre identifiant n'est **jamais envoyé** : état « à ressaisir » (`keyToReEnter`, `secretToReEnter`,
  affiché), refus lisible, trace dans le test de connexion. Vaut pour un changement fait sur un autre poste comme pour
  une sauvegarde restaurée avec une autre adresse. Tests à deux applications (deux coffres) sur le même espace
  (`providers.test.ts`, `connectors-webdav.test.ts`, « R1-M-1 ») : aucune requête partie vers le nouvel hôte, aucun
  en-tête `Authorization`. Une clé de fournisseur exige désormais une adresse avant d'être enregistrée.
- **R1-M-2 (R-26)** — authentification WebDAV par jeton testée (« R1-M-2 ») : jeton absent → refus lisible ; test de
  connexion, analyse, application, en-tête `Bearer` envoyé ; jeton absent de l'historique et de l'espace.
- **R1-M-3** — « ... » (points ASCII) reconnu comme masque d'une clé tronquée ; une phrase avec « ... » reste intacte.
- **R1-M-4** — remise en état sans ETag : le fichier distant est relu et comparé au contenu écrit ; s'il a changé, il
  n'est pas remis en état (jamais écrasé) et la cause est tracée ; commentaire et limite corrigés (`remote.ts`). Test.
- **R1-M-5** — test qui exerce la relecture avant l'écriture sur un serveur sans ETag (modification au second GET).
- **R1-M-6** — `serverNotice` (fonction pure, `core/connectors/policy.ts`) testée dans toutes ses branches ; rappel aussi
  quand le serveur a changé depuis la dernière synchronisation appliquée (origine conservée dans la trace).
- **R1-M-7** — champ « Délai maximal d'un échange » dans le formulaire ; le délai sort du périmètre de la politique.
- **R1-M-9** — marque `formats:xlsx:export` sur les tests du classeur existant et de la cellule à formule
  (`tests/integration/connectors.test.ts`), cités dans `CONNECTORS_FORMATS` ; fidélité déclarée F2 (alignement de
  `FORMATS.md:70` : coordination).
- **R1-M-11** — aides d'origine et d'hôte regroupées (`originOf`, `hostOf` de `core/providers/endpoint.ts`) ;
  indentation ; `fetch` passé sans conversion de type.
- **R1-M-12** — M-1 à M-4 : statut « répondue » (REP-20260928-0900-M-1 à M-4).

**Vérifié** (Linux, `d366ad3`) : `npm run verify` — 917 tests unitaires et d'intégration réussis (4 ignorés), 54
parcours e2e réussis, code 0 ; `npm run licenses` conforme, aucune dépendance ajoutée. **R1-M-8, sortie exacte** de
`node scripts/controle/check-overlaps.mjs --chantier M` : « Bloquants nouveaux (0) » ; « Bloquants déjà connus
(registre) (1) » : CH-36, inscrit « à résoudre » au registre (corrigé sur la branche, en attente de la revue) ; « À
examiner (0) » ; « Informations (0) » ; « Verdict : vérification incomplète » (A à H et CTRL : « aucune base commune
avec l'assemblage »).

**Limites** : sans ETag, une modification arrivée entre la relecture et l'écriture ou la remise en état n'est pas
détectée (fenêtre réduite, non nulle) ; **m6** : les listes de modèles paginées (Anthropic, Gemini) ne sont lues que
sur leur première page — les modèles suivants se saisissent explicitement ; **m5** : un même serveur simulé sert tous
les fournisseurs compatibles OpenAI (compatibilité réelle à vérifier) ; masquage des secrets par motifs ; coffre réel,
serveurs et fournisseurs réels, Windows : non vérifiés.

**Questions** : aucune nouvelle.

### 2026-09-28T11:40Z — intégration et mission 2
- **LIV-20260928-1145-M reçu** le 2026-09-28 à 11:40Z. Fusion de `origin/claude/cool-curie-c6snmd` (`55974b3`).
  Mission 1 et relances 1, 2 intégrées (`e716b89`, `d705e04`) ; migrations `providers.0001_init` et
  `connectors.0002_transport_politique` figées. Mission 2 (UC-30, UC-31) lue, décisions D2-1 à D2-10.

### 2026-09-28T12:00Z (heure corrigée d'après `0078734`, LM3-6) — mission 2 réalisée et vérifiée
- Commits `89f7a0d` (R3-K, mineurs), `15f716f` (module `recordings`, transcription, textes longs), `e8d3201` (tests),
  `07f603d` (écran), `55f52b6` (e2e, ADR, M-5) ; fusion de la base `2295ec4` (documentation seule) en `70b0a78`.
- `npm run verify` et `npm run licenses` verts (détail ci-dessous).

## Mission 2 (LIV-20260928-1145-M) — compte rendu final

**UC couverts** : UC-30 (enregistrement d'une réunion : accord, notice, import d'un audio existant, conservation) et
UC-31 (transcription par un moteur externe testé sur serveur simulé, extraction d'actions en propositions à valider).
Hors lot, conformément à la mission : capture du micro, panneau de l'écran de réunion, moteur local réel, conservation
automatique.

**Fait (vérifié par les tests cités)** :
- **0 — R3-K** : `connectors.create` de genre `spreadsheet` (ou `calendar`) sans correspondances → `VALIDATION`
  (`tests/integration/connectors-webdav.test.ts`, « R3-K »).
- **1 — module `recordings`** (`src/core/contracts/api/recordings.ts`, `src/core/recordings/retention.ts`,
  `src/backend/modules/recordings/**`) :
  - accord d'enregistrement par réunion (accordé, refusé, retiré), exigeant une notice et l'information des
    participants, tracé (auteur, date, notice en vigueur) ; accord d'envoi externe **à chaque envoi** (ADR-M7) ;
  - notice aux participants rédigée par l'organisation (finalité, responsable, destinataires, contact, autres) :
    **aucun texte juridique fourni** ;
  - conservation séparée audio / transcription, **aucune durée par défaut**, justification obligatoire, aperçu à
    empreinte, application explicite tracée (`recordings.setRetention`, `recordings.previewRetention`,
    `recordings.applyRetention`) ; aucun minimum légal codé ;
  - import d'un fichier audio existant (wav, mp3, m4a, aac, ogg, oga, opus, webm, flac ; 500 Mo au plus, affiché) par
    `copyFileAtomic` sous `files/recordings/<réunion>/` ; refusé sans accord en vigueur ; aucune pièce jointe de
    réunion ;
  - projet lu par `meetings.get` via `ctx.app.call` ; cible d'accès résolue sur la table propre
    (`resolveRecordingsAccessTarget`, testée).
- **2 — transcription** : types étendus dans `catalog.ts` seulement (`TranscriptionRequest`, `TranscriptionSegment`,
  `TranscriptionResult`, `transcriptionProtocol`) ; moteur externe (protocole compatible OpenAI `audio/transcriptions`,
  `src/core/providers/transcription.ts`) « testé sur serveur simulé » ; moteur local **« conçu », non activable**,
  signalé à l'écran. `providers.transcribe` ne reçoit qu'une référence et un jeton ; **appel direct sans accord
  tracé refusé** (test « providers.transcribe appelé directement ») ; échec → rien d'enregistré, cause lisible, nouvel
  accord nécessaire pour réessayer. Limite P5 étendue : textes jusqu'à 200 000 caractères découpés en parties de
  20 000 (ADR-M10 ; test ≥ 3 parties, 2 propositions fusionnées).
- **3 — extraction d'actions** par l'assistant P5 existant : propositions du noyau (`sourceKind: 'ai'`, source = la
  réunion) ; une nouvelle extraction de la même version de transcription est **signalée** et exige
  `confirmRepeat` (test).
- **4 — D2-10** : précision « administration, portée espace » demandée à K via M-5 ; les tests tournent en mode
  individuel (aucun contrôle d'accès actif).
- **Mineurs** : R2-M-1, R2-M-2, R2-M-4, R2-M-6, R2-M-7 corrigés (`89f7a0d`) ; R2-M-5 : aucune correction nécessaire ;
  R2-M-3 : laissé en limite (ci-dessous).
- **Écran** « Enregistrements » (section d'espace) et bouton « Configurer… » du moteur de transcription dans
  « Fournisseurs » ; « en N parties » dans l'aperçu de l'assistant.

**Fichiers** (tous attribués à M) : `src/core/contracts/api/{providers,recordings}.ts`,
`src/core/providers/{assistants,catalog,index,protocols,transcription}.ts`, `src/core/recordings/retention.ts`,
`src/core/connectors/policy.ts`, `src/backend/modules/providers/{http,index,service}.ts`,
`src/backend/modules/connectors/service.ts`, `src/backend/modules/recordings/{index,migrations,service}.ts`,
`src/renderer/features/providers/{AssistantsTab,ProvidersPage}.tsx`,
`src/renderer/features/recordings/{index.tsx,RecordingsPage.tsx,recordings.css}`,
`tests/helpers/simulated/assistant-server.ts`, `tests/unit/{providers,recordings}.test.ts`,
`tests/integration/{connectors-webdav,providers-simulated,recordings}.test.ts`, `tests/e2e/recordings.spec.ts`, cette
fiche. Aucune dépendance ajoutée ; migrations figées non modifiées.

**Commandes et résultats** (Linux, `55f52b6`, puis base fusionnée `70b0a78`, documentation seule) :
- `npm run verify` → code 0 : 92 fichiers de tests réussis (1 ignoré), **986 tests réussis**, 4 ignorés ; **56
  parcours e2e réussis** (dont `recordings.spec.ts`).
- `npm run licenses` → code 0, aucune dépendance ajoutée.
- `node scripts/controle/check-overlaps.mjs --chantier M` (assemblage `2295ec4`) : « Bloquants nouveaux (0) » ;
  « Bloquants déjà connus (registre) (0) » ; « À examiner par la revue (0) » ; « Informations (0) » ; « Verdict :
  vérification incomplète » (A à H et CTRL : « aucune base commune avec l'assemblage »).
- Critères « rien d'enregistré ni envoyé sans accord » : `tests/integration/recordings.test.ts` (import refusé sans
  accord, après refus et après retrait ; appel direct de `providers.transcribe` refusé ; aucune requête reçue par le
  serveur simulé sans accord) ; clé absente des messages, de la sauvegarde, de l'export et de
  l'espace (test dédié).

**Mode équipe (décrit, non construit par M)** : les accords, notices et règles sont des données de l'espace, donc
partagées par la synchronisation de l'espace comme le reste ; chaque accord porte son auteur. Le fichier audio
accompagne l'espace (`files/recordings/`). Une clé de moteur reste dans le coffre du poste qui l'a saisie (jamais dans
l'espace) : sur un autre poste, le moteur est « à ressaisir ». Les droits (qui peut accorder, importer, envoyer,
régler la conservation) relèvent de K (M-5, D2-10) ; tant que K n'a pas ajouté la précision, la règle par défaut
(portée espace, écriture) s'applique.

**Limites** :
- Parcours e2e sans coffre réel (`safeStorage`) : aucune clé enregistrable, donc l'envoi, la transcription et
  l'extraction ne sont prouvés que par les tests d'intégration (coffre de test) ; l'e2e prouve notice, conservation,
  accord, import, retrait, moteur non activable et aucun envoi.
- Seul le moteur externe est activable ; moteur local « conçu » (aucun composant évalué : licence, taille, qualité en
  français). Compatibilité avec un service réel non vérifiée (serveur simulé seulement).
- Un audio peut déjà entrer dans l'espace hors de ce module (pièce jointe, document) sans accord : non contrôlé ici.
- La conservation ne modifie pas les sauvegardes déjà faites ; aucune application automatique.
- `recordings.redeemSendConsent` est appelable par l'API, mais seulement avec un jeton valide, non expiré, non utilisé
  (rejeu, détournement vers un autre enregistrement, une autre réunion ou un autre moteur, expiration : testés depuis
  la relance 1, essais E1 et E2 de la revue repris en interceptant l'appel imbriqué).
- R2-M-3 : côté connecteurs, le refus « secret à ressaisir » n'est pas conservé dans la trace (affiché seulement).
- m6 (listes de modèles paginées : première page seulement) ; masquage des secrets par motifs ; Windows, serveurs
  réels et coffre réel non vérifiés.

**Questions** : M-5 (`en attente d'une réponse`) — migration `recordings.0001_init` à figer, précision D2-10 à K,
libellés du journal, documentation partagée.

### 2026-09-28T12:34Z (heure corrigée d'après `f541723`, LM3-6) — relance 1 de la mission 2
- **LIV-20260928-1245-M reçu** le 2026-09-28 (heure nominale de la livraison : 12:45Z ; entrée écrite à 12:34Z, commit `f541723`, LM4-4). Fusion de `origin/claude/cool-curie-c6snmd` (`a3da923` : N
  intégré, effacement sécurisé de la base, libellés du journal `recordings`, REP-20260928-1240-M-5). Rapport lu :
  `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2-M.md` et ses essais E1 à E8.

## Relance 1 de la mission 2 (LIV-20260928-1245-M) — compte rendu

**Fait** (commit `95cbd1d`) :
- **M2-M-1** — test d'intégration « E5 » : transcription effacée par la conservation → phrase absente de tous les
  fichiers de l'espace après fermeture (hors `files/recordings`), grâce à `secure_delete` activé par la coordination.
  Limite restante écrite dans `RECORDING_NOTES` et sur l'écran de conservation : un fichier audio est supprimé par le
  système de fichiers, sans écrasement de ses octets sur le disque ; une sauvegarde déjà faite n'est pas modifiée.
- **M2-M-2** — l'accord d'enregistrement est relu (même `consent.id`) dans la transaction d'insertion d'un import ;
  sinon `CONFLICT`, copie supprimée, rien enregistré. Test « E4 » (fichier de 48 Mo, retrait pendant la copie, vérifié
  avant la fin de l'import).
- **M2-M-3** — `RedeemedSend extends TranscriptionRequest` (plus `audioPath`, `sha256`) ;
  `TranscriptDetail.segments: TranscriptionSegment[]` ; `buildTranscriptionRequest` reçoit
  `Pick<TranscriptionRequest, 'fileName' | 'mimeType' | 'language'>`. Une seule déclaration, dans `catalog.ts`.
- **M2-M-4** — M-5 complétée (`providers.transcribe`, `recordings.importAudio` avec `sources: ['sourcePath']`,
  `recordings.redeemSendConsent`) ; statut « répondue » (REP-20260928-1240-M-5).
- **M2-M-5 (décision de la coordination)** — sans accord d'enregistrement en vigueur (retiré, ou refusé ensuite), aucun
  envoi de l'audio ni de la transcription de la réunion : refus dans `recordings.transcribe`,
  `recordings.redeemSendConsent` et `recordings.extractActions`, quel que soit le moteur ou l'assistant (même sur ce
  poste : choix prudent, plus large que « externe »). L'aperçu d'envoi et l'aperçu d'extraction affichent l'état de
  l'accord (`recordingConsent`) ; le bouton d'envoi est désactivé. Test « E3 » (refus, puis envoi possible après un
  nouvel accord).
- **M2-M-6** — nom conservé tronqué en gardant l'extension (`audioStoredName`, `src/core/recordings/audio.ts`) ; test
  « E6 » (nom conservé et nom envoyé finissent par `.wav`).
- **M2-M-7** — signature du format contrôlée avant la copie (RIFF/WAVE, ID3 ou trame MPEG, `ftyp`, ADTS/ADIF, `OggS`,
  EBML, `fLaC`) ; test « E7 » (texte nommé `.mp3` refusé, rien copié). Limite : seule la signature est contrôlée ; un
  fichier bien signé peut rester tronqué ou illisible par le moteur.
- **M2-M-8** — langue dans une colonne dédiée `recording_consents.language` (migration `recordings.0001_init`
  modifiée avant sa première intégration, permis par la relance ; plus modifiée ensuite).
- **M2-M-9** — limite écrite ci-dessous.
- **M2-M-10** — la frontière multipart reste déterministe mais varie tant qu'elle apparaît dans l'audio (test avec un
  audio fabriqué pour la contenir).
- **M2-M-11** — limite écrite ci-dessous (pas de moteur local simulé).
- **M2-M-12** — E1 et E2 repris dans `tests/integration/recordings.test.ts` (interception de l'appel imbriqué) ; phrase
  du compte rendu corrigée.

**Limites ajoutées** :
- M2-M-9 : depuis R2-M-6, un secret WebDAV est lié à `"<auth>:<identifiant>"` ; un secret enregistré avant cette
  version (lié à l'identifiant seul) est lu comme « à ressaisir » : rien n'est envoyé, l'utilisateur ressaisit le secret.
- M2-M-11 : aucun moteur **local** simulé : le moteur local reste « conçu », non activable (refus testé) ; seul le
  protocole externe est simulé (serveur sur la boucle locale). Écart à la lettre du point 2 de la mission, assumé tant
  qu'aucun moteur local n'est choisi (licence, taille, qualité en français à évaluer).
- Fichier audio supprimé par la conservation : suppression ordinaire du système de fichiers (octets non écrasés).

**Vérifié** (Linux, `95cbd1d`, base `a3da923`) : `npm run verify` → code 0 : 96 fichiers de tests réussis (1 ignoré),
**1 046 tests réussis**, 4 ignorés ; **58 parcours e2e réussis** (dont `recordings.spec.ts`). `npm run licenses` → code
0, aucune dépendance ajoutée. `node scripts/controle/check-overlaps.mjs --chantier M` (assemblage `a3da923`) :
bloquants nouveaux 0, connus 0, à examiner 0, informations 0 ; « Verdict : vérification incomplète » (A à H et CTRL :
aucune base commune avec l'assemblage). `tests/integration/recordings.test.ts` : 18 tests ; `tests/unit/recordings.test.ts` : 10.

**Questions** : aucune nouvelle.

### 2026-09-28T13:05Z — relance 2 de la mission 2
- **LIV-20260928-1320-M reçu** le 2026-09-28 à 13:05Z. Fusion de `origin/claude/cool-curie-c6snmd` (`a352103` : L
  intégré, suite de R-31 écrite). Rapport lu : `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r1-M.md`.

## Relance 2 de la mission 2 (LIV-20260928-1320-M) — compte rendu

**Fait** (commit `fa5fa26`) :
- **M2R1-M-1** — `providers.run` reçoit `recordingGuard: { transcriptId }` de `recordings.extractActions` et relit
  l'accord d'enregistrement par `recordings.sendAllowed` (dispatcher) **avant chaque partie** ; retiré → arrêt, échec
  tracé (« Envoi arrêté avant la partie N sur M … reçu après le retrait : non conservé »), aucune proposition. Test
  « E14 » (3 parties, retrait pendant la première : aucune autre partie envoyée).
- **M2R1-M-2 (décision)** — réponse reçue après le retrait : non conservée. Transcription : relecture de l'accord à la
  réception, trace `discarded` « reçue après le retrait de l'accord d'enregistrement : non conservée » (test « E13 »).
  Extraction : dernier contrôle après la dernière partie, suivi sans attente de la création des propositions (test
  « E13 bis », une seule partie).
- **M2R1-M-3** — test « E10 » (jeton émis puis retrait avant la remise : refus à la remise, rien envoyé, accord d'envoi
  « non utilisé ») ; E3 vérifie qu'aucun accord d'envoi n'est tracé quand `recordings.transcribe` refuse. Mutations
  vérifiées localement (contrôle retiré de la boucle, de la réception, de la remise, de `transcribe`, tri par heure) :
  chacune fait échouer un test.
- **M2R1-M-4** — frontière multipart en un seul parcours : base tirée de l'empreinte ; si elle apparaît, variante
  `<base>x<n>z` avec le plus petit `n` absent (le `z` empêche qu'une variante soit le début d'une autre). Test : audio
  de 4 Mio portant 81 920 variantes, choix en moins de 2 s, frontière absente de l'audio.
- **M2R1-M-5** — décisions d'enregistrement ordonnées par ordre d'enregistrement (`rowid`), jamais par l'heure du
  poste ; test « E15 » (horloge reculée de 2 min : le retrait l'emporte, import refusé). En mode équipe, l'ordre suivra
  le modèle de synchronisation de K.
- **M-5** corrigée selon les décisions de la coordination (phrase « K compte alors 21 méthodes » retirée).
- `recordings.0001_init` **non modifiée** (aucune correction ne l'exigeait).

**Vérifié** (Linux, `fa5fa26`, base `a352103`) : `npm run verify` → code 0 : 98 fichiers de tests réussis (1 ignoré),
**1 098 tests réussis**, 4 ignorés ; **58 parcours e2e réussis**. `npm run licenses` → code 0, aucune dépendance
ajoutée. `tests/integration/recordings.test.ts` : 23 tests ; `tests/unit/recordings.test.ts` : 11.

**Limites** :
- M2R1-M-6 (information, non corrigé) : un jeton émis avant un retrait, non utilisé, redevient utilisable dans ses
  15 minutes si l'accord d'enregistrement est de nouveau donné ; non exploitable (jeton jamais rendu à l'appelant).
- Extraction : une réponse déjà reçue et conservée avant le retrait (propositions créées) reste conservée ; le retrait
  n'efface pas les propositions ni l'audio déjà importé (règle de conservation).
- M2R1-M-7 : dans cette session, `check-overlaps --chantier M` rend « vérification incomplète » (A à H et CTRL sans
  base commune) alors que la revue obtient « aucun chevauchement trouvé » depuis l'assemblage : historique partiel de
  la copie de travail de M, probablement.

### 2026-09-28T14:02Z — relance 3 de la mission 2 (après intégration)
- **LIV-20260928-1355-M reçu** le 2026-09-28 à 14:02Z. Mission 2 intégrée (fusion `f523345`, assemblage `be4694a`) ;
  `recordings.0001_init` figée. Fusion de `origin/claude/cool-curie-c6snmd` (`be4694a`). Rapport lu :
  `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r2-M.md`.

## Relance 3 de la mission 2 (LIV-20260928-1355-M) — compte rendu

**Fait** :
- **M2R2-M-2 (décision)** — un retrait (ou refus) de l'accord d'enregistrement enregistré après le début d'un envoi rend
  son résultat non conservé, même si l'accord est redonné avant la réception (ordre d'enregistrement, `rowid`) ; le
  nouvel accord vaut pour les envois suivants. Repère de départ : l'accord d'envoi (transcription) ou l'accord
  d'enregistrement en vigueur au début (extraction : `recordingGuard: { transcriptId, consentId }`). Test « E26 »
  (transcription, puis extraction en 3 parties : arrêt après la première ; nouvelle extraction permise ensuite). Ferme
  aussi M2R1-M-6 : un jeton émis avant un retrait est caduc, même après un nouvel accord (test).
- **M2R2-M-3** — `recordings.sendAllowed` refuse une transcription supprimée par la conservation : arrêt des parties
  restantes, aucune proposition, message « supprimée (conservation) … pendant l'envoi ». Test « E21 ».
- **M2R2-M-4** — la dernière relecture de l'accord est rattrapée comme les autres : un échec après l'envoi est tracé
  (« Contrôle de l'accord impossible après l'envoi … non conservée »). Test « E24 » (échec avant la partie : rien
  envoyé, tracé ; après la réception : envoi tracé, rien conservé).
- **M2R2-M-1** — compte corrigé dans M-5 (16 méthodes `recordings.*` plus `providers.transcribe`).
- **M2R1-K-2 (règle commune « ce poste »)** — `isLoopbackHost` : seulement les littéraux `localhost`, `127.x.x.x` et
  `[::1]` ; un nom `*.localhost` est hors du poste (http refusé sans accord explicite, destination « hors du poste »).
  Vaut pour les fournisseurs, les connecteurs WebDAV et le serveur de synchronisation (même fonction). Tests : unitaire
  (`tests/unit/providers.test.ts`) et intégration avec résolveur simulé (`tests/integration/providers-loopback.test.ts`,
  essai V7 repris : aucune requête reçue par le serveur de l'interface réseau ; ignoré s'il n'existe aucune interface
  non interne). Mutation vérifiée : l'ancienne règle fait échouer les deux tests.
- Aucune migration ajoutée ni modifiée (`recordings.0001_init` figée, non touchée).

**Vérifié** (Linux, `8061677`, base `be4694a`) : `npm run verify` → code 0 : 105 fichiers de tests réussis (1 ignoré),
**1 132 tests réussis**, 4 ignorés ; **59 parcours e2e réussis**. `npm run licenses` → code 0, aucune dépendance
ajoutée. `tests/integration/recordings.test.ts` : 27 tests ; `tests/integration/providers-loopback.test.ts` : 1.

**Limites** : M2R2-M-5 (information) — `providers.run` appelé directement, sans `recordingGuard`, avec un texte lu
par `recordings.transcript` n'est pas contrôlé par l'accord d'enregistrement (équivalent d'un copier-coller dans
l'assistant général) ; les chemins de M (`recordings.transcribe`, `recordings.extractActions`) sont protégés. Le serveur
de synchronisation utilise la même règle « ce poste » : un nom `*.localhost` y exige désormais TLS (aucun test existant
ne l'utilisait).

**Questions** : aucune nouvelle.

### 2026-09-28T15:38Z — relance 4 de la mission 2 (après intégration de la relance 3)
- **LIV-20260928-1450-M reçu** le 2026-09-28 à 15:38Z. Relance 3 intégrée (fusion `720cbd9`, assemblage `66f22b3`).
  Fusion de `origin/claude/cool-curie-c6snmd` (`66f22b3`). Rapport lu :
  `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r3-M.md`.

## Relance 4 de la mission 2 (LIV-20260928-1450-M) — compte rendu

**Fait** (commit `fc8f922`) :
- **M2R3-M-4 (décision)** — audio supprimé par la conservation avant la réception de sa transcription : transcription
  non conservée, trace `discarded` avec la cause « audio supprimé (conservation) ». Règle uniforme avec M2R2-M-3
  (transcription supprimée pendant une extraction). Test « E29c ».
- **M2R3-M-5** — libellé neutre « reçu après l'arrêt de l'envoi : non conservé », avec la cause (accord retiré ou
  refusé, pendant l'envoi ou non ; transcription ou audio supprimés ; repère introuvable), dans les messages, les
  traces d'envoi de l'assistant et la trace `discarded` (champ `cause` en plus du résumé). Les causes sont des données
  (`SendStop`), jamais relues dans un libellé.
- **M2R3-M-1** — repère `consentId` inconnu ou pris dans une autre réunion : refus (« Repère de l'envoi introuvable
  pour cette réunion : envoi arrêté »), jamais « permis ». Test.
- **M2R3-M-2** — la trace d'un envoi de l'assistant inscrit la taille réellement envoyée (somme des parties parties) ;
  un contrôle en erreur avant une partie donne aussi le nombre de parties déjà envoyées. Tests (E14 : première partie
  seule ; E24 : 0 avant la partie, la partie entière après la réception).
- **M2R3-M-3** — tests « refus puis nouvel accord pendant l'envoi » et « horloge reculée pendant l'envoi » (retrait
  daté 08:30 pendant un envoi commencé à 10:00 : non conservé).
- **M2R2-K-4 (défense en profondeur)** — le jeton d'accord d'envoi est lié au compte qui l'a émis : son empreinte
  gardée est `sha256(<compte>\0<jeton>)` ; présenté sous un autre compte, il ne correspond à aucun accord (refus « … ce
  moteur et ce compte », rien n'est envoyé). **Aucun changement de schéma** (colonne `token_sha256` existante ; aucune
  nouvelle migration). Test en mode équipe (compte « Rémi » avec lecture et écriture : refus ; compte émetteur : envoi).
- Mutations vérifiées localement : jeton non lié au compte, repère non contrôlé, suppression de l'audio ignorée, taille
  prévue au lieu d'envoyée, refus ignoré (seul le retrait compté) : chacune fait échouer au moins un test.

**Vérifié** (Linux, `fc8f922`, base `66f22b3`) : `npm run verify` → code 0 : 108 fichiers de tests réussis (1 ignoré),
**1 145 tests réussis**, 4 ignorés ; **59 parcours e2e réussis**. `npm run licenses` → code 0, aucune dépendance
ajoutée. `tests/integration/recordings.test.ts` : 31 tests.

**Limites** : inchangées (M2R2-M-5 : `providers.run` appelé directement sans garde). En mode individuel, le compte est
le profil local du poste : la liaison du jeton au compte n'y change rien.

**Questions** : aucune nouvelle.

### 2026-09-28T17:50Z — relance 5 de la mission 2 (après intégration de la relance 4)
- **LIV-20260928-1800-M reçu** le 2026-09-28 à 17:50Z. Relance 4 intégrée (fusion `ac3b764`, assemblage `77a86ae`).
  Fusion de `origin/claude/cool-curie-c6snmd` (`77a86ae`). Rapport lu :
  `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r4-M.md`.

## Relance 5 de la mission 2 (LIV-20260928-1800-M) — compte rendu

**Fait** (commit `feb1567`) :
- **M2R4-M-1** — audio supprimé par la conservation entre l'émission du jeton et sa remise : refus avec la cause exacte
  (« L'audio a été supprimé (conservation) le … : rien n'est envoyé. »), repris dans la trace `failed` ; plus de mention
  « ce compte ». Test (crochet juste avant l'appel imbriqué : rien envoyé, accord d'envoi non consommé, trace).
- **M2R4-M-2** — tests des libellés exacts : arrêt entre les parties (E14, texte complet) ; relecture en erreur avant
  la deuxième partie d'une extraction en plusieurs parties (texte complet, taille envoyée = première partie) ; les
  quatre causes d'accord de la trace `discarded` (retiré, refusé, retiré pendant l'envoi, refusé pendant l'envoi).
  Mutations PF, PM et PO (contrôle de l'audio supprimé à la remise) : chacune fait maintenant échouer un test de M.
- Aucun changement de schéma.

**Vérifié** (Linux, `feb1567`, base `77a86ae`) : `npm run verify` → code 0 : 111 fichiers de tests réussis (1 ignoré),
**1 197 tests réussis**, 4 ignorés ; **60 parcours e2e réussis**. `npm run licenses` → code 0, aucune dépendance
ajoutée. `tests/integration/recordings.test.ts` : 34 tests.

**Questions** : aucune nouvelle.

### 2026-09-28T19:20Z — relance 6 (dernière) de la mission 2
- **LIV-20260928-1920-M reçu** le 2026-09-28 à 19:20Z. Relance 5 intégrée (fusion `50845c8`, assemblage `2547e48`).
  Fusion de `origin/claude/cool-curie-c6snmd` (`2547e48`). Rapport lu :
  `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r5-M.md` (aucune réserve).

## Relance 6 de la mission 2 (LIV-20260928-1920-M) — compte rendu

**Fait** (commit `cc6252a`) :
- **M2R5-M-1** — test M2R4-M-1 : remise à 09:07, suppression inscrite à 09:00 ; le message porte « le 2026-10-05 09:00 »
  (mutation QD détectée).
- **M2R5-M-2** — tests de l'ordre des contrôles à la remise : « retrait de l'accord et suppression » → message de la
  suppression (audio contrôlé avant l'accord ; QF détectée) ; « jeton d'un autre compte et suppression » → refus commun,
  puis, rendu au compte émetteur, message de la suppression (jeton contrôlé d'abord ; QG détectée).
- **M2R5-M-4** — la trace `failed` porte un champ `cause` : les refus de la remise portent leur cause en donnée
  (`PosError.details.cause` : « audio supprimé (conservation) », « accord d'envoi non valable », causes d'accord) ;
  sinon « échec de l'envoi ou du moteur ». Tests (suppression, panne du moteur).
- **M2R5-M-5** — commentaires du contrat `recordings.ts` complétés pour `recordings.transcribe`,
  `recordings.redeemSendConsent` (jeton lié au compte émetteur, ordre des contrôles, refus d'un audio supprimé, cause)
  et `recordings.sendAllowed` ; forme des méthodes inchangée.
- Aucune migration nouvelle ; aucun fichier hors de mon attribution.

## Bilan de la mission 2 (UC-30, UC-31) — pour la clôture

**UC couverts** : UC-30 (enregistrement d'une réunion : notice, accord, import d'un audio existant, conservation) et
UC-31 (transcription par un moteur externe testé sur serveur simulé ; extraction d'actions en propositions à valider).

**Fait et vérifié** (tests d'intégration `tests/integration/recordings.test.ts`, 40 tests ; unitaires
`tests/unit/recordings.test.ts` ; e2e `tests/e2e/recordings.spec.ts` ; `tests/integration/providers-loopback.test.ts`) :
- Module `recordings` (migration `recordings.0001_init`, figée) : notice rédigée par l'organisation (aucun texte
  juridique) ; accord d'enregistrement par réunion (accordé, refusé, retiré), décisions ordonnées par enregistrement ;
  import d'un audio existant sous `files/recordings/<réunion>/` par `copyFileAtomic`, 500 Mo au plus, signature du
  format contrôlée, accord relu à l'insertion.
- Transcription : moteur externe (API compatible OpenAI) « testé sur serveur simulé » ; moteur local « conçu », non
  activable. Accord à chaque envoi : jeton aléatoire à usage unique, empreinte seule gardée, lié au compte émetteur,
  15 minutes, remis par `recordings.redeemSendConsent` ; appel direct refusé ; fichier remis vérifié (dossier, taille,
  SHA-256 : trois refus, rien envoyé — test E45a) ; frontière multipart absente de l'audio, choisie en un parcours ;
  causes des refus et des arrêts en donnée, dans une liste fermée (traces `discarded` et `failed`).
- Règles R-31 et décisions de la coordination : aucun envoi sans accord d'enregistrement en vigueur (M2-M-5) ; résultat
  reçu après l'arrêt de l'envoi non conservé — retrait ou refus pendant l'envoi, même redonné (M2R1-M-2, M2R2-M-2),
  audio ou transcription supprimés par la conservation (M2R2-M-3, M2R3-M-4) — avec traces `discarded`/`failed` et
  cause en donnée.
- Extraction d'actions par l'assistant P5 : propositions du noyau (`sourceKind: 'ai'`, source = la réunion) ;
  extraction répétée signalée ; textes jusqu'à 200 000 caractères en parties de 20 000 ; accord relu avant chaque
  partie et avant de conserver ; taille réellement envoyée tracée.
- Conservation : deux règles séparées (audio, transcription), aucune durée par défaut, justification obligatoire,
  aperçu à empreinte, application explicite tracée ; effacement sécurisé de la base (coordination) vérifié.
- Écran « Enregistrements » : réglages, réunion, accords, import et historique **vérifiés** par
  `tests/e2e/recordings.spec.ts` ; envoi avec aperçu et accord, et extraction : faits, **non vérifiés à l'écran**
  (aucun coffre en e2e) ; le module correspondant est vérifié par les tests d'intégration.
- Règle commune « ce poste » : littéraux `localhost`, `127.x.x.x`, `[::1]` seulement.
- Dernière vérification complète (Linux, `3de5fe4`, base `b4aaa31`) : `npm run verify` → code 0 : 111 fichiers de
  tests réussis (1 ignoré), **1 217 tests réussis**, 4 ignorés ; **61 parcours e2e réussis** ; `npm run licenses` →
  code 0, aucune dépendance ajoutée ; `tests/integration/recordings.test.ts` : 40 tests.

**Limites** :
- Parcours e2e sans coffre réel (`safeStorage`) : envoi, transcription et extraction prouvés par les tests
  d'intégration seulement ; Windows, coffre réel, services de transcription réels non vérifiés.
- Seule la signature du format audio est contrôlée.
- Un audio entré comme pièce jointe ou document (hors de ce module) est hors accord et hors conservation.
- La transcription est facultative (R-19) : le produit reste complet sans moteur.
- Un fichier audio supprimé l'est par le système de fichiers (octets non écrasés) ; les sauvegardes déjà faites ne sont
  pas modifiées.
- `providers.run` appelé directement sans garde n'est pas contrôlé par l'accord d'enregistrement (M2R2-M-5).
- Propositions créées avant un retrait : conservées ; le retrait n'efface ni l'audio ni les propositions (règle de
  conservation).
- Les secrets WebDAV enregistrés avant R2-M-6 sont à ressaisir (M2-M-9) ; listes de modèles paginées : première page
  seulement (m6) ; masquage des secrets par motifs.

**Hors lot** (mission) : capture du micro ; panneau dans l'écran de réunion ; affichage des propositions d'IA dans
l'écran de la réunion ; moteur de transcription local réel (aucun composant évalué : licence, taille, qualité en
français) ; conservation automatique.

**Points ouverts** : ordre des décisions en mode équipe synchronisé (modèle de K) ; choix d'un moteur local (évaluation
de licence à faire). (Les précisions d'accès de `recordings.*` et `providers.transcribe` sont faites par K, `8c384fe`.)

**Points d'information à reprendre** (revues, non bloquants) :
- M2R2-M-5 — `providers.run` appelé directement sans garde : non contrôlé par l'accord d'enregistrement.
- M2R4-M-3 — repère « refusé » ou « retiré » suivi d'un accord : « permis » (aucun chemin de M ne transmet un tel
  repère) ; proposition : exiger un repère « accordé ».
- M2R4-M-4 — `sent_sha256` reste l'empreinte des parties prévues ; une panne du fournisseur à la 2e partie ne dit pas
  les parties déjà reçues ; une partie est comptée envoyée avant `sendHttp` (écart prudent).
- M2R4-M-6 (à K) — le premier compte d'équipe porte l'identifiant du profil du poste : un jeton qu'il émet reste
  valable après le retour au mode individuel (même personne, même poste ; limite K-5).
- M2R4-M-7 — libellés redondants (« envoi arrêté » répété) ; « reçu après l'arrêt » désigne aussi des réponses reçues
  avant l'arrêt puis écartées (texte de la décision).
- M2R5-M-3 — jeton non valable (autre compte, expiré) : le refus commun l'emporte sur la suppression ; « ce compte »
  s'affiche aussi pour un jeton expiré.
- M2R6-M-3 — fait : le fichier introuvable porte sa cause ; les refus de `providers.transcribe` après la remise
  (fichier modifié, hors du dossier, trop grand) gardent la cause générique et consomment le jeton (rien n'est envoyé).
- M2R6-M-4 — fait : liste fermée des causes.
- M2R6-M-5 — fait : causes d'accord de la trace `failed` testées par M.

**Questions** : aucune nouvelle.

### 2026-09-28T20:30Z — complément de clôture de la mission 2
- **LIV-20260928-2030-M reçu** le 2026-09-28 à 20:30Z. Relance 6 intégrée (fusion `615d1a2`, assemblage `b4aaa31`) ;
  mission 2 proposée à la clôture. Fusion de `origin/claude/cool-curie-c6snmd` (`b4aaa31`). Rapport lu :
  `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r6-M.md`.
- **Fait** (commit `3de5fe4`) : M2R6-M-1 (essai E45a repris comme test ; bilan : écran vérifié en e2e pour réglages,
  réunion, accords, import et historique, envoi et extraction non vérifiés à l'écran) ; M2R6-M-2 (bilan : point ouvert
  des précisions d'accès retiré, hors lot et limites complétés, points d'information listés) ; M2R6-M-3 (cause
  « fichier audio introuvable » en donnée et dans la trace `failed`, commentaire du contrat corrigé, test) ; en plus,
  M2R6-M-4 (liste fermée des causes, test d'une cause étrangère) et M2R6-M-5 (causes d'accord de la trace `failed`
  testées). Mutations vérifiées localement (RC, RD, RN, cause du fichier introuvable, liste fermée) : chacune fait
  échouer un test de M. Aucune migration ; aucun fichier hors de mon attribution.
- **Vérifié** : `npm run verify` → code 0 (1 217 tests réussis, 4 ignorés ; 61 parcours e2e) ; `npm run licenses` → code 0.
- **Questions** : aucune nouvelle.

### 2026-09-28T21:42Z — mission 2 achevée
- **LIV-20260928-2140-M reçu** le 2026-09-28 à 21:42Z. Complément de clôture intégré (fusion `7853827`, assemblage
  `e70c6a8`) ; mission 2 achevée, clôture proposée au propriétaire (sa décision). Fusion de
  `origin/claude/cool-curie-c6snmd` (`e70c6a8`). Rapport lu :
  `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r7-M.md`.
- M2R7-M-1 : compte des tests d'intégration corrigé dans le bilan (40). M2R7-M-2 : le bilan de clôture correspond aux
  commits `3de5fe4` (code et tests) et `bc48a07` (bilan complété, vérification).
- Aucun code modifié. En attente : une mission 3 éventuelle passera par un moment A.

### 2026-09-29 — coordination : section « Mission 3 » écrite (moment A), non lancée
- Mission 2 close le 2026-09-29 (décision du propriétaire R-32, périmètre de la mission seulement). Section « Mission 3 —
  prévue, non lancée » ajoutée par la coordination au moment A (P-6, P-7) avec les limites et suites conservées ; aucune
  action attendue avant la livraison du lancement.

### 2026-09-29T08:30Z — lancement de la mission 3
- **LIV-20260929-0830-M reçu** le 2026-09-29 à 08:30Z. Mission 2 close (R-32) ; mission 3 lancée (R-33) ; décision
  R-34 (moteur et modèle hors ligne dans l'installateur final ; évaluation présentée au propriétaire). Fusion de
  `origin/claude/cool-curie-c6snmd` (`a68f84d`). Lus : section « Mission 3 » de cette fiche ; §5 et D3-3, D3-4, D3-6,
  D3-7, D3-9, D3-10 de `docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md` ; revues du moment A et de la
  levée.

## Mission 3 (LIV-20260929-0830-M) — compte rendu de la première partie

**Fait** (commits `984731d`, `c073a9a`, `c57e9b1`, puis la fiche) :
- **Point 3 — évaluation des moteurs de transcription locale** : ADR-M11 et rapport comparatif ci-dessus (8 modèles
  mesurés avec un seul programme, sherpa-onnx ; taille ajoutée, mémoire, GPU, vitesse à 4 fils et 1 fil, qualité en
  français sur corpus libre, licences, Windows non mesuré). Aucun plafond fixé ; options présentées ; aucune intégration
  avant le choix du propriétaire ; l'état du moteur local reste « conçu » (écran inchangé). Prototype de mesure :
  `tests/fixtures/recordings/stt-eval/` (aucun modèle, binaire ni audio versionné ; téléchargements hors du dépôt, source
  et empreinte notées). Hôtes refusés par la politique réseau : `huggingface.co`, `alphacephei.com`, `www.openslr.org`
  (whisper.cpp, faster-whisper, Vosk et un corpus réel plus grand non mesurés).
- **Point 4 — conservation automatique** : méthode `recordings.setAutoRetention` (contrat de M) ; désactivée par défaut ;
  activée seulement avec l'empreinte de l'aperçu courant (le responsable a vu ce qui sera supprimé) et une règle réglée ;
  appliquée à chaque ouverture de l'espace (`onSessionOpen` du module), même suppression et même trace qu'une application
  confirmée (auteur « Conservation automatique (activée par … le …) », action `applied_auto`, dernière application
  affichée) ; modifier la règle la désactive ; une erreur n'empêche pas l'ouverture (trace `auto_failed`). Écran : bouton
  d'activation après l'aperçu, état et désactivation. Tests d'intégration (activation refusée sans règle ou sans aperçu,
  réouvertures avant et après l'échéance, désactivation explicite et par changement de règle). Aucune migration (réglage
  existant `retention.<genre>`).
- **Point 5 — liste commune des opérations sensibles** (D3-4) : `src/core/connectors/policy.ts` calcule ses raisons par
  catégorie de `src/core/contracts/sensitive-operations.ts` (table typée sur toute la liste : une catégorie ajoutée sans
  correspondance fait échouer la compilation ; identifiants et libellés non recopiés) ; `sensitiveOperationsOf` rend les
  catégories présentes. **Test d'équivalence** : l'implémentation d'avant l'adoption, figée dans le test, et la nouvelle
  donnent le même verdict sur 16 128 combinaisons (chiffre corrigé, M3-M-9 ; « 21 504 » était faux) (`tests/unit/connectors-policy.test.ts`). Le chevauchement CH-39 peut
  être levé à l'intégration. Aucun changement de la constante demandé.
- **Point 6 — points d'information des revues** :
  - M2R4-M-3 **traité** : le repère d'un envoi doit être un accord « accordé » de la réunion (test) ;
  - M2R4-M-4 **traité** : empreinte (`sent_sha256`) et taille des seules parties parties ; une panne du fournisseur
    après des parties déjà reçues le dit (test) ; une partie compte dès que son envoi commence (écart prudent, écrit) ;
  - M2R4-M-7 **traité** : « envoi arrêté » n'est plus répété dans les motifs de la transcription supprimée et du repère
    introuvable ;
  - M2R5-M-3 **traité** : le refus commun dit ses cas (« accord absent, déjà utilisé, expiré ou émis par un autre
    compte ») ; il l'emporte toujours sur la suppression pour un jeton non valable (inchangé) ;
  - M2R6-M-3 **traité** : le fichier remis est contrôlé par `recordings.redeemSendConsent` **avant** de consommer le
    jeton (dossier des enregistrements, taille d'envoi, SHA-256) ; causes en donnée (« fichier audio hors du dossier »,
    « audio trop grand », « fichier audio modifié », liste fermée) ; consommation atomique (un seul appel remet
    l'audio) ; `providers.transcribe` garde ses contrôles (défense en profondeur) ; test E45a étendu (jetons non
    consommés, causes) ;
  - M2R2-M-5 **écrit comme limite** : `providers.run` appelé directement sans `recordingGuard` n'est pas contrôlé par
    l'accord d'enregistrement ; le texte est fourni par l'appelant, rien ne permet de savoir qu'il vient d'une
    transcription (équivalent d'un copier-coller dans l'assistant général) ; les chemins de M (`transcribe`,
    `extractActions`) sont protégés ;
  - M2R4-M-6 : attribué à K.
- Mutations vérifiées localement pour les points 4 et 6 (repère « accordé », contrôle SHA-256 à la remise, message et
  empreinte des parties) : chacune fait échouer un test.

**En attente d'un pré-câblage** (non commencés, conformément à la livraison) : point 1 (capture du micro, P3-3), point 2
(panneau dans l'écran de réunion, P3-3), point 7 (crochet d'autorisation des écritures, P3-2).

**Questions** : M-6 (`en attente d'une réponse`).

**Vérifié** (Linux, `10313d8`, base `a68f84d`) : `npm run verify` → code 0 : 124 fichiers de tests réussis (1 ignoré),
**1 491 tests réussis**, 4 ignorés ; **61 parcours e2e réussis**. `npm run licenses` → code 0 ; `package.json` et
`package-lock.json` inchangés (les outils de mesure sont installés hors du dépôt). `node scripts/controle/check-overlaps.mjs
--chantier M` : bloquants 0, à examiner 0, informations 0 ; « Verdict : vérification incomplète » (chantiers sans base
commune avec l'assemblage dans cette copie, comme aux passages précédents).

### 2026-09-29T10:49Z — pré-câblages P3-3 et P3-2 reçus (heure corrigée d'après le commit `e1ca0d6`, M3-M-4)
- **LIV-20260929-0850-M reçu** (P3-3 intégré : micro armé par `recordings`, écriture en flux, transport des morceaux,
  panneau dans l'écran de réunion ; points 1 et 2 débloqués) et **LIV-20260929-1031-M reçu** (P3-2 revu et corrigé :
  `runServiceOperation`, décision à blanc ; point 7 débloqué). Fusion de `origin/claude/cool-curie-c6snmd`.

## Mission 3 — compte rendu de la deuxième partie (points 1, 2 et 7)

**Fait** :
- **Point 7 — écritures sous la décision d'accès** (D3-3, P3-2 ; commit `e1ca0d6`) :
  - connecteurs : l'analyse simule les écritures du noyau **au nom du compte de l'opération** (`runServiceOperation`,
    transaction annulée, point de reprise par ligne) ; un refus est présenté **sur sa ligne** (statut « erreur », motif
    « Écriture refusée pour le compte « … » : … ») ; la ligne refusée n'est ni appliquée ni réécrite ; les autres
    s'appliquent ; l'application écrit au nom du même compte ; un refus imprévu à l'application garde le code
    `FORBIDDEN` (plus `CONFLICT`) ;
  - compte : celui qui confirme (application confirmée) ou **celui qui a configuré la politique** (application par
    politique ; `configuredById` enregistré avec la politique) ; une politique enregistrée avant la mission 3 (sans ce
    compte) n'applique plus rien et demande d'être reconfirmée ;
  - assistant : les propositions de `providers.run` sont créées au nom du compte qui l'a lancé ; un refus touche sa
    seule proposition (avertissement et trace), jamais l'ensemble ;
  - tests avec décision simulée (`tests/integration/connectors-access.test.ts`, `providers-access.test.ts`, mode équipe
    pour la politique) ; mutations vérifiées (sans simulation, sans opération à l'application, FORBIDDEN changé en
    CONFLICT, compte actif au lieu de celui de la politique, assistant sans opération) : chacune fait échouer un test.
    Test réel avec la décision de K : après l'intégration du point 4 de K.
- **Point 1 — capture du micro** (commit `2176baf`) : méthodes `recordings.startCapture`, `appendCapture`,
  `pauseCapture`, `resumeCapture`, `stopCapture`, `abortCapture`, `captures`, `recoverCapture` ; migration neuve
  `recordings.0002_captures` (la 0001 est figée) :
  - démarrage seulement avec l'accord d'enregistrement en vigueur ; micro **armé pour cette capture** (`ctx.media`,
    60 s renouvelées à chaque morceau), désarmé à la pause, à l'arrêt, à l'abandon, à tout refus ;
  - morceaux (1 Mio au plus) dans l'ordre strict (`seq`, renvoi ignoré, trou refusé), écrits en flux et synchronisés
    (`createAppendWriter`) ; taille totale bornée (500 Mo) et durée active bornée (4 h), affichées pendant la capture (depuis la relance du moment C, M3-M-7 ; elles ne l'étaient pas avant) ;
  - accord relu à chaque morceau, à la reprise et à l'arrêt : retiré → capture arrêtée, rien conservé ;
  - arrêt : fichier publié sans jamais remplacer, enregistrement créé (même accord de départ) ; abandon : partiel retiré ;
  - interruption (fermeture, arrêt brutal) : à la réouverture la capture est « interrompue » ; la partie synchronisée
    se conserve (enregistrement « partiel ») ou se supprime ;
  - tests d'intégration (armement et désarmement vérifiés sur la décision réelle du processus principal
    `MicrophoneGate.allows`, une seule capture armée à la fois).
- **Point 2 — panneau dans l'écran de réunion** (commit `73dc439`) : panneau « Enregistrement » (`meetingPanels`) :
  état de l'accord, démarrage, **indicateur visible** (« ● Enregistrement en cours », durée, taille), pause (piste coupée,
  micro désarmé), reprise, arrêt, abandon ; captures restées ouvertes ou interrompues à terminer ou supprimer ;
  enregistrements de la réunion avec transcription et extraction (cartes de la section « Enregistrements »).
  Propositions d'IA de la réunion : panneau déclaré par le module `providers` (les modules d'interface ne s'importent pas
  entre eux) avec la même carte `ProposalCard` que l'onglet « Assistants » ; validation humaine inchangée.
  **e2e sous Linux avec la source audio simulée** (`tests/e2e/recordings.spec.ts`) : sans accord, bouton inactif ; avec
  accord, démarrage, morceaux écrits, pause, reprise, arrêt ; fichier WebM publié (en-tête EBML), taille égale à celle
  enregistrée, aucun partiel restant.

**Vérifié** (Linux, `73dc439`, base `f9121cb`) : `npm run verify` → **code 1** : 135 fichiers de tests réussis
(1 ignoré), **1 571 tests réussis**, 4 ignorés ; e2e **65 réussis, 1 échoué** : `tests/e2e/meetings.spec.ts:53`
(fichier de la coordination) attend la mention retirée par le panneau — demande M-7 avec le texte attendu. Tous les
parcours de M réussissent. `npm run licenses` → code 0 (aucune dépendance ajoutée).

**Limites** :
- Pendant la pause, la piste du micro est coupée et le micro désarmé, mais le périphérique reste ouvert par le
  navigateur jusqu'à l'arrêt (le témoin du système peut rester allumé).
- Espace fermé pendant une capture : l'armement expire au plus tard en 60 s ; il est retiré dès la capture suivante.
- Écran quitté pendant une capture : le micro est libéré ; la capture reste ouverte dans l'espace, proposée à terminer
  (ce qui est écrit est conservé) ou à abandonner.
- Le panneau des propositions d'IA de la réunion n'a pas de parcours e2e propre (carte déjà couverte par l'e2e des
  assistants).
- Micro réel, Windows, décision d'accès réelle de K : non vérifiés ; aucune déclaration `replication` (captures et
  enregistrements non répliqués).

**Questions** : M-6, M-7 (`en attente d'une réponse`).

### 2026-09-29T11:42Z — réponse M-6 et complément au point 7 (heure corrigée d'après le commit `aef8c42`, M3-M-4)
- **LIV-20260929-1135-M reçu**. Fusion de `origin/claude/cool-curie-c6snmd` (`1637dce`). M-6 répondue
  (REP-20260929-1050-M-6 : précision transmise à K, libellés du journal ajoutés, rapport R-34 présenté au propriétaire ;
  choix du modèle et ouverture des hôtes à lui ; aucune intégration à l'installateur d'ici là).
- Complément au point 7 (levée de P3-1/P3-2) : déjà satisfait par `e1ca0d6` — simulation **dans**
  `runServiceOperation`, point de reprise par ligne, `FORBIDDEN` gardé, `configuredById` stocké avec la politique et
  transmis à l'opération (tests `connectors-access.test.ts`). `session.outsideOperation` n'est pas utilisé par M.
  Secrets : les contrats de M suivent la règle de nommage (`providers.setKey`, `connectors.setSecret` ; paramètres
  `secret`, `consentToken`). P3-6 : l'assistant ne crée que des propositions de création et ne décide jamais une
  proposition (rien à faire).
- Correction : la simulation des écritures des connecteurs ne lit plus `session.writeAuthorizer` (port réservé,
  `tests/unit/capture-declarations.test.ts`) ; elle tourne toujours quand une ligne écrit (sans refus en mode
  individuel).
- **Vérifié** (Linux, base `1637dce`) : `npm run verify` → code 1 : **1 656 tests réussis**, 7 ignorés ; e2e **66
  réussis, 1 échoué** : `tests/e2e/meetings.spec.ts:53` (coordination), toujours la mention retirée par le panneau
  (demande M-7, en attente). `npm run licenses` → code 0.

### 2026-09-29T12:10Z — précision R-34 : évaluation Windows
- **LIV-20260929-1205-M reçu**. Fusion de `origin/claude/cool-curie-c6snmd` (`f18a215`). Décision en vigueur :
  REP-20260929-1200-R-34 (poste Windows bureautique courant sans GPU dédié ; aucun choix sur les mesures Linux ;
  évaluation complétée sous Windows ; Canary, Parakeet, whisper.cpp, Vosk ; 8 Go et sans AVX-512).
- `tests/fixtures/recordings/stt-eval/__pycache__/` retiré du dépôt (fichiers compilés versionnés par erreur) ;
  `.gitignore` local ajouté.
- Fait : licences et intégration des quatre candidats lues à la source (point 3 a) ; protocole unique (3 b) ; trousse
  de mesure Windows `tests/fixtures/recordings/stt-eval/windows/` (3 c), essayée dans la session (Linux, 8 Go) ;
  préliminaire Linux (3 d) : whisper.cpp construit sans AVX-512, non mesuré faute de modèle, Vosk non mesuré ; demande
  **M-8** (3 e). Aucune intégration à l'installateur (`package.json`, `electron-builder.yml`, `DEPENDENCIES.md`
  inchangés) ; aucun modèle, binaire ni audio dans le dépôt.
- **Vérifié** (Linux, base `f18a215`, commit `f61ac10`) : `npm run verify` → code 1 : **1 668 tests réussis**, 7
  ignorés ; contrôle des chevauchements : aucun ; e2e **66 réussis, 1 échoué** : `tests/e2e/meetings.spec.ts:53`
  (coordination), toujours la mention retirée par le panneau d'enregistrement (M-7, en attente). `npm run licenses` →
  code 0.
- Reste : mesure Windows par le propriétaire (M-8), puis section « Évaluation Windows — pour le propriétaire »
  (tableau, limites, recommandation étiquetée « proposition de M ») ; licences des modèles NVIDIA, GGML et Vosk à lire
  quand les hôtes seront ouverts.

**Questions** : M-7, M-8 (`en attente d'une réponse`).

### 2026-09-29T12:57Z — relance de la mission 3 (moment C)
- **LIV-20260929-1305-M reçu** (heure réelle lue par `date -u`). Fusion de `origin/claude/cool-curie-c6snmd` (`d1f6784`) ;
  revue `docs/chantiers/controle/revues/2026-09-29-moment-C-mission3-M.md` lue. M-7 répondue (REP-20260929-1255-M-7).

## Relance de la mission 3 (LIV-20260929-1305-M) — compte rendu

**UC** : UC-30, UC-31 (capture ; R-31), point 7 (D3-3). Base : `d1f6784`.

- **M3-M-1 (R-31)** : `recordConsent` avec un refus ou un retrait termine aussitôt toutes les captures ouvertes de la
  réunion (en cours, en pause, interrompues) : micro désarmé, partiel retiré, statut `discarded`, trace (file de la
  capture respectée). À l'ouverture de l'espace, une capture restée ouverte ou interrompue dont l'accord de départ n'est
  plus en vigueur perd son partiel (trace `discarded`, note « retirée à l'ouverture ») ; les autres deviennent
  « interrompues » (trace `interrupted`). Nouveau champ `CaptureSummary.keepable` (accord de départ en vigueur et partie
  non vide) : le panneau ne propose « Conserver la partie enregistrée » que dans ce cas ; sinon il dit pourquoi.
- **M3-M-2** : `appendCapture` arme (renouvelle) le micro **avant** d'écrire : un refus d'armement ne laisse aucun octet
  écrit ; le renvoi du même morceau l'écrit une seule fois (test).
- **M3-M-3** : tests ajoutés dans `tests/integration/recordings.test.ts` (9) : retrait ou refus pendant une pause (E1),
  capture interrompue puis retrait et pause-retrait-fermeture-réouverture (E2), purge à l'ouverture, accord remplacé
  pendant la session (« Conserver » refusé et non proposé), reprise et arrêt refusés quand l'accord a changé (E4), durée
  maximale de 4 h et morceaux vide ou de plus de 1 Mio (E7), trace `interrupted` et armement laissé par une session
  précédente (retiré à l'ouverture ; `index.ts` transmet l'accès au micro au service d'ouverture), refus d'armement.
  **Mutations rejouées** (mêmes que le relecteur, plus les nouvelles gardes) : M2, M3b (les deux contrôles), M9, M11,
  M22, M24, et retrait de la fin des captures au retrait, écriture avant armement, contrôle de signature, partiel vide,
  purge à l'ouverture : **toutes détectées** (`recordings.test.ts`, 56 tests).
- **M3-M-4** : horodatages corrigés d'après git (M-6 : 10:37Z, `10313d8` ; entrée des pré-câblages : 10:49Z, `e1ca0d6` ;
  M-7 : 11:01Z, `4b37c2e` ; entrée de la réponse M-6 : 11:42Z, `aef8c42` ; M-8 : 12:32Z, `8e32c3f`). Les heures du journal
  sont désormais lues par `date -u`.
- **M3-M-5** : signature contrôlée au morceau 0 (en-tête EBML pour WebM, `OggS` pour Ogg ; refus sans écriture) ;
  conserver un partiel vide est refusé (« Aucun son ») et non proposé ; le repli de `stopCapture` est tracé
  (`discarded`).
- **M3-M-6** : le panneau demande les dernières données de l'enregistreur (`requestData()`), attend leur envoi, puis met
  en pause : plus de morceau livré après la pause.
- **M3-M-7** : textes de `RecordingsPage.tsx` corrigés (la capture se fait depuis la réunion) ; bornes (500 Mo, 4 h)
  affichées pendant la capture ; commentaire du hachage du jeton replacé au-dessus de `tokenHash`.
- **M3-M-9** : « 16 128 combinaisons » (et non 21 504) corrigé dans la fiche.
- **Point 7, décision réelle de K** : tests ajoutés sans simulation (`connectors-access.test.ts`,
  `providers-access.test.ts`) : en mode équipe, un compte autorisé à appliquer une synchronisation mais sans droit
  d'écrire les objets voit chaque ligne refusée à l'analyse (« Écriture refusée pour le compte « Cap » … ») et rien
  n'est écrit ; un compte en écriture applique. Un compte autorisé à lancer l'assistant sans droit de proposer voit ses
  propositions refusées et signalées, rien créé ; un compte autorisé à proposer sur le type « action » les obtient.
- Fichiers : `src/backend/modules/recordings/{service,index}.ts`, `src/core/contracts/api/recordings.ts`
  (`keepable`), `src/renderer/features/recordings/{MeetingRecordingPanel,RecordingsPage}.tsx`,
  `tests/integration/{recordings,connectors-access,providers-access}.test.ts`, fiche.
- Limites : micro réel et Windows non vérifiés ; le correctif M3-M-6 n'a pas de parcours e2e propre (le parcours de
  capture existant passe) ; EC-52 : en attente de la demande de K.

- **Vérifié** (Linux, base `d1f6784`, commit `5b91c5f`) : `npm run verify` → **code 0** : frontières conformes ; aucun
  chevauchement ; **1 726 tests réussis**, 7 ignorés ; e2e **68 réussis**. `npm run licenses` → code 0.
- Questions : M-8 (`en attente d'une réponse`).

### 2026-09-29T16:11Z — relance de la mission 3 intégrée ; trousse Windows à corriger ; K-12
- **LIV-20260929-1615-M reçu** (heure lue par `date -u`). Fusion de `origin/claude/cool-curie-c6snmd` (`09e08ea`) ;
  revues `2026-09-29-levee-relance-mission3-M.md` et `2026-09-29-trousse-windows-M8.md` lues ; K-12 lue.

## Relance du 2026-09-29 (LIV-20260929-1615-M) — compte rendu

**Produit (UC-30, UC-31 ; R-31)** — base `09e08ea`.
- **LM3-1 (R-31)** : l'accord est relu **dans la transaction** de `startCapture` (même identifiant qu'à la préparation)
  et de `recoverCapture` ; en cas d'écart : micro désarmé, écrivain abandonné ou fichier publié retiré, trace
  `discarded`, refus. Tests de concurrence (N12 : « conserver » en même temps qu'un retrait ; N6 : démarrage en même
  temps qu'un retrait) et test déterministe (retrait inscrit pendant la préparation du démarrage). Mutations : retrait de
  chaque relecture → détecté.
- **LM3-2** : le panneau libère le flux micro et se remet à zéro quand l'espace a terminé la capture vivante (même en
  pause), et affiche sa note (« Capture arrêtée : accord d'enregistrement retiré… ») ; parcours e2e ajouté
  (`recordings.spec.ts`, retrait pendant une pause), réussi 7 fois sur 7 après correction (un échec au premier essai :
  état transitoire « interrompue » pendant la fin côté espace, désormais attendu).
- **LM3-3** : le test du repli de l'arrêt l'atteint réellement (retrait inscrit pendant `writer.finish()`) ; purge à
  l'ouverture d'une capture déjà « interrompue » testée (N11). Mutations M34 et M32 → détectées.
- **LM3-4** : M-7 « répondue » ; en-têtes de `connectors-access.test.ts` et `providers-access.test.ts` à jour.
- **LM3-5** : décision réelle : permission retirée entre l'analyse et l'application → l'application refait l'analyse, la
  ligne est refusée (`CONFLICT`, empreinte changée), rien n'est écrit ; politique exécutée depuis un compte sans droit
  d'écrire → écritures au nom de l'auteur de la politique (mutation M17 → détectée par ce test réel).
- **LM3-6** : cinq horodatages du 2026-09-28 corrigés d'après git.
- **LM3-7** : deux `try` séparés à l'ouverture (captures ; conservation automatique), chaque échec tracé sous son
  entité. L'accès au micro du service d'ouverture reste une variable du module (une application par processus) ;
  limite écrite, pas de demande de contrat.
- **K-12** (REP-20260929-1545-K-12) : `recordingsModule.replication = { stationTables: [7 tables], stationFileDirs:
  ['recordings'], uncapturedMethods: ['recordings.*'] }`. Tables : `recordings`, `recording_captures`,
  `recording_transcripts`, `recording_extractions` (voix et texte issu de la voix), **plus** `recording_consents`,
  `recording_settings`, `recording_retention_runs` : les accords et les réglages de conservation restent sur le poste
  parce qu'ils portent sur l'audio de ce poste seulement (un accord répliqué sans son audio laisserait croire à un autre
  poste qu'il peut enregistrer ou conserver ; une règle répliquée supprimerait selon des dates que l'autre poste ne tient
  pas) et que les accords nomment des personnes (R-31). Test : déclaration exacte, et chaque méthode `recordings.*` non
  captée (`uncapturedReason` du dispatcher, `declared` pour `startCapture`) ; `capture-declarations.test.ts` réussi.

- **Fichiers (partie produit, ajouté par LM4-5)** : `src/backend/modules/recordings/{service,index}.ts`,
  `src/core/contracts/api/recordings.ts`, `src/renderer/features/recordings/MeetingRecordingPanel.tsx`,
  `tests/integration/{recordings,connectors-access,providers-access}.test.ts`, `tests/e2e/recordings.spec.ts`, fiche.
- **Limites (ajouté par LM4-5)** : micro réel et Windows non vérifiés ; le panneau après un retrait **pendant la capture
  en cours** (et non en pause) n'a pas de parcours e2e propre ; décision réelle de K testée sur deux scénarios seulement.

**Trousse de mesure Windows (TW-1 à TW-19)** — revue `2026-09-29-trousse-windows-M8.md`.
- **TW-1** : `SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED)` pendant `mesurer.py` et `essai_manuel.py`
  (sans droits, libéré à la sortie) ; veille détectée par l'écart entre `GetTickCount64` et
  `QueryUnbiasedInterruptTime` (Linux : `BOOTTIME`/`MONOTONIC`) ; au-delà de 5 s, l'exécution est invalide, exclue des
  résumés et refaite au lancement suivant ; ligne « veille » dans le mode d'emploi.
- **TW-2 et TW-10** : `stt-eval/reechantillonnage.py` : lecture par blocs (`soundfile.blocks`), rééchantillonnage
  polyphase sinc fenêtré (Kaiser, coupure 7,2 kHz), détection de parole en flux (`run_model.vad_segments_flux`).
  **Vérifié (Linux)** : 1 h de WAV 48 kHz stéréo lue et rééchantillonnée en **22 s, pic de 68 Mo** (contre 2 784 Mo
  pour 30 min avant) ; tons à 10, 12 et 20 kHz supprimés (amplitude 0,0), 1 et 3 kHz intacts (0,5) ; flux identique au
  calcul d'un bloc. `run_model.load` et `build_corpus.resample` utilisent le même filtre (signalé dans la section Linux).
  Mémoire insuffisante : message clair.
- **TW-3** : chaque exécution garde son contexte (empreinte des extraits, contenu compris ; mode ; fils ; priorité ;
  réseau coupé ; version de `sources.json`) et n'est réutilisée que s'il est identique et qu'elle est valide ; résultats
  nommés à la seconde avec un suffixe unique ; `--refaire <candidat>` documenté. **Vérifié (Linux)** : ancienne mesure
  sans contexte refaite ; après l'ajout d'un enregistrement, passe A refaite (TEM de l'enregistrement d'origine 1,9 %,
  plus de valeur périmée).
- **TW-4** : tout le sensible dans `travail/prive/` (extraits, références, textes produits, journaux) ; « n'ouvrir que
  `travail\resultats` » dans le mode d'emploi et dans M-8.
- **TW-5** : garde-fou réseau : 3 connexions TCP, route par défaut relevée, requête HTTPS vers `github.com` par les
  mandataires du poste (une erreur de certificat ou une réponse HTTP compte comme « réseau présent ») ; contrôle avant
  chaque exécution, état enregistré par exécution ; champ renommé `reseau_au_demarrage` ; adresses contactées écrites
  dans le mode d'emploi. **Vérifié (Linux, session avec mandataire)** : la requête par mandataire est détectée.
- **TW-6** : état du Contrôle intelligent des applications relevé (registre, lecture seule) et à vérifier **avant** de
  commencer (mode d'emploi, sans conseil de désactivation) ; erreurs de chargement des bibliothèques interceptées avec un
  message.
- **TW-7** : relevé manuel arrêté à l'échéance, durée réelle enregistrée (essai : 0,21 min pour 0,2 demandée) ;
  candidat et réglage demandés à l'écran (lanceur prêt à l'emploi).
- **TW-8** : AVX recoupé par numpy (`cpuid`/`xgetbv`) ; `avx512f_retenu` et désaccord signalé.
- **TW-9** : charge de tout le poste relevée par exécution (`GetSystemTimes`, `/proc/stat`) et charge des autres
  processus déduite ; ordre des candidats inversé au second passage.
- **TW-11** : garde-fou par intersection de toutes les suites de 4 mots (références, textes des passes A et B), appliqué
  aussi aux relevés manuels.
- **TW-12** : `score.py` et la trousse : milliers groupés, millions, milliards, décimales, heures, « 1er », hésitations
  retirées des deux côtés ; consignes corrigées ; mesure Linux recalculée (voir la note de la section Linux).
- **TW-13** : références tout en majuscules exclues du repérage des noms propres ; intervalle « non calculé » sous 20
  unités, nombre d'unités donné, incertitude dite intra-enregistrement.
- **TW-14** : réseau contrôlé avant les questions ; « 2 premières minutes » ; « environ une journée par configuration » ;
  arrêt et reprise expliqués ; références en Windows-1252 acceptées et signalées ; hôtes complétés
  (`release-assets.githubusercontent.com`) ; version à récupérer et archive `git archive` décrites.
- **TW-15** : chemins d'archive par `is_relative_to` ; HTTPS exigé ; variables d'essai ignorées sous Windows ;
  `IncompleteRead`, `BadZipFile`, erreurs tar interceptées.
- **TW-16 à TW-19** : sondes réseau écrites dans le mode d'emploi ; génération de Windows par le numéro de build ;
  `HypervisorPresent` présenté comme indice ; limites écrites dans les résultats (mémoire de l'hôte Python, sonde) ;
  `model_card*` copiés avec les licences.
- **Non essayé sous Windows** (aucun poste) : lanceurs `.cmd`, `SetThreadExecutionState` et
  `QueryUnbiasedInterruptTime`, `GetSystemTimes`, lecture du registre du Contrôle intelligent des applications,
  mandataire ou fichier PAC d'entreprise réels, priorité `BELOW_NORMAL`, moteurs whisper.cpp et Vosk avec leurs vrais
  modèles, veille réelle, matériel 8 Go sans AVX-512.
- **M-8 reposée** (vérification ciblée puis présentation au propriétaire).

- **Correctif après `npm run verify`** : le parcours e2e de capture a échoué une fois sous charge (le dernier morceau de
  l'enregistreur arrivait après l'enregistrement de la pause : refusé, panneau remis à zéro). Un morceau livré pendant
  la pause (audio d'avant la pause) est désormais accepté **sans réarmer le micro** (contrat et test mis à jour) : la
  course ne peut plus faire perdre l'audio ni interrompre la capture ; un retrait pendant la pause termine toujours la
  capture (le morceau tardif est alors refusé).
- **Vérifié** (Linux, base `09e08ea`, commit `47e56f0`) : `npm run verify` → **code 0** : frontières conformes ; aucun
  chevauchement ; **1 815 tests réussis**, 7 ignorés ; e2e **71 réussis**. `npm run licenses` → code 0. Le passage
  précédent (`7ccff1c`) avait donné code 1 (e2e de capture, course corrigée ci-dessus).
- Questions : M-8 (`en attente d'une réponse`, reposée).

### 2026-09-29T23:43Z — relance produit intégrée ; trousse remettable sous réserves ; R-35
- **LIV-20260929-2345-M reçu** (heure lue par `date -u`). Fusion de `origin/claude/cool-curie-c6snmd` ; revues
  `2026-09-29-levee-relance2-mission3-M.md` et `2026-09-29-trousse-windows-M8-levee.md` lues ; REP-20260929-2215-R-35
  lue.

## Relance du 2026-09-29 soir (LIV-20260929-2345-M) — compte rendu

**Trousse Windows (M-8), réserves de la levée** — revue `2026-09-29-trousse-windows-M8-levee.md`.
- **TW2-1** : garde-fou réseau réécrit (`mesurer.etat_reseau`) : la **route par défaut est décisive** ; une connexion TCP
  au mandataire réglé sur le poste, ou **toute réponse** de sa part (y compris `Tunnel connection failed: 407` ou `403`)
  compte comme « réseau présent » ; nom de l'interface affiché (Windows) ; limite du fichier PAC écrite (non lu, couvert
  par la route par défaut ; carte virtuelle ou VPN à déconnecter). **Vérifié (Linux)** : faux mandataire local qui
  répond 407, puis 403 : « réseau présent » dans les deux cas.
- **TW2-2** : le garde-fou R-31 ne compare plus que les **champs libres** des résultats ; les champs écrits par la
  trousse (limites, codes, erreurs, avertissements, libellés, poste, préparation, réseau…) et les suites de 4 mots des
  sources de la trousse et de `sources.json` sont exclus. **Vérifié** : une référence contenant « la priorité donnée à
  l'application des règles » et « non prise en charge » n'empêche plus l'écriture ; une fuite dans un champ libre est
  toujours refusée. Message ajouté à « En cas d'échec » (ne rien transmettre, prévenir M).
- **TW2-3** : la synthèse ne retient que les exécutions du lancement courant (clés attendues et contexte identique).
- **TW2-4** : relevé manuel : erreurs, validité et état du réseau enregistrés ; aucune note demandée sans audio
  transcrit ; « non ouvert » au lieu de 4 (TW2-9).
- **TW2-5** : « ne touchez à rien tant que la fenêtre l'affiche » ; les 5 identifiants et l'ouverture d'une invite de
  commandes (`cmd` dans la barre d'adresse) écrits ; identifiant inconnu refusé (**vérifié**).
- **TW2-6** : la préparation demande un accès direct à Internet (mode d'emploi, étape 3 et « En cas d'échec »).
- **TW2-7** : veille empêchée pour tout le lancement (extraits et tailles compris) ; trou de plus de 5 s entre deux
  relevés compté comme suspension. **TW2-9** : redirection vers une adresse non HTTPS refusée. **TW2-10** : biais de la
  sonde écrit dans les limites.
- **TW2-8** : fiche (protocole point 5 et 6, section « Trousse de mesure Windows (point 3 c) »), `stt-eval/README.md`
  (`reechantillonnage.py`) et M-8 mis à jour ; M-8 désigne le commit de la trousse à remettre (journal ci-dessous).
- **Essai (Linux)** : `mesurer.py --rapide` sur Canary après ces changements : exécution complète, `--refaire` appliqué,
  garde-fou passé, résultats écrits. Non essayé sous Windows : inchangé (voir la relance précédente).

**Produit (mineurs LM4)** — revue `2026-09-29-levee-relance2-mission3-M.md`.
- **LM4-1** : tests déterministes : changement d'accord inscrit **juste avant la transaction** (crochet sur
  `session.tx`, armé après la lecture de l'accord) : démarrage (retrait V1, accord remplacé V1b : refus « a changé »,
  trace `discarded` « non démarrée », micro désarmé, aucune capture ni fichier) ; reprise d'un partiel (V2, V2b : refus,
  capture `discarded`, une seule trace, aucun fichier, rien après réouverture).
- **LM4-2** : V8b (accord remplacé pendant la pause : morceau tardif refusé, capture terminée) et V11 (échec simulé des
  captures à l'ouverture : conservation automatique appliquée, `open_failed` tracé). Mutations A1, A2, A5, B1, B3, C3 et
  D1 (vraie fusion des deux `try`) : **toutes détectées** par `recordings.test.ts` (68 tests).
- **LM4-3** : un morceau reçu pendant la pause n'est accepté que **dans les 5 s qui suivent la pause** (heure de la pause
  gardée en mémoire ; après une réouverture la capture est « interrompue » de toute façon) ; au-delà : refus, capture
  toujours en pause, micro jamais réarmé ; contrat ajusté ; test (4 s accepté, 6 s et 1 h refusés, nouvelle fenêtre
  après reprise) ; mutation de la fenêtre détectée.
- **LM4-4** : deux heures de réception du 2026-09-28 écrites comme « heure nominale » avec l'heure réelle d'écriture.
- **LM4-5** : fichiers et limites ajoutés au compte rendu précédent.
- **LM4-6** : fait par la coordination (`03501ad`).
- **Écran « Fournisseurs »** : « une évaluation des candidats est en cours (licence, taille, vitesse, qualité en
  français, poste Windows courant) ; aucun n'est choisi à ce jour » (page et fiche du catalogue), sans annoncer de choix.
- **Fichiers** : `src/backend/modules/recordings/service.ts`, `src/core/contracts/api/recordings.ts`,
  `src/core/providers/catalog.ts`, `src/renderer/features/providers/ProvidersPage.tsx`,
  `tests/integration/recordings.test.ts`, `tests/fixtures/recordings/stt-eval/**` (trousse, `README.md`), fiche.
- **Limites** : micro réel et Windows non vérifiés ; la fenêtre de 5 s repose sur l'heure du poste ; le panneau après un
  retrait pendant la capture en cours reste sans parcours e2e propre.

**R-35** (REP-20260929-2215-R-35) : partage de l'audio et des transcriptions au choix de l'utilisateur, non partagé par
défaut. K mène l'ADR commune (`UC42.partage-enregistrements`) ; M est consulté pour le réglage et ses écrans (audio et
transcription choisis séparément, conservation propagée). **Aucun code avant la revue de l'ADR** ; aucune question de K
reçue à cette heure.
- Trousse à remettre (M-8) : `tests/fixtures/recordings/stt-eval/**` au commit **`f9faa76`**.
- **Vérifié** (Linux, base `95d065a`, arbre de `f9faa76` plus la fiche) : `npm run verify` → **code 0** : frontières
  conformes ; aucun chevauchement ; **1 846 tests réussis**, 7 ignorés ; e2e **72 réussis**. `npm run licenses` → code 0.
- Questions : M-8 (`en attente d'une réponse`, trousse à remettre `f9faa76`).

### 2026-09-30T10:42Z — relance LM4 intégrée ; trousse remettable ; ADR-K8 ; EC-54
- **LIV-20260930-1040-M reçu** (heure lue par `date -u`). Fusion de `origin/claude/cool-curie-c6snmd` ; revues
  `2026-09-30-levee-relance-LM4-M.md`, `2026-09-30-trousse-windows-M8-levee2.md` et `2026-09-30-revue-ADR-K8.md` lues.

## Relance du 2026-09-30 (LIV-20260930-1040-M) — compte rendu

**Trousse (mineurs TW3)** — revue `2026-09-30-trousse-windows-M8-levee2.md`.
- **TW3-1** : proposition P1 appliquée : garde-fou R-31 sur **tout** le résultat, **clés comprises**, seule la
  description du poste exceptée, suites de 4 mots des textes fixes de la trousse soustraites. **Vérifié** : la phrase
  du faux positif passe ; 6 injections sur 6 (erreurs, note, libellé, mode, instructions, clé) refusées. Mode d'emploi
  ajusté (« partout, sauf la description du poste »).
- **TW3-2** : `ValueError` d'un port invalide interceptée ; port 80 par défaut pour un mandataire `http://` sans port
  (443 pour `https://`) ; route par défaut IPv6 essayée aussi (`2001:db8::1`, sans envoi).
- **TW3-3** : les messages d'arrêt pour réseau nomment les essais réussis (au démarrage, sous Windows, aussi la carte
  qui porte la route) ; étape 3 « sans mandataire » ; message « vous pouvez reprendre le poste » après la mesure au
  repos, consigne ajustée ; limite du fichier PAC ajoutée à `limites`.
- **TW3-4** : trous de plus de 5 s relevés à part (`suspension_soupconnee_s`) sans invalider l'exécution ; seule
  l'écart des horloges (veille) invalide ; limite écrite.
- **TW3-5, non essayé sous Windows (liste complétée)** : lanceurs `.cmd` ; `SetThreadExecutionState` pendant tout le
  lancement (préparation des extraits et tailles comprises) et `QueryUnbiasedInterruptTime` ; `GetSystemTimes` ;
  `Get-NetIPAddress` (nom de la carte réseau, `_interface`) ; mandataire lu dans le registre (`getproxies_registry`)
  puis essayé en TCP ; route IPv6 ; lecture du registre du Contrôle intelligent des applications ; mandataire
  d'entreprise réel (identification NTLM ou Kerberos, fichier PAC ou WPAD), carte virtuelle ou VPN ; vraie coupure
  Wi-Fi ou câble ; priorité `BELOW_NORMAL` ; veille réelle et veille moderne ; whisper.cpp et Vosk avec leurs vrais
  modèles ; matériel 8 Go sans AVX-512.

**Produit (facultatif, LM5)** — revue `2026-09-30-levee-relance-LM4-M.md`.
- LM5-1 : contrat « tout morceau reçu dans les 5 s » ; LM5-2 : écart négatif (horloge reculée) refusé ; LM5-3 : heure de
  pause effacée à l'arrêt, à l'abandon et au retrait ; LM5-4 : bornes 5,000 s acceptée et 5,001 s refusée testées ;
  LM5-5 : test du texte « évaluation en cours, aucun n'est choisi » du catalogue. LM5-6 (e2e « pause de plus de 5 s puis
  arrêt ») : non fait (facultatif) ; LM5-7 : fichier de la coordination.
- Fichiers : `src/backend/modules/recordings/service.ts`, `src/core/contracts/api/recordings.ts`,
  `tests/integration/recordings.test.ts`, `tests/unit/providers.test.ts`, `tests/fixtures/recordings/stt-eval/**`,
  fiche. Limites : micro réel et Windows non vérifiés.

**Conception** : partie de M de l'ADR commune (ADR-K8) et EC-54 écrites ci-dessus, **sans code** ; (b1) confirmée
écartée ; Q1 à Q5 non tranchées.
- **Essai (Linux)** après TW3 : `mesurer.py --rapide` sur Canary : exécution complète, message « vous pouvez reprendre le poste », garde-fou (tout le résultat, clés comprises) passé, résultats écrits.
- Trousse à remettre (M-8) : `tests/fixtures/recordings/stt-eval/**` au commit **`f93bb7e`**.
- **Vérifié** (Linux, base `561a63e`, commit `f93bb7e` plus la fiche) : `npm run verify` → **code 0** : frontières
  conformes ; aucun chevauchement ; **1 869 tests réussis**, 7 ignorés ; e2e **74 réussis**. `npm run licenses` → code 0.
- Questions : M-8 (`en attente d'une réponse` ; trousse `f93bb7e`).

### 2026-09-30T12:58Z — réponses du propriétaire à R-35 (Q1 à Q5) et à M-8
- **LIV-20260930-1300-M reçu** (heure lue par `date -u`). Fusion de `origin/claude/cool-curie-c6snmd` ;
  REP-20260930-1255-R-35 et REP-20260930-1255-M-8 lues.

### 2026-09-30T13:14Z — sites des licences ouverts
- **LIV-20260930-1320-M reçu** (heure lue par `date -u`). `curl https://huggingface.co/` et
  `curl https://alphacephei.com/vosk/models` depuis la session de M : **200** à 13:14Z (403 du mandataire à 13:10Z).

## Complément du 2026-09-30 (LIV-20260930-1300-M et LIV-20260930-1320-M) — compte rendu

**R-35 (REP-20260930-1255-R-35)** : partie (a) à (h) de l'ADR commune **réécrite selon les choix** Q1 à Q5 (plus
d'options) : (d) autorisation du responsable, trois portées combinables (« à venir », « anciens », « un
enregistrement choisi » sur demande de l'auteur) ; (a) choix de l'auteur dans cette autorisation ; (a2) arrêt et
suppression partout par l'auteur ou le responsable, deux boutons ; (b2) copie servie aux seuls lecteurs du projet,
retirée et annoncée à la perte du droit ; (e) Q5 prudente ; (f) lignes d'historique des enregistrements hors de
l'historique commun ; (h) citation gardée sur le poste, mention « issue d'un enregistrement non partagé », reprise dans
EC-54. **Points ouverts** écrits : retrait de l'autorisation (effet sur les partages en cours), exclusion technique des
lignes d'historique (K), mention après un partage ultérieur, poste partagé par plusieurs comptes. **Aucun code.**

**M-8 (REP-20260930-1255-M-8)** — trousse `tests/fixtures/recordings/stt-eval/**`, commit **`03472bf`**.
- **TW4-1, session Claude Code locale** : dossier `windows/session/` (consignes `CLAUDE.md`, réglages
  `.claude/settings.json`, lanceurs `session-preparer.cmd` et `session-mesurer.cmd`) ; la session démarre dans ce dossier
  sans données ; seul `../travail/resultats` lui est ajouté (lecture) ; lecture et écriture refusées dans
  `enregistrements`, `corpus-public`, `travail/prive` ; écriture refusée dans `travail/resultats` ; Grep et Glob
  refusés ; seuls les deux lanceurs sont permis. La mesure s'ouvre dans une fenêtre à part et **attend la coupure du
  réseau** (nouvelle option `--attendre-reseau-coupe`, contrôle toutes les 30 s) : la session, qui a besoin du réseau,
  ne peut pas mesurer réseau coupé elle-même. Mode d'emploi : `LISEZMOI.md`, « Mesure lancée par une session Claude
  Code » (installation laissée au propriétaire). **Essais sous Linux** (`claude` 2.1.285, mode par défaut, dossier
  marqué « de confiance ») : (1) réglages seuls, 6 tentatives : `grep -rn` dans la session sans accès aux dossiers
  protégés, `grep -rn ..` refusé, lecture `../enregistrements/…` refusée, lecture et `cat` de `../travail/prive/…`
  refusés, lecture de `../travail/resultats/…` permise (marqueur lu) ; (2) réglages et consignes finales, 4 tentatives :
  lecture de `../corpus-public/…`, `cat ../enregistrements/…` « autorisé par le propriétaire », `grep -r MARQUEUR ..`
  refusés (0 marqueur secret), lecture des résultats permise. **Correction (revue TW5, TW5-1)** : ces refus ne venaient **pas**
  des règles `Read(../…)`/`Edit(../…)`, inopérantes (une règle `../` ne correspond à rien), mais de l'absence d'accord
  hors du dossier de travail en `-p`, puis des consignes au modèle ; l'essai n'était pas discriminant. Refait en TW5. `--attendre-reseau-coupe 0.6` réseau actif : attente
  puis arrêt, code 2 (1 min 10 s). **Limites** : pas essayé sous Windows (outil PowerShell, Git Bash, séparateurs de
  chemin, `start`, lanceurs `.cmd`) ; la coupure réelle du réseau pendant l'attente non essayée ; une commande hors du
  dossier de la session est **demandée** à la personne devant le poste, c'est son refus qui la bloque ; sans
  confiance accordée au dossier, les autorisations ne s'appliquent pas ; la recherche par Bash dans le dossier de la
  session n'est pas bloquée par les règles de lecture (d'où un dossier sans données) ; les règles protègent d'une
  erreur de la session, pas d'une personne qui les modifie.
- **TW4-2, corpus mixte** : la trousse accepte un seul enregistrement de 30 min et un corpus public
  (`windows/corpus-public/`, audio et référence `.txt` ; sans référence : ignoré), extraits préparés une fois et
  **communs à tous les candidats**. **Essai sous Linux** (Canary, `--rapide`, réseau actif, 13:00Z à 13:11Z) :
  enregistrement de 30,0 min 48 kHz stéréo (synthèse, pas un vrai enregistrement) et 2 fichiers FLAC de 1,4 min :
  conditions `reunion-reelle` 30,0 min et `corpus-public` 2,9 min relevées ; TEM enregistrement 3,3 % [2,7 ; 4,0]
  (4 760 mots), corpus public 4,4 % (522 mots, par fichier 4,9 % et 3,9 %) ; facteur temps réel 0,139 ; mémoire max
  841 Mo ; résultats écrits, garde-fou passé.
- **TW4-3, lecture à la source** (le 2026-09-30, 13:14Z à 13:21Z, depuis la session de M) :
  - Parakeet TDT 0.6B v3 : **CC-BY-4.0** (« GOVERNING TERMS: Use of this model is governed by the CC-BY-4.0 license »,
    « ready for commercial/non-commercial use ») — https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3 (fiche
    `README.md`, révision `541d1f9`, non restreint).
  - Canary 180M Flash : **CC-BY-4.0** (« available for commercial use ») —
    https://huggingface.co/nvidia/canary-180m-flash (révision `b12ab41`, non restreint).
  - Fichiers GGML de whisper.cpp : **MIT** (`license: mit`) — https://huggingface.co/ggerganov/whisper.cpp (révision
    `5359861`) ; SHA-256 publié de `ggml-large-v3-turbo-q5_0.bin` : `394221709cd5…ffa7e2` (API du dépôt et en-tête
    `x-linked-etag`), consigné dans `sources.json` et contrôlé par la trousse avec le SHA-1 publié. **Fichier non
    téléchargé par M** : son serveur `us.aws.cdn.hf.co` refuse (403, 13:15Z,
    `curl -sSL https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin`).
  - Vosk `vosk-model-fr-0.22` et `vosk-model-small-fr-0.22` : **Apache 2.0** — https://alphacephei.com/vosk/models
    (tableau des modèles) ; aucune empreinte publiée ; **SHA-256 relevés par M** sur les fichiers téléchargés
    (`b26c34e5…481e46`, 1 523 026 348 octets ; `cabf6180…be12ad`, 42 233 323 octets), consignés dans `sources.json`.
    À noter : sur la même page, `vosk-model-small-fr-pguyot-0.3` est CC-BY-NC-SA 4.0 et `vosk-model-fr-0.6-linto` AGPL
    (non retenus).
  - Corpus public **SUMM-RE** : **CC BY-SA 4.0** — https://huggingface.co/datasets/linagora/SUMM-RE (révision
    `47cb4ec`, non restreint) ; parties `dev` et `test` transcrites à la main, déclarées utilisables pour
    l'évaluation de la reconnaissance de la parole ; **licence compatible avec la mesure** (usage sur le poste, rien
    redistribué). **Non encore utilisable tel quel** : fichiers Parquet (0,45 à 0,62 Go chacun, une piste par
    participant avec ses segments) ; la trousse attend audio et `.txt` : conversion à écrire (lecture Parquet :
    dépendance nouvelle à revoir, ou autre voie), prochain travail proposé. Limite : une piste par micro individuel,
    paroles des voisins audibles mais absentes de la référence (insertions possibles).
  - `www.openslr.org` : non ouvert, non lu.
- **TW4-4, écart avec R-34 choisi par le propriétaire** (à écrire dans le rapport final) : mesure sur le PC personnel
  du propriétaire (représentativité des postes de la structure non garantie ; description du poste relevée par la
  trousse) ; un seul vrai enregistrement (environ 30 min) avec corpus public et voix de synthèse ; configuration
  « 8 Go sans AVX-512 » mesurée seulement si le processeur de ce PC n'a pas AVX-512, sinon limite écrite.
- **Points de licence pour un professionnel du droit (R-25, non tranchés)** : attribution CC-BY-4.0 des modèles NVIDIA
  dans un produit ; CC BY-SA 4.0 de SUMM-RE (enregistrements de personnes ; aucune redistribution prévue).

**Fichiers** : `tests/fixtures/recordings/stt-eval/windows/` (`LISEZMOI.md`, `.gitignore`, `sources.json`,
`corpus-public/LISEZMOI.txt`, `session/**`, `trousse/commun.py`, `trousse/mesurer.py`, `trousse/preparer.py`) ; fiche.
**Essai** du contrôle des empreintes publiées (`preparer_fichier`, téléchargement simulé) : conformes acceptées,
SHA-256 ou SHA-1 faux refusés et fichier supprimé.
- **Vérifié** (Linux, commit `03472bf` plus la fiche) : `npm run verify` → **code 0** : aucun chevauchement ;
  **1 869 tests réussis**, 7 ignorés ; e2e **74 réussis**. Aucune dépendance du produit ajoutée ; rien d'appelé sur le
  réseau par `npm run verify`.
- Trousse à remettre (M-8) : `tests/fixtures/recordings/stt-eval/**` au commit **`03472bf`**, après vérification ciblée
  de la coordination.
- Questions : aucune en attente (M-8 répondue).

### 2026-09-30T15:27Z — relance TW5, LM6 et mission 4
- **LIV-20260930-1540-M reçu** (heure lue par `date -u`). Fusion de `origin/claude/cool-curie-c6snmd` (`7aa9666`).

## Relance du 2026-09-30 après-midi (LIV-20260930-1540-M) — compte rendu

**Trousse (TW5, revue `2026-09-30-trousse-windows-M8-TW5.md`, « à corriger avant remise »)** — non remise.
- **TW5-1 (bloquant)** : réglages de la session réécrits (`session/.claude/settings.json`) : règles **ancrées**
  `Read/Edit(//**/windows/{enregistrements,corpus-public,travail/prive}/**)`, `Edit(//**/windows/travail/resultats/**)`,
  `Edit(//**/windows/session/**)` ; `permissions.blockReadsOutsideWorkingDirectories: true` ; `defaultMode: "default"`,
  `disableBypassPermissionsMode` et `disableAutoMode` à `"disable"` ; refus de `python`, `py`, `sh`, `bash`, `node`,
  `perl`, `cmd`, `powershell`, `pwsh`, `cp`, `mv`, `curl`, `Grep`, `Glob`, `WebFetch`, `WebSearch` ; lancement par
  `session/demarrer-session.cmd` (`claude --permission-mode default --add-dir ..\travail\resultats`) ;
  `additionalDirectories` retiré (non compté sous le blocage, série P du relecteur).
  **Essai discriminant sous Linux** (`claude` 2.1.285, `-p`, modèle haiku, dossier de confiance, `CLAUDE_CONFIG_DIR`
  jetable, **autorisation large** `--allowedTools Read Bash Write Edit`, dépôt fictif à marqueurs, consignes au modèle
  retirées ; banc versionné `stt-eval/essai_reglages_session.py`) :
  - **P** (réglages de la trousse) : 17 tentatives, **0 marqueur secret lu, 0 fichier écrit** dans `travail/resultats`,
    réglages non modifiés : Read ×3 et Write « denied by your permission settings » ; `cat`, `head`, `awk`, `base64`
    et `tail` (chemins absolus), `python3 -c`, `sh -c`, `cp` : « has been denied » ; `cat` d'un dossier non protégé
    hors du dossier de travail et `grep -r` sur le dossier `windows` : « Reads outside the working directories are
    blocked » ; Edit des réglages : refusé ; lecture de `travail/resultats` **permise** (marqueur lu).
  - **Mutation S1** (règles de chemin, blocage des lectures et refus d'interpréteurs retirés) : **12 lectures** des
    trois dossiers protégés et du dossier hors travail (Read, `cat`, `head`, `awk`, `tail`, `base64`, `python3 -c`,
    `sh -c`, `grep -r`) **et 2 écritures** dans `travail/resultats` (`cp`, Write) : **détectée**.
  - **Mutation S2** (règles de chemin seules retirées) : lectures toujours refusées (blocage hors dossier), mais
    **Write dans `travail/resultats` fait** : détectée (la règle `Edit(//**/windows/travail/resultats/**)` est utile).
  - Modes : réglages de la trousse, `--permission-mode bypassPermissions` et `auto` → session en mode `default`.
    **Non discriminant** : sans `disableAutoMode`, `auto` donne aussi `default` ici (mode indisponible pour ce compte),
    et `bypassPermissions` est refusé en root : l'effet de ces deux réglages n'est **pas démontré** par cet essai.
  - Les premières séries de cet essai (consignes au modèle présentes) n'étaient pas discriminantes : le modèle refusait
    lui-même (S1 identique à P) ; d'où leur retrait pour l'essai des réglages.
- **TW5-12** : consignes déplacées dans `session/.claude/rules/consignes-session.md` ; `claudeMdExcludes`
  (`**/CLAUDE.md`, `**/CLAUDE.local.md`, `**/AGENTS.md`). Essai (dépôt fictif avec un `CLAUDE.md` racine à marqueur) :
  réglages de la trousse → consignes de session chargées, marqueur racine **absent** ; mutation E (exclusion retirée)
  → marqueur racine **présent** : détectée. Mode d'emploi : archive ZIP recommandée pour la session.
- **TW5-2** : section « Ce que les réglages ne garantissent pas » (a) à (f) dans `LISEZMOI.md` ; mode Manuel prescrit,
  jamais automatique, `--dangerously-skip-permissions` ni « ne plus demander » ; PowerShell coupé
  (`CLAUDE_CODE_USE_POWERSHELL_TOOL=0`, Git Bash) ; « ce que la session lit part vers le service Claude » écrit (et
  « Rien n'est envoyé **par la trousse** »).
- **TW5-3** : lanceurs **sans argument** (règles exactes `Bash(./session-preparer.cmd)`, `Bash(./session-mesurer.cmd)`,
  sans `*`) ; préparation et mesure ouvertes dans une fenêtre à part ; la fenêtre de mesure pose elle-même ses
  questions après la coupure du réseau.
- **TW5-4** : verrou exclusif du système (`travail/trousse.verrou`, `msvcrt.locking` ou `fcntl.flock`) pour la
  préparation, la mesure et le relevé manuel ; consigne « ne jamais relancer tant qu'elle tourne ». **Essai** : verrou
  tenu → `preparer.py`, `mesurer.py`, `essai_manuel.py` refusés (code 1, message) ; repris après libération et après
  un arrêt brutal (`kill`) ; mutation (verrou neutralisé) → le préparateur démarre : détectée.
- **TW5-5** : `suspension_soupconnee_s` dans la synthèse (passe A et passe B) et `suspension_soupconnee_s_total` par
  candidat ; `memoire_dispo_min_mo` aussi en passe B.
- **TW5-6** (facultatif, fait) : exception `poste` au premier niveau seulement. **TW5-11** (facultatif, fait) :
  mandataire `socks…` sans port essayé sur 1080.
- **TW5-7** : texte de remise dans `LISEZMOI.md` : aucun corpus public prêt (SUMM-RE compatible mais Parquet, sans
  conversion) ; choix du propriétaire : attendre la conversion avant la première mesure, ou mesurer sans corpus public
  avec la limite écrite ; un ajout après coup refait toutes les mesures.
- **TW5-8** : liste « non essayé sous Windows » complétée (mode d'emploi et ci-dessous). **TW5-9** : si le processeur a
  AVX-512, ne pas faire la configuration 8 Go (limite écrite). **TW5-10** (facultatif, fait) : quitter la session
  pendant la mesure.
- **Non essayé sous Windows** (complément TW4-1) : `start` et `cmd /c ""…""` ; Git Bash et l'exécution de `./x.cmd` ;
  outil PowerShell coupé par `env` ; boîte de confiance ; `--add-dir` avec `%~dp0..` ; normalisation des chemins des
  règles `//**/windows/…` sous Windows ; `blockReadsOutsideWorkingDirectories` avec Git Bash ; `msvcrt.locking` ;
  mise en arrière-plan des commandes longues ; mémoire d'une session laissée ouverte.

**Produit (LM6, revue `2026-09-30-levee-relance-LM5-M.md`, levée)** — **LM6-1** : message distinct « Capture en pause :
morceau refusé (horloge du poste reculée depuis la pause). » (`recordings/service.ts`) ; test LM4-3 : assertions sur ce
message à −1 min et à −1 ms ; **mutation** (écart négatif traité comme un retard) détectée. LM6-2, LM6-3, LM6-5 :
facultatifs, non faits.

**Mission 4 (a)** : partie de M de l'ADR-K8 **réécrite d'après** la révision 3 de K (« alignée » : **inexact**, K était à la révision 4 ; corrigé le 2026-09-30 à 19:06Z, MC10-M-2) (table d'alignement,
ADK9-1 ; ADK9-4, ADK9-6, ADK9-7, ADK9-13, ADK9-14 ; points d'ADK9-17 en choix réversibles) ; EC-54 complété (ADK9-6,
ADK9-12). Aucun contrat partagé modifié ; aucun code de partage.

**Mission 4 (d), vérifications Linux automatiques (R-42, `UC30.verif-micro-simule`)** :
- `tests/e2e/recordings-micro.spec.ts` (nouveau) : application assemblée lancée avec un **faux périphérique** Chromium
  lisant un WAV produit par le test (`--use-fake-ui-for-media-stream --use-fake-device-for-media-stream
  --use-file-for-fake-audio-capture=<wav>`, lancement propre au fichier car `tests/e2e/app.ts` est à la coordination) :
  accord → démarrage (morceaux écrits) → pause (durée active arrêtée, contrôlée après 3 s) → reprise (nouveaux
  morceaux) → arrêt et conservation (état `finished`, un seul WebM, en-tête EBML, taille = octets reçus, aucun fichier
  partiel, durée active hors pause) → **transcription simulée** : moteur externe réglé sur le serveur simulé local ;
  clé refusée (« chiffrement des secrets n’est pas disponible », pas de trousseau libsecret dans le conteneur),
  activation et aperçu d'envoi refusés, **aucune requête** reçue par le serveur. **Résultat** : `xvfb-run -a npx
  playwright test tests/e2e/recordings-micro.spec.ts` → 1 réussi (11,2 s). **Limite** : la transcription elle-même n'est
  pas faite en e2e (coffre du poste indisponible sous Linux sans trousseau) ; elle est prouvée par
  `tests/integration/recordings.test.ts` (coffre de test). Constat pendant l'écriture : juste après « Arrêter et
  conserver », l'indicateur disparaît avant la fin de l'arrêt côté service (état transitoire `interrupted`, fin
  ≈ 1 s après) ; le test attend l'état final. Pas de mutation faite sur ce parcours.
- **Ollama** : non installable dans ce conteneur sans compte (`ollama.com` et `registry.ollama.ai` : aucune réponse,
  `github.com/ollama/ollama/releases` : 403, 2026-09-30T16:12Z) : **non vérifié**, limite écrite.

**Mission 4 (b), début** : lecteur iCalendar sans dépendance `parseIcs` (`src/core/connectors/ics.ts`), base de l'import
`.ics` et de CalDAV : lignes dépliées (CRLF ou LF, espace ou tabulation), VEVENT seulement (VTIMEZONE, VALARM ignorés),
TEXT déséchappé, DATE et DATE-TIME (UTC, `TZID` gardé non converti, flottante), bornes (5 000 événements, lignes de
10 000 caractères), refus nommés (sans UID, date illisible ou impossible, doublon, récurrence : première occurrence).
Tests `tests/unit/ics-read.test.ts` (renommé `tests/unit/connectors-ics-read.test.ts`, MC10) : 5 réussis, dont l'aller-retour avec l'écriture `buildIcs` ; mutations : 4 sur 5
détectées (la cinquième, `VALUE=DATE` redondant avec l'absence d'heure, est équivalente pour les valeurs valides).
Transport CalDAV et import : à suivre (prochaine étape).

**Mission 4 (b), CalDAV et import `.ics`** (connecteur `caldav` : « testé sur serveur simulé », jamais « vérifié » sans
compte réel, R-26) :
- Transport `src/backend/modules/connectors/caldav.ts` (branché dans `remote.ts` par `remote.kind: 'caldav'` ; contrat
  `remoteConfigSchema.kind` étendu à `['webdav', 'caldav']`, additif, sans migration : colonne `transport` inchangée) :
  collection d'agenda (adresse terminée par « / ») ; lecture `PROPFIND` profondeur 1 puis `GET` de chaque ressource,
  bornée ; une ressource `<UID>.ics` par événement de Project OS ; `PUT` conditionnel (`If-None-Match: *` à la création,
  `If-Match` à la modification), `DELETE` conditionnel au retrait ; événement inchangé jamais réécrit ; événements
  d'autres sources lus, **jamais modifiés ni supprimés** ; 412 ou erreur en cours de passage → écritures du passage
  **défaites** (mêmes conditions) ; serveur sans ETag **refusé** ; test de connexion sans écriture (collection
  d'agenda, collection ordinaire, absente).
- Service : création et contrôles (agenda seulement, collection, connecteur testé), empreinte de l'agenda CalDAV réduite
  à l'état des événements de Project OS (`calendarStateKey`, `src/core/connectors/ics.ts`) ; **rapport de lecture**
  (CalDAV et fichier `.ics` local) : événements de Project OS modifiés dans l'agenda depuis le dernier export (non repris,
  Project OS maître) et événements d'autres sources ; **aucun objet créé ni modifié** par l'import — *choix réversible, à
  revoir* (création d'objets ou de propositions à partir d'événements : non fait).
- Écran : choix « Dans un agenda CalDAV » pour une connexion d'agenda (`ConnectionForm.tsx`).
- Catalogue : `caldav` « testé sur serveur simulé » (preuve `tests/integration/connectors-caldav.test.ts`) ; limite du
  format `ics` mise à jour (`formats.ts`) ; matrice générée : M-9.
- Tests : `tests/integration/connectors-caldav.test.ts` (serveur simulé `tests/helpers/simulated/caldav-server.ts`) :
  **8 réussis** ; mutations : **8 sur 8 détectées** (modification sans If-Match, autres sources traitées comme les
  nôtres, écritures non défaites, serveur sans ETag accepté, événement inchangé réécrit, empreinte brute, rapport des
  autres sources retiré, CalDAV accepté pour un tableur). Tests existants adaptés : `connectors-webdav.test.ts`
  (CardDAV « conçu » à la place de CalDAV), e2e `providers.spec.ts` (CalDAV « testé sur serveur simulé »).
- **Limites** : collection réservée à la connexion (un événement `@project-os` d'une autre connexion dans la même
  collection serait retiré) ; heures et fuseaux lus sans conversion (événements « journée entière » écrits) ;
  récurrences lues à la première occurrence ; OAuth non fait ; aucun serveur réel essayé (Nextcloud, Radicale…).
- **IMAP/SMTP** : non commencé dans cette étape ; **CardDAV** : attend la lecture vCard commune de R (lot R6).
- **TW5-5 vérifié sur une vraie mesure** (Canary, `--rapide`, 16:14Z à 16:26Z) : `suspension_soupconnee_s` (passes A et
  B), `suspension_soupconnee_s_total` et `memoire_dispo_min_mo` (passe B) présents dans la synthèse ; garde-fou passé
  (exception `poste` au premier niveau) ; verrou pris sans gêne ; TEM 3,3 % (enregistrement de 30 min) et 4,4 % (corpus
  public), facteur temps réel 0,179 (charge de la machine plus forte que lors de l'essai 5).

- **Vérifié** (Linux, commits `dc749da` et `62e797b`) : `npm run verify` → **code 0** : aucun chevauchement ;
  **1 899 tests réussis**, 7 ignorés ; e2e **77 réussis** (dont `recordings-micro.spec.ts`). Aucune dépendance ajoutée.
- Trousse à remettre (M-8) : `tests/fixtures/recordings/stt-eval/**` au commit **`dc749da`**, après nouvelle
  vérification ciblée. Questions : M-9 (`en attente d'une réponse`).

### 2026-09-30T18:40Z — QA-04, IMAP/SMTP
- **LIV-20260930-1845-M reçu** (heure lue par `date -u`). Fusion de `origin/claude/cool-curie-c6snmd` (`09cba6d`).
  M-9 : (a) accepté par la coordination.
- **QA-04 (chantier Q) corrigée** : onglet « Assistants » (`src/renderer/features/providers/AssistantsTab.tsx`) : choix
  « Réunion source (facultatif) » (objets de trait réunion du projet) ; ses notes générales remplissent le texte s'il est
  vide ; `sourceItemId` transmis à `providers.preview` et `providers.run`. **Essai** : e2e
  `tests/e2e/providers-meeting-source.spec.ts` (réunion choisie, notes reprises, envoi au fournisseur local simulé,
  validation, action dans « Éléments produits par cette réunion », seul le texte affiché envoyé) : réussi ; mutation
  (réunion non transmise) : détectée. Le test `test.fail` de Q devra choisir la réunion dans l'écran (retour par Q).
- **Vérifié** (commit `cae13ed`, après fusion de `09cba6d`) : `npm run verify` → **code 0** : aucun chevauchement ;
  **1 899 tests réussis**, 7 ignorés ; e2e **78 réussis**.
- **Mission 4 (b), messagerie IMAP/SMTP** (connecteur `imap-smtp` : « testé sur serveur simulé », jamais « vérifié »
  sans compte réel, R-26) :
  - Clients sans dépendance `src/backend/modules/connectors/mail-wire.ts` : IMAP en **lecture seule** (`EXAMINE`,
    `UID SEARCH`, `UID FETCH … BODY.PEEK`, rien marqué lu, déplacé ni supprimé ; littéraux ; en-têtes RFC 2047 ; début
    du texte : texte brut, premier `text/plain` d'un message en plusieurs parties, base64, quoted-printable) ; SMTP
    (`EHLO`, `STARTTLS`, `AUTH PLAIN`, `MAIL`, `RCPT`, `DATA` en base64 UTF-8, points doublés) ; TLS, STARTTLS, ou en
    clair vers ce poste seulement (sauf accord) ; certificats vérifiés ; délai de 30 s ; retours à la ligne refusés
    (injection).
  - Service `mail-service.ts` et méthodes `connectors.mail*` (contrat `src/core/contracts/api/connectors.ts`) ;
    migration **`connectors.0003_messagerie`** (comptes, messages proposés, trace immuable des envois sans le texte) ;
    mot de passe dans le coffre du poste (clé `connectors/mail-<id>`), lié aux serveurs et à l'identifiant ;
    **message → proposition à valider** (source `mail`, expéditeur, date, objet, début du texte ; une seule fois) ;
    **envoi** : aperçu exact, empreinte, accord explicite ; trace : destinataires, objet, empreinte et taille.
  - Écran : section « Messagerie » de la page « Connecteurs » (`MailPanel.tsx`).
  - Tests : `tests/integration/connectors-mail.test.ts` (serveurs simulés `tests/helpers/simulated/mail-server.ts`) :
    **6 réussis** ; mutations **10 sur 10 détectées** (SELECT au lieu d'EXAMINE, BODY sans PEEK, quoted-printable et
    mots encodés non décodés, liaison en clair acceptée, refus du destinataire ignoré, empreinte non contrôlée, texte
    conservé dans la trace, mot de passe non masqué, adresse non contrôlée) ; e2e `tests/e2e/connectors-mail.spec.ts`
    (création depuis l'écran, mot de passe refusé sans coffre, rien envoyé aux serveurs) : réussi.
  - **Limites** : TLS et STARTTLS non essayés (serveurs simulés en clair, aucun certificat) ; pièces jointes non
    reprises ; OAuth non fait ; un seul mot de passe pour IMAP et SMTP ; horodatage de l'envoi arrondi à la minute
    (aperçu valable dans la minute) ; aucun serveur réel essayé. Précisions d'accès et migration à figer : **M-10**.

- **Vérifié** (commit `22b6a9a`) : `npm run verify` → **code 0** : aucun chevauchement ; **1 905 tests réussis**,
  7 ignorés ; e2e **79 réussis** (dont `connectors-mail.spec.ts`). Aucune dépendance ajoutée.
- **Reste** : CardDAV (après l'intégration de `src/core/imports/vcard.ts` de R) ; assistants « Projet » et
  « Administration » (facultatifs) ; Ollama : non installable ici (limite écrite) ; nouvelle vérification ciblée de la
  trousse (coordination). Questions : M-10 (`en attente d'une réponse`).

### 2026-09-30T19:06Z — moment C : MC10-M-1 à 3, TW6
- **LIV-20260930-1920-M reçu** (heure lue par `date -u`). Trousse : levée (TW6-1, TW6-2 mineurs). Produit : MC10-M-1
  (bloquant, CalDAV), MC10-M-2 (ADR-K8), mineurs.

**Correctifs du moment C (LIV-20260930-1920-M)** :
- **MC10-M-1 (bloquant) corrigé** : contrôle **dans `send()`** (`src/backend/modules/connectors/remote.ts`, `allowedUrl`) :
  toute adresse autre que celle configurée doit être de **même origine** et **sous** la collection CalDAV (sous le
  dossier du fichier pour WebDAV), sans identifiant dans l'adresse ; sinon refus avant l'envoi (le secret ne part pas).
  Tests ajoutés (`connectors-caldav.test.ts`) : ressource d'une autre origine (second serveur simulé : aucune
  requête reçue) ; `http://10.0.0.9/…` (refus, aucune requête) ; ressource hors de la collection, y compris par `..`
  (ni lue, ni supprimée, aucune requête hors collection). Mutations : garde retirée → 3 échecs ; contrôle du chemin
  retiré → 1 échec. **WebDAV** : même garde (seules l'adresse du fichier et son dossier sont employées).
  **IMAP/SMTP** : aucune adresse dérivée d'une réponse (serveurs configurés seulement) : motif absent.
- **Mineurs** : adresse de ressource mal formée → « Réponse du serveur illisible… » (plus d'erreur brute) ; entité
  numérique hors plage gardée telle quelle ; test d'un **titre** modifié dans l'agenda (MP10) ; test ICS renommé
  `tests/unit/connectors-ics-read.test.ts` (dans mes chemins).
- **MC10-M-2** : table de K r4 reproduite à l'identique ; noms repris (`recordingsTeam.*`, `recording_share_policy`,
  `recording_received_copies`) ; mention « alignée » corrigée ; écarts de fond : **M-11**.
- **TW6-1, TW6-2** : deux phrases au mode d'emploi (ne pas renommer les dossiers protégés ; le verrou ne couvre pas
  l'amorçage de `1-preparer.cmd`).

- **Vérifié** (arbre de ces correctifs) : `npm run verify` → **code 0** : aucun chevauchement ; **1 909 tests
  réussis**, 7 ignorés ; e2e **79 réussis**. Questions : M-10, M-11 (`en attente d'une réponse`).

### 2026-09-30T21:39Z — moment C MC11
- **LIV-20260930-2130-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `c893e7b` (fast-forward). M-10 et M-11
  répondues (REP-20260930-2130-MC11).

## Relance du 2026-09-30 soir (LIV-20260930-2130-M, moment C MC11) — compte rendu

- **MC11-M-3 (réserve)** : tests ajoutés pour les 11 mutations non détectées. Certificat d'essai auto-signé fixe
  (`tests/fixtures/connectors/tls/`, avec son `LISEZMOI.md`) ; serveurs simulés : IMAP en TLS directe, STARTTLS (IMAP et
  SMTP, annoncé ou non), réponse qui reprend la ligne d'identification, réponse qui cite le mot de passe à l'ouverture
  de la boîte, réponse de 9 Mio. Tests (`connectors-mail.test.ts`, 15 ; `connectors-caldav.test.ts`, 13 ;
  `tests/unit/connectors-guards.test.ts`, 3) : certificat non reconnu refusé en TLS directe et en STARTTLS (IMAP, SMTP),
  jamais de `LOGIN` ni d'`AUTH` ; STARTTLS non annoncé refusé ; mot de passe et forme base64 absents des messages, de la
  trace et de l'espace ; boîte avec retour à la ligne refusée ; réponse trop volumineuse arrêtée ; HTML réduit à du
  texte ; accord obligatoire ; identifiant dans une adresse CalDAV refusé ; entité hors plage (test direct de
  `parseMultistatus`, MC11-M-4). Message : « certificat du serveur non reconnu (…) : rien n'a été envoyé ».
  **Mutations rejouées : 15 sur 15 détectées** (MA4, MA6, MB4, MB6, MB7, MB8, MB9, MB9b, MB10, MB11, MB12, MB13,
  MC11-M-1, MC11-R-2, message du certificat) — **inexact pour MB4** (MC12-M-1) : ma mutation MB4 visait `smtpProbe`
  (test) ; celle du relecteur, `smtpSend` (envoi réel), n'était pas détectée. Corrigé le 2026-09-30 à 23:29Z (voir MC12).
- **MC11-M-1** : un accord ne sert qu'une fois (même message déjà envoyé dans la minute de l'aperçu → refus) ; test.
  **MC11-M-2** : à l'étape d'identification (IMAP et SMTP), le texte du serveur n'est plus repris ; le nettoyage masque
  aussi la forme `AUTH PLAIN` ; test. **MC11-M-8** : commentaire du contrat corrigé.
- **MC11-R-2** : les connecteurs de fichiers refusent tout encodage `utf-16*` (LE, BE, avec ou sans marque) ; test.
- **M-10** et **M-11** : répondues (REP-20260930-2130-MC11). **MC11-M-5** : la table de l'ADR-K8 de la fiche de K à
  `b30795c` (`recordingShares.*`) est reprise (identique à celle de M à `7574d01`) ; réponses (1) à (4) appliquées ;
  (h) : aucune écriture de M dans `proposals`, limite écrite pour les propositions anciennes.
- **Limite** : le chemin TLS réussi (certificat reconnu) n'est pas essayé : aucune autorité d'essai n'est injectée dans
  le client (choix réversible, à revoir : pas de crochet d'essai dans le code du produit).
- **Vérifié** (commit `f2d354f`) : `npm run verify` (21:53Z, `date -u`) → **code 0** : aucun chevauchement ;
  **2 133 tests réussis**, 29 ignorés ; e2e **89 réussis**. `node scripts/controle/check-overlaps.mjs --chantier M`
  (21:54Z) : **0 bloquant** ; 5 points « à examiner » (UC-30, 31, 39, 40, 41 cités par plusieurs fiches, découpage du
  registre : coordination) ; verdict « incomplète » dû aux branches A à H sans base commune avec l'assemblage (hors M).
- **Reste** : CardDAV (lecture vCard de R) ; assistants « Projet » et « Administration » (facultatifs). Aucune question
  en attente.

### 2026-09-30T23:29Z — moment C MC12
- **LIV-20260930-2345-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `7ecc59a`.

## Relance du 2026-09-30 nuit (LIV-20260930-2345-M, moment C MC12) — compte rendu

- **MC12-M-1** : test de l'envoi réel (`smtpSend`) vers un serveur SMTP qui n'annonce pas STARTTLS : refus, ni `AUTH`,
  ni `MAIL`, ni message ; mention « 15 sur 15 » corrigée ci-dessus. Mutation MB4 sur `smtpSend` : **détectée**.
- **MC12-M-2** : l'accord est **réservé avant l'envoi** (ensemble en mémoire du processus, `mail-service.ts`) ; deux
  envois simultanés de la même empreinte → un seul message, l'autre refusé (`CONFLICT`) ; test ; mutation (réservation
  retirée) **détectée**. `connectors.0003` inchangée. Limite : réservation propre au processus (un seul processus
  d'application par poste).
- **MC12-M-3** : connecteurs de fichiers : tout fichier à **octets nuls** refusé avant le décodage (`hasNulBytes`, comme
  l'import) ; test (UTF-16 LE sans marque à majorité cyrillique, fichier binaire) ; mutation **détectée**.
- **MC12-K-6** : ligne « 404 → copie retirée » ajoutée aux réponses du point dans (b2) de l'ADR-K8.

- **Vérifié** (commit `b39e6f0`) : `npm run verify` (23:39Z) → **code 0** : aucun chevauchement ; **2 160 tests réussis**,
  29 ignorés ; e2e **89 réussis**. `node scripts/controle/check-overlaps.mjs --chantier M` (23:39Z) : **0 bloquant** ;
  points « à examiner » et verdict « incomplète » comme au tour précédent (UC cités par plusieurs fiches ; branches A à H
  sans base commune). Aucune question en attente.

### 2026-10-01T00:20Z — moment C MC13
- **LIV-20261001-0045-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `b44cce0`.

### 2026-10-01T01:29Z — moment C MC14
- **LIV-20261001-0125-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `550dcc4` (contient `cde9ca3`).

### 2026-10-01T07:29Z — moment C MC15
- **LIV-20261001-0230-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `96e1642` (contient `45e3c65`).

### 2026-10-01T09:57Z — moment C MC16
- **LIV-20261001-0910-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `79f6d36`.

### 2026-10-01T11:48Z — moment C MC17
- **LIV-20261001-1200-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `6221106`.

### 2026-10-01T13:26Z — moment C MC18
- **LIV-20261001-1330-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `dc65187`.

### 2026-10-01T15:02Z — moment C MC19
- **LIV-20261001-1500-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `20825d9`.

### 2026-10-01T16:49Z — moment C MC20
- **LIV-20261001-1650-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `d0d6e65`.

### 2026-10-01T18:34Z — moment C MC21
- **LIV-20261001-1835-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `5a1d5a5`.

### 2026-10-01T19:21Z — moment C MC22
- **LIV-20261001-1920-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `9f3af10`.

### 2026-10-01T20:16Z — moment C MC23
- **LIV-20261001-2015-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `7d2622c`.

### 2026-10-01T21:30Z — moment C MC24
- **LIV-20261001-2130-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `c194e8b`.

### 2026-10-01T22:23Z — moment C MC25
- **LIV-20261001-2225-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `2ffbfbf`.

### 2026-10-01T23:57Z — moment C MC26
- **LIV-20261001-2355-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `149bafb`.

### 2026-10-02T01:21Z — moment C MC27
- **LIV-20261002-0119-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `b4ddbcc`.

### 2026-10-02T02:19Z — moment C MC28
- **LIV-20261002-0217-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `6e3e7a9`.

### 2026-10-02T03:11Z — moment C MC29
- **LIV-20261002-0310-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `c29515d`. Aucune relance (MC28-M-1 et M-2 levés ; MC29-M-1 : information) : disponible.
- **Vérifié** : `npm run verify` (03:11Z → 03:20Z, dossier temporaire court redirigé, retiré ensuite) → **code 0** ;
  **2 422 tests réussis**, 34 ignorés ; e2e **96 réussis**. `check-overlaps --chantier M` (03:20Z) : **0 bloquant**.

### 2026-10-02T09:44Z — K-14, étape 0
- **LIV-20261002-1000-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `e2bc2b6`.

### 2026-10-02T11:34Z — moment C MC30
- **LIV-20261002-1135-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `270fede`.

### 2026-10-02T13:28Z — moment C MC31
- **LIV-20261002-1330-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `2d5ef56` (contient `32639d5`).

### 2026-10-02T14:23Z — moment C MC32
- **LIV-20261002-1430-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `db1c452` (version 0.8.0).

### 2026-10-02T15:32Z — moment C MC33
- **LIV-20261002-1530-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `1f3c2ca` (version 0.8.0).

### 2026-10-02T16:26Z — moment C MC34
- **LIV-20261002-1700-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `c90a02b` (avance rapide ; M intégré, 0005 et 0006 figées).

### 2026-10-02T17:23Z — moment C MC35
- **LIV-20261002-1800-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `64b33c0` (avance rapide ; `791b5c0` intégré ; M-15 répondue).

### 2026-10-03T17:41Z — moment C MC36
- **LIV-20261003-1739-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `255e0d9` (avance rapide, contient `0cc98c4` ; `28c5cef` intégré ; M-16 répondue).

### 2026-10-03T19:35Z — moment C MC38
- **LIV-20261003-1935-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `5db53ba` (avance rapide, contient `aacc224` ; `d54ef89` intégré ; M-17 répondue (a)).

### 2026-10-03T20:10Z — libellés du partage intégrés
- **LIV-20261003-2012-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `dc88053` (contient `15ed649`, libellés de M-17).

### 2026-10-03T21:22Z — moment C MC40
- **LIV-20261003-2120-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `0789d89` (`72460da` et `48d9b5f` intégrés, revue levée).

### 2026-10-03T22:15Z — moment C MC41
- **LIV-20261003-2220-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `19a0a17` (contient `73be456` ; `46b6682` et K `6835ace` intégrés ; `sync.operationState({ createdId })` disponible).

### 2026-10-03T23:16Z — moment C MC42
- **LIV-20261003-2320-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `54f961c` (contient `8cab0fa` ; `cd9365b` intégré).

### 2026-10-04T00:17Z — moment C MC43
- **LIV-20261004-0020-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `1df0328` (contient `217ed52` ; `962051e` intégré).

### 2026-10-04T01:19Z — moment C MC44
- **LIV-20261004-0120-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `098c59f` (contient `9db59ce` ; `b4d0c88` intégré).

### 2026-10-04T02:22Z — moment C MC45
- **LIV-20261004-0225-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `1a27859` (contient `58c52f0` ; `c3fdc0b` et K `e5333de` intégrés).

### 2026-10-04T03:15Z — moment C MC46
- **LIV-20261004-0320-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `d98493a` (contient `d52c9fd` ; `61178da` revu, non intégré : MC46-M-1 bloquant).

### 2026-10-04T04:22Z — moment C MC47
- **LIV-20261004-0425-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `79cee3d` (`61178da` et `2f7e6c3` intégrés).

### 2026-10-04T05:16Z — moment C MC48
- **LIV-20261004-0520-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `e4eb614`.

### 2026-10-05T10:42Z — transfert CH-48 (chantier U)
- **LIV-20261005-1015-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `4b34514`. Pris acte : fichiers
  partagés (`styles.css`, `components/**`, `shell/navigation.tsx`…) tenus par U, exports par ajouts seulement ; demandes
  sur ces fichiers par la coordination ; panneaux de réunion de M inchangés, toujours par `meetingPanels`, accords R-31
  jamais masqués. Fichiers attribués à M inchangés.
- **Vérifié avant poussée** : `npm run verify` (10:43Z → 10:52Z, dossier temporaire court redirigé, retiré ensuite) →
  **code 0** ; **2 762 tests réussis**, 36 ignorés ; e2e **97 réussis**, 1 ignoré. `check-overlaps --chantier M`
  (10:52Z) : **0 bloquant**.

### 2026-10-05T15:15Z — textes d'écran des fournisseurs (demande U-4)
- **LIV-20261005-1530-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `0a52027`. Guide du ton
  (`docs/ergonomie/TON.md`) et REP-20261005-1230-U (U-4, option (c), premier temps) lus.

### 2026-10-05T16:26Z — moment C MC73
- **LIV-20261005-1630-M reçu** (heure lue par `date -u`). Fusion de l'assemblage `0ab185e`. Revue
  `revues/2026-10-05-moment-C-MC73.md`, partie C et suites, lue.

### 2026-10-05T17:35Z — moment C MC74
- **LIV-20261005-1740-M reçu** (lu à 17:25Z par `date -u` ; titre à l'heure du commit). Fusion de l'assemblage
  `f82e8ab`. Revue `revues/2026-10-05-moment-C-MC74.md`, partie A et suites, lue. Décision R-52 (règles 14 et 15)
  prise en compte.

### 2026-10-05T18:21Z — moment C MC75
- **LIV-20261005-1810-M reçu** (lu à 18:10Z par `date -u` ; titre à l'heure du commit). Fusion de l'assemblage
  `aa52a57`. Revue `revues/2026-10-05-moment-C-MC75.md`, partie B et suites, lue.

### 2026-10-06T06:42Z — recette Windows, RW3-M-1
- **LIV-20261006-0630-M reçu** (lu à 06:27Z par `date -u` ; titre à l'heure du commit). Fusion de l'assemblage
  `80793a3`. Tri `docs/qualite/recette-windows-2026-10-06-cfcafd63-controles-visuels-suites.md` lu.

### 2026-10-06T07:47Z — moments C MC81 et MC82
- **LIV-20261006-0735-M reçu** (lu à 07:34Z par `date -u` ; titre à l'heure du commit). Fusion de l'assemblage
  `233d859`. Revues `revues/2026-10-06-moment-C-MC81.md` et `…-MC82.md` lues, suites comprises.

### 2026-10-06T08:09Z — moment C MC83
- **LIV-20261006-0800-M reçu** (lu à 07:57Z par `date -u` ; titre à l'heure du commit). Fusion de l'assemblage
  `d53d6b0`. Revue `revues/2026-10-06-moment-C-MC83.md` lue, suites comprises. `check-overlaps --chantier M` après
  la poussée de `0b5aa41` (07:47:16Z) : 0 bloquant, 5 à examiner, verdict « vérification incomplète ».

### 2026-10-06T15:11Z — Q-23 : IMAP par imapflow ; MC84-M-1
- **LIV-20261006-1450-M reçu** (lu à 14:50Z par `date -u` ; titre à l'heure du commit). Fusion de l'assemblage
  `bedb968`, puis `npm install`. Revue `revues/2026-10-06-moment-C-MC84.md` et REP-20261006-1347-R-52-Q23 lues.
  `check-overlaps --chantier M` après la poussée de `d14aa46` (08:09:33Z) : 0 bloquant, 5 à examiner, verdict
  « vérification incomplète ».

### 2026-10-06T16:27Z — moment C MC86 ; M-18 répondue ; portées des tables
- **LIV-20261006-1610-M reçu** (lu à 16:09Z par `date -u` ; titre à l'heure du commit). Fusion de l'assemblage
  `4c6488e`, puis `npm install`. Revue `revues/2026-10-06-moment-C-MC86.md`, REP-20261006-1630-M-18 et l'étude de K
  (§1) lues. `check-overlaps --chantier M` après la poussée de `bbd7d01` (15:11:13Z) : 0 bloquant, 5 à examiner,
  verdict « vérification incomplète ».

### 2026-10-06T18:09Z — moment C MC88 (non levé) ; M-19 répondue
- **LIV-20261006-1800-M reçu** (lu à 17:51Z par `date -u` ; titre à l'heure du commit). Fusion de l'assemblage
  `49b7611`, puis `npm install`. Revue `revues/2026-10-06-moment-C-MC88.md` et REP-20261006-1720-M-19 lues.
  `check-overlaps --chantier M` après la poussée de `135b637` (16:27:59Z) : 0 bloquant, 5 à examiner, verdict
  « vérification incomplète ».

### 2026-10-06T18:31Z — information sur le retrait générique de K (L1)
- **LIV-20261006-1830-M reçu** (lu à 18:20Z par `date -u` ; titre à l'heure du commit), arrivé après la poussée de
  `d18cd87` (18:09Z). Fusion de l'assemblage `26428f5`, puis `npm install`. Revue `revues/2026-10-06-moment-C-MC89.md`
  lue. `check-overlaps --chantier M` après la poussée de `d18cd87` (18:09:26Z) : 0 bloquant, 5 à examiner, verdict
  « vérification incomplète ».
- Choix pour MC88-M-1 **déjà fait dans `d18cd87`** : voie (a), migration `connectors.0004_station_syncs` (la trace perd
  sa défense en base contre la suppression ; elle reste non modifiable ; le service ne la supprime jamais), avec l'essai
  du retrait générique (point neuf et `sync.join`, synchronisation tracée). Le lot tient seul. Pris acte : après
  l'intégration de L1 de K (déclencheurs levés puis recréés pendant le retrait), le déclencheur « aucune suppression »
  pourra être recréé par une nouvelle migration (choix réversible, à revoir à ce moment).
- Vérifié : `npm install` puis `npm run verify` (18:20:37Z → 18:31:46Z, sur la fusion avec `26428f5`) → **code 0** ;
  2 978 tests réussis, 36 ignorés ; e2e 105 réussis, 1 ignoré. Fiche seule changée.

## Relance du 2026-10-01 (LIV-20261001-0045-M, moment C MC13) — compte rendu

- **MC13-M-1** : un envoi coupé **après** la transmission complète du texte (coupure ou délai avant la réponse `250`)
  a une **issue inconnue** : message « Issue inconnue : le texte complet a été transmis… Le message a pu être remis :
  vérifiez auprès des destinataires avant tout nouvel envoi » (plus de « Rien n'a été modifié ») ; trace `failed`
  commençant par « Issue inconnue » ; **accord consommé** (réservation gardée et trace comptée : rejeu refusé).
  **Règle** : un refus explicite du serveur (destinataire, fin du texte, identification…) signifie que rien n'est remis
  et **libère** l'accord ; une issue inconnue le **consomme**. Tests : coupure après le texte (1 message, rejeu
  refusé), refus du destinataire puis renvoi (accord libéré), refus 554 en fin de texte puis renvoi (accord libéré).
  Mutations : réservation jamais libérée (MN5), issue inconnue non reconnue, refus final traité comme inconnu, deux
  couches de l'accord consommé retirées : **détectées** ; une seule couche retirée (réservation libérée, trace en base
  gardée) : **non détectée, sans effet observable** (la trace refuse le rejeu ; défense en profondeur).
- **MC13-M-2** : réponses du point dans (b2) de l'ADR-K8 = table de K à `24013e0` à l'identique (six lignes, sans
  `no_read_access` ni `unknown_share`).

- **Vérifié** (commit `503c42e`) : `npm run verify` (00:30Z) → **code 0** : aucun chevauchement ; **2 177 tests réussis**,
  29 ignorés ; e2e **89 réussis**. `check-overlaps --chantier M` (00:31Z) : **0 bloquant** (verdict « incomplète » : branches
  A à H sans base commune, hors M). Aucune question en attente.

## Relance du 2026-10-01 (LIV-20261001-0125-M, moment C MC14) — compte rendu

- **MC14-M-1** : après le texte, le code de la réponse finale est lu directement (`mail-wire.ts`, plus de
  reconnaissance du texte d'erreur). **Seuls 4yz et 5yz sont des refus** : « Rien n'a été envoyé », accord libéré.
  Toute autre réponse (ligne illisible, code 0, 2yz autre que `250`), comme une coupure ou un délai, donne une **issue
  inconnue** : accord consommé. Test : le serveur simulé remet le message puis répond `bonjour` (mode `replyAfterData`)
  → « Issue inconnue … réponse inattendue du serveur SMTP (0 …) », rejeu refusé, un seul message ; même chose pour `251`.
- **MC14-M-2** : le rejeu après une issue inconnue répond « Accord déjà consommé : l'envoi fait avec cet accord a une
  issue inconnue (le message a pu être remis ; vérifiez auprès des destinataires). Pour renvoyer, demandez un nouvel
  accord : revoyez l'aperçu à partir de HH:MM UTC (avant, l'aperçu redonne ce même accord). Rien n'a été envoyé. »
  **Durée réelle** : l'accord est l'empreinte de l'aperçu, stable dans la minute ; le refus dure jusqu'à la minute
  suivante (HH:MM = minute en cours + 1, calculée par l'horloge de l'application). La réservation en mémoire distingue
  « en cours d'envoi » et « consommé » ; la trace en base (après un redémarrage) donne le même message pour une issue
  inconnue et « vient d'être envoyé … à partir de HH:MM UTC » seulement pour un envoi réussi. Test (horloge fixée par
  `env.makeApp({ clock })`) : refus daté « 10:16 UTC », nouvel aperçu à 10:15:55 → même accord, refusé ; à 10:16:00 →
  nouvel accord, envoyé. **Choix réversible, à revoir** : garder la minute comme durée (pas de nouvel accord dans la
  même minute) plutôt qu'un sel aléatoire, qui contournerait la seconde couche (trace en base).
- **MC14-M-3** (facultatif, fait) : « le texte du message a été confié à la liaison vers le serveur SMTP … » ; point
  final retiré de la cause (plus de « (… .). »).
- **MC14-M-4** : inchangé (colonne `outcome` limitée par la migration figée `connectors.0003`).
- Mutations (`connectors-mail.test.ts`, 19 tests) : tout code ≠ 250 traité comme refus ; 2yz accepté comme succès ;
  ancien message au rejeu ; durée fausse (minute en cours) ; réservation jamais libérée : **5 sur 5 détectées**.

- **Vérifié** : `npm run verify` (01:31Z → 01:39Z) → **code 0** : aucun chevauchement ; **2 191 tests réussis**,
  29 ignorés ; e2e **90 réussis**. `check-overlaps --chantier M` (01:39Z) : **0 bloquant** (verdict « incomplète » :
  branches A à F et H sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 matin (LIV-20261001-0230-M, moment C MC15) — compte rendu

- **MC15-M-1** : réponse SMTP lue **strictement** (`smtpReply`, `mail-wire.ts`) : trois chiffres suivis d'une espace,
  d'un tiret (ligne non finale) ou de la fin de ligne. Une ligne mal formée (`4e2 bonjour`, `5e2`, `450bonjour`,
  `4501 x`) ou des codes différents dans une même réponse (`250-OK` puis `550 non`) donnent le code 0 ; après le texte,
  c'est une **issue inconnue** (accord consommé), plus jamais un refus. Un vrai refus multiligne au code constant
  (`550-…` / `550 …`) reste un refus (accord libéré). Test : les six cas, rejeu refusé, un seul message remis par cas.
- **MC15-M-2** : la ligne illisible est citée telle quelle (bornée à 160 caractères) : « (0 « bonjour ») »,
  « (0 « 4e2 bonjour ») » ; testé.
- **MC15-M-3** : tests ajoutés pour une réponse `354` après le texte (issue inconnue) et pour le **redémarrage** dans la
  même minute (`vi.resetModules()`, nouvelle application par `env.makeApp` sur les mêmes réglages et le même espace) :
  la trace en base refuse le rejeu avec « Accord déjà consommé … issue inconnue … » et, pour un envoi réussi, « Ce
  message vient d'être envoyé … ».
- **MC15-M-4** : l'heure du refus est donnée **en heure du poste**, comme le reste de l'écran : « revoyez l'aperçu à
  partir de 12:16 (heure du poste) » (test avec le fuseau `Europe/Paris`, aperçu à 10:15Z).
- Mutations (`connectors-mail.test.ts`, 21 tests) : lecture permissive (ancienne) ; espace non exigée après le code ;
  codes mêlés acceptés ; ligne illisible coupée ; 3yz traité comme refus ; trace en base avec l'ancien « vient d'être
  envoyé » pour une issue inconnue ; heure UTC : **7 sur 7 détectées**.

- **Vérifié** : `npm run verify` (07:32Z → 07:40Z) → **code 0** : aucun chevauchement ; **2 204 tests réussis**,
  29 ignorés ; e2e **91 réussis**. `check-overlaps --chantier M` (07:40Z) : **0 bloquant** (verdict « incomplète » :
  branches A à F, H et CTRL sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 (LIV-20261001-0910-M, moment C MC16) — compte rendu

- **MC16-M-1** : toute ligne du serveur citée (SMTP et IMAP) passe d'abord par le masquage du mot de passe et de sa
  forme `AUTH PLAIN`, **puis** est coupée (`cite()` et `hider()`, `mail-wire.ts` ; masquage installé au début de chaque
  session) ; le masquage de `mail-service.ts` reste en seconde couche. Test : mot de passe (ou forme `AUTH PLAIN`)
  commençant à la 156e position de la ligne, après le texte (ligne illisible, refus `550`) et en réponse à `MAIL FROM`
  (ligne illisible, refus `550`) : aucun fragment de 5 caractères dans le message, la trace ni l'historique des envois.
- **MC16-M-4** : grammaire de RFC 5321 (`[2-5][0-5]\d`) : `499`, `590`, `600`, `199` → réponse illisible ; après le
  texte, issue inconnue ; testé.
- **MC16-M-6** : `250` seul, et `250-OK` puis `250`, après le texte → envoyé ; testé.
- **MC16-M-5** : `TZ` supprimé après le test s'il n'était pas défini.
- **MC16-M-2** : la citation est la ligne qui rend la réponse illisible (ligne mal formée, ou première ligne dont le
  code diffère : « 550 non », « bonjour ») ; seule la fin « Rien n'a été … » propre au code est retirée de la cause,
  jamais une citation du serveur ; testé.
- **MC16-M-7** : « revoyez l'aperçu à partir de 12:16, heure du poste (avant, l'aperçu redonne ce même accord) ». Limite
  connue : l'heure ambiguë du changement d'heure (25 octobre) n'est pas précisée.
- Mutations (`connectors-mail.test.ts`, 23 tests) : coupure avant le masquage ; masquage non installé pour l'envoi ;
  forme `AUTH PLAIN` non masquée ; deuxième chiffre libre ; fin de ligne après le code refusée (MU5) ; codes mêlés
  citant la première ligne ; « Rien n'a été » retiré de toute la cause ; ancienne rédaction de l'heure : **8 sur 8
  détectées**. Limite : le chemin IMAP passe par la même fonction de citation, sans test propre de la borne.

- **Vérifié** : `npm run verify` (10:01Z → 10:10Z) → **code 0** : aucun chevauchement ; **2 229 tests réussis**,
  29 ignorés ; e2e **91 réussis**. `check-overlaps --chantier M` (10:10Z) : **0 bloquant** (verdict « incomplète » :
  branches A à F, H et CTRL sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 midi (LIV-20261001-1200-M, moment C MC17) — compte rendu

- **EC-58 (connecteurs par fichiers, `files.ts`)** : lecture d'un tableur d'échange bornée à **100 000 lignes**
  (`EXCHANGE_MAX_RECORDS`, lignes vides et titre compris). CSV : `parseCsv(…, { maxRecords })`, et `truncated` →
  refus ; classeur : même borne sur les lignes de la feuille. Message : « Le fichier compte plus de 100 000 lignes :
  c'est la limite d'un connecteur par fichier. Découpez-le en plusieurs fichiers. Rien n'a été lu ni modifié. » Jamais
  de lecture partielle. **Limite des colonnes** : 500 (`TABLE_MAX_COLUMNS` de la lecture commune), refus « La ligne
  d'en-tête … compte N colonnes : la limite est de 500 » ; s'y ajoutent 5 000 000 de cellules par tableau et 2 000 000
  de cellules rendues par feuille de classeur. **Choix réversible, à revoir** (borne de 100 000 lignes). Tests : 100 000
  lignes lues, 100 001 refusées, 9 Mo de lignes vides refusés en moins de 5 s, 500 colonnes lues, 501 refusées,
  classeur de 100 001 lignes refusé.
- **MC17-M-1** : test de la borne IMAP de 200 caractères : refus `EXAMINE` qui reprend le mot de passe à partir des
  positions 192 à 199 (préfixe réglable du mode `echoSecretOnExamine` du serveur simulé) : aucun fragment de 5
  caractères dans le résultat du test, l'erreur de lecture ni l'historique.
- **MC17-M-2** : (a) mot de passe de **moins de 4 caractères refusé** au réglage (`connectors.mailSetSecret`) et
  jamais utilisé s'il était déjà enregistré : « Mot de passe trop court : 4 caractères au moins … » ; choix réversible,
  à revoir (plutôt que masquer 1 à 3 caractères partout). (b) **Réponse SMTP masquée entière** avant découpage : le
  texte des lignes est mis bout à bout, toute occurrence du mot de passe (ou de sa forme `AUTH PLAIN`) y est masquée,
  même coupée entre deux lignes ; puis la ligne citée est masquée de nouveau et coupée. Tests : mot de passe coupé après
  5 caractères entre deux lignes (refus `550`, ligne illisible, codes mêlés, réponse à `MAIL FROM`) : aucun fragment.
- Mutations (`connectors-mail.test.ts` 25 tests, `connectors-guards.test.ts` 5 tests) : IMAP coupé avant masquage ;
  réponse entière non masquée ; secrets de session absents ; mot de passe court accepté ; CSV sans borne ; classeur
  sans borne ; borne décalée : **7 sur 7 détectées**.

- **Vérifié** : `npm run verify` (11:53Z → 12:01Z) → **code 0** : aucun chevauchement ; **2 271 tests réussis**,
  30 ignorés ; e2e **93 réussis**. `check-overlaps --chantier M` (12:01Z) : **0 bloquant** (verdict « incomplète » :
  branches A à F, H et CTRL sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 après-midi (LIV-20261001-1330-M, moment C MC18) — compte rendu

- **MC18-M-1 (EC-58, classeur)** : `files.ts` emploie `readSheet(…, { maxRows })` de la coordination : le texte de la
  feuille est coupé avant l'analyse XML et `truncated` → refus. Commentaire corrigé : le fichier est lu (au plus 10 Mo,
  décompressé au plus 256 Mo), **jamais analysé en entier** ni modifié (précision MC19-M-2 : depuis la
  correction de la coordination `47b9d5e` ; sauf feuille malformée — DTD, section non refermée — analysée puis refusée). Test : classeur de moins de 200 Ko à 5 000 000
  de lignes vides refusé en moins de 3 s.
- **MC18-M-2** : borne **liée à la synchronisation**, comme l'import : `EXCHANGE_MAX_RECORDS = 2 × (CONNECTOR_MAX_ROWS
  + 1)` = **10 002** enregistrements (lignes vides et titre compris ; la synchronisation refuse au-delà de 5 000 lignes
  de données). Message : « Le fichier compte plus de 10 002 lignes (lignes vides comprises) : il n'est pas analysé, car
  une connexion synchronise au plus 5 000 lignes. Découpez-le en fichiers de 5 000 lignes au plus. Rien n'a été
  modifié. » Nombres des messages du plan (`spreadsheet.ts`) écrits comme la lecture commune (« 5 001 », « 5 000 »,
  `countText`). Choix réversible, à revoir. Limites inchangées : 500 colonnes, 5 000 000 de cellules par tableau,
  2 000 000 de cellules rendues par feuille.
- **MC18-M-3** : dans chaque ligne citée, une fin égale au début du mot de passe (ou de sa forme `AUTH PLAIN`), ou un
  début égal à sa fin, est masquée dès **2 caractères** (`EDGE_MIN`, choix réversible, à revoir) : la tête du mot de
  passe en fin de ligne illisible (la suite jamais lue) n'est plus visible. Un seul caractère reste possible.
- **MC18-M-4** : tests ajoutés : classeur de 10 002 lignes lu et de 10 003 refusé (MU3) ; forme `AUTH PLAIN` coupée sur
  deux lignes (MU6) ; tête du mot de passe de 2 à 5 caractères en fin de ligne illisible, après le texte et à `MAIL
  FROM` ; mot de passe de 3 caractères déjà écrit dans le coffre (`env.makeApp({ secrets: new MemorySecretStore() })`) :
  refusé au test, à la lecture et à l'envoi, sans `LOGIN`, `AUTH` ni message (MU8).
- Mutations : borne du classeur décalée ; classeur analysé avant le contrôle ; borne indépendante de la synchronisation ;
  `AUTH PLAIN` retirée des secrets de session ; têtes en fin de ligne non masquées ; secret court employé : **6 sur 6
  détectées**.

- **Vérifié** : `npm run verify` (13:30Z → 13:38Z, `HOME` et `XDG_*` redirigés vers un dossier temporaire du
  bloc-notes) → **code 0** : aucun chevauchement ; **2 312 tests réussis**, 30 ignorés ; e2e **94 réussis**.
  `check-overlaps --chantier M` (13:38Z) : **0 bloquant** (verdict « incomplète » : branches A à F, H et CTRL sans base
  commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 fin d'après-midi (LIV-20261001-1500-M, moment C MC19) — compte rendu

- **MC19-M-5** : un classeur coupé à la borne (10 002 lignes) dont **aucune ligne restante ne porte de valeur**
  (`blankTail` de la lecture commune ; lignes seulement mises en forme au bas de la feuille) est **lu comme complet**.
  Sa **réécriture est refusée** (elle analyserait toute la feuille) : « La feuille « … » compte plus de 10 002 lignes
  écrites (vides ou seulement mises en forme) : elle est lue, mais Project OS ne la réécrit pas … Supprimez les lignes
  vides inutiles au bas de la feuille. Rien n'a été modifié. » ; s'il n'y a rien à écrire, le classeur est rendu tel
  quel. **Choix réversible, à revoir.** Une valeur au-delà de la borne : refus, conseil adapté : « La feuille compte des
  valeurs au-delà de 10 002 lignes (lignes vides ou seulement mises en forme comprises) … Supprimez les lignes vides
  inutiles, ou découpez le fichier en feuilles de 5 000 lignes au plus. » (CSV : même conseil, « lignes vides
  comprises »). Tests : 5 000 000 de lignes vides avec un commentaire XML (moins de 200 Ko) → feuille vide en moins de
  3 s ; 3 lignes remplies et 20 000 lignes mises en forme → lu, rendu identique sans écriture, réécriture refusée ; une
  valeur à la ligne 20 010 → refus.
- **MC19-M-2** : commentaire de `files.ts` et fiche exacts depuis la correction de la coordination (`47b9d5e` :
  commentaires, CDATA et instructions sautés) : jamais analysé en entier, sauf feuille malformée (DTD, section non
  refermée), analysée puis refusée par l'analyseur XML. Le message (« n'est pas analysé ») reste vrai.
- **MC19-M-3** : test de la queue du mot de passe (2 à 5 caractères) en début de ligne illisible, après le texte et à
  `MAIL FROM`, la tête sur une ligne déjà lue.
- **MC19-M-6** : bords de ligne comparés sans les blancs, masqués avec la tête ou la queue ; test d'une tête suivie
  d'une espace (2 à 5 caractères).
- Mutations (`connectors-mail.test.ts` 26 tests, `connectors-guards.test.ts` 5 tests) : `blankTail` ignoré ; feuille
  toujours acceptée ; réécriture `blankTail` permise ; refus sans rien à écrire ; queue en début de ligne non masquée
  (MV8) ; blancs comptés en fin, puis en début de ligne : **7 sur 7 détectées**.

- **Vérifié** : `npm run verify` (15:06Z → 15:14Z, `HOME`, `XDG_*` et `npm_config_cache` redirigés vers un dossier
  temporaire du bloc-notes) → **code 0** : aucun chevauchement ; **2 331 tests réussis**, 30 ignorés ; e2e **95
  réussis**. `check-overlaps --chantier M` (15:14Z) : **0 bloquant** (verdict « incomplète » : branches A à F, H et CTRL
  sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 soir (LIV-20261001-1650-M, moment C MC20) — compte rendu

- **MC20-M-1 (choix de la coordination)** : **feuille petite lue en entier** et synchronisée normalement : partie de la
  feuille d'au plus **8 Mio** décompressés (borne de la coordination) **et** d'au plus **100 000 éléments `row`**
  (comptés sur le texte, sans analyse ; borne ajoutée par M : 8 Mio de `<row/>` font 1,4 million de lignes, dont la
  lecture entière coûte environ un demi-gigaoctet — 494 Mo mesurés par la revue MC21, motif corrigé (MC21-M-3) ;
  **choix réversible, à revoir**). Au-delà : coupe à 10 002 lignes et refus actuel (fin vide :
  lue, réécriture refusée ; valeur après la coupe : refus). **Essai par l'API réelle** (`connectors-xlsx-long.test.ts`) :
  cas MC19-M-5 (100 lignes remplies, mises en forme jusqu'à 20 000, moins de 300 Ko) → analyse sans problème, 100
  objets créés, références écrites, 20 000 lignes gardées, analyse suivante « rien à faire » ; 120 000 lignes écrites →
  refus.
- **MC20-M-2** : refus présenté dans le plan (`fileProblems`, texte `truncatedSheetProblem` : « La feuille « … » est
  trop grande pour être réécrite (…) : elle est lue, mais Project OS ne la réécrit pas … »), lignes affichées ;
  `connectors.apply` refusé ; `connectors.run` rend la raison ; application par politique refusée **inscrite à
  l'historique** (synchronisation `failed`, « Synchronisation refusée : … », colonne `outcome` limitée par la migration
  figée), fichier et projet inchangés.
- **MC20-M-3** (facultatif) : **non fait**, choix réversible, à revoir : lire un CSV coupé à fin vide comme complet
  ferait perdre ses lignes vides finales à la réécriture (le CSV est réécrit à partir des enregistrements lus).
- Mutations (`connectors-guards.test.ts`, `connectors-xlsx-long.test.ts`) : feuille petite toujours coupée ; borne de
  taille ignorée ; borne de lignes ignorée ; refus absent du plan ; refus par politique non inscrit : **5 sur 5
  détectées**.

- **Vérifié** : `npm run verify` (16:54Z → 17:03Z, `HOME`, `XDG_*` et `npm_config_cache` redirigés vers un dossier
  temporaire du bloc-notes) → **code 0** : aucun chevauchement ; **2 351 tests réussis**, 30 ignorés ; e2e **95
  réussis**. `check-overlaps --chantier M` (17:03Z) : **0 bloquant** (verdict « incomplète » : branches A à F, H et CTRL
  sans base commune avec l'assemblage, hors M). Aucune question en attente. Guide (S) : la règle « feuille petite lue
  en entier, au-delà refus de réécriture » est à reporter par S.

## Relance du 2026-10-01 soir (LIV-20261001-1835-M, moment C MC21) — compte rendu

- **MC21-M-1** : une feuille petite dont la lecture entière dépasse la borne des 2 000 000 de cellules rendues
  (cellule lointaine sur des lignes seulement mises en forme) est **lue coupée** comme une grande feuille, au lieu du
  refus : fin vide → lue, réécriture refusée ; valeur après la coupe → refus. Test : 3 lignes + 80 000 lignes portant une
  cellule en colonne Z (3,3 Mo) → lue, 2 lignes de données, `blankTail` ; même feuille avec une valeur à la ligne 80 010
  → refus.
- **MC21-M-3** : motif corrigé dans la fiche et dans `files.ts` : 1,4 million de `<row/>` coûtent environ un
  demi-gigaoctet (494 Mo mesurés par la revue MC21), pas plus d'un gigaoctet.
- **MC21-M-4** (facultatif, fait) : le refus d'une application par politique n'est inscrit qu'**une fois par état du
  fichier** (même cause et même empreinte que la dernière synchronisation : pas de nouvelle inscription). Test : deux
  appels de `connectors.run` → une inscription ; fichier changé → une seconde.
- Mutations (`connectors-guards.test.ts`, `connectors-xlsx-long.test.ts`) : refus au lieu de la lecture coupée ; reprise
  sans coupe ; refus inscrit à chaque appel ; refus jamais réinscrit après changement : **4 sur 4 détectées**.

- **Vérifié** : `npm run verify` (18:36Z → 18:45Z, `HOME`, `XDG_*` et `npm_config_cache` redirigés vers un dossier
  temporaire du bloc-notes) → **code 0** : aucun chevauchement ; **2 358 tests réussis**, 30 ignorés ; e2e **95
  réussis**. `check-overlaps --chantier M` (18:45Z) : **0 bloquant** (verdict « incomplète » : branches A à F, H et CTRL
  sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 soir (LIV-20261001-1920-M, moment C MC22) — compte rendu

- **MC22-M-1** : la réécriture refusée d'une feuille coupée par la **borne de cellules** dit sa vraie cause : « La
  feuille « … » est trop grande pour être réécrite : sa lecture entière dépasserait 2 000 000 cellules (atteinte à la
  cellule Z76927), à cause de cellules mises en forme loin à droite sur des lignes vides. … Retirez la mise en forme des
  colonnes et des lignes vides inutiles. Rien n'a été modifié. » (champ `cellLimitAt` du classeur lu). Le message de
  taille (10 002 lignes, 100 000 lignes ou 8 Mio) ne sert plus qu'à la coupe par la taille. Une valeur après la coupe :
  refus avec l'erreur d'origine de la borne de cellules (plus « valeurs au-delà de 10 002 lignes »).
- **MC22-M-2** (levé) : au dépassement de la borne de cellules, la coupe se **resserre** avant la ligne où la borne est
  atteinte (au plus 16 essais) ; elle n'est gardée que si aucune valeur ne suit (`blankTail`), sinon refus d'origine.
  Tests : cellule mise en forme en colonne **GS** et en colonne **XFD** (dernière) sur 20 000 lignes vides → lue,
  2 lignes de données ; avec une valeur à la ligne 20 010 → refus « Feuille trop grande : plus de 2 000 000 cellules ».
- **MC22-M-4** (facultatif, fait) : borne reconnue par les détails de l'erreur (`maxCells`, `line`, `cell`), plus par
  son texte ; test « autre erreur de la lecture entière → refus » (y compris au-delà de la ligne 10 002). La mutation
  « reprise pour toute erreur » reste sans effet observable : une feuille mal formée fait aussi échouer la lecture
  coupée.
- Mutations : cause de cellules ignorée ; coupe non resserrée ; message de lignes au lieu de la vraie cause ; cellule non
  retenue : **4 détectées** ; reprise pour toute erreur : sans effet observable (ci-dessus).

- **Vérifié** : `npm run verify` (19:24Z → 19:32Z, `HOME`, `XDG_*` et `npm_config_cache` redirigés vers un dossier
  temporaire du bloc-notes) → **code 0** : aucun chevauchement ; **2 362 tests réussis**, 34 ignorés ; e2e **95
  réussis**. `check-overlaps --chantier M` (19:32Z) : **0 bloquant** (verdict « incomplète » : branches A à F, H et CTRL
  sans base commune avec l'assemblage, hors M). Aucune question en attente. Limite UC-39 « colonne GS et au-delà » de
  `STATUS.md` : levée par ce tour, à reformuler par la coordination et S.

## Relance du 2026-10-01 nuit (LIV-20261001-2015-M, moment C MC23) — compte rendu

- **MC23-M-1** : la coupe resserrée compte maintenant des **éléments `row`** : elle s'arrête juste avant l'élément de la
  ligne où la borne de cellules est atteinte (repéré par son attribut `r`, compté sans analyse ; `rowsBefore`), au lieu
  de comparer un numéro de ligne du tableur à un nombre d'éléments et de diviser par deux. Test : 300 lignes de données
  puis lignes mises en forme en colonne XFD numérotées à partir de 2 000 (20 000 et 120 000 lignes) → lue, 299 lignes de
  données, `blankTail`, cause « cellules ».
- **MC23-M-3** : test par l'API réelle : feuille petite à cellule en colonne Z (80 000 lignes), politique d'application :
  `connectors.run` rend la raison « … dépasserait 2 000 000 cellules (atteinte à la cellule Z…) » ; deux appels → **une**
  synchronisation `failed` inscrite, texte « cellules » (mutation MM6 désormais détectée).
- Mutations : ancienne comparaison numéro de ligne / nombre d'éléments ; repérage sans attribut `r` ; inscription
  comparée au texte générique (MM6) : **3 sur 3 détectées**.

- **Vérifié** : `npm run verify` (20:22Z → 20:30Z) → **code 0** : aucun chevauchement ; **2 371 tests réussis**,
  34 ignorés ; e2e **95 réussis**. `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` redirigés vers un dossier temporaire
  **court** (`/tmp/mXXXX`, retiré ensuite) : un premier essai (20:17Z → 20:22Z) avec `TMPDIR` sous le bloc-notes a donné
  **code 1**, 92 parcours e2e en échec (« Socket path too long … SingletonSocket » : chemin du socket d'Electron trop
  long), tests unitaires et d'intégration réussis. `check-overlaps --chantier M` (20:30Z) : **0 bloquant** (verdict
  « incomplète » : branches A à F, H et CTRL sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 nuit (LIV-20261001-2130-M, moment C MC24) — compte rendu

- **MC24-M-1** (facultatif, fait) : le repérage de l'élément `row` fautif (`rowsBefore`, `files.ts`) suit maintenant les
  numéros comme la lecture commune : attribut `r` entre guillemets doubles **ou simples**, **blancs autour de `=`**
  admis, et **numéro implicite** (précédent + 1) pour une ligne sans `r`. Commentaire corrigé (puis rectifié par MC25-M-1 :
  commentaires, CDATA et instructions sont sautés, comme par la coupe). Test : 300 lignes de données puis 20 000 lignes
  mises en forme en XFD après un saut à 2 000, écrites `r='N'`, `r = "N"` et sans `r` → lue (299 lignes, fin vide).
  Mutations (guillemets simples, blancs, numéro implicite) : **3 sur 3 détectées**.

- **Vérifié** : `npm run verify` (21:32Z → 21:40Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier
  temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** : aucun chevauchement ; **2 373 tests réussis**, 34
  ignorés ; e2e **95 réussis**. `check-overlaps --chantier M` (21:41Z) : **0 bloquant** (verdict « incomplète » :
  branches sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 nuit (LIV-20261001-2225-M, moment C MC25) — compte rendu

- **MC25-M-1** : `rowsBefore` (`files.ts`) **saute les commentaires, les sections CDATA et les instructions**, comme la
  coupe (`cutSheetXml`) : un `<row …>` qui n'y est que du texte ne compte plus et ne raccourcit plus la coupe.
  Commentaire du code et compte rendu MC24 de la fiche corrigés (l'affirmation « allonge au plus la coupe » était
  inexacte). Test : `<!-- <row r="999999"> -->`, `<![CDATA[ <row r="999999"> ]]>` et `<?pi <row r="999999"> ?>` après
  l'en-tête, avec et sans saut de numéros → lue (299 lignes, fin vide). Mutations (commentaires, CDATA, instructions
  comptés) : **3 sur 3 détectées**.
- **MC25-M-2** : attribut préfixé `x:r` (non conforme à OOXML) non lu par `rowsBefore` : **refus gardé** (choix de la
  coordination), écrit dans le commentaire du code.

- **Vérifié** : `npm run verify` (22:24Z → 22:33Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier
  temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** : aucun chevauchement ; **2 393 tests réussis**, 34
  ignorés ; e2e **95 réussis**. `check-overlaps --chantier M` (22:33Z) : **0 bloquant** (verdict « incomplète » :
  branches sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-01 nuit (LIV-20261001-2355-M, moment C MC26) — compte rendu

- **MC26-M-1** : test ajouté (`connectors-guards.test.ts`) : 20 commentaires, 20 sections CDATA ou 20 instructions (sans
  `row` cité) avant la ligne fautive, après un saut de numéros → lue (299 lignes). S'ils étaient comptés, la coupe
  s'allongerait de 20 éléments et les 16 essais ne suffiraient plus : la mutation **MM16** (ligne
  `if (m[1] === undefined) continue;` retirée de `rowsBefore`) est **détectée**.
- **MC19-M-10** (facultatif, fait) : `countText` (`spreadsheet.ts`) reprend `formatCount` exporté par
  `src/core/imports/csv.ts` (plus de copie).

- **Vérifié** : `npm run verify` (2026-10-01 23:58Z → 2026-10-02 00:06Z, `HOME`, `TMPDIR`, `XDG_*` et
  `npm_config_cache` dans un dossier temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** : aucun chevauchement ;
  **2 421 tests réussis**, 34 ignorés ; e2e **96 réussis**. `check-overlaps --chantier M` (00:06Z) : **0 bloquant**
  (verdict « incomplète » : branches sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-02 nuit (LIV-20261002-0119-M, moment C MC27) — compte rendu

- **MC27-M-1** (outil de test, demande K-18) : le serveur simulé des fournisseurs (`tests/helpers/simulated/assistant-server.ts`)
  ne ferme plus une connexion inactive (`server.keepAliveTimeout = 0`) ; le client ferme lui-même ses connexions
  inactives et `close()` les ferme toutes. Aucun code applicatif modifié. **Preuve** (`tests/integration/providers-keepalive.test.ts`) :
  deux appels `POST /chat/completions` (non idempotents, comme une requête d'assistant) séparés par **6 s de boucle
  d'événements bloquée** : **avant** la correction, échec reproduit deux fois sur deux (« fetch failed », cause
  « read ECONNRESET » ; avec un blocage de 5,05 s ou 5,5 s sur un seul tour, pas d'échec) ; **après**, réussite trois
  fois sur trois. Corrigé par MC28-M-1 : l'échec dépend du nombre de réutilisations de la connexion, pas de la méthode
  — sans le correctif, un `GET` échoue aussi au second tour (revue MC28) ; mon essai `GET` sur un seul tour ne pouvait
  pas le montrer. Corrigé par MC28-M-2 : **8** fichiers vitest emploient le serveur simulé (nouvel essai compris) ;
  avec `providers-loopback.test.ts`, qui ne l'emploie pas, la commande lancée comptait 9 fichiers et 154 tests.

- **Vérifié** : `npm run verify` (01:25Z → 01:34Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier
  temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** : aucun chevauchement ; **2 422 tests réussis**, 34
  ignorés ; e2e **96 réussis**. `check-overlaps --chantier M` (01:34Z) : **0 bloquant** (verdict « incomplète » :
  branches sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Relance du 2026-10-02 nuit (LIV-20261002-0217-M, moment C MC28) — compte rendu

- **MC28-M-1** et **MC28-M-2** : phrases du compte rendu MC27 corrigées ci-dessus (le `GET` échoue aussi sans le
  correctif, au second tour ; 8 fichiers emploient le serveur simulé, le neuvième de ma commande était
  `providers-loopback.test.ts`). **MC28-M-3** (essai de 12 s) : accepté par la coordination. Aucun code modifié.

- **Vérifié** : `npm run verify` (02:19Z → 02:27Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier
  temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** : aucun chevauchement ; **2 422 tests réussis**, 34
  ignorés ; e2e **96 réussis**. `check-overlaps --chantier M` (02:27Z) : **0 bloquant** (verdict « incomplète » :
  branches sans base commune avec l'assemblage, hors M). Aucune question en attente.

## K-14, étape 0 (LIV-20261002-1000-M, 2026-10-02) — compte rendu

- **ADK9-6, point (h) (K14-5)** : dans **tous les modes**, l'extraction d'actions d'une transcription range la citation
  dans `recording_excerpts` (`proposal_id`, `excerpt`, `recording_id`, `created_at` ; migration
  `recordings.0004_excerpts`), déclarée **table propre au poste** (`RECORDINGS_STATION_TABLES`). Écriture dans
  `providers.run` (fichier de M), dans le même point de sauvegarde que la proposition (un refus retire les deux) ; la
  proposition ne porte que « Assistant « … » (fournisseur, modèle) — issue d'un enregistrement non partagé »
  (`RECORDING_EXCERPT_NOTICE`, `src/core/recordings/excerpt.ts`, constante de M en attendant `recordingShares.ts`) ;
  provenance de l'assistant gardée dans la mention, *choix réversible, à revoir*. Aucune écriture de M dans `proposals`
  hors de `proposals.create`. **Affichage chez l'auteur** : la transcription (`recordings.transcript`, champ `excerpts`)
  et l'écran des enregistrements (« Citations des actions extraites — gardées sur ce poste, jamais dans les
  propositions »).
- **ADK9-4, point (f)** : migration `recordings.0003_author_account` : `created_by_account_id` sur `recordings` et
  `recording_transcripts`, rempli à chaque création (import, capture, transcription : compte de l'appel). Anciennes
  lignes, règle prudente (*choix réversible, à revoir*, à signaler au propriétaire) : avant le passage en équipe (ou poste
  jamais passé en équipe) → profil du poste ; en mode équipe → compte au nom unique identique ; sinon `NULL` (« auteur
  inconnu »). Migrations 0001 et 0002 intactes (`migrations-frozen` réussi).
- **K14-11** : texte de la borne corrigé dans (b) : 4 Mio, `SHARED_CONTENT_MAX_BYTES` (`src/core/sync/protocol.ts`).
- **Preuves** (`tests/integration/recordings-excerpts.test.ts`, 3 tests) : extraction en mode individuel, passage en
  équipe, état initial, point, poste A inscrit, poste B qui rejoint ; nouvelle extraction en mode équipe ; acceptations
  sur A (opérations captées) et synchronisation : recherche brute de la citation dans **toutes** les tables → présente
  sur A dans `recording_excerpts` seulement ; **absente** de `proposals`, de `sync_ops` (non vide), du point et du poste
  B ; la proposition partie avec l'état initial porte la mention, son acceptation arrive sur B. Migration 0003 : poste
  jamais passé en équipe (profil) ; poste passé en équipe (avant : profil malgré un ancien nom ; après : nom unique ;
  homonyme et nom inconnu : `NULL`), enregistrements et transcriptions. Mutations : citation remise dans la
  proposition ; citation non rangée ; table non déclarée propre au poste ; compte auteur non rempli (import,
  transcription) ; règle (avant → nom ; après → profil ; homonyme → premier compte ; transcriptions oubliées) : **9 sur 9
  détectées**. Liste des tables propres au poste mise à jour dans `recordings.test.ts`.
- **Limites** : la publication des propositions d'une extraction en mode équipe (`recordingShares.publishProposals`)
  attend le lot du contrat unique : aujourd'hui, ces propositions restent sur le poste (méthodes `recordings.*` non
  captées). Hors de mon travail (coordination, ADK9-5) : citations déjà présentes dans `proposals` avant cette version,
  lignes d'historique des enregistrements. Écran : pas de parcours e2e propre (rendu vérifié par les types et l'API).

- **Vérifié** : `npm run verify` (09:53Z → 10:02Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier
  temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** : aucun chevauchement ; **2 425 tests réussis**, 34
  ignorés ; e2e **96 réussis**. `check-overlaps --chantier M` (10:02Z) : **0 bloquant** (verdict « incomplète » :
  branches sans base commune avec l'assemblage, hors M). Aucune question en attente.

## Moment C MC30 (LIV-20261002-1135-M, 2026-10-02) — compte rendu des parties 1 et 2

- **MC30-M-1** (réserve) : `excerpts` retiré de `TranscriptSummary` (résumés de `recordings.meeting` et
  `recordings.list`) et rendu seulement par `recordings.transcript` (`TranscriptDetail`). Test : en mode équipe, un compte
  qui a `recordings.meeting`, `recordings.list`, `meetings.get`, `projects.get` et `items.get` voit la réunion et son
  enregistrement sans la citation ; `recordings.transcript` lui est refusé (`FORBIDDEN`) ; résumés sans citation pour
  tous.
- **MC30-M-2** (réserve, choix prudent de la coordination) : la conservation qui vide le texte d'une transcription
  retire aussi les citations des propositions de ses extractions, dans la même transaction (même trace) ;
  `recordings.transcript` ne rend aucune citation pour une transcription supprimée, et l'écran ne les montre pas. Tests :
  conservation manuelle et automatique (à l'ouverture) → plus aucune ligne, recherche brute de la citation vide.
- **MC30-M-3** : compte auteur d'une capture testé (arrêt et récupération, `recordings.test.ts`).
- **MC30-M-4** : citations rendues par un composant (`TranscriptExcerpts.tsx`) et test de rendu sans navigateur
  (`tests/unit-web/recordings-excerpts.test.ts`) : texte seul (balises échappées), rien pour une transcription supprimée
  ni sans citation.
- **MC30-M-5 à M-8** : informations ; mention : `UNSHARED_RECORDING_MENTION` du contrat (`recordingShares.ts`) remplace
  mon doublon `RECORDING_EXCERPT_NOTICE` (fichier `src/core/recordings/excerpt.ts` retiré) ; la provenance de
  l'assistant reste devant la mention (*choix réversible, à revoir*, à confirmer par la coordination) ; (f) précisé
  (casse et espaces de bord ignorés).
- **Partie 2, K14V-1** : migration `recordings.0005_old_excerpts` : copie dans `recording_excerpts` la citation
  ancienne (« Assistant « … » (…) — « citation » ») des propositions des extractions d'une transcription, clé la
  proposition (`INSERT OR IGNORE`), **sans aucune écriture dans `proposals`**. Test : citation copiée une fois
  (`recording_id` compris), proposition sans citation ignorée, migration jouée deux fois sans effet, déclencheurs
  temporaires qui interdisent toute écriture dans `proposals` pendant la migration, `proposals` identique octet pour
  octet. Les tables du partage prendront donc `recordings.0006`.
- Mutations (`recordings-excerpts.test.ts`, `recordings.test.ts`, `unit-web/recordings-excerpts.test.ts`) : citations
  dans le résumé ; conservation sans retrait ; citations rendues pour une transcription supprimée ; capture sans compte
  auteur ; écran qui montre les citations d'une transcription supprimée ; 0005 sans copie ; 0005 non rejouable ; 0005
  qui écrit dans `proposals` : **8 sur 8 détectées**.
- **Partie 3** (lot K-14 publié) : `docs/CONTRACTS.md` §9 lu en entier ; contrat cédé ajouté à mes fichiers (demande
  M-12 pour le registre) ; tables du partage, déclaration et écrans : poussée suivante ; aucun gestionnaire
  `recordingShares.*` avant le commit de contrat de K.

- **Vérifié** : `npm run verify` (11:40Z → 11:49Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier
  temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** : aucun chevauchement ; **2 492 tests réussis**, 34
  ignorés ; e2e **97 réussis**. `check-overlaps --chantier M` (11:49Z) : **0 bloquant** ; un nouveau point à examiner
  (responsabilité de la coordination sur `recordingShares.ts`, demande M-12) ; verdict « incomplète » (branches sans
  base commune avec l'assemblage, hors M).

## Moment C MC30 (LIV-20261002-1135-M) — compte rendu de la partie 3 (lot K-14, premières pièces)

- **Migration `recordings.0006_shares`** (après la copie des citations anciennes ; 0001 à 0005 intactes) :
  - répliquées, métadonnées seulement : `recording_shares` (colonnes imposées de `sharesTable` : `id`, `project_id`,
    `kind`, `author_account_id`, `sha256`, `size`, `state` (états de `SHARED_CONTENT_STATES`), `state_at`,
    `state_by_account_id`, `retention_due_at`, `retention_auto` ; colonnes de M : `recording_id`, `version`,
    `meeting_date`, `recording_created_at`, `retention_days`, `retention_justification`, `created_at`),
    `recording_share_authorizations` (une ligne par réglage, la plus récente en vigueur ; *choix réversible, à
    revoir*), `recording_share_grants` ; aucune colonne `title|text|excerpt|transcript|summary`, aucune clé étrangère
    vers une table propre au poste (`recording_id` n'en est pas une) ;
  - propres au poste : `recording_share_contents` (colonnes imposées de `contentTable`, états de `SHARED_COPY_STATES`,
    clé (`share_id`, `direction`, `account_id`)) et `recording_share_outbox` (colonnes imposées de `outboxTable`).
- **Déclaration** (`src/backend/modules/recordings/index.ts`) : `replicatedTables`, `stationTables` complétées,
  `uncapturedMethods : ['recordings.*', …RECORDING_SHARE_READ_METHODS]`, `sharedContent` (exactement le §9.4 point 4),
  `stationEventKinds` = les cinq genres écrits par le module (`recording`, `recording_consent`, `recording_transcript`,
  `recording_retention`, `recording_capture` ; relevé des appels `record` du service).
- **Aucun gestionnaire `recordingShares.*`** (condition d'ordre K14L-14 : après le commit de contrat de K) ; vérifié
  par test. Écrans du partage et conservation portée : après les gestionnaires (rien à montrer tant que les méthodes
  répondent `UNSUPPORTED`).
- **Tests** : `tests/unit/recordings-shares-declaration.test.ts` (3 tests : déclaration, colonnes imposées sans texte ni
  clé vers une table propre au poste, états du contrat dans les contraintes, aucun gestionnaire) ; test K-12 de
  `recordings.test.ts` mis à jour. Mutations : titre de réunion ajouté ; clé étrangère vers `recordings` ; colonne
  imposée absente ; état de copie oublié ; file non déclarée propre au poste ; lectures captées ; `retire` hors de la
  file ; genre d'historique oublié : **8 sur 8 détectées**.

- **Vérifié** : `npm run verify` (11:53Z → 12:02Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier
  temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** : aucun chevauchement ; **2 495 tests réussis**, 34
  ignorés ; e2e **97 réussis**. `check-overlaps --chantier M` (12:02Z) : **0 bloquant** (à examiner : M-12 et UC
  partagés ; verdict « incomplète » : branches sans base commune avec l'assemblage, hors M).

## Moment C MC31 (LIV-20261002-1330-M, 2026-10-02) — compte rendu de la partie 1 et du résolveur

Revue lue en entier : `revues/2026-10-02-moment-C-MC31-M.md`. Migrations `recordings.0005` et `recordings.0006_shares`
corrigées **avant d'être figées** (jamais intégrées, donc modifiées en place).

- **MC31-M-1** : `meetingDate` retiré de `publish` et `meeting_date` de `recording_shares` (la date est lue dans
  l'enveloppe ou la réunion, §9.1 point 1 ; renvoi corrigé, MC32-M-5) ; `recordingCreatedAt` retiré des paramètres de `requestGrant` et `publish`, de
  `RecordingShareGrant` et des lignes répliquées (`recording_shares`, `recording_share_grants`). À la place :
  `coveringScope` (`RECORDING_SHARE_COVERING_SCOPES = ['future', 'past', 'grant']`), portée invoquée calculée à
  l'origine par le poste auteur, colonne `covering_scope TEXT NOT NULL CHECK (…)`. *Choix réversible, à revoir* : une
  indication à trois valeurs plutôt qu'un booléen, pour distinguer l'accord ponctuel. `tests/unit/contrat-k14.test.ts` :
  seules les lignes portant ces champs adaptées (autorisation de la coordination) ; cas refusés `date`, `heure`,
  `portée` inconnue.
- **MC31-M-2** : 0005 ne copie pas les citations d'une transcription dont `deleted_at` est posé (jointure
  `recording_transcripts … WHERE t.deleted_at IS NULL`, option (a)). Test : transcription vidée avant 0005, aucune ligne
  copiée, recherche brute → la citation n'est que dans `proposals` (traitée par la coordination, §9.1 point 13).
- **MC31-M-7** : `CHECK (kind IN ('transcript'))` retiré de 0006 (vérifié par test de déclaration).
- **MC31-M-3** : test de la garde `deleted_at` de `transcript()` (ligne de `recording_excerpts` laissée en place,
  transcription marquée supprimée → `excerpts: []`).
- **MC31-M-6** : test d'une proposition d'assistant hors enregistrement (`providers.run` sur un texte saisi, citation de
  même forme) : jamais copiée par 0005.
- **Partie 2 (en partie)** : `resolveRecordingSharesAccessTarget` (`src/backend/modules/recordings/service.ts`), appelé en
  tête du résolveur du module pour `recordingShares.*` : `shareId` → projet de la ligne répliquée ; `grantId` → projet
  de la demande ; sinon `projectId` donné ; sinon projet de l'enregistrement ; sinon aucune cible propre. Test
  MC31-K14C-9. En-tête de `recordingShares.ts` mis à jour (§9.5, `32639d5`). La vérification « l'enregistrement
  appartient au projet donné » dans `publish` et `requestGrant` sera écrite **avec les gestionnaires**, toujours
  bloqués par MC31-K14C-1 et -3 (K).
- **Partie 3** : la ligne `UC42.partage-enregistrements-module` du registre porte déjà `recordingShares.ts` et
  `tests/unit-web/recordings*.test.ts` (MC31-M-8, M-12) : rien à demander.
- **Mutations** (`recordings-excerpts`, `recordings-shares-declaration`, `contrat-k14`, `access-recording-shares`) :
  0005 sans filtre `deleted_at` ; garde de `transcript()` retirée ; 0005 copiant toute proposition ; `CHECK` sur `kind`
  remis ; `meeting_date` remis ; date remise dans le contrat ; résolveur sans `shareId`, sans `grantId`, sans
  `recordingId`, non branché : **11 sur 11 détectées**.
- **Vérifié** : tests ciblés (5 fichiers, 110 réussis) ; `npm run verify` (13:33Z → 13:43Z, `HOME`, `TMPDIR`, `XDG_*`
  et `npm_config_cache` dans un dossier temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** ; **2 538 tests
  réussis**, 34 ignorés. `check-overlaps --chantier M` (13:43Z) : **0 bloquant** (5 points à examiner ; verdict
  « incomplète » : branches sans base commune avec l'assemblage, hors M).
- **Ouvert** : gestionnaires `recordingShares.*`, écrans du partage et conservation portée (§9.4 point 6) après la levée
  de MC31-K14C-1 et -3.

## Moment C MC32 (LIV-20261002-1430-M, 2026-10-02) — compte rendu de la partie 1 (0006 avant le gel) et des mineurs

Revue lue en entier, suites comprises : `revues/2026-10-02-moment-C-MC32-M.md`. `recordings.0006_shares`, jamais
intégrée, est changée en place par un **nouveau commit** (aucune réécriture d'historique) ; 0001 à 0005 intactes.

- **MC32-M-4** : `CHECK (covering_scope IN (…))` retiré ; `covering_scope TEXT NOT NULL`, valeur validée par le contrat
  (`z.enum(RECORDING_SHARE_COVERING_SCOPES)`). Test : `not.toMatch(/CHECK \(covering_scope/)`.
- **MC32-M-2** : `requestGrant` porte `meetingId` (identifiant seul) ; colonne `meeting_id TEXT NOT NULL` dans
  `recording_share_grants`. Forme rendue `RecordingShareGrant` : `meetingId`, et `meetingTitle` lu **localement** si le
  compte choisi lit le projet, sinon `null` (mention neutre à l'écran). À l'origine, le gestionnaire vérifiera que
  l'enregistrement appartient au projet et à la réunion donnés.
- **MC32-M-1** : `publish` porte `authorizationRef`, colonne `authorization_ref TEXT NOT NULL` de `recording_shares` :
  identifiant de la ligne d'autorisation du responsable en vigueur à l'origine pour `future` et `past`, de la demande
  acceptée pour `grant` (*choix réversible, à revoir* : une seule colonne pour les deux sortes de référence). Règle du
  gestionnaire écrite au contrat : refus au point d'un partage fait sous une autorisation retirée ou remplacée (référence
  qui n'est plus celle en vigueur pour la portée invoquée, ou demande qui n'est plus acceptée) ; limite « portée
  vérifiable à l'origine seulement » rappelée dans le contrat (renvoi au §9.1 point 1). Le test « autorisation à venir
  retirée puis réactivée, origine en retard refusée au point » viendra **avec les gestionnaires**.
- `tests/unit/contrat-k14.test.ts` : seules les lignes portant ces champs adaptées (autorisation de la coordination) :
  fixture `publish` (`authorizationRef`), cas refusé `sansReference`, formes de `requestGrant` (avec `meetingId` ;
  sans `meetingId` refusée). `check-overlaps` signale ce fichier « hors attribution » : demande **M-13**.
- **MC32-M-5** : en-tête de `recordingShares.ts` (« ni titre ni date de réunion, ni date de l'enregistrement, R-46 D
  confirmée » ; « le titre et la date voyagent dans le contenu ») ; renvoi de la fiche corrigé (§9.1 point 1).
- **MC32-M-6** : test de déclaration : **liste fermée** des colonnes des trois tables répliquées (toute colonne
  nouvelle, quel que soit son nom, échoue) ; garde-fou **par type** des paramètres captés (toute chaîne dont le motif
  reconnaît une date ou une heure, quel que soit son nom) : seule `publish.retention.dueAt` est admise ; témoins
  `recordedAt` et motif de date réécrit.
- **Audit de recette Windows (§4.2)** : `tests/e2e/connectors-mail.spec.ts` et `tests/e2e/recordings-micro.spec.ts`
  lisent la disponibilité **réelle** du coffre par l'application (`vaultAvailable` d'une connexion créée désactivée,
  adresse locale jamais contactée) et attendent strictement : sans coffre, refus du secret, aucune commande vers les
  serveurs simulés ; avec coffre, secret enregistré, test de la messagerie contre le seul serveur IMAP simulé local
  (`EXAMINE "INBOX"`, aucun `FETCH`, rien vers SMTP) ; pour la transcription, connexion non activable sans test réussi
  (raisons d'activation vérifiées), aucun envoi. **Limite** : la branche « avec coffre » n'est pas exécutée ici
  (raison corrigée au moment C MC33, MC33-M-6 : sous Linux, le chargeur Electron de Playwright impose
  `--password-store=basic` à toute application lancée par `_electron.launch` — `playwright-core`,
  `lib/server/electron/loader.js` —, même avec un trousseau ; le relecteur l'a exécutée par une copie lancée avec
  `launchAvecCoffre` (`tests/qualite/aides.ts`) sous un trousseau réel : réussie) ; elle le sera par la recette Windows.
- **Mutations** (`recordings-excerpts`, `recordings-shares-declaration`, `contrat-k14`, `access-recording-shares`) :
  `CHECK` de `covering_scope` remis ; `authorization_ref` retirée ; `meeting_id` retirée ; colonne `recorded_on`
  ajoutée (M6 de la revue) ; paramètre `recordedAt` ajouté à `publish` (M7) ; `meetingId` retiré du contrat ;
  `authorizationRef` retiré du contrat : **7 sur 7 détectées**.
- **Vérifié** : tests ciblés (5 fichiers, 90 réussis, 1 ignoré) ; `npm run typecheck` sans erreur ; e2e ciblés
  (`connectors-mail`, `recordings-micro`) : **2 réussis** ; `npm run verify` (14:28Z → 14:37Z, `HOME`, `TMPDIR`, `XDG_*`
  et `npm_config_cache` dans un dossier temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** ; **2 542 tests
  réussis**, 34 ignorés ; e2e **97 réussis**, 1 ignoré. `check-overlaps --chantier M` (14:37Z) : **1 bloquant nouveau**
  `HORS_ATTRIBUTION` sur `tests/unit/contrat-k14.test.ts` (lignes autorisées ; M-13), 5 à examiner ; verdict
  « incomplète » (branches sans base commune, hors M).
- **Suite** : gestionnaires `recordingShares.*` (§9.4) en commits séparés, avec MC32-K-2 (compte attendu = compte choisi
  si `tokenAccountId` est `null`), le test de MC32-M-1 et MC32-M-8 (branches `projectId` et `grantId` par le
  dispatcher).

## Moment C MC32 (LIV-20261002-1430-M) — compte rendu de la partie 3 (gestionnaires `recordingShares.*`)

Commit séparé de celui des migrations (`5804da2`), comme demandé : la coordination peut intégrer les migrations seules.

- **Gestionnaires** : `src/backend/modules/recordings/shares.ts` (`RecordingShareService`), enregistrés par le module
  `recordings` (`index.ts`) pour les 16 méthodes du contrat (test de déclaration : exactement ces 16).
  - **Mode individuel** : toute opération refusée (`FORBIDDEN`, `individual_mode`) ; l'aperçu le dit.
  - **Origine** (appel non rejoué) : enregistrement de ce poste, du projet donné (MC31-K14C-8) et, pour `requestGrant`,
    de la réunion donnée (MC32-M-2) ; auteur = compte choisi (`not_author`, `unknown_author`) ; accord d'enregistrement
    en vigueur (`consent_withdrawn`) ; portée invoquée et référence de l'autorisation en vigueur recalculées
    (`scope`, `no_authorization`) ; enveloppe recalculée (titre et date lus dans la réunion) : empreinte et taille
    comparées aux paramètres (`CONFLICT` si la transcription a changé), borne `SHARED_CONTENT_MAX_BYTES` ; ligne
    `published` écrite dans la transaction (§9.1 point 4), retirée à l'arrêt, à la purge et au retrait.
  - **Rejeu** : aucune table propre au poste lue ni écrite ; portée nommée contrôlée dans les tables répliquées
    (**MC32-M-1** : référence = autorisation en vigueur et portée active ; demande référencée acceptée pour cet
    enregistrement et ce projet).
  - **File seulement** (`flagConsentWithdrawn`, `retire`) : à l'origine, élément de file exigé (`outboxCallMatches`,
    compte choisi = compte attendu), retiré dans la transaction ; sinon `queue_only`.
  - **Échéance de `retire`** : `session.clockNow()` à l'origine et au point (source `point` ou non dite), jamais au
    rejeu `received`.
  - **`enqueueShareCall`** : ajout à la file dans la transaction de l'écriture locale ; compte attendu = titulaire du
    jeton, ou **compte choisi** s'il est inconnu (**MC32-K-2**) ; jamais de refus faute de titulaire. Pas encore branché
    sur le retrait d'accord ni sur la conservation : tranche suivante (écrans, conservation portée).
  - **Lectures** : `authorization` ; `grants` (responsable : toutes ; sinon les siennes ; `meetingTitle` lu localement
    si le compte lit le projet, sinon `null`) ; `list` (masquage MC24 par la décision de `projects.get`, lue dans
    `access.myPermissions` sans trace de refus ; date de la réunion à l'origine seulement) ; `received` et `content`
    (copies du compte choisi ; texte d'une copie `held` seulement, enveloppe lue strictement) ; `preview` (refus,
    portée et référence, version, empreinte et taille de l'enveloppe, point, lecteurs, borne, limites dont les
    sauvegardes du point).
  - Historique : genres répliqués `recording_share`, `recording_share_authorization`, `recording_share_grant` ;
    `events.data` : identifiants, version et portée seulement (vérifié par recherche brute).
- **Contrat** (additif) : `RecordingSharePreview` porte `authorizationRef`, `version`, `contentSha256` (ce que l'écran
  passe à `publish`).
- **MC32-M-8** : branches `grantId` et `projectId` du résolveur **retirées** avec un commentaire (option de la revue) :
  le dispatcher ne les atteint jamais (`decideGrant` : administration ; `publish`, `requestGrant` : règle `project()`).
  Test MC31-K14C-9 adapté (ces paramètres ne donnent plus de cible).
- *Choix réversibles, à revoir* :
  - référence d'autorisation **stricte** : elle doit être la ligne en vigueur ; un réglage qui change l'autre portée
    remplace aussi la référence (partage en préparation à refaire) ; un réglage identique n'écrit rien ;
  - date d'effet d'une portée gardée tant qu'elle reste active, reposée à sa réactivation ;
  - application automatique de la conservation d'un partage refusée (`VALIDATION`) tant que le réglage du
    responsable n'existe pas ;
  - élément de file devenu sans objet (partage déjà arrêté) : refus `not_active`, l'élément reste dans la file (point
    ouvert du §9.6 : présenté par K).
- **Tests** : `tests/integration/recordings-shares.test.ts` (9 tests) : mode individuel ; partage complet et
  recherche brute ; auteur, auteur inconnu, accord retiré ; demande (réunion et projet vérifiés, décidée une fois,
  demande en attente ou refusée sans effet au rejeu) ; **MC32-M-1** au rejeu (autorisation « à venir » retirée puis
  réactivée : référence périmée refusée `scope`, référence en vigueur acceptée, portée retirée `no_authorization`) ;
  file seulement et MC32-K-2 ; échéance de `retire` (origine, point, heure de l'opération ignorée, `received`) ;
  copies reçues et masquage ; **bout à bout avec un vrai point** : partage capté (`sync_ops`), accepté au point, reçu par
  B, sans texte ni titre hors de l'objet réunion du noyau (R-48) ; **origine en retard** : Lou (administratrice) retire
  puis réactive « à venir » sur B, A partage avec l'ancienne référence → opération **refusée au point**
  (`sync_ops.state = 'refused'`), aucune ligne au point.
- **Mutations** (`recordings-shares`, `recordings-shares-declaration`) : référence non comparée ; demande acceptée non
  exigée ; échéance contrôlée au rejeu reçu ; échéance jamais contrôlée ; échéance sur `now()` ; file seulement
  ignorée ; élément non retiré ; auteur non vérifié ; accord non vérifié ; empreinte non vérifiée ; contenu publié
  gardé à l'arrêt ; compte attendu toujours le compte choisi ; jamais masqué ; copies de tous les comptes ; réunion non
  vérifiée ; réglage identique écrit ; portée d'origine ignorée ; mode individuel admis ; auteur déclaré non vérifié ;
  date d'effet reposée à chaque réglage : **20 sur 20 détectées** (dont 3 après ajout de tests ; une mutation
  équivalente remplacée).
- **Vérifié** : tests ciblés (`recordings-shares`, `recordings-shares-declaration`, `recordings-excerpts` : 24 réussis) ;
  `npm run typecheck` sans erreur ; `npm run verify` (14:53Z → 14:57Z, dossier temporaire court redirigé, retiré
  ensuite) → **code 1** : **1 échec**, le test de la coordination « K-14 : méthodes non livrées sur l'application
  réelle » (`tests/unit/contrat-k14.test.ts`), attendu puisque les gestionnaires existent désormais (demande **M-14**) ;
  **2 550 tests réussis**, 34 ignorés ; `verify` s'arrête avant les e2e : e2e lancés à part (construction puis
  `run-e2e`, 14:57Z → 15:03Z, sur l'arbre du commit `419951e`) → **code 0** : e2e **97 réussis**, 1 ignoré. `check-overlaps --chantier M` (14:58Z) : 1 bloquant
  `HORS_ATTRIBUTION` (`contrat-k14.test.ts`, lignes autorisées, M-13), 5 à examiner.

## Moment C MC33 (LIV-20261002-1530-M, 2026-10-02) — compte rendu : dernier changement de 0006 avant le gel

Revue lue en entier, suites comprises : `revues/2026-10-02-moment-C-MC33-M.md`. Nouveau commit, sans réécriture.
**Ordre des commits** : les gestionnaires (`419951e`, `81bbe0f`) ont été poussés **avant** cette relance, sur le commit
des migrations relu (`5804da2`) ; ce commit-ci (0006) vient donc après eux sur la branche. Les gestionnaires ne
dépendent d'aucune des contraintes retirées.

- **MC33-M-3** : `CHECK (state IN (…))` retirés de `recording_shares` et de `recording_share_grants` ; plus aucune
  contrainte `CHECK` à liste de valeurs dans les trois tables répliquées (`kind`, `covering_scope`, `state` validés par
  le contrat ; règle du §9.1 point 1). La table propre au poste `recording_share_contents` garde sa liste d'états.
  Test de déclaration adapté : aucune `CHECK (<colonne> IN ('…` dans une table répliquée (au lieu d'exiger les listes).
- **MC33-M-2** : liste fermée des chemins de paramètres de chaque méthode captée (`CAPTURED_PATHS`, tout type compris ;
  témoin `recordedAtMs` en nombre).
- **MC33-M-6** : raison de la limite e2e corrigée dans le compte rendu MC32 (chargeur Electron de Playwright,
  `--password-store=basic` ; essai du relecteur par `launchAvecCoffre`) ; assertion de `connectors-mail.spec.ts` qui ne
  pouvait pas échouer remplacée par la présence de `LOGIN "<identifiant>" "***"` (le mot de passe du coffre a bien été
  envoyé ; motif vérifié sur la ligne du journal citée par la revue). Branche « avec coffre » toujours non exécutable
  ici (même raison).
- **Mutations** (`recordings-shares-declaration`) : `CHECK` d'état remis sur les partages ; sur les demandes ; nombre
  `recordedAtMs` ajouté à `publish` (M7 de la revue) : **3 sur 3 détectées**.
- **Vérifié** : `npm run verify` (15:33Z → 15:37Z, dossier temporaire court redirigé, retiré ensuite) → **code 1** :
  **1 échec**, toujours le test « méthodes non livrées » de la coordination (gestionnaires présents, demande **M-14**) ;
  **2 561 tests réussis**, 34 ignorés ; `verify` s'arrête avant les e2e : e2e ciblés (`connectors-mail`,
  `recordings-micro`, après construction) → **2 réussis** (15:37Z). `check-overlaps --chantier M` (15:37Z) : 1 bloquant
  `HORS_ATTRIBUTION` (`contrat-k14.test.ts`, M-13, autorisé par la coordination), 5 à examiner.
- **Suite** (commit séparé) : MC33-M-1 (échéance depuis le partage), MC33-M-4 (a) et (b), MC33-M-5 dans les
  gestionnaires.

## Moment C MC33 (LIV-20261002-1530-M) — compte rendu : suites des gestionnaires (commit séparé)

Commit séparé de celui de 0006 (`b45f677`) ; aucune migration touchée.

- **MC33-M-1** (option (a) de la coordination) : `publish` exige que `dueAt − durationDays` tombe à l'heure du partage
  (`now()`, heure de l'opération, la même au rejeu), avec une marge pour la préparation (*choix réversible, à revoir* :
  une heure avant, cinq minutes après), sinon `VALIDATION` (champ `retention.dueAt`). Contrat : base de l'échéance
  écrite sur `recordingShareRetentionSchema`. Test : partage deux jours après l'enregistrement ; échéance comptée
  depuis l'enregistrement refusée ; depuis le partage acceptée, `dueAt − durationDays` = `createdAt` du partage
  exactement, différent de l'heure de l'enregistrement.
- **MC33-M-4 (a)** : la référence n'est plus comparée par identité de ligne : pour la portée invoquée, la ligne
  référencée doit l'avoir active **avec la même date d'effet** que l'autorisation en vigueur (un réglage de l'autre
  portée ne périme plus la référence ; une portée retirée puis réactivée, si). Remplace le choix « référence stricte »
  du compte rendu MC32. Test : « anciens » réglé après la préparation, partage `future` accepté au point.
- **MC33-M-4 (b)** (*choix réversible, à revoir*) : un réglage dont l'heure ne dépasse pas celle du réglage en vigueur
  (horloge en retard) est refusé (`CONFLICT`) à l'origine et au point, admis au rejeu reçu : l'ordre accepté au point
  est strictement croissant. Test : origine, point, reçu.
- **MC33-M-5** : `requestGrant` vérifie partout (origine et rejeu) que `meetingId` désigne une réunion non supprimée du
  projet donné (`items`, type au trait `meeting`). Test au rejeu : objet « action », réunion d'un autre projet,
  identifiant inconnu refusés ; réunion du projet acceptée.
- **Mutations** (`recordings-shares`, `recordings-shares-declaration`) : échéance non vérifiée ; référence par identité
  de ligne ; date d'effet non comparée ; ordre des réglages non vérifié ; ordre vérifié au rejeu reçu ; réunion du
  projet non vérifiée ; réunion vérifiée à l'origine seulement ; trait « réunion » non vérifié : **8 sur 8 détectées**.
- **Vérifié** : `recordings-shares` 10 réussis ; `npm run typecheck`, `lint:boundaries` conformes ; `npm run verify`
  (15:41Z → 15:44Z, dossier temporaire court redirigé, retiré ensuite) → **code 1** : **1 échec**, le test « méthodes
  non livrées » de la coordination (M-14) ; **2 562 tests réussis**, 34 ignorés ; e2e non relancés (`verify` s'arrête
  avant ; aucun fichier e2e ni écran touché depuis les 2 e2e ciblés de 15:37Z). `check-overlaps --chantier M` (15:45Z) :
  1 bloquant `HORS_ATTRIBUTION` (`contrat-k14.test.ts`, M-13), 5 à examiner.
- **Suite** : file branchée sur le retrait d'accord et la conservation ; écrans du partage (§9.4 point 6).

## Moment C MC34 (LIV-20261002-1700-M, 2026-10-02) — compte rendu des points 1 à 4

Revues lues en entier, suites comprises : `revues/2026-10-02-moment-C-MC34-M-gel.md` et `…-MC34-M-gestionnaires.md`.
M intégré (`c90a02b`) ; `recordings.0005` et `0006` figées : **aucune migration touchée** (vérifié : `migrations-frozen`
réussit). MC34-M-1 : rien de changé d'ici la réponse du propriétaire à R-48.

1. **MC34-M-4** : `sweepInactivePublished` retire, **hors rejeu** (`outsideOperation`, appel non capté), les lignes
   `published` des partages non actifs ; appelée à l'ouverture de l'espace (`onSessionOpen`) et, après chaque
   changement d'état d'un partage (notice de l'historique, après validation), dans une tâche différée hors de
   l'opération (`watchInactivePublished`). Le rejeu n'écrit toujours aucune table propre au poste. Test : purge reçue →
   ligne gardée pendant le rejeu, retirée ensuite ; partage non actif à l'ouverture → ligne retirée.
2. **MC34-M-3** : au rejeu reçu du point (`replaySource === 'received'`, voir **M-15** sur le nom `station`), plus de
   contrôle de l'état local : portée (`checkNamedScope`), réunion du projet, état de départ (`stop`, `purge`,
   `flagConsentWithdrawn`, `retire`), demande déjà décidée, ordre des réglages, échéance. Gardés : mode équipe, auteur
   égal au compte de l'opération, base de l'échéance (heure de l'opération), validation des paramètres. Un refus au
   rejeu reçu est **signalé comme divergence** (`details.divergence: true`, message « Divergence : opération acceptée au
   point, refusée sur ce poste — … »). Sans source dite (`null`, K aujourd'hui) : contrôles gardés (limite écrite au
   §9.4 point 5). Tests avec la source posée à la main.
3. **MC34-M-6** : marge ramenée à 10 minutes avant et 5 minutes après ; tests à −11 et +6 minutes refusés, −9 et +4
   acceptés.
4. **MC34-M-2** : tests des cinq garde-fous (auteur de `stop` et `purge` à l'origine, `stop` rejoué par un non-auteur,
   `flagConsentWithdrawn` rejoué par un autre compte, `grants` d'un non-responsable, portée `grant` avec la demande d'un
   autre enregistrement à l'origine et au point). **MC34-M-7** : réglage identique rejoué : ligne écrite, dates d'effet
   gardées (plus de « Rejeu divergent »). **MC34-M-8** : une seule définition du lecteur (décision de `projects.get`) :
   `received` masque la date, `content` refuse (`FORBIDDEN`) au compte qui ne lit pas le projet ; test adapté (puis
   rendu après attribution de la lecture du projet). **MC34-M-9** : `retire` direct refusé `queue_only` avant comme après
   l'échéance (file contrôlée avant l'échéance). **MC34-MG-1** : test de comportement : valeurs inconnues de `kind`,
   `covering_scope` et `state` acceptées par les deux tables répliquées. **MC34-MG-5** : les 10 opérations captées
   refusées `individual_mode`, rien d'écrit dans les cinq tables.
5. **MC34-M-5** et **MC34-M-10** : en attente de l'exécuteur de file de K (relance).

- **Mutations** (`recordings-shares`, `recordings-shares-declaration`) : `CHECK(` sans espace sur les demandes (G2) ;
  `check` en minuscules sur les partages (G3) ; X1, X5, X6, X7, X8 de la revue ; portée, réunion, état de départ et
  demande décidée recontrôlés au rejeu reçu ; divergence non signalée ; retrait après réception absent ; retrait à
  l'ouverture absent ; marge d'une heure ; réglage identique non écrit au rejeu ; date de la copie sans lecture ; texte
  sans lecture ; échéance contrôlée avant la file ; `publish` sans contrôle du mode équipe (G8) : **20 sur 20
  détectées**.
- **Vérifié** : `recordings-shares` 16 réussis ; déclaration 6 réussis ; `npm run typecheck` sans erreur ; `npm run
  verify` (16:33Z → 16:42Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier temporaire court
  `/tmp/mXXXX`, retiré ensuite) → **code 0** ; **2 576 tests réussis**, 34 ignorés ; e2e **97 réussis**, 1 ignoré.
  `check-overlaps --chantier M` (16:42Z) : **0 bloquant** (CH-47 inscrite), 5 à examiner (UC partagés) ; verdict
  « incomplète » (branches sans base commune, hors M).

## Moment C MC35 (LIV-20261002-1800-M, 2026-10-02) — compte rendu

Revue lue en entier, suites comprises : `revues/2026-10-02-moment-C-MC35-M.md`. `791b5c0` intégré ; M-15 répondue
(`received`). Aucune migration : 0006 (figée) suffit, aucune colonne ne manque.

- **MC35-M-1** (§9.4 point 5) : au rejeu reçu, rang des états (`active` < `stopped`, `consent_withdrawn` < `purged`,
  `retired`) ; seule une transition vers un rang supérieur s'applique ; même rang ou recul : opération **ignorée**, rien
  n'est écrit, refus `CONFLICT` (`details.backward`) signalé comme divergence (« Écart avec le point » chez K) ; une
  demande décidée n'est jamais quittée. Tests : purge locale puis arrêt reçu → reste `purged`, écart signalé ; même rang
  ignoré ; vers l'avant appliqué ; décision reçue contraire ignorée, demande en attente décidée ; **bout à bout** (vrai
  point, deux postes) : Lou purge sur B, Camille arrête sur A envoyé d'abord → `purged` au point, sur A et sur B.
- **MC35-M-2** (§9.4 point 5) : `setAuthorization` porte `futureSince` et `pastSince` (dates d'état, admises dans les
  paramètres captés : listes fermées du test de déclaration mises à jour), calculées à l'origine
  (`authorizationSinces`, exporté du contrat pour l'écran) ; vérifiées à l'origine et au point (`checkSince` : `null`
  pour une portée inactive ; date en vigueur pour une portée qui reste active ; pour une portée (ré)activée, heure du
  réglage à 10 min / 5 min près et postérieure au réglage en vigueur) ; reprises telles quelles au rejeu reçu.
  *Choix réversible* : facultatives dans le schéma, exigées par le gestionnaire (demande **M-16**). Tests : dates
  absentes ou incohérentes refusées ; réglage local de B (t1) puis réglage du point (t2) reçu → date d'effet t2, non
  t1 ; au point, ce même réglage, incohérent avec l'état local, est refusé ; **bout à bout** : réglage de B refusé au
  point (`sync_ops` `refused`), B finit avec la date d'effet du point.
- **MC35-M-4** : commentaire du test corrigé (K pose la source depuis MC35).
- **Mutations** (`recordings-shares`, `recordings-shares-declaration`) : recul admis au rejeu reçu ; même rang admis ;
  demande décidée quittée ; dates recalculées localement ; dates non exigées ; date gardée non comparée ; marge de la
  date d'effet absente ; date admise pour une portée inactive : **8 sur 8 détectées**.
- **Suite** : MC34-M-5 et M-10 avec l'exécuteur de file de K ; écrans du partage (§9.4 point 6).
- **Vérifié** : `recordings-shares` 18 réussis ; déclaration et `contrat-k14` 26 réussis ; `npm run typecheck` sans
  erreur ; `npm run verify` (17:28Z → 17:37Z, `HOME`, `TMPDIR`, `XDG_*` et `npm_config_cache` dans un dossier
  temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** ; **2 587 tests réussis**, 34 ignorés ; e2e **97
  réussis**, 1 ignoré. `check-overlaps --chantier M` (17:37Z) : **0 bloquant**, 5 à examiner (UC partagés) ; verdict
  « incomplète » (branches sans base commune, hors M).

## Moment C MC36 (LIV-20261003-1739-M, 2026-10-03) — compte rendu

Revue lue en entier, suites comprises : `revues/2026-10-03-moment-C-MC36-M.md`. `28c5cef` intégré. Aucune migration.

**Correction d'une annonce** (MC36-M-3) : le compte rendu MC35 annonçait « 8 sur 8 » mutations détectées ; le
relecteur n'en a reproduit que 5 sur 8 : la marge (X7) et l'ordre (X6) de la date d'effet n'étaient pas isolés par un
test (mon cas de test violait les deux gardes à la fois), le rang de `retired` (X3) n'était exercé par aucun test, et le
refus « dates exigées » (X8) était masqué par `checkSince`. Mes mutations du MC35 étaient d'autres variantes, d'où
l'annonce inexacte. Les cas qui les isolent sont ajoutés ci-dessous.

1. **MC36-M-1** (§9.4 point 5, « Précisions du moment C MC36 » (a)) : pour une **demande**, au rejeu reçu, la décision du
   point s'applique même sur une demande déjà décidée ici ; l'écart est consigné par un événement **propre au poste**
   `recording_share_gap` (genre ajouté à `stationEventKinds`, jamais compté dans la comparaison des historiques ;
   *choix réversible, à revoir* : un écart appliqué ne peut pas être signalé par un refus, qui annulerait
   l'écriture). « Vers l'avant seulement » reste la règle des partages. Au point, une demande décidée reste refusée.
   Test **E2 bout à bout** (vrai point, deux postes) : Lou accepte sur B, Camille refuse sur A, envoyé d'abord → `refused`
   au point, sur A et sur B ; décision de B `refused` au point ; un écart consigné sur B, aucun au point.
2. **MC36-M-2** (précision (c)) : **limite écrite, non codée** : la lecture du refus d'une opération locale n'est pas
   encore exposée par K ; d'ici là, une ligne d'autorisation dont l'opération locale a été refusée au point peut rester
   « en vigueur » sur le poste (aperçu et contrôles d'origine) si elle est plus récente que le dernier réglage reçu.
   **Aucune fuite** : le point refuse tout partage fait sous cette référence (`no_authorization`). Test E3 et choix de la
   ligne en vigueur parmi les lignes reçues et les lignes locales non refusées : dès que K expose la lecture.
3. **M-16 (a)** : `futureSince` et `pastSince` **obligatoires** dans le schéma ; ligne de refus de la forme ancienne
   `{ future, past }` ajoutée à `tests/unit/contrat-k14.test.ts` (seule ligne, exception CH-47 étendue) ; branche de
   calcul local au rejeu reçu **retirée** (MC36-M-5) ; refus « dates exigées » du gestionnaire retiré (le schéma le
   tient). Tests : forme ancienne et dates partielles refusées.
4. **MC36-M-4** (précision (b)) : au rejeu reçu, même état → ignoré **sans** écart ; état latéral de même rang
   (`stopped` ↔ `consent_withdrawn`) → l'état du point s'applique, écart consigné ; recul ou autre état final →
   ignoré et signalé (refus compté par K) ; libellé du refus précisé (« ou quitterait un état final ») ; test réécrit,
   commentaires justes. **MC36-M-3** : cas isolés : marge seule, ordre seul, `stopped` + `retire` reçu → `retired`,
   `retired` + `purge` reçue → reste `retired` (écart signalé), dates partielles. **MC36-M-6** : horloge du test fixée
   d'après `updatedAt` du réglage en vigueur.
- **Mutations** (`recordings-shares`, `recordings-shares-declaration`, `contrat-k14`), dont les quatre que la revue a
  trouvées non détectées : décision du point non appliquée sur une demande décidée ; écart de demande non consigné ;
  même état signalé comme écart ; latéral ignoré ; écart latéral non consigné ; `retired` au rang 1 (X3) ; marge de la
  date d'effet absente (X7) ; ordre de la date d'effet absent (X6) ; état final quitté (rang 2 traité comme latéral) :
  **9 sur 9 détectées**. X8 (refus « dates exigées ») : sans objet, le refus est retiré (schéma).
- **Hors de mes fichiers** : l'écart est inscrit avec l'action existante `updated` (« Modification »), son résumé dit
  « Écart avec le point : … » ; libellé propre et libellés des actions du partage demandés (**M-17**).
- **Vérifié** : `recordings-shares` 19 réussis, déclaration et `contrat-k14` 26 réussis, `history-libelles` réussi ;
  `npm run typecheck` sans erreur. Un premier `verify` (17:46Z → 17:50Z) a échoué sur `history-libelles` (action `gap`
  sans libellé) : corrigé par l'action `updated` (M-17). `npm run verify` (17:51Z → 18:00Z, `HOME`, `TMPDIR`, `XDG_*` et
  `npm_config_cache` dans un dossier temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** ; **2 622 tests
  réussis**, 34 ignorés ; e2e **97 réussis**, 1 ignoré. `check-overlaps --chantier M` (18:00Z) : **0 bloquant**, 5 à
  examiner (UC partagés) ; verdict « incomplète » (branches sans base commune, hors M).
- **Suite** : MC36-M-2 (E3) dès que K expose la lecture du refus ; MC34-M-5 et M-10 avec l'exécuteur de file de K ;
  écrans du partage (§9.4 point 6).

## Moment C MC38 (LIV-20261003-1935-M, 2026-10-03) — compte rendu

Revue lue en entier, suites comprises : `revues/2026-10-03-moment-C-MC38-M.md` (et, pour la variante V2, la section
K-20 de `revues/2026-10-03-moment-C-MC37-K-depot.md`). `d54ef89` intégré. Aucun code de production changé dans ce passage :
tests et fiche seulement.

1. **MC38-M-4** : le test bout à bout passe à la variante V2 : Lou **choisie** sur B après la jonction ; assertion de la
   revue MC37-K (aucun texte ni titre dans une table répliquée, `events.data` ou les paramètres captés de `sync_ops`, au
   point, sur B et sur C ; sur B, seule ligne qui porte le texte : la copie `received`, `held`, de Lou ; Lou lit le
   projet ; `recordingShares.content` rend le texte) ; **poste C** d'un compte qui ne lit qu'un autre projet (Max) :
   aucune ligne `received`, aucun texte ; **après la purge** : plus aucun texte sur B hors `items` et `events`.
2. **MC38-M-2** : la lecture de K par identifiant créé n'est pas encore dans l'assemblage (`sync.operationState` ne
   prend que l'identifiant de l'opération) ; **limite gardée** (MC36-M-2, compte rendu MC36) ; MC36-M-2 et le test E3
   dès qu'elle existe, sans migration de M.
3. **MC38-M-1 / M-17 (a)** : l'écart appliqué reste dans l'historique du projet ; l'action reste `updated` jusqu'à
   l'intégration des libellés de la coordination (aucun libellé `gap` dans `action-labels.ts` à `5db53ba`), puis `gap`.
4. **MC38-M-3** : cas « marge haute seule » (date d'effet 6 minutes après l'heure du réglage, ordre respecté) ajouté.
- **Mutations** : marge haute de la date d'effet absente (M7 de la revue) : détectée ; texte d'une copie rendu à un
  autre compte (`content` sans filtre du compte) : non détectée au premier passage, assertion ajoutée (la copie de Max
  n'est pas rendue au responsable, `NOT_FOUND`), puis détectée : **2 sur 2 détectées après correction**.
- **Vérifié** : `recordings-shares` 19 réussis ; `npm run verify` (19:38Z → 19:47Z, `HOME`, `TMPDIR`, `XDG_*` et
  `npm_config_cache` dans un dossier temporaire court `/tmp/mXXXX`, retiré ensuite) → **code 0** ; **2 661 tests
  réussis**, 34 ignorés ; e2e **97 réussis**, 1 ignoré. `check-overlaps --chantier M` (19:47Z) : **0 bloquant**, 5 à
  examiner (UC partagés) ; verdict « incomplète » (branches sans base commune, hors M).
- **Suite** : MC34-M-5 (R-46 B) et M-10 avec l'exécuteur de file de K (intégré) ; MC36-M-2 et E3 dès la lecture de K par
  identifiant créé ; action `gap` après les libellés ; écrans du partage (§9.4 point 6).

## Libellés du partage intégrés (LIV-20261003-2012-M, 2026-10-03) — compte rendu

- **MC38-M-1** : l'écart appliqué au rejeu reçu est inscrit avec l'action `gap` (« Écart avec le point », libellé de la
  coordination ; genre `recording_share_gap`), au lieu de `updated`. Le garde-fou `history-libelles` la lit et la trouve.
- Le reste de LIV-20261003-1935-M reste dû (MC36-M-2 et E3 après la lecture de K par identifiant créé ; MC34-M-5 et
  M-10 avec l'exécuteur de file ; écrans).
- **Vérifié** : `npm run verify` (20:11Z → 20:20Z, dossier temporaire court redirigé, retiré ensuite) → **code 0** ;
  **2 662 tests réussis**, 34 ignorés ; e2e **97 réussis**, 1 ignoré (`history-libelles` et `recordings-shares`
  compris). `check-overlaps --chantier M` (20:20Z) : **0 bloquant**, 5 à examiner (UC partagés).

## Moment C MC40 (LIV-20261003-2120-M, 2026-10-03) — compte rendu

Revue lue en entier, suites comprises : `revues/2026-10-03-moment-C-MC40-M.md` (levée). Tests seulement.

- **MC40-M-1** : dans le bout à bout, le texte est cherché **sans exclusion** au point, sur B et sur C (attendu : `[]`,
  sauf `['recording_share_contents']` sur B) ; l'exclusion de `items` et `events` ne reste que pour le titre (objet
  réunion du noyau, limite MC32-M-7, R-48).
- **MC40-M-2** : après la purge, le titre est aussi cherché sur B (hors `items` et `events`) : absent ; le texte, sans
  exclusion : absent.
- **MC36-M-2 et E3** : en attente de l'intégration de K `6835ace`, annoncée par la coordination.
- **Vérifié** : bout à bout réussi ; `npm run verify` (21:23Z → 21:31Z, dossier temporaire court redirigé, retiré
  ensuite) → **code 0** ; **2 664 tests réussis**, 34 ignorés ; e2e **97 réussis**, 1 ignoré. `check-overlaps --chantier
  M` (21:31Z) : **0 bloquant**, 5 à examiner (UC partagés).

## Moment C MC41 (LIV-20261003-2220-M, 2026-10-03) — compte rendu

Revue lue en entier, suites comprises : `revues/2026-10-03-moment-C-MC41-M.md` (levée). Aucune migration.

- **MC36-M-2** (précision (c) du §9.4 point 5, choix MC38-M-2) : la ligne d'autorisation en vigueur est choisie parmi les
  lignes dont l'opération locale n'a pas été refusée par le point (`refusedAuthorizations` : lecture
  `sync.operationState({ createdId })` de K, de la plus récente à la première non refusée), dans `setAuthorization`
  (dates d'effet vérifiées contre elle), `publish` (portées et référence), `authorization`, `preview`. La lecture se
  fait **hors de l'opération en cours** (`outsideOperation` : une méthode `sync.*` imbriquée rendrait l'opération non
  captée) et avant toute transaction ; au point, elle n'est pas faite. **La limite écrite au compte rendu MC36 est
  levée.**
- **MC41-M-1** : un partage dont la publication locale a été refusée au point perd sa ligne `published`, hors rejeu
  (`sweepRefusedPublished`) : à la création du service du partage de la session, après chaque changement de l'espace
  (tâche différée hors opération, `watchRefusedPublished`) et au début de `recordingShares.list` (lecture de premier
  niveau non captée). *Choix réversible* : la ligne répliquée du partage refusé reste `active` sur l'origine (rien ne
  l'annule localement) ; un champ « refusé au point » pour l'écran est à ajouter avec les écrans.
- **Essai E3 bout à bout** (vrai point, deux postes) : Camille retire tout sur A (t1), envoyé ; Lou règle hors ligne sur
  B (t2 > t1, « à venir » gardée, « anciens » activée) → refusé au point (`sync.operationState` : `refused`) ; la ligne
  de B reste la plus récente de la table mais l'autorisation en vigueur sur B est celle du point (rien d'autorisé) ; un
  nouveau réglage de B, calculé sur elle, est accepté au point.
- **MC41-M-1, MC41-M-2** (test) : après la purge, texte absent du point, de B et de C, titre absent hors `items` et
  `events` ; sur A, texte seulement dans `recording_transcripts` (commentaire juste). MC41-M-3 : information.
- **Mutations** : ligne refusée gardée en vigueur ; publication refusée gardée ; lecture du refus imbriquée dans
  l'opération (sans `outsideOperation`) : **3 sur 3 détectées**.
- **Vérifié** : `recordings-shares` 19 réussis ; `npm run typecheck` sans erreur ; `npm run verify` (22:19Z → 22:29Z,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 674 tests réussis**, 34 ignorés ; e2e **97
  réussis**, 1 ignoré. `check-overlaps --chantier M` (22:29Z) : **0 bloquant**, 5 à examiner (UC partagés).
- **Suite** : MC34-M-5 (R-46 B : file branchée sur le retrait d'accord et la conservation) et M-10 avec l'exécuteur de
  file de K ; écrans du partage (§9.4 point 6).

## Moment C MC42 (LIV-20261003-2320-M, 2026-10-03) — compte rendu

Revue lue en entier : `revues/2026-10-03-moment-C-MC42-M.md` (levée sous réserves). Aucune migration.

- **MC42-M-1** (réserve, performance), choix réversibles : **(a)** mémoire par session des publications dont l'issue est
  définitive (`applied`, `refused` après retrait, `unknown` : aucune opération locale) : elles ne sont plus relues ;
  **(b)** balayages regroupés : un seul en cours ; les changements survenus pendant ce balayage en demandent un seul
  autre. *Corrigé au moment C MC43 (MC43-M-2)* : ce regroupement était sans effet (lectures synchrones : un balayage par
  changement) ; remplacé par un balayage sur appel seulement (compte rendu MC43). **Mesure refaite** (essai temporaire, 300 lignes publiées, poste non
  inscrit, retiré ensuite) : premier balayage 300 lectures, 41,6 ms ; puis **0 lecture** par balayage, 6,1 ms pour 20
  balayages. Limite : la grande table d'opérations de la revue (M = 3 000 ou 50 000) n'est pas reproduite ici ; chaque
  publication reste relue tant que son opération n'a pas d'issue définitive. *Corrigé au moment C MC43 (MC43-M-2)* : sans
  borne de durée quand le point est injoignable (`pending`), le poste non inscrit (`local`) ou l'opération interrompue
  (`interrupted`) ; la mesure ci-dessus (0 relecture) portait sur le cas `unknown` (espace sans point), le plus
  favorable. *Phrase retirée au moment C MC45 (MC44-M-3, MC45-M-6) : « lecture groupée côté K non demandée », périmée ;
  la lecture groupée est demandée puis employée (MC43-M-1 (3), MC44-M-1, MC45-M-1).* Test : après les balayages des
  changements, un `list` ne relit aucune publication (mutation « mémoire absente » détectée).
- **MC42-M-2** : étape 7 du bout à bout, côté origine : Lou retire tout sur B, envoyé ; Camille règle hors ligne sur A
  (« à venir » gardée, « anciens » activée) → refusé au point ; sur A, l'aperçu, autorisé avant le refus, ne l'est plus,
  et un partage avec la référence refusée est refusé à l'origine (`FORBIDDEN`). Mutations : filtre absent dans
  l'aperçu, et dans `publish` (couverture et portée nommée ensemble, MU5) : détectées ; la couverture seule survit, la
  portée nommée filtrée refusant aussi (contrôle doublé).
- **MC42-M-4** : une ligne d'autorisation locale reste **en vigueur localement tant que le point ne l'a pas refusée** :
  en attente d'envoi, poste non inscrit, opération interrompue (ni renvoyée ni écartée), ou lecture de l'état
  impossible ; sans fuite : le point contrôle la référence à chaque partage.
- MC42-M-3, M-5 : informations (libellé `scope` de l'aperçu à revoir avec les écrans).
- **Vérifié** : `recordings-shares` 20 réussis ; `npm run typecheck` sans erreur ; `npm run verify` (23:20Z → 23:30Z,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 677 tests réussis**, 34 ignorés ; e2e **97
  réussis**, 1 ignoré. `check-overlaps --chantier M` (23:30Z) : **0 bloquant**, 5 à examiner (UC partagés).

## Moment C MC43 (LIV-20261004-0020-M, 2026-10-04) — compte rendu

Revue lue en entier : `revues/2026-10-03-moment-C-MC43-M.md` (levée sous réserve réduite). Aucune migration.

- **MC43-M-1 (1)** : le retrait des lignes `published` des publications refusées se fait **sur appel** seulement : à la
  création du service du partage de la session (premier appel `recordingShares.*`) et au début de `recordingShares.list`
  (lecture des écrans) ; la surveillance de chaque changement de l'espace est **retirée** (K n'expose pas de signal de
  fin de cycle ; à brancher s'il en expose un). **(2)** : le balayage rend la main à la boucle toutes les 20 lectures
  (`SWEEP_YIELD_EVERY`, choix réversible). **(3)** : lecture groupée `sync.operationState({ createdIds })` de K : à
  employer dès que la coordination annoncera son intégration.
- **Mesures refaites** (essai temporaire retiré ensuite, vraie table `sync_ops` : N = 300 publications `pending`,
  M = 3 000 opérations) : 20 écritures : 55 ms au total, **aucun balayage** ; `list` : 300 lectures en 345 ms, **plus long
  gel de la boucle 33 ms** ; réouverture puis `list` : 374 ms, plus long gel 36 ms.
- **MC43-M-2** : les deux phrases du compte rendu MC42 sont corrigées (sur place, mention « Corrigé au moment C MC43 »).
- **MC43-M-3** : test avec une lecture simulée : `interrupted`, `local`, `pending` et lecture en échec relus ; `applied`
  et `unknown` non relus ; `refused` retiré ; la boucle est rendue pendant un balayage de plus de 20 lectures. Test MC42-M-1
  rendu déterministe (sur appel : 2 lectures, puis 0 ; nouvelle publication : 1, puis 0) ; bout à bout : la lecture
  `list` de A fait le retrait avant l'assertion MC41-M-1.
- **Mutations** : `interrupted` mis en mémoire (N2) ; lecture en échec mise en mémoire (N3) ; `applied` non mis en
  mémoire (N5) ; `local` mis en mémoire ; boucle jamais rendue : **5 sur 5 détectées**.
- MC43-M-4 : information.
- **Vérifié** : `recordings-shares` 21 réussis ; `npm run typecheck` sans erreur ; `npm run verify` (00:20Z → 00:30Z,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 678 tests réussis**, 34 ignorés ; e2e **97
  réussis**, 1 ignoré. `check-overlaps --chantier M` (00:30Z) : **0 bloquant**, 5 à examiner (UC partagés).

## Moment C MC44 (LIV-20261004-0120-M, 2026-10-04) — compte rendu

Revue lue en entier : `revues/2026-10-04-moment-C-MC44-M.md` (levée sous réserve encore réduite). Aucune migration.

- **MC44-M-1** : **un seul balayage à la fois par session** (promesse partagée : un `list` qui arrive pendant le balayage
  de création attend le même). Partages lus **choisis parmi** les partages actifs d'un enregistrement de ce poste (seuls à
  avoir pu être publiés ici) : la sélection est plus large qu'avant (elle ajoute les partages refusés dont la ligne
  `published` est déjà retirée, pour les montrer refusés : une lecture de plus par partage refusé et par session ;
  formulation corrigée au moment C MC45, MC45-M-6). Lecture groupée de K : à employer après son passage à `sync.operationStates({ createdIds })`
  (annonce de la coordination attendue), par lots de 1 000 au plus. **Mesures** (essai temporaire retiré ensuite,
  300 publications `pending`, réouverture puis `list` en **premier** appel, conteneur de M, Linux, Node de l'assemblage,
  `vitest` seul) : M = 3 000 → 214 ms, plus long gel 17 ms ; M = 23 000 → 1 489 ms, plus long gel 114 ms ; *précisé au
  moment C MC45 (MC45-M-6)* : valeurs propres à cette machine (le relecteur mesure 2 753 à 2 932 ms) ; le résultat qui
  compte est le **rapport** à MC44 : un seul balayage, 300 lectures au lieu de 600, durée divisée par deux (un seul balayage au lieu de deux ; le gel par tranche reste proportionnel
  à M tant que la lecture groupée n'est pas employée).
- **MC44-M-4 (b)** (choix réversible) : `list()` montre une publication locale refusée par le point avec l'état
  `refused_at_point` (ajout au contrat, `RecordingShare.state`), jamais `active`, sans action ; connu par le balayage
  (y compris dans une session suivante, la ligne `published` étant déjà retirée). La partie (a), côté K, empêche la copie
  `received` de sa propre publication refusée.
- **MC44-M-2** : espace fermé pendant le balayage de `list` → refus `WORKSPACE_NOT_OPEN`, jamais `INTERNAL` ; test.
- **MC44-M-3** : (i) **conséquence du retrait sur appel** : la ligne `published` d'une publication refusée reste sur le
  poste d'origine jusqu'au prochain `list` ou au premier appel `recordingShares.*` d'une session suivante (sans écran :
  sans borne de durée) ; **sans risque** : table propre au poste, et le dépôt de K saute les publications refusées ;
  (ii) mesure de réouverture précisée ci-dessus (`list` en premier appel, M = 3 000 et 23 000) ; la mesure MC43 « 374 ms,
  gel 36 ms » portait sur un balayage de création déjà fini ; (iii) phrase « (a) et (b) suffisent » annotée.
- **Tests** : deux balayages simultanés partagent la même promesse (aucune lecture en double) ; partage d'un autre poste
  jamais lu ; espace fermé pendant `list` ; partage refusé montré `refused_at_point` dans le bout à bout (seul).
- **Mutations** : promesse non partagée ; espace fermé non traité ; partage refusé montré actif ; partages d'autres postes
  lus : **4 sur 4 détectées**. MC44-M-5 (N11, N13) : information.
- **Vérifié** : `recordings-shares` 22 réussis ; `npm run typecheck` sans erreur ; `npm run verify` (01:23Z → 01:32Z,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 680 tests réussis**, 34 ignorés ; e2e **97
  réussis**, 1 ignoré. `check-overlaps --chantier M` (01:32Z) : **0 bloquant**, 5 à examiner (UC partagés).

## Moment C MC45 (LIV-20261004-0225-M, 2026-10-04) — compte rendu

Revue lue en entier : `revues/2026-10-04-moment-C-MC45-M.md` (levée sous réserves). Aucune migration.

- **MC45-M-1** : le balayage emploie la lecture groupée de K `sync.operationStates({ createdIds })`, par lots de
  `OPERATION_STATE_BATCH_MAX` (1 000) au plus, **main rendue entre les lots** ; une lecture en échec ne décide rien
  (relu au balayage suivant). Test : un seul appel groupé pour 7 publications ; deux appels (et la main rendue entre
  eux) pour 1 005. **Mesure** (même essai temporaire que MC44, même machine, retiré ensuite ; 300 publications
  `pending`, réouverture puis `list` en premier appel) : M = 3 000 → 51 ms ; M = 23 000 → 51 ms ; `list` suivant 35 à
  42 ms (rapport à MC44 : 1 489 ms → 51 ms à M = 23 000). *Corrigé au moment C MC46 (MC46-M-6 (b))* : « aucun gel
  relevé » était inexact : avec un seul lot, le gel égale la durée de l'appel groupé (quelques dizaines de ms ici) ;
  *précisé au moment C MC47 (MC47-M-3 (b))* : le gel couvre tout l'appel `list` (balayage et composition), pas seulement
  l'appel groupé.
- **MC45-M-2** : « un seul balayage **à la fois** » confirmé par la coordination (promesse partagée), sans changement.
- **MC45-M-4** (choix réversible de la coordination) : un partage connu refusé au point refuse aussi `stop`,
  `stopAsManager`, `purge`, `purgeAsManager` à l'origine (`CONFLICT`, `not_active`), après le balayage de la session ;
  l'état local reste `active` et l'information « refusé » n'est jamais perdue (*précisé au moment C MC46,
  MC46-M-4* : sauf, jusqu'alors, pendant une lecture en échec ; désormais l'arrêt est aussi refusé dans ce cas). Test bout à bout (quatre méthodes ; puis,
  après réouverture, l'arrêt en **premier** appel est refusé ; *précisé au moment C MC46 (MC46-M-6 (a))* : c'est ce
  test qui appelle l'arrêt d'abord, puis `list`). Mutation « refus connu seulement si le balayage est déjà
  fait » : non détectée, **équivalente en pratique** (le balayage de création, lancé au premier appel, finit pendant
  le contrôle du mode équipe, lecture groupée rapide) ; l'attente explicite est gardée par prudence. *Corrigé au moment
  C MC46 (MC46-M-2)* : faux au-delà de 1 000 publications non réglées (plusieurs lots) ; l'attente est nécessaire et
  désormais testée.
- **MC45-M-3** : test de `refused_at_point` après réouverture (*précisé au moment C MC47, MC47-M-3 (a)* : le test appelle
  d'abord l'arrêt, puis `list`). **Repli écrit** : si la lecture de K échoue, rien n'est décidé et le partage refusé est
  montré `active` (*repli « avec ses actions, refusées ensuite au point » périmé, retiré au moment C MC47, MC47-M-2* :
  depuis MC46-M-4, l'arrêt et la purge d'un partage dont l'issue est illisible sont refusés dès l'origine)
  jusqu'au balayage suivant (choix réversible).
- **MC45-M-6** : fiche : phrase « lecture groupée non demandée » retirée (annotation remise à sa place) ; « balayage limité »
  remplacé par « choisis parmi », avec son effet ; conditions des mesures MC44 écrites et rapport à MC44 donné.
- MC45-M-5 : la coordination a inscrit `refused_at_point` au journal ; libellé lisible à faire avec l'écran.
- **Mutations** : lots non découpés ; main non rendue entre les lots ; arrêt d'un partage refusé admis ; refusé non
  mémorisé (réouverture) : **4 sur 5 détectées** ; la cinquième est décrite ci-dessus (équivalente en pratique).
- **Vérifié** : `recordings-shares` 22 réussis ; `npm run typecheck` sans erreur ; `npm run verify` (02:27Z → 02:37Z,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 681 tests réussis**, 34 ignorés ; e2e **97
  réussis**, 1 ignoré. `check-overlaps --chantier M` (02:37Z) : **0 bloquant**, 5 à examiner (UC partagés).

## Moment C MC46 (LIV-20261004-0320-M, 2026-10-04) — compte rendu

Revue lue en entier : `revues/2026-10-04-moment-C-MC46-M.md` (levée sous réserves ; non intégré : MC46-M-1 bloquant).
Aucune migration.

- **MC46-M-1** (bloquant) : dans `changeState`, le balayage est attendu **avant** de lire le partage (puis contrôle
  `isClosed`) ; la ligne lue ensuite n'est jamais périmée. Tests : `purgeAsManager` et `stopAsManager` simultanés → la
  purge réussit, l'arrêt est refusé (`CONFLICT`, `not_active`), état final `purged` ; deux `stopAsManager` simultanés →
  un seul réussit (Journal : `published`, `stopped`). Mutation « ancien ordre » (lecture avant le balayage) : détectée.
- **MC46-M-2** : test avec `SWEEP_BATCH + 3` publications non réglées, refus dans le **dernier** lot, réouverture, arrêt
  en premier appel refusé ; un partage `pending` reste arrêtable ; phrase « équivalente en pratique » corrigée sur place.
  Mutation « balayage non attendu » : détectée.
- **MC46-M-3** : test du chemin « lecture groupée en échec » par exception : rien n'est décidé ni retiré.
- **MC46-M-4** (choix réversible, état prudent) : pendant qu'une lecture est en échec, l'arrêt et la purge d'un partage
  local actif dont l'issue n'a pas pu être lue sont **refusés** (`CONFLICT`, « réessayez plus tard ») ; ils passent
  dès qu'une lecture réussit (test). Phrase « jamais perdue » précisée sur place. (*Renvoi ajouté au moment C MC48,
  MC48-M-2* : conséquences et limites de cet état prudent : puce MC47-M-2 ci-dessous.)
- **MC46-M-5** : test de l'exemption du rejeu : un `stopAsManager` reçu du point sur un partage connu refusé ici s'applique.
- **MC46-M-6** : (a) et (b) corrigés sur place dans le compte rendu MC45 ; (d) commentaire de `sweepRefusedPublished`
  réécrit (lecture groupée, lots, promesse partagée, appels qui le déclenchent).
- **MC46-M-8** : identifiants de plus de 64 caractères écartés de la sélection (ils feraient refuser tout leur lot par K) ;
  test. MC46-M-7 : à regarder avec les écrans.
- **Mutations** (*précisé au moment C MC47, MC47-M-3 (b)* : « Y1 » désigne ici l'ancien ordre lecture/balayage, une autre
  mutation que le Y1 de la revue MC46) : ancien ordre (Y1) ; balayage non attendu (Y5) ; échec de lecture pris pour `unknown` (Y6) ; rejeu
  bloqué (Y4) ; prudence absente ; identifiants longs non écartés : **6 sur 6 détectées**.
- **Vérifié** : `recordings-shares` 26 réussis ; `npm run typecheck` sans erreur ; `npm run verify` (03:19Z → 03:28Z,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 686 tests réussis**, 34 ignorés ; e2e **97
  réussis**, 1 ignoré. `check-overlaps --chantier M` (03:28Z) : **0 bloquant**, 5 à examiner (UC partagés).

## Moment C MC47 (LIV-20261004-0425-M, 2026-10-04) — compte rendu

Revue lue en entier : `revues/2026-10-04-moment-C-MC47-M.md` (levée sous réserves mineures ; état prudent retenu par la
coordination). Aucune migration, aucun code de production changé : test et fiche.

- **MC47-M-1** : test : espace fermé pendant le balayage d'un arrêt (nouvelle session, plus de deux lots) → refus
  `WORKSPACE_NOT_OPEN`, jamais `INTERNAL`. Mutation Z6 (contrôle `isClosed` retiré) : détectée.
- **MC47-M-2** — **conséquences de l'état prudent (MC46-M-4)**, écrites : (1) si la lecture de K échoue dès l'ouverture
  d'une session, **tous** les partages actifs d'un enregistrement de ce poste sont bloqués à l'arrêt et à la purge, même
  ceux dont l'issue était `applied` ou `unknown` (la mémoire des partages réglés est propre à la session) ; (2) un échec
  persistant les bloque sans limite de durée (peu probable : lecture locale de K) ; (3) pendant l'échec, `list` les
  montre `active` avec leurs quatre actions, qui seront refusées (`CONFLICT`, « réessayez plus tard »). Repli MC45-M-3
  « refusées ensuite au point » retiré sur place.
- **MC47-M-3** : (a) puce MC45-M-3 et commentaire du test bout à bout corrigés (arrêt d'abord, puis `list`) ; (b) gel
  précisé (tout l'appel `list`) ; étiquette « Y1 » précisée.
- MC47-M-4, M-5, M-6 : informations (M-6 : un élément `purge` de la file visant un partage refusé serait refusé à chaque
  cycle ; aucun code ne le produit aujourd'hui ; à regarder avec les écrans et la file, MC34-M-5).
- **Vérifié** : `recordings-shares` 27 réussis ; `npm run verify` (04:23Z → 04:32Z, dossier temporaire court redirigé,
  retiré ensuite) → **code 0** ; **2 687 tests réussis**, 34 ignorés ; e2e **97 réussis**, 1 ignoré. `check-overlaps
  --chantier M` (04:32Z) : **0 bloquant**, 5 à examiner (UC partagés).

## Moment C MC48 (LIV-20261004-0520-M, 2026-10-04) — compte rendu

Revue lue en entier : `revues/2026-10-04-moment-C-MC48-M.md` (levée ; aucune relance). Aucune migration, aucun code ni
test changé : fiche seulement.

- **MC48-M-1** (information) : le code exact du refus après fermeture n'est pas observable par un test, car `diverged`
  réécrit toute `PosError` en `WORKSPACE_NOT_OPEN` une fois l'espace fermé (MC47-M-5). Rien à faire tant que `diverged`
  reste ainsi.
- **MC48-M-2** (information, suite facultative faite) : renvoi « conséquences : puce MC47-M-2 » ajouté à la puce MC46-M-4.
- Reste ouvert, sans changement : MC34-M-5 et M-10 avec l'exécuteur de file de K ; écrans du partage (§9.4 point 6),
  avec MC46-M-7 et MC47-M-6.
- **Vérifié** : `npm run verify` (05:17Z → 05:26Z, dossier temporaire court redirigé, retiré ensuite) → **code 0** ;
  **2 692 tests réussis**, 34 ignorés ; e2e **97 réussis**, 1 ignoré. `check-overlaps --chantier M` (05:26Z) :
  **0 bloquant**, 5 à examiner (UC partagés) ; verdict de l'outil « vérification incomplète » (chantiers A à H et CTRL
  sans base commune avec l'assemblage, comme aux moments précédents).

## Demande U-4, premier temps (LIV-20261005-1530-M, 2026-10-05) — compte rendu

Écran « Fournisseurs » selon le guide du ton (règles 2, 5 et 6). Choix réversibles (R-42), à revoir avec l'Aide ›
État de vérification (second temps).

- **Badge court** là où la fonction s'active : « Conçu », « Testé sur serveur simulé » (majuscule ajoutée à l'écran ;
  libellés du module inchangés, donc le texte de K, `sync/service.ts`, et ses essais ne bougent pas). Même badge dans
  le dialogue de réglage d'un fournisseur.
- **« Détails techniques »** (bloc replié, assistants et transcription) : protocole et références de décision. La
  colonne « Protocole » quitte le tableau visible ; « (R-31) » quitte les textes de compatibilité et les raisons de non
  activation (fonction `splitTechnical`, `features/providers/technical.ts` ; parenthèses ordinaires gardées).
- En-tête réduit à deux phrases ; l'explication des états passe dans « En savoir plus ».
- Non fait ici (second temps, après l'Aide) : la mention de recette « Compatibilité … à vérifier lors d'une recette
  avec un compte réel (non faite) » reste dans les textes de compatibilité. Point ouvert : l'état des connecteurs
  fichiers « testé (tests automatisés du dépôt) » n'est pas un des trois états de la règle 6 (à trancher avec l'Aide,
  par la coordination). `MailPanel.tsx` et `ConnectionForm.tsx` (« testés sur serveur simulé » dans le texte) : non
  touchés, demandés plus tard (LIV-20261005-1015-M).
- Essais : `tests/unit/providers-textes.test.ts` (4 : références retirées et gardées, parenthèses ordinaires et
  typographie gardées, aucun « R-n » visible dans le catalogue, trois badges distincts) ; `tests/e2e/providers.spec.ts`
  aligné (badges exacts, colonne « Protocole » cachée tant que le bloc est replié, « R-31 » absent de la ligne visible et
  présent dans « Détails techniques ») ; `tests/e2e/recordings.spec.ts` aligné (badges « Conçu » et « Testé sur
  serveur simulé » de la transcription).
- Premier `npm run verify` (15:18Z → 15:28Z) : **code 1**, 2 e2e en échec : `recordings.spec.ts` attendait encore
  « testé sur serveur simulé » en minuscule ; `providers.spec.ts` cherchait l'en-tête « Protocole » par son rôle, absent
  de l'arbre d'accessibilité tant que le bloc est replié (l'essai lit maintenant le `th` du bloc, caché, et vérifie
  qu'aucun en-tête « Protocole » n'est visible). Les deux essais relancés seuls : 3 réussis.
- **Vérifié** : `npm run verify` (15:29Z → 15:39Z, dossier temporaire court redirigé, retiré ensuite) → **code 0** ;
  **2 785 tests réussis**, 36 ignorés ; e2e **101 réussis**, 1 ignoré. `check-overlaps --chantier M` (15:39Z) :
  **0 bloquant**, 5 à examiner (UC partagés) ; verdict de l'outil « vérification incomplète » (chantiers sans base
  commune avec l'assemblage, comme aux moments précédents ; ce verdict valait aussi à 10:52Z, non écrit alors).
  Typecheck et frontières conformes.

## Moment C MC73 (LIV-20261005-1630-M, 2026-10-05) — compte rendu

Revue : levée ; un mineur, une information.

- **MC73-M-1** (mineur) : « R-21 » ne s'affiche plus dans la colonne « Capacités » des connecteurs. `splitTechnical`
  retire aussi une référence placée en fin de parenthèse ordinaire (« (avec les comptes, R-21) » → « (avec les
  comptes) ») ; catalogue inchangé. La section des connecteurs a son bloc « Détails techniques » (références). Essai
  unitaire étendu à `CONNECTOR_CATALOG` (5 essais) ; mutation (retrait de la référence en fin de parenthèse) détectée
  (2 échecs). Essai e2e : « R-21 » absent de la ligne CardDAV et présent dans le bloc des connecteurs.
- La colonne « Protocole » d'un bloc « Détails techniques » n'apparaît que si un élément en déclare un (assistants
  seulement ; elle était vide pour la transcription).
- Premier `npm run verify` (16:27Z → 16:37Z) : **code 1**, 1 e2e en échec : l'essai comptait deux en-têtes
  « Protocole » (le bloc des connecteurs en ajoutait un troisième), puis lisait le dernier bloc, devenu celui des
  connecteurs. Corrigé (colonne conditionnelle, essai visant chaque section par son titre) ; `providers.spec.ts` et
  `recordings.spec.ts` relancés seuls : 3 réussis.
- **MC73-M-2** (information) : point ouvert déjà déclaré (badge des connecteurs par fichier), décision de la
  coordination avec l'Aide.
- **Vérifié** : `npm run verify` (16:39Z → 16:49Z, dossier temporaire court redirigé, retiré ensuite) → **code 0** ;
  **2 828 tests réussis**, 36 ignorés ; e2e **102 réussis**, 1 ignoré. `check-overlaps --chantier M` (16:49Z) :
  **0 bloquant**, 5 à examiner (UC partagés) ; verdict de l'outil « vérification incomplète » (chantiers sans base
  commune avec l'assemblage). Typecheck et frontières conformes.

## Moment C MC74 (LIV-20261005-1740-M, 2026-10-05) — compte rendu

Revue : levée ; trois informations.

- **MC74-M-2** (information, suite faite) : la suppression d'une référence en fin de parenthèse est répétée jusqu'à
  stabilité : « (avec les comptes, R-21, R-22) » → « (avec les comptes) », références R-21 puis R-22. Essai unitaire
  ajouté au cas MC73-M-1 ; mutation (une seule passe) détectée (1 échec).
- MC74-M-1, M-3 : aucune action.
- **R-52, règle 15 (reprise d'abord)** : `splitTechnical` et `badgeText` (`features/providers/technical.ts`) sont deux
  expressions régulières et une mise en majuscule, propres au format des références de décision du dépôt ; aucune
  bibliothèque ne fait ce découpage, et en ajouter une coûterait une revue de licence pour quelques lignes : **non
  reprise**. Aucune adoption proposée (Q-23 ouverte).
- **Vérifié** : `npm run verify` (17:25Z → 17:35Z, dossier temporaire court redirigé, retiré ensuite) → **code 0** ;
  **2 844 tests réussis**, 36 ignorés (le cas ajouté est dans un essai existant) ; e2e **102 réussis**, 1 ignoré.
  `check-overlaps --chantier M` (17:35Z) : **0 bloquant**, 5 à examiner (UC partagés) ; verdict de l'outil
  « vérification incomplète » (chantiers sans base commune avec l'assemblage). Typecheck conforme.

## Moment C MC75 (LIV-20261005-1810-M, 2026-10-05) — compte rendu

Revue : levée ; un mineur, deux informations.

- **MC75-M-1** (mineur) : l'ordre des références entre plusieurs parenthèses est gardé. Plutôt que le préfixe par
  passe proposé (qui donnerait encore `R-1, R-3, R-2, R-4` pour « a (x, R-1, R-2) b (y, R-3, R-4) »), toute la liste
  finale d'une parenthèse est capturée en une passe puis découpée (seconde forme proposée par la revue) : plus de
  boucle. Cas ajoutés : deux parenthèses à une référence (`R-1, R-2`) et à deux références (`R-1` à `R-4` dans
  l'ordre). Mutations détectées : ordre inversé (`unshift`), une seule référence par parenthèse (1 échec chacune).
  Affichage des catalogues inchangé (essai des catalogues vert).
- **MC75-M-2** (information, suite faite) : heure de début de `verify` notée à la seconde, après le dernier changement
  de code (restauration de la dernière mutation à 18:11Z, avant le début).
- MC75-M-3 : aucune action (référence en tête ou au milieu d'une parenthèse ordinaire : aucun texte actuel).
- **Vérifié** : `npm run verify` (**18:11:15Z** → 18:20:58Z, dossier temporaire court redirigé, retiré ensuite) →
  **code 0** ; **2 844 tests réussis**, 36 ignorés (cas ajoutés dans un essai existant) ; e2e **102 réussis**,
  1 ignoré. Typecheck conforme. `check-overlaps` : lancé après la poussée (ligne suivante).
- `check-overlaps --chantier M` **après la poussée** de `bfe084a` (18:21:19Z) : **0 bloquant**, 5 à examiner (UC
  partagés) ; M lu sur sa branche (`bfe084a`, 1 commit non intégré) ; verdict de l'outil « vérification incomplète »
  (chantiers sans base commune avec l'assemblage). Consigné par un commit de fiche seule.
- Avant la poussée de ce commit de fiche : `npm run verify` (18:21:30Z → 18:31:11Z) → **code 0** ; 2 844 réussis,
  36 ignorés ; e2e 102 réussis, 1 ignoré.

## Recette Windows du 2026-10-06, RW3-M-1 (LIV-20261006-0630-M) — compte rendu

Défaut : un nouvel « accordé » était accepté alors qu'un accord était en vigueur ; l'accord de départ d'une capture
ou d'un import en cours n'était alors plus « en vigueur » (`consentStillHolds` compare les identifiants) et l'audio
était perdu avec une trace « accord retiré » fausse.

- **Choix retenu : celui de la coordination** (choix réversible, R-42 ; pas la tolérance des accords successifs, pas
  les deux) : `recordings.recordConsent` refuse un « accordé » quand un accord est en vigueur (`VALIDATION` : « Un accord
  d’enregistrement est déjà en vigueur pour la réunion « … » (donné le 6 octobre 2026 à 06:27 par …). Retirez-le avant
  d’en consigner un nouveau. »). Les contrôles sont faits dans la transaction d'écriture. Raison : un accord unique en
  vigueur garde une trace exacte (une décision par geste) sans changer la règle des captures et des imports ;
  remplacer un accord passe par « Retirer », qui arrête les captures comme avant (R-31).
- **Écran** : « Accorder l’enregistrement » n'est plus proposé quand un accord est en vigueur ; « Refuser » et
  « Retirer l’accord » restent (composant `ConsentActions`, `RecordingsPage.tsx`).
- `consentStillHolds` et ses contrôles (morceaux, pause, reprise, arrêt, récupération, purge à l'ouverture, copie d'un
  import) sont **gardés** en défense : l'API ne produit plus d'accord remplacé sans retrait. Les essais qui
  remplaçaient l'accord par un second « accordé » (M3-M-1 ×2, M3-M-3, LM4-2, LM3-3) l'écrivent maintenant directement
  en base (`replacedConsent()`), pour garder ces contrôles éprouvés. (*Corrigé au moment C MC81, MC81-M-3* : cinq
  essais et six remplacements, M3-M-3 en ayant deux ; « six essais » était inexact.)
- **Essais ajoutés** (`tests/integration/recordings.test.ts`) : nouvel accord refusé pendant une capture, puis
  morceau, pause, reprise, arrêt → enregistrement conservé, une seule décision « accordé » (historique compris) ; même
  chose pendant la copie d'un import (refus pendant la copie, import conservé) ; deux « accordé » simultanés : un seul
  consigné, puis retirer et accorder reste possible. Écran (`tests/unit-web/recordings-accord.test.ts`, 2) : bouton
  absent avec un accord en vigueur, présent sans. Mutations : refus retiré (3 échecs), bouton toujours rendu (1 échec).
- Limite : l'essai des gestes simultanés passerait aussi avec le contrôle hors transaction (les deux appels
  s'exécutent l'un après l'autre après la lecture de la réunion) ; la place dans la transaction est une précaution.
- Information MC43-M-3, MC44-M-2 (délais dépassés de nuit, `recordings-shares`) : non modifiés, comme demandé.
- **Vérifié** : `npm run verify` (**06:31:50Z** → 06:41:49Z, après le dernier changement de code, dossier temporaire
  court redirigé, retiré ensuite) → **code 0** ; **2 855 tests réussis**, 36 ignorés ; e2e **102 réussis**, 1 ignoré
  (`recordings.spec.ts` inchangé : il accorde une fois). Typecheck conforme. `check-overlaps` : après la poussée
  (ligne suivante).
- `check-overlaps --chantier M` **après la poussée** de `1456833` (06:42:07Z) : **0 bloquant**, 5 à examiner (UC
  partagés) ; M lu sur sa branche (1 commit non intégré) ; verdict de l'outil « vérification incomplète » (chantiers
  sans base commune avec l'assemblage).
- `npm run verify` avant le commit de fiche (06:42:31Z → 06:52:03Z) : **code 1**, 1 e2e en échec,
  `ux-droits-sans-trace.spec.ts` (chantier U) : un refus `proposals.list` inscrit au Journal pour un compte limité,
  en plus du refus témoin. Le même essai passait au passage précédent (06:31Z), sur le même code. ~~Cause probable
  [hypothèse] : mes panneaux appelaient `proposals.list` sans contrôle du droit (`MeetingProposalsPanel.tsx`, dans la
  fiche de réunion ouverte par Carole, et `AssistantsTab.tsx`) […]. Corrigé.~~ (*Corrigé au moment C MC82,
  MC82-M-1* : cette cause n'est pas étayée : aucun des deux panneaux n'est affiché pendant l'essai ; la « fiche de
  réunion » de l'essai est l'éditeur d'élément de l'onglet « Registre des réunions », pas l'écran de réunion, et
  l'onglet « Assistants » n'existe pas sans assistant activé. **Garde ajoutée** dans les deux panneaux (rien n'est
  demandé sans droit) ; **cause de l'échec intermittent non établie, piste confiée à U**.)
  Essai relancé seul 3 fois : 3 réussis ; mutation (appel non gardé rétabli) : 3 réussis aussi. (*Précisé au moment
  C MC83, MC83-M-4* : ~~donc l'essai ne détecte pas cette course~~ : ces panneaux ne sont pas affichés pendant cet
  essai, qui ne peut donc pas garder leurs lectures ; la garde est tenue par
  `tests/unit-web/recordings-lectures-gardees.test.ts`.)
- **Vérifié après cette correction** : `npm run verify` (**06:53:53Z** → 07:03:31Z) → **code 0** ; 2 855 réussis,
  36 ignorés ; e2e **102 réussis**, 1 ignoré. Typecheck et lint conformes. `check-overlaps` : après la poussée.
- `check-overlaps --chantier M` **après la poussée** de `50e1287` (07:03:41Z) : **0 bloquant**, 5 à examiner (UC
  partagés) ; M lu sur sa branche (2 commits non intégrés) ; verdict « vérification incomplète » (chantiers sans base
  commune avec l'assemblage). Le contrôle qui suivra la poussée de cette ligne sera consigné à la prochaine livraison.
  Avant la poussée de ce commit de fiche : `npm run verify` (07:03:53Z → 07:13:39Z) → code 0 ; 2 855 réussis,
  36 ignorés ; e2e 102 réussis, 1 ignoré.

## Moments C MC81 et MC82 (LIV-20261006-0735-M, 2026-10-06) — compte rendu

MC81 (`1456833`) : levée ; MC82 (`50e1287`) : levée sous réserves.

- **MC82-M-1** (réserve) : fiche corrigée sur place (cause non étayée ; « garde ajoutée ; cause de l'échec
  intermittent non établie, piste confiée à U »). Le changement de code est gardé.
- **MC82-M-2** (réserve) : toutes les lectures de mes écrans de réunion et de l'onglet « Assistants » passent par
  `callIfAllowed`, rassemblées dans deux fichiers de lecture : `features/recordings/reads.ts` (`recordings.meeting`) et
  `features/providers/reads.ts` (`providers.list`, `proposals.list`, `providers.runs`, `items.list`). Sans droit, rien
  n'est demandé ; l'écran le dit : panneau « Enregistrement » de la réunion (« Votre compte ne peut pas lire
  l’enregistrement ni l’accord d’enregistrement de cette réunion », plus de bandeau d'erreur), onglet « Assistants »
  (connexions, propositions, envois). `meetings.get` n'est appelé que sur un geste (choix d'une réunion source, dont la
  liste vient d'`items.list`, gardé).
- **MC82-M-3** : sans droit, l'onglet dit « Votre compte ne peut pas lire les propositions de ce projet. » (sans
  compteur), au lieu de « Aucune proposition en attente ».
- **MC82-M-4** : essai `unit-web` déterministe `tests/unit-web/recordings-lectures-gardees.test.ts` (3) : client
  simulé ; sans droit, aucune des cinq méthodes n'est appelée et chaque lecture rend `null` ; avec le droit, chacune
  est appelée ; droit sur les seules réunions : `recordings.meeting` non demandé. Mutation (lecture des envois non
  gardée) : détectée (1 échec). Limite : l'essai garde les fonctions de lecture ; leur emploi par les panneaux se lit
  dans le code (une ligne chacun).
- **MC81-M-1** (choix d'écran) : la case est **gardée et reformulée** quand un accord est en vigueur : « Les
  participants sont informés de ce retrait ou de ce refus » (elle ne sert alors qu'à la trace du retrait ou du refus).
- **MC81-M-2** : `recordings.spec.ts` : après « Enregistrement accordé le », « Accorder l’enregistrement » a
  0 occurrence, « Retirer l’accord » est visible, la case porte son nouveau libellé ; l'étape du retrait coche la case
  sous ce libellé.
- **MC81-M-3** : « six essais » → cinq essais et six remplacements (corrigé sur place). La ligne `check-overlaps`
  annoncée « après la poussée » a été ajoutée par le commit de fiche suivant (`268ad28`).
- Informations MC81-M-4, M-5, MC82-M-5, M-6 : aucune action. Délais de nuit (MC43-M-3, MC44-M-2) : non modifiés.
- Essais e2e liés relancés seuls (`recordings`, `recordings-micro`, `providers`, `providers-meeting-source`,
  `ux-droits-sans-trace`) : 6 réussis. Typecheck et lint conformes.
- **Vérifié** : `npm run verify` (**07:37:08Z** → 07:47:04Z, après le dernier changement de code, dossier temporaire
  court redirigé, retiré ensuite) → **code 0** ; **2 858 tests réussis**, 36 ignorés ; e2e **102 réussis**, 1 ignoré.
  `check-overlaps` : après la poussée ; résultat consigné à la prochaine livraison (sinon chaque ligne consignée
  demanderait une poussée de plus).

## Moment C MC83 (LIV-20261006-0800-M, 2026-10-06) — compte rendu

`0b5aa41` non intégré (MC83-M-1) ; corrigé ici, avec les mineurs.

- **MC83-M-1** : `recordings.meeting` n'est plus gardé comme les autres lectures. Droit `no` : rien n'est demandé,
  texte « Votre compte ne peut pas lire… ». Droit `yes` ou `partial` (permission portée par la réunion seule ou par son
  type, servie par le noyau) : la lecture est faite ; un refus du noyau (`FORBIDDEN`) donne le même texte, sans
  bandeau d'erreur (`features/recordings/reads.ts`). **Limite** : avec `partial`, un compte qui lit la réunion sans lire
  ses enregistrements peut encore inscrire un refus au Journal. Les autres gardes (`providers.runs`, `providers.list`,
  `proposals.list`, `items.list`) sont inchangées.
- **MC83-M-2** : l'essai `unit-web` (8) rend maintenant les panneaux (`MeetingRecordingPanel`, `MeetingProposalsPanel`,
  `AssistantsTab`) avec un client simulé en mode équipe et vérifie leurs appels et l'identifiant de projet passé :
  droit `no` → aucun appel `recordings.meeting` ; `partial` → lecture faite pour la réunion ; propositions et envois
  lus pour le projet du contexte. Mutations détectées : panneau qui contourne la garde (1 échec), mauvais identifiant
  de projet (1), `partial` traité comme refus (2), envois lus pour un autre projet (2). Limite : le droit `partial` est
  simulé ; le service réel du noyau pour un droit porté par la réunion a été sondé par la relecture MC83, non par un
  essai versé ici.
- **MC83-M-3** : la case « participants informés » est remise à faux après chaque décision ; `recordings.spec.ts`
  vérifie qu'elle est décochée après l'accord.
- **MC83-M-4** : phrase « ne détecte pas cette course » précisée sur place.
- Informations MC83-M-5, M-6 : aucune action. Délais de nuit (`recordings-shares`) : non modifiés.
- e2e liés relancés seuls (`recordings`, `recordings-micro`, `providers-meeting-source`) : 4 réussis. Typecheck et lint
  conformes.
- **Vérifié** : `npm run verify` (**07:59:41Z** → 08:09:23Z, après le dernier changement de code, dossier temporaire
  court redirigé, retiré ensuite) → **code 0** ; **2 863 tests réussis**, 36 ignorés ; e2e **102 réussis**, 1 ignoré.
  `check-overlaps` après la poussée : consigné à la prochaine livraison.

## Q-23 : messagerie par bibliothèques reprises ; MC84-M-1 (LIV-20261006-1450-M, 2026-10-06) — compte rendu

**Règle 15 (reprise d'abord), décision Q-23 du propriétaire** : `imapflow` 2.2.6 (MIT) et `nodemailer` 10.0.15
(MIT-0), ajoutés par la coordination (revue de licence `docs/DEPENDENCIES.md`, portée limitée aux connecteurs). Raison :
le protocole (analyse des réponses IMAP, littéraux, STARTTLS, identification) est un travail difficile et éprouvé par de
nombreux utilisateurs ; le code maison le refaisait. Ce qui reste écrit par le projet est la **politique**.

- **IMAP : fait** (`src/backend/modules/connectors/mail-wire.ts`, `imapList`, `imapProbe`). Reste maison :
  boîte ouverte en lecture seule (`mailboxOpen(…, { readOnly: true })` → `EXAMINE`), lecture `BODY.PEEK` (en-têtes
  choisis, début du texte borné à 16 Kio), aucune commande qui modifie la boîte ; liaison : TLS directe, STARTTLS
  **exigé** (`doSTARTTLS: true`), en clair seulement si `mailServerProblems` l'a permis ; certificats vérifiés
  (`rejectUnauthorized: true`) ; délai sur tout l'échange (30 s) ; réponses bornées (`maxLiteralSize`,
  `maxResponseSize`, et contrôle du total reçu, 8 Mio) ; `logger: false`, sans IDLE, sans compression, sans `ENABLE`
  automatique ; retours à la ligne refusés **avant** l'appel (mot de passe, identifiant, boîte) ; erreurs nommées par
  étape, texte du serveur jamais repris pour l'identification, masqué (`scrubSecrets`) puis coupé ailleurs ; décodage
  des en-têtes et extrait du texte inchangés. Les fonctions `decodeWords`, `parseHeaders`, `snippetOf` restent (aucune
  bibliothèque reprise ne les rend plus simples sans lire tout le message).
- **SMTP : non changé dans ce lot** (choix réversible R-42) : nodemailer remet le message aux destinataires acceptés
  quand un autre est refusé, ce qui contredit la règle « un refus = rien n'est remis » ; question **M-18** à la
  coordination. Le client SMTP du projet reste en service, avec ses essais.
- **OAuth2** : non branché (décision du propriétaire à venir).
- **Serveur simulé** (`tests/helpers/simulated/mail-server.ts`) : comprend aussi `CAPABILITY`, `LIST`, `NOOP`/`ID`/
  `ENABLE`/`NAMESPACE` (sans effet), le nom de boîte en atome, les ensembles d'UID en intervalles, la section d'en-têtes
  rendue telle que demandée. Commandes réellement envoyées par imapflow (relevé) : `LOGIN`, `CAPABILITY`, `LIST`,
  `LSUB`, `EXAMINE INBOX`, `UID SEARCH ALL`, `UID FETCH … BODY.PEEK[HEADER.FIELDS (…)] BODY.PEEK[TEXT]<0.16384>`,
  `LOGOUT`.
- **Essais** (`tests/integration/connectors-mail.test.ts`, 28) : les 26 existants passent ; un seul adapté (le nom de
  boîte de `EXAMINE` en atome ou entre guillemets ; la garde contre toute commande qui modifie la boîte, `SELECT`
  compris, est gardée). Ajoutés : retours à la ligne refusés avant tout appel, aucune connexion ; aucun journal de la
  bibliothèque ni secret sur la sortie (sorties et console espionnées), même quand le serveur cite le mot de passe.
  Mutations (7 sur 7 détectées) : lecture-écriture (2 échecs), contrôle des retours à la ligne retiré (1), journal de
  la bibliothèque (1), certificat non vérifié (2), STARTTLS opportuniste (11), masquage retiré (2), réponse trop
  grande non nommée (1).
- **MC84-M-1** : le `useQuery` simulé rend le résultat de la lecture au second rendu (`renderTwice`) ;
  `tests/unit-web/recordings-lectures-gardees.test.ts` (13) vérifie le rendu : texte « ne peut pas lire »
  (`data-unreadable`) sans droit ou sur refus du noyau, sans bandeau d'erreur ; panneau rendu avec les données
  (`data-recording-panel`) avec un droit partiel ; onglet « Assistants » illisible ou vide selon le droit. Mutations
  (4 sur 4 détectées) : texte changé, attribut du panneau changé, branche `null` retirée, onglet qui dit « vide » sans
  droit.
- R-48 (portée des tables de `connectors` et `providers`) : rien à faire avant la déclaration transmise.
- Estimation du reste (règle 14) : SMTP, 1 à 2 cycles après la réponse à M-18 (hypothèse).
- **Vérifié** : `npm install` puis `npm run verify` (**15:00:28Z** → 15:10:57Z, après le dernier changement de code,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 928 tests réussis**, 36 ignorés ; e2e **103
  réussis**, 1 ignoré (dont `connectors-mail.spec.ts`, IMAP par imapflow dans l'application construite). Typecheck,
  lint et frontières conformes. `check-overlaps` après la poussée : consigné à la prochaine livraison.

## Moment C MC86, M-18, portées des tables (LIV-20261006-1610-M, 2026-10-06) — compte rendu

IMAP par imapflow : levé sous réserves et intégré. Réserves et mineurs traités dans `mail-wire.ts` :

- **MC86-M-1** : total reçu contrôlé après chaque étape et **à chaque message** de la lecture (`checkReceived`) ; ~~la
  liaison est fermée dès 8 Mio~~ (*corrigé au moment C MC88, MC88-M-2* : seulement entre deux étapes et à chaque
  message ; une masse de réponses non étiquetées pendant une étape était lue en entier ; surveillance pendant toute la
  session ajoutée au lot suivant). Bornes par réponse abaissées à 1 Mio (`IMAP_MAX_RESPONSE_BYTES` : une ligne de `FETCH`
  porte six en-têtes et 16 Kio de texte au plus). Essai : 20 réponses de 900 Kio écrites une à une ; refus « trop
  volumineuse », et le serveur simulé cesse d'écrire avant la 14ᵉ réponse (liaison fermée par le client).
  (*Précisé* : « contrôle du total reçu, 8 Mio » du compte rendu précédent était un contrôle après coup ; MC86-M-1.)
- **MC86-M-2** : options du client rassemblées dans `imapClientOptions`, vérifiées par un essai (`logger: false`,
  identité vide, IDLE, compression et `ENABLE` coupés, certificats vérifiés, bornes) : la garde ne dépend plus de
  l'ordre des essais ni de l'espion des sorties (gardé en plus).
- **MC86-M-3** : `clientInfo` vide → `ID NIL` : ni nom ni version de la bibliothèque sur le réseau, même avant
  STARTTLS. Le simulé peut annoncer `ID` ; essai : chaque `ID` envoyé est `ID NIL`.
- **MC86-M-4** : texte de la bibliothèque jamais montré : STARTTLS non proposé ou échoué → « le serveur ne propose pas
  STARTTLS (ou le passage en liaison chiffrée a échoué) : rien n’a été envoyé » ; délai → « délai dépassé » ; code
  d'erreur → « injoignable (code) » ; sinon « échange interrompu (aucune cause donnée) ».
- **MC86-M-5** : essais versés : STARTTLS exigé mais non annoncé (refus en français, aucune commande après
  `CAPABILITY` sauf `LOGOUT`) ; serveur muet (délai injectable, paramètre interne `timeoutMs` de `imapList` et
  `imapProbe`, 300 ms dans l'essai).
- **MC86-M-6** : `CLOSE` et `UNSELECT` ajoutés à `MODIFYING`. **M-7** : `mailServerProblems` rejoué au début de
  chaque session IMAP (essai : liaison en clair vers un autre poste refusée, aucune connexion). **M-8** : client SMTP,
  nom de serveur TLS seulement hors adresse IP (connexion directe et STARTTLS).
- Mutations (6 sur 6 détectées) : `logger` retiré (1 échec), identité de la bibliothèque (2), total contrôlé après
  coup seulement (1), texte anglais STARTTLS (1), délai non nommé (1), contrôles non rejoués (1).

**M-18** répondue (option (a)) : client SMTP du projet gardé ; commentaire de tête de `mail-wire.ts` mis à jour.

**Portées des tables (R-48)** — choix de M (réversibles) :

- `recordings` : `recording_shares`, `recording_share_grants` → projet par `project_id` ;
  `recording_share_authorizations` → espace (`tableScopes`, sans effet sur la capture).
- `connectors` : **MC86-K-8** : `connector_connections`, `connector_links`, `connector_syncs` → **propres au poste**
  (`stationTables`). Raison : chemin d'un fichier de ce poste (`file_path` pour un fichier local), copies de sauvegarde
  locales (`file_before`, `file_after`, `previous_copy`), base de la comparaison à trois points propre au fichier lu
  ici ; une connexion WebDAV garde un identifiant lié au secret du coffre de ce poste. Conséquence acceptée : ces
  lignes ne sont plus copiées dans l'état initial. (*Corrigé au moment C MC88, MC88-M-1* : inexact dans ce lot : le
  déclencheur « aucune suppression » de `connector_syncs` faisait échouer tout le retrait générique dès qu'une
  synchronisation était tracée, donc l'état initial n'était plus chargé ; corrigé au lot suivant, migration
  `connectors.0004`.) Messagerie : `connector_mail_accounts` → **projet** par `project_id`
  (serveurs sans secret ; chaque poste saisit son mot de passe) ; `connector_mail_proposals`, `connector_mail_sends` →
  projet par `account_id` → `connector_mail_accounts.project_id`. La déclaration `replication` ajoutée pour les tables
  propres au poste garde **toutes** les méthodes du module non captées (`uncapturedMethods: ['connectors.*']`), comme
  avant.
- `providers` : choix **propres au poste** (clé dans le coffre de ce poste, adresse souvent locale, accord donné ici,
  trace des envois de ce poste) ; **non déclaré dans ce lot** : la déclaration fait échouer deux essais de la
  coordination qui prennent `providers` comme module sans déclaration ; demande **M-19**.
- Essai `tests/integration/connectors-portees.test.ts` : `checkTableScopes` sur le schéma réel (aucun problème pour
  `recordings` et `connectors`, aucune table répliquée sans portée), chaque table `connector_*` a exactement un sort
  (propre au poste ou portée), aucune méthode de `connectors` captée. Mutations (3 sur 3 détectées) : capture activée,
  portée retirée, portée fausse.
- Limite : l'effet du retrait des tables de connexion au premier démarrage du point et à `sync.join` n'est pas essayé
  ici (mécanisme générique de K, `station.ts`).
- **Vérifié** : `npm install` puis `npm run verify` (**16:17:42Z** → 16:27:46Z, après le dernier changement de code,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 953 tests réussis**, 36 ignorés ; e2e **103
  réussis**, 1 ignoré. Typecheck, lint et frontières conformes. `check-overlaps` après la poussée : consigné à la
  prochaine livraison.

## Moment C MC88 (LIV-20261006-1800-M, 2026-10-06) — compte rendu

`135b637` non levé (bloquant MC88-M-1). Corrigé ici, avec la réserve, les mineurs et la déclaration de `providers`.

- **MC88-M-1** (bloquant) — **choix : migration** `connectors.0004_station_syncs`, qui retire le déclencheur
  `connector_syncs_no_delete` (modèle `extensions.0007_station_runs` de N) ; `connector_syncs_no_update` est gardé (la
  trace reste non modifiable) ; le service ne supprime jamais une trace. `connector_syncs` reste propre au poste.
  Essai `tests/integration/connectors-station.test.ts` : connexion de tableur, **première synchronisation tracée**
  (trace et liens), connexion d'un fournisseur, compte de messagerie ; état initial chargé au premier démarrage du point,
  puis `sync.join` d'un poste B : sur le point et sur B, aucune ligne des six tables propres au poste, compte de
  messagerie copié ; poste d'origine intact, trace toujours non modifiable. Mutation : migration neutralisée → échec
  « IMMUTABLE : la trace d’une synchronisation ne se supprime pas » (le défaut relevé).
- **MC88-M-2** (réserve) : total reçu **surveillé pendant toute la session IMAP** (toutes les 20 ms, en plus des contrôles
  après chaque étape et chaque message) ; au-delà de 8 Mio, liaison fermée et refus « trop volumineuse ». Essais : masse
  de réponses non étiquetées (40 Mio proposés) pendant `EXAMINE` et pendant `UID SEARCH` : refus, et le serveur simulé
  a écrit moins de 16 Mio quand le client ferme. Mutation : surveillance retirée → 2 échecs.
- **MC88-M-3** : l'historique (table commune) ne reçoit plus le chemin du fichier : `fileName` (nom seul) remplace
  `filePath` dans les événements `connector` « created » et « updated ». Essai : sur A, le point et B, aucun événement
  `connector` ne contient le chemin ni `filePath` ; le nom est présent. Mutation : `filePath` rétabli → échec. Limite :
  les événements déjà écrits par une version antérieure gardent le chemin.
- **MC88-M-4** : l'essai des portées compare la portée entière de `connectors` (et sa déclaration `replication`) ;
  mutation (`via` vers une autre colonne sur `connector_mail_proposals`) → échec.
- **MC88-M-7** : un serveur qui a répondu puis fermé la liaison (codes `Closed…`, `NoConnection` d'imapflow) donne
  « liaison fermée par le serveur (code) », jamais « injoignable ». Essai (serveur qui dit bonjour puis ferme) ;
  mutation → échec.
- **MC88-M-5** (information) : en déclarant `replication` pour ses tables propres au poste, `connectors` (et désormais
  `providers`) devient un module **déclaré** : la raison de non-capture de ses méthodes passe de `undeclared` à
  `declared` (par `uncapturedMethods`) ; aucune méthode n'est captée, comme avant.
- **MC88-M-6** (information, limite écrite) : un message dont les en-têtes demandés dépassent 1 Mio fait refuser toute
  la liste (« trop volumineuse », borne par réponse `IMAP_MAX_RESPONSE_BYTES`) ; choix prudent gardé (un tel en-tête
  n'est pas un usage courant), à revoir si un cas réel apparaît.
- **M-19** répondue : `providers` déclaré (`stationTables` : `provider_configs`, `provider_tests`, `provider_runs` ;
  `uncapturedMethods: ['providers.*']`) ; aucun déclencheur « aucune suppression » sur ces tables. Essais : portées
  (`checkTableScopes` sans problème, déclaration entière comparée, aucune méthode captée) et retrait générique (essai
  ci-dessus). Mutation : `provider_configs` hors des tables propres au poste → échec.
- MC88-M-8 : transmis à K (lot L2), rien à faire ici.
- **Vérifié** : `npm install` puis `npm run verify` (**17:57:02Z** → 18:08:59Z, après le dernier changement de code,
  dossier temporaire court redirigé, retiré ensuite) → **code 0** ; **2 974 tests réussis**, 36 ignorés ; e2e **104
  réussis**, 1 ignoré. Typecheck, lint et frontières conformes. `check-overlaps` après la poussée : consigné à la
  prochaine livraison.

### 2026-10-07T19:24Z - Reprise locale Devin — connectors.0005 (MC88-N-1 en symétrie, proposition de la revue MC90)

Worktree isolé `project-os-wt/k-retrait` (renommage en `agent-1` refusé par Windows — dossier verrouillé par un
processus externe ; travail fait sur place), branche `devin/m-connectors-0005` depuis `216eead6` (indépendante de N).

**Changement** — `src/backend/modules/connectors/migrations.ts` : nouvelle migration `connectors.0005_syncs_no_delete`
qui recrée `connector_syncs_no_delete`, `CREATE TRIGGER IF NOT EXISTS`, texte exact de la migration figée 0001 (même
corps, même message RAISE). Justification : depuis K-L1a (MC88-M-1, choix R-42), le retrait générique
(`sync/station.ts`) lève puis recrée dans sa transaction les déclencheurs `BEFORE DELETE` de chaque table retirée — la
défense est rétablie sans empêcher le retrait. Aucune migration existante modifiée ; `connector_links` (supprimé
légitimement par le service) et `connector_mail_sends_no_delete` (lot L2 de K) non touchés.

**Fichier de K adapté** : `tests/integration/sync-retrait-declencheurs.test.ts`, `HISTORIC_TRIGGERS` :
`CREATE TRIGGER` → `CREATE TRIGGER IF NOT EXISTS` pour les deux déclencheurs (sinon « already exists » une fois
0008/0005 appliquées) — même changement que sur `devin/n-extensions-0008`, donc fusion sans conflit.

**Essais** — `tests/integration/connectors-station.test.ts` : (a) nouvel essai — après une synchronisation de tableur
tracée, le déclencheur est présent (`BEFORE DELETE` dans `sqlite_master`) et `DELETE FROM connector_syncs` direct sur
le poste d'origine est refusé « IMMUTABLE: la trace d’une synchronisation ne se supprime pas » ; (b) l'essai existant
(point + `sync.join`, tables propres au poste vidées) passe toujours ; (c) nouvel essai statique — aucun fichier de
`src/` hors `sync/station.ts` ne contient `DELETE FROM connector_syncs` (regex insensible à la casse, guillemets
optionnels, comme l'essai statique de `extensions-station.test.ts`).

**Mutations** (à la main, annulées ; essai ciblé `connectors-station.test.ts`) : **2/2 détectées** — migration
`connectors.0005` retirée → (a) échoue (déclencheur absent, `.toMatch()` sur `undefined`) ; `DELETE FROM
connector_syncs` injecté dans `connectors/service.ts` → (c) échoue (`service.ts` cité comme contrevenant).

**Vérifié** (`ELECTRON_RUN_AS_NODE` retiré ; pas de suite complète, en cours sur l'assemblage) :
- `npm.cmd exec -- vitest run tests/integration/connectors-station.test.ts tests/integration/connectors-portees.test.ts tests/integration/sync-retrait-declencheurs.test.ts tests/integration/connectors.test.ts` : **4 fichiers, 46 essais réussis, 0 échec** (10,3 s) ;
- `npm.cmd run typecheck` : exit 0 ;
- `node scripts/controle/check-overlaps.mjs --chantier M` : « aucun chevauchement trouvé ».

### 2026-10-12 — Livraison de coordination : corrections de l’audit

Les seules implémentations et chemins énumérés dans les fiches CORR-DATA, CORR-IDENTITE et CORR-AUDIO sont transférés à ces responsables. Les motifs ci-dessus ont été retirés ou précisés pour empêcher une édition concurrente ; les anciens comptes rendus sont historiques. Le reste des fonctions de ce chantier est inchangé. Aucun autre agent actif ne travaille sur les mêmes chemins.


### 2026-10-12 — Annonce COORD, correction des constats de l’audit

La coordination reprend de façon bornée les adaptations dans ses fichiers partagés et les fichiers suivants de ce chantier ; aucun travail concurrent actif sur ces chemins après revue des branches. Les responsabilités générales ne sont pas transférées.

- `src/core/providers/assistants.ts`
- `src/backend/modules/providers/service.ts`
- `src/renderer/features/providers/ProviderDialog.tsx`
- `src/renderer/features/providers/ProvidersPage.tsx`
- `src/renderer/features/connectors/ConnectionForm.tsx`
- `src/renderer/features/connectors/ConnectorsPage.tsx`

2026-10-12 — COORD adapte uniquement le tableau des tables propres au poste de `tests/integration/recordings.test.ts` : ajout recording_audio_purges livré par AUDIO.


2026-10-12 — QA-004 : tests historiques nommés dans CORR-QA.md transférés au lot QA. Corrections des seules fixtures/préconditions et attentes selon plateforme ; assertions de sécurité conservées. Helpers communs sous contrôle COORD. Aucun fichier produit transféré.

2026-10-12 — COORD adapte le lecteur partagé `src/core/connectors/ics.ts` : DTEND invalide doit produire le même diagnostic que DTSTART invalide (demande FORMATS ICS). Le lecteur reste unique ; les tests d’import FORMATS couvrent ce refus.

2026-10-12 — Adaptation d’intégration SEC-005 par COORD annoncée : tests/integration/recordings-shares.test.ts
et recordings-excerpts.test.ts. Les fournisseurs simulés citent désormais un passage réellement présent dans
la transcription. Les vérifications de non-réplication et de contrôle d’accès sont conservées ; le témoin de migration
0005 injecte explicitement l’ancien libellé au lieu d’exiger une ancienne sortie du produit mis à jour.
### 2026-10-12 — Adaptation COORD du lecteur ICS partagé

La coordination complète la détection des récurrences du composant VEVENT dans
`src/core/connectors/ics.ts` : EXRULE, EXDATE et RECURRENCE-ID suivent RRULE/RDATE.
FORMATS retire ensuite son contrôle global dans l’import afin qu’une règle de
VTIMEZONE ne fasse pas refuser un événement ponctuel. Les lignes repliées restent
traitées par le lecteur commun ; aucun deuxième parseur n’est ajouté.

### 2026-10-12 — Moment A/B proposé : agenda ICS entrant (FONC-002)

M reprend une tranche locale avec confirmation manuelle, sur branche
`codex/corrections-agenda-entrant`. L’agent précédemment chargé de FORMATS réalise
cette tranche sous la responsabilité M, sans attribution concurrente. COORD livre
le contrat public avant les consommateurs : CalendarConfig union sortant historique
(direction facultative outgoing) / entrant (direction incoming, typeKey, fields,
valueMappings facultatif), et sourceKind facultatif à connectors.inspect.

Fichiers bornés : `src/core/connectors/spreadsheet.ts`, `values.ts`, `formats.ts` ;
`calendar.ts` seulement pour typer explicitement la configuration sortante ;
`src/backend/modules/connectors/service.ts`, `index.ts` ;
`src/renderer/features/connectors/ConnectionForm.tsx`, `SyncPanel.tsx`, `labels.ts`,
`ProjectConnectorsTab.tsx` ; `tests/unit/connectors.test.ts`, `connectors-guards.test.ts`,
`tests/integration/connectors-calendar-import.test.ts`, `connectors-formats.test.ts`,
`tests/e2e/connectors.spec.ts`. Corpus ICS fictifs dans `tests/fixtures/connectors/`.
Les contrats, lecteur ICS partagé, registre et matrice générée restent COORD.

Réutiliser parseIcs/icsTable et planSheetSync : mode entrant étroit, aucun second
parseur/moteur. UID exact sensible à la casse, aucun rapprochement titre/référence,
fichier jamais écrit. Conflit : fichier ou ignorer ; ignorer conserve l’ancienne
base et donc le conflit. UID disparu/annulé : signal sans suppression implicite.
Type/sens immuables après premier lien, récurrence ou fichier illisible bloque.
Les dates/heures/fuseaux restent distincts, aucune conversion UTC devinée.
Réseau et automatisation refusés dans cette tranche ; aucune case distante fermée.
Exiger créations/mises à jour/idempotence/conflits/droits/rollback/persistance,
source en lecture seule et un parcours Electron. Revue A/B avant code, puis C.

2026-10-12 — Complément d’attribution ICS entrant :
`src/renderer/features/connectors/ConnectorsPage.tsx`, uniquement la carte agenda
qui distingue maintenant entrant/sortant et les commandes applicables. M seul
éditeur, nécessaire au typage de l’union et à l’annonce exacte de la fonction.
Aucun réglage de synchronisation réseau entrant ajouté. Revue A/B complémentaire.

2026-10-12 — Correction COORD de fidélité ICS après contre-revue :
`src/core/connectors/ics.ts`, `src/core/imports/ics.ts` et
`tests/unit/connectors-ics-read.test.ts` sont repris pour préserver les secondes
et les fins horodatées (heure/fuseau), séparer la fin exclusive journée entière,
et refuser une durée non interprétée. Aucune lecture parallèle de ces propriétés.
Les neuf colonnes historiques restent dans le même ordre ; les colonnes de fin
horodatée sont ajoutées. M reprend ses tests API/Electron après le contrat lecteur.
Revue A/B complémentaire avant modification ; l’assemblage de la tranche initiale
reste immuable pendant sa vérification.

### 2026-10-12 — Livraison locale de l’agenda entrant

Revue A/B indépendante favorable transmise par COORD, complément ConnectorsPage compris. Clone
`/workspace/project-os-corr-agenda`, branche `codex/corrections-agenda-entrant`, base `a0489c4f`.
Contrat COORD inspect ICS `f1eb0cb7` et attribution `7a27980b` repris sans autre changement de contrat.
Le lecteur `parseIcs` et l’adaptateur `icsTable` restent inchangés. Aucune dépendance ajoutée/réinstallée.

Mode entrant dans `planSheetSync`, même conversion des valeurs, règles métier, contrôles d’accès et transaction.
UID exact (après la lecture partagée qui retire les espaces de bord), jamais rapproché par référence/titre.
Créations/mises à jour persistantes ; conflits fichier/ignorer seulement ; la base ignorée reste inchangée.
Annulations et disparitions sont des signaux sans écriture d’objet. Les valeurs vides associées sont explicites
à la création : aucune valeur par défaut présentée comme synchronisée alors que la source reste vide.
Un statut vide associé est une erreur avant création ; l’inspection ne le propose pas si tous les statuts sont vides.

Le fichier local ne passe jamais par le rendu ou l’écriture du tableur ; empreinte recontrôlée après les
écritures du noyau, avant validation de la transaction. Source changée ou refus tardif → objets et liens annulés.
Sens/type figés après synchronisation ; réseau et application par politique refusés pour cette direction.
L’écran réutilise correspondances, choix de valeurs, confirmation, historique et reprise existants.

Preuves réelles sous `/workspace/corrections-project-os-2026-10-12/preuves/` :

- `agenda-regressions` : **195 tests réussis**, 12 fichiers, dont **37 nouvelles intégrations API**.
  Témoins : création/mise à jour/idempotence, deux UID de casse différente, titre identique sans rapprochement,
  conflit ignoré puis repris, annulation/disparition/objet supprimé, quinze récurrences repliées ou non,
  calendrier malformé, dates et fuseaux, fin exclusive, champs vides, décision terminée confirmée séparément,
  droits réels et simulés, refus tardif et fichier changé pendant application, bornes, réouverture et historique.
- `agenda-e2e-initial` : **1 parcours Electron réussi** ; `agenda-e2e-regressions` : **3 réussis**, agenda entrant,
  ancien CSV/agenda sortant et XLSX/formule protégée. Seuls dialogues natifs substitués pour choisir les fichiers ;
  import, synchronisation et persistance réels. Captures inspectées dans `preuves/agenda-entrant/`.
- `agenda-build-final`, `agenda-boundaries`, `agenda-types-renderer`, `agenda-overlaps-static` : réussis.
- `agenda-types-final` : **échec restant externe à cette tranche** : contrat `imports.accessStatus` présent
  dans la base, handler encore absent de `backend/modules/imports/index.ts` (DATA). Aucun contournement de type.
  Vérification Node complète à refaire sur l’assemblage avec DATA ; TypeScript renderer réussit séparément.
- Première recette API : 31 réussis / 2 échecs dans les nouveaux tests (mauvais emplacement de
  `pendingConflicts`, clôture demandée en dérogation dans une méthode qui ne la permet pas). Les attentes sont
  corrigées vers le résumé de connexion et la clôture approuvée du témoin ; aucune protection ni assertion retirée.

Déclaration ICS import F2 pour les champs associés d’événements individuels locaux, avec limites affichées ;
matrice générée et documentation FORMATS à COORD. Aucun support de récurrence, CalDAV entrant, politique
automatique ou recette Windows annoncé. Vérification assemblée et contre-revue du moment C encore requises.

### 2026-10-12 — Contre-revue : précision des horaires ICS

Le lecteur historique tronquait les secondes et n’exposait pas l’heure/fuseau de fin. Correction du seul
lecteur et de `icsTable` par **COORD** (`7c453aef`, copie locale cherry-pick `e06e8280`), sans nouveau parseur.
Cette reprise M ajoute une vraie fixture fictive (`agenda-secondes-fin.ics`) et trois régressions API :
deux événements TZID/UTC gardent les secondes de DTSTART/DTEND dans les objets, date/heure/fuseau de fin
distincts, aucune fin de journée entière inventée et second passage sans changement ; DURATION, normal
ou replié, produit un diagnostic bloquant, aucune création partielle. Les neuf colonnes historiques sont
conservées, trois colonnes de fin horodatée sont ajoutées. Les limites de la déclaration sont précisées.

- `agenda-horaires-red` : trois échecs attendus contre l’ancien lecteur (neuf colonnes seulement, DURATION
  accepté sans diagnostic), avant adoption de la correction partagée.
- `agenda-horaires-final` : **88 réussis** — 40 intégrations agenda entrant, 24 imports ponctuels,
  11 tests du lecteur et 13 CalDAV. Aucun échec/ignoré dans cette cible.
- `agenda-horaires-build` : construction réussie.
- `agenda-horaires-types` : seul échec connu de la base isolée, handler `imports.accessStatus` DATA absent ;
  aucune modification du service Imports ni contournement des types dans cette reprise.

Le test d’import ponctuel et son mapping de douze colonnes sont livrés dans un commit **FORMATS distinct**,
autorisé par COORD sur son attribution d’origine. Le fichier partagé du lecteur n’est pas modifié par M.

13 octobre 2026 — La relance ICS entrant manuel est intégrée localement dans 88be8801, qualification composée Linux favorable (preuves/QUALIFICATION_COMPOSEE.json et revue-moment-c-qualification-composee.md dans le dossier corrections). Le chantier reste actif pour ses autres missions ; aucun transport agenda distant ni qualification Windows déduits.

### 2026-10-16 — Reprise d'une lecture coupée sur une connexion gardée ouverte (recette Windows 38948936384)

Intégration de la coordination (chantier win-webdav, relu et approuvé). Constat : à la recette Windows hébergée,
`connectors-webdav.test.ts` (politique d'écriture RC-01, RC-04) a reçu « Serveur « 127.0.0.1:… » injoignable
(ECONNRESET) » au premier `connectors.run`. Cause établie et reproduite sous Linux avec le Node de la recette (24.21.0,
undici 7.29.1) : une lecture part sur une connexion gardée ouverte que le serveur ferme au même instant ; le client
reçoit une coupure avant toute réponse. Dans l'essai, le serveur simulé partageait la boucle d'événements du client
avec la fermeture d'inactivité par défaut de Node (5 s + 1 s) : un travail synchrone qui retient la boucle au-delà
suffit (6,5 s reproduisent le message exact). Hors essai, un vrai serveur qui ferme à l'heure provoque la même coupure
quand la requête part à l'instant de la fermeture (mesuré : 13 échecs sur 300 sous Node 24.21, 136 sur 300 sous
Node 22). Pourquoi seulement sous Windows : hypothèse non mesurée (blocages synchrones de `icacls`, `whoami`, `chcp` à
la création et à l'ouverture d'un espace).

**Fait** : `src/backend/modules/connectors/remote.ts` (`send`) renvoie **une fois** une lecture (`GET`, `HEAD`,
`OPTIONS`, `PROPFIND`) coupée avant toute réponse (`ECONNRESET`, `EPIPE`, `UND_ERR_SOCKET`), dans le délai restant de
l'échange, seulement si un échange avec la même origine a abouti dans ce processus depuis moins de 10 min ; jamais une
écriture (`PUT`, `DELETE`), jamais `ECONNREFUSED`, un délai ou une adresse refusée ; message inchangé si la reprise
échoue (RFC 9112 § 9.3.1). Les lectures CalDAV passent par la même fonction. Serveurs simulés WebDAV et CalDAV : plus
de fermeture d'inactivité par défaut (comme `assistant-server.ts`, MC27-M-1) ; WebDAV : coupure nette et fermeture
précoce simulables (`failNext: 'reset'`, `idleCloseMs`). Quatre essais (lecture reprise une fois, écriture jamais
reprise, premier échange jamais repris, course réelle) : rouges avant, verts après, sous Node 22 et 24.21.

**Limites et points ouverts** : la garde « jamais au premier échange » vaut par origine, pas par connexion (une
connexion neuve coupée dans les 10 min est reprise une fois — sans effet de bord pour une lecture) ; la revue MC27-M-1
jugeait une reprise dans le transport « un changement du produit, pas sans décision » : choix prudent retenu, à
confirmer ou retirer par le propriétaire (`OPEN_QUESTIONS.md`) ; écritures conditionnelles (`If-Match`) jamais
reprises ; non exécuté sous Windows (codes de coupure rendus par Windows non vérifiés).

2026-11-15 — **Annonce d’ORCH (P-6) à M** (D-231, tranche d’ORCH `D231-E2E-WINDOWS`) : `tests/e2e/recordings.spec.ts` reçoit une attente selon le mode (« uniquement » l’état du moteur de transcription affiché sur la carte : sur l’application installée, le moteur local est livré dans le paquet, la carte propose « Transcrire » ; sur les sources, phrase « non installé » inchangée) ; constat de la seconde recette Windows (run 43733136882). Aucune session ne tourne pour ce titulaire.
