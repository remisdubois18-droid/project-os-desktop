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

## Moment C — intégration du chantier I (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-i-extensions`
(tête `bf6503f`) et l'assemblage (`784af3e` puis `c0c8c51`). Contrôle automatique `--chantier I` : « aucun
chevauchement trouvé » (deux `SYMBOLE_DOUBLE` à examiner) ; fusion à blanc sans conflit ; périmètre : 18 fichiers,
tous attribués ; réutilisations imposées (packs, empreintes, semver, ZIP, modèles, dépréciation) toutes respectées ;
aucun code exécuté, aucune suppression, aucune dépendance nouvelle ; migration `extensions.0001_registry` limitée au
module ; tests annoncés recomptés (19, 8, 2). La revue a été lancée pendant que la coordination fusionnait en local :
elle signale que la documentation de cette fusion (`960fc45`) annonçait le moment C avant la fin de la revue (C-I-15).

**Verdict : chevauchement à résoudre**, limité à C-I-1 ; tout le reste libre.

| Constat | Objet | Décision de la coordination |
|---|---|---|
| C-I-1 | `slug()` privé recopiait `slugify` du noyau (CH-12 : aucune nouvelle copie) | **Corrigé avant de pousser** par la coordination : `slugify(nom, 60)` de `src/core/domain/text.ts`, attente du test d'intégration adaptée (`templates/compte_rendu.docx`) |
| C-I-2 | `SEMVER_PATTERN` recopié | Relance de I : importer le motif du contrat de méthode ; identifiant d'extension gardé à part, commenté |
| C-I-3 | Version invalide d'une extension déjà installée : erreur interne au lieu du constat « version » | Relance de I : comparer seulement une version valide, test unitaire |
| C-I-4 | Motif de dépréciation composé pouvant dépasser la limite de `methods.deprecate` : désactivation partielle sans trace | Relance de I : borner le motif, tracer une interruption |
| C-I-5 | Champs inconnus de `compatibility` ignorés | Relance de I : objet strict, test |
| C-I-6 | Contenu actif des DOCX (macros, objets OLE/ActiveX, relations externes) non détecté | Écart EC-31 (coordination : signalement par `documents.inspectFile`, bloquant pour une extension) ; question ajoutée au contexte de R-17 |
| C-I-7 | L'extension créée porte le nom du profil dans ses packs alors que le dialogue promet l'anonymat | Coordination : option d'auteur non indiqué pour `studio.exportPack` ; relance de I : l'utiliser et corriger le texte du dialogue |
| C-I-8 | Avertissements de `documents.inspectFile` et de la simulation des packs absents du rapport d'inspection | Relance de I : repris comme constats d'avertissement |
| C-I-9 | Points annoncés « vérifiés » sans test (limites de taille, reprise d'une installation interrompue, entrées en double) | Relance de I : tests ajoutés ou compte rendu corrigé |
| C-I-10 | Chemins d'archive : manques mineurs, règle en deux copies ; dossiers temporaires orphelins | Accepté (CH-29) : règle de chemin sûr commune à factoriser par la coordination ; nettoyage des temporaires consigné en limite |
| C-I-11 | Écritures dans le dossier temporaire du système | `CONTRACTS.md` §3 : exception consignée (fichiers temporaires supprimés après usage, comme la sauvegarde) |
| C-I-12 | Messages à l'utilisateur citant la gouvernance interne (« R-17 ») | Relance de I : formulation neutre, référence en commentaire |
| C-I-13 | Copies imposées par les frontières (`requireAbsolute`, libellés de statut de méthode, « En service » contre « Publiée ») | Accepté (CH-29) ; relance de I : libellé harmonisé (« Publiée ») |
| C-I-14 | Homonymies `ACTION_LABELS` et `CreateDialog` | Acceptées sans doublon (CH-27, CH-28) |
| C-I-15 | Documentation de la fusion écrite avant la fin de la revue ; fichier de I modifié sans ligne à son journal | Registre et README alignés sur ce verdict ; la relance de I consigne dans sa fiche les deux modifications de la coordination (assertion du journal, I-2 ; C-I-1) |
| C-I-16 | Inventaire de CH-12 incomplet | CH-12 complété (`nameKey`, `uniqueRefPrefix`) |
| C-I-17 | Migrations intégrées hors de la liste figée | Liste `FROZEN` étendue aux migrations intégrées depuis 0.3.0 (règle 11) |

Avis de la revue sur I-1 à I-4 : option (a) pour chacune, comme les réponses `REP-20260927-0310-I-1` à `I-4`, lues
après l'analyse du code. Décisions locales de I (suffixe `.posext`, refus d'une version plus ancienne, refus sur une
extension désactivée, champs inconnus refusés) : avis favorable.

**Relance de I (moment A)** : périmètre = C-I-2, -3, -4, -5, -7 (partie I), -8, -9, -12, -13 (libellé), sur les seuls
fichiers attribués à I ; aucune fonction nouvelle ni élargissement ; contrôle automatique `--chantier I` sans constat
bloquant ; revue indépendante : celle-ci, qui a établi le périmètre. Intégration de la relance au moment C suivant.

## Moment C — intégration du chantier J (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-j-connecteurs` (tête
`5eeaee8`, base commune `0527029`) et les têtes successives de l'assemblage (`15b3b16`, `2116ca2`, `11557fc`).
Contrôle automatique `--chantier J` : « aucun chevauchement trouvé » sur chaque tête ; fusion à blanc sans conflit
(arbre `831e60a` sur `11557fc`, identique à la fusion `1457325` vérifiée par la coordination) ; périmètre : 22 fichiers,
tous attribués ; réutilisations imposées respectées (lecture, correspondances, conversions, `buildPlan`, `csvLines`,
`readCsvCell`, `roleDate`, fonctions pures du noyau, services avec `correlationId`) ; moteur de synchronisation propre
sans rejeu ni copie de `simulate` (CH-26) ; aucun réseau, aucune dépendance ; migration limitée au module ; règle 5 et
provenance `connector` respectées ; tests recomptés (23, 11, 1) ; horodatages nouveaux antérieurs à leurs commits.

**Verdict : chevauchement à résoudre**, limité à C-J-1 ; tout le reste libre.

