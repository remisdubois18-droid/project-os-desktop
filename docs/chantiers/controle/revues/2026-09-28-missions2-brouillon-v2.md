# Missions 2 des chantiers K, L, M, N — version 2 (après la revue du moment A, 2026-09-28)

Corrige la version 1 selon la revue indépendante `revues/2026-09-28-moment-A-missions2-KLMN.md` (verdict
« chevauchement à résoudre », constats A2-*). Chaque mission ne part qu'après l'intégration de la relance 2 du
chantier. Les parties bloquées par la revue sont **retirées** (règle P-4) ou attendent un pré-câblage de la
coordination, nommé. La coordination écrit la section « Mission 2 » et les fichiers attribués dans la fiche de chaque
chantier au lancement, met le registre à jour (lignes `prévu`) et rejoue le contrôle automatique (A2-G-1).

## Décisions de la coordination prises pour ces missions (choix techniques réversibles)

- **D2-1 — Écriture XLSX commune (A2-L-1, A2-G-4)** : les primitives pures `src/core/connectors/xlsx-sheet.ts`
  (chantier M) deviennent la fonction commune `TECH.xlsx-ecriture`, responsable M ; L les réutilise en lecture seule ;
  tout ajout passe par une demande à M via la coordination. Même règle pour `TECH.transport-http`
  (`src/core/providers/transport.ts` : `boundedFetch`, `scrubSecrets`, responsable M) : tout client HTTP du produit
  l'utilise (K côté poste, N pour `network.hosts`).
- **D2-2 — Stockage de l'audio (A2-M-1)** : fichiers sous `files/recordings/<réunion>/`, écrits par l'écriture
  atomique commune `writeFileAtomic` (`src/backend/util/files.ts`, coordination, lecture seule) ; métadonnées dans
  les tables du module `recordings` ; pas de pièce jointe de réunion (règles de conservation distinctes, R-31). La
  sauvegarde reprend le dossier `files/` comme aujourd'hui ; appliquer la conservation ne modifie pas une sauvegarde
  déjà faite : l'écran de conservation le dit (information, pas une décision du propriétaire ; question ouverte si le
  propriétaire veut davantage).
