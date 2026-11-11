# SM-26-STUDIO-CHANGEMENT-VERSION — Changer la version d’un projet : éléments nouveaux restés derrière, impacts complets, comparaison de deux projets

- **Branche** : `claude/sm-26-studio-changement-version` (depuis la tête `426f2c61`, commit `D-203`).
- **Identifiant de chantier** : `SM-26-STUDIO-CHANGEMENT-VERSION` (lot SM-26 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, §25, §39, Q-MIGRATION, D-145 ; parcours E15, E16, E18 de `docs/studio/STUDIO_PARCOURS.md` ; ARB-I-04, ARB-I-05, ARB-R-14).
- **UC** : UC-14 (changer la version de méthode d’un projet), UC-09 (étapes), UC-20, UC-22 (documents et réunions attendus, clôture).
- **Dépendances** : SM-06 (garde provisoire à remplacer), SM-16 (« ce qui change », `method-diff.ts`), SM-17, SM-20, SM-22 (`obligations.ts`, `versionChanges`), F3D, SM-02 (seuil de volume).
- **Reçu de D-201 (D4 de SM-22)** : les écrans « Documents à fournir » et « Réunions à tenir » calculent sans les règles de la méthode.

## Étape 0 — état réel (vérifié sur le code, pas sur les fiches)

**Base** : `426f2c61` ; aucune autre branche n’a poussé de travail sur ces fonctions (`git fetch --all --prune` fait ; `git grep` sur les 417 branches distantes, dossiers `src` et `tests` : aucune ne contient `leftBehind`, `resolveLeftBehind`, `ProjectsCompare`, `projects-compare`, `migration_resolutions` ni `sm26` (seuls des documents de plan citent `ProjectsCompare`)). Les branches SM-23, SM-24, SM-25 existent, leurs fichiers ne sont pas les miens.

**Cartographie** [V : lue ligne à ligne] :
- `project-migration.ts` : `plan()` appelle `planMethodMigration` (domaine `core/domain/migration.ts`, **hors fichiers attribués**, SM-06 l’a modifié) ; `migrate()` écrit un instantané complet (`planned_end` comprise, SM-06), puis l’événement `migrated` (dont le `seq` fixe la limite du retour arrière : `revertible` = aucun événement après), puis `phases.sync`. `revert()` rend l’instantané.
- Garde provisoire (ARB-I-05) : `strandedPhases` + lignes `blocking` / `toVerify` dans `migration.ts:98-170` ; `toVerify` renvoyé mais **ni typé au contrat ni affiché** (`MigrationPanel.tsx` ne le lit pas) : Demande de SM-06 confiée à SM-26.
- `phases.ts` : `decide` rend active « la première étape non passée après l’étape décidée » ; une étape non passée située avant reste donc non passée pour toujours (P1, R2) ; `closureOverview.phasesComplete` exige toutes les étapes passées ; `ruleResolution` / `versionChanges` datent déjà un élément né d’un changement de version ; `stepPoints` donne les points effectifs ; `documentChecks` évalue documents et réunions attendus au point, à la sortie, à la clôture.
- `obligations.ts` : `effectiveObligation` (méthode puis règles, « née après coup » → `nextCheckpoint`) ; `deliverableObligations`, `meetingObligations`, `deliverableStatuses`, `meetingStatuses` acceptent `rules` en option.
- **D4 constaté** : `ExpectedDocuments.tsx` appelle `deliverableStatuses(model, ctx.items)` **sans** `rules` et affiche `OBLIGATION_LABELS[d.obligation]` (la valeur brute de la méthode) ; `ExpectedMeetings.tsx` idem. Le passage d’étape, lui, utilise `ruleResolution`. Les deux peuvent donc se contredire.
- `MigrationPanel.tsx` : boîte « Migration vers la version … » ; ne montre ni les éléments nouveaux restés derrière, ni `toVerify`, ni les documents / réunions / règles / points qui changent pour le projet.
- Aucun écran de comparaison de deux projets n’existe (`ProjectsCompare.tsx` absent). `diffMethods` (SM-16, `core/domain/method-diff.ts`) existe, pur.
- Dernière migration du module `core` : `core.0016_item_method_element`.
- Droits : `projects.migrate` est une écriture du groupe « Projets » du catalogue (`catalog.ts:214`) : le préréglage « Responsable de projet » et l’Administrateur l’ont ; un Contributeur non.

