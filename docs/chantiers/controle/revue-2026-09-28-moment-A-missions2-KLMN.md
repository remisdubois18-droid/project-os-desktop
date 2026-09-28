# Moment A des missions 2 des chantiers K, L, M, N — 2026-09-28

Procédure `PROCEDURE.md` (P-2, moment A ; P-4 : les parties bloquées sont retirées ou attendent un pré-câblage nommé).
Chaque mission ne part qu'après l'intégration de la relance en cours du chantier. La coordination écrit la section
« Mission 2 » et les fichiers attribués dans la fiche du chantier au lancement, met le registre à jour et rejoue le
contrôle automatique.

## Revues indépendantes

Rapports publiés tels quels :

- `revues/2026-09-28-moment-A-missions2-KLMN.md` : revue de la version 1 (constats A2-*), verdict « chevauchement à
  résoudre » ;
- `revues/2026-09-28-moment-A-missions2-KLMN-contre-revue.md` : contre-revue de la version 2 (constats A2b-*),
  verdict « chevauchement à résoudre » : 35 constats A2 (16 traités, 4 retirés, 15 en partie) et 14 nouveaux, surtout
  des précisions de texte et des pré-câblages ;
- `revues/2026-09-28-moment-A-missions2-KLMN-levee.md` : vérification de levée de la version 3 (constats A2c-*) :
  K, L, M « aucun chevauchement trouvé » ; N « chevauchement à résoudre » pour la seule partie `data.write` au-delà de
  la création (A2c-2) ; correction de `copyFileAtomic` demandée (A2c-1). Corrections faites ci-dessous (« Suites de la
  vérification de levée ») ; la partie concernée de N est restreinte à la création (P-4).

Les brouillons relus sont publiés à côté (`revues/2026-09-28-missions2-brouillon-v1.md` et `-v2.md` ; les rapports
les citent sous leur nom de travail `scratchpad/gen/missions2.md` et `missions2-v2.md`). La version 3 ci-dessous applique chaque correction de la contre-revue (tableau en fin de document). Les missions ne
sont lancées qu'après une vérification indépendante de cette version (levée, P-5).

## Pré-câblages faits par la coordination

- **D2-3** : toute demande ou vérification de permission du navigateur est refusée pour l'interface
  (`src/main/main.ts`, e2e `tests/e2e/permissions.spec.ts`, intégré `d705e04`).