- **D2-3 — Permissions du navigateur (A2-M-6)** : refus par défaut pour l'interface (fait par la coordination,
  `src/main/main.ts`, test `tests/e2e/permissions.spec.ts`). Le micro ne sera accordé qu'au parcours d'enregistrement,
  par un pré-câblage de la coordination (demande de M avec le point d'entrée exact).
- **D2-4 — Couche du point de synchronisation (A2-K-5)** : sous la couche backend, `src/backend/sync-server/**`
  (typé, contrôlé par les frontières, construit) ; l'entrée de lancement séparée et l'empaquetage sont demandés à la
  coordination le moment venu.
- **D2-5 — Identité du poste et données propres au poste (A2-G-5, A2-N-3)** : **non tranchée dans ces missions** ;
  écart EC-46 ouvert pour la coordination (proposition attendue de K dans son ADR de synchronisation) ; les parties
  qui en dépendent sont retirées (accord du poste de N ; tables « propres au poste » de K).
- **D2-6 — Écritures indirectes (A2-G-6, EC-44)** : N écrit seulement par le dispatcher (`ctx.app.call`), jamais par
  un service ; M idem pour ses propositions ; le pré-câblage EC-44 reste à la coordination.

## K — mission 2 : conception achevée de la synchronisation, précisions des capacités, premiers éléments du point

- **UC** : UC-42 ; UC-36 (précisions).
- **Contenu** :
  1. **ADR-K3 complétée** (ADR-0012 à faire accepter) : mécanisme de capture et d'application des opérations
     (crochet de session, rejeu d'appels d'API ou jeux de modifications SQLite — à mesurer dans Electron 44), périmètre
     de C3 (entités du noyau d'abord), références créées hors ligne (ADR-K4 : collisions `UNIQUE (project_id, ref)` et
     `code UNIQUE`), identité du poste et données propres au poste (proposition pour EC-46), sécurité du point (HTTPS
     hors du poste, identifiants jamais dans l'espace ni les sauvegardes, premier administrateur, limites, protocole seul
     exposé, jamais l'API générique ni `shell.*`), promotion après C5 en réutilisant l'archive de sauvegarde, états
     d'hébergement « conçu », « testé », « vérifié » repris de M (`src/core/providers/status.ts`). Le **contrat de
     capture** est ensuite pré-câblé par la coordination (responsable unique de `session.ts` et `types.ts`), puis
     implémenté par K dans une mission suivante.
  2. **Précisions des capacités** (`src/core/access/**`, RC-03) : méthodes de M (demande M-2 :
     `providers.preview/run/runs` et `connectors.*` à la portée « projet » ; réglages → administration) et de N
     (proposition : `extensions.isolation` toujours permise ; `policy`, `activity` en lecture ; `grant`, `revoke`,
     `setPolicy` administration ; `run`, `stop` écriture) ; tests.
  3. **Logique pure** : horodatage logique hybride et ordre des opérations (`src/core/sync/**`), testés.
  4. **Squelette du point** sous `src/backend/sync-server/**` : serveur local de test (processus séparé lancé au moins
     une fois dans un test), authentification refusée sans jeton, HTTPS exigé hors de la boucle locale, limites de
     taille et d'essais, aucune donnée métier répliquée encore ; client côté poste par `boundedFetch`.
  5. **Écran de configuration minimal** (R-22) : adresse du point, profil d'hébergement décrit par ses faits
     (`COLLABORATION.md` §3.1), état « conçu » ; rien n'est activé pour un espace individuel.
- **Hors mission** : capture et réplication réelles, créations concurrentes, promotion, C4 (mission 3), C5 à C7.
- **Critères** : espace individuel et non synchronisé strictement inchangé (suite existante sans modification) ;
  jeton du poste absent de l'espace, de la sauvegarde, de l'export et de l'historique ; `npm run verify` ;
  `npm run licenses` si une dépendance est envisagée (revue de licence avant adoption).
- **Fichiers attribués** : ceux de la mission 1 ; `src/core/sync/**`, `src/backend/sync-server/**`,
  `src/backend/modules/sync/**` (vide jusqu'au pré-câblage), `src/renderer/features/sync/**`,
  `tests/{unit,integration}/sync*.test.ts`, `tests/e2e/sync*.spec.ts`. Terme de l'interface : « point de
  synchronisation de l'équipe » (le mot « synchronisation » seul désigne déjà les connecteurs).

## L — mission 2 : présentations et tableurs ODF, contenu actif des classeurs, génération XLSX commune

- **UC** : UC-23 à UC-28 (formats), UC-40 (formats documentaires).
- **Contenu** :
  1. **FMT-3** : présentations `.pptx`, `.odp` : importer, prévisualiser (texte des diapositives), générer depuis un
     modèle, exporter ; contenu actif détecté comme pour le texte ;
  2. **FMT-2 (partie modèles)** : classeurs `.ods` et `.xlsx` comme **modèles** : import, aperçu, génération avec
     emplacements ; écriture XLSX par les primitives de M (D2-1), jamais une seconde écriture ; contenu actif des
     classeurs (macros, liens externes, DDE, connexions de données) et **injection de formules** (valeur qui commence
     par `=`, `+`, `-`, `@` écrite comme texte) ;
  3. N lit les suffixes de modèles par `templateExtensions()` : demande transmise à N (A2-L-4) ;
  4. déclarations, preuves, matrice.
- **Hors mission** : export des vues et registres (la méthode d'API et le calcul de la table d'une vue appartiennent à
  la coordination : pré-câblage à venir, A2-L-2) ; FMT-4 à FMT-6.
- **Critères** : banc des formats, corpus reproductible (fichiers réels quand ils existent sur la machine), matrice
  identique au rendu, `npm run verify` ; ouverture réelle dans Excel, Calc, PowerPoint, Impress : recette.
- **Fichiers attribués** : ceux de la mission 1 ; `src/core/presentations/**`, `src/core/spreadsheets/**` (nouveaux,
  si nécessaires), adaptateurs `src/backend/modules/documents/{pptx,odp,ods,xlsx}.ts`.

## M — mission 2 : audio et transcription selon R-31, sans capture ni écran de réunion

- **UC** : UC-30 (enregistrement), UC-31 (transcription), UC-40.
- **Contenu** :
  1. module `recordings` (contrat et module pré-câblés par la coordination au lancement : A2-G-3) : accords tracés
     (enregistrement par réunion, envoi externe à chaque envoi), notice aux participants (champs, rappel, sans texte
     juridique), réglages de conservation audio et transcription **sans durée par défaut**, justification, aperçu de
     ce qui serait supprimé, application explicite tracée ; stockage selon D2-2 ; import d'un fichier audio existant
     (pour tester sans micro) ;
  2. contrat de moteur de transcription (segments horodatés, langue, erreurs, données envoyées déclarées) ; moteurs
     **simulés** local et externe pour les tests ; moteur externe par `boundedFetch` avec accord à chaque envoi ;
     moteur local facultatif seulement décrit (« conçu ») tant qu'aucun composant n'est évalué (licence, taille) ;
  3. extraction d'actions depuis une transcription par l'assistant « Réunion — actions » existant (P5) : propositions
     seulement (RC-01), aucune seconde logique d'extraction ;
  4. cible d'accès des identifiants du module (`resolveAccessTarget`) ; précisions de capacités demandées à K
     (« régler et appliquer la conservation » : administration, portée espace).
- **Hors mission** : capture du micro et panneau dans l'écran de réunion (pré-câblage de la coordination : point
  d'extension de l'écran de réunion et autorisation du micro, D2-3) ; moteur local réel.
- **Critères** : rien d'enregistré ni d'envoyé sans accord (tests) ; aucune durée par défaut ; application de la
  conservation avec aperçu et trace ; aucun minimum légal codé ; `npm run verify`.
- **Fichiers attribués** : ceux de la mission 1 ; `src/core/recordings/**`, `src/backend/modules/recordings/**`,
  `src/renderer/features/recordings/**` (composants prêts à brancher), `tests/{unit,integration}/recordings*.test.ts`,
  `tests/fixtures/recordings/**`.

## N — mission 2 : lot X3, partie 1 (écritures par le noyau, fichiers choisis, hôtes réseau)

- **UC** : UC-38.
- **Contenu** :
  1. `data.write` : écritures par le dispatcher seulement (D2-6), sous le contrôle de K ; régime RC-04 :
     **proposition** par défaut, application par politique seulement si l'espace l'a accordée, jamais pour les
     opérations sensibles (liste minimale commune avec M : suppression ou archivage, écrasement d'une valeur modifiée
     des deux côtés, décision arrivant dans un état terminé) ; règle des sorties d'IA : toute écriture d'une extension
     est une proposition tant que l'extension ne déclare pas le contraire et que la politique ne l'accorde pas (le
     courtier ne peut pas savoir qu'une sortie vient d'une IA) ;
  2. `files.choose` : par la méthode existante `shell.chooseFile` (aucun nouveau dialogue) ; contenu remis en lecture
     seule, borné ; chemins contrôlés avec `src/backend/util/paths.ts` ;
  3. `network.hosts` : hôtes déclarés et accordés, requêtes faites par le processus principal avec `boundedFetch`
     (D2-1) ; HTTPS seulement ; adresses de la boucle locale, privées, de lien local et `169.254.169.254` refusées sauf
     déclaration explicite ; tracées ;
  4. plafond de l'espace : vérification qu'un accord reste dans le plafond par `scopeContains` de K (lecture seule),
     jamais par une logique propre ;
  5. suffixes des modèles lus par `templateExtensions()` de L (A2-L-4).
- **Hors mission** : accord propre au poste (attend EC-46, D2-5), `ui.panel`, `schedule`, X4.
- **Critères** : tests du plan de sécurité §4 applicables à X3 (écriture refusée hors accord, proposition créée,
  politique respectée, hôte non déclaré refusé, adresse privée refusée, fichier hors choix refusé) ; parcours isolé
  rejoué en utilisateur non root par la coordination ; `npm run verify`.
- **Fichiers attribués** : ceux de la mission 1.
