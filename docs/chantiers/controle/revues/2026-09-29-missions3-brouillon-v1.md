# Moment A des missions suivantes — K, L, M, N (missions 3) et G (mission 2, EC-39) — 2026-09-29

**Version 1 — brouillon de la coordination, soumis à la revue indépendante du moment A** (`PROCEDURE.md`, P-2, P-7).
Aucune mission n'est lancée par ce document : le lancement attend (1) la revue indépendante et la levée de ses
constats (P-5), (2) les pré-câblages nommés ci-dessous, (3) **l'accord du propriétaire** (décision R-32 du 2026-09-29 :
« Prépare les missions suivantes » ; aucune diffusion, aucun déploiement payant).

Base : assemblage `4575ff6` (clôture des missions 2 consignée, R-32). Missions 2 de K, L, M, N closes le 2026-09-29,
périmètre des missions seulement (ni validation finale des chantiers, ni validation des 42 cas d'usage). Limites et
suites de départ : `docs/coordination/ECARTS.md` (EC-03, EC-04, EC-05, EC-17, EC-34, EC-39, EC-40, EC-44, EC-46, EC-47,
EC-49) et bilans des missions 2 dans les fiches.

Séparation des natures : **décision confirmée** (propriétaire) ; **choix technique réversible de la coordination**
(D3-n) ; **proposition** (à revoir par la revue) ; **point ouvert**.

## 1. Décisions confirmées sur lesquelles s'appuient les missions

- R-01, R-03, R-21, R-22 (collaboration, hébergement au choix de l'équipe, aucun obligatoire) ; R-29 (octroi des
  permissions d'extension, délégué) ; R-17 (code d'extension isolé) ; R-02, R-20 (tous les formats des deux suites et
  produits à part) ; R-04, R-23, R-31 (audio, transcription locale et externe au choix, accords distincts,
  conservation réglée séparément, rien par défaut) ; R-15 (packs créés et partagés par les utilisateurs, sans
  appartenance obligatoire ; installation et évolution sans effacer ni imposer) ; R-19 (produit complet sans IA) ;
  R-32 (clôture des missions 2, préparation des missions suivantes, EC-39 à attribuer).
- Consignes permanentes : desktop Electron seulement ; aucune dépendance obligatoire à un serveur, un cloud, un
  abonnement ou une IA ; aucune règle métier d'organisation ; aucun achat de certificat ; aucun texte juridique
  définitif ; aucune validation officielle ni décision métier à la place d'un humain.

## 2. Choix techniques de la coordination pour ces missions (réversibles)

- **D3-1 — Identité du poste (EC-46)** : la proposition de K (ADR-K3, complément, point 4) est retenue comme choix
  réversible de la coordination : aucun identifiant de poste avant l'inscription au point ; à l'inscription, le point
  attribue l'identifiant de nœud ; le poste le garde **hors de l'espace** (réglages du poste, par espace), jeton dans le
  coffre ; données propres au poste dans des tables **déclarées non répliquées** (liste tenue par le contrat de
  capture, D3-2) ; restaurées sur un autre poste, leurs lignes d'un autre nœud sont inertes. Conséquence pour N :
  l'accord propre au poste (R-29, D2-9) devient réalisable après D3-2 ; pour M : l'ordre des accords en mode équipe
  suit l'ordre défini par l'autorité (K).
- **D3-2 — Contrat de capture des opérations (réponse K-9, ADR-0012)** : pré-câblé par la coordination (responsable
  unique de `src/backend/workspace/session.ts`, `src/backend/modules/types.ts`,
  `src/backend/api/dispatcher.ts`) **avant** le lancement de K, avec sa propre revue indépendante : déclaration des
  tables répliquées et non répliquées par module (`replicatedTables` / `localTables`, noms à fixer au pré-câblage),
  crochet `onOperation` appelé dans la transaction de `record()`, exposition de la méthode et des paramètres validés,
  identifiant imposé pour le rejeu d'une création réservé au point. Aucune capture n'est implémentée par K avant ce
  pré-câblage (réponse K-9).
- **D3-3 — Écritures des services contrôlées objet par objet (EC-44, K-5)** : crochet d'autorisation dans la session,
  appelé par les services d'écriture du noyau avec le compte qui a configuré ou lancé l'opération (connecteur, import,
  extension, assistant) : **pré-câblage de la coordination** (fichiers du noyau), décision d'accès **écrite par K**
  (`src/core/access/**`). Même revue que D3-2.
- **D3-4 — Liste commune des opérations sensibles (EC-47, RC-04)** : une constante unique, contrat partagé tenu par la
  coordination (proposition de fichier : `src/core/contracts/sensitive-operations.ts`), initialisée par les catégories
  de RC-04 et la liste actuelle des connecteurs (`src/core/connectors/policy.ts`, M) ; M lit ensuite la constante
  commune au lieu de sa liste interne (petite adaptation dans ses fichiers, mission 3 de M) ; N l'utilise pour
  l'application par politique des écritures d'extension. Aucune seconde liste.
- **D3-5 — Export des vues et registres en classeur (fin de FMT-2)** : le calcul de la table d'une vue (colonnes et
  lignes telles qu'affichées, colonnes calculées des modules comprises) est une fonction pure du noyau
  (**pré-câblage de la coordination**, `src/core/domain/**`) ; la méthode d'API d'export et l'écriture des fichiers
  (`.xlsx` par `TECH.xlsx-ecriture` de M en lecture seule, `.ods`, `.csv` existant) sont à L. Aucune seconde logique
  de vue.
- **D3-6 — Écran de réunion et micro (M)** : pré-câblage de la coordination : (a) autorisation du micro limitée au
  parcours d'enregistrement (gestionnaire de permissions de `src/main/main.ts`, refus par défaut conservé, D2-3) ;
  (b) point d'extension de l'écran de réunion pour le panneau d'un module (`src/renderer/features/meetings/**` et
  registre d'interface, fichiers de la coordination) ; (c) affichage des propositions d'IA dont la source est la
  réunion (D2-6). M ne modifie aucun de ces fichiers.
- **D3-7 — Moteur de transcription local (M)** : évaluation écrite d'abord (ADR : composants candidats, licence du
  programme **et** des modèles, taille, qualité mesurée en français, mode d'exécution isolé et borné) ; **aucun
  modèle livré avec l'installateur** dans cette mission : le fichier de modèle est choisi par l'utilisateur (ou
  aucun). Livrer un modèle avec l'installateur relève du propriétaire (taille, mentions de licence, R-25).
- **D3-8 — Packs autonomes (EC-39)** : confiés au chantier **G** (Studio, session existante
  `session_01EH1Lst7xDfpzM5mu6YJLm1`, clos depuis le 2026-09-27), relancé par une mission 2 (P-7). **Aucun fichier de
  la coordination n'est transféré** : un module neuf `packs` (contrat `src/core/contracts/api/packs.ts`, logique pure
  `src/core/packs/**`, module `src/backend/modules/packs/**`, module d'interface `src/renderer/features/packs/**`) est
  **pré-câblé vide** par la coordination et inscrit dans les trois registres (comme `sync` et `recordings` aux missions
  2) ; la coordination pré-câble aussi, dans ses fichiers du Studio, les **emplacements d'insertion** (« Insérer depuis
  un pack » dans les éditeurs de workflows et de formulaires ; entrée « Bibliothèque des packs ») qui affichent les
  composants de G. Le format des packs de méthode (`src/core/studio/pack.ts`, `studio.*`) reste à la coordination et
  inchangé ; les modèles documentaires restent à L (bibliothèque générique lue et alimentée par `documents.*`, jamais
  par ses fichiers) ; la distribution d'un pack dans une extension déclarative est une demande à N (moment B), hors
  mission.