## Conception retenue

**Décisions confirmées** (D-145, Q-MIGRATION, plan) : avant « Passer à la version », la liste des éléments NOUVEAUX restés derrière le projet (étape, document, réunion, point de validation) ; pour chacun « À compléter » ou « Non applicable : projet géré sous la version ‹x.y.z› » ; validé par le Responsable de projet (Administrateur à défaut ; seul sur son poste, la personne elle-même), nom et date à l’historique ; étape « À compléter » avant l’étape en cours rattrapée sans retour en arrière (documents attendus au prochain point, rien rouvert) ; un « non applicable » redevient « à compléter » par la même personne, les deux décisions gardées ; à la clôture, compte comme fait, visible au bilan avec la version ; jamais de « sans objet » automatique ; changement non proposé tant qu’un élément n’est pas tranché.

**Propositions [P], réversibles, dites telles** :
1. *Qui valide* : l’écriture est celle de `projects.migrate` (groupe « Projets ») ; la personne qui a ce droit **est** le Responsable de projet ou l’Administrateur du catalogue ; son nom et la date sont ceux de l’historique. Aucune notion de « responsable » n’est inventée : le droit existant la porte.
2. *Même personne* : « repasser en À compléter » n’est accepté que de la personne qui a validé le « non applicable » (comparaison de l’identifiant du compte) ; sinon refus en mots simples. Les deux décisions restent.
3. *Étape « À compléter » avant l’étape en cours* : ses documents et réunions deviennent attendus au **prochain point** de l’étape en cours (mécanisme « obligation née après coup » de SM-22) ; l’étape elle-même passe, sans réouverture, à la **décision de sortie de l’étape en cours** (date de cette décision). Ses points de validation propres ne sont **pas** décidés après coup : limite écrite, Demande 1.
4. *Cas R1* (étape ajoutée alors que tout est passé) « À compléter » : l’étape devient l’étape en cours au changement (avancer n’est pas rouvrir).
5. *Document, réunion ou point neuf dans une étape déjà passée* : « À compléter » = attendu au prochain point (point neuf : s’ajoute aux points de l’étape en cours, à décider) ; « Non applicable » = ne s’applique pas à ce projet, compté comme fait.
6. *Stockage* : table à sens unique `migration_resolutions` (migration `core.0017_migration_resolutions`, numéro proposé : ORCH le renumérote), en **ajout seul** (déclencheurs contre `UPDATE` et `DELETE`). Une ligne par décision ; la décision courante d’un élément est la dernière ligne dont la migration n’est pas annulée. Rien d’autre n’est stocké (les obligations restent calculées, ARB-R-05).
7. *Bilan* : les éléments « non applicables » validés apparaissent comme lignes **remplies** des vérifications de la clôture (« Non applicable : projet géré sous la version 1.0.0 — validé par ‹nom› le ‹date› »), donc dans la décision de clôture enregistrée ; `ClosurePanel.tsx` n’est pas modifié (hors attribution).
8. *Retour arrière* : les lignes de décision sont écrites AVANT l’événement `migrated` (leur `seq` est antérieur à celui qui limite le retour) : le retour reste possible tant que rien d’autre n’est fait ; les lignes de la migration annulée cessent de compter, ne sont pas effacées.
9. *Comparaison de deux projets* : écran neuf `ProjectsCompare.tsx` composé de lectures déjà contrôlées par les droits (`projects.get`, `methods.get`, `phases.overview`), calcul pur `core/domain/projects-compare.ts` (fichier neuf, annoncé) ; « ce qui change entre leurs versions » = `diffMethods` (SM-16) quand les deux projets suivent la même méthode.
10. *Obligation effective* : `phases.overview.expected` (ajout au contrat) rend, pour chaque document et réunion attendus, l’obligation **calculée par le même code que le passage** ; les deux écrans l’affichent (« Obligatoire » / « Facultatif », « devenu obligatoire le ‹date› »).

