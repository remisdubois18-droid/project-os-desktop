# Contrôle de cohérence, version 2 (2026-11-04)

Base `ec73877` (tête de `origin/claude/scr-integration`), lot SM-01. Contrôle des quatre éléments du §59 : état actuel (`STUDIO_CURRENT_STATE.md`, `STUDIO_ARCHITECTURE.md`), architecture cible, plan (`STUDIO_IMPLEMENTATION_PLAN.md`, `STUDIO_DEVELOPMENT_STATUS.md`, `ARBITRAGE.md`), parcours et maquette. Les réponses du propriétaire (D-139) priment.

## Verdict

**COHÉRENCE ATTEINTE sur les points bloquants connus : aucune incohérence bloquante ne reste.** Réserves honnêtes : (1) les deux corrections faites après la relecture (ci-dessous) ont été vérifiées par recherche de texte et mesure, pas par une seconde relecture indépendante ; (2) la relecture n'a pas pu ouvrir les branches non intégrées ni les pages des éditeurs de méthodes ; (3) aucune personne n'a relu la maquette (§59, étape E : la maquette est rangée, corrigée et rejouée par machine ; sa relecture humaine reste à faire) ; (4) 10 incohérences non bloquantes restent (liste plus bas). Un verdict « cohérence atteinte » au sens plein exige la relecture humaine de la maquette et la réponse d'ORCH aux questions de la fiche.

## Ce qui a été fait

- **Relecture indépendante** (un agent chargé de réfuter, sans écrire dans le dépôt, tête `75ae022`) : verdict initial « non cohérent », 2 bloquants, 15 non bloquants. Rapport de travail : hors dépôt (scratchpad de la session).
- **Confirmé cohérent** par cette relecture : les 8 réponses D-139 sont appliquées partout (pas de troisième niveau « bloquant » de point, pas de « sans objet » automatique, pas de question encore posée, pas de sélecteur de mot, pas de méthode DSI ni de structure hors la trace mot pour mot de la réponse) ; B3 identique au signe près dans plan, parcours, arbitrage, cible et maquette rejouée ; sommes recalculées (783 à 1 329 $ ; 99 à 183 $ sans réponse ; chemin critique 402 à 644 $) ; pas de cycle de dépendances ; tailles dans les budgets ; matrice B-§01 à B-§63 complète ; 617 citations `fichier:ligne` dans la plage de leur fichier, une trentaine relues à la main ; maquette : un script analysé par `new Function`, aucune erreur de console, `compatMode` « CSS1Compat », pas de défilement horizontal à 400 px sur 19 écrans.

## Les 24 incohérences de COHERENCE_V1

- **B1** (jeu de questions) : réglée, les 8 questions sont répondues (D-139) et tracées une ligne chacune partout.
- **B2** (relais) : réglée, ARB-R-21 est [D] D-139 (repris avec avertissement).
- **B3** (E09) : réglée. Une situation (Atelier 1.0.0 avec son erreur), un comptage (« 6 problèmes détectés : 1 bloquant, 5 à vérifier », puis 5/0/5), une forme, une liste unique de contrôles (SM-24) ; Test A à 4 points à vérifier, 7 clics. Deux manques trouvés par la relecture sont corrigés (ci-dessous).
- **Non bloquantes de V1** : repères (un seul schéma `ARB-`), légende (cinq repères, [C] supprimé), versions (trois nombres), essais `?raw` (quatre), confidentialité de l'export (le fichier v1 porte déjà le nom), export en lecture seule (gardé), import sans droit, maquette (doctype, charset, taille), points « sans lot » (rattachés), chemin critique, files, F3D/SM-19, avertissements de règles (liste unique), numéros de ligne de `DECISIONS.md` (base `ec73877`), faits du canon : traités. Écart au §22 (« document sans modèle associé » non compté, « aucune validation » compté par étape) écrit dans la cible et STATUS.
- **Exigences non couvertes de V1** : §8 (étude des solutions existantes) : « partiel », reporté, raison (aucun composant adopté), question à ORCH ; droits du Studio face à RC-16/RC-2 : reporté, raison ; marqueur d'unité des durées (SM-13/SM-33) : écrit, avec une question ouverte ; matrice §53 : refaite ligne par ligne.