- **D3-9 — Ordre** : G (après le petit pré-câblage P3-8) et L d'abord ; N en parallèle (points 1 à 3 sans
  pré-câblage ; points 4 et 5 après D3-4) ; M après D3-6 (l'évaluation du moteur local peut commencer tout de
  suite) ; K après D3-2 et D3-3 et leur revue.

## 3. K — mission 3 : synchronisation réelle, première partie (C3) ; suites d'UC-36

- **UC** : UC-42 (réplication), UC-36 (écritures des services, affichage des limites).
- **Préalables** : pré-câblages D3-2 et D3-3 intégrés et revus ; D3-1.
- **Contenu proposé** :
  1. **Capture et journal d'opérations local** (sur le contrat D3-2) : opérations = appels d'API validés (méthode,
     paramètres validés, identifiants créés, révision de base, compte, horodatage logique hybride), file d'envoi
     persistante, reprise après coupure ; méthodes du poste et tables locales jamais captées.
  2. **Inscription d'un poste au point** (D3-1) : identifiant de nœud attribué par le point, gardé hors de l'espace ;
     jeton par compte émis par le point après le premier administrateur ; **révocation d'un jeton**.
  3. **Réplication des entités du noyau d'abord** (projets, objets, liens, propositions, phases et jalons, références
     de projet, méthodes publiées) : envoi, réception, application **par le dispatcher sous le compte auteur**
     (mêmes contrôles d'accès et mêmes conditions de workflow), revalidation par l'autorité ; opération refusée
     conservée et présentée, jamais perdue ; publication d'une version de méthode et numérotation définitive exigent
     l'autorité.
  4. **Décision d'accès des écritures des services** (D3-3, EC-44) dans `src/core/access/**`.
  5. Affichage à l'écran des conséquences de la règle de liste et de la limite de l'extraction (M2R2-K-6) ; formes de
     chemin propres à Windows (`\\localhost\C$\…`, lecteur substitué) testées par `path.win32` (R2-K-3) ; `[0]` sous TLS
     (M2R7-K-1) : refusé ou écrit comme « toutes les interfaces » (au choix de K, dit dans la fiche).
- **Hors mission** : C4 (conflits présentés, créations concurrentes, références hors ligne, ADR-0013), C5 (fichiers),
  promotion (C7), hébergements (C6), chiffrement de la copie locale (ADR-0014), entrée de lancement empaquetée du point
  (fichiers de la coordination, demandée quand C3 fonctionne).
- **Critères** : deux instances de l'application et un point en test automatisé : modifications croisées, coupure
  réseau, reprise, droit retiré pendant un travail hors ligne (opérations refusées, conservées, présentées) ; espace
  individuel strictement inchangé ; jeton jamais dans l'espace, l'historique, la sauvegarde ni l'export ; état
  « testé sur serveur simulé » seulement quand la réplication est exercée par un test ; `npm run verify` ;
  `npm run licenses` si une dépendance est envisagée. « Vérifié » (deux PC Windows) seulement après recette (EC-01).
- **Fichiers attribués** : ceux des missions 1 et 2 (`src/core/access/**`, `src/backend/modules/access/**`,
  `src/renderer/features/access/**`, `src/core/contracts/api/{access,sync}.ts`, `src/core/sync/**`,
  `src/backend/sync-server/**`, `src/backend/modules/sync/**`, `src/renderer/features/sync/**`, tests `access*`,
  `sync*`, fiche K).

## 4. L — mission 3 : suites d'EC-49, formats à plat et à macros, export des vues, conception de la conversion

- **UC** : UC-23 à UC-28, UC-40 (formats documentaires), UC-16/UC-08 pour l'export des vues (FMT-2).
- **Préalables** : aucun pour les points 1 à 3 ; D3-5 pour le point 4.
- **Contenu proposé** :
  1. **EC-49, reste** (M2R6-L-5) : refus du rendu d'un document à emplacements répétés en très grand nombre **avant**
     le pic de mémoire (mesure du tas au refus, en processus de test) ; essais E19 (valeur de liste volumineuse en
     XLSX) et E20 (seuil exact de 50 000 000 de caractères) (M2R6-L-7).
  2. **ODF à plat** `.fodt`, `.fods`, `.fodp` : importer, prévisualiser, générer, exporter avec les moteurs ODF
     existants (aucun second moteur) ; contenu actif détecté comme pour l'ODF empaqueté.
  3. **Variantes à macros** `.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm` : macros **jamais exécutées**,
     détectées et signalées (EC-31) ; import sur confirmation explicite comme aujourd'hui ; format produit par la
     génération proposé par L en ADR (choix réversible de la coordination au moment C), sans retirer de fonction à
     l'utilisateur.
  4. **Export des vues et registres** en `.xlsx`, `.ods` (et `.csv` existant) sur la table de D3-5 ; injection de
     formules neutralisée comme à l'écriture des modèles.
  5. **Conception de la conversion facultative** (FMT-4 PDF, FMT-5 binaires anciens `.doc`, `.xls`, `.xlsb`, `.ppt`…)
     : ADR seulement (convertisseur déjà installé sur le poste, jamais obligatoire, jamais redistribué sans revue de
     licence ; comportement sans convertisseur : « à faire » affiché) ; implémentation dans une mission suivante.
- **Hors mission** : implémentation de FMT-4 et FMT-5 ; FMT-6 (dessin, formules, bases, messagerie, `.mpp`,
  diagrammes, notes, publication) ; `.rtf`, `.xml` Word 2003 ; prévisualisation fidèle (F3).
- **Critères** : matrice régénérée identique au rendu (`npm run formats:matrice`) ; chaque case « couverte » citée par
  un test ; bombes connues toujours refusées, modèles plausibles acceptés (rejeu des essais `formats-robustesse-*`) ;
  rejeu des tests de M (`xlsx-sheet.test.ts`) ; `npm run verify` ; `npm run licenses`. Ouverture réelle dans Word,
  Excel, PowerPoint, Calc, Impress : recette (EC-02).
- **Fichiers attribués** : ceux des missions 1 et 2 ; adaptateurs nouveaux `src/backend/modules/documents/{fodt,fods,
  fodp}.ts` si L sépare ses adaptateurs ; export : fichiers d'écriture de L (noms fixés au lancement) ; tests
  `formats*`.

## 5. M — mission 3 : capture du micro, écran de réunion, moteur de transcription local

- **UC** : UC-30 (capture), UC-31 (moteur local), UC-40.
- **Préalables** : D3-6 pour les points 1 et 2 ; aucun pour le point 3 (évaluation) ; D3-4 pour le point 5.
- **Contenu proposé** :
  1. **Capture du micro** selon R-31 : accord d'enregistrement avant de commencer (existant), indicateur visible
     pendant la capture, arrêt, pause, reprise après incident sans perte de ce qui est déjà écrit (fichier partiel
     signalé), taille et durée bornées, écriture sous `files/recordings/<réunion>/` par les fonctions existantes ;
     aucun envoi externe sans l'accord distinct.
  2. **Panneau dans l'écran de réunion** (point d'extension D3-6 b) et **affichage des propositions d'IA** de la
     réunion (D3-6 c) : validation humaine inchangée (D-08).
  3. **Moteur de transcription local** : ADR d'évaluation (D3-7) ; si un composant passe l'évaluation (licence du
     programme et des modèles, taille, qualité en français mesurée sur un corpus libre de droits), exécution isolée et
     bornée avec un **modèle choisi par l'utilisateur** ; sinon, l'état reste « conçu » et l'écran le dit.
  4. **Conservation automatique** seulement si le responsable l'active (R-31) : application tracée avec aperçu, jamais
     par défaut.
  5. **Liste commune des opérations sensibles** (D3-4) lue par les connecteurs au lieu de la liste interne.
  6. Points d'information des revues : M2R2-M-5 (`providers.run` appelé directement sans garde), M2R4-M-3 (exiger un
     repère « accordé »), M2R4-M-4, M2R4-M-7, M2R5-M-3, M2R6-M-3 : traités ou écrits comme limites (au choix de M, dit
     dans la fiche).