## Critères du plan, un par un

| N° | Critère | Essai (nom) |
|---|---|---|
| 1 | A de 1.0.0 à 1.1.0 : impacts avant ; documents validés, décisions, historique, preuves gardés | `sm26-changement-version` (1) |
| 2 | « À compléter » : étape avant l’étape en cours rattrapée, aucune étape validée rouverte | (2a) |
| 2 | « Non applicable » validé par le Responsable, repris en « À compléter », deux décisions gardées | (2b) |
| 2 | Aucun élément nouveau : liste vide | (2c) |
| 2 | Changement non proposé tant qu’un élément n’est pas tranché | (2d) |
| 2 | Clôture avec un « non applicable » validé, bilan avec la version | (2e) |
| 3 | Retour arrière identique, dates prévues comprises | (3) |
| 4 | Comparaison A/B ; projet complexe sous le seuil de SM-02 | `sm26-comparaison` (unit-web pour l’écran) |
| 5 | P1, R1, R2 verts | (5) et `sm02-impasses` adapté |
| 6 | (J) sur un changement refusé | (6) |
| D4 | L’écran et le passage disent la même chose | `sm26-parite-attendus` |

## Fichiers attribués

`src/backend/modules/core/project-migration.ts` ; `src/renderer/features/projects/MigrationPanel.tsx` ; `src/backend/modules/core/phases.ts` ; `src/core/domain/obligations.ts` ; `src/renderer/features/projects/ExpectedDocuments.tsx` ; `ExpectedMeetings.tsx` ; écran neuf `src/renderer/features/projects/ProjectsCompare.tsx` ; migration neuve `core.0017` ; contrats `src/core/contracts/api/**` (ajouts) ; essais `tests/**/sm26-*` ; cette fiche ; ADR-0029.

**Fichiers hors liste, touchés par nécessité technique et annoncés ici (règle P-6, sans autre session sur ces fichiers à ma connaissance)** :
- `src/core/domain/migration.ts` (plan : éléments restés derrière, remplace la garde SM-06 ; SM-06 clos) ;
- `src/core/domain/projects-compare.ts` (neuf, calcul pur) ;
- `src/core/contracts/entities.ts` (ajouts de champs facultatifs : `MigrationPlan.leftBehind`, `toVerify`, `PhaseOverview.expected`, `PhaseState.resolution`) ;
- `src/backend/modules/core/migrations.ts` (migration neuve), `handlers.ts` (une entrée), `src/core/access/catalog.ts` (une entrée : `projects.resolveLeftBehind`, même groupe que `projects.migrate`) ;
- `tests/unit/migrations-frozen.test.ts` (liste), `tests/integration/sm06-changement-version.test.ts` et `sm02-impasses.test.ts` (assertions de la garde provisoire adaptées : la conception de SM-26 la remplace, SM-06 et SM-02 clos) ;
- docs : registre (ligne du chantier), `docs/ARCHITECTURE_DECISIONS.md` (ADR-0029).

Lots parallèles non touchés : SM-23 (`trial*`, `TrialPanel`, `ScenarioCompare`), SM-24 (`method-validation`, `ProblemSummary`, `milestone-editing`, `StepPoints`), SM-25 (`guided`, `wizard-*`, `CreateMethodWizard`, `WizardPages`). `phases.ts` est partagé avec SM-24 seulement par le contrat de points (`stepPoints`) : je n’en change que l’ajout des points rattrapés.

## Retouches d’une ligne dans des fichiers d’autres chantiers (annoncées, P-6 ; non attribuées à SM-26 — intégration g39)