| Constat | Objet | Décision de la coordination |
|---|---|---|
| C-J-1 | `backupFileName` recopiait la règle « nom de fichier sûr » (CH-11) | **Corrigé avant de pousser** par la coordination : `slugify` du noyau, copie rangée par synchronisation ; tests inchangés |
| C-J-2 | Écriture atomique (temporaire, `fsync`, renommage) recopiée | Accepté (CH-11 étendu) : aide partagée à créer par la coordination dans `src/backend/util/` |
| C-J-3 | `errorMessages` recopié de l'import (frontière entre modules) | Accepté (CH-29 étendu) : à factoriser près de `PosError` |
| C-J-4 | Règles de lecture de cellule de `buildPlan` (titre, messages) recopiées | Accepté comme dette (CH-31) : la coordination exposera une lecture de cellule par cible dans `src/core/imports/convert.ts` |
| C-J-5 | Filtre sur le texte d'un message de l'import ; message « gardée dans sa provenance » inexact pour une référence inconnue | Relance de J |
| C-J-6 | Réécritures non montrées : apostrophe ajoutée à une cellule conservée (« -1,5 »), identifiants tiers remplacés, lignes vides, en-têtes, encodage | Coordination : `csvVerbatim` (cellules conservées d'un fichier tiers réécrites à l'identique) ; relance de J : l'utiliser, montrer dans l'analyse toute réécriture, tests d'aller-retour. UC-39 reste « intégré », pas « vérifié », jusque-là |
| C-J-7 | Correspondances de valeurs (libellé ↔ statut, phase, option) prévues au contrat mais ni affichées ni modifiables ; effacées par une modification de la connexion | Relance de J : éditeur des correspondances de valeurs, ou limite déclarée et écart ouvert |
| C-J-8 | Index des références reconstruit à chaque cellule | Relance de J |
| C-J-9 | Tests absents (échec au milieu des écritures, e2e d'échec et reprise, séparateur `,`, refus `.xlsx`, identifiants tiers, cellules neutralisées) ; message de refus `.xlsx` à la création ; rapport REP J-2 inexact sur un test | Relance de J pour les tests et le message ; rapport J-2 révisé par la coordination |
| C-J-10 | Traçabilité : commit cité, preuve de J-4 postérieure à la question, ordre du journal ; preuves de réception mal citées dans `LIVRAISONS.md` | Relance de J pour sa fiche ; `LIVRAISONS.md` corrigé par la coordination |
| C-J-11 | Divers (commentaire périmé, style local, connexions retirées comptées, restauration ignorée, copie orpheline, contrôle de chemin, limite d'écriture, constantes recopiées, caractères de contrôle ICS, commentaire automatique de transition) | Relance de J pour son code ; badge « danger » commun ajouté par la coordination ; commentaire automatique de transition accepté au regard de la règle 5, comme pour l'import (CH-19) : la confirmation de la synchronisation est l'acceptation humaine, le commentaire dit qu'il vient de la synchronisation |
| C-J-12 | Actions de la coordination à l'intégration | Faites : migration `connectors.0001_init` figée, documentation (J-3), `CONTRACTS.md` §3, registre, suivi |

**Relance de J (moment A)** : périmètre = C-J-5 à C-J-11 (parts de J), sur les seuls fichiers attribués à J ; aucune
fonction nouvelle hors de l'éditeur des correspondances de valeurs, déjà prévu par le contrat et la fiche ; contrôle
automatique `--chantier J` sans constat bloquant ; revue indépendante : celle-ci, qui a établi le périmètre.


## Moment C — intégration de la relance 1 du chantier I (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-i-extensions` (tête
`eb66349`, base commune `2116ca2`, 9 commits non intégrés dont 4 hors fusions : `79fe5fe`, `01638bf`, `230f2bf`,
`eb66349`) et l'assemblage `f0e7640`. Contrôle automatique `--chantier I` : « aucun chevauchement trouvé », seul
constat à examiner `STATUT_CONTRADICTOIRE` (levé par l'intégration) ; fusion à blanc sans conflit dans un arbre séparé
(`cf3d9bd`, arbre identique à `git merge-tree`) : `npm run verify` (570 tests unitaires et d'intégration dans 56
fichiers, 43 parcours e2e), `npm run licenses` (code 0) ; tests ciblés rejoués par la revue (38 sur 38). Périmètre :
9 fichiers, tous attribués à I ; aucune fonction nouvelle ; aucune détection du contenu actif recopiée (lecture de
`activeContent` par `documents.inspectFile`, jamais d'`acceptActiveContent` transmis) ; points C-I-2 à C-I-13 et
complément EC-31 traités, avec tests, sauf les réserves ci-dessous.

**Verdict : aucun chevauchement trouvé.** Intégration par avance rapide sur `cf3d9bd` ; aucune partie bloquée.

| Constat | Objet | Décision de la coordination |
|---|---|---|
| NOUVEAU-R-1 | Statut contradictoire (README : I « intégré » avec 9 commits non intégrés) | Levé par l'intégration ; README, registre, `STATUS.md`, `ECARTS.md`, `LIVRAISONS.md` (accusés reçus), `CONTRACTS.md`, `ARCHITECTURE.md` à jour |
| C-I-8 (qualité) | Contenu actif montré deux fois (information et bloquant) ; conseil « copie anonymisée » contraire à l'anonymisation annoncée par la contribution ; remarques d'information absentes de l'événement d'installation | Coordination : `documents.inspectFile` rend aussi ses remarques avec un code, pour écarter sans filtrer sur le texte ce qui est déjà couvert ; relance 2 de I : l'utiliser et garder dans l'événement ce qui a été montré à la confirmation |
| NOUVEAU-R-2 | Heure « vers 03:50Z » postérieure au commit `eb66349` (03:46:29Z) | L'heure du commit fait foi ; relance 2 de I : correction dans la fiche |
| NOUVEAU-R-3 | Code 2 attribué au seul `STATUT_CONTRADICTOIRE` (ce constat seul donne le code 0) | Relance 2 de I : rectifier ou consigner la cause réelle |
| NOUVEAU-R-4 | Traces `install_interrupted` (remise en service) et `enable_interrupted` sans test | Relance 2 de I : test d'échec simulé de `methods.reinstate` |
| NOUVEAU-R-5 | Limite du motif de dépréciation recopiée (`DEPRECATION_REASON_MAX = 1000`) | Coordination : limite exportée par le contrat du noyau ; relance 2 de I : l'importer (CH-29 étendu) |
| NOUVEAU-R-6 | C-I-13 annoncé « vérifié : typecheck, e2e » | Relance 2 de I : « vérifié par lecture du code » ou test du libellé |
| NOUVEAU-R-7 | Compte rendu final non complété (questions ouvertes, limites) ; accusé EC-31 hors du journal | Relance 2 de I |
| NOUVEAU-R-8 | La création d'une extension n'applique pas la règle du contenu actif : l'extension produite est refusée à l'inspection | Correctif du comportement annoncé (« mêmes règles que l'inspection »), sans élargissement : relance 2 de I (refus à la création, avec les modèles concernés) |
| NOUVEAU-R-9 | « Code exécutable : aucun » affiché même quand un constat bloquant signale du code ou des macros | Relance 2 de I |
| NOUVEAU-R-10 | Créer une extension inscrit dans l'historique de la méthode un export vers un fichier temporaire aussitôt supprimé | Coordination : option de `studio.exportPack` qui inscrit l'archive de destination ; relance 2 de I : l'utiliser |
| CH-27, CH-28 | Homonymies signalées par le contrôle global sous `SYMBOLE_DOUBLE_ASSEMBLAGE`, non rattachées | Registre : constat ajouté aux deux entrées |
| NOUVEAU-R-11 | `src/backend/modules/documents/service.ts` partagé entre D et COORD sans entrée au registre | Registre : CH-32 (accepté) |

**Relance 2 de I (moment A)** : périmètre = C-I-8 (partie I), NOUVEAU-R-2 à R-10 (parts de I), sur les seuls fichiers
attribués à I, après les ajouts de contrat de la coordination (C-I-8, R-5, R-10) ; aucune fonction nouvelle ; contrôle
automatique `--chantier I` sans constat bloquant ; revue indépendante : celle-ci, qui a établi le périmètre.

## Moment C — intégration de la relance 1 du chantier J (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-j-connecteurs` (tête
`cbaa3c7` ; commits de la relance `df5d02a` et `cbaa3c7`, base `f0e7640`) et l'assemblage `22851b6`. Contrôle
automatique `--chantier J` : « aucun chevauchement trouvé », seul constat à examiner `STATUT_CONTRADICTOIRE` (levé par
l'intégration) ; fusion à blanc sans conflit dans un arbre séparé (`eabbb91`, arbre identique à `git merge-tree`) :
`npm run verify` (579 tests unitaires et d'intégration dans 56 fichiers, 43 parcours e2e), `npm run licenses` (code 0) ;
tests ciblés et suite vitest complète rejoués par la revue ; essais réels par l'API sur des copies jetables (aller-retour
de fichiers d'autres outils, chemins, 5 000 lignes). Périmètre : 14 fichiers, tous attribués à J ; aucun contrat d'un
autre modifié ; aucun réseau ni dépendance ; réutilisations imposées respectées (`parseCsv`, `tableFromRecords`,
`decodeBytes`, `detectDelimiter`, `encodeWindows1252`, `buildPlan`, `autoMatch`, `resolveChoice`, `splitMulti`,
`csvVerbatim`, `csvLines`, `IMPORT_MAX_*` ; ni `simulate` ni `applyRow` recopiés).

**Verdict : chevauchement à résoudre**, limité à NOUVEAU-J-1 ; tout le reste libre.

| Constat | Objet | Décision de la coordination |
|---|---|---|
| NOUVEAU-J-1 | Calcul des valeurs lues et de leurs correspondances (`sheetValueChoices`, `ConnectorValueChoice`) recopié de `buildPlan(...).valueChoices` (même algorithme ; sens de `mappedTo` différent) | **Accepté comme dette** (option (c) de la revue, CH-31 étendu) : la partie bloquée est intégrée avec la relance, parce que l'éditeur qu'elle sert est demandé par le contrat de J et que le reste de la relance corrige des réécritures du fichier de l'utilisateur ; la coordination extrait ce calcul en une fonction pure de `src/core/imports/`, que J adopte dans sa relance 2 ; l'entrée reste ouverte jusqu'à cette adoption vérifiée |
| NOUVEAU-J-2 | Contrôle « chemin dans un dossier » en trois exemplaires divergents ; la sauvegarde accepte une destination dans l'espace (« ..x », lien) | Écart EC-32 (coordination) : aide unique sur le chemin réel dans `src/backend/util/` (TECH.chemin-dans-dossier), sauvegarde corrigée et testée ; J l'adopte dans sa relance 2 (CH-29 étendu) |
| NOUVEAU-J-3 | Régression de C-J-5 : deux avertissements de la première synchronisation (même titre avec une autre référence ; référence d'un autre type) ne sont plus montrés | Coordination : avertissements de `buildPlan` avec un code ; relance 2 de J : filtrer sur le code, test |
| NOUVEAU-J-4 | Réécritures encore non annoncées : guillemets retirés ou ajoutés, espaces de bord, fin de ligne dans une cellule, fin de ligne finale, lignes inchangées normalisées dès qu'une autre change | Coordination : lecture CSV qui rend aussi le texte brut de chaque enregistrement ; relance 2 de J : réécrire tel quel le texte brut des enregistrements inchangés, annoncer toute normalisation restante, tests (cellules entre guillemets, fichier sans fin de ligne finale) ; condition de « vérifié » |
| NOUVEAU-J-5 | Fichier ASCII sans BOM réécrit en UTF-8 sans BOM et sans annonce (risque d'affichage erroné dans un tableur) | Relance 2 de J : encodage choisi et annoncé, test |
| NOUVEAU-J-6 | Une modification de la connexion par l'API sans `valueMappings` efface les correspondances (le formulaire les reprend) | Relance 2 de J : fusion côté service, test du chemin du formulaire |
| NOUVEAU-J-7 | Chemin par un lien vers l'espace avec un sous-dossier absent accepté ; contrôle non refait à l'analyse ni à l'application ; copie précédente sans référence après un `restore()` réussi | Relance 2 de J (avec l'aide commune d'EC-32), test |
| NOUVEAU-J-8 | Tests absents : limite d'écriture, trace d'un échec de `restore()`, commentaire de transition, refus `.xlsx` à l'analyse (REP-20260927-0404-J-2) ; le test « échec au milieu » ne vérifie pas les liens | Relance 2 de J |
| NOUVEAU-J-9 | Fiche : J-2 cite encore la réponse remplacée ; nombres de tests du compte rendu ; « aucune réécriture » inexact ; lignes C-J-5 à C-J-7 plus larges que le code | Relance 2 de J |
| CH-11, CH-26, CH-29, CH-31 | Réutilisations et dettes déjà acceptées | Inchangées (CH-29 et CH-31 étendus ci-dessus) |

Hypothèse de J vérifiée exacte par la revue et gardée comme hypothèse réversible : `hasProjectData` compte aussi les
connexions retirées (l'onglet de projet est le seul endroit où leur historique reste consultable). UC-39 reste
« intégré » : non « vérifié » tant que NOUVEAU-J-1, J-3 et J-4 ne sont pas levés.

**Relance 2 de J (moment A)** : périmètre = NOUVEAU-J-1 et NOUVEAU-J-3 à J-9 (parts de J), sur les seuls fichiers
attribués à J, après les ajouts de la coordination (fonction pure des correspondances de valeurs, codes des
avertissements de `buildPlan`, texte brut des enregistrements CSV, aide de chemin commune) ; aucune fonction nouvelle ;
contrôle automatique `--chantier J` sans constat bloquant ; revue indépendante : celle-ci, qui a établi le périmètre.

## Moment C — intégration de la relance 2 du chantier I (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-i-extensions` (tête
`8194e30` ; commits de la relance 2 `37da1eb`, `60d0906` (fusion sans adaptation), `8194e30`, base `213e74d`) et les
têtes de l'assemblage `7bdcb35` puis `18bf1e7`. Contrôle automatique `--chantier I` : « aucun chevauchement trouvé »,
seul constat à examiner `STATUT_CONTRADICTOIRE` (levé par l'intégration) ; fusion à blanc sans conflit (`ae08dc4`,
arbre identique à `git merge-tree`) : `npm run verify` (584 tests, 43 parcours e2e), `npm run licenses` (code 0) ;
tests ciblés rejoués (79 sur 79) ; essais réels par l'API (modèles à macros, à métadonnées, avec images ; création
refusée ; échecs simulés). Périmètre : 7 fichiers, tous attribués à I ; aucune fonction nouvelle hormis la trace
`extensions.create_failed` qu'impose le contrat de `forArchive` ; aucune détection de contenu actif recopiée ;
remarques lues par leur code, jamais par leur texte ; `acceptActiveContent` jamais transmis.

**Verdict : aucun chevauchement trouvé.** Intégration sur la tête courante (`c339c56`, vérifiée : `npm run verify`,
590 tests, 43 parcours e2e).

| Constat | Objet | Décision de la coordination |
|---|---|---|
| NOUVEAU-R2-1 | `forArchive` : si la création échoue après l'export d'une méthode (méthode suivante introuvable ou en brouillon, destination non inscriptible, identifiant trop long), l'historique de la méthode cite une archive jamais écrite et l'échec n'est pas tracé | Relance 3 de I : contrôler toutes les contributions avant le premier export ; tout ce qui suit le premier export dans le bloc qui trace `extensions.create_failed` ; tests (méthode introuvable, destination où l'écriture échoue) |
| NOUVEAU-R2-2 | Fiche : l'échec de la création annoncé « tracé » et « testé » ; NOUVEAU-R-5 cité comme vérifié par un test qui ne le distingue pas | Relance 3 de I : fiche corrigée |
| NOUVEAU-R2-3 | Un modèle dont un emplacement est mal placé s'importe, la création d'une extension réussit, puis l'extension est refusée à l'inspection (`template_invalid`) | Décision de la coordination : même règle que pour le contenu actif (une extension qui serait refusée à l'inspection n'est pas créée) ; relance 3 de I : refus à la création par `documents.inspectFile(...).problems`, avec les modèles concernés ; test |
| NOUVEAU-R2-4 | Message « code exécutable » dans le cas « contenu actif » vérifié par lecture seulement | Relance 3 de I (facultatif) : test du message |
| CH-29 | Limite du motif de dépréciation | Copie retirée par I (`METHOD_DEPRECATION_REASON_MAX` importé, `37da1eb`) ; l'entrée reste « acceptée » pour les autres copies |

**Relance 3 de I (moment A)** : périmètre = NOUVEAU-R2-1 à R2-4, sur les seuls fichiers attribués à I ; aucune
fonction nouvelle ; contrôle automatique `--chantier I` sans constat bloquant ; revue indépendante : celle-ci, qui a
établi le périmètre.

## Moment C — intégration de la relance 2 du chantier J (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-j-connecteurs` (tête
`89911de` ; commits de la relance 2 `b24a617`, `04c8bb5` et la fiche, fusions `2c9d9ed`, `ec17079`) et les têtes
successives de l'assemblage (`f1d1d46`, `6696b52`, `d0f34e9`). Contrôle automatique `--chantier J` : « aucun
chevauchement trouvé » sur chaque tête, seul constat à examiner `STATUT_CONTRADICTOIRE` (levé par l'intégration) ;
fusion à blanc sans conflit (`faf7e89` : 596 tests, 43 e2e, licences) ; vérifications refaites par la revue sur
`6696b52`+J et `d0f34e9`+J (types, frontières, vitest 601 et 602) ; 21 mutations jetables (15 détectées) ; essais réels
par l'API (aller-retour de fichiers d'autres outils en `;` et `,`, Windows-1252, UTF-8 avec BOM, sans fin de ligne
finale ; encodage ; avertissements ; chemins par un lien ; modification d'une connexion). Périmètre : 7 fichiers,
tous attribués à J ; aucun contrat ni fichier d'un autre modifié. Le complément (`04c8bb5`) est un travail réel : plus
aucune recopie de la règle des correspondances de valeurs ni du contrôle de chemin.

**Verdict : aucun chevauchement trouvé.** Intégration sur la tête courante (`b53dbe7`, vérifiée : `npm run verify`,
605 tests, 43 parcours e2e).

| Constat | Objet | Décision de la coordination |
|---|---|---|
| CH-31 (NOUVEAU-J-1) | Correspondances de valeurs | **Résolu** par l'intégration vérifiée (`columnValueChoices`) ; reste accepté : lecture de cellule par cible (C-J-4) |
| CH-29 (NOUVEAU-J-2), EC-32 | Contrôle de chemin | **Résolu** pour cette partie (aide commune) ; EC-32 fermé |
| NOUVEAU-J2-1 | Ligne nouvelle : l'état initial et les valeurs par défaut sont écrits dans les cellules vides du fichier sans annonce | Relance 3 de J : annoncer par ligne toute valeur écrite vers le fichier, test ; condition de « vérifié » |
| NOUVEAU-J2-2 | Encodage : l'aperçu ignore les valeurs par défaut du noyau ; un fichier ASCII peut passer en Windows-1252 sans annonce | Relance 3 de J : aperçu calculé avec les valeurs réellement écrites, ou refus à l'application si l'encodage diffère de l'annonce ; test ; condition de « vérifié » |
| NOUVEAU-J2-3 | Échec de `restore()` : message « Rien n'a été modifié » inexact, trace incomplète | Relance 3 de J : message exact, trace complète, test de la trace |
| NOUVEAU-J2-4 | Tests absents (titre ambigu, dernière ligne sans fin de ligne, en-têtes) | Relance 3 de J |
| NOUVEAU-J2-5 | Fin de ligne déduite de tout le texte (lignes ajoutées en CRLF dans un fichier LF) | Relance 3 de J : déduite des fins d'enregistrements, test |
| NOUVEAU-J2-6 | Fiche : affirmations inexactes ou périmées | Relance 3 de J |
| NOUVEAU-J2-7 | Formulation de l'encodage, typage des codes d'avertissement gardés, retrait des correspondances non annoncé au changement de type | Relance 3 de J |
| CH-11 | Écriture atomique propre à J | Aide commune poussée (`628b7d7`) : relance 3 de J pour l'adopter |

UC-39 reste « intégré » : « vérifié » après la relance 3 (NOUVEAU-J2-1 et J2-2 levés et intégrés).

**Relance 3 de J (moment A)** : périmètre = NOUVEAU-J2-1 à J2-7 et adoption de `writeFileAtomic` (CH-11), sur les
seuls fichiers attribués à J ; aucune fonction nouvelle ; contrôle automatique `--chantier J` sans constat bloquant ;
revue indépendante : celle-ci, qui a établi le périmètre.

## Moment C — intégration de la relance 3 du chantier I (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-i-extensions` (tête
`e1ed5fe` ; commits `f912453`, `3b9f792` (fusion sans adaptation), `e1ed5fe`) et les têtes `6696b52` puis `df478e5` de
l'assemblage. Contrôle automatique `--chantier I` : « aucun chevauchement trouvé », seul constat à examiner
`STATUT_CONTRADICTOIRE` ; fusion à blanc sans conflit (`c43a4d3` : 593 tests, 43 e2e, licences) ; vitest complet
refait par la revue sur `df478e5`+I (597) ; essais réels par l'API (méthode introuvable ou en brouillon, identifiant
trop long, destination non inscriptible, échec pendant l'écriture ou l'export, modèle à problème, modèle à contenu
actif, création réussie) ; 5 mutations jetables, toutes détectées. Périmètre : 4 fichiers, tous attribués à I ; aucune
détection recopiée (lecture de `documents.inspectFile`) ; aucun symbole exporté nouveau.

**Verdict : aucun chevauchement trouvé.** Intégration sur la tête courante (`22b9997`, vérifiée : `npm run verify`,
608 tests, 43 parcours e2e).

| Constat | Objet | Décision de la coordination |
|---|---|---|
| NOUVEAU-R3-1 | L'identifiant de contribution dérivé (`methode-<clé>-<version>`, 80 caractères au plus) fait refuser le partage d'une méthode à clé longue (clés jusqu'à 120 caractères), avec un message qui ne le dit pas | Décision : un identifiant dérivé ne doit jamais faire refuser une méthode valide ; relance 4 de I : identifiant borné (troncature et empreinte courte), test avec une clé de 120 caractères |
| NOUVEAU-R3-2 | « 2 modèle(s) seraient refusés » pour un seul modèle à la fois actif et à problème | Relance 4 de I : compter les modèles distincts |
| NOUVEAU-R3-3 | Les limites de l'archive (10 Mo par fichier, 50 Mo au total, 20 Mo d'archive, 200 fichiers) ne sont contrôlées qu'à l'inspection : une extension trop grosse est créée puis refusée | Décision (même règle que NOUVEAU-R2-3) : contrôle avant le premier export, refus expliqué ; relance 4 de I, test |
| NOUVEAU-R3-4 | Fiche : ligne « dernière fois : relance 2 » ; test « méthode introuvable » limité à l'absence d'`exported` | Relance 4 de I (le test du brouillon après une méthode publiée est facultatif) |
| NOUVEAU-R3-5, R3-6 | Informations : relecture de l'archive et `extensions.created` hors du bloc tracé ; écriture de l'archive au fil de l'eau (voisine de `writeFileAtomic`, rôle distinct) | Aucune action ; R3-6 inscrit à CH-11 comme voisinage accepté |

**Relance 4 de I (moment A)** : périmètre = NOUVEAU-R3-1 à R3-4, sur les seuls fichiers attribués à I ; aucune
fonction nouvelle ; contrôle automatique `--chantier I` sans constat bloquant ; revue indépendante : celle-ci, qui a
établi le périmètre. Clôture de I proposée si la revue de la relance 4 ne relève plus rien à lui confier.

## Moment C — relance 3 du chantier J (2026-09-27) : partie bloquée, intégration reportée

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-j-connecteurs` (tête
`bd5a589` ; commits `ec70404` (code), `ce413a2` (fusion sans adaptation), `bd5a589` (fiche)) et l'assemblage `cc950eb`.
Contrôle automatique `--chantier J` : « aucun chevauchement trouvé », seul constat `STATUT_CONTRADICTOIRE` ; fusion à
blanc sans conflit (`7aa2d0d` : 614 tests, 43 e2e, licences) ; 20 essais réels par l'API et 14 mutations (11
détectées). NOUVEAU-J2-1 et J2-2 sont levés : l'annonce correspond aux octets écrits, l'encodage annoncé à
l'encodage écrit.

**Verdict : chevauchement à résoudre**, limité à CH-11 (partie J) : l'aide commune `writeFileAtomic` (coordination,
`628b7d7`), conçue pour les fichiers de l'espace, supprimait un fichier de l'utilisateur `<fichier>.part` voisin du
fichier d'échange et levait la lecture seule de la cible. **Défaut de l'aide de la coordination**, corrigé par elle
(`197289b`) : temporaire propre au logiciel (`.project-os-tmp`), aucun fichier de l'utilisateur touché, fichier protégé en
écriture jamais remplacé sans demande explicite ; même correction pour l'export d'un fichier de modèle et du compte
rendu d'import, qui avaient le même défaut. Les tests de J provoquent un échec d'écriture par un dossier `.part` : J
les adapte dans sa relance 4. La relance 3 n'est pas intégrée seule (le commit de code mêle la partie bloquée) : elle
le sera avec la relance 4, au moment C suivant.

| Constat | Objet | Décision de la coordination |
|---|---|---|
| CH-11 (partie J) | Suppression d'un `.part` de l'utilisateur, lecture seule levée | Aide corrigée par COORD (`197289b`) ; relance 4 de J : tests adaptés (dossier `.project-os-tmp`), test « `.part` de l'utilisateur conservé », fichier protégé en écriture refusé avec explication |
| NOUVEAU-J3-1 | Bannière, badge et résumé d'historique disent « rien n'a été modifié » alors que le fichier a été réécrit | Relance 4 de J : textes selon l'issue réelle (fichier réécrit, créé ou intact), test du résumé |
| NOUVEAU-J3-2 | Première synchronisation : référence écrite dans une cellule vide sans annonce explicite | Relance 4 de J ; **condition de « vérifié »** (même règle que NOUVEAU-J2-1) |
| NOUVEAU-J3-3 | Tests absents : phase par défaut, retrait des correspondances tracé | Relance 4 de J |
| NOUVEAU-J3-4 | `fillWrites` (annonce) et `fill` (écriture) : deux copies de la même comparaison ; règle de phase par défaut recopiée | Relance 4 de J : une seule fonction produit la liste des écritures ; règle de phase par défaut inscrite à CH-26 |
| NOUVEAU-J3-5 | Colonne des références ajoutée par-dessus une valeur hors en-tête (lue ensuite comme référence inconnue) | Décision de la coordination : la colonne ajoutée se place après l'enregistrement le plus large, jamais sur une valeur existante ; relance 4 de J, test |

UC-39 reste « intégré » : « vérifié » après l'intégration vérifiée des relances 3 et 4 (CH-11 partie J corrigé et
testé, NOUVEAU-J3-2 levé).

## Moment C — intégration de la relance 4 du chantier I (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-i-extensions` (tête
`7fe88b5` ; commits `d4689ca` (code), `65b70a6` (fusion de `cc950eb` sans adaptation), `7fe88b5` (fiche)) et les
têtes `579ca81` puis `4b33b55` de l'assemblage. Contrôle automatique `--chantier I` : « aucun chevauchement trouvé »,
seul constat à examiner `STATUT_CONTRADICTOIRE` ; fusions à blanc sans conflit (`0df80e8` : 615 tests, 43 e2e,
licences ; `4b33b55` + I : vitest complet refait par la revue) ; essais réels par l'API (clés de 120 caractères, même
préfixe tronqué, collision provoquée de l'empreinte courte, modèle de 11 Mo, modèle à la fois actif et à problème,
deux modèles de même nom, `.part` de l'utilisateur voisin de la destination) ; 12 mutations jetables (8 détectées).
Périmètre : 5 fichiers, tous attribués à I ; `documents.inspectFile` et `sha256` réutilisés ; constantes de limites à
source unique (`src/core/extensions/manifest.ts`).

**Verdict : chevauchement à résoudre**, limité à CH-11 (partie I, NOUVEAU-R4-3) : défaut **antérieur** à la relance 4,
déjà dans l'assemblage (création d'une extension, depuis `4a11373`) : l'archive est écrite dans un temporaire
`<destination>.part`, qui **supprime un fichier `.part` de l'utilisateur** voisin de la destination, et un échec dû à un
dossier `.part` donne un message technique en anglais. La relance 4 ne touche pas ces lignes : **tout son contenu est
intégrable** ; intégration sur la tête courante (`102a63a`, vérifiée : `npm run verify`, 625 tests, 44 parcours e2e ; licences). I n'est pas clos : relance 5
très courte.

| Constat | Objet | Décision de la coordination |
|---|---|---|
| NOUVEAU-R3-1 | Identifiant dérivé borné (troncature et empreinte), stable, valide : fait | Levé ; test à deux clés longues de même préfixe (relance 5) |
| NOUVEAU-R4-4 | Collision de l'empreinte courte : deux méthodes valides refusées (improbable hors clés fabriquées) ; la fiche dit « jamais » | Décision : en cas de doublon, numéroter l'identifiant dérivé dans la limite de longueur (ordre déterministe) : une méthode valide n'est jamais refusée ; test par collision provoquée |
| NOUVEAU-R4-2 (R3-2 partiel) | Refus comptés par nom : deux modèles distincts de même nom comptés pour un | Relance 5 : compter et regrouper par identifiant de modèle (le nom sert à l'affichage) ; test |
| NOUVEAU-R4-1 (R3-3 partiel) | Une extension peut encore être créée puis refusée : taille d'un pack estimée (−10,9 %) et limite des packs (5 Mo) non appliquée avant l'export ; manifeste non compté ; limite de 20 Mo de l'archive contrôlée après l'export | Décision : tailles exactes avant tout export (`serializePack(buildPack(…))`, `METHOD_PACK_MAX_BYTES` importé, manifeste compté) ; la taille compressée de l'archive n'étant connue qu'après compression, son contrôle après l'export est une limite acceptée **à condition** qu'il ait lieu avant que l'archive n'atteigne la destination, dans le bloc qui trace l'échec, sans rien laisser ; tests |
| NOUVEAU-R4-3 (CH-11, partie I) | Temporaire `<destination>.part` : fichier de l'utilisateur supprimé ; message technique en anglais | Relance 5 : temporaire `<destination>.project-os-tmp` (`TEMP_SUFFIX` importé), aucun fichier de l'utilisateur touché, test « `.part` de l'utilisateur conservé », test NOUVEAU-R2-1 adapté (dossier `.project-os-tmp`), message d'échec en français ; CH-11 : mention « voisinage accepté » corrigée |
| NOUVEAU-R4-5 | Tests absents (empreinte de la clé seule, limite des 20 Mo, méthodes hors du contrôle, identifiant de 80 caractères à la lecture du manifeste) | Relance 5 : quatre tests |
| NOUVEAU-R3-4, NOUVEAU-R4-6 | Fiche : accusé et section faits ; deux phrases à nuancer (« par modèle distinct », « jamais ») | Relance 5 |
| EC-33 (contrôle ciblé R-16 du propriétaire) | Création d'une extension : « Anonymiser « modèle » » et « modèles anonymisés » pour un simple retrait des métadonnées ; installation : modèle ajouté à la bibliothèque sans invitation à relire son contenu | Relance 5 : « Retirer les métadonnées identifiantes de « modèle » », avertissement de relecture du contenu visible (texte, noms, logos, images) avant partage, même invitation à l'installation d'un modèle dans la bibliothèque ; test |

C-I-6, C-I-7, C-I-10, CH-29 et EC-31 ne demandent rien à I.

## Moment C — intégration des relances 3 et 4 du chantier J (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-j-connecteurs` (tête
`450ef94` ; relance 3 : `ec70404`, `ce413a2`, `bd5a589` ; relance 4 : `db8d5ab`, `c080d54`, `2c5be2b`, `450ef94` ; fusions
sans adaptation) et les têtes `4b33b55`, `c61bdac` puis `09fa98d` de l'assemblage. Contrôle automatique `--chantier J` :
« aucun chevauchement trouvé », seul constat à examiner `STATUT_CONTRADICTOIRE` ; fusions à blanc sans conflit
(`b54fd55` : 622 tests, 43 e2e, licences ; `c61bdac` + J refaite par la revue : 637 tests, 44 e2e, licences) ;
13 essais réels par l'API (référence écrite dans une cellule vide, fichier protégé en écriture, `.part` de
l'utilisateur voisin, échec provoqué par un dossier `.project-os-tmp`, fichier réécrit puis fichier créé,
ligne plus large que l'en-tête, changement de type, phase et valeur par défaut, encodage) ; 16 mutations utiles,
13 détectées. Périmètre : 13 fichiers, tous attribués à J ; seul chemin d'écriture : `writeFileAtomic`.

**Verdict : aucun chevauchement trouvé.** CH-11 (partie J) corrigé et testé ; NOUVEAU-J3-2 levé (l'annonce
correspond aux octets écrits) ; NOUVEAU-J2-1 et J2-2 toujours levés ; NOUVEAU-J3-1, J3-3, J3-4 et J3-5 traités.
Intégration sur la tête courante (`bd59c1a`, vérifiée : `npm run verify`, 648 tests, 45 parcours e2e ; licences). **UC-39 « vérifié » (Linux)** ; Windows non vérifié.
**Clôture de J** : plus rien de bloquant à lui confier.

| Constat | Objet | Décision de la coordination |
|---|---|---|
| CH-11 (partie J) | Écriture du fichier d'échange par `writeFileAtomic` corrigée ; `.part` de l'utilisateur conservé ; fichier protégé refusé | **Résolu** pour la partie J (intégration vérifiée) |
| Contrat `connectors.*` | `ConnectorFileOutcome`, champ `fileOutcome` (issue réelle d'un échec) | Additif, inscrit au journal des contrats ; limite : une trace antérieure à la relance 3 dont la restauration avait échoué se relit « intact » |
| NOUVEAU-J4-1 | « Fichier créé » : formulation exacte à l'essai, sans test | Accepté sur la preuve de l'essai ; test repris par la coordination avec les suites de l'aide commune |
| NOUVEAU-J4-2 | Aide commune : si le temporaire est un dossier, le nettoyage lève une erreur brute et le message d'échec est perdu | Coordination : nettoyage protégé, test |
| NOUVEAU-J4-3 | Aide commune : un fichier remplacé perd ses droits (0600 → 0644) ; défaut antérieur aux relances | Décision de la coordination : le fichier remplacé garde les droits de la cible ; test |
| NOUVEAU-J4-4 | `tests/unit/files.test.ts` : deux assertions visent encore `<cible>.part` | Coordination : viser `<cible>` + `TEMP_SUFFIX` |
| NOUVEAU-J4-5 | Fiche : un nom de test cité inexact, une coquille | Annotation de la coordination (fiche close) |
| NOUVEAU-J4-6, J4-8 | Garde d'encodage non provoquée par un test ; libellé du refus d'un fichier protégé | Information, aucune action |
| NOUVEAU-J4-7 | Colonne des références placée après l'enregistrement le plus large : l'en-tête reçoit une cellule vide (relue « Colonne 3 ») ; une valeur hors colonne, en erreur à la première synchronisation, est ensuite proposée à la création sur décision humaine | Effet confirmé par la coordination : rien n'est écrasé, l'humain décide |
| CH-26, CH-29, CH-31 | Partages acceptés, non touchés | Aucune action pour J ; EC-30 et CH-31 restent à la coordination |

## Moment C — intégration de la relance 5 du chantier I (2026-09-27)

Revue en lecture seule par un agent distinct de la coordination, sur la branche `claude/chantier-i-extensions` (tête
`f637b6d` ; commits `3898b85` (code), `d139862` (fusion de l'assemblage sans adaptation, vérifiée par
`git diff-tree --cc`), `f637b6d` (fiche)) et la tête `b4dfb44` de l'assemblage. Contrôle automatique `--chantier I` :
« aucun chevauchement trouvé », seul constat à examiner `STATUT_CONTRADICTOIRE` (attendu avant l'intégration) ;
contrôle global : seul CH-08, connu (décision R-12 du propriétaire, sans lien avec I) ; fusion à blanc sans conflit
(`fac5c80` : 664 tests, 45 e2e, licences ; `git merge-tree` : même arbre) ; dix essais réels par l'API (`.part` de
l'utilisateur voisin de la destination, destination protégée existante ou apparue pendant l'export, dossier
`.project-os-tmp` à la destination, pack de 5 Mo pile et de 5 Mo + 1 octet, archive trop grosse, collision réelle de
l'empreinte courte, deux modèles distincts de même nom, retrait des métadonnées) ; 17 mutations jetables, 13 détectées.
Périmètre : 9 fichiers, tous attribués à I ; écriture par l'aide commune `writeFileAtomic` (l'archive est composée dans
le dossier temporaire du système) ; limites, taille des packs, empreintes et inspection des modèles repris des sources
communes, jamais recopiés ; contrat `extensions.ts` : commentaires seulement.

**Verdict : aucun chevauchement trouvé.** CH-11 (partie I) corrigé et testé ; NOUVEAU-R4-1 à R4-6 traités ; EC-33
(partie extensions : dialogue de création, résumé, plan d'installation) fait. Intégration sur la tête courante
(`c10a1df`, après EC-25 `d451ddf` ; vérifiée : `npm run verify`, 669 tests, 46 parcours e2e ; licences). **Clôture de
I** : plus rien de bloquant à lui confier ; les suites sont reprises par la coordination, qui maintient désormais les
fichiers du module (comme pour J). Non vérifié par la revue : Windows (attribut lecture seule, noms longs), refus
`EACCES` du dossier de destination (impossible à provoquer en administrateur).

| Constat | Objet | Décision de la coordination |
|---|---|---|
| CH-11 (partie I, NOUVEAU-R4-3) | Archive composée dans le dossier temporaire du système puis écrite par `writeFileAtomic` ; `.part` de l'utilisateur conservé ; message d'échec en français | **Résolu** pour la partie I (intégration vérifiée) |
| NOUVEAU-R5-1 | Sur l'assemblage (aide commune `dd5ecac`), la cause technique d'un échec d'écriture n'est plus gardée dans la trace `extensions.create_failed` | Coordination : trace complétée par le détail de l'erreur déjà expliquée ; test |
| NOUVEAU-R5-2 | Quatre mutations non détectées : estimation de la taille d'un pack, manifeste non compté, identifiants non rendus uniques, second contrôle d'existence retiré | Coordination : tests « pack de 5 Mo pile accepté, un octet de plus refusé avant tout export », « collision réelle de l'empreinte courte par l'API », « fichier apparu à la destination pendant l'export » (trois mutations désormais détectées) ; manifeste non compté : non testé (quelques kilo-octets sur une limite totale de 50 Mo), limite acceptée |
| NOUVEAU-R5-3 | Tests : littéral `.project-os-tmp` au lieu de `TEMP_SUFFIX` | Coordination : `TEMP_SUFFIX` importé |
| NOUVEAU-R5-4 | Import `renameSync` inutilisé | Coordination : retiré |
| NOUVEAU-R5-5 | Aide commune : un nom de destination de 241 à 250 caractères échoue (nom du temporaire trop long) ; message correct, rien laissé | Limite consignée de l'aide (`CONTRACTS.md`) |
| Fenêtre de concurrence | Un fichier modifiable apparu entre le second contrôle d'existence et le renommage serait remplacé (lecture du code, non provoqué) | Limite acceptée (fenêtre de quelques microsecondes, fichier choisi par l'utilisateur) |
| NOUVEAU-R5-6, R5-7 | Numérotation d'un identifiant en doublon selon l'ordre de sélection (mise à jour non affectée) ; deux lignes de refus indiscernables pour deux modèles homonymes | Information ; R5-7 facultatif, non retenu pour cette vague |
| Fiche I | Deux affirmations excessives (« détail technique dans l'événement » ; « rien n'a été créé » pour tout échec, alors qu'un échec de `studio.exportPack` garde son propre message) ; textes de mission « anonymisation proposée » | Annotation de la coordination à la clôture (fiche close) |
| EC-33 | Partie extensions faite ; reste l'aide facultative à la relecture (textes hors emplacements et images listés avant partage) | EC-33 reste ouvert pour cette seule aide, à la coordination |

C-I-6, C-I-7, C-I-10, CH-29 et EC-31 ne demandent rien à I ; R-17 reste une décision du propriétaire.

Suites faites par la coordination après la clôture (LIV-20260927-0838-I-CLOTURE) : NOUVEAU-R5-1 (cause technique de
l'échec gardée dans la trace, test), R5-2 (trois tests ; les mutations « estimation de la taille », « identifiants non
rendus uniques » et « second contrôle d'existence retiré » sont désormais détectées, essai par mutation jetable), R5-3,
R5-4 ; R5-5 consigné dans `CONTRACTS.md`.

Suites de C-I-10 et CH-29 faites par la coordination après la clôture de I et de J : règle unique de chemin sûr d'une
entrée d'archive (`src/core/domain/archive-paths.ts`) adoptée par les sauvegardes et les extensions, qui refuse
désormais aussi un segment terminé par un point ou une espace et les noms de périphériques réservés de Windows
(`CON`, `NUL`, `COM1`…, avec ou sans extension) ; entrée « dossier » d'une extension contrôlée comme les fichiers ;
taille d'une extension recontrôlée sur les octets lus (le fichier a pu grandir depuis son examen ; défensif, non
provoqué par un test) ; `requireAbsolute`, `errorMessages` et les libellés du statut d'une version de méthode en un
seul exemplaire. Reste consigné en limite : les dossiers temporaires d'une inspection ou d'une création interrompue
brutalement ne sont pas nettoyés au démarrage (dossier temporaire du système).

Révision (même jour, revue indépendante des tranches de la coordination, NOUVEAU-C-1) : le refus des noms réservés de
Windows à la création et à la restauration rendait des sauvegardes antérieures non restaurables et faisait refuser la
sauvegarde d'un espace dont l'import avait gardé un tel nom. Le refus ne s'applique plus qu'à la restauration sous
Windows ; les fichiers écrits par le logiciel portent un nom portable. Détail :
`docs/chantiers/controle/revue-2026-09-27-coordination.md`.