- **Hors mission** : ordre des décisions d'accord en mode équipe synchronisé (après C3 de K) ; connecteurs suivants du
  catalogue (EC-41) et autres assistants (EC-42) ; passerelle audio pièce jointe ou document → enregistrement (décision
  de la coordination à venir, D2-2).
- **Critères** : rien d'enregistré ni d'envoyé sans accord (tests) ; capture prouvée en e2e sous Linux avec une source
  audio simulée ; aucune durée de conservation par défaut ; aucun minimum légal codé ; état du moteur local prouvé par
  un test (« testé » seulement si exécuté réellement) ; `npm run verify` ; `npm run licenses` (revue de licence avant
  toute adoption). Windows, micro réel, coffre réel : recette (non vérifiés dans le Cloud).
- **Fichiers attribués** : ceux des missions 1 et 2 ; aucun fichier de l'écran de réunion (pré-câblage D3-6).

## 6. N — mission 3 : lot X3, partie 2

- **UC** : UC-38.
- **Préalables** : aucun pour les points 1 à 3 ; D3-4 pour le point 4 ; D3-2 pour le point 5 ; pré-câblage de la
  coordination pour les propositions de modification (point 4) et pour le point d'extension de l'interface (point 2),
  demandés après l'ADR de N (moment B).
- **Contenu proposé** :
  1. **M2R6-N-2** : essais X10, X12, X15, X16 repris comme tests (mutations V4, V9, V14, V15, V16 détectées).
  2. **`ui.panel`** : ADR d'abord (rendu d'une interface fournie par du code tiers : isolation du rendu, canal unique
     vers le courtier, aucune API de l'application, politique de contenu stricte) ; implémentation seulement après la
     revue de l'ADR et le pré-câblage du point d'extension par la coordination.
  3. **`schedule`** : exécutions planifiées pendant que l'application est ouverte, accordées, bornées (fréquence,
     durée), tracées, arrêtées à la désactivation ou au retrait de l'accord.
  4. **Écritures autres que la création** : propositions de modification et de transition (pré-câblage du noyau par la
     coordination, D2-8) ; **application par politique** des écritures accordées (RC-01, RC-04) avec confirmation des
     opérations sensibles de la liste commune (D3-4).
  5. **Accord propre au poste** (EC-46, D3-1) dans une table déclarée non répliquée (D3-2).