- `src/backend/modules/core/index.ts` (la table neuve rejoint `replicatedTables` et `tableScopes` : sans cela, le fichier du projet refuse « table non classée ») ; `src/core/journal/action-labels.ts` et `src/renderer/features/projects/history-text.ts` (un libellé : action `left_behind_decided`) ; `tests/integration/sync-portees-coordination.test.ts` (une ligne : portée de la table) ; `tests/integration/sm20-reunions-attendues.test.ts` (l’essai « une réunion facultative ne bloque jamais » lisait toute la vue : il exclut maintenant `expected`, qui porte les facultatives, et vérifie leur obligation) ;
- `src/backend/modules/access/service.ts` et `src/backend/modules/sync/recovery-fields.ts` (une ligne chacun : libellé et classement de `projects.resolveLeftBehind`) ; `tests/integration/{cal-pret-fichier,f3b-garde-inventaire,sm13-cycle-v2,stu-migration-copie}.test.ts` (53 tables portées au lieu de 52 ; écriture classée ; le témoin SM-13 retire `impacts` après l’avoir vérifié ; l’étape ajoutée avant l’étape en cours se tranche avant le changement) ;
- **Relance 1** : `src/backend/modules/projectfile/verify.ts` (une ligne : `decided_by_account_id` ajoutée à `ID_NOT_A_ROW`, retouche annoncée) ; les deux essais de revue `tests/integration/sm26-revue-g39*.test.ts` (Z7 adapté, Z6 complété : voir le journal) ; `tests/unit/migrations-frozen.test.ts` (empreinte de `core.0017`, colonne renommée, migration non intégrée) ;

## Jamais

Rouvrir une étape validée ; effacer ou réécrire une décision, une preuve, une ligne d’historique ; écrire « sans objet » automatiquement ; changer une version publiée ; toucher un projet que personne ne change ; stocker une obligation ; réintroduire `Expression_Besoin` ; écrire « règle » seul, « (s) », « dérogation » à l’écran ; afficher une clé technique ; décider à la place d’un humain qui valide.

## Demandes

1. [P → ORCH / propriétaire] Les **points de validation propres** d’une étape rattrapée ne sont pas décidés après coup : à confirmer.
2. [P → ORCH] `ClosurePanel.tsx` n’est pas à moi : le bilan montre les « non applicables » par les lignes de vérification ; une présentation dédiée est à décider.
3. [P → propriétaire] « La même personne » est lue au compte : si cette personne a quitté l’équipe, aucun autre chemin n’existe (Administrateur à défaut non prévu pour le retour) ; à confirmer.

## Journal

2026-11-11 — **Lancement par ORCH (D-203)**, tête `426f2c61`. Étape 0 : fiche écrite sur le code réel ; chevauchements contrôlés (procédure P-8, branches distantes comprises).

2026-11-11 — Contrôle des chevauchements (moment A) : `npm run lint:overlaps` → « aucun chevauchement trouvé » ; l’appel `check-overlaps.mjs --chantier …` a, lui, échoué par manque de mémoire de Node (sortie d’erreur V8) avant la ligne du registre : le verdict vient donc de `lint:overlaps` seul, la revue indépendante en lecture seule n’a pas été lancée (limite). Ligne du chantier ajoutée au registre (état « actif »).

