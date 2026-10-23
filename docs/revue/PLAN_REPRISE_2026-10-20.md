# Plan de reprise après la revue du 2026-10-20

Statut : **proposition de la coordination** [P], à valider par le propriétaire avant toute relance (la pause générale tient).
Sources : `REVUE_2026-10-20.md` (décisions REV-*), préparations voisines (verdicts), `docs/DECISIONS.md` (section « Revue
complète du propriétaire »), notes de reprise des cinq branches, registre `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`.
Intégrées ce soir à la branche de coordination [V, journal git] : `sd-T3a-f` (`fdb6bc69`), `uc08-E2-b` et `uc08-FRR`
(`45794a5f`), `SEC-1` (`e4b4f8d8`). Aucun essai rejoué pour ce plan.

Règle commune : avant toute tranche, contrôle des chevauchements (`controle/PROCEDURE.md`), un seul responsable par fichier
partagé, une tranche à la fois sur `src/core/access/catalog.ts` et `src/backend/modules/access/service.ts`.

## (a) Priorité 1 — fuites prouvées

| Fuite [vérifié dans la préparation] | Décision | Fichiers en cause (relevés) | Session proposée |
|---|---|---|---|
| Régénérer un document reprend ce que le compte ne voit pas | REV-DR-8, REV-DO-3 (a) | `documents/service.ts` (génération) | UC08 (tranche REGEN, passage C-3 de `documents/service.ts` cédé par SD) |
| Journal de l'espace non filtré (Rémi lit budget ancien/nouveau) | REV-IA-3 | `backup/audit.ts`, `backup/index.ts`, `access/service.ts` (`filterResult`) | SEC (C-3 sur `backup/audit.ts` ; passage dans la file d'`access/service.ts` après UC08 LIRE) |
| Accepter une proposition sans le droit de créer l'action | REV-RE-1, REV-DR-8 | `meetings/service.ts` | UC08 (zone réunions) |
| Totaux du portefeuille contradictoires pour qui ne voit pas tout | REV-PI-2 | `portfolio/**` | SEC |
| Import d'un dossier par un Contributeur : documents créés sans trace du lot | REV-DR-11, REV-DO-3 (c) | `imports/**`, `DocumentsImport.tsx` ; `documents.importFile` (SD) | SEC (demande à SD pour `documents/**`) |
| PC partagé : modification d'Olga enregistrée au nom de Bruno | REV-DO-3 (d), REV-DR-12 (b) | `documents/service.ts` (`pathToOpen`, `syncExternal`) | SD |
| Serveur commun accepte une écriture sur un objet que le jeton ne voit pas | REV-DR-7, REV-DR-8 | `sync-server/authority.ts` | SD (chiffrage d'abord, puis construction) |

## (b) Chantiers nouveaux nés de la revue

1. **Grille simple et mode personnalisation** (REV-DR-3, 4, 10, 11 ; REV-RE-2 ligne « Enregistrer et transcrire » ; REV-PI-1
   « Valider » sur Phases ; REV-DE-3 (b) « Créer un projet » ; REV-ST-2 ; REV-DO-1 ; REV-IA-5 (c)) : neuf modèles modifiables.
   **Contrat d'abord** : la coordination stabilise le format de la grille (`catalog.ts`, `presets.ts`) avant toute tranche dépendante.
2. **Serveur commun qui vérifie tout** et écriture depuis son propre PC (REV-DR-6, 7, 9) : chiffrage avant construction.
3. **Équipe** : choix du poste du serveur et hébergements (REV-EQ-2, 3), plusieurs PC par personne (REV-EQ-4), certificat et
   refus en récupération (REV-EQ-5 d, e) ; coédition par connecteur seul (REV-EQ-1, T13 réécrite, T13s retirée).
4. **Méthodes complètes inspirées d'ITIL, PRINCE2, agile, Scrum** (+ Kanban, cycle en V, PMBOK) avec actions, décisions,
   réunions, documents, risques, budget, charge (REV-PI-4) ; avis sur les noms et licences avant construction.
5. **Sauvegarde programmée, export au choix** (REV-DE-1, 2, 3 a, d, e).
6. **Studio** : changement vers une copie de méthode, droits par défaut, bloc a à g (REV-ST-1 à 3).
7. **Pilotage** : champ personne (comptes + libre), boutons absents, « Mon travail », référence de constat (REV-PI-3, 5).
8. **Compte rendu en Word ou PDF avec un modèle** (REV-RE-4).
9. **Assistants simplifiés en v1**, réglage commun ou par PC (REV-IA-1, 4) ; extensions à code désactivées sous Windows et
   macOS (REV-IA-5 a).

## (c) Attribution proposée

| Session | Zone (registre) | Reçoit |
|---|---|---|
| CF connecteurs | `connectors/**` | REV-DR-11 et UC08-RO-IMPORT côté connecteurs, REV-IA-5 (b), REV-DR-12 (f) |
| SD synchronisation | `sync/**`, `sync-server/**`, `documents/**` | fuites PC partagé et serveur ; chantiers (b) 2 et 3 ; REV-DO-3 (d à g) |
| UC08 visibilité et droits | `access/service.ts`, `core/**`, `meetings/**`, `recordings/**` (files) | fuites régénération et acceptation ; chantier (b) 1 (construction, contrat par COORD) ; REV-RE-2, REV-RE-5 ; UC08-E1-LIRE |
| AP assistants | `providers/**` | chantier (b) 9 côté IA ; alignement avec UC08 sur l'extraction (Q-RO-IA reportée en v1) |
| SEC fuites | `extensions/**`, `portfolio/**`, `imports/**` | fuites Journal, portefeuille, import sans trace ; extensions à code (REV-IA-5 a) ; SEC-3/SEC-4 refaits par domaine |
| **STU** (nouvelle) Studio et méthodes | `src/core/studio/**`, packs de méthodes, `features/studio/**` (à inscrire) | chantiers (b) 4 et 6 |
| **SAV** (nouvelle) Sauvegarde et export | `backup/**` sauf `audit.ts` (SEC le temps de la fuite) | chantier (b) 5 |
| **PIL** (nouvelle) Pilotage et comptes rendus | écrans du pilotage, génération du compte rendu (passage C-3 sur `documents/**` avec SD) | chantiers (b) 7 et 8 |

Variante si le propriétaire ne veut pas de nouvelle session : STU et PIL à la coordination, une tranche à la fois ; SAV à SEC
après ses fuites.

## (d) Ordre de reprise par session

Commun : fusionner `origin/claude/cool-curie-c6snmd` (avec les intégrations de ce soir et ce plan), lire la section
« Revue complète » de `DECISIONS.md`, reporter les REV-* dans la fiche.

- **SEC** (sans travail en pause ; SEC-1 intégrée) : 1. totaux du portefeuille ; 2. import sans trace ; 3. Journal de l'espace ;
  4. extensions à code ; 5. SEC-3/SEC-4 par domaine, après le contrat de la grille.
- **UC08** : 1. noter E2-b et FRR « intégré » (§9) ; 2. finir l'application de UC08-E1-LIRE (sonde `sonde-E1-access-service.patch`) ;
  3. réviser la fiche pour la grille (D-UC08-ACC, Q-VIS, D-UC08-2, Q-PART remplacées) : le tour 3 était le dernier permis, un
  tour de plus demande l'accord du propriétaire ; 4. REGEN et acceptation des propositions (fuites) ; 5. RO-1s, LIRE, puis la grille.
- **SD** : 1. fiche v18.1 (majeur et 6 mineurs, Q-SD-20 à 23, REV-EQ-1 à 5, fuites PC partagé et serveur) ; 2. livrer `sd-T1c`
  (débloquée : `sd-T3a-f` est intégrée) après relecture ; 3. chiffrage REV-DR-6, 7, 9 ; 4. fuite PC partagé ; 5. serveur qui vérifie.
- **AP** : 1. relecture hostile d'`ap-T0p` ; 2. livraison ; 3. fiche v14 simplifiée (REV-IA-1, 4, 5 c ; extraction reportée) ;
  4. `ap-T3` (débloquée : `uc08-E2-b` intégrée).
- **CF** : 1. relecture hostile de la reprise 3 de CF1a (ne pas appliquer le `.patch` du défaut injecté) ; 2. livraison CF1a ;
  3. messages de coordination et REV-DR-11 dans la fiche ; 4. CF-V.
- **STU, SAV, PIL** : fiche d'abord, relue, après le contrat de la grille ; STU attend l'avis sur ITIL/PRINCE2.

## (e) Ce qui attend le propriétaire

1. Décider la reprise (fin de la pause) et valider ce plan, dont les trois sessions nouvelles ou leur variante.
2. Confirmer les lectures de la coordination « à confirmer en fin de revue » (REV-DR-1 à 4, REV-EQ, REV-IA-1, REV-PI-4).
3. Accord pour un tour de relecture de plus sur la fiche UC08 révisée.
4. Valider les chiffrages de REV-DR-6, 7 et 9 avant construction.
5. Avis juridique sur l'usage des noms ITIL et PRINCE2 (marques déposées) ; sens de « rattacher » dans SEC-4.
6. Régulariser le paiement GitHub (recette Windows) ; licence Office : attendre (REV-DO-2) ; matériel pour l'essai à deux PC.
7. Essai réel de l'IA : clé d'API créée par vous ou moteur local (REV-IA-2, reporté) ; validation DPO avant partage
   d'enregistrements réels (REV-RE-5 d).
