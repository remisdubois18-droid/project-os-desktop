# Missions 2 des chantiers K, L, M, N — brouillon du moment A (coordination, 2026-09-28)

Règles communes inchangées (CLAUDE.md, `docs/chantiers/README.md`, protocole des questions, RC-01 à RC-04,
réutilisation, `npm run verify` avant chaque poussée, compte rendu final). Chaque mission ne commence qu'après la
relance 2 éventuelle (points restants du moment C) ; elle est ajoutée à la fiche par le chantier lui-même (section
« Mission 2 »), le registre étant mis à jour par la coordination.

## K — Collaboration : mission 2 = lot C3 (point de synchronisation), puis C4 (conflits) si C3 est vérifié

- **UC** : UC-42 (même espace depuis plusieurs ordinateurs), UC-36 (l'autorité applique les droits).
- **Décisions applicables** : R-03, R-21, **R-22** (hébergement au choix de l'équipe, aucun fournisseur imposé, aucune
  compatibilité promise sans test ; `docs/conception/COLLABORATION.md` §3.1), ADR-0012 (ADR-K3), ADR-0013 (ADR-K4).
- **Contenu** :
  1. journal d'opérations dérivé de l'historique (entité, champs changés, révision de base, compte, poste, horodatage
     logique hybride) ; tables propres au poste jamais répliquées ;
  2. point de synchronisation : **le même logiciel** en local ou chez un exploitant choisi, lancé comme processus
     séparé sans interface (aucun service géré par l'éditeur, aucune dépendance nouvelle sans revue de licence) ;
     ordonne les opérations, **revalide** chaque opération avec les mêmes services et la même décision d'accès que le
     poste, conserve le journal de référence ; authentification des comptes auprès du point (jeton par poste dans le
     coffre `ctx.secrets`, jamais dans l'espace) ;
  3. envoi et réception dès la connexion ; travail hors ligne ; reprise après coupure ; promotion d'un espace
     individuel en espace d'équipe (envoi de sa copie) ;
  4. écran de configuration minimal : adresse du point, profil d'hébergement décrit par ses faits (§3.1), état « conçu »,
     « testé » ou « vérifié » ; aucun hébergeur présenté comme compatible sans test ;
  5. si C3 est vérifié : C4 — conflits (même champ, transition devenue invalide, suppression contre modification,
     droit retiré hors ligne) enregistrés et présentés, jamais perdus ; arbitrage humain.
- **Vérification exigée** : test automatisé avec **deux instances du backend et un point de synchronisation** :
  modifications croisées, coupure réseau, reprise, droit retiré, opération refusée par l'autorité et présentée ; e2e
  de configuration ; `npm run verify`. Windows et deux PC réels : recette, non revendiqués.
- **Fichiers attribués (nouveaux)** : `src/core/sync/**`, `src/backend/modules/sync/**`, `src/sync-server/**` (point
  de synchronisation), `src/renderer/features/sync/**`, `tests/**/sync*`, migrations du module `sync`. Lecture seule :
  historique du noyau, `backend-app.ts`, `dispatcher.ts`, `main.ts`, construction (`electron-builder.yml`,
  `package.json`) — tout besoin d'y toucher passe par « Demandes au coordinateur ».
- **Hors mission** : C5 (fichiers), C6, C7 (hébergements, migration de point), références définitives (ADR-K4) sauf
  si nécessaires à C3 (demande).

## L — Formats : mission 2 = FMT-2 (tableurs), puis FMT-3 (présentations)

- **UC** : UC-23 à UC-28 (formats), UC-16, UC-17, UC-18 (export des vues et registres), UC-40 (formats documentaires).
- **Décisions applicables** : R-02, R-20 (inventaire et matrice ; aucun support prétendu sans preuve), ADR-0015.
- **Contenu** :
  1. FMT-2 : génération d'un classeur depuis un modèle (`.xlsx`, `.ods`) avec emplacements ; export des vues et
     registres en `.xlsx` et `.ods` (fonction pure de rendu ; le bouton dans les écrans des vues appartient à la
     coordination : demande avec le point d'entrée) ; import et aperçu de modèles de classeur ; déclarations et
     preuves dans la matrice ;
  2. FMT-3 : présentations `.pptx`, `.odp` : importer, prévisualiser (texte des diapositives), générer depuis un
     modèle, exporter ; contenu actif détecté comme pour le texte ;
  3. relance 2 (préalable) : brancher `CONNECTORS_FORMATS` (M), `IMPORTS_FORMATS` et `AUDIT_FORMATS` (coordination,
     EC-45) dans `src/core/formats/declarations.ts` et régénérer la matrice.
- **Réutilisation obligatoire** : `src/backend/util/zip.ts`, `src/core/documents/xml.ts`, couche `package.ts`, règles
  d'emplacements (`wordml.ts`, `sources.ts`) ; lecture de classeur de `src/core/imports/xlsx.ts` (coordination,
  lecture seule) ; écriture XLSX du connecteur (`src/backend/modules/connectors/files.ts`, chantier M, lecture seule) :
  si une partie doit devenir commune, demande à la coordination (extraction par son responsable), jamais une copie.
- **Vérification** : banc des formats, corpus reproductible, `npm run formats:matrice`, e2e d'export d'une vue ;
  ouverture réelle dans Excel, Calc, PowerPoint, Impress : recette Windows, non revendiquée.
- **Fichiers attribués** : ceux de la mission 1 (module Documents, `src/core/formats/**`, `src/core/documents/**`,
  `docs/formats/**`, corpus) plus `src/core/spreadsheets/**` et `src/core/presentations/**` (nouveaux) s'ils sont
  nécessaires.

## M — Fournisseurs : mission 2 = P3 (audio) puis P4 (transcription), selon R-31

- **UC** : UC-30 (enregistrement), UC-31 (transcription), UC-40 (fournisseurs de transcription).
- **Décisions applicables** : R-04, R-23, **R-31** (accord avant l'enregistrement ; accord distinct avant tout envoi
  externe ; choix tracés ; informations visibles ; conservation de l'audio et de la transcription réglée séparément
  par le responsable de l'espace, justifiée, consultable, appliquée ; aucun minimum légal codé ; rien par défaut),
  RC-01 (sorties d'IA = propositions), `docs/conception/FOURNISSEURS.md` §4.2.
- **Contenu** :
  1. P3 : enregistrement local d'une réunion (capture dans l'interface, fichier dans l'espace), accord par réunion
     après affichage des informations, enregistrement visible, arrêt ; notice aux participants (champs, rappel, sans
     texte juridique) ; réglages de conservation (audio, transcription) sans durée par défaut, justification,
     application explicite avec aperçu et trace ; événements d'historique ; sauvegarde et export cohérents ;
  2. P4 : contrat de moteur de transcription commun (entrée audio, segments horodatés, langue, erreurs, données
     envoyées déclarées) ; un moteur **local** facultatif (programme ou modèle installé par l'utilisateur, détecté,
     évalué sur sa licence, jamais téléchargé sans action) et un moteur **externe** par le transport commun
     (`boundedFetch`) avec accord à chaque envoi ; transcription liée à la réunion ; extraction d'actions = propositions.
- **Points d'entrée hors de tes fichiers (demandes au coordinateur)** : emplacement du panneau d'enregistrement dans
  l'écran de réunion (`src/renderer/features/meetings/**`, coordination) ; autorisation du micro par le processus
  principal (`src/main/main.ts`, coordination) ; options de test Chromium pour un périphérique simulé (harnais e2e
  commun). Tu fournis le composant et la fonction ; la coordination les branche.
- **Vérification** : tests d'intégration (accords, refus, traces, conservation appliquée avec aperçu, aucun envoi sans
  accord, moteur simulé local et externe), e2e avec périphérique audio simulé ; Windows et moteurs réels : recette.
- **Fichiers attribués (nouveaux)** : `src/core/recordings/**`, `src/backend/modules/recordings/**`,
  `src/renderer/features/recordings/**`, entrées « transcription » du catalogue (`src/core/providers/**`, déjà à
  toi), tests associés, migrations du module `recordings`.

## N — Extensions à code : mission 2 = lot X3 (partie 1)

- **UC** : UC-38 (extensions à code).
- **Décisions applicables** : R-17, **R-29** (plafond administrateur, accord sur le poste, aucune élévation
  silencieuse), RC-01, RC-02, RC-03, RC-04, `docs/conception/EXTENSIONS_CODE.md` §3.
- **Contenu** :
  1. `data.write` : écritures **par le noyau** (dispatcher, services, contrôle de K) ; régime RC-04 : proposition à
     valider par défaut, application par politique seulement si l'espace l'a accordée, jamais pour les opérations
     sensibles ; sorties d'IA toujours propositions ;
  2. `files.choose` : fichier choisi par l'utilisateur dans une boîte de dialogue du processus principal, remis en
     lecture seule (copie bornée), jamais un chemin libre ;
  3. `network.hosts` : requêtes seulement vers les hôtes déclarés et accordés, faites par le processus principal avec
     le transport commun du chantier M (`src/core/providers/transport.ts`, lecture seule), bornées, tracées ;
  4. octroi R-29 avec les comptes de K : plafond de l'espace fixé par un compte qui détient la capacité (catalogue de
     K), accord propre au poste (table locale jamais répliquée) dans ce plafond ; mise à jour qui élargit = nouvel
     accord ;
  5. hors mission : `ui.panel`, `schedule` (X3 partie 2), X4 (revue de sécurité indépendante, recette Windows).
- **Vérification** : parcours positif isolé rejoué en utilisateur non root (N-3), refus tracés, aucune écriture hors
  noyau, e2e de l'accord et du plafond ; `npm run verify`.
- **Fichiers attribués** : ceux de la mission 1 (module `extensions`, `src/core/extensions/**`,
  `src/main/extension-host/**`, écrans des extensions, tests) ; lecture seule : `src/core/access/**` (K),
  `src/core/providers/transport.ts` (M).