2026-11-11 — **Étape 2a (noyau, commit suivant)** : contrats additifs (`MigrationPlan.leftBehind` / `toVerify`, `projects.migrate.resolutions`, `projects.resolutions`, `projects.resolveLeftBehind`, `PhaseState.resolution`, `PhaseOverview.expected`) ; migration `core.0017_migration_resolutions` figée (empreinte `61f82528…`, ajoutée à `migrations-frozen`) ; `obligations.ts` (`leftBehindOf`, `expectedObligationViews`, `notApplicableLines`, effet des décisions dans `effectiveObligation`), `migration.ts` (garde provisoire remplacée quand le service donne la liste), `project-migration.ts` (décisions écrites avant l’événement « migré », `resolutions`, `resolveLeftBehind`, ligne `MIGRATION_REFUSED`), `phases.ts` (obligation effective, rattrapage à la décision de sortie, points rattrapés, `phasesComplete`, lignes de bilan).
  Essais `sm26-changement-version` (15) et `sm26-parite-attendus` (4) : **19 verts** (18 constatés rouges à l’étape 1 pour la bonne raison : champs et paramètres absents, aucun refus ni ligne de journal ; 1 ajouté ensuite, « même personne », avec deux comptes réels).
  **Mutations constatées rouges puis annulées** (10) : « non applicable » exclu des attendus (1 rouge) ; « à compléter » au prochain point (1) ; changement non proposé tant qu’un élément n’est pas tranché (4) ; ligne `MIGRATION_REFUSED` (1) ; rattrapage de l’étape à la décision (1) ; « non applicable » compte à la clôture (2) ; ligne de bilan avec la version (1) ; même personne (1, après ajout de l’essai à deux comptes ; la première tentative était restée verte) ; R1 étape courante (1) ; `expected` exposé (6, après une première mutation mal écrite — une expression à virgule sans effet — refaite) ; date du changement de version (1).
  Garde provisoire remplacée : `sm06-changement-version` (2), (3), (5), (7) et `sm02-impasses` adaptés (annoncés plus haut) ; 26 essais verts avec `sm20-reunions-attendues`. `typecheck` et `lint:boundaries` propres.

2026-11-11 — **Étape 2b (écrans)** : `ExpectedDocuments` / `ExpectedMeetings` montrent l’obligation effective de `phases.overview.expected` (« Obligatoire » / « Facultatif », « devenu obligatoire le ‹date› ») ; boîte de changement de version : ce qui change (SM-16), impacts pour ce projet (`MigrationPlan.impacts`, chaque ligne mutée rouge), éléments à trancher un par un (bouton bloqué tant qu’un reste), section « Éléments tranchés » avec « Repasser en À compléter » et toutes les décisions ; `ProjectsCompare.tsx` + `core/domain/projects-compare.ts`. Essais : `sm26-comparaison` (8, dont ×3 v2 sous 100 ms, médiane de cinq), `sm26-ecrans-attendus` (12, unit-web). 12 mutations d’écran constatées rouges puis annulées (valeur brute de la méthode, vue du noyau ignorée, date de naissance, mots de la décision, choix envoyés ; 5 mutations de la comparaison : sens, obligation effective, méthodes différentes, même version, « dont »).

2026-11-11 — **Preuve** (Linux, conteneur, rien vu par une personne, **Windows non vérifié**) :
- `npm run typecheck` : 0 ; `lint:boundaries` : conforme ; `lint:overlaps` : « aucun chevauchement trouvé ».
- vitest complet (1er passage) : 14 890 réussis, 24 échecs : 19 connus du conteneur (`documents-one` 4, `formats-pieces` 2, `formats-matrix` 1, `one-wasm-component` 11, `one-wasm-parity` 2 — ONE réel absent) et 5 causés par ce lot (`cal-pret-fichier`, `f3b-garde-inventaire`, `recovery-fields-inventory`, `sm13-cycle-v2`, `stu-migration-copie`), tous corrigés dans le commit suivant et revérifiés verts (`tests/unit`, `tests/integration/{recovery,capture,access,f3b,sm26}*` et les trois autres : 14 échecs restants = les seuls connus ONE/formats). Pas de second passage complet : à refaire à l’intégration.
- `node scripts/build.mjs` : réussi.
- e2e ciblé : `sm26-changement-version`, `migration` (3), `stu-migration-copie` (2), `sm22-regles`, `sm20-reunions-attendues` : 8/8 verts (le premier passage de `sm26` a échoué sur mon sélecteur « Fermer » ambigu, corrigé).
- **e2e COMPLET** (`node scripts/run-e2e.mjs`, après `node scripts/build.mjs`) : 521 réussis, 7 ignorés, 2 échecs — `documents-one.spec.ts:18` (échec connu du conteneur : ONE réel absent) et `f1b-signature-fichier.spec.ts:88` (non lié au lot ; repassé seul : 2/2 verts, échec sous charge dans le passage de 36 min). Le nouvel `sm26-changement-version.spec.ts` est dans les 521.