## Incohérences bloquantes trouvées par la relecture, corrigées

1. **« Étape vide » non définie** (liste SM-24 ; le Test A de la maquette affichait « vide » là où le parcours disait « sans point »). Corrigé : « étape vide » = ni document, ni réunion, ni point, comptée seule (pas aussi « sans point ») dans le plan, la cible, le parcours et l'arbitrage ; Test A = 2 étapes vides + 1 étape sans point + 1 document obligatoire dans une étape sans point = 4. L'exemple d'E09 n'est pas modifié (aucune étape vide).
2. **Critères (2) et (4) de SM-10 invérifiables à son rang** (ils exigeaient les contrôles de SM-24, qui dépend de SM-10). Corrigé : SM-10 se vérifie sur un jeu de problèmes injecté ; le rendu sur l'Atelier réel est le critère (6) de SM-24.

## Incohérences non bloquantes restantes

1. « Règle de la méthode sans effet » et « document que rien n'ajoute » (liste SM-24) : définitions à écrire par SM-24.
2. Dépendances et titres de lots légèrement différents entre le plan et l'arbitrage (SM-24, SM-02, SM-13 ; titres de SM-01, SM-26, SM-27, SM-38) ; estimations identiques.
3. STATUS B-§20 (mode graphique, à « préparer » selon la mission) : lot « aucun » ; à rattacher à SM-13/SM-24 ou reporter explicitement.
4. « Un non applicable ne s'efface pas » (décision tracée) et « peut-il être repris en à compléter ? » (question ouverte) : la reprise reste [O].
5. `workdays.ts:107-121` renvoie à la branche non intégrée `claude/cal-a-domaine`, absente de ce clone : la date du 1er décembre est calculée à la main.
6. Chiffres hérités non rejoués dans cette passe : failles d'`npm audit` (29, dont 5 basses), uc08-LST (+113/−10, +519/−73), hachages des commits (branches absentes du clone).
7. La citation `documents/service.ts:1006-1008` (`checkAssociation`) appuie « un modèle s'associe à une méthode publiée », non littéralement « une première version n'a jamais de modèle » ; le fait reste exact.
8. `CORR-` et autres chantiers parallèles (CORR-MIGRATIONS-FIGEES, F3D, CAL) : non relus ici.
9. Éditions et licences des méthodes de référence : aucune page d'éditeur n'a pu être ouverte (DNS bloqué). MoP 4 (année), AgilePM, licence de SAFe et ITIL 5 sont « non vérifiés » ; Kanban et Cycle en V non étudiés. À refaire quand les domaines sont autorisés.
10. Contrôles absents de la maquette : cycle, point inaccessible, identifiant incohérent, étape très complexe, corruption de modèle, champ lu puis retiré (note de revue dans la maquette) ; ni clavier ni focus ni les 14 flèches une à une n'ont été rejoués.

## Ce qui part et ce qui attend

