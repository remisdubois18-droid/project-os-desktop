# Chantier R — Noyau : petites fonctions et écarts de la coordination

- **Branche** : `claude/chantier-r-noyau` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-21 (EC-14, EC-19), UC-19 (coût dans les références, EC-55), UC-25 et UC-27 (EC-51, décision R-41),
  UC-06 (EC-45, formats d'import restants), UC-18 (budget, R5), UC-09 (rôles de phase, `UC09.roles`), transversal (`TECH.normalisation-texte`,
  CH-12, CH-15) ; décisions R-12, R-39, R-41
- **État** : prévu (moment A de la vague 7 : `docs/chantiers/controle/revue-2026-09-30-moment-A-vague7.md`)
- **Dépend de** (lecture seule) : contrats partagés (`src/core/contracts/**`, coordination : tout besoin de contrat va
  dans « Demandes au coordinateur ») ; `src/backend/modules/types.ts`, les `index.ts` et `migrations.ts` des modules,
  `src/renderer/features/history/JournalPage.tsx`, `src/core/history-text.ts` (coordination) ; conversions d'import
  lues par M (`src/core/imports/convert.ts`, `plan.ts` : **ajouts seulement** dans `src/core/imports/**`).

## Principes (décidés)

- Un lot = une fonction du registre, avec ses tests ; ordre ci-dessous ; poussée après chaque lot.
- Aucune règle métier propre à une organisation ; aucune valeur d'exemple présentée comme validée.
- Les copies de normalisation situées dans des fichiers d'autres chantiers actifs (L : `src/backend/modules/documents/service.ts`,
  `src/core/documents/sources.ts`) ne sont **pas** touchées : demande à la coordination.

## Mission (vague 7), dans l'ordre

1. **R1 — EC-14 (`UC21.trace-amont`)** : une dépendance entre projets apparaît aussi dans l'historique du projet
   amont (paramètre de lecture demandé à la coordination si le contrat `history.*` l'exige).
2. **R2 — `TECH.normalisation-texte` (CH-12, CH-15)** : une seule fonction `src/core/domain/text.ts` pour comparer des
   textes sans accents ni casse ; les copies des fichiers attribués la réutilisent ; **par ajouts seulement**, avec
   des tests d'équivalence (G, M et N lisent ces fichiers : aucune règle existante ne change de sens, NOUVEAU-V7-12).
3. **R3 — EC-51 (décision R-41)** : **suspendu** (revue du moment A, NOUVEAU-V7-08 : trois comportements d'export
   coexistent chez L, N, G et la coordination ; le mécanisme commun est décidé par la coordination, puis réparti par
   moment B). Ne rien coder pour R3 avant une livraison qui le débloque.
4. **R4 — EC-19** : optimisation du portefeuille sur de gros espaces (mesure dans Electron : 229 et 537 ms, au-dessus du
   seuil de 200 ms) ; **bancs nouveaux seulement** (le banc `portfolio-perf.test.ts` de F reste inchangé) ; la mesure
   sous Windows reste au propriétaire.
5. **R5 — EC-55 (coût dans les références, UC-19, UC-18)** : les références (baselines) capturent aussi le coût prévu
   quand le module Finances est configuré ; comparaison affichée ; aucun montant inventé ; **budget seulement**
   (`budget.ts` ; la charge et la capacité, CH-08 et CH-33, ne sont pas touchées).
6. **R6 — EC-45 (formats d'import restants)** : `.vcf` (lecture vCard commune `src/core/imports/vcard.ts`, que M
   réutilisera pour CardDAV), `.mpx`, XML de projet (MSPDI) ; vérification de l'UTF-16 de bout en bout (le décodage UTF-16 LE avec
   BOM est testé). **Déclarations des nouveaux formats dans un fichier nouveau, non branché**
   (`src/core/imports/formats-extra.ts`) : aucune modification des déclarations existantes ni de `docs/formats/MATRICE.md`
   (fichier de L) ; le branchement, la correction UTF-16 de la matrice et sa régénération sont faits par la coordination
   (NOUVEAU-V7-09). Lecture unique vCard, MPX et MSPDI, réutilisée en lecture seule par L et M (NOUVEAU-V7-10).
   `.mpp`, `.odb`, `.accdb` : hors mission (convertisseur et licence).