## Relance 1 — revue adverse d'ORCH (intégration g39)

Journal, défaut par défaut. Essais de départ : `sm26-revue-g39` (Z1 à Z14) et `sm26-revue-g39-fichier` (F0, F1), lancés AVANT toute correction : **7 rouges** — Z4, Z6, Z7, Z9, Z13, Z14, F1 — chacun pour la bonne raison (F1 : « hostile » à l'ouverture du fichier ; Z4 : l'étape déjà tranchée revenait dans la liste ; Z6 : le passage de Réalisation était accepté sans le document ; Z7 : l'étape « non applicable » devenait « à compléter » ; Z9 : « Rapport d'étude » absent des vérifications de clôture ; Z13 : date du changement et non de la reprise ; Z14 : liste vide).
(`node_modules` absent du conteneur : `npm ci` d'abord.)

1. **F1 (majeur)** — cause : `decided_by_id` (compte) lu par `verify.ts` comme référence à une ligne du fichier. Corrigé en renommant la colonne `decided_by_account_id` (migration, service) ET en l'ajoutant à `ID_NOT_A_ROW` : le renommage seul ne suffit pas (constaté : encore « hostile », la liste est nominative). Empreinte de `core.0017` mise à jour dans `migrations-frozen` (migration non encore intégrée). Réplication : F1 compare décisions et attendus de deux postes → identiques. Mutation (colonne retirée de `ID_NOT_A_ROW`) : F1 rouge, annulée.
   **Défaut trouvé par cet essai** : une fois sur deux, F1 restait rouge — deux décisions du même élément à la même milliseconde (migration puis reprise) étaient départagées par `rowid`, qui n'est pas répliqué. Corrigé : date strictement croissante par élément, tri `decided_at, element_key, id` (service et `phases.ts`). Six passages consécutifs verts ensuite ; pas de mutation déterministe possible sur ce défaut (il dépend de l'égalité des millisecondes) : constaté seulement par la série de passages.