- **Contrats, modules et modules d'interface vides** `sync` (K) et `recordings` (M) : `src/core/contracts/api/{sync,
  recordings}.ts`, `src/backend/modules/{sync,recordings}/index.ts`, `src/renderer/features/{sync,recordings}/index.tsx`,
  inscrits dans les trois registres (A2b-G-3).
- **Copie atomique en flux** (A2b-M-1) : `copyFileAtomic(source, cible, { failure, maxBytes?, readOnly? })` dans
  `src/backend/util/files.ts` (par morceaux, empreinte SHA-256 et taille calculées pendant la copie, cible existante
  jamais remplacée, rien de créé en cas d'échec) et `sha256File` dans `src/backend/util/hash.ts` ; tests
  `tests/unit/files.test.ts`. Fonction `TECH.ecriture-atomique` (coordination).
- **Registre** : `TECH.transport-http` complété (`endpoint.ts`), `TECH.etats-integration` (`status.ts`, M),
  `TECH.ecriture-atomique` (coordination) ; lignes `prévu` des missions 2 ; CH-37 « corrigé sur branche ».
- **Écarts** : EC-46 (identité du poste et données propres au poste) et EC-47 (liste commune des opérations sensibles)
  écrits dans `docs/coordination/ECARTS.md`.

## Ordre d'intégration et de lancement (A2b-G-2)

1. **M** : relance 2 intégrée (`e716b89`, `d705e04`) ; mission 2 lancée après la vérification de levée.
2. **K** et **N** : relances 3 en revue ; chacun reçoit sa mission 2 après son intégration. Le point 2 de K (précisions
   des capacités) vise des méthodes de M et de N : il ne part qu'après l'intégration de N.
3. **L** : relance 2 en revue ; mission 2 après son intégration (indépendante des autres).

## Décisions de la coordination pour ces missions (choix techniques réversibles)

- **D2-1 — Fonctions communes de M et lecture XLSX (A2-L-1, A2-G-4, A2b-G-1, A2b-L-1)**. Sous la responsabilité de M,
  réutilisées en lecture seule par tous, tout ajout passant par une demande à M via la coordination :
  - `TECH.transport-http` : `src/core/providers/transport.ts` (`boundedFetch`, `scrubSecrets`),
    `src/core/providers/endpoint.ts` (`checkEndpoint`, `isLoopbackHost`, `originOf`, `hostOf`, `destinationLabel`),
    `src/core/providers/secret-binding.ts` (`bindSecret`, `readBoundSecret`) : tout client HTTP du produit, tout
    contrôle d'adresse et tout secret lié à une adresse passent par eux (K côté poste, N pour `network.hosts`) ;
  - `TECH.etats-integration` : `src/core/providers/status.ts` (états « conçu », « testé sur serveur simulé »,
    « vérifié ») ;
  - `TECH.xlsx-ecriture` : `src/core/connectors/xlsx-sheet.ts` ;
  - lecture XLSX : `src/core/imports/xlsx.ts` (`UC06.xlsx`, coordination), en lecture seule pour tous ; une extension
    (plusieurs feuilles, texte enrichi) est une demande à la coordination ; corpus construit par
    `tests/fixtures/imports/xlsx-builder.ts`.
- **D2-2 — Stockage de l'audio (A2-M-1, A2b-M-1, A2b-M-4, A2b-M-6)** : fichiers sous `files/recordings/<réunion>/`,
  copiés par `copyFileAtomic` (flux, empreinte, taille maximale fixée par M) avec `portableFileName` ; métadonnées dans
  les tables du module `recordings`, qui enregistre le `project_id` à la création (lu par `meetings.get`, appelé par le
  dispatcher) et résout sa cible d'accès sur sa propre table ; pas de pièce jointe de réunion (règles de conservation
  distinctes, R-31). La sauvegarde reprend le dossier `files/` comme aujourd'hui ; appliquer la conservation ne modifie
  pas une sauvegarde déjà faite : l'écran de conservation le dit (information ; question ouverte si le propriétaire
  veut davantage). Limite écrite : un fichier audio peut déjà entrer comme pièce jointe ou comme document, hors accord
  et hors conservation ; toute passerelle vers le module d'enregistrement demande une décision de la coordination.
- **D2-3 — Permissions du navigateur (A2-M-6)** : refus par défaut (fait) ; le micro ne sera accordé qu'au parcours
  d'enregistrement, par un pré-câblage ultérieur de la coordination.
- **D2-4 — Point de synchronisation (A2-K-5, A2b-K-3)** : sous la couche backend, `src/backend/sync-server/**` ; le
  processus séparé se construit et se lance dans un test comme `tests/integration/backup-interruptions.test.ts`
  (`buildSync` d'esbuild puis `spawn`), sans modifier `build.mjs` ni `package.json` ; l'entrée de lancement séparée et
  l'empaquetage sont demandés à la coordination le moment venu.
- **D2-5 — Identité du poste (A2-G-5, A2-N-3, A2b-K-2)** : **non tranchée** ; écart EC-46 (proposition attendue de K
  dans son ADR). Aucun identifiant de poste n'est créé ni stocké dans ces missions : l'identifiant du nœud est un
  paramètre de l'horodatage ; l'adresse du point est rangée dans les tables du module `sync` de l'espace ; le jeton
  dans le coffre du poste, lié à son adresse par `bindSecret`.
- **D2-6 — Écritures indirectes (A2-G-6, EC-44, A2b-M-3)** : N écrit seulement par le dispatcher (`ctx.app.call`),
  jamais par un service. Les sorties d'IA de M passent par le **mécanisme de propositions du noyau** (`proposals`,
  `sourceKind: 'ai'`), comme l'assistant P5 aujourd'hui : c'est le circuit unique des sorties d'IA (RC-01, D-08) ; les
  propositions de réunion (`meetings.createProposal`) restent celles des notes humaines. La source d'une proposition
  extraite est la réunion ; une extraction déjà faite pour la même version d'une transcription est signalée avant
  d'être refaite (doublons). L'affichage de ces propositions dans l'écran de la réunion est un pré-câblage ultérieur de
  la coordination (hors mission). Jamais d'écriture dans les tables ni par le service d'un autre module.
- **D2-7 — Transcription (A2b-M-2)** : les types existants de `src/core/providers/catalog.ts` (`TranscriptionRequest`,
  segments, résultat ; fournisseurs `transcription-local`, `transcription-external`) sont étendus, jamais réécrits
  ailleurs ; l'envoi à un moteur externe est une méthode `providers.*` de M (par exemple `providers.transcribe`),
  appelée par `recordings` via le dispatcher ; l'accord donné pour chaque envoi est tracé par `recordings`. Cette
  méthode ne reçoit qu'une **référence d'enregistrement** (jamais un chemin libre) et **refuse** tout appel sans un
  accord tracé pour cet envoi (jeton ou empreinte émis par `recordings`) : un appel direct sans accord est refusé
  (test ; A2c-3). Une transcription longue dépasse la limite de texte de `providers.run` (20 000 caractères) : le
  contrat de P5 est étendu par M (limite ou découpage), les doublons sont contrôlés par `recordings`, jamais une
  seconde logique d'extraction (A2c-4).
- **D2-8 — Écritures d'extension (A2b-N-1, A2c-2)** : dans cette mission, `data.write` = **propositions de création**
  par `proposals.create` seulement (le mécanisme du noyau, `UC33.propositions-noyau`) ; `sourceKind` (`extension`) et
  `sourceId` fixés par le courtier, jamais par l'extension ; modification, transition et suppression par une extension
  **refusées** avec un message clair ; aucune autre forme de proposition dans le module Extensions ; libellé et
  description de `data.write` alignés. Une proposition de modification demanderait d'abord un pré-câblage du noyau par
  la coordination. **Application par politique : hors mission 2** ; l'application par politique attend une liste commune des
  opérations sensibles (RC-04), désignée par la coordination (écart EC-47), pour ne pas écrire une deuxième liste à
  côté de celle des connecteurs (`src/core/connectors/policy.ts`, M).
- **D2-9 — Mode équipe des permissions X3 (A2b-N-2 ; R-29, décision déléguée)** : les permissions de la mission 2 de N
  (`data.write` en propositions, `files.choose`, `network.hosts`) restent accordées au niveau de l'espace, comme X2 ;
  en mode équipe, l'écran d'accord affiche la limite « accord valable pour tous les postes de l'espace » ; l'accord
  propre au poste attend EC-46. Choix réversible, à revoir avec EC-46 ; écrit comme suite de R-29 dans
  `docs/coordination/REGISTRE_DECISIONS.md` (A2c-5).
- **D2-10 — Précisions des capacités (A2-K-9, A2b-K-1)** : les méthodes de conservation de M (`recordings.setRetention`,
  `recordings.applyRetention` : noms fixés ici) demandent une précision de K (« administration », portée espace) ; la
  mission 2 de M n'est intégrée qu'avec cette précision (relance nommée de K après la poussée de M) ; M les teste en
  mode individuel en attendant. **Révisée le 2026-09-28 (moment C de la mission 2 de M)** : la précision de K ne peut
  porter que sur des méthodes présentes dans l'assemblage ; ordre retenu : la mission 2 de M est intégrée avec la
  règle par défaut (écriture, portée espace, permission explicite : prudente), puis K ajoute les précisions de
  `recordings.*` et de `providers.transcribe` (demande M-5 complétée) avant l'intégration de sa propre mission 2 ;
  rien n'est diffusé entre les deux intégrations.

## K — mission 2 : conception achevée de la synchronisation, précisions des capacités, premiers éléments du point

- **Préalables** : relance 3 de K intégrée (M l'est déjà) ; le point 2 après l'intégration de N.
- **UC** : UC-42 ; UC-36 (précisions).
- **Contenu** :
  1. **ADR-K3 complétée** (ADR-0012 à faire accepter) : mécanisme de capture et d'application des opérations (crochet
     de session, rejeu d'appels d'API ou jeux de modifications SQLite, à mesurer dans Electron 44 ; l'application d'une
     opération reçue passe par le dispatcher ou les services du noyau, EC-44), périmètre de C3 (entités du noyau
     d'abord), références créées hors ligne (ADR-K4 : collisions `UNIQUE (project_id, ref)` et `code UNIQUE`), proposition
     pour EC-46 (identité du poste, données propres au poste), sécurité du point (HTTPS hors du poste, identifiants
     jamais dans l'espace ni les sauvegardes, premier administrateur, limites, protocole seul exposé, jamais l'API
     générique ni `shell.*`), promotion après C5 en réutilisant l'archive de sauvegarde, états d'hébergement repris de
     `TECH.etats-integration`. Le **contrat de capture** est ensuite pré-câblé par la coordination (responsable unique
     de `session.ts` et `types.ts`), puis implémenté par K dans une mission suivante.
  2. **Précisions des capacités** (`src/core/access/**`, RC-03) : méthodes de M (demande M-2 : `providers.preview`,
     `providers.run`, `providers.runs` et `connectors.*` à la portée « projet » ; réglages → administration) et de N
     (`extensions.isolation` toujours permise ; `policy`, `activity` en lecture ; `grant`, `revoke`, `setPolicy` en
     administration ; `run`, `stop` en écriture) ; tests. Précision `recordings.setRetention` et
     `recordings.applyRetention` (administration, portée espace) dès que M a poussé son contrat (D2-10).
  3. **Logique pure** (`src/core/sync/**`) : horodatage logique hybride et ordre des opérations, testés ; l'identifiant
     du nœud est un paramètre (D2-5).
  4. **Squelette du point** sous `src/backend/sync-server/**` : serveur local de test (processus séparé lancé au moins
     une fois dans un test, D2-4), authentification refusée sans jeton, HTTPS exigé hors de la boucle locale par
     `checkEndpoint`, limites de taille et d'essais, aucune donnée métier répliquée ; client côté poste par
     `boundedFetch` ; jeton dans `ctx.secrets` (clé `sync/<nom>`), lié à son adresse par `bindSecret` (D2-1).
  5. **Écran de configuration minimal** (R-22) dans `src/renderer/features/sync/**` (module pré-câblé) : adresse du
     point, profil d'hébergement décrit par ses faits (`COLLABORATION.md` §3.1), état « conçu » ; rien n'est activé pour
     un espace individuel.
- **Hors mission** : capture et réplication réelles, créations concurrentes, promotion, C4 (mission 3), C5 à C7.
- **Critères** : espace individuel et non synchronisé strictement inchangé (suite existante sans modification) ; jeton
  absent de l'espace, de la sauvegarde, de l'export et de l'historique ; aucun identifiant de poste créé ;
  `npm run verify` ; `npm run licenses` si une dépendance est envisagée (revue de licence avant adoption).
- **Fichiers attribués** : ceux de la mission 1 ; `src/core/contracts/api/sync.ts`, `src/core/sync/**`,
  `src/backend/sync-server/**`, `src/backend/modules/sync/**`, `src/renderer/features/sync/**`,
  `tests/{unit,integration}/sync*.test.ts`, `tests/e2e/sync*.spec.ts`. Terme de l'interface : « point de
  synchronisation de l'équipe ».

## L — mission 2 : présentations et tableurs ODF, contenu actif des classeurs, modèles de classeurs

- **Préalables** : relance 2 de L intégrée ; réponse à L-5 transmise à N (P-9).
- **UC** : UC-23 à UC-28 (formats), UC-40 (formats documentaires).
- **Contenu** :
  1. **FMT-3** : présentations `.pptx`, `.odp` : importer, prévisualiser (texte des diapositives), générer depuis un
     modèle, exporter ; contenu actif détecté comme pour le texte.
  2. **FMT-2 (partie modèles)** : classeurs `.ods` et `.xlsx` comme **modèles** : import, aperçu, génération avec
     emplacements. Lecture XLSX par `src/core/imports/xlsx.ts` (D2-1, lecture seule ; extension par demande à la
     coordination) ; lecteur ODS rendant la même forme que l'import (`CsvParseResult`) ; écriture XLSX par les
     primitives de M (`TECH.xlsx-ecriture`), jamais une seconde écriture ; **contenu actif** des classeurs et des
     présentations (macros, liens externes, DDE, connexions de données) en étendant `src/core/documents/active-content.ts`
     aux parties `xl/` et `ppt/`, sans second détecteur ; **injection de formules** (valeur qui commence par `=`, `+`,
     `-`, `@` écrite comme texte).
  3. N lit les suffixes des modèles par `templateExtensions()` (demande transmise à N).
  4. Déclarations, preuves, matrice ; branchement de `CONNECTORS_FORMATS` (M intégré).
- **Hors mission** : export des vues et des registres (méthode d'API et calcul de la table d'une vue : pré-câblage de la
  coordination à venir) ; FMT-4 à FMT-6.
- **Critères** : banc des formats, corpus reproductible (fichiers réels quand ils existent sur la machine), matrice
  identique au rendu, normalisation F3 des classeurs précisée, rejeu de `tests/unit/xlsx-sheet.test.ts` et des tests
  des formats des connecteurs, `npm run verify`, `npm run licenses` ; ouverture réelle dans Excel, Calc, PowerPoint,
  Impress : recette.
- **Fichiers attribués** : ceux de la mission 1 ; `src/core/presentations/**`, `src/core/spreadsheets/**` (nouveaux,
  si nécessaires), adaptateurs `src/backend/modules/documents/{pptx,odp,ods,xlsx}.ts`.

## M — mission 2 : audio et transcription selon R-31, sans capture ni écran de réunion

- **Préalables** : relance 2 de M intégrée (fait) ; pré-câblages `recordings` et `copyFileAtomic` (faits).
- **UC** : UC-30 (enregistrement), UC-31 (transcription), UC-40.
- **Contenu** :
  1. Module `recordings` (pré-câblé) : accords tracés (enregistrement, par réunion ; envoi externe, à chaque envoi),
     notice aux participants (champs, rappel, sans texte juridique), réglages de conservation de l'audio et de la
     transcription **séparés et sans durée par défaut**, justification, aperçu de ce qui serait supprimé, application
     explicite tracée (`recordings.setRetention`, `recordings.applyRetention`, D2-10) ; stockage selon D2-2 (taille
     maximale fixée et affichée) ; import d'un fichier audio existant (pour tester sans micro).
  2. Transcription selon D2-7 : types de `catalog.ts` étendus ; moteurs **simulés** local et externe pour les tests ;
     moteur externe par une méthode `providers.*` appelée par le dispatcher, avec accord à chaque envoi (référence
     d'enregistrement seulement, refus sans accord tracé) ; transcription longue : contrat de P5 étendu (limite ou
     découpage) ; moteur local
     seulement décrit (« conçu ») tant qu'aucun composant n'est évalué (licence, taille) : l'écran le signale.
  3. Extraction d'actions depuis une transcription par l'assistant « Réunion — actions » existant (P5) : propositions du
     noyau seulement (D2-6), doublons signalés, aucune seconde logique d'extraction.
  4. Cible d'accès du module (`resolveAccessTarget`) sur sa propre table (`project_id` enregistré à la création).
- **Hors mission** : capture du micro et panneau de l'écran de réunion (pré-câblage ultérieur : point d'extension de
  l'écran de réunion et autorisation du micro) ; moteur local réel (mission 3, avec revue de licence) ; application
  automatique de la conservation (R-31).
- **Limites à écrire** : après la mission, seul un moteur externe (testé sur serveur simulé) est activable ; la
  transcription reste facultative (R-19) ; un audio peut déjà entrer comme pièce jointe ou document (D2-2).
- **Critères** : rien d'enregistré ni d'envoyé sans accord (tests) ; aucune durée par défaut ; aucun minimum légal
  codé ; application de la conservation avec aperçu et trace ; aucun fragment de clé dans les messages ; comportement en
  mode équipe décrit ; état « testé sur serveur simulé » prouvé par un test ; `npm run verify` et `npm run licenses`.
- **Fichiers attribués** : ceux de la mission 1 ; `src/core/contracts/api/recordings.ts`, `src/core/recordings/**`,
  `src/backend/modules/recordings/**`, `src/renderer/features/recordings/**`,
  `tests/{unit,integration}/recordings*.test.ts`, `tests/e2e/recordings*.spec.ts`, `tests/fixtures/recordings/**`.

## N — mission 2 : lot X3, partie 1 (écritures en propositions, fichiers choisis, hôtes réseau)

- **Préalables** : relance 3 de N intégrée ; K intégré avant le point 4.
- **UC** : UC-38.
- **Contenu** :
  1. `data.write` : **propositions de création** seulement (D2-8), par `proposals.create` appelé par le dispatcher
     (`ctx.app.call`, D2-6), sous le contrôle d'accès de K ; `sourceKind` et `sourceId` fixés par le courtier ;
     modification, transition, suppression refusées avec un message clair ; application par politique hors mission.
  2. `files.choose` : par la méthode existante `shell.chooseFile` (aucun nouveau dialogue) ; contenu remis en lecture
     seule, borné ; chemins contrôlés avec `src/backend/util/paths.ts` ; libellé de la permission aligné (« Lire »).
  3. `network.hosts` : hôtes déclarés et accordés ; adresse analysée par `checkEndpoint`, `originOf`, `hostOf` (D2-1),
     normalisée (IDN, port) ; HTTPS seulement ; boucle locale, adresses privées, de lien local et `169.254.169.254`
     refusées sauf déclaration explicite, **sur l'adresse résolue** (fonction `fetchFn` de `boundedFetch`, contre le
     changement d'adresse DNS) ; aucun identifiant ambiant ; messages passés par `scrubSecrets` ; requêtes faites par le
     processus principal avec `boundedFetch` ; tracées. La classification des adresses privées et de lien local est
     écrite dans un seul fichier de N (`UC38.extensions-x3`).
  4. Plafond : l'accord actuel reste contenu dans le plafond de `setPolicy`, vérifié par `scopeContains` de K (lecture
     seule), jamais par une logique propre.
  5. Suffixes des modèles lus par `templateExtensions()` de L ; demande L-5 prise en compte (`documents.inspectFile`
     rend `unreadable` et la remarque `unreadable_part` : le plan d'extension les affiche ou les écarte).
  6. Mode équipe selon D2-9 (limite affichée) ; l'écran de politique dit que le courtier ne peut pas vérifier qu'une
     extension qui a le réseau n'utilise pas d'IA (D-08).
- **Hors mission** : application par politique (EC-47), accord propre au poste (EC-46), `ui.panel`, `schedule`, X4.
- **Critères** : tests du plan de sécurité §4 applicables à X3 (écriture refusée hors accord, proposition créée, hôte
  non déclaré refusé, adresse privée refusée y compris après résolution, fichier hors choix refusé) ; parcours isolé
  rejoué en utilisateur non root par la coordination ; `npm run verify` et `npm run licenses` ; aucune diffusion avant
  X4.
- **Fichiers attribués** : ceux de la mission 1.

## Corrections de la contre-revue (A2b) → version 3

| Constat | Traitement |
|---|---|
| A2b-G-1 | D2-1 étendue : `endpoint.ts`, `secret-binding.ts`, `status.ts` nommés ; registre complété ; K et N les réutilisent |
| A2b-G-2 | Ordre écrit ; M intégré ; point 2 de K après N |
| A2b-G-3 | Contrats, modules et modules d'interface `sync` et `recordings` pré-câblés et attribués |
| A2b-K-1 | D2-10 : noms fixés, précision demandée à K, intégration de M conditionnée |
| A2b-K-2 | D2-5 précisée (identifiant du nœud en paramètre, aucun identifiant de poste) |
| A2b-K-3 | D2-4 : modèle de test du processus séparé cité |
| A2b-L-1 | D2-1 : lecture par `imports/xlsx.ts` imposée ; `active-content.ts` étendu, sans second détecteur |
| A2b-L-2 | L-5 transmise à N (point 5) ; réponse à L-5 à l'intégration de L |
| A2b-L-3 | CH-37 « corrigé sur branche » (`d705e04`) |
| A2b-M-1 | `copyFileAtomic` et `sha256File` pré-câblés (flux, taille maximale) |
| A2b-M-2 | D2-7 |
| A2b-M-3 | D2-6 : circuit unique des propositions du noyau pour les sorties d'IA, doublons signalés |
| A2b-M-4 | D2-2 : `project_id` enregistré à la création, cible résolue sur la table de M |
| A2b-M-5 | Limites écrites dans la mission de M |
| A2b-M-6 | Limite écrite (D2-2) |
| A2b-N-1 | D2-8 : application par politique hors mission ; EC-47 |
| A2b-N-2 | D2-9 ; point 4 reformulé |
| A2 partiels (L-6, M-7, N-1, N-4, N-6, N-7) | Critères et contenus complétés (licences, rejeux, libellé « Lire », D-08, adresse résolue, X4) |

## Suites de la vérification de levée (A2c)

| Constat | Traitement |
|---|---|
| A2c-1 | `copyFileAtomic` corrigée : temporaire propre à chaque appel, publication par lien physique sans jamais remplacer (repli contrôlé si le système de fichiers n'a pas de liens physiques), `maxBytes` invalide refusé, droits posés avant publication ; tests : deux copies simultanées, limite exacte, cible apparue pendant la copie (les deux premiers échouent sur la version précédente) |
| A2c-2 | D2-8 et point 1 de N : création seulement, `sourceKind` et `sourceId` fixés par le courtier, autres écritures refusées ; ligne `UC38.extensions-x3` précisée |
| A2c-3, A2c-4 | D2-7 et mission de M précisées (référence d'enregistrement, refus sans accord tracé ; limite de texte de P5 étendue par M) |
| A2c-5 | EC-04 attribué à M (mission 2) ; ligne `UC40.fournisseurs` mise à jour ; suite de R-29 (D2-9) écrite ; EC-46 et EC-47 : responsable coordination, sans ligne au registre (même pratique qu'EC-44 et EC-45) |
| A2c-6 | À l'intégration de la mission 2 de N : fichier de la classification des adresses et `fetchFn` nommés et inscrits au registre (lecture par tous, responsable N) |
| A2c-7 | `resolveMeetingsAccessTarget` n'était pas abandonné : attendait le crochet de K ; intégré avec K (EC-43 fermé). M n'en dépend pas (D2-2) |
| A2c-8 | Aucune action (empreinte en flux de la sauvegarde : progression et annulation propres) |

## Non vérifié

Aucun code des missions 2 n'existe encore ; la fusion à blanc et `npm run verify` des missions se feront au moment C.
Les pré-câblages de la coordination sont vérifiés par `npm run verify` sur l'assemblage (commit du pré-câblage).
