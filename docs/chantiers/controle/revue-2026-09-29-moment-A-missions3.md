# Moment A des missions suivantes — K, L, M, N (missions 3) et G (mission 2, EC-39) — 2026-09-29

**Version 2.1 — corrigée après la revue indépendante du moment A et sa vérification de levée** (P-5 : « aucun
chevauchement trouvé » ; réserves A3L-* traitées, §12) ; D3-7 et §9 mis à jour le 2026-09-29 après les décisions du
propriétaire R-33 (lancement conditionnel) et R-34 (transcription locale dans l'installateur final)
(`PROCEDURE.md`, P-2, P-7). Aucune mission n'est lancée par ce document : le lancement attend (1) la vérification
indépendante de cette version, (2) les pré-câblages nommés ci-dessous pour les parties qui en dépendent, (3) **l'accord
du propriétaire** (décision R-32 du 2026-09-29 : « Prépare les missions suivantes » ; aucune diffusion, aucun
déploiement payant).

## Revues

- `revues/2026-09-29-moment-A-missions3.md` : revue indépendante de la version 1 (constats A3-*), verdict
  « chevauchement à résoudre » **limité à une partie de G** (modèles documentaires d'un pack, A3-GP-1) : un constat
  bloquant (partie), six majeurs (dépendances à écrire dans les pré-câblages), quinze mineurs, trois informations
  (compte corrigé, A3L-10). Contrôle automatique :
  « aucun chevauchement trouvé » (statique, complet, et par chantier G, K, L, M, N) ; aucune branche en avance sur
  l'assemblage.
- `revues/2026-09-29-missions3-brouillon-v1.md` : la version 1 relue, publiée telle quelle.
- `revues/2026-09-29-moment-A-missions3-levee.md` : vérification de levée de la version 2 (P-5) : verdict **« aucun
  chevauchement trouvé »** ; A3-GP-1 levé sur le fond ; réserves A3L-1 à A3L-13 (trois majeures, à écrire avant le
  lancement des parties concernées, qui attendaient déjà P3-1 ou P3-8) ; parties libres : L points 1, 2, 3, 5 ; M points
  3, 4, 6 ; N points 1, 3 et ADR du point 2 ; G (workflows et formulaires) après P3-8.
- Chaque constat est traité dans le texte ci-dessous ; tableaux de correspondance aux §11 (A3-*) et §12 (A3L-*).

Base : assemblage `968023d`. Missions 2 de K, L, M, N closes le 2026-09-29 (R-32, périmètre des missions seulement : ni
validation finale des chantiers, ni validation des 42 cas d'usage). Limites et suites de départ :
`docs/coordination/ECARTS.md` et bilans des missions 2 dans les fiches, reportés dans les sections « Mission 3 » des
fiches K, L, M, N (A3-G-3).

Séparation des natures : **décision confirmée** (propriétaire) ; **choix technique réversible de la coordination**
(D3-n) ; **proposition** ; **point ouvert**.

## 1. Décisions confirmées sur lesquelles s'appuient les missions

- R-01, R-03, R-21, R-22 (collaboration, hébergement au choix de l'équipe, aucun obligatoire) ; R-29 (octroi des
  permissions d'extension, délégué) ; R-17 (code d'extension isolé) ; R-02, R-20 (tous les formats des deux suites et
  produits à part) ; R-04, R-23, R-31 (audio, transcription locale et externe au choix, accords distincts,
  conservation réglée séparément, rien par défaut) ; R-15 (packs créés et partagés par les utilisateurs, sans
  appartenance obligatoire ; installation et évolution sans effacer ni imposer) ; R-19 (produit complet sans IA) ;
  R-32 (clôture des missions 2, préparation des missions suivantes, EC-39 à attribuer).
- Consignes permanentes : desktop Electron seulement ; aucune dépendance obligatoire à un serveur, un cloud, un
  abonnement ou une IA ; aucune règle métier d'organisation ; aucun achat de certificat ; aucun texte juridique
  définitif ; aucune validation officielle ni décision métier à la place d'un humain ; chantiers existants, sans
  coordination parallèle.

## 2. Choix techniques de la coordination pour ces missions (réversibles)

- **D3-1 — Identité du poste (EC-46)** : la proposition de K (ADR-K3, complément, point 4) est retenue : aucun
  identifiant de poste avant l'inscription au point ; à l'inscription, le point attribue l'identifiant de nœud ; le
  poste le garde **hors de l'espace, dans le coffre du poste** (`ctx.secrets`, clé `sync/…` fixée par K), à côté du
  jeton (A3-K-2 : aucun module n'accède aux réglages du poste ; aucun pré-câblage de plus). Données propres au poste
  dans des tables **déclarées non répliquées** (D3-2) ; restaurées sur un autre poste, leurs lignes d'un autre nœud
  sont inertes. En mode individuel ou avant l'inscription : aucun nœud, comportement actuel (accords au niveau de
  l'espace, D2-9).
  - **Lecture du nœud par les autres modules (A3L-3)** : le coffre est propre à chaque module ; K expose une méthode de
    lecture `sync.*` (nom fixé par K) qui rend l'identifiant de nœud de ce poste et l'état d'inscription ; N et les
    tables propres au poste l'obtiennent par le dispatcher (`ctx.app.call`), jamais en lisant le coffre de `sync`.
  - **Le nœud dans l'espace (A3L-2)** : l'identifiant de nœud figure normalement dans les horodatages et dans les lignes
    propres au poste ; ce qui est exigé, c'est que le nœud **de ce poste** ne soit lu que dans le coffre, jamais déduit
    de l'espace ni d'une sauvegarde.
  - **Coffre illisible après l'inscription (A3L-4)** : à écrire dans l'ADR de K avec N ; proposition : le poste est
    traité comme non inscrit (file d'envoi conservée, non envoyée ; réinscription guidée) ; les accords propres au poste
    ne s'appliquent plus, **sans repli silencieux** sur l'accord de l'espace (l'extension redemande l'accord).
- **D3-2 — Contrat de capture des opérations (réponse K-9, ADR-0012 ; A3-K-1, A3-K-3)** : pré-câblé par la coordination
  **avant** le lancement de K, avec sa propre revue indépendante, dans `src/backend/workspace/session.ts`,
  `src/backend/modules/types.ts`, `src/backend/api/dispatcher.ts` **et les services du noyau**
  `src/backend/modules/core/**` (contrat `src/core/contracts/api/core.ts` si un identifiant devient paramètre). Il
  couvre :
  - déclaration des tables répliquées et propres au poste par module (noms fixés au pré-câblage) ;
  - crochet appelé dans la transaction de `record()`, avec la méthode et les paramètres validés de l'appel de premier
    niveau ;
  - **un seul type d'opération** (appel d'API validé : méthode, paramètres validés, identifiants créés dans l'ordre,
    révision de base, compte, horodatage logique hybride) ; le type `SyncOperation` de K (`src/core/sync/operations.ts`,
    entité et changements) est aligné ou dérivé par K (A3-K-3) ;
  - **rejeu sous le compte auteur** : exécution de l'appel et écriture de l'historique au nom de ce compte, réservées au
    module `sync` (jamais offertes à l'interface) ;
  - **identifiants imposés** jusqu'aux services du noyau (création), dans l'ordre de création, appels imbriqués compris ;
    acceptés seulement d'un rejeu par le module `sync` (sur le point **et** sur chaque poste), jamais d'un appel de
    l'interface ;
  - **appels imbriqués** (`ctx.app.call`) : non captés séparément ; ils sont rejoués par l'appel de premier niveau
    (la revue du pré-câblage vérifie ce choix) ;
  - **méthodes non captées** déclarées (A3L-8) : méthodes du poste (`shell.*`, `workspace.*`, `profile.*`, coffre),
    méthodes à paramètres binaires ou à chemins locaux (morceaux d'audio de la capture, fichiers choisis) : jamais
    captées ni rejouées ; le fichier qui en résulte suivra la synchronisation des fichiers (C5).

  Aucune capture n'est implémentée par K avant ce pré-câblage (réponse K-9).
- **D3-3 — Écritures des services contrôlées objet par objet (EC-44, K-5 ; A3-M-1)** : crochet d'autorisation dans la
  session, appelé par les services d'écriture du noyau avec le compte qui a configuré ou lancé l'opération (connecteur,
  import, extension, assistant) : **pré-câblage de la coordination**, décision d'accès **écrite par K**
  (`src/core/access/**`). Un refus par objet est **présenté à l'analyse** (connecteurs, import), jamais une annulation
  surprise au milieu d'une application ; adaptation des connecteurs et de l'assistant par M (mission 3, point 7), de
  l'import par la coordination. Le pré-câblage fournit une **décision simulable** pour les tests (A3L-9) : M prouve le
  refus par objet avec elle, puis rejoue son test avec la décision réelle de K après l'intégration du point 4 de K.
  Même revue que D3-2.
- **D3-4 — Liste commune des opérations sensibles (EC-47, RC-04 ; A3-M-5)** : une constante unique, contrat partagé
  tenu par la coordination (`src/core/contracts/sensitive-operations.ts`) : **identifiants et libellés des catégories**
  (RC-04 et catégories actuelles des connecteurs), chaque consommateur gardant sa correspondance vers ses opérations.
  Ordre : (1) la coordination publie la constante ; (2) M l'adopte dans `src/core/connectors/policy.ts` avec un test
  d'équivalence du comportement de `policyVerdict` avant et après ; (3) N l'utilise ensuite. Entre (1) et (2), le
  chevauchement sera inscrit comme connu et accepté (temporaire) à la publication de la constante.
- **D3-5 — Export des vues en classeur (fin de FMT-2 ; A3-L-1 à A3-L-3)** : pré-câblage de la coordination :
  (a) calcul de la table d'une vue (colonnes et lignes **telles qu'affichées**, colonnes calculées des modules
  comprises, avec les options de l'écran : filtre des terminés, tri, recherche), fonction pure du noyau
  `src/core/domain/**` ; (b) `src/renderer/features/projects/views/ListView.tsx` **consomme** cette fonction (un seul
  calcul, A3-L-2) ; (c) **point d'extension des actions d'une vue** (`src/renderer/features/types.ts`,
  `registry.ts`, affiché dans les écrans des vues) que L remplit avec son action « Exporter » (A3L-7 : la coordination
  n'écrit pas dans le contrat de L). L écrit la méthode d'API `documents.exportView` (contrat de L,
  `src/core/contracts/api/documents.ts`) et les écrivains `.xlsx` (primitives de `TECH.xlsx-ecriture` de M en lecture seule), `.ods` et `.csv`
  (**à écrire** sur l'écrivain commun `src/core/domain/csv.ts` : aucun export de vue n'existe aujourd'hui, A3-L-3).
  Portée : les **vues de la méthode** ; les registres propres des modules (risques, budget) sont hors mission.
  Précision d'accès demandée à K (A3-G-1).
- **D3-6 — Écran de réunion et micro (M ; A3-M-2, A3-M-3, A3-GP-3)** : pré-câblage de la coordination, tout le reste à
  M :
  - (a) gestionnaire de permissions de `src/main/main.ts` : le micro n'est accordé **que pendant une capture armée par
    le module `recordings`** (accord d'enregistrement en vigueur, capture démarrée) ; refus par défaut conservé (D2-3) ;
    mécanisme du signal fixé au pré-câblage ;
  - (b) point d'extension de l'écran de réunion pour le panneau d'un module : contrat d'interface
    `src/renderer/features/types.ts` et `src/renderer/features/registry.ts`, emplacement dans
    `src/renderer/features/meetings/**` ; texte « aucun enregistrement audio ni transcription » de `MeetingView.tsx`
    mis à jour ;
  - (c) affichage des propositions d'IA dont la source est la réunion (D2-6), dans l'écran de la réunion (coordination
    seule ; M l'**utilise**) ;
  - (d) transport de la capture : méthode `recordings.*` de M recevant des **morceaux bornés** (le pont `invoke`
    actuel suffit si la méthode accepte des octets ; sinon le pont est complété par la coordination) ; **écrivain en
    flux** borné et synchronisé sur le disque, aide commune de la coordination dans `src/backend/util/files.ts`
    (`TECH.ecriture-atomique`), utilisée par M.
- **D3-7 — Moteur de transcription local (M ; A3-M-4) — mis à jour le 2026-09-29 après la décision R-34 du
  propriétaire.** Deux niveaux distincts :
  - **Cible (décision du propriétaire R-34)** : l'**installateur final** contient le **moteur** et **au moins un modèle**
    de transcription utilisable **hors ligne**, **sans téléchargement supplémentaire** après l'installation.
  - **Mission 3 de M (évaluation, puis présentation au propriétaire)** : ADR et rapport comparatif des candidats
    (programmes et modèles), avec pour **chacun** : taille ajoutée à l'installateur ; besoins en processeur et en
    mémoire ; besoin éventuel de GPU ; vitesse ; qualité en français (mesurée sur un corpus libre de droits) ;
    fonctionnement sous Windows (mesuré sur Windows si un poste est disponible, sinon « non mesuré ») ; licences du
    programme et du modèle ; mode d'exécution isolé et borné. **Aucun plafond de ressources fixé par la coordination ni
    par M** : le compromis est choisi par le propriétaire. Si aucun candidat n'offre un compromis acceptable, les
    résultats et les options lui sont présentés **avant** tout changement de l'exigence.
  - **Après le choix du propriétaire** : intégration du moteur et du modèle retenus (M), empaquetage dans l'installateur
    (demande à la coordination : `package.json`, `electron-builder.yml`, `DEPENDENCIES.md`, CH-13), revue de licence
    avant adoption, mentions de licence (points à faire valider par un professionnel du droit avant diffusion, R-25).
    Un modèle choisi par l'utilisateur peut s'ajouter, jamais remplacer le modèle livré.
  - Le choix réversible de la version 2 (« aucun modèle livré avec l'installateur dans cette mission ») est **remplacé**
    pour la cible ; pendant l'évaluation, M n'ajoute aucun modèle à l'installateur sans le choix du propriétaire.
  - **Précision du propriétaire du 2026-09-29 vers 12:00Z** (REP-20260929-1200-R-34) : le modèle livré est
    **utilisable hors ligne sur un poste Windows bureautique courant, sans GPU dédié** ; aucun choix sur les seules
    mesures Linux ; l'évaluation est **complétée sur un poste Windows représentatif**, avec de **vrais enregistrements
    de réunions en français**, même corpus et même méthode pour Canary et Parakeet (sherpa-onnx), whisper.cpp et Vosk
    (si licences et intégration le permettent) : qualité, durée, mémoire maximale, charge du processeur, effet sur
    l'usage simultané des applications bureautiques, taille de l'installateur, fonctionnement sans téléchargement ;
    configuration **8 Go, sans AVX-512** notamment ; **résultats, limites et recommandation argumentée** présentés
    avant l'intégration. Les sessions Cloud étant Linux, la mesure se fait sur un poste fourni ou désigné par le
    propriétaire, avec une trousse de mesure préparée par M (enregistrements réels gardés sur ce poste, R-31).
- **D3-8 — Packs autonomes (EC-39 ; A3-GP-1 à A3-GP-4)** : confiés au chantier **G** (Studio, session existante
  `session_01EH1Lst7xDfpzM5mu6YJLm1`, clos depuis le 2026-09-27), relancé par une mission 2 (P-7).
  - **Aucun fichier de la coordination n'est transféré** : un module neuf `packs` (contrat
    `src/core/contracts/api/packs.ts`, logique pure `src/core/packs/**`, module `src/backend/modules/packs/**`, module
    d'interface `src/renderer/features/packs/**`) est **pré-câblé vide** par la coordination et inscrit dans les trois
    registres ; la coordination pré-câble aussi, dans `src/renderer/features/types.ts`, `registry.ts` et ses fichiers
    du Studio, les **emplacements** « Insérer depuis un pack » (éditeurs de workflows et de formulaires) et
    « Bibliothèque des packs » (P3-8).
  - **Contrat entre G et le brouillon du Studio** (A3-GP-2) : le composant de G reçoit le brouillon de méthode et rend
    un **brouillon complet modifié** ; il le construit avec les aides du Studio **en lecture seule** et le fait valider
    par `validateMethodDefinition` avant de le rendre ; le Studio l'applique comme une modification ordinaire.
    **Réutilisation imposée** : `workflowFromModel` (`src/core/studio/workflow-models.ts`), `uniqueKey`,
    `uniqueFieldKey`, `newField` (`src/core/studio/editing.ts`), `addSection`, `placeField`
    (`src/core/studio/form-layout.ts`), `validateMethodDefinition` (`src/core/domain/method-validation.ts`), schémas du
    contrat de méthode, empreinte par la fonction de `src/backend/util/hash.ts`. Si G a besoin des contrôles croisés
    des formulaires (aujourd'hui privés dans `method-validation.ts`), il les **demande** : la coordination les exporte
    (aucune seconde validation).
  - **Modèles documentaires (A3-GP-1, levée de la partie bloquée)** : **option (a)** retenue. Un pack de G ne contient
    que des **références** de modèles ; à l'insertion, un modèle absent de la bibliothèque est **signalé**, jamais créé
    par G. **Forme de la référence (A3L-1)** : un modèle de la bibliothèque générique n'a pas de clé portable ; la
    référence est l'**empreinte de la version du modèle** (`TemplateVersion.sha256`, lue par l'API de L en lecture
    seule), avec nom et format indicatifs ; correspondance exacte par empreinte, sinon « modèle absent » avec les modèles
    de même nom **proposés au choix** de l'utilisateur, jamais une association automatique. L'ADR de G établit par un
    test si l'empreinte survit à l'aller-retour export → extension → import (le retrait des métadonnées peut la changer) ;
    sinon, une clé portable est **demandée à L** (moment B), jamais un index propre à G. Le **transport des fichiers**
    reste l'extension déclarative de N (qui installe déjà des modèles par `documents.importTemplate`) ; qu'une extension
    transporte aussi un pack de G est une **demande à N au moment B**, hors mission. Le champ `dependencies` du pack de
    méthode (`src/core/studio/pack.ts`, coordination) reste réservé et refusé : il n'est **pas** un troisième chemin ;
    son usage futur suivra la même règle (références seulement).
  - **Frontière et vocabulaire (A3-GP-4)** : les modèles de workflow **fournis** (EC-37, `workflow-models.ts`) restent à
    la coordination ; les packs **de l'espace** sont à G ; même fonction de copie. Nom de format distinct
    (`project-os/element-pack`, proposé ; « pack d'éléments » à l'écran) du « pack de méthode »
    (`project-os/method-pack`). Tables du module `packs` : contenu de l'espace, **répliquées** une fois D3-2 en place ;
    libellés du journal demandés à la coordination. `resolveAccessTarget` du module `packs` écrit par G ; précisions
    d'accès demandées à K (A3-G-1).
  - **Remappage des clés** (A3L-12) : aucune aide du Studio ne remappe les clés citées par les formules et les
    conditions d'un élément inséré ; G l'écrit dans `src/core/packs/**` en s'appuyant sur `formulaInputs`
    (`src/core/studio/expression-editing.ts`) pour lister les champs cités, et le décrit dans son ADR ; toute aide
    réutilisable par le Studio est ensuite proposée à la coordination.
- **D3-9 — Ordre et dépendances (A3-N-1)** :
  - **sans pré-câblage** : L points 1, 2, 3, 5 ; M point 3 (évaluation du moteur local) et points 4, 6 ; N points 1, 3
    et l'ADR de `ui.panel` (point 2) ;
  - **après P3-8** : G (workflows et formulaires ; modèles par références) ;
  - **après P3-4** : L point 4 ; **après P3-3** : M points 1, 2 ; **après P3-5** : M point 5, puis N point 4 (après
    l'adoption par M, D3-4, et après P3-6) ; **après P3-7** : N point 2 (implémentation) ;
  - **après P3-1 et P3-2** (revus) : K ; M point 7 (après P3-2) ; **N point 5 après l'intégration de l'inscription d'un
    poste par K** (mission 3 de K, point 2), pas seulement après P3-1 ;
  - **précisions d'accès (A3-G-1)** : après l'intégration de chaque mission, K ajoute les précisions RC-03 des méthodes
    neuves (ordre de D2-10 révisée) ; chaque chantier écrit sa demande (« Demandes au coordinateur ») ; en attendant,
    règle par défaut prudente (écriture, portée espace, permission explicite).
- **D3-10 — Passerelle audio pièce jointe ou document → enregistrement (D2-2 ; A3-G-4)** : décision de la coordination
  à écrire pendant la mission 3 de M (travaux §8, P3-9), après la capture ; en attendant, la limite reste écrite (EC-04).

## 3. K — mission 3 : synchronisation réelle, première partie (C3) ; suites d'UC-36

- **UC** : UC-42 (réplication), UC-36 (écritures des services, affichage des limites, précisions d'accès).
- **Préalables** : pré-câblages P3-1 et P3-2 intégrés et revus ; D3-1.
- **Contenu** :
  1. **Capture et journal d'opérations local** (contrat D3-2) : opérations = appels d'API validés ; file d'envoi
     persistante, reprise après coupure ; méthodes du poste et tables propres au poste jamais captées ; `SyncOperation`
     aligné sur le type unique (A3-K-3).
  2. **Inscription d'un poste au point** (D3-1) : identifiant de nœud attribué par le point, gardé dans le coffre du
     poste ; méthode de lecture `sync.*` du nœud de ce poste et de l'état d'inscription pour les autres modules
     (A3L-3) ; comportement si le coffre devient illisible (A3L-4, ADR avec N) ; jeton par compte émis par le point après
     le premier administrateur ; **révocation d'un jeton**.
  3. **Réplication des entités du noyau d'abord** (projets, objets, liens, propositions, phases et jalons, références
     de projet, méthodes publiées) : envoi, réception, **rejeu par le dispatcher sous le compte auteur** (mêmes contrôles
     d'accès et conditions de workflow), revalidation par l'autorité ; opération refusée conservée et présentée, jamais
     perdue ; publication d'une version de méthode et numérotation définitive exigent l'autorité. **ADR de K avant le
     code (A3-K-4)** : état initial de l'espace d'équipe en C3 (proposition : archive de sauvegarde existante, comme la
     promotion) et embarquement du backend dans le point (même noyau, mêmes services) ; limite écrite : créations
     concurrentes (collisions `UNIQUE (project_id, ref)`, `projects.code UNIQUE`) **refusées, conservées, présentées**
     jusqu'à C4.
  4. **Décision d'accès des écritures des services** (D3-3, EC-44) dans `src/core/access/**`.
  5. **Suites de la mission 2** : affichage à l'écran des conséquences de la règle de liste et de la limite de
     l'extraction (M2R2-K-6) ; formes de chemin propres à Windows (`\\localhost\C$\…`, lecteur substitué) testées par
     `path.win32` ; sous macOS, la règle commune ne replie pas la casse (`src/backend/util/paths.ts`) : **limite
     écrite** (non essayé sous macOS ; R2-K-3, M2R7-K-2) ; jeton émis par le premier compte d'équipe encore valable au
     retour au mode individuel (**M2R4-M-6, attribué à K**) : corrigé ou écrit comme limite ; `[0]` sous TLS
     (M2R7-K-1) : refusé ou écrit comme « toutes les interfaces » (au choix de K, dit dans la fiche) ; ligne M2R2-K-4
     sortie des points ouverts (M2R7-K-2) ; limites rappelées (A3L-11) : un compte limité à une réunion transcrit mais
     n'extrait pas les actions (M2R3-K-1) ; compte choisi sur le poste sans authentification (ADR-K1).
  6. **Précisions d'accès** (A3-G-1) des méthodes neuves des autres chantiers, après leur intégration.
- **Hors mission** : C4 (conflits présentés, créations concurrentes, références hors ligne, ADR-0013), C5 (fichiers),
  promotion (C7), hébergements (C6), chiffrement de la copie locale (ADR-0014), entrée de lancement empaquetée du point
  (demandée à la coordination quand C3 fonctionne).
- **Critères** : deux instances de l'application et un point en test automatisé : modifications croisées, coupure
  réseau, reprise, droit retiré pendant un travail hors ligne (opérations refusées, conservées, présentées) ; espace
  individuel strictement inchangé ; jeton jamais dans l'espace, l'historique, la sauvegarde ni l'export ; le nœud de
  ce poste lu seulement dans le coffre, jamais déduit de l'espace ni d'une sauvegarde (A3L-2) ; état « testé sur serveur simulé » seulement quand la réplication est exercée par un test ;
  `npm run verify` ; `npm run licenses` si une dépendance est envisagée. « Vérifié » (deux PC Windows) seulement après
  recette (EC-01).
- **Fichiers attribués** : ceux des missions 1 et 2 (fiche K, section « Fichiers attribués »).

## 4. L — mission 3 : suites d'EC-49, formats à plat et à macros, export des vues, conception de la conversion

- **UC** : UC-23 à UC-28, UC-40 (formats documentaires), UC-16 (export des vues de la méthode, FMT-2 ; la table d'une
  vue, UC-08, reste à la coordination).
- **Préalables** : aucun pour les points 1, 2, 3, 5 ; P3-4 pour le point 4.
- **Contenu** :
  1. **EC-49, reste** (M2R6-L-5) : refus du rendu d'un document à emplacements répétés en très grand nombre **avant** le
     pic de mémoire (mesure du tas au refus) ; essais E19 (valeur de liste volumineuse en XLSX) et E20 (seuil exact de
     50 000 000 de caractères) (M2R6-L-7) ; limites de la relance 6 reprises ou écrites : refus d'une bombe de texte en
     environ 15 s (chaque caractère produit est examiné) ; budget de nœuds qui compte aussi les parties binaires
     (images, médias).
  2. **ODF à plat** `.fodt`, `.fods`, `.fodp` : importer, prévisualiser, générer, exporter avec les moteurs ODF
     existants (aucun second moteur) ; contenu actif détecté comme pour l'ODF empaqueté.
  3. **Variantes à macros** `.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm` (traitement natif, sans conversion) :
     macros **jamais exécutées**, détectées et signalées (EC-31) ; import sur confirmation explicite comme aujourd'hui ;
     format produit par la génération proposé par L en ADR (choix réversible de la coordination au moment C), sans
     retirer de fonction à l'utilisateur.
  4. **Export des vues de la méthode** en `.xlsx`, `.ods`, `.csv` par `documents.exportView` sur la table de D3-5 ;
     injection de formules neutralisée ; action « Exporter » de L dans le point d'extension des actions d'une vue
     pré-câblé par la coordination (P3-4, A3L-7).
  5. **Conception de la conversion facultative** (FMT-4 PDF, FMT-5 binaires anciens `.doc`, `.dot`, `.xls`, `.xlt`,
     `.xlsb`, `.ppt`, `.pot`, `.pps`) : ADR seulement (convertisseur déjà installé sur le poste, jamais obligatoire,
     jamais redistribué sans revue de licence ; sans convertisseur : « à faire » affiché).
  6. **Libellés de lot** de l'inventaire (`src/core/formats/inventory.ts`) alignés : variantes à macros traitées par
     cette mission, binaires anciens en FMT-5 (A3L-13).
- **Hors mission** : implémentation de FMT-4 et FMT-5 ; FMT-6 (dessin, formules, bases, messagerie, `.mpp`,
  diagrammes, notes, publication, import `.ics` et `.vcf`) ; `.rtf`, `.xml` Word 2003 ; prévisualisation fidèle (F3) ;
  export des registres propres des modules.
- **Critères** : matrice régénérée identique au rendu (`npm run formats:matrice`) ; chaque case « couverte » citée par
  un test ; bombes connues toujours refusées, modèles plausibles acceptés (rejeu des essais `formats-robustesse-*`) ;
  rejeu des tests de M (`xlsx-sheet.test.ts`) ; `npm run verify` ; `npm run licenses`. Ouverture réelle dans Word,
  Excel, PowerPoint, Calc, Impress : recette (EC-02).
- **Fichiers attribués** : ceux des missions 1 et 2 (fiche L, section « Fichiers attribués » : `src/core/documents/**`,
  `src/core/formats/**`, `src/core/spreadsheets/**`, `src/core/presentations/**`, `src/backend/modules/documents/**`,
  `src/core/contracts/api/documents.ts`, `src/renderer/features/documents/**`, tests `formats*`, `documents*`).

## 5. M — mission 3 : capture du micro, panneau de réunion, moteur de transcription local

- **UC** : UC-30 (capture), UC-31 (moteur local), UC-39 et UC-41 (adaptation à D3-3, D3-4), UC-40.
- **Préalables** : P3-3 pour les points 1 et 2 ; aucun pour les points 3, 4, 6 ; P3-5 pour le point 5 ; P3-2 pour le
  point 7.
- **Contenu** :
  1. **Capture du micro** selon R-31 : accord d'enregistrement avant de commencer (existant) ; capture **armée** par le
     module (D3-6 a) ; indicateur visible pendant la capture ; arrêt, pause ; morceaux bornés envoyés à une méthode
     `recordings.*` et écrits en flux par l'aide commune (D3-6 d) ; reprise après incident sans perte de ce qui est
     déjà écrit (fichier partiel signalé) ; taille et durée bornées ; aucun envoi externe sans l'accord distinct.
  2. **Panneau d'enregistrement dans l'écran de réunion** par le point d'extension (D3-6 b) ; les propositions d'IA de
     la réunion sont affichées par la coordination (D3-6 c) : M **l'utilise**, sans la réaliser (A3-M-3) ; validation
     humaine inchangée (D-08).
  3. **Moteur de transcription local** (D3-7, R-34) : ADR et **rapport d'évaluation** des candidats (taille ajoutée à
     l'installateur, processeur, mémoire, GPU éventuel, vitesse, qualité en français, Windows, licences du programme et
     du modèle), **présenté au propriétaire** sans plafond fixé à sa place ; prototype d'exécution isolée et bornée des
     candidats mesurés ; l'intégration du moteur et du modèle retenus dans l'installateur suit le choix du propriétaire
     (demande à la coordination) ; tant qu'aucun n'est retenu, l'état reste « conçu » et l'écran le dit.
  4. **Conservation automatique** seulement si le responsable l'active (R-31) : application tracée avec aperçu, jamais
     par défaut.
  5. **Liste commune des opérations sensibles** (D3-4) adoptée par les connecteurs, avec test d'équivalence de
     `policyVerdict`.
  6. **Points d'information des revues** : M2R2-M-5 (`providers.run` appelé directement sans garde), M2R4-M-3 (exiger un
     repère « accordé »), M2R4-M-4, M2R4-M-7, M2R5-M-3, M2R6-M-3 : traités ou écrits comme limites (au choix de M, dit
     dans la fiche) ; M2R4-M-6 est attribué à K.
  7. **Adaptation au crochet D3-3** (A3-M-1) : les écritures des connecteurs (`src/backend/modules/connectors/service.ts`)
     et de l'assistant (`src/backend/modules/providers/service.ts`) transmettent le compte qui a configuré ou lancé
     l'opération ; un refus par objet est présenté à l'analyse, jamais une annulation surprise ; test en mode équipe.
- **Hors mission** : ordre des décisions d'accord en mode équipe synchronisé (après C3 de K) ; connecteurs suivants du
  catalogue (EC-41) et autres assistants (EC-42) ; secrets WebDAV à ressaisir (M2-M-9) et listes de modèles paginées
  (m6), écrits comme limites (EC-41, EC-42) ; passerelle audio pièce jointe ou document (D3-10). Limites rappelées
  (A3L-11) : un fichier audio supprimé l'est par le système de fichiers (octets non écrasés), sauvegardes déjà faites
  inchangées ; propositions créées avant un retrait d'accord conservées.
- **Critères** : rien d'enregistré ni d'envoyé sans accord (tests) ; capture prouvée en e2e sous Linux avec une source
  audio simulée (faisabilité à établir par M ; à défaut, preuve par tests d'intégration et limite écrite) ; aucune durée
  de conservation par défaut ; aucun minimum légal codé ; état du moteur local prouvé par un test (« testé » seulement
  si exécuté réellement) ; `npm run verify` ; `npm run licenses` (revue de licence avant toute adoption). Windows, micro
  réel, coffre réel : recette (non vérifiés dans le Cloud).
- **Fichiers attribués** : ceux des missions 1 et 2 (fiche M, section « Fichiers attribués ») ; aucun fichier de l'écran
  de réunion, du processus principal ni de `src/backend/util/**` (pré-câblage D3-6).

## 6. N — mission 3 : lot X3, partie 2

- **UC** : UC-38.
- **Préalables** : aucun pour les points 1, 3 et l'ADR du point 2 ; P3-7 pour l'implémentation du point 2 ; P3-5
  (après l'adoption par M) et P3-6 pour le point 4 ; P3-1 **et** l'intégration de l'inscription d'un poste par K pour
  le point 5.
- **Contenu** :
  1. **M2R6-N-2** : essais X10, X12, X15, X16 repris comme tests (mutations V4, V9, V14, V15, V16 détectées).
  2. **`ui.panel`** : ADR d'abord (rendu d'une interface fournie par du code tiers : isolation du rendu, canal unique
     vers le courtier, aucune API de l'application, politique de contenu stricte) ; implémentation après la revue de
     l'ADR et le pré-câblage du point d'extension (P3-7).
  3. **`schedule`** : exécutions planifiées pendant que l'application est ouverte, accordées, bornées (fréquence,
     durée), tracées, arrêtées à la désactivation ou au retrait de l'accord. **Compte d'une exécution planifiée**
     (A3-N-2) : fixé dans l'ADR de N avec K (proposition : le compte qui a accordé la planification, exécution arrêtée
     s'il perd la permission ; en mode individuel, le profil du poste).
  4. **Écritures autres que la création** : propositions de modification et de transition (pré-câblage du noyau P3-6,
     D2-8) ; **application par politique** des écritures accordées (RC-01, RC-04) avec confirmation des opérations
     sensibles de la liste commune (D3-4).
  5. **Accord propre au poste** (EC-46, D3-1) dans une table déclarée non répliquée (D3-2), une fois le poste inscrit ;
     nœud et état d'inscription lus par la méthode `sync.*` de K (A3L-3) ; coffre illisible : aucun repli silencieux sur
     l'accord de l'espace (A3L-4) ; en mode individuel ou avant l'inscription : accord au niveau de l'espace, comme
     aujourd'hui (D2-9).
- **Hors mission** : X4 (plan de vérification de sécurité exécuté en entier et revue indépendante d'ensemble) ;
  activation sous Windows et macOS (isolation par plateforme à vérifier en recette ; échec explicite en attendant).
  Limite rappelée (A3L-11) : aucun autre moyen d'atteindre le canal que `pos.call` n'a été trouvé ; s'il en existait
  un, un message sans le jeton serait refusé par le courtier et tracé.
- **Critères** : plan de sécurité §4 pour chaque permission nouvelle (refus hors accord, portée voisine, révocation
  pendant l'exécution, épuisement, désactivation) ; parcours isolé rejoué en utilisateur non root par la coordination ;
  aucune élévation silencieuse à la mise à jour ; `npm run verify` ; `npm run licenses` ; aucune diffusion avant X4.
- **Fichiers attribués** : ceux des missions 1 et 2 (fiche N, section « Fichiers attribués »).

## 7. G — mission 2 : packs autonomes de workflows et de formulaires, avec références de modèles (EC-39, R-15)

- **UC** : UC-13 (packs), UC-10 (workflows), UC-08 (formulaires) ; UC-23 en lecture (références de modèles).
- **Préalables** : pré-câblage P3-8 (module `packs` vide inscrit, emplacements d'insertion du Studio, contrat du
  brouillon, D3-8).
- **Contenu** :
  1. **Format de pack d'éléments** (`project-os/element-pack`, proposé ; ADR de G) : un ou plusieurs workflows et
     formulaires (sections d'un type d'objet, avec les champs qu'elles supposent), et des **références** de modèles
     documentaires (clé et empreinte, D3-8) ; version, auteur libre, **aucune appartenance obligatoire** ; empreinte ;
     taille bornée ; lecture sans exécution.
  2. **Bibliothèque de l'espace** : créer un pack depuis des éléments d'une méthode, l'exporter, l'inspecter,
     l'importer **par copie**, jamais par remplacement ; nouvelle version installée à côté de l'ancienne ; rien de
     retiré automatiquement.
  3. **Utilisation au Studio** par les emplacements pré-câblés : insérer un workflow ou un formulaire dans un brouillon
     de méthode (copie librement modifiable, avec les aides imposées de D3-8), brouillon validé par
     `validateMethodDefinition` ; aucune modification silencieuse d'une méthode publiée ; évolution d'un pack **sans
     effacer ni imposer** (comparaison proposée, application choisie).
  4. **Références de modèles** : à l'insertion, un modèle référencé absent de la bibliothèque générique est signalé ;
     aucun fichier de modèle transporté ni créé par G (transport : extension déclarative de N, demande au moment B).
- **Hors mission** : transport d'un pack et de ses modèles dans une extension déclarative (demande à N, moment B) ;
  partage en ligne ; packs d'organisation officiels (aucune source désignée, R-15).
- **Critères** : packs de méthode existants inchangés (`studio.exportPack`, `readPack`, `importPack` et leur usage par
  le module Extensions de N rejoués) ; import d'un pack altéré refusé ; aucun remplacement ; e2e (créer, exporter,
  importer dans un autre espace, insérer, modifier, publier) ; `npm run verify` ; `npm run licenses`.
- **Fichiers attribués** : `src/core/contracts/api/packs.ts`, `src/core/packs/**`, `src/backend/modules/packs/**`
  (migrations `packs.NNNN_nom`), `src/renderer/features/packs/**`, `tests/unit/packs*.test.ts`,
  `tests/integration/packs*.test.ts`, `tests/e2e/packs*.spec.ts`, `docs/chantiers/G-studio-2.md`. Tout fichier du
  Studio (`src/core/studio/**`, `src/backend/modules/studio/**`, `src/renderer/features/studio/**`) reste en lecture
  seule : un besoin d'emplacement ou d'export de plus est une demande (moment B).

## 8. Travaux de la coordination (pré-câblages et décisions à écrire)

| Id | Travail | Pour | Revue |
|---|---|---|---|
| P3-1 | Contrat de capture (D3-2 : tables, crochet, type unique d'opération, rejeu sous le compte auteur, identifiants imposés jusqu'aux services du noyau, appels imbriqués, méthodes non captées et paramètres binaires) | K | revue indépendante avant le lancement de K |
| P3-2 | Crochet d'autorisation des écritures des services (D3-3, EC-44) avec décision simulable pour les tests ; adaptation de l'import | K, M | même revue |
| P3-3 | Micro armé par `recordings` ; point d'extension de l'écran de réunion (`types.ts`, `registry.ts`, `meetings/**`) ; propositions d'IA de la réunion ; écrivain en flux (`util/files.ts`) ; pont si nécessaire (D3-6) | M | revue ciblée |
| P3-4 | Table d'une vue, fonction pure ; `ListView.tsx` la consomme ; point d'extension des actions d'une vue, rempli par L (D3-5, A3L-7) | L | revue ciblée |
| P3-5 | Constante commune des opérations sensibles (D3-4, EC-47) ; chevauchement connu temporaire inscrit | M, N | revue ciblée |
| P3-6 | Propositions de modification et de transition dans le noyau (D2-8) | N | après l'ADR de N |
| P3-7 | Point d'extension de l'interface pour `ui.panel` | N | après l'ADR de N |
| P3-8 | Module `packs` vide inscrit ; emplacements du Studio (`types.ts`, `registry.ts`, fichiers du Studio) ; contrat du brouillon ; export des contrôles croisés des formulaires si G le demande (D3-8) | G | revue ciblée |
| P3-9 | Décision D2-2 écrite (passerelle audio pièce jointe ou document → enregistrement) (D3-10) | M | — |
| P3-10 | Conception à jour : `COLLABORATION.md` §5 (opération = appel d'API validé) et `FORMATS.md` §5 (FMT-5 : binaires par conversion ; variantes à macros traitées nativement par la mission 3 de L) — **fait dans cette version** | K, L | — |

## 9. Ce qui demande réellement l'arbitrage du propriétaire

1. ~~Autoriser le lancement~~ : **autorisé le 2026-09-29 (R-33)**, après la vérification de levée, la levée de ses
   constats bloquants et les pré-câblages nécessaires ; plan corrigé présenté d'abord si la revue modifie sensiblement le
   périmètre ou révèle un nouveau risque majeur.
2. ~~Livrer ou non un modèle de transcription avec l'installateur~~ : **décidé le 2026-09-29 (R-34)** : moteur et au
   moins un modèle hors ligne dans l'installateur final. **Reste à votre arbitrage** : le **choix du candidat** (et donc
   du compromis taille, ressources, GPU, vitesse, qualité en français), sur le rapport d'évaluation de M ; et, si aucun
   candidat n'est acceptable, le choix parmi les options présentées.
3. **Si la confidentialité devient une exigence** : chiffrement de la copie locale au-delà du chiffrement du disque du
   poste (ADR-0014).
4. **Recette sous Windows** (EC-01, EC-02, R-10) sur votre poste : une action de votre part plutôt qu'un arbitrage ; seule
   voie pour dire « vérifié sous Windows » ; elle conditionne l'activation des extensions à code sous Windows et la
   recette de la synchronisation à deux PC.
5. **Avant toute diffusion** (non demandée) : nom et signature (R-24), texte de licence validé par un professionnel du
   droit (R-25), revue de sécurité d'ensemble des extensions (audit externe éventuel : votre choix), hébergement réel
   d'un point par une équipe (aucun déploiement payant sans votre accord).

Ne demandent **pas** votre arbitrage (choix techniques réversibles, consignés ; revue A3-G-7 : aucun arbitrage réel
oublié) : D3-1 à D3-10, EC-44, EC-46, EC-47, ordre des formats, conception des packs.

## 10. Non vérifié à ce stade

- Pré-câblages P3-1 à P3-9 : n'existent pas encore ; leur forme exacte relève de leurs revues propres.
- Faisabilité d'un e2e de capture du micro sous Linux avec une source audio simulée : à établir par M.
- Composants de transcription locale et corpus audio français libre de droits : à évaluer par M (ADR).
- Windows, macOS : hors de portée du Cloud.

## 11. Correspondance des constats de la revue (version 1 → version 2)

| Constat | Gravité | Traitement dans cette version |
|---|---|---|
| A3-GP-1 | bloquant (partie) | D3-8 « Modèles documentaires » : option (a), références seulement ; transport par l'extension de N (moment B) ; `dependencies` du pack de méthode non utilisé ; §7 points 1 et 4 réécrits |
| A3-GP-2 | majeur | D3-8 « Contrat entre G et le brouillon » et « Réutilisation imposée » ; P3-8 |
| A3-GP-3 | mineur | D3-6 b et D3-8 nomment `src/renderer/features/types.ts` et `registry.ts` ; registre `UC13.emplacements-packs` et `UC30.ecran-reunion` |
| A3-GP-4 | information | D3-8 « Frontière et vocabulaire » |
| A3-L-1 | majeur | D3-5 (c) : entrée « Exporter » pré-câblée ; méthode `documents.exportView` au contrat de L ; précision d'accès à K |
| A3-L-2 | mineur | D3-5 (b) : `ListView.tsx` consomme la fonction pure |
| A3-L-3 | mineur | D3-5 : CSV à écrire sur l'écrivain commun ; « registres » = vues de la méthode, registres des modules hors mission |
| A3-M-1 | majeur | D3-3 ; M point 7 ; P3-2 (import par la coordination) ; D3-9 |
| A3-M-2 | mineur | D3-6 a et d ; P3-3 |
| A3-M-3 | mineur | M point 2 réécrit (utilise l'affichage pré-câblé) |
| A3-M-4 | mineur | D3-7 (adoption du programme = demande à la coordination) ; §9 point 2 |
| A3-M-5 | mineur | D3-4 : ordre coordination → M → N, test d'équivalence, chevauchement connu temporaire |
| A3-N-1 | majeur | D3-9 et §6 alignés ; N point 5 après l'inscription d'un poste par K ; mode individuel |
| A3-N-2 | mineur | N point 3 : compte d'une exécution planifiée fixé dans l'ADR avec K |
| A3-K-1 | majeur | D3-2 : rejeu sous le compte auteur, identifiants imposés jusqu'aux services du noyau, point et postes, appels imbriqués ; P3-1 |
| A3-K-2 | majeur | D3-1 : identifiant de nœud dans le coffre du poste |
| A3-K-3 | mineur | D3-2 : type d'opération unique ; K point 1 |
| A3-K-4 | mineur | K point 3 : ADR de K (état initial, backend dans le point) ; limite des créations concurrentes |
| A3-G-1 | mineur | D3-9 « précisions d'accès » ; K point 6 ; D3-8 (`resolveAccessTarget` de `packs`) |
| A3-G-2 | mineur | `ECARTS.md` : colonne « Responsable » d'EC-04, EC-05, EC-34, EC-40 complétée ; EC-45 fermé pour les déclarations (reste reporté dans EC-05) ; README : G « prévu » |
| A3-G-3 | mineur | Sections « Mission 3 — prévue, non lancée » écrites dans les fiches K, L, M, N, annoncées à leur journal (P-6) ; chemins ajoutés aux lignes `UC23.export-vues`, `UC31.moteur-local`, `UC38.extensions-x3-partie2` ; ligne UC de L complétée |
| A3-G-4 | mineur | M2R4-M-6 → K point 5 ; macOS → K point 5 (limite) ; M2R7-K-2 → K point 5 ; M2-M-9 et m6 → EC-41, EC-42 ; limites de la relance 6 de L → L point 1 et EC-49 ; D2-2 → D3-10, P3-9 |
| A3-G-5 | mineur | `COLLABORATION.md` §5 et `FORMATS.md` §5 mis à jour (P3-10) |
| A3-G-6 | information | `LIVRAISONS.md` : R-32 consignée « sans envoi » (avis joint aux livraisons de lancement) |
| A3-G-7 | information | §9 point 2 précisé (modèle ; programme selon D3-7) ; point 4 dit « action » |

## 12. Correspondance des réserves de la vérification de levée (version 2 → version 2.1)

| Réserve | Gravité | Traitement |
|---|---|---|
| A3L-1 | majeur | D3-8 « Forme de la référence » : empreinte de la version du modèle, choix proposé à l'utilisateur si absent, essai d'aller-retour dans l'ADR de G, sinon clé demandée à L (moment B) ; G point 4 et partie « références » du point 1 écrits avant son lancement |
| A3L-2 | majeur | D3-1 et critères de K : le nœud de ce poste lu seulement dans le coffre, jamais déduit de l'espace ni d'une sauvegarde |
| A3L-3 | majeur | D3-1 : méthode de lecture `sync.*` du nœud et de l'état d'inscription écrite par K ; K point 2 ; N point 5 |
| A3L-4 | mineur | D3-1 : coffre illisible après l'inscription, proposition à écrire dans l'ADR de K avec N (aucun repli silencieux) |
| A3L-5 | mineur | Registre : `TECH.capture-operations` (chemins complets, rejeu par le module `sync` sur le point et les postes) ; `UC23.export-vues` (« vues de la méthode ») |
| A3L-6 | mineur | Fiche G, registre (`UC13.packs-grain-fin`), EC-39, `STATUS.md` (UC-13) : option (a) et suite « transport par l'extension de N au moment B » ; référence à la version 2.1 |
| A3L-7 | mineur | D3-5 (c) et P3-4 : point d'extension des actions d'une vue, rempli par L ; la coordination n'écrit pas dans le contrat de L |
| A3L-8 | mineur | D3-2 et P3-1 : méthodes non captées et paramètres binaires |
| A3L-9 | mineur | D3-3 et P3-2 : décision simulable ; test réel de M après le point 4 de K |
| A3L-10 | information | Compte des constats de la revue corrigé (« Revues ») |
| A3L-11 | information | Limites rappelées : K point 5, M hors mission, N hors mission |
| A3L-12 | information | D3-8 « Remappage des clés » |
| A3L-13 | information | L point 6 (libellés de lot de l'inventaire) ; commentaire de `src/core/imports/formats.ts` corrigé par la coordination |

**Appréciation de la coordination sur la réserve de R-33** : aucune de ces réserves ne modifie sensiblement le
périmètre ni ne révèle un nouveau risque majeur (ce sont des précisions de contrat pour des parties qui attendaient déjà
P3-1 ou P3-8) ; le lancement des parties libres suit donc R-33 sans nouvelle présentation au propriétaire.

## 13. Suivi : vérifications, préalables levés, lancements (R-33)

| Date | Étape | Commit ou preuve |
|---|---|---|
| 2026-09-29 | Revue indépendante de la version 1 (« chevauchement à résoudre », partie G) | `revues/2026-09-29-moment-A-missions3.md` ; version 2 `f6c01c0` |
| 2026-09-29 | Décisions du propriétaire R-33 (lancement conditionnel) et R-34 (transcription locale dans l'installateur) consignées | `5b75899` |
| 2026-09-29 | Vérification de levée de la version 2 : « aucun chevauchement trouvé » ; réserves A3L-* traitées (version 2.1) | `revues/2026-09-29-moment-A-missions3-levee.md` ; version 2.1 (commit de ce document) |
| 2026-09-29 | P3-5 (liste commune des opérations sensibles) et P3-8 (module `packs` vide, emplacements du Studio) intégrés | `1e885a9` ; `npm run verify` : 1 484 tests, 61 e2e |
| 2026-09-29 | Plan version 2.1 publié | `a68f84d` |
| 2026-09-29 | **Lancements** : L (mission 3, points 1, 2, 3, 5, 6), M (mission 3, points 3 à 6 ; évaluation R-34 en priorité), N (mission 3, points 1, 3 et ADR du point 2), G (mission 2, EC-39) | LIV-20260929-0830-L, -M, -N, -G (`LIVRAISONS.md`, preuves `ROUTINE_RUN_STATUS_SUCCEEDED` à 08:26Z) |
| 2026-09-29 | P3-4 (table d'une vue, `ListView` qui la consomme, point d'extension des actions d'une vue) intégré ; L prévenu (point 4 débloqué) | `f06c566` ; `npm run verify` : 1 488 tests, 61 e2e ; LIV-20260929-0840-L |
| 2026-09-29 | P3-3 (micro armé, écriture en flux, panneaux de réunion, source audio simulée) intégré ; M prévenu (points 1, 2 débloqués) ; **D3-6 c révisé** (choix réversible de la coordination) : les propositions d'IA de la réunion sont affichées dans le panneau de M, qui réutilise sa carte de proposition de l'onglet Assistants (aucune seconde carte) | `0f013bd` ; `npm run verify` : 1 495 tests, 62 e2e ; LIV-20260929-0850-M |
| 2026-09-29 | **D3-9 révisé** (ordre, périmètre inchangé) : K lancé sur ses parties sans pré-câblage (point 5, point 6, ADR préparatoire et demandes précises pour P3-1 et P3-2) ; points 1 à 4 après P3-1 et P3-2 revus | **lancement** LIV-20260929-0850-K (`LIVRAISONS.md`, preuve `ROUTINE_RUN_STATUS_SUCCEEDED` à 08:45Z) |
| 2026-09-29 | Revue indépendante de l'ADR-N8 (`ui.panel`, demande N-6) : « ADR à corriger avant implémentation » (bloquants ADRN8-1 cycle de vie, ADRN8-2 compte et mode équipe) ; option B écartée, C refusée | `revues/2026-09-29-adr-N8-ui-panel.md` ; REP-20260929-0925-N-6 |
| 2026-09-29 | P3-7 (panneaux de module dans l'écran d'un projet et à l'accueil de l'espace, contexte minimal) et politique de contenu construite (ADRN8-15) intégrés ; réponses N-6 et N-7 | commit de ce suivi ; `npm run verify` : 1 499 tests, 63 e2e |
| 2026-09-29 | Réponse K-11 (choix de l'ADR-K6) ; P3-1 et P3-2 pré-câblés (contexte d'appel, crochet par transaction et fin d'appel, rejeu réservé à `sync`, identifiants imposés, déclarations ; décision des écritures de service réservée à `access`, import adapté) | REP-20260929-0945-K-11 ; commit de ce suivi ; revue indépendante en cours |
| 2026-09-29 | P3-1 et P3-2 poussés ; revue indépendante lancée | `5ca4ee3` |
| 2026-09-29 | **Mission 2 de G intégrée** (moment C : fusion à blanc, `npm run verify`, revue indépendante « intégrable sous réserves ») ; relance 1 (M2-G-1 à M2-G-11) | `66c9be8` ; `revues/2026-09-29-moment-C-mission2-G.md` |
| 2026-09-29 | ADR-N9 de N reçue (besoins pour P3-6) ; **P3-6 pré-câblé** : propositions de modification et de transition (révision de base, valeurs attendues, périmée refusée), onglet « Propositions » (EC-50 fermé) | commit de ce suivi ; revue indépendante à lancer |
| 2026-09-29 | P3-6 poussé ; revue indépendante lancée | `614bc8e` |
| 2026-09-29 | Revue indépendante de P3-1/P3-2 : « à corriger avant usage par K et M » (bloquants P31-1 secrets captés, P31-2 capture par défaut et méthodes externes, P31-3 refus pris pour une opération interrompue ; P3-2 utilisable par M sous réserves) ; **corrections** de P31-1 à P31-4, P31-7, P31-9 à P31-14, P31-16, P31-17 ; limites P31-6, P31-8, P31-9, P31-13 écrites (`COLLABORATION.md` §5.1) ; P31-5, P31-6 (K) et P31-15 (M) transmis avec les livraisons | `revues/2026-09-29-precablage-P3-1-P3-2.md` ; commit de ce suivi ; 12 mutations sur 12 détectées ; vérification ciblée de levée à lancer |
| 2026-09-29 | Corrections P31 poussées ; **vérification ciblée de levée** de P3-1/P3-2 lancée ; **livraison à M** (point 7 débloqué : P3-2 utilisable par M selon la revue, réserves P31-13 traitée, P31-15 transmise) | `f9121cb` ; LIV-20260929-1031-M (`ROUTINE_RUN_STATUS_SUCCEEDED` à 10:31Z) |
| 2026-09-29 | Revue indépendante de P3-6 : « à corriger avant usage par N » (bloquant P36-3, justification par défaut d'une transition) ; **corrections** P36-3 à P36-12 (application par politique tracée, `core.0008_proposal_decision`) ; P36-1, P36-2, P36-13 transmis à K ; P36-14 écrit comme limite | `revues/2026-09-29-precablage-P3-6.md` ; commit de ce suivi ; 13 mutations sur 13 détectées ; vérification ciblée de levée à lancer |
| 2026-09-29 | Vérification ciblée de levée de P3-6 lancée ; revue ciblée de la relance 1 de G lancée ; réponse M-6 (rapport R-34 de M transmis au propriétaire, qui choisit) | `9efd5d0` ; REP-20260929-1050-M-6 |
| 2026-09-29 | **Mission 3 de L intégrée** (moment C : fusion à blanc et `npm run verify` sur l'assemblage, revue indépendante « intégrable sous réserves » ; aucun chevauchement) ; L-8 reporté (FORMATS, STATUS, journal des contrats, registre, EC-05, EC-49) ; ADR-L3-1 (a) retenue ; EC-51 ouvert (M3-L-11) ; relance 1 de L (M3-L-1 à M3-L-10) | `revues/2026-09-29-moment-C-mission3-L.md` ; commit de ce suivi |
| 2026-09-29 | **Levée ciblée de P3-1/P3-2 : « levée sous réserves »** ; réserves LP31-1 (appel d'API depuis un contrôle), LP31-2 (`outsideOperation` et opération de service), LP31-3, LP31-4, LP31-8 (tests : 8 mutations de plus détectées), LP31-10, LP31-11 corrigées ; LP31-5 à LP31-7, LP31-9, LP31-12 écrites (§5.1) | `revues/2026-09-29-precablage-P3-1-P3-2-levee.md` ; commit de ce suivi ; 13 mutations sur 13 détectées |
| 2026-09-29 | **Livraison à K** (points 1 à 4 débloqués ; N-8, M-6 (1), P36-1, P36-2, P36-13, LP36-4, M2-G-12) | LIV-20260929-1120-K (`ROUTINE_RUN_STATUS_SUCCEEDED` à 11:19:53Z) |
| 2026-09-29 | **Levée ciblée de P3-6 : « levée sous réserves »** ; réserves LP36-1 (décision humaine refusée dans une opération de service), LP36-2 (option (a) : transition à commentaire obligatoire jamais appliquée par politique), LP36-3 (même source que l'opération), LP36-5 à LP36-8, LP36-10 traitées | `revues/2026-09-29-precablage-P3-6-levee.md` ; commit de ce suivi |
| 2026-09-29 | **Livraisons** à N (point 4 débloqué), M (réponse M-6, complément P31-15), L (mission 3 intégrée, relance 1) | LIV-20260929-1135-N, -M, -L (`ROUTINE_RUN_STATUS_SUCCEEDED` à 11:34Z) |
| 2026-09-29 | **Relance 1 de la mission 2 de G intégrée** (moment C : fusion à blanc, `npm run verify` sur l'assemblage, revue « intégrable sous réserves ») ; demande 9 faite (`CATEGORY_LABELS` exporté) ; relance 2 (R1-G-1 à R1-G-6) | `revues/2026-09-29-moment-C-relance1-mission2-G.md` ; commit de ce suivi |
| 2026-09-29 | **Livraison à G** (relance 2 de la mission 2) | LIV-20260929-1145-G (`ROUTINE_RUN_STATUS_SUCCEEDED` à 11:42:42Z) |
| 2026-09-29 | **Précision R-34 du propriétaire** consignée (poste Windows bureautique courant, sans GPU dédié ; aucun choix sur les seules mesures Linux) ; **livraison à M** : évaluation Windows (trousse de mesure, protocole, corpus de réunions réelles, 8 Go sans AVX-512, recommandation argumentée) | REP-20260929-1200-R-34 ; `903d295` ; LIV-20260929-1205-M (`ROUTINE_RUN_STATUS_SUCCEEDED` à 12:07:48Z) |
| 2026-09-29 | **Moments C lancés** (vers 12:20Z) : K (mission 3, points 1 à 3, tranche 1, point 5 ; `1c1948c`), M (points 1, 2, 4, 7 et suites ; `aef8c42`), N (points 1, 3, 4 ; `dc6cd4b`), L (relance 1 ; `deaadb4`), G (relance 2 ; `b4c367d`) : fusion à blanc des cinq branches sans conflit, `check-overlaps` « aucun chevauchement trouvé », `npm run verify` sur l'assemblage en cours, cinq revues indépendantes en cours | assemblage d'essai `af58459` (non poussé) |
| 2026-09-29 | **Moments C** : revues indépendantes publiées ; **intégrés** K (mission 3, `1c1948c`), M (mission 3 jusqu'à `aef8c42`), L (relance 1 de la mission 3, `deaadb4`), G (relance 2 de la mission 2, `b4c367d`), tous « intégrables sous réserves » ; **N non intégré** (« à corriger avant intégration », bloquant M3-N-1 : texte du refus de K remis au code isolé) ; demande M-7 faite (REP-20260929-1255-M-7) ; EC-52 (audio et transcriptions en mode équipe) et EC-53 (extension qui relaie une IA) ouverts ; CH-39 résolu | revues `revues/2026-09-29-moment-C-mission3-K.md`, `-mission3-M.md`, `-mission3-N.md`, `-relance1-mission3-L.md`, `-relance2-mission2-G.md` ; `npm run verify` sur l'assemblage sans N : vitest 1 713 réussis, 7 ignorés ; e2e 68 réussis, 1 ignoré ; sortie 0 ; commit de ce suivi |
| 2026-09-29 | **Livraisons** à K, M, L, G (intégrés, relances) et N (relance 1, non intégré) | LIV-20260929-1305-K, -M, -L, -G, -N (`ROUTINE_RUN_STATUS_SUCCEEDED` de 12:56:58Z à 12:57:01Z) |
| 2026-09-29 | **Moments C (relances)** : vérifications ciblées de levée publiées ; **intégrés** K (relance, `117e697`, levée sous réserves), M (relance, `363866c`, levée sous réserves), **N (mission 3 et relance 1, `9af5d95`, levée sous réserves)**, L (relance 2, `c48bcf0`, levée), G (relance 3, `f5324f8`, levée sous réserves) ; trousse Windows de M revue : **à corriger avant remise** (M-8 non présentée) ; K-12 répondue (REP-20260929-1545-K-12, choix réversible, contrat `stationFileDirs`) | revues `revues/2026-09-29-levee-*.md`, `…-trousse-windows-M8.md` ; `npm run verify` sur l'assemblage : sortie 0 ; commit de ce suivi |
| 2026-09-29 | **Livraisons** à K, M, N, L, G (relances suivantes ; K-12 ; trousse à corriger) | LIV-20260929-1615-K, -M, -N, -L, -G (`ROUTINE_RUN_STATUS_SUCCEEDED` de 16:10:58Z à 16:11:01Z) |
| 2026-09-29 | **Décisions du propriétaire R-35, R-36, R-37** consignées (EC-52 : partage au choix de l'utilisateur, non partagé par défaut, « qui choisit » demandé ; EC-53 : avertissement au moment des écritures, pas d'interdiction ; nouvel installateur de recette après la finalisation des chantiers en cours) ; fonction `UC42.partage-enregistrements` inscrite (K, prévu) ; **moments C lancés** (vers 22:20Z) : K `414ed71`, L `f070d49`, M `bc3f627` (produit et trousse corrigée), N `de386b2`, G `5119883` : fusion à blanc sans conflit, `check-overlaps` « aucun chevauchement trouvé », `npm run verify` et cinq vérifications de levée en cours | REP-20260929-2215-R-35, -R-36, -R-37 ; assemblage d'essai `0261250` (non poussé) ; commit de ce suivi |
| 2026-09-29 | **Moments C (relances suivantes)** : vérifications ciblées publiées ; **intégrés** K (`414ed71`, levée sous réserves : LK4-1, LK4-2), M produit (`bc3f627`, levée), N (relance 2, `de386b2`, levée), L (relance 3, `f070d49`, levée sous réserves : LL4-1), G (relance 4, `5119883`, levée) ; trousse Windows de M : **remettable sous réserves** (TW2-1, TW2-2 avant la mesure), questions M-8 présentées au propriétaire ; libellés du journal (LM4-6) ; version 0.7.0 | revues `revues/2026-09-29-levee-relance2-mission3-K.md`, `-relance2-mission3-M.md`, `-relance2-mission3-N.md`, `-relance3-mission3-L.md`, `-relance4-mission2-G.md`, `…-trousse-windows-M8-levee.md` ; `npm run verify` sur l’assemblage final (cinq branches, libellés du journal, version 0.7.0) : vitest 1 840 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 72 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0 ; commit de ce suivi |
| 2026-09-29 | **Livraisons** à K (relance, ADR R-35), M (trousse TW2, relance produit, R-35), N (R-36, texte Windows, relance 3), L (relance 4), G (relance 5) | LIV-20260929-2345-K, -M, -N, -L, -G (`ROUTINE_RUN_STATUS_SUCCEEDED` de 23:42:17Z à 23:42:20Z) |
| 2026-09-30 | **Installateur de recette 0.7.0** construit (R-37) depuis `95d065a` : 112,0 Mo, SHA-256 `3e017a88…0a04df61`, 4 morceaux vérifiés ; recette `VERIFICATION_WINDOWS.md` mise à jour (sections 0 et 7 à 11) ; non signé | commit de ce suivi |
| 2026-09-30 | **Moments C (relances LIV-20260929-2345)** : vérifications publiées ; **intégrés** K (`8e6e0d9`, levée), M produit (`e458761`, levée), N (`cd85274`, levée sous réserves : LN5-1), L (`bc1472e`, levée), G (`72b3459`, levée ; clôture de la mission 2 proposée, R-38) ; trousse Windows **remettable** ; ADR-K8 **à reprendre avant tout code** ; EC-54 ouvert ; migration `sync.0004_origin_at` figée | revues `revues/2026-09-30-*.md` ; `npm run verify` sur l’assemblage des cinq branches (migration `sync.0004_origin_at` figée) : vitest 1 869 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 74 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0 (un premier passage, lancé pendant les relectures, avait échoué sur 4 délais de préparation de tests hors des chantiers, sans échec d’assertion ; les 4 fichiers passent seuls, 50 sur 50) ; commit de ce suivi |
| 2026-09-30 | **Livraisons** à K (LK5, ADR-K8 à reprendre), M (TW3, partie de l'ADR-K8, EC-54), N (LN5), L (LL5), G (LG5, clôture proposée R-38) | LIV-20260930-1040-K, -M, -N, -L, -G (`ROUTINE_RUN_STATUS_SUCCEEDED` de 10:41:48Z à 10:41:51Z) ; déclencheurs supprimés |
| 2026-09-30 | **LN3-6 (coordination)** : `docs/conception/EXTENSIONS_CODE.md` mis à jour (état des lots X1 à X3, plateformes, section 6 « API offerte au code d'une extension » : `baseRev`, `pendingReason`, `relaysAiOutput`, `appliedWrites`, planification, panneaux ; limites) ; isolation Linux revérifiée en utilisateur non root | e2e `extensions-host.spec.ts` avec `POS_E2E_SANDBOX_USER=ubuntu` sur `dec0a14` : 2 réussis, sortie 0 ; commit de ce suivi |
| 2026-09-30 | **Réponses du propriétaire** (menus à choix) : précisions R-35 Q1 à Q5, R-38 (clôture de G après ses suites), M-8 (PC personnel, corpus mixte, session Claude Code locale, sites ouverts) ; consignées (REP-20260930-1255-R-35, -R-38, -M-8) et **livrées** à K, M, G | `c35d348` ; LIV-20260930-1300-K, -M, -G (`ROUTINE_RUN_STATUS_SUCCEEDED` de 12:58:07Z à 12:58:09Z) ; déclencheurs supprimés |
| 2026-09-30 | **Sites ouverts par le propriétaire** (M-8) : `huggingface.co`, `alphacephei.com` joignables depuis la session de coordination ; M prévenu (TW4-3) | `curl` 200 à 13:14Z (403 vers 13:09Z) ; LIV-20260930-1320-M (`ROUTINE_RUN_STATUS_SUCCEEDED` à 13:14:14Z) |
| à venir | Recette Windows 0.7.0 par le propriétaire (poste personnel) ; TW4 de M puis vérification ciblée et remise de la trousse ; clôture de G à l'intégration de LG5 (R-38) ; relances suivantes de K (LK5, ADR-K8 révisée), M (partie de l'ADR-K8, EC-54, TW3), N (LN5), L (LL5), G (LG5) ; EC-51, LP36-4 (coordination) | — |