- **Peut partir** (sans réponse, selon le plan) : SM-01 (cette passe), SM-02, SM-03 (E09 réglé), SM-05, CORR-MIGRATIONS-FIGEES, MAJ-DEPENDANCES-SECURITE, SM-37 (étude seule). SM-04, SM-06 à SM-08 attendent F3D et l'amendement de l'engagement de D-133 si ORCH veut les lancer avant la fin de SM-01.
- **Attend ORCH** : les questions de « Demandes au coordinateur » de la fiche (chef de projet qui valide, étape « à compléter », forme de livraison des méthodes de référence, §8, marqueur d'unité des durées, amendement de D-133, registre) et la ligne de fait ARB-E-05.
- **Attend une personne** : relecture de la maquette ; confirmation par le propriétaire de la lecture d'ORCH (« Agile itératif » et « Hybride » conservés ; livrable 21 devenu « méthodes de référence »).

## Réponses du propriétaire du 2026-11-04 aux questions restantes (D-145) — elles priment

- Changement de version : « non applicable » validé par le Responsable de projet (Administrateur à défaut) ; étape ajoutée avant l'étape en cours « à compléter » : rattrapée sans revenir en arrière ; « non applicable » réversible vers « à compléter » par la même personne ; à la clôture, « non applicable » compte comme fait.
- Méthodes de référence visibles d'office dans la galerie et au choix de méthode, aucune imposée ; « Agile itératif » et « Hybride » gardées ; textes avec nos mots, sources citées (Scrum Guide compris).
- Durées d'étape des nouvelles versions : au choix dans chaque méthode (jours de travail ou jours du calendrier).
- Aucune version installée sur le PC du propriétaire : premier essai Windows en installation neuve.

## Report de D-145 (lot SM-01B, 2026-11-04, base `b23c85c`)

**Verdict : D-145 est reporté et cohérent dans les cinq documents attribués** (cible, plan, état actuel, arbitrage, STATUS : décisions, hypothèses, à faire, matrice). **Écarts restants** : (1) `STUDIO_PARCOURS.md` et la maquette ne l'ont pas encore (SM-03 les tient : liste ci-dessous) ; (2) STATUS, en tête (« En mots simples », ligne 9), dit encore « reste une ligne de fait à poser » : hors des rubriques accordées, à corriger par ORCH ou SM-02 ; (3) `STUDIO_ARCHITECTURE.md` (état actuel, « sur demande ») n'est pas modifié : exact aujourd'hui, à mettre à jour par SM-34.

- **Relecture indépendante** (un agent chargé de réfuter, lecture seule) : 4 bloquants, 7 non bloquants. Corrigés : acceptation de SM-36 (« voie des méthodes prêtes à l'emploi » → visibles d'office), « Dépend de » de SM-26 (points (a) à (d) fermés, reste le stockage), acceptation de SM-01 (ligne ARB-E-05), acceptation de SM-32 (Scrum, aucun texte repris), critère de SM-12 (méthodes présentes, pas « les dix », qui n'existent pas à son rang), critères de SM-31 (visibles d'office, aucune imposée, `builtin.simple` par défaut), `durationUnit` dans les critères de SM-13 et SM-33. Pas de seconde relecture indépendante après ces corrections : vérifiées par recherche de texte et mesure (`wc -m` : CURRENT_STATE 44 987, TARGET 54 978, PLAN 59 942, STATUS 15 968, ARCHITECTURE 19 980, tous dans leur budget).
- **Confirmé** : « Responsable de projet » partout, « chef de projet » seulement dans la citation mot pour mot de D-139 ; rattrapage, réversibilité, clôture identiques dans cible, plan, arbitrage, STATUS ; Scrum Guide : aucun texte repris ; « Agile itératif » et « Hybride » gardées ; aucune « Expression_Besoin », méthode DSI ou mention de la structure.
- **Décision / proposition** : décidés par le propriétaire (D-145) : les quatre points. **Proposition d'ORCH [P], à dire au propriétaire** : une copie de v1 garde « jours du calendrier » (`durationUnit` absent). Restent [O] : stockage de Q-MIGRATION (SM-26) ; Q-STU-7 (relecture des méthodes neuves) ; livrable 21 « à confirmer » ; mécanisme technique de l'affichage d'office (SM-31 [P]) et son responsable unique au registre.
- **Questions fermées** : 5 (a) à (d), 6, 7, 9, 10 de « Demandes au coordinateur » de SM-01 et le point A3 ; 5 (e) reste à SM-26.