2. **Z4, Z7 (majeur)** — `leftBehindOf` reçoit `progress.decided` (clés à décision en vigueur, migrations annulées exclues) et ne redemande jamais un élément tranché ; une clé tranchée envoyée dans `resolutions` est refusée (VALIDATION, rien écrit, message dédié). **Écart de lecture, dit** : la consigne dit « éléments NOUVEAUX » ; j'ai gardé les étapes DÉPLACÉES (R2, critère 5 du plan, essais SM-02/SM-06 verts) et filtré par la décision en vigueur, qui suffit à Z4 et Z7. Z7 adapté : le second changement avec la clé tranchée est maintenant refusé (rien écrit), puis passe sans elle, la décision de Marc reportée telle quelle. Mutations : filtre `decided` retiré → Z4, Z7 rouges ; la mutation du seul refus explicite reste verte (le contrôle « élément inconnu » refuse aussi : seul le message change) — dit.
3. **Z9 (décision d'ORCH)** — `PhaseService.leftBehind()` ne retire plus l'effet d'une étape « à compléter » rattrapée (plus de `effective`/`raw`) : ses documents et réunions restent attendus (prochain point, puis clôture). Mutation (effet retiré à la rattrape) : Z9 rouge.
4. **Z6 (décision d'ORCH)** — `effectiveObligation` : un élément présent dans la version précédente qui devient obligatoire (ou applicable et obligatoire) à un changement, point d'origine déjà décidé, est une obligation née après coup (`becameRequiredByVersion`, `RuleResolution.versionChanges`) : datée du changement, demandée au prochain point, rien rouvert ; aucune tranche « non applicable ». `ruleResolution` fournit `versionChanges` et les décisions aussi aux méthodes SANS règle conditionnelle quand elles ont des documents ou réunions (sans cela rien ne jouait). « Ce qui change » le dit avant le changement (phrase ajoutée à `impacts`). Z6 complété (impacts, liste vide). Mutations : branche coupée → Z6 rouge ; phrase retirée → Z6 rouge.
   Règle ARB-I-08 (« point cité, sinon sortie ») : **absente de cette branche** (`checkpointOf` n'en tient pas compte ici) ; je n'y ai pas touché, mon ajout dans `effectiveObligation` est un bloc isolé avant le test `!rules || !res` pour se fusionner sans conflit.
5. **Z13** — « devenu obligatoire le » d'un élément « à compléter » : `decidedAt` de la décision en vigueur. Mutation (`at`) : Z13 rouge.
6. **Z14** — `leftBehindItems` ne rend plus `[]` sans ligne d'étape : « aucune ligne » = toutes à venir (la garde ne saute plus). Limite : sans ligne, aucune étape n'est « passée », donc un document neuf d'une étape réellement passée n'est pas listé (consigne suivie à la lettre). Mutation (`return []` remis) : Z14 rouge.

Commits : `F1` ; `Z9, Z13` (+ ordre) ; `Z4, Z7, Z14` ; `Z6` ; typecheck à 0 à chacun.

**Preuve de la relance 1** (Linux, conteneur, Windows non vérifié) :
- `npm run typecheck` : 0.
- `tests/integration/sm26*` : 36/36 verts (revue g39 14, fichier 2, changement-version, parité) ; `sm02-impasses`, `sm06-changement-version` verts.
- vitest complet : 14 911 réussis, 1 attendu en échec, 147 ignorés, **19 échecs, tous les connus du conteneur** (ONE réel absent) : `documents-one` 4, `formats-pieces` 2 (intégration 1, unit 1), `formats-matrix` 1, `one-wasm-component` 10, `one-wasm-parity` 2.
- `node scripts/build.mjs` puis **e2e COMPLET** (`node scripts/run-e2e.mjs`, 39,6 min) : **523 réussis, 7 ignorés, 1 échec** — `documents-one.spec.ts:18` (ONE réel absent, échec connu du conteneur). `f1b-signature-fichier.spec.ts:88`, en échec sous charge au premier passage, est vert ici. Rien vu par une personne ; Windows non vérifié.
- **Limites de la relance** : écart de lecture sur « NOUVEAUX » (étapes déplacées gardées, voir 2) ; mutation du refus explicite sans effet visible (contrôle « élément inconnu » équivalent) ; défaut d'ordre (rowid) constaté par série de passages, sans mutation déterministe ; règle ARB-I-08 absente de cette branche (à fusionner par ORCH) ; migration `core.0017` à renuméroter si besoin.

## Restitution

- **Critères** : (1) impacts avant, rien perdu — essai vert ; (2) « À compléter », « Non applicable » validé puis repris (deux décisions gardées, même personne), aucun élément nouveau, non proposé tant qu’un élément n’est pas tranché, clôture avec bilan et version — essais verts ; (3) retour arrière identique, dates prévues comprises — vert ; (4) comparaison A/B et seuil de SM-02 (médiane ≤ 100 ms) — vert ; (5) P1, R1, R2 — verts, essais SM-06/SM-02 adaptés ; (6) (J) `MIGRATION_REFUSED` sans libellé ni nom — vert ; D4 : parité écran / passage — verte.
- **Limites** : voir Demandes 1 à 3 ; `PhasesTab` affiche « à venir » pour une étape « non applicable » ; pas de revue indépendante des chevauchements ; un seul passage vitest complet (corrections revérifiées par sous-ensembles) ; rien vu par une personne ; Windows non vérifié ; migration `core.0017` à renuméroter par ORCH si besoin.

## Clôture (ORCH, 2026-11-11)

SM-26 (ADR-0029) intégré et clos par l'intégration g39 (D-206) ; résultats, correctifs d'intégration, réponses aux Demandes et points ouverts : D-206.
