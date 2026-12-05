# Chantiers parallèles

> **Reprise (état au 2026-10-28)** : l'arrêt général décrit plus bas a été levé depuis (le propriétaire a demandé de continuer le travail, puis a redéfini l'application le 2026-10-28 : `docs/DECISIONS.md` D-59). La vague 47 (D-60) a lancé puis clos, avec preuve d'intégration sur Linux, dix-sept chantiers ; l'état courant est dans `TABLEAU_DE_BORD.md` (le paragraphe « Mise à jour » le plus récent fait foi) et le registre `controle/REGISTRE_RESPONSABILITES.md`. Fiches de la vague 47 : `F0-CONC-PARTAGE`, `A1-MENU-SIMPLE`, `A2-METHODES-DOCUMENT`, `A4-CORBEILLE-RAPPELS`, `B1-VISIONNEUSE-DOCUMENTS`, `B2-MODELES-CHAMPS`, `B3-REPRISE-DONNEES`, `C1-COMPTE-RENDU-CHOIX`, `C2-TRANSCRIPTION-CHEMIN-COURT`, `D1A-KANBAN-ORDRE`, `D1B-KANBAN-COLONNES`, `D2A-KANBAN-ETIQUETTES-FILTRES`, `D2B-KANBAN-COMMENTAIRES-PIECES`, `E1-METHODE-GUIDEE`, `SEC-REPLAY-IDENTIFIANTS`, `SEC-REPLAY-NOYAU`, `SEC-OUVERTURE-PROGRAMMES`, puis les corrections de l'audit croisé `CORR-AUDIT-47-DONNEES-SECURITE` et `CORR-AUDIT-47-KANBAN-ASSISTANT`.