- **Hors mission** : X4 (plan de vérification de sécurité exécuté en entier et revue indépendante d'ensemble) ;
  activation sous Windows et macOS (isolation par plateforme à vérifier en recette ; échec explicite en attendant).
- **Critères** : plan de sécurité §4 pour chaque permission nouvelle (refus hors accord, portée voisine, révocation
  pendant l'exécution, épuisement, désactivation) ; parcours isolé rejoué en utilisateur non root par la coordination ;
  aucune élévation silencieuse à la mise à jour ; `npm run verify` ; `npm run licenses` ; aucune diffusion avant X4.
- **Fichiers attribués** : ceux des missions 1 et 2 (module Extensions, `src/main/extension-host/**`, fichiers de
  X3 partie 1, `src/core/extensions/addresses.ts`).

## 7. G — mission 2 : packs autonomes de workflows, de formulaires et de modèles (EC-39, R-15)

- **UC** : UC-13 (packs), UC-10 (workflows), UC-08 (formulaires), UC-23 (modèles, en lecture de la bibliothèque de L).
- **Préalables** : pré-câblage P3-8 (module `packs` vide inscrit, emplacements d'insertion du Studio) ; aucune autre
  dépendance.
- **Contenu proposé** :
  1. **Format de pack à grain fin**, additif (ADR de G) : un pack contient un ou plusieurs workflows, formulaires
     (sections d'un type d'objet, avec les champs qu'elles supposent) et références de modèles documentaires ;
     version, auteur libre, **aucune appartenance obligatoire** (ni organisation, ni méthode, ni projet) ; empreinte ;
     taille bornée ; lecture sans exécution.
  2. **Bibliothèque de l'espace** des workflows et formulaires : créer un pack depuis des éléments d'une méthode,
     l'exporter, l'inspecter, l'importer **par copie**, jamais par remplacement ; nouvelle version d'un pack installée
     à côté de l'ancienne ; rien de retiré automatiquement.
  3. **Utilisation au Studio** : insérer un workflow ou un formulaire d'un pack dans un brouillon de méthode (copie
     librement modifiable, comme les cinq modèles de workflow d'EC-37) ; aucune modification silencieuse d'une méthode
     publiée ; évolution d'un pack **sans effacer ni imposer** les éléments personnalisés (comparaison proposée,
     application choisie).
  4. **Modèles documentaires** d'un pack : ajoutés à la bibliothèque générique par l'API de L (`documents.*`), avec
     ses règles (contenu actif, métadonnées, relecture du contenu visible) ; aucune écriture dans les fichiers de L.
- **Hors mission** : distribution d'un pack dans une extension déclarative (demande à N, moment B) ; partage en ligne ;
  packs d'organisation officiels (aucune source désignée, R-15).
- **Critères** : packs méthode existants inchangés (`studio.exportPack`, `readPack`, `importPack` et leur usage par le
  module Extensions de N rejoués) ; import d'un pack altéré refusé ; aucun remplacement ; e2e Studio (créer, exporter,
  importer dans un autre espace, insérer, modifier, publier) ; `npm run verify` ; `npm run licenses`.
- **Fichiers attribués** : `src/core/contracts/api/packs.ts`, `src/core/packs/**`, `src/backend/modules/packs/**`
  (migrations `packs.NNNN_nom`), `src/renderer/features/packs/**`, `tests/unit/packs*.test.ts`,
  `tests/integration/packs*.test.ts`, `tests/e2e/packs*.spec.ts`, `docs/chantiers/G-studio-2.md`. Tout fichier du
  Studio (`src/core/studio/**`, `src/backend/modules/studio/**`, `src/renderer/features/studio/**`) reste en lecture
  seule : un besoin d'emplacement de plus est une demande (moment B).

## 8. Travaux de la coordination (pré-câblages et décisions à écrire)

| Id | Travail | Pour | Revue |
|---|---|---|---|
| P3-1 | Contrat de capture (D3-2) | K | revue indépendante avant lancement de K |
| P3-2 | Crochet d'autorisation des écritures des services (D3-3, EC-44) | K | même revue |
| P3-3 | Micro limité au parcours d'enregistrement ; point d'extension de l'écran de réunion ; propositions d'IA de la réunion (D3-6) | M | revue ciblée |
| P3-4 | Table d'une vue, fonction pure du noyau (D3-5) | L | revue ciblée |
| P3-5 | Constante commune des opérations sensibles (D3-4, EC-47) | M, N | revue ciblée |
| P3-6 | Propositions de modification et de transition dans le noyau (D2-8) | N | après l'ADR de N |
| P3-7 | Point d'extension de l'interface pour `ui.panel` | N | après l'ADR de N |
| P3-8 | Module `packs` vide inscrit dans les trois registres ; emplacements d'insertion dans le Studio (D3-8) | G | revue ciblée |

## 9. Ce qui demande réellement l'arbitrage du propriétaire

1. **Autoriser le lancement** des missions (toutes, ou un ordre), après la revue indépendante.
2. **Plus tard, sur évaluation de M** : livrer ou non un modèle de transcription avec l'installateur (taille de
   l'installateur, mentions de licence, R-25) ; sinon l'utilisateur choisit son fichier de modèle.
3. **Si la confidentialité devient une exigence** : chiffrement de la copie locale au-delà du chiffrement du disque du
   poste (ADR-0014).
4. **Recette sous Windows** (EC-01, EC-02, R-10) sur votre poste : seule voie pour dire « vérifié sous Windows » ; elle
   conditionne l'activation des extensions à code sous Windows et la recette de la synchronisation à deux PC.
5. **Avant toute diffusion** (non demandée) : nom et signature (R-24), texte de licence validé par un professionnel du
   droit (R-25), revue de sécurité d'ensemble des extensions (audit externe éventuel : votre choix), hébergement réel
   d'un point par une équipe (aucun déploiement payant sans votre accord).

Ne demandent **pas** votre arbitrage (choix techniques réversibles, consignés) : D3-1 à D3-9, EC-44, EC-46, EC-47,
ordre des formats, conception des packs.

## 10. Non vérifié à ce stade

- Contrôle automatique et revue indépendante : à faire sur cette version.
- Forme exacte du point d'extension de l'écran de réunion (`src/renderer/features/meetings/MeetingView.tsx`,
  `SessionPanel.tsx`, registre d'interface) : à fixer au pré-câblage P3-3.
- Disponibilité d'un corpus audio français libre de droits et d'un composant de transcription locale acceptable : à
  établir par M (ADR).
