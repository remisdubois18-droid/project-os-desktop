# Revue indépendante — moment A de la vague 6 (chantiers I et J), 2026-09-27

Procédure : `PROCEDURE.md`, moment A. Revue en lecture seule par un agent distinct de la coordination (outil Agent),
sur l'assemblage `6351607` puis l'arbre de travail de la coordination (fiches I et J, pré-câblage, registre).
Contrôle automatique : `--chantier I` et `--chantier J` sans constat (code 0), `--statique` code 0.

## Verdict de la revue

**Chevauchement à résoudre**, pour des parties précises ; le reste était libre. Aucun chevauchement entre I et J.

| Constat | Objet | Décision de la coordination (2026-09-27) |
|---|---|---|
| NOUVEAU-1 | I pouvait réécrire l'inspection et l'import des packs de méthode (`studio.readPack`, `studio.importPack`) | Fiche I : une contribution « méthode » est un pack `project-os/method-pack` v1, inspecté et installé **uniquement** par ces API ; empreintes `util/hash.ts`, versions `domain/semver.ts` ; `dependencies` vide en v1 |
| NOUVEAU-2 | Désactivation d'une contribution = dépréciation existante ; aucune API de retrait | Fiche I : `methods.deprecate` / `methods.reinstate`, archivage des modèles ; « retrait d'une contribution » retiré des résultats |
| NOUVEAU-3 | Anonymisation et origine des modèles (contrat de D, clos) | Fiche I : fonctions de `src/core/documents/library.ts` ; origine « extension » = demande au coordinateur |
| NOUVEAU-4 | J pouvait recopier le moteur de l'import (correspondances, rapprochement, application) | Fiche J : réutilisation imposée de `mapping.ts`, `plan.ts` (première synchronisation), `encoding.ts`, `csv.ts`, `xlsx.ts`, `convert.ts` ; moteur de synchronisation propre, de sémantique distincte, inscrit CH-26 (accepté), sans copie de `simulate` ni `applyRow` |
| NOUVEAU-5 | Règle 5 (acceptation humaine) muette sur les connecteurs | `CONTRACTS.md` règle 5 étendue (mêmes quatre conditions) ; provenance `connector` ajoutée au contrat des entités et affichée |
| NOUVEAU-6 | Aller-retour CSV infidèle (`-5` écrit `'-5` puis refusé) | `src/core/domain/csv.ts` : nombres jamais préfixés, `readCsvCell` pour relire ; test d'aller-retour ; options à séparateur écrites par clé |
| NOUVEAU-7 | Un onglet de projet de J casserait `tranche1.spec.ts:176` | Fiche J : section d'espace ; onglet seulement pour un projet qui a une connexion |
| NOUVEAU-8 | Date par rôle en trois copies (quatrième à venir avec l'agenda) | Aide unique `roleDate` (`src/core/domain/method-model.ts`), trois copies retirées (CH-25, résolu) |
| NOUVEAU-9 | Statuts contradictoires (EC-08, STATUS, README, questions annoncées absentes) | EC-08 scindé (I, J, non attribué) ; STATUS UC-38 et UC-39 « en conception » ; README ; questions R-17 (code d'extension), R-18 (connecteurs réseau), R-19 (IA) ; fiches et pré-câblage poussés **avant** la création des branches |
| NOUVEAU-10 | Contrat modifié pendant le moment A (EC-11, EC-15) | Travaux commités et vérifiés (`c6630ad`) avant tout lancement ; lignes du registre mises à jour |
| NOUVEAU-11 | « Capacités » d'une extension ≠ contrat de fournisseurs (D-05) | Fiche I : capacités = contributions de contenu ; contrat de fournisseurs à concevoir par la coordination (UC-40) |
| CH-16 | Homonymie acceptée non reconnue | COORD ajouté aux responsables |

Les demandes de contrat de I puis de J (origine de méthode, libellés d'historique…) sont traitées une à une par la
coordination. Non vérifié par la revue : fusions à blanc (branches inexistantes au moment A), `npm run verify`
(lancé ensuite par la coordination).

## Contre-revue ciblée (sur `4fd6cbf`)

Verdict : **chevauchement à résoudre** pour quelques parties restreintes ; tout le reste levé ou tranché
(NOUVEAU-1, -4, -5, -9, -10, -11 et CH-16 entièrement).

| Constat | Objet | Décision de la coordination |
|---|---|---|
| NOUVEAU-12 | Copie privée de `roleDate` restée dans `src/core/domain/baselines.ts` ; variantes dans la préparation des réunions et les vues | Toutes routées par `roleDate` / `roleValue` du noyau ; CH-25 complété |
| NOUVEAU-7 (reste) | L'onglet de projet conditionnel de J supposait l'écart EC-21 | Fiche J : section d'espace seule tant que EC-21 n'est pas livré |
| NOUVEAU-3 (reste) | La copie anonymisée d'un DOCX existe dans l'adaptateur de D (`anonymizedCopy`), inaccessible à I | Nouvelle API `documents.exportTemplateFile` (copie fidèle ou anonymisée par l'adaptateur de D), test d'intégration ; fiche I l'impose |
| NOUVEAU-2 (reste) | Phrase contradictoire sur le retrait d'une contribution | Supprimée de la fiche I |
| Rédaction | Questions déjà posées, exemple de demande déjà réalisé, « API de packs ou de méthodes » | Fiches alignées (R-17, R-18 ; `studio.readPack`/`importPack` uniquement) |
| NOUVEAU-6 (reste) | Deux règles de relecture CSV | Tranché : l'import lit les fichiers d'autres outils tels quels, J relit ses propres fichiers par `readCsvCell` ; toute correction dans `csv.ts` par la coordination ; registre complété |
| CH-26 (précision) | Explication des contrôles dans l'analyse de J | Fiche J : fonctions pures du noyau imposées, aucun rejeu en transaction annulée |

## Décision de lancement

Les trois parties encore bloquées après la contre-revue (onglet de projet de J avant EC-21, anonymisation à la création
d'une extension, retrait de contribution) sont levées par `12d9b60` (fiches et `documents.exportTemplateFile`), vérifié
par `npm run verify` (475 tests, 35 e2e). Chantiers I et J lancés le 2026-09-27 à 02:40Z (LIV-20260927-0240-I et -J) ;
aucune partie retirée.