> **ARRÊT GÉNÉRAL du 2026-10-25 (vers 08:00Z)**, demandé par le propriétaire, mot pour mot : « Stop tout les chantier j'aurai pas les
> moyens de finir l'applicztion ». Les 8 sessions (CF, SD, UC08, AP, SEC, STU, SAV, PIL) ont reçu l'ordre de commiter leur travail en
> cours (« PAUSE (non livré) »), d'écrire une note de reprise en tête de leur fiche, de pousser et de s'arrêter. Les points de
> coordination programmés sont supprimés. Dernier assemblage vérifié : `8df60d85` (suite complète 6 268 passés, échecs
> d'environnement connus seulement). Rien n'est perdu : chaque branche de chantier garde son travail ; reprise possible à tout moment.


> **PAUSE LEVÉE le 2026-10-23 (décision du propriétaire)** : plan de reprise validé (`docs/revue/PLAN_REPRISE_2026-10-20.md`), trois sessions nouvelles STU, SAV et PIL, un tour de relecture de plus pour la fiche UC08. Les avis ci-dessous sont historiques.
>
> **PAUSE GÉNÉRALE (décision du propriétaire, 2026-10-20 vers 16:30Z).** Tous les chantiers et sessions de domaine
> (CF, SD, UC08, AP, SEC) sont arrêtés après sauvegarde de leur travail sur leur branche (commits « PAUSE (non livré) » et
> note « Reprise après la pause du 2026-10-20 » dans chaque fiche). Ne relancer aucune session, n'intégrer aucune
> livraison et ne lancer aucune tranche avant la reprise décidée par le propriétaire.
>
> Sauvegardes vérifiées par la coordination le 2026-10-20 à 17:05Z (branche poussée, session à l'arrêt, aucun agent actif) :
>
> | Session | Branche | Tête poussée | Note de reprise | Livré, non intégré | En cours (PAUSE, non livré) |
> |---|---|---|---|---|---|
> | CF | `claude/chantier-cf-connecteurs` | `31998413` | `docs/conception/propositions-2026-10-17/pause-2026-10-20/REPRISE.md` (branche CF) | — | CF1a, reprise 3 non relue (`3742db53`) ; défaut injecté d'un agent gardé en `.patch`, à ne pas appliquer |
> | SD | `claude/chantier-sd-documents` | `598cd81c` | même chemin (branche SD) | sd-T3a-f (`3fc1dfe`, `c76c0dd`), relecture approuvée | sd-T1c à moitié (`b7298bdc`, `2bed4326`) ; fiche v18 refusée, v18.1 à écrire ; décisions Q-SD-20 à Q-SD-23 sur la branche |
> | UC08 | `claude/chantier-uc08-visibilite` | `b6831e59` | même chemin (branche UC08) | uc08-E2-b (`5be81fe9`), uc08-FRR (`93c63c87`), relectures approuvées | fiche v17 tour 3 (`b85c3639`) ; décisions UC08-DESIGNE-LIT et UC08-E1-LIRE sur la branche |
> | AP | `claude/chantier-ap-assistants` | `d49f907a` | en tête de la fiche `assistants-projet-admin.md` (branche AP) | — | ap-T0p construite, non relue (`f8ea7d5d`) |
> | SEC | `claude/chantier-sec-fuites-modules` | `53cce43a` | en tête de `docs/chantiers/SEC-fuites-modules.md` (branche SEC) | — | SEC-1 (`53cce43a`) |
>
> Coordination : réparation des tables coupées du registre arrêtée avant toute modification
> (`docs/chantiers/controle/notes/2026-10-20-reparation-tables/`).

Coordination : session Claude Code de la branche `claude/cool-curie-c6snmd` (responsable des contrats, de
l'intégration et de `docs/STATUS.md`). Chaque chantier travaille dans sa propre session Cloud, sur sa branche,
dans ses fichiers, et consigne son avancement dans sa fiche : **c'est l'état de reprise si une session s'arrête**.
Depuis le 2026-10-20 (choix du propriétaire), les quatre domaines issus des fiches de conception du 2026-10-17 ont chacun leur
session (CF, SD, UC08, AP), qui pose elle-même ses questions au propriétaire ; la coordination ne fait plus qu'inscrire, intégrer et vérifier.

**Modèle et effort par tâche** (consigne du propriétaire, 2026-10-20 ; reprend son choix « Réparti ») — chaque agent ou tâche reçoit
le modèle et l'effort de sa catégorie, jamais un réglage unique pour tout :

| Tâche | Modèle | Effort |
|---|---|---|
| Conception ou révision d'une fiche, arbitrage d'architecture, préparation d'une question au propriétaire | Opus 5.5 | xhigh |
| Relecture hostile (fiche, code, document), revue de contrat, vérification de sécurité | Opus 5.5 | xhigh |
| Construction d'une tranche de code, reprise après relecture, finitions d'essais | Opus 5.5 | high |
| Sonde ciblée, reproduction d'un défaut, comparaison de sorties d'essais | Opus 5.5 | medium |
| Documentation pure (guide, note, registre, inventaire), recherche et collecte de sources web | Sonnet 5.5 | medium |
| Tâche mécanique sans jugement (copie ou application de patchs, extraction de résultats, mise en forme, relevé de lignes) | Sonnet 5.5 | low |

Une tâche qui touche la sécurité ou l'accès aux données monte d'un cran (au moins Opus 5.5, high) ; une tâche purement mécanique ne
justifie jamais Opus xhigh.

| Chantier | Fiche | Branche | Session Cloud | UC | État |
|---|---|---|---|---|---|
| A — Résilience de l'espace | [A-resilience.md](A-resilience.md) | `claude/chantier-a-resilience` | `session_01TRU6Auo2sqLsqeBwzjPvMs` | UC-03, UC-37 | **intégré** le 2026-09-26 (`5a22350`) ; relance (`dada806`) intégrée le 2026-09-27 (`61a746a`) |
| B — Studio de méthodes | [B-studio.md](B-studio.md) | `claude/chantier-b-studio` | `session_01Vy4z2Z4rU1sTStPciyf4ob` | UC-07, 08 (vues), 09 (déclaratif), 10, 11 (formules), 12, 13 | **intégré** le 2026-09-26 (`d8c6f53`, reprise `447cba7`) ; **clos** : la suite du Studio relève du chantier G |
| C — Réunions et décisions | [C-reunions.md](C-reunions.md) | `claude/chantier-c-reunions` | `session_01RvMVEwFUVduyiTEzc4UHSM` | UC-29, 30, 32, 33, 34, 35 | **intégré** le 2026-09-26 (`b1b3361`) ; relance (`d339477`) intégrée le 2026-09-27 (`14f2408`) |
| D — Documents | [D-documents.md](D-documents.md) | `claude/chantier-d-documents` | `session_01VDbuTkErgLeV7o2RYRo7GQ` | UC-23 à UC-28 | **intégré** le 2026-09-26 (fusion de `5d048bb`) ; relances intégrées le 2026-09-27 (fusions de `162ce8c` et `4633a51`) ; fichiers du module Documents repris par le chantier L au moment A du 2026-09-28 |
| E — Risques et budget | [E-risques-budget.md](E-risques-budget.md) | `claude/chantier-e-risques-budget` | `session_01SPjCdKvM9NuAHk4y9qwkM8` | UC-17, UC-18 | **intégré** le 2026-09-26 (fusion de `e1981ed`) ; relance 2 (`9b3c804`) intégrée le 2026-09-27 (`e64cd5b`) |
| F — Portefeuille | [F-portefeuille.md](F-portefeuille.md) | `claude/chantier-f-portefeuille` | `session_0174ajFbPeCozgKbKr8p3Zgm` | UC-21 | **intégré** le 2026-09-26 (fusion de `1db69d6`) ; relance (`27ee8a4`) intégrée le 2026-09-27 (`2715b19`, conflit résolu) |
| G — Studio 2 | [G-studio-2.md](G-studio-2.md) | `claude/chantier-g-studio-2` | `session_01EH1Lst7xDfpzM5mu6YJLm1` | UC-08 (formulaires), UC-11 (formules), UC-13, E-3, D-3 ; maintenance du Studio v1 | **actif** (mission 2, EC-39, lancée le 2026-09-29, LIV-20260929-0830-G ; **intégrée** `66c9be8` au moment C du 2026-09-29, sous réserves ; relance 1) ; mission 1 **intégrée** le 2026-09-27 (fusion de `c28c9ca`, `89561c8`) puis close : fichiers du Studio repris par la coordination (CTRL-10) ; **mission 2 (EC-39, packs autonomes) prévue** au moment A du 2026-09-29 (`controle/revue-2026-09-29-moment-A-missions3.md`, version 2.1 ; lancement autorisé, R-33) |
| H — Import | [H-import.md](H-import.md) | `claude/chantier-h-import` | `session_01X5Y37pc8Cgf8nDRpad6wmc` | UC-06 | **intégré** le 2026-09-27 (fusions jusqu'à `9ca0b14`) ; clos pour cette vague |
| I — Extensions déclaratives | [I-extensions.md](I-extensions.md) | `claude/chantier-i-extensions` | `session_01ANMFnwm1563gqy1ZdHoxgW` | UC-38 | **intégré** le 2026-09-27 (`4a6f383`, tête `bf6503f`) après le moment C (revue : chevauchement limité à C-I-1, corrigé par la coordination) ; relance 1 (constats C-I-2 à C-I-13, contenu actif bloquant à l'inspection ; tête `eb66349`) intégrée le 2026-09-27 (`cf3d9bd`) après un second moment C (revue : aucun chevauchement) ; relance 2 (remarques codées, constats conservés à l'installation, création : `forArchive` et refus du contenu actif ; tête `8194e30`) intégrée le 2026-09-27 (`c339c56`) après un troisième moment C (revue : aucun chevauchement) ; relance 3 (création contrôlée avant tout export, échecs tracés, modèles à problèmes refusés ; tête `e1ed5fe`) intégrée le 2026-09-27 (`22b9997`) après un quatrième moment C (revue : aucun chevauchement) ; relance 4 (identifiant de contribution borné, limites de l'archive avant création, refus comptés ; tête `7fe88b5`) intégrée le 2026-09-27 (`102a63a`) après un cinquième moment C (revue : chevauchement limité à CH-11 partie I, défaut antérieur à la relance 4) ; relance 5 (écriture par l'aide commune, taille exacte des packs, identifiants uniques, refus par modèle, retrait des métadonnées nommé comme tel ; tête `f637b6d`) intégrée le 2026-09-27 (`c10a1df`) après un sixième moment C (revue : aucun chevauchement ; CH-11 partie I résolu) ; **clos** pour cette vague le 2026-09-27 à 08:38Z (LIV-20260927-0838-I-CLOTURE ; fichiers des extensions maintenus par la coordination, puis repris par le chantier N au moment A du 2026-09-28) ; demandes I-1 à I-4 traitées |
| J — Connecteurs | [J-connecteurs.md](J-connecteurs.md) | `claude/chantier-j-connecteurs` | `session_01TmewG1KrtoHLBsLMRLpV79` | UC-39 | **intégré** le 2026-09-27 (`1457325`, tête `5eeaee8`) après le moment C (revue : chevauchement limité à C-J-1, corrigé par la coordination) ; relance 1 (C-J-5 à C-J-11 ; tête `cbaa3c7`) intégrée le 2026-09-27 (`0d3f791`) après un second moment C (revue : chevauchement limité au calcul des correspondances de valeurs, NOUVEAU-J-1, accepté comme dette par la coordination, CH-31) ; relance 2 (encodage sûr, correspondances et avertissements par les règles communes, texte brut des enregistrements, chemin réel ; tête `89911de`) intégrée le 2026-09-27 (`b53dbe7`) après un troisième moment C (revue : aucun chevauchement) ; relance 3 (NOUVEAU-J2-1 à J2-7, écriture atomique commune ; tête `bd5a589`) revue au moment C (NOUVEAU-J2-1 et J2-2 levés ; partie CH-11 bloquée par un défaut de l'aide commune, corrigé par la coordination, `197289b`) : intégration reportée à la relance 4 ; relance 4 (CH-11 partie J, NOUVEAU-J3-1 à J3-5 ; tête `450ef94`) intégrée avec la relance 3 le 2026-09-27 (`bd59c1a`) après un cinquième moment C (revue : aucun chevauchement) ; **UC-39 vérifié (Linux)** ; **clos** pour cette vague le 2026-09-27 à 07:45Z (LIV-20260927-0745-J-CLOTURE ; fichiers des connecteurs maintenus par la coordination, puis repris par le chantier M au moment A du 2026-09-28) ; demandes J-1 à J-4 répondues |
| CTRL — Contrôle des chevauchements | [controle/FICHE.md](controle/FICHE.md) | `claude/youthful-brown-6f5hvz` | `session_01BSSctPtZnNSbC9rsWRW8X1` | transversal (aucun UC) : registre des responsabilités, procédure, contrôle automatique | **intégré** le 2026-09-27 (fusion de `a8ed693`, `11e8e3a`) ; clos ; registre et procédure adoptés par la coordination, qui tient le registre |
| K — Collaboration | [K-collaboration.md](K-collaboration.md) | `claude/chantier-k-collaboration` | `session_01TsxmU9TyRUTBy3aQdZaDYk` | UC-36 ; UC-42 (décisions techniques) ; mission 4 (R-48) : UC-42, UC-29 à UC-33, UC-21 | **actif**, lancé le 2026-09-28 à 07:47:47Z (LIV-20260928-0746-K) (moment A du 2026-09-28 : lots C1, C2) ; **mission 1 intégrée** le 2026-09-28 (`3af58a1`) après le moment C (revue : rien de bloquant chez K ; élévation de privilèges à corriger) ; relance 1 : LIV-20260928-0915-K ; **relances 1 à 3 intégrées** le 2026-09-28 (`4c7b629`) ; mission 2 : relances 1 à 6 et complément de clôture intégrés (`6b24e9e`) ; **mission 2 close le 2026-09-29** (avis de clôture favorable de la revue ; décision du propriétaire R-32, limitée au périmètre de la mission : ni validation finale du chantier, ni validation des cas d'usage, ni diffusion) ; **mission 3 prévue** au moment A du 2026-09-29 (`controle/revue-2026-09-29-moment-A-missions3.md`, version 2.1 ; lancement autorisé, R-33) ; **mission 3 lancée partiellement le 2026-09-29** (LIV-20260929-0850-K : point 5, point 6, ADR préparatoire) ; points 1 à 4 après P3-1 et P3-2 et leur revue ; **mission 4 (R-48, construction)** : moment A du 2026-10-06 (`../coordination/reponses/REP-20261006-1400-K-R48.md` ; module des réunions confié à K, CH-49), lancement après la relecture indépendante |
| L — Formats | [L-formats.md](L-formats.md) | `claude/chantier-l-formats` | `session_01WV9zLd5KwnconcqgEiE3gR` | UC-23 à UC-28 (formats) ; UC-40 (formats documentaires) ; UC-06 (provenance de `documents.importFile`) | **actif**, lancé le 2026-09-28 à 07:47:59Z (LIV-20260928-0746-L) (moment A du 2026-09-28 : FMT-0, FMT-1 ; reprend le module Documents) ; **mission 1 intégrée** le 2026-09-28 (`20772a3`) après le moment C (revue : aucun bloquant ; contenu actif ODF et contrôle des preuves à corriger) ; relance 1 : LIV-20260928-0915-L ; **relances 1 à 3 intégrées** le 2026-09-28 (`04c80c2`) ; mission 2 (relances 1 à 6) intégrée `da2e6d4` ; **mission 2 close le 2026-09-29** (avis de clôture favorable de la revue ; décision du propriétaire R-32, limitée au périmètre de la mission : ni validation finale du chantier, ni validation des cas d'usage, ni diffusion) ; **mission 3 prévue** au moment A du 2026-09-29 (`controle/revue-2026-09-29-moment-A-missions3.md`, version 2.1 ; lancement autorisé, R-33) ; **mission 3 lancée le 2026-09-29** (LIV-20260929-0830-L) |
| M — Fournisseurs | [M-fournisseurs.md](M-fournisseurs.md) | `claude/chantier-m-fournisseurs` | `session_015EgUvDUdQDKJrC8snxCeFb` | UC-39 (outils), UC-40 (stockage, transcription, IA), UC-41 | **actif**, lancé le 2026-09-28 à 07:48:12Z (LIV-20260928-0746-M) (moment A du 2026-09-28 : P1, P2, P5 ; reprend le module Connecteurs) ; mission 1 poussée (tête `3417022`), **non intégrée** au moment C du 2026-09-28 (bloquant B1 : XLSX distant affiché testé sans test) ; relance 1 : LIV-20260928-0915-M ; **mission 1 et relances 1, 2 intégrées** le 2026-09-28 (`e716b89`) ; **mission 2 intégrée** le 2026-09-28 (`f523345`) ; mission 2 : relances et complément de clôture intégrés (`7853827`) ; **mission 2 close le 2026-09-29** (avis de clôture favorable de la revue ; décision du propriétaire R-32, limitée au périmètre de la mission : ni validation finale du chantier, ni validation des cas d'usage, ni diffusion) ; **mission 3 prévue** au moment A du 2026-09-29 (`controle/revue-2026-09-29-moment-A-missions3.md`, version 2.1 ; lancement autorisé, R-33) ; **mission 3 lancée le 2026-09-29** (LIV-20260929-0830-M) |
| N — Extensions exécutables | [N-extensions-code.md](N-extensions-code.md) | `claude/chantier-n-extensions-code` | `session_01PxEk2xhamsWWerisv9LeeM` | UC-38 (code isolé) | **actif**, lancé le 2026-09-28 à 07:48:24Z (LIV-20260928-0746-N) (moment A du 2026-09-28 : X1, X2 ; reprend le module Extensions) ; mission 1 poussée (tête `95aa15f`), **non intégrée** au moment C du 2026-09-28 (CH-35 : second modèle de portée ; K-7) ; relance 1 : LIV-20260928-0915-N ; **X1, X2 et relances 1 à 4 intégrés** le 2026-09-28 (`ecedcf3`) ; mission 2 (X3 partie 1) : relances 1 à 5 intégrées (`c733179`) ; **mission 2 close le 2026-09-29** (avis de clôture favorable de la revue ; décision du propriétaire R-32, limitée au périmètre de la mission : ni validation finale du chantier, ni validation des cas d'usage, ni diffusion) ; **mission 3 prévue** au moment A du 2026-09-29 (`controle/revue-2026-09-29-moment-A-missions3.md`, version 2.1 ; lancement autorisé, R-33) ; **mission 3 lancée le 2026-09-29** (LIV-20260929-0830-N) |
| O — Hébergement du point | [O-hebergement.md](O-hebergement.md) | `claude/chantier-o-hebergement` | `session_01Frw6mfgnPLzaryA3Mekiuv` | UC-42 (C6) | **actif**, lancé le 2026-09-30 vers 15:14Z (moment A de la vague 7, R-39) |
| P — Mise en place de l'équipe | [P-equipe.md](P-equipe.md) | `claude/chantier-p-equipe` | `session_01ErJUg2B2oMJ6SkskG2T2zM` | UC-42 (C7 (a) à (c)), UC-36 | **actif**, lancé le 2026-09-30 vers 15:14Z (moment A de la vague 7, R-39) |
| Q — Qualité | [Q-qualite.md](Q-qualite.md) | `claude/chantier-q-qualite` | `session_01AnCeahGEKvboAU4veQxuVu` | transversal (chasse aux anomalies) | **actif**, lancé le 2026-09-30 vers 15:14Z (moment A de la vague 7, R-39) |
| R — Noyau | [R-noyau.md](R-noyau.md) | `claude/chantier-r-noyau` | `session_01MUAzh9LVXDpAG2nCfeyxFh` | UC-06, UC-09, UC-19, UC-21, UC-25, UC-27 ; transversal | **actif**, lancé le 2026-09-30 vers 15:14Z (moment A de la vague 7, R-39, R-41) |
| S — Guide utilisateur | [S-guide.md](S-guide.md) | `claude/chantier-s-guide` | `session_01GrbmQ9AFKx78FWs2V9C3GX` | transversal (documentation) | **actif**, lancé le 2026-09-30 vers 15:14Z (moment A de la vague 7, R-39) |
| U — Ergonomie | [U-ergonomie.md](U-ergonomie.md) | `claude/chantier-u-ergonomie` | `session_01WbM7LBBHw2vnKr7Ap5gqPh` | transversal (ergonomie de tous les écrans, R-50, R-51) | **actif**, lancé le 2026-10-05 à 10:42:47Z (moment A du 2026-10-05 ; transfert CH-48, pré-câblage P-U1 ; base `4b34514`) |
| CF — Connecteurs (session de domaine) | [connecteurs-familles.md](../conception/propositions-2026-10-17/connecteurs-familles.md) | `claude/chantier-cf-connecteurs` | `session_01SPmN3NCbGg2u3WcktqdBGC` | UC-39 | **clos le 2026-12-05 (D-282)**, restes → CF-FINALISATION ([CF-FINALISATION.md](CF-FINALISATION.md)) : fiche v12 ; CF0 et CF-E1b intégrées (`5b6cd1a6`, `43d0b2ad`) |
| SD — Synchronisation des documents (session de domaine) | [sync-documents.md](../conception/propositions-2026-10-17/sync-documents.md) | `claude/chantier-sd-documents` | `session_01PvLLxH7yqfDNb7mFXGptJ2` | UC-26, UC-27, UC-42 | **actif** : fiche v16 ; T12b puis T1c (après `ap-T17`) |
| UC08 — Visibilité selon les droits (session de domaine) | [uc08-visibilite.md](../conception/propositions-2026-10-17/uc08-visibilite.md) | `claude/chantier-uc08-visibilite` | `session_01MgXQ8QfbCvz6vjpEK7zy2f` | UC-08 | **actif** : fiche d'abord ; construction après intégration de E2, ACC-1a, T8-b, RO-1 |
| AP — Assistants (session de domaine) | [assistants-projet-admin.md](../conception/propositions-2026-10-17/assistants-projet-admin.md) | `claude/chantier-ap-assistants` | `session_01R6PLPipb263d89YKc6EC7W` | UC-41 | **actif** : fiche d'abord ; construction après intégration d'`ap-T0` |
| SEC — Fuites restantes des modules (session) | [SEC-fuites-modules.md](SEC-fuites-modules.md) (créée par la session) | `claude/chantier-sec-fuites-modules` | `session_01VSE5hr1MzBEhUeiS3MEjaq` | UC-36, UC-38, UC-21, UC-06 | **actif** |
| STU — Studio et méthodes complètes (session de domaine) | [STU-studio-methodes.md](STU-studio-methodes.md) | `claude/chantier-stu-studio-methodes` | `session_01F6BeQHFWuenvmwnqaVrSLd` | UC-04, UC-09, UC-12, UC-13, UC-14 (méthodes complètes, Studio) | **actif**, lancée le 2026-10-23 (plan de reprise) ; fiche v3.1 fusionnée, zone inscrite le 2026-10-23 (`REP-20261023-STU-SAV-PIL-SEC`) ; première tranche : `stu-T1` |
| SAV — Sauvegarde programmée et export (session de domaine) | [SAV-sauvegarde-export.md](SAV-sauvegarde-export.md) | `claude/chantier-sav-sauvegarde-export` | `session_01RnDD3hWEAQPNf9uFEEqCKK` | UC-03, UC-02, UC-36 | **clos le 2026-12-05 (D-282)**, restes → SAV-FINALISATION ([SAV-FINALISATION.md](SAV-FINALISATION.md)), lancée le 2026-10-23 (plan de reprise) ; fiche v2.1 fusionnée, zone inscrite le 2026-10-23 (`REP-20261023-STU-SAV-PIL-SEC`, CH-110) ; première tranche : `SAV-1` |
| PIL — Pilotage et comptes rendus (session de domaine) | [PIL-pilotage-comptes-rendus.md](PIL-pilotage-comptes-rendus.md) | `claude/chantier-pil-pilotage-cr` | `session_01QoYNqNXPuTcauJe2rArdeW` | UC-15 à UC-22, UC-32 (compte rendu Word/PDF) | **clos le 2026-12-05 (D-282)**, restes → [PIL-DOC](PIL-DOC.md) et [CR-MODELE](CR-MODELE.md), lancée le 2026-10-23 (plan de reprise) ; fiche v3.1 fusionnée, zone inscrite le 2026-10-23 en passages conditionnels (`REP-20261023-STU-SAV-PIL-SEC`) ; première tranche : `PIL-P`, après l'ajout de la section « Fichiers attribués » à sa fiche |
| METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS — Vue « Registre des documents » des méthodes de la bibliothèque | [METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md](METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md) | `claude/methodes-bibliotheque-registre-documents` | — (à lancer) | UC-04 | **actif** — inscrit le 2026-11-20 (D-264, D-265, moment A de la relance, après relecture CTRL-5) ; niveau 1 ; un lot de dix versions nouvelles (CH-142) |
| COORD-CORRECTIFS-D267 — Trois correctifs de la coordination (export Word reproductible, message de conflit, preuve `.odb`) | [COORD-CORRECTIFS-D267.md](COORD-CORRECTIFS-D267.md) | `claude/coord-correctifs-d267` | — (à lancer) | UC-32, UC-25, UC-42, UC-06 | **prévu** — inscrit le 2026-11-22 (D-267, moment A) ; niveau 2 |
| COORD-FUITES-D268 — Quatre fuites, et une cinquième à confirmer, corrigées par la coordination (onglets d'un module non lu, refus et aperçu des permissions sur un projet ou une cible d'élément, onglet « Charge », historique) | [COORD-FUITES-D268.md](COORD-FUITES-D268.md) | `claude/coord-fuites-d268` | relances 1 à 5 (2026-11-23 et 24) | UC-08, UC-18 | **clos** — inscrit le 2026-11-23 (D-268, moment A) ; niveau 3 ; relances 1 à 5 relues au niveau 3, intégrées et vérifiées ; fuites relevées closes pour la vague ; suites renvoyées à « équipe et droits » (D-259) |
| TABLEAU-BLANC — Tableau blanc maison : formes, notes, texte, flèches, crayon, images bornées, rangé comme un schéma | [TABLEAU-BLANC.md](TABLEAU-BLANC.md) | `claude/tableau-blanc` | session du 2026-11-26 (TB-1 et TB-2) | UC-16 | **actif** — inscrit le 2026-11-20 (D-263) ; lancé le 2026-11-26 (D-272) pour TB-1 et TB-2, niveau 3 |
| SONDAGES-REUNIONS — Sondages dans les réunions : rattachement à une réunion, synthèse ajoutée au compte rendu par un bouton | [SONDAGES-REUNIONS.md](SONDAGES-REUNIONS.md) | `claude/sondages-reunions` | session du 2026-11-26 | UC-32, UC-30 | **actif** — inscrit le 2026-11-20 (D-263) ; lancé le 2026-11-26 (D-272), niveau 3 ; accords SR-D1 et SR-D2 de la coordination |
| Coordination | `STATUS.md` | `claude/cool-curie-c6snmd` | `session_01DicSTsgHcvBZyier39WbgU` | contrats, noyau, écrans du noyau, méthodes fournies, intégration, suivi ; UC-09 (exécution), UC-14, UC-15, UC-19, UC-20, UC-22 ; Studio depuis la clôture de G (CTRL-10) ; registre des responsabilités | en cours |

Session de coordination : `session_01DicSTsgHcvBZyier39WbgU`. Les sessions sont consultables dans claude.ai/code.
Intégration : la coordination fusionne chaque branche dans `claude/cool-curie-c6snmd` après `npm run verify` sur
l'assemblage, puis met à jour `docs/STATUS.md`.

## Règles communes

1. Lire `CLAUDE.md`, `README.md`, tout `docs/` et en particulier `CONTRACTS.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`.
2. Partir de `origin/claude/cool-curie-c6snmd` ; pousser régulièrement sur la branche du chantier ; ne jamais pousser
   ailleurs ; ne pas ouvrir de pull request.
3. Ne modifier que les fichiers attribués. Les contrats partagés sont en lecture seule : toute demande va dans la
   section « Demandes au coordinateur » de la fiche.
4. Respecter les critères de qualité (`CONTRACTS.md` §6) ; `npm run verify` doit passer avant de déclarer un résultat.
5. Mettre à jour la fiche à chaque étape significative (journal daté : fait, vérifié, reste à faire).
6. En fin de chantier : fusionner la dernière branche de coordination, relancer `npm run verify`, pousser, rédiger le
   compte rendu final dans la fiche (UC, fichiers, commandes et résultats, limites, questions ouvertes).
7. Ne pas inventer de règle métier propre à une organisation ; ne jamais retirer automatiquement un modèle, un
   document ou une donnée de l'utilisateur ; aucune IA ni réseau dans les parcours essentiels ; aucune dépendance
   distribuée sans revue de licence.
8. Ne pas poser de question bloquante à l'utilisateur (il peut être absent) : consigner la question, avancer sur le reste.
9. **Questions** (protocole `docs/coordination/README.md`, depuis le 2026-09-27) : dans la section « Demandes au
   coordinateur » de la fiche, une entrée par question avec ID stable (`<lettre>-<n>`), statut exact
   `en attente d'une réponse`, session et branche du chantier, commit, contexte, options, ce qui est bloqué, ce qui peut
   continuer. Pousser la branche. La coordination centralise dans `docs/coordination/QUESTIONS.md` ; les réponses sont
   des rapports datés dans `docs/coordination/reponses/`, livrés à la session avec preuve (`LIVRAISONS.md`). À la
   réception d'un message, ajouter au journal de la fiche « LIV-… reçu », avec la date et l'heure UTC.
10. **Principe directeur** : l'outil ne doit pas limiter l'utilisateur. Un besoin que la technique ne couvre pas encore
   devient un écart (`docs/coordination/ECARTS.md`) avec le travail à faire, jamais une réduction du cas d'usage.
11. **Migrations** : une migration intégrée dans la branche de coordination ou diffusée dans un installateur n'est
   jamais modifiée ni renommée ; tout changement de schéma passe par une nouvelle migration. Le test
   `tests/unit/migrations-frozen.test.ts` fige le SQL des migrations diffusées.
12. **Contrôle des chevauchements** (adopté le 2026-09-27, réponse CTRL-2) : avant de lancer ou relancer un
   chantier, d'élargir un périmètre ou d'intégrer une branche, la coordination applique
   `docs/chantiers/controle/PROCEDURE.md` (contrôle automatique `npm run overlaps` et revue indépendante en lecture
   seule). Un chevauchement non résolu bloque la partie concernée, pas le reste. Chaque fonction a un seul
   responsable, inscrit au registre `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`, que seule la coordination
   modifie ; `npm run check` comprend le contrôle statique (`lint:overlaps`).
13. **Périmètre** : un chantier n'élargit jamais seul son périmètre ni ne reprend une fonction d'un autre chantier ;
   il le demande. Toute modification des fichiers d'un chantier actif est annoncée dans le journal de sa fiche ; toute
   demande qui vise les fichiers d'un autre chantier est recopiée par la coordination dans la fiche du destinataire
   et livrée à sa session. Avant d'affirmer qu'une fonction manque, chercher aussi dans les branches non intégrées.
14. **Durées réelles** (décision R-52 du propriétaire, 2026-10-05) : toute estimation se donne en heures ou en
   cycles (un cycle = un aller-retour chantier → relecture → intégration), jamais en jours ou semaines de développeur
   humain ; une estimation reprise d'un document plus ancien est convertie ou signalée comme telle.
15. **Reprise d'abord** (R-52) : avant d'écrire une fonction qu'une bibliothèque éprouvée fait déjà, chercher une
   bibliothèque compatible (licence permissive, hors ligne, revue selon `docs/DEPENDENCIES.md`) et écrire dans la fiche
   pourquoi elle est reprise ou non. L'adoption d'un composant distribué passe par une demande au coordinateur (revue de
   licence) ; une licence MPL, LGPL ou à double licence, ou des données ou modèles distribués, vont au propriétaire.

## Suites données aux demandes (2026-09-26)

Historique figé au 2026-09-27 : depuis, les questions et les réponses vivent dans `docs/coordination/`
(`QUESTIONS.md`, `reponses/`). Une ligne ci-dessous peut y avoir été révisée (ex. F-7 : `REP-20260927-0020-F-7`).

| Demande | Suite |
|---|---|
| A-1 Restaurer depuis l'accueil | Fait : bouton « Restaurer une sauvegarde… » sur l'accueil ; e2e `resilience.spec.ts` passe par ce chemin |
| A-2 Clé du cadre de l'espace | Fait : `key = identifiant:dossier` |
| A-3 Lecture des tables du noyau | Tolérée en lecture seule (voir `CONTRACTS.md`) |
| A-4 Documentation partagée | Fait (`STATUS`, `ARCHITECTURE`, `DEPENDENCIES`) |
| A-5 Version « 0.0 » hors paquet | Corrigé : version injectée à la construction |
| C-1 Doublon d'onglet « Réunions » | Fait : `builtin.simple` 1.3.0, vue « Registre des réunions » ; types de réunion par défaut du module conservés |
| C-2 Historique lisible des événements de module | Fait : affichage de `data.summary` |
| C-3 Provenance lisible | Fait : « issue de la réunion R-1 « … » » avec ouverture de la fiche |
| C-4 `proposals.reject` sans contrôle | Corrigé dans le noyau, avec test |
| C-5 Bouton « Marquer comme tenue » | Non retenu pour l'instant (le workflow du noyau suffit) |
| Nouvelle fonction | « Modifier mon nom » dans le menu latéral (nom utilisé par l'historique) |
| B-1 Mise en page des formulaires | Contrat et exécution faits : `ObjectTypeDef.form` (sections repliables), rendu dans la fiche ; édition dans le Studio à faire ; visibilité selon les droits avec UC-36 |
| B-2 Phases exécutables | Pris en charge par la coordination avec UC-09/UC-20 (jalons) |
| B-3 `methods.deprecate` | Fait : `methods.deprecate` (motif) et `methods.reinstate`, boutons du Studio, bandeau, journal |
| B-4 Éditeur de formules | **Fait par la reprise de B** (éditeur guidé, aperçu), intégré le 2026-09-26 ; implémentation unique : le chantier G n'en développe pas d'autre et corrige les écarts éventuels dans ces fichiers |
| B-5 Validation croisée des conditions | Conservée telle quelle (union des champs) ; la simulation signale le cas |
| B-6 Glisser vers une colonne hors écran | Fait : défilement automatique du tableau pendant le glisser (zone de 96 px, vitesse croissante vers le bord ; le défilement natif de Chromium n'agissait qu'au ras du bord) ; l'échec observé venait aussi de `dragTo` de Playwright ; e2e `kanban-scroll.spec.ts` (échoue sans le correctif) |
| D-B1 (reprise B) Sections de formulaire | Contrat fait par la coordination (`ObjectTypeDef.form`, même forme que la proposition) ; rendu et validation dans le noyau ; `projectForm` (fiche projet) : proposé, non fait |
| D-B2 (reprise B) Déprécier une version | Fait (`methods.deprecate` / `methods.reinstate`, comparaison aux versions dépréciées à la publication) |
| D-B3 (reprise B) Condition sur un champ absent d'un type | Ouverte : `TransitionDef.typeKeys` proposé ; la simulation signale déjà le cas |
| D-B4 (reprise B) Extension des packs | Retenue telle quelle : `.json`, le champ `format` fait foi |
| D-B5 / D-B6 (reprise B) Phases exécutables, Kanban | Faits (T5, B-6) |
| E-1 Configuration recommandée dans une méthode fournie | **Retirée avant diffusion** (demande de l'utilisateur : pas de seuils figés sans sa réponse) ; exemple applicable explicitement ; décision au registre R-06 |
| E-2 Libellés d'historique du module | Fait : « budget et charge » dans l'historique du projet, « Capacité » et libellés de module dans le journal |
| E-3 Saisie des blocs de module dans le Studio | Retenue pour une vague ultérieure (avec l'éditeur de formules, B-4) |
| E-4 Risques critiques et dépassements au cockpit | Fait : point d'extension `cockpitCards`, encarts « Risques principaux » et « Budget » |
| E-5 Ressources et comptes | Dépend de l'arbitrage A5 (UC-36) ; hypothèse réversible conservée |
| E-6 Niveau de risque dans les vues génériques | Non retenue pour l'instant : le niveau reste visible dans l'onglet « Risques » |
| D-1 Type de document dans une méthode fournie | **Retiré avant diffusion** (choix métier soumis à l'utilisateur, registre R-07) ; type « Document » d'exemple applicable explicitement (`src/core/documents/recommended.ts`) |
| D-2 Libellé du trait dans le Studio | Fait : « Document géré (module Documents) » ; autres traits exploités renommés |
| D-3 Impact documentaire d'une nouvelle version de méthode | Écran de migration : fait (modèles à revoir, suggestions ; e2e `migration.spec.ts`) ; Studio avant publication : confié au chantier G |
| D-4 Documentation partagée | Fait (`ARCHITECTURE.md` §7 bis, `DEPENDENCIES.md`, `CONTRACTS.md`) |
| D-5 Libellés d'historique | Fait : « Document », « Modèle de document » dans le journal |
| D-6 Messages de l'utilitaire ZIP | Noté : paramètre de libellé à ajouter si d'autres usages apparaissent |
| F-1 Documentation partagée | Fait (`CONTRACTS.md`, `ARCHITECTURE.md` §7 bis, `STATUS.md`) |
| F-2 Libellés d'action partagés | Retenue (rangement) : table à déplacer dans `src/core/domain` |
| F-3 Date d'un jalon de phase | Fait : date prévue planifiée par projet (`phases.plan`), affichée dans les phases, au tableau de bord (date dépassée signalée) et au portefeuille |
| F-4 Capacité par projet et capacité partagée | **Question ouverte** liée à A5 (ressources et comptes) : laquelle fait foi |
| F-5 Suppression d'un élément dont d'autres dépendent | Fait : la confirmation de suppression indique le nombre d'éléments qui en dépendent |
| F-6 Trace dans l'historique du projet amont | Retenue : l'onglet « Dépendances » du projet amont montre déjà « Nécessaire à » ; événement miroir à étudier |
| F-7 Onglet « Dépendances » pour toute méthode | Non retenue : onglet réservé aux méthodes qui planifient (dates de début et d'échéance ou vue planning) ; dépendances toujours visibles dans le portefeuille |

## Corrections de l’audit — 12 octobre 2026

- DATA : **prévu**, branche `codex/corrections-donnees`, [Intégrité et récupération](CORR-DATA.md), anomalies ARCH-001, ARCH-002, ARCH-003, ARCH-004.
- IDENTITE : **prévu**, branche `codex/corrections-identite`, [Identité et droits des copies](CORR-IDENTITE.md), anomalies SEC-001, UX-004.
- AUDIO : **prévu**, branche `codex/corrections-audio`, [Arrêt média et conservation](CORR-AUDIO.md), anomalies QA-003, SEC-002, SEC-003.

Coordination : contrats partagés et assemblage sur `codex/corrections-audit-2026-10-12`. Aucun transfert ne vaut validation ni publication.

FORMATS — `codex/corrections-formats`, actif ; fiche CORR-FORMATS, FONC-001/002/003 et dette QA-004 des formats.

QA — `codex/corrections-qa`, actif ; fiche CORR-QA : tests historiques QA-004 hors formats.

2026-10-12 — Tranche suivante en conception avant revue A/B : DATA reprend
les tables Access (branche codex/corrections-access) ; M reprend l’agenda local
entrant (codex/corrections-agenda-entrant). COORD tient les contrats et l’extraction
unique du lanceur. ONE/ODB restent des prototypes isolés, sans code produit adopté.


13 octobre 2026 — Compléments Access, agenda entrant et ODB intégrés localement
après qualification composée sur `88be8801` et contre-revue C indépendante. L’annonce
du 12 octobre ci-dessus est historique : ODB est désormais un lecteur produit
limité à Debian 13 amd64 ; ONE reste un prototype bloqué par la règle de licence.
Le détail, les limites et les preuves courantes sont dans docs/STATUS.md.


13 octobre 2026 — ONE-ENGINE/ONE-DOCS/XLSB intégrés localement et qualifiés par composition Linux sur 1fb695ab, contre-revue C favorable. 4 289 tests métier et 138 parcours Electron réussis distincts ; matrice 115 opérations couvertes et 8 partielles. FORMATS reste relançable et FONC-002 partielle ; ODB/MPP conservés limités. WIN-X4 reste actif, harnais/workflow préparés mais zéro essai Windows ; dix opérations natives NOT_TESTED et arbitrage de coût en attente, FONC-004 ouverte, extensions Windows désactivées. Preuves : QUALIFICATION_RESOLUTION_COMPOSEE.json et revue-qualification-composee-finale-1fb.md dans résolution-fonc002-fonc004-2026-10-13 ; verify rouges conservés.

13 octobre2026 — Relance prévue FORMATS/ONE-ENGINE Windows CLI, sept chemins
annoncés dans CORR-ONE-ENGINE, source Q690, revue A/B attendue.
Pas d'adoption Windows ni de nouvelle compatibilité déclarée.

13 octobre2026 — Revue A/B indépendante favorable au lot autonome FMT.one-composant,
état actif ; raccord compte/Job N et négatifJob attendent contrat/revue séparés.
Aucune preuve Windows supplémentaire ni activation.