7. **R7 — `UC09.roles` (rôles de phase)** : **conception d'abord** (ADR dans cette fiche : rôles d'une phase, lien avec
   les rôles de comptes de K, attention au nom `RolesSchema` déjà pris par les rôles de champs) ; revue de la
   coordination ; contrat écrit par la coordination ; puis code.

**Critères** : `npm run verify` vert après chaque lot ; tout ce qui n'est vérifiable que sous Windows écrit « non
vérifié ».

## Fichiers attribués (seuls modifiables)

- R1 : `src/backend/modules/core/history.ts`, `src/renderer/features/projects/ProjectHistory.tsx`, `tests/integration/history-amont*.test.ts`, `tests/e2e/history-amont*.spec.ts`
- R2 : `src/core/domain/text.ts`, `src/core/studio/editing.ts`, `src/core/meetings/similarity.ts`, `src/core/meetings/config.ts`, `src/renderer/features/studio/ModulesEditor.tsx`, `src/core/portfolio/workload.ts`, `tests/unit/text*.test.ts`
- R4 : `src/core/portfolio/indicators.ts`, `src/backend/modules/portfolio/service.ts`, `tests/integration/portfolio-bench*.test.ts`, `scripts/bench/**`
- R5 : `src/core/domain/baselines.ts`, `src/backend/modules/core/baselines.ts`, `src/renderer/features/projects/BaselinesTab.tsx`, `src/core/finance/budget.ts`, `src/backend/modules/finance/service.ts`, `tests/integration/baselines-cost*.test.ts`, `tests/e2e/baselines-cost*.spec.ts`
- R6 : `src/core/imports/vcard.ts`, `src/core/imports/mpx.ts`, `src/core/imports/mspdi.ts`, `src/core/imports/formats-extra.ts` (nouveaux, non branchés), `src/backend/modules/imports/service.ts`, `src/renderer/features/imports/**`, `tests/unit/imports-*.test.ts`, `tests/integration/imports-*.test.ts`, `tests/e2e/imports-*.spec.ts` (nouveaux fichiers seulement)
- R7 (après la revue de l'ADR et le contrat) : `src/core/domain/method-validation.ts`, `src/core/studio/simulation.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/PhasesTab.tsx`, `tests/unit/phase-roles*.test.ts`, `tests/integration/phase-roles*.test.ts`, `tests/e2e/phase-roles*.spec.ts`
- `docs/chantiers/R-noyau.md`

## ADR-R7 — Rôles de phase (`UC09.roles`) — proposée, à revoir par la coordination

Statut : **proposée** (2026-09-30, chantier R). Aucun code avant la revue de cette ADR et le contrat écrit par la
coordination (demande R-4). Choix techniques réversibles ; rien ici n'est une règle métier d'une organisation.

**Contexte.** UC-09 : « composer phases, activités, livrables, jalons et rôles ». Existant vérifié : les rôles
d'espace de K (`access.*`, préréglage « valideur » avec `phases.decide`) ; aucun rôle déclaré par une méthode.
`RolesSchema` et `RoleKey` (`src/core/contracts/method.ts:244`) désignent déjà les rôles de **champs** (`start`,
`due`…) : collision de nom à éviter.

**Décision proposée.**
1. **Nom distinct** : `MethodDefinition.projectRoles?: ProjectRoleDef[]`, avec
   `ProjectRoleDef = { key, label, description? }` (clé au format `KEY_PATTERN`, libellé 1 à 120 caractères) ; aucun
   usage des mots `roles`/`RoleKey` dans les nouveaux noms (`ProjectRoleDef`, `projectRoleKey`).
2. **Référence depuis une phase** (facultative, additive) : `PhaseDef.ownerRole?: key` (qui pilote la phase) et
   `MilestoneDef.deciderRole?: key` (qui décide du jalon de sortie). Pas de matrice RACI complète au départ
   (extension possible plus tard sans casser : champ `contributorRoles?` éventuel).
3. **Attribution par projet** : un rôle de méthode est attribué, dans chaque projet, à une personne nommée (texte
   libre, comme les ressources) et, en option, à un compte de l'espace d'équipe (`accountId` de K) ; historique tracé.
   Stockage : table du noyau `project_role_assignments (project_id, role_key, person, account_id, rev)` — **nouvelle
   migration du noyau, écrite par la coordination** (règle 11 : aucune migration diffusée modifiée).
   API proposée : `phases.roles` (lecture : rôles de la méthode, attribution et phases concernées) et
   `phases.assignRole({ projectId, roleKey, person, accountId? })`.
4. **Effet : information, jamais un droit.** L'écran « Phases et jalons » affiche le pilote de chaque phase et le
   décideur attendu du jalon ; la décision de jalon reste permise selon les droits de K (`phases.decide`) ; si le
   décideur n'est pas la personne attribuée, la décision est acceptée et l'écart est **affiché et tracé** (aucun
   refus). Faire de ce rôle une condition bloquante relèverait des droits : décision réservée au propriétaire (R-03),
   non prise ici. L'association d'un rôle de méthode à un rôle d'espace reste une option de K (hors R7).
5. **Contrôles** (`method-validation.ts`, additifs : une méthode sans `projectRoles` est validée exactement comme
   avant — NOUVEAU-V7-12, G consulté) : clé de rôle en double → erreur ; `ownerRole`/`deciderRole` inconnu → erreur.
   **Simulation** (`simulation.ts`) : rôle déclaré jamais référencé → avertissement ; phase sans pilote quand la
   méthode déclare des rôles → information.
6. **Studio** (`ViewsPhasesEditor.tsx`) : liste des rôles de la méthode (ajout, libellé, retrait refusé s'il est
   référencé), choix du pilote et du décideur dans l'éditeur de phase.
7. **Migration de méthode** : un rôle retiré dans une nouvelle version garde ses attributions (jamais supprimées) et
   est signalé « rôle absent de la version » (même principe que les usages retirés, EC-22).

**Conséquences.** Contrat (`method.ts`, `api/core.ts` ou `api/phases`), migration et droits (`phases.assignRole` au
catalogue de K : nature `write`, portée projet) écrits par la coordination ; code de R ensuite dans ses fichiers R7 ;
la revue du moment C rejoue les tests de G (packs : `validateMethodDefinition`).

**Options écartées.** (a) Réutiliser `RolesSchema` : collision de sens. (b) Rôles de méthode = rôles d'espace de K :
lie la méthode à un espace, casse le partage des packs (UC-13). (c) Rôle bloquant au jalon : décision de droits
réservée au propriétaire.

## Demandes au coordinateur

### R-1 — Paramètre `includeIncomingLinks` de `history.list` (EC-14, lot R1)
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — commit (voir le journal, lot R1) — 2026-09-30T15:20Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « Ajouter au contrat `history.list` (`src/core/contracts/api/core.ts`, schéma d'entrée) le champ
  optionnel `includeIncomingLinks: z.boolean().optional()` ? »
- Contexte : EC-14 propose « liens entrants affichés en lecture seule dans l'historique du projet amont
  (`history.list` avec `includeIncomingLinks`), sans stockage en double ». Le service est prêt
  (`src/backend/modules/core/history.ts`, `HistoryListParams.includeIncomingLinks`, testé par
  `tests/integration/history-amont.test.ts`) : avec `projectId`, il ajoute les événements `link` d'autres projets dont
  `data.toProjectId` vaut ce projet ; l'événement garde le `projectId` du projet aval, donc `AccessService.filterResult`
  le masque si l'historique du projet aval n'est pas lisible (aucune modification des droits). Sans le champ au
  contrat, `app.call` et l'interface ne peuvent pas le passer (schéma `strictObject`).
- Options : (a) le champ optionnel ci-dessus, une ligne (recommandé) ; (b) une méthode distincte
  `history.incomingLinks` ; (c) lecture par l'interface de `links.list({ includeIncoming })` : perd les suppressions,
  écarté.
- Bloqué : la partie interface de R1 (`ProjectHistory.tsx` : appel avec le paramètre, ligne « dépendance entrante »
  lisible, e2e `tests/e2e/history-amont.spec.ts`) et le test par `app.call`.
- Peut continuer : lots R2, R4, R5, R6 ; R7 (conception).
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### R-2 — Comparaison du coût prévu dans `baselines.compare` (EC-55, lot R5)
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — commit (voir le journal, lot R5) — 2026-09-30T15:45Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « Ajouter à `BaselineComparison` (`src/core/contracts/entities.ts`) les champs
  `budgetCaptured: boolean` et `budget: BaselineBudgetComparison | null`, avec les types `BaselineBudgetSnapshot`,
  `BaselineBudgetChange` et `BaselineBudgetComparison` déplacés tels quels de `src/core/finance/budget.ts` vers le
  contrat ? »
- Contexte : depuis le lot R5, `baselines.capture` enregistre dans l'instantané (JSON, aucune migration) les totaux du
  budget quand la méthode en configure un (`budget: { currency, planned, committed, actual, envelope }`, mesures non
  configurées à `null`), sinon `budget: null`. `BaselineService.compareBudget` calcule déjà la comparaison (testée :
  `tests/integration/baselines-cost.test.ts`). Pour l'afficher (`BaselinesTab.tsx`), `baselines.compare` doit la
  renvoyer, ce que le type du contrat interdit aujourd'hui.
- Options : (a) les deux champs ci-dessus dans `BaselineComparison` (recommandé ; `budgetCaptured` faux pour une
  référence antérieure, comme `milestonesCaptured`) ; (b) une méthode distincte `baselines.compareBudget`.
- Bloqué : l'affichage de la comparaison du coût dans l'onglet « Références » et l'e2e `tests/e2e/baselines-cost.spec.ts`.
- Peut continuer : la capture (faite), lots R4, R6, R7 (conception).
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### R-3 — Formats `vcf`, `mpx`, `mspdi` dans `ImportSource.format` (EC-45, lot R6)
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — commit (voir le journal, lot R6) — 2026-09-30T16:05Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « Étendre `ImportSource.format` (`src/core/contracts/api/imports.ts`) de `'csv' | 'xlsx'` à
  `'csv' | 'xlsx' | 'vcf' | 'mpx' | 'mspdi'`, pour que R branche les lectures du lot R6 dans `imports.preview` et
  `imports.execute` (`src/backend/modules/imports/service.ts`, fichier de R) ? »
- Contexte : lectures écrites et testées (`src/core/imports/{vcard,mpx,mspdi}.ts`, `tests/unit/imports-formats-extra.test.ts`),
  toutes rendues au format `CsvTable` de la lecture CSV (mêmes correspondances, contrôles et plan) ; choix de la table
  MPX ou MSPDI (tâches, ressources) par les champs existants `sheets` et `sheet` de `ImportSource` (aucun autre champ
  nouveau) ; encodage : `decodeBytes` commun. Déclarations prêtes dans le fichier non branché
  `src/core/imports/formats-extra.ts` (état `untested`, à passer à `covered` après branchement et tests marqués).
- Options : (a) l'union étendue ci-dessus (recommandé) ; (b) un champ distinct `reader` ; (c) garder `csv` pour tout
  texte : faux pour l'utilisateur, écarté.
- Bloqué : le branchement dans le service, l'assistant d'import (`src/renderer/features/imports/**` : filtre du
  sélecteur de fichiers, libellé du format), les tests d'intégration marqués `formats:vcf:*` et `formats:mpp:*`, le
  passage des déclarations à `covered`.
- Peut continuer : R4, R7 (conception) ; lecture commune réutilisable dès maintenant par L et M (lecture seule).
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### R-4 — Contrat des rôles de phase (ADR-R7, lot R7)
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — commit (voir le journal, lot R7) — 2026-09-30T16:10Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « L'ADR-R7 de cette fiche est-elle acceptée, et la coordination écrit-elle le contrat
  (`ProjectRoleDef`, `MethodDefinition.projectRoles`, `PhaseDef.ownerRole`, `MilestoneDef.deciderRole`,
  `phases.roles`, `phases.assignRole`), la migration `project_role_assignments` et l'entrée du catalogue des droits ? »
- Contexte : ADR-R7 ci-dessus ; nom distinct de `RolesSchema` ; effet informatif seulement (aucun droit) ; contrôles
  additifs sans effet sur les méthodes existantes (NOUVEAU-V7-12).
- Options : (a) ADR telle quelle (recommandé) ; (b) sans attribution par projet (déclaration seule) ; (c) RACI complet.
- Bloqué : tout le code de R7.
- Peut continuer : le reste des lots.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décisions R-39, R-41).
- 2026-09-30T15:14Z : **LIV-20260930-LANCE-R reçu** (session du chantier R). Base vérifiée : branche
  `claude/chantier-r-noyau` créée depuis `origin/claude/cool-curie-c6snmd` au commit `7644a5a`.
- 2026-09-30T16:15Z — **R1 (EC-14)**, commit `766a6a7` : `HistoryService.list` accepte `includeIncomingLinks` (avec
  `projectId`, ajoute les événements `link` d'autres projets dont `data.toProjectId` vaut ce projet ; un seul
  événement stocké, `projectId` du projet aval conservé, donc filtré par les droits comme un événement de ce projet).
  Vérifié : `tests/integration/history-amont.test.ts` (3 tests) et `links.test.ts` inchangé. **Reste** : contrat
  (demande R-1), puis `ProjectHistory.tsx` (ligne « dépendance entrante ») et e2e `history-amont.spec.ts`.
- 2026-09-30T16:15Z — **R2 (CH-12, CH-15)**, commit `4f52046` : `stripAccents` et `foldText` ajoutés à
  `src/core/domain/text.ts` ; `slugify`, `normalizeLabel` construits dessus ; copies retirées de `editing.ts`
  (`uniqueRefPrefix`), `meetings/similarity.ts` (`tokens`), `portfolio/workload.ts` (`nameKey`),
  `portfolio/service.ts` (recherche des cibles) ; CH-15 : `MINUTES_KIND_LABELS` exporté de `src/core/meetings/config.ts`,
  copie du Studio retirée. Vérifié : `tests/unit/text-normalisation.test.ts` (équivalence avec des copies figées des
  anciens corps, corpus fixe + 5 000 textes aléatoires déterministes). **Choix réversible, à revoir** : « par ajouts
  seulement » lu comme « aucune fonction existante ne change de signature ni de sens » ; les corps de `slugify` et
  `normalizeLabel` réutilisent la fonction commune, l'équivalence est prouvée. Hors lot : copies de L
  (`documents/service.ts`, `documents/sources.ts`) et de `imports/convert.ts` non touchées.
- 2026-09-30T16:15Z — **R5 (EC-55)**, commit `8151ee2` (fait avant R4 : R4 demande une mesure sans charge concurrente) :
  `baselines.capture` enregistre `budget` dans l'instantané JSON (aucune migration) quand la méthode configure un
  budget (`snapshotBudget`, `src/core/finance/budget.ts`), sinon `null` ; `BaselineService.compareBudget` compare
  (écarts par mesure, enveloppe, devise changée sans écart calculé, référence antérieure « non capturé »). Vérifié :
  `tests/integration/baselines-cost.test.ts` (5 tests). **Reste** : contrat (demande R-2), affichage dans
  `BaselinesTab.tsx`, e2e.
- 2026-09-30T16:15Z — **R6 (EC-45)**, commits `1156497` (UTF-16) et `aa0cdaa` (lectures) : UTF-16 LE avec BOM vérifié de
  bout en bout (aperçu, encodage imposé ignoré devant le BOM, exécution, accents et emoji, relance rapprochée) ;
  UTF-16 BE et sans BOM désormais signalés par un problème bloquant (`looksLikeUtf16`, service de l'import) au lieu
  d'être lus comme illisibles ; lectures communes `vcard.ts`, `mpx.ts`, `mspdi.ts` (rendues au format `CsvTable`) ;
  déclarations non branchées `formats-extra.ts` (état `untested`). Vérifié : `tests/integration/imports-utf16.test.ts`
  (2), `tests/unit/imports-formats-extra.test.ts` (11). **Reste** : contrat (demande R-3), branchement, assistant,
  tests marqués. **Choix réversible, à revoir** : années MPX sur deux chiffres lues 2000–2069 / 1970–1999.
- 2026-09-30T16:15Z — **R7** : ADR-R7 proposée ci-dessus, demande R-4 ; aucun code.
- 2026-09-30T16:30Z — **Vérifié** : `npm run verify` sortie 0 sur `1156497` (typecheck, frontières, chevauchements
  « aucun chevauchement trouvé », Vitest 160 fichiers / 1901 tests réussis, 7 ignorés ; e2e 76 réussis, 1 ignoré) ;
  puis `npm run check` sortie 0 avec `aa0cdaa` et cette fiche (1912 tests réussis) — les lectures du lot R6 ne sont
  importées par aucun code construit, l'e2e n'en dépend pas. Aucune dépendance ajoutée (`npm run licenses` sans objet).
  **Reste à faire** : R4 (mesure et optimisation) ; interfaces de R1 et R5, branchement de R6 et code de R7 après les
  réponses R-1 à R-4.
