# Moment A de la vague 7 — tout le reste en parallèle (décision R-39)

Tenu par la coordination. Version 1, 2026-09-30 (vers 14:4xZ). Procédure : `PROCEDURE.md` (moment A pour les nouveaux
chantiers O, P, Q, R, S ; moment B pour les élargissements de K, L, M, N, G, faits à leurs livraisons).

## 1. Décisions du propriétaire qui fondent la vague

- **R-39** (`docs/coordination/reponses/REP-20260930-1325-R-39.md`) : échéance dans 2 à 3 jours ; tout continue ; autant
  de chantiers et d'agents que nécessaire, en parallèle ; procédure et contraintes inchangées.
- **R-40** (`REP-20260930-1430-R-40.md`) : K traite d'abord les conflits (C4), le partage des enregistrements ensuite.
- **R-41** (`REP-20260930-1430-R-41.md`) : EC-51, export remplacé si la personne l'a confirmé, jamais un fichier de
  l'espace.

## 2. Analyses d'entrée (agents en lecture seule, textes gardés sans modification de fond)

- `analyse-2026-09-30-decoupage-C4-C7.md` : aucun code de C4 à C7 n'existe (recherche dans l'assemblage et les
  branches non intégrées) ; C4 et C7 (d), (e) restent à K ; C6 et C7 (a) à (c) séparables sans fichier de K ; contrats
  additifs de C5 à écrire avec `sharedContent` de l'ADR-K8.
- `analyse-2026-09-30-inventaire-reste.md` : lignes « non attribué » et « prévu » du registre (trois doublons
  périmés), écarts ouverts, suites des chantiers actifs, 16 incohérences de statut, regroupement proposé.

## 3. Nouveaux chantiers (moment A)

| Chantier | Fiche | Mission | Fichiers |
|---|---|---|---|
| O — Hébergement du point (C6) | `docs/chantiers/O-hebergement.md` | point lancé sur ce poste (`hosting.*`), entrée empaquetée, exemples d'installation, sauvegarde du point, documentation d'exploitation | fiche, section « Fichiers attribués » |
| P — Mise en place de l'équipe (C7 (a) à (c)) | `docs/chantiers/P-equipe.md` | assistants « Passer en équipe » et « Rejoindre une équipe », interface seulement | idem |
| Q — Qualité | `docs/chantiers/Q-qualite.md` | chasse aux anomalies hors `verify`, registre `docs/qualite/ANOMALIES.md` | idem |
| R — Noyau | `docs/chantiers/R-noyau.md` | lots R1 à R7 : EC-14, normalisation de texte, EC-51 (R-41), EC-19, EC-55, EC-45 (reste), rôles de phase (conception d'abord) | idem ; transfert temporaire CH-40 |
| S — Guide utilisateur | `docs/chantiers/S-guide.md` | guide en français, fonctions disponibles avec leur état prouvé | idem |

Pré-câblage **P7-1** (coordination, fait dans ce commit) : module `hosting` vide (contrat, backend, interface) et
module d'interface `team-setup` vide, inscrits dans les trois registres ; `npm run typecheck`, `npm run
lint:boundaries` et `npx vitest run tests/unit` verts (76 fichiers, 1 051 tests réussis, 4 ignorés).

## 4. Élargissements des chantiers actifs (moment B, livrés après l'intégration de leurs relances en cours)

- **K** (R-40) : (1) un commit de contrat seul (`SyncConflict`, `sync.conflicts`, `sync.resolveConflict`,
  `certificateSha256` dans `sync.configure` et `sync.join`, `pointId` de `/v1/health`, routes de contenus décrites) ;
  (2) **C4** entier ; (3) code du partage des enregistrements (ADR-K8, après sa revue) ; (4) C5 (protocole) ; (5) C7
  (d), (e). Ce qui n'est pas fini à l'échéance est écrit comme limite.
- **L** (mission 4) : FMT-4, FMT-5 (`.rtf`), part de L dans FMT-6, dans l'ordre du coût ; variantes `fileRef` des
  documents après les contrats de C5.
- **M** (mission 4) : EC-54 et partie de M de l'ADR-K8 (après la revue de conception) ; connecteurs CalDAV (avec `.ics`),
  IMAP/SMTP, CardDAV (lecture vCard commune écrite par R, lot R6) ; assistants « Projet » et « Administration » ;
  moteur local dès le choix du propriétaire (R-34, M-8).
- **N** (mission 4) : accord propre au poste (EC-46, point 5), X4 (plan de vérification de sécurité exécuté sous Linux,
  revue par un agent distinct ; Windows : recette), pack apporté par extension côté manifeste et installation (avec G).
- **G** (mission 3, après la clôture de la mission 2, R-38) : pack apporté par extension côté packs (fonction d'import
  fournie à N).

Contrats de C5 (`FileRef`, `ModuleContext.files`, `CONTENTS_DIR`, `ReplicationDeclaration.managedFiles` avec
`sharedContent`) : écrits par la coordination **après** la revue de l'ADR-K8 révision 3, dans un seul commit.

## 5. Registre et contrôle automatique

- Registre : chantiers O à S à l'état `prévu` ; lignes nouvelles `UC42.conflits-c4`, `UC42.fichiers-c5`,
  `UC42.changement-point-c7` (K), `UC42.hebergements-c6` (O), `UC42.promotion-c7` (P), `UC25.remplacer-export`,
  `UC19.cout-references`, `UC06.formats-restants` (R), `QUAL.anomalies` (Q), `DOC.guide-utilisateur` (S),
  `TECH.precablage-vague7` (COORD) ; transférées à R : `UC21.trace-amont`, `TECH.normalisation-texte`, `UC09.roles`,
  `UC21.mesure-electron-windows` (optimisation) ; abandonnées (doublons ou tranchées) : `UC08.tableaux-de-bord`,
  `UC19.dates-jalons-references`, `UC18.capacite-reference`. Chevauchement connu **CH-40** (accepté) : fichiers de la
  coordination confiés à R pour la durée de ses lots.
- Écarts : EC-55 ouvert (coût dans les références) ; EC-14, EC-19, EC-45, EC-51 attribués à R.
- `node scripts/controle/check-overlaps.mjs --statique` : **aucun chevauchement trouvé** (0 bloquant, 56 à examiner) ;
  `--chantier O`, `P`, `Q`, `R`, `S` : sortie 0 chacun.

## 6. Revue indépendante

À lancer sur le commit qui publie ce document (consigne de `PROCEDURE.md`, `MOMENT = lancement`, chantiers O à S).
Suites dans une version suivante de ce document.

## 7. Corrections de statut à faire par la coordination

Les 16 incohérences de l'inventaire (§4) : `STATUS.md` (UC-30, UC-31, UC-15, T1, T2, UC-19, UC-10, parcours 3 et 5),
`DELIVERY_PLAN.md` (version), `ECARTS.md` (EC-08, EC-03, EC-34, EC-37, EC-44, EC-46, EC-47), en-tête du registre
(`UC31.transcription`), matrice des formats (UTF-16 : après vérification de bout en bout par R).
