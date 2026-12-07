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

- R1 : `src/backend/modules/core/history.ts`, `tests/integration/history-amont*.test.ts`, `tests/e2e/history-amont*.spec.ts` — l'écran `ProjectHistory.tsx` est **transféré à U** le 2026-10-09 (mission MC119 : extraction de la table d'historique pour la vue copie ; la règle U4 « fichiers de R non modifiés » est levée pour ce fichier, coordination)
- R2 : `src/core/domain/text.ts`, `src/core/studio/editing.ts`, `src/core/meetings/similarity.ts`, `src/core/meetings/config.ts`, `src/renderer/features/studio/ModulesEditor.tsx`, `src/core/portfolio/workload.ts`, `tests/unit/text*.test.ts` — uniquement hors des fonctions cédées à SCR-A3 le 2026-10-25 (passage accordé par ORCH, P-6 ; chantier sans commit non intégré sur ces fichiers ; à prévenir à la reprise)
- R3 (registre `UC25.remplacer-export`, V7-08, LIV-20260930-1540-R) : `src/backend/util/export-target.ts`, `src/core/contracts/api/shell.ts` (ajout seul), `src/main/shell-handlers.ts`, `tests/unit/save-dialog*.test.ts`, `tests/e2e/save-dialog*.spec.ts`
- R4 : `src/core/portfolio/indicators.ts`, `src/backend/modules/portfolio/service.ts`, `tests/integration/portfolio-bench*.test.ts`, `scripts/bench/**`
- R5 : `src/core/domain/baselines.ts`, `src/backend/modules/core/baselines.ts`, `src/renderer/features/projects/BaselinesTab.tsx`, `src/core/finance/budget.ts`, `src/backend/modules/finance/service.ts`, `tests/integration/baselines-cost*.test.ts`, `tests/e2e/baselines-cost*.spec.ts`
- R6 : `src/core/imports/vcard.ts`, `src/core/imports/mspdi.ts`, lecture seule FORMATS pour les déclarations complémentaires (nouveaux, non branchés), service imports transféré à FORMATS pour ICS, écrans imports transférés à FORMATS pour ICS, `tests/unit/imports-*.test.ts`, `tests/integration/imports-*.test.ts`, `tests/e2e/imports-*.spec.ts` (nouveaux fichiers seulement)
- R7 (après la revue de l'ADR et le contrat) : `src/core/domain/method-validation.ts`, `src/core/studio/simulation.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/PhasesTab.tsx`, `tests/unit/phase-roles*.test.ts`, `tests/integration/phase-roles*.test.ts`, `tests/e2e/phase-roles*.spec.ts` — uniquement hors des fonctions et fichiers cédés à SCR-A1b / SCR-A4 le 2026-10-25 (passage accordé par ORCH, P-6 ; chantier sans commit non intégré sur ces fichiers ; à prévenir à la reprise)
- K-15 (R-9, option a, LIV-20261001-1200-R ; registre : CH-44, réponse R-10) : chemin transféré le 2026-10-12 (voir CORR-DATA/IDENTITE/AUDIO) (ajout seul de `recordedAs?`), `src/backend/modules/core/proposals.ts` (méthodes `recordReplicatedDecision`, `resetReplicatedDecision` seulement), `tests/integration/proposals-point-decision*.test.ts`
- U-6, U-8 (LIV-20261005-1430-R) : `src/core/contracts/api/portfolio.ts` (ajout seul du champ facultatif `exclusion` de `PortfolioTotal` ; registre : demande R-12)
- R-12 (b), REP-20261005-1500-R, autorisation bornée : `tests/unit/portfolio.test.ts` (attentes l. 150 et 153 seulement) et `tests/integration/portfolio.test.ts` (attente l. 53 seulement), fichiers de la coordination
- `docs/chantiers/R-noyau.md`

## ADR-R7 — Rôles de phase (`UC09.roles`) — proposée, à revoir par la coordination

Statut : **acceptée** telle quelle par la coordination (R-4, LIV-20260930-1845-R) ; réalisée le 2026-09-30 (voir le
journal). Écart de réalisation (choix réversible, à revoir) : attribution stockée dans une colonne JSON
`projects.role_assignments` (migration `core.0009_project_roles`) plutôt qu'une table nouvelle, pour ne pas modifier
les déclarations de réplication (coordination) ; `phases.roles` remplacé par le champ `roles` de `phases.overview`. Choix techniques réversibles ; rien ici n'est une règle métier d'une organisation.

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
   **Levée sur option, par jalon (D-288, D-289 Q3 ; mandat D-288, tranche j3, CH-332)** : l'auteur d'une méthode peut marquer
   un jalon (sortie, point ou clôture) « approbation réservée au rôle » (`approval: 'reserved'`, délégataires prévus
   `delegateRoles`). En espace d'équipe, seul le compte qui tient ce rôle, ou un délégataire avec un motif, approuve ou passe
   par exception ; les autres comptes ne peuvent qu'enregistrer un refus ; rôle non nommé : refus « Nommez le décideur »,
   sans repli de l'Administrateur (choix de la session, à confirmer) ; un compte ne se nomme pas lui-même à un rôle réservé.
   Sur un poste seul, la personne du poste décide et l'historique le note. Sans `approval`, le paragraphe ci-dessus vaut
   toujours.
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

## Note d'usage — exports sous un nom existant (R3, EC-51, V7-08)

Pour les responsables d'un export (L, N, G, M, coordination), à appliquer à leur moment B :

1. **Interface** : appeler `shell.chooseSaveTarget` (au lieu de `shell.chooseSaveFile`) ; résultat `null` →
   abandon ; sinon appeler le service d'export avec `path` et `overwrite: replaceConfirmed`.
2. **Service** : `const target = prepareExportTarget(path, { workspaceDir: s.info.directory, overwrite, what:
   'L’export', example: 'C:\\Dossier\\export.csv' })` (refus dans l'espace, dossier absent, dossier cible, nom
   existant sans `overwrite` → `CONFLICT` avec `details.path`) ; puis `writeExportFile(target, contenu, message)` ou
   `await copyExportFile(fichierProduit, target, message)` ; résultat `{ path, size, sha256, replaced }` ; si
   `replaced`, tracer le remplacement dans l'historique du module (l'aide n'écrit aucun historique).
3. **Si `CONFLICT` quand même** (fichier apparu entre-temps, ou appel sans confirmation) : afficher « Le fichier
   « nom » existe déjà. » avec un bouton explicite « Remplacer », qui rappelle le service avec `overwrite: true` ;
   « Annuler » ne change rien. Un fichier protégé en écriture n'est jamais remplacé (`CONFLICT`, message dédié) ; ce
   que le remplacement garde ou perd selon le système : point 6 (MC57-R-3).
4. Paramètre commun des services : `overwrite?: boolean` (motif existant de `packs.export` et des paquets du Studio).
5. **Extension (MC18-VSDX-7)** : option facultative `extension: '.vsdx'` de `prepareExportTarget`, qui complète le nom
   choisi s'il ne porte pas cette extension (la fenêtre GTK ne l'ajoute pas) ; à passer par chaque responsable
   d'export. **Limite** : sans cette option, l'extension n'est pas imposée. Nom complété déjà existant : `CONFLICT`
   (rien remplacé) **quel que soit `overwrite`**, la confirmation de la fenêtre portant sur le nom choisi (MC20-R-3,
   corrigé le 2026-10-01 : la version précédente remplaçait avec `overwrite: true`). « graphe. » donne « graphe..vsdx ».
6. **Droits au remplacement, Windows et POSIX (MC55-R-3, MC58-R-3, limites)** : sous Windows, seul l'attribut lecture
   seule est garanti (fichier protégé jamais remplacé ; sous POSIX, la garde vérifie seulement le bit d'écriture du
   propriétaire, `0o200`, et non le droit d'écriture du processus, MC60-R-2, MC61-R-1) ; le renommage donne au fichier remplacé les ACL et attributs du temporaire : ACL explicites, attributs
   caché ou système de l'ancien fichier ne sont pas reportés. Non vérifié sous Windows. Limites voisines (MC56-R-2) :
   sous Windows, un fichier protégé seulement par une ACL (sans l'attribut lecture seule) n'est pas vu comme protégé
   par Node : hypothèse non vérifiée, le renommage échoue alors ou réussit selon le droit de suppression (« Supprimer » sur le fichier, ou « Supprimer les sous-dossiers et les fichiers » sur le dossier, MC57-R-1, MC58-R-1), sans message dédié ; fichier gardé ouvert par un autre programme (comme Excel) : hypothèse, le remplacement échoue avec un message générique (MC58-R-4, MC60-R-1 ; message réel à relever en recette, étape F12) ; sous POSIX, seul
   le mode (`0o777`) est copié : bit setgid ou setuid, propriétaire, groupe, attributs étendus et liens physiques de l'ancien fichier sont perdus (MC57-R-2) ; pour un lien physique, l'autre nom garde l'ancien contenu (MC58-R-2).
7. **Lien symbolique pendant (MC18-VSDX-8)** : refusé dès `prepareExportTarget` (`CONFLICT`, « … est un lien vers un
   emplacement absent : rien n'a été écrit. Choisissez un autre nom. »), même confirmé.

## Commandes de mesure du portefeuille (RW-R-2 ; MC55-R-1, MC56-R-4)

Linux ou macOS (une ligne) :

```sh
PORTFOLIO_BENCH=1 PORTFOLIO_BENCH_SIZES="5x100,12x250,30x400,60x500" npx vitest run tests/integration/portfolio-bench.test.ts -t "RW-R-2" --disableConsoleIntercept --silent=false
```

PowerShell (une ligne ; variables retirées à la fin) :

```powershell
$env:PORTFOLIO_BENCH="1"; $env:PORTFOLIO_BENCH_SIZES="5x100,12x250,30x400,60x500"; npx vitest run tests/integration/portfolio-bench.test.ts -t "RW-R-2" --disableConsoleIntercept --silent=false; Remove-Item Env:PORTFOLIO_BENCH, Env:PORTFOLIO_BENCH_SIZES
```

La garde de l'invalidation (MC55-R-2) ne tourne qu'avec `PORTFOLIO_BENCH=1` (MC56-R-1) ; le test permanent « synthèse
gardée tant que la base ne change pas » du même fichier couvre l'invalidation dans `npm run verify`.

## K-15 — décision d'une proposition prise au point, enregistrée par le noyau (écrite, révision 3)

Statut : **écrite** (2026-10-01, chantier R ; révision 3 après MC17-R-5 et la réponse R-9, option a) ; branchement par K
dans son fichier. Choix réversibles, à revoir.

- **Forme** : méthodes de **service** du noyau (`ProposalService`, `src/backend/modules/core/proposals.ts`), sans
  méthode d'API, appelées par la synchronisation de K dans son opération de réception. Elles remplacent les écritures
  directes de K dans `src/backend/modules/sync/service.ts`, méthode `alignReceivedDecision` (lignes 1024 à 1087 à la
  fusion `6221106` : `UPDATE proposals` l. 1049 et 1062, `INSERT INTO events` l. 1071) — **remplacement à faire par K**.
- **`recordReplicatedDecision(params: ReplicatedDecision): ReplicatedDecisionResult`**, `ReplicatedDecision` =
  `{ id, status: 'accepted' | 'rejected', decidedBy: { accountId, name }, decidedAt, pointOperationId, decisionMode?,
  decisionRef?, note?, resultItemId? }`, résultat `{ proposal, previous, changed }`.
- **Règles (MC17-R-5)** : une transaction ; proposition inconnue → `NOT_FOUND` ; **idempotence sur l'opération du
  point** : `decision_operation` = `pointOperationId` et même statut → rien n'est écrit (`changed: false`) ;
  **une décision locale contraire est remplacée** (« acceptée ici, rejetée au point » : la décision du point fait foi),
  **jamais de `CONFLICT`**, et l'état local d'avant est rendu (`previous` : statut, date, auteur, objet, mode, opération)
  pour que K le présente ; colonnes écrites : `status`, `decided_at`, `decided_by`, `decision_note`, `result_item_id`
  (acceptation seulement), `decision_mode`, `decision_ref` (mode `policy` seulement), `decision_operation` =
  `pointOperationId`. Aucun contenu appliqué (ni objet créé ni modifié ; un objet déjà créé ici est gardé).
- **Historique** : `session.record()` (écouteurs avertis), action cohérente avec le noyau : `accepted`, `rejected`, ou
  `policy_applied` en mode `policy` ; heure et auteur du point par `recordedAs` (R-9), auteur « *nom* — décision reçue
  du point » ; données `{ note, receivedFromPoint: true, syncOperation, replaced? (statut local remplacé), mode/policy? }` ;
  corrélation = la proposition. **Pas de renvoi au point** : appel dans l'opération de réception de K, même crochet de
  capture que ses autres écritures de réception — **à confirmer par K** en rejouant ses tests de synchronisation.
- **Même statut, autre opération du point (MC18-R-2, règle de la coordination, choix réversible)** : rien n'est
  remplacé (objet résultat, auteur, date, note locaux gardés ; aucune ligne d'historique) ; seule `decision_operation`
  reçoit l'opération du point ; `changed: false`. Testé (mutation : branche retirée → **détectée**). **Précision
  MC19-R-2** (coordination, choix réversible) : rien du tout n'est écrit si la proposition porte déjà une opération
  (du point ou d'une politique) ou si la décision locale vient d'une politique ; testé (mutation : écriture toujours
  faite → **détectée**).
- **Libellé proposé pour `reset_from_point` (MC18-R-3)** : « Décision remise en attente (décision reçue du point) »,
  à ajouter par la coordination aux tables de libellés de l'historique (`history-text.ts`, `JournalPage.tsx`).
- **`resetReplicatedDecision({ id, pointOperationId, decidedBy, at })`** : remise « en attente » (chemin de K « rejetée
  ici, acceptée au point » avant rejeu), colonnes de décision effacées, action `reset_from_point`, idempotente (déjà en
  attente : rien), rend `previous`.
- **`RecordInput.recordedAs?`** (`src/backend/workspace/session.ts`, ajout seul autorisé par R-9) : absent, heure et
  auteur du poste (comportement inchangé).
- **Vérifié** : `tests/integration/proposals-point-decision.test.ts` (6 tests : colonnes, heure et auteur du point,
  aucun objet, écouteurs ; idempotence ; décision contraire remplacée sans `CONFLICT`, `previous` rendu ; mode
  `policy_applied` ; remise en attente tracée et idempotente puis acceptation, `NOT_FOUND` ; sans `recordedAs`, auteur
  local ; même statut, autre opération ; opération déjà portée, politique). **Branchement** : fait par K
  (`sync/service.ts`, intégré à l'assemblage `20825d9`) ; commentaire de la méthode mis à jour (« appelée par… »,
  MC19-R-5) ; l'appel de K pour le même statut (MC19-K-1) est à faire par K.

## Demandes au coordinateur

### R-1 — Paramètre `includeIncomingLinks` de `history.list` (EC-14, lot R1)
- Statut : répondue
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
- Réponse en vigueur : option (a), LIV-20260930-1845-R (2026-09-30, `docs/coordination/reponses/REP-20260930-1845-VAGUE7.md`) : champ ajouté au contrat par R, seul modificateur jusqu'à l'intégration ; **fait** le 2026-09-30 (journal : R1 terminé — `history.list.includeIncomingLinks` dans `core.ts`, ligne « Dépendance entrante » de `ProjectHistory.tsx`, e2e `history-amont.spec.ts`)
- Historique des réponses : LIV-20260930-1845-R, option (a)

### R-2 — Comparaison du coût prévu dans `baselines.compare` (EC-55, lot R5)
- Statut : répondue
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
- Réponse en vigueur : option (a), LIV-20260930-1845-R (2026-09-30, REP-20260930-1845-VAGUE7) : champs `budgetCaptured` et `budget` ajoutés à `BaselineComparison` par R ; **fait** le 2026-09-30 (journal : R5 terminé — contrat `entities.ts`, types déplacés tels quels, `baselines.compare` les renvoie, tableau « Coût prévu (budget) » dans l'onglet « Références », e2e `baselines-cost.spec.ts`)
- Historique des réponses : LIV-20260930-1845-R, option (a)

### R-3 — Formats `vcf`, `mpx`, `mspdi` dans `ImportSource.format` (EC-45, lot R6)
- Statut : répondue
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
- Réponse en vigueur : option (a), LIV-20260930-1845-R (2026-09-30, REP-20260930-1845-VAGUE7) : `ImportSource.format` étendu à `'csv' | 'xlsx' | 'vcf' | 'mpx' | 'mspdi'` par R ; **fait** le 2026-09-30 (journal : R6 branché — service, assistant, tests marqués `formats:vcf:*` et `formats:mpp:*`, déclarations `formats-extra.ts` à `covered`)
- Historique des réponses : LIV-20260930-1845-R, option (a)

### R-4 — Contrat des rôles de phase (ADR-R7, lot R7)
- Statut : répondue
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
- Réponse en vigueur : option (a), LIV-20260930-1845-R (2026-09-30, REP-20260930-1845-VAGUE7) : ADR-R7 acceptée telle quelle, priorité la plus basse ; contrat, migration `core.0009_project_roles` et code réalisés par R le 2026-09-30 (journal : R7 réalisé) ; entrée du catalogue des droits ajoutée ensuite par K (`4a75ee7`, demande R-8)
- Historique des réponses : LIV-20260930-1845-R, option (a)

### R-5 — Tri du tableau de bord et variante « portefeuille » de `computeCockpit` (EC-19, lot R4)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — commit (voir le journal, lot R4) — 2026-09-30T16:50Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « La coordination applique-t-elle dans `src/core/domain/cockpit.ts` (fichier de la coordination)
  le remplacement de `a.ref.localeCompare(b.ref, 'fr', { numeric: true })` par un comparateur créé une fois
  (`const REF_ORDER = new Intl.Collator('fr', { numeric: true })`, `REF_ORDER.compare(a.ref, b.ref)`), ou confie-t-elle
  ce fichier à R le temps du lot R4 ? »
- Contexte : profil CPU de `portfolio.overview` (30 projets × 400 objets, 10 appels) : `computeCockpit` ≈ 40 % du
  temps, dont `byDateThenRef` seul ≈ 55 ms par appel (un comparateur `Intl` recréé à chaque comparaison). Mesuré avec
  ce correctif appliqué localement puis retiré (jamais commité) : après une écriture, 261 → 225 ms (30 × 400) et
  705 → 549 ms (60 × 500) ; `tests/unit/cockpit*` et `portfolio.test.ts` verts. Ordre identique par définition
  (`localeCompare` avec les mêmes paramètres régionaux et options équivaut à `Intl.Collator#compare`). Autres pistes
  mesurées, dans des fichiers qui ne sont pas à R : éviter pour le portefeuille le calcul des alertes (`evaluateRules`)
  et de la prochaine action, inutilisés par `computeProjectRow` (paramètre facultatif de `computeCockpit`) ; lecture des
  phases sans évaluation des prérequis de chaque jalon (`phases.overview` ≈ 34 ms, `src/backend/modules/core/phases.ts`,
  fichier de R au lot R7 seulement) ; conversion des lignes d'objets (`toItem`, `core/items.ts`).
- Options : (a) la coordination applique le correctif d'une ligne (recommandé) ; (b) `cockpit.ts` confié à R
  (CH-40 étendu) avec équivalence prouvée par les tests existants ; (c) rien : le seuil de 200 ms reste dépassé à froid
  sur les gros jeux générés.
- Bloqué : la baisse du temps « à froid » (après une écriture).
- Peut continuer : tout le reste ; le cache du lot R4 couvre déjà le cas sans changement.
- Réponse en vigueur : option (b), LIV-20260930-1845-R (2026-09-30, REP-20260930-1845-VAGUE7) : `src/core/domain/cockpit.ts` confié à R pour le seul remplacement du comparateur ; **fait** le 2026-09-30 (journal : `Intl.Collator('fr', { numeric: true })` créé une fois pour `byDateThenRef`, ordre identique, tests existants verts)
- Historique des réponses : LIV-20260930-1845-R, option (b)

### R-6 — Entrée du catalogue des droits pour `shell.chooseSaveTarget` (EC-51, lot R3, V7-08)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — commit (voir le journal, lot R3) — 2026-09-30T17:20Z, révisée à 17:50Z après LIV-20260930-1540-R
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « La coordination fait-elle ajouter par K, dans `src/core/access/catalog.ts`, l'entrée
  `'shell.chooseSaveTarget': always('Choisir où enregistrer un export', 'workspace', POSTE)` (même règle que
  `shell.chooseSaveFile`), et accepte-t-elle la ligne de bouchon ajoutée par R dans
  `src/backend/modules/shell/index.ts` ? »
- Contexte : LIV-20260930-1540-R autorise R à ajouter la méthode au contrat `shell.ts` et son gestionnaire (faits) ;
  le type `Handlers<keyof ShellApi>` impose aussi le bouchon hors Electron : R a ajouté la seule ligne
  `'shell.chooseSaveTarget': unsupported` (fichier de la coordination, choix réversible, annoncé ici). Sans entrée au
  catalogue, la méthode suit la règle par défaut (`status: 'default'`), plus restrictive en espace d'équipe que
  `shell.chooseSaveFile` : sûr, mais incohérent.
- Options : (a) entrée `always` par K (recommandé) ; (b) laisser la règle par défaut.
- Bloqué : rien côté R (la méthode fonctionne en espace personnel ; en équipe, selon la règle par défaut).
- Peut continuer : tout.
- Réponse en vigueur : option (a), LIV-20260930-1845-R (2026-09-30, REP-20260930-1845-VAGUE7) : entrée ajoutée au catalogue par K, même règle que `shell.chooseSaveFile` (`'shell.chooseSaveTarget': always('Choisir l'emplacement d'un enregistrement', 'workspace', POSTE)`, `src/core/access/catalog.ts`) ; bouchon d'une ligne de `shell/index.ts` accepté
- Historique des réponses : LIV-20260930-1845-R, option (a)

### R-7 — Export de `publishWithoutReplace` (`src/backend/util/files.ts`) pour `writeExportFile` (revue MC10, mineur)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — 2026-09-30T19:31Z (heure réelle, `date -u`)
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « La coordination exporte-t-elle `publishWithoutReplace(temp, target)` de `src/backend/util/files.ts`
  (fonction privée utilisée par `copyFileAtomic`), pour que `writeExportFile` publie sans jamais remplacer quand le
  remplacement n'est pas confirmé ? »
- Contexte : revue du moment C (mineur) : entre le contrôle d'existence et le renommage de `writeFileAtomic`, un fichier
  apparu par un autre programme serait remplacé. Le fermer sans cette fonction exigerait d'en recopier la logique (seconde
  implémentation). La fenêtre reste documentée dans `export-target.ts`.
- Options : (a) export de la fonction (recommandé) ; (b) option `noReplace` dans `writeFileAtomic`.
- Bloqué : la fermeture de cette fenêtre.
- Peut continuer : tout.
- Réponse en vigueur : option (a), LIV-20260930-2130-R (relance MC11, `docs/coordination/reponses/REP-20260930-2130-MC11.md`) : `publishWithoutReplace` exportée par la coordination (`6159cfa`) ; appliquée par R le 2026-09-30 (journal : `writeExportFile` publie sans jamais remplacer quand le remplacement n'est pas confirmé ; test : lien cassé apparu au dernier moment → `CONFLICT`, lien intact)
- Historique des réponses : LIV-20260930-2130-R, option (a)

### R-8 — Entrée du catalogue des droits pour `phases.assignRole` (QA-06, à coordonner avec K)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — 2026-10-01T00:21Z (heure réelle)
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`) ; à transmettre au chantier K
- Question exacte : « K ajoute-t-il dans `src/core/access/catalog.ts`
  `'phases.assignRole': w('Attribuer un rôle de projet', 'milestones', project())`, sur le modèle de `phases.plan` et
  `phases.decide` (nature écriture, groupe des jalons, portée projet) ? »
- Contexte : QA-06 (LIV-20261001-0045-R) ; `phases.assignRole` écrit seulement une information (aucun droit donné),
  tracée dans l'historique du projet, refusée sur un projet clos ; sans entrée, la règle par défaut (« accordée
  seulement par une permission explicite ») refuse l'attribution au responsable du projet en espace d'équipe.
- Options : (a) l'entrée ci-dessus (recommandé) ; (b) groupe propre « rôles du projet ».
- Bloqué : rien côté R.
- Peut continuer : tout.
- Réponse en vigueur : LIV-20261001-0125-R (revue MC14-R, MC14-R-2) : entrée ajoutée par K (`4a75ee7`), même libellé, nature écriture, portée projet ; groupe `projects` gardé au lieu de `milestones` (choix réversible de la coordination)
- Historique des réponses : aucune

### R-9 — Option `recordedAs` de `session.record()` (K-15, MC16-K-5)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — 2026-10-01 (heure réelle au journal)
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « La coordination ajoute-t-elle à `RecordInput` (`src/backend/workspace/session.ts`) l'option
  facultative `recordedAs?: { at: string; actorId: string | null; actorName: string }`, utilisée par
  `recordReplicatedDecision` pour écrire la ligne d'historique d'une décision reçue du point avec l'heure et l'auteur du
  point, par le chemin normal (`session.record()`, écouteurs avertis) ? »
- Contexte : proposition K-15 révisée ci-dessus ; sans l'option, la méthode devrait écrire dans `events` hors de
  `session.record()` (comme K aujourd'hui), ou dater la ligne de l'heure locale (inexact).
- Options : (a) l'option ci-dessus (recommandé) ; (b) heure et auteur locaux, ceux du point en données ; (c) écriture
  directe dans `events` par R (écouteurs non avertis).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : option (a), LIV-20261001-1200-R (2026-10-01T11:48Z) : ajout seul de `recordedAs?` à `RecordInput`,
  comportement inchangé sans l'option, écouteurs avertis, testé. Fait (voir K-15).
- Historique des réponses : LIV-20261001-1200-R, option (a).

### R-10 — Registre : `proposals.ts` et `session.ts` dans CH-40 (K-15, contrôle des chevauchements)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — 2026-10-01T12:05Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « La coordination ajoute-t-elle `src/backend/modules/core/proposals.ts` (méthodes K-15 seulement) et
  `src/backend/workspace/session.ts` (ajout seul de `recordedAs?`) à la liste de CH-40 dans
  `REGISTRE_RESPONSABILITES.md` ? »
- Contexte : modifications autorisées par LIV-20261001-1200-R (R-9, option a). `check-overlaps --chantier R` : avec ces
  fichiers dans la fiche, « Bloquants déjà connus (2) » (régression de CH-19 sur `proposals.ts`) ; sans eux,
  « Bloquants nouveaux (2) » (`HORS_ATTRIBUTION`). Seul le registre (coordination) lève le verdict. Choix réversible, à
  revoir : fichiers gardés dans la fiche.
- Options : (a) ajout à CH-40 (recommandé) ; (b) nouvelle entrée du registre pour K-15.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : option (b), LIV-20261001-1330-R : entrée **CH-44** du registre, placée avant CH-19 (méthodes
  K-15 de `proposals.ts`, `recordedAs` de `session.ts`).
- Historique des réponses : LIV-20261001-1330-R, option (b).

### R-11 — Banc `portfolio-perf.test.ts` de F : mesures du cache (RW-R-2)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — 2026-10-04T13:31Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « RW-R-2 vise `tests/integration/portfolio-perf.test.ts`, attribué à F (`UC21.performance`) et non au
  chantier R (fiche : « le banc de F reste inchangé »). La coordination autorise-t-elle R à modifier ce fichier, ou
  s'en tient-elle au banc de R (`portfolio-bench.test.ts`, mesure « RW-R-2 » ajoutée) ? »
- Contexte : choix réversible, à revoir : la mesure séparée (premier calcul après une vraie écriture, appels répétés,
  seuil de 200 ms) est faite dans le banc de R, fichier attribué ; le banc de F n'est pas modifié.
- Options : (a) s'en tenir au banc de R (recommandé : pas de second banc pour la même mesure) ; (b) R modifie aussi
  `portfolio-perf.test.ts` (même mesure séparée) ; (c) F le modifie.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : option (a), LIV-20261004-1425-R (choix R-42 de la coordination) : la mesure séparée reste dans
  `portfolio-bench.test.ts` ; le banc de F (chantier clos) n'est pas modifié.
- Historique des réponses : LIV-20261004-1425-R, option (a).

### R-12 — Portefeuille, U-6 : champ `exclusion` du contrat et deux textes figés par les tests de la coordination
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — 2026-10-05T14:22Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « (1) La coordination inscrit-elle au registre l'ajout du champ facultatif `exclusion` à
  `PortfolioTotal` (`src/core/contracts/api/portfolio.ts`, fait par R pour U-6) ? (2) Met-elle à jour, dans ses tests
  `tests/unit/portfolio.test.ts` (l. 150, 153 : la phrase d'exclusion attendue dans `rule`) et
  `tests/integration/portfolio.test.ts` (l. 53 : « La méthode du projet ne configure pas le module Risques. »), les
  attentes, pour que R retire la phrase d'exclusion de `rule` (elle est dans `exclusion`) et raccourcisse cette raison
  (« Sans objet : la méthode n'a pas de registre des risques. ») ? »
- Contexte : choix réversible, à revoir : en attendant, la phrase d'exclusion reste aussi en fin de `rule` (doublon si
  l'écran affiche les deux) et la raison des risques est gardée telle quelle ; tests de R : exception nommée.
- Options : (a) la coordination met à jour ses deux tests et le registre, R retire ensuite les doublons ; (b) R est
  autorisé à modifier ces deux tests ; (c) textes gardés.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20261005-1500-R (LIV-20261005-1530-R, choix réversible R-42) : (1) ajout de `exclusion?`
  ratifié après coup, inscrit dans `CONTRACTS.md`, le contrat reste à la coordination (un prochain besoin de contrat
  passe d'abord par une demande, MC72-R-2) ; (2) option (b), autorisation bornée à trois attentes, faite le
  2026-10-05 (journal).
- Historique des réponses : REP-20261005-1500-R.

### R-13 — Guide du ton dans les écrans d'import : libellés figés par des tests de la coordination
- Statut : répondue (option a : autorisation bornée) — `docs/coordination/reponses/REP-20261007-2300-R-13.md` ; mise en œuvre = lot prêt pour un agent rôle R
- Répondant attendu : coordination
- Pris en charge par : réponse de la coordination locale (reprise Devin, 2026-10-07)
- Posée par : chantier R — session du chantier R — branche claude/chantier-r-noyau — 2026-10-05T15:17Z
- Session destinataire : session du chantier R (branche `claude/chantier-r-noyau`)
- Question exacte : « Pour appliquer `docs/ergonomie/TON.md` et `GLOSSAIRE.md` à mes écrans d'import
  (`features/imports/**` : « Type d'objet à importer » → « Type d'élément à importer » ; « créé(s) », « ligne(s) »,
  « document(s) », « objet(s) » → `plural()`), la coordination met-elle à jour, ou m'autorise-t-elle à mettre à jour,
  les attentes de ses tests qui citent ces libellés : `tests/e2e/imports.spec.ts` (l. 63, 107, 109, 141, 144, 154,
  193, 194, 220, 221, 267, 268, 290) ? (Le résumé d'historique « Import de … : 4 créé(s) » vient du service d'import,
  mon fichier aussi.) »
- Contexte : choix réversible, à revoir : sans cette mise à jour, `npm run verify` échouerait ; libellés gardés. Mes
  propres essais (`tests/e2e/imports-formats-extra.spec.ts`, l. 63-64) seront mis à jour dans la même poussée.
- Options : (a) autorisation bornée à ces attentes, R fait tout dans une poussée ; (b) la coordination met ses tests à
  jour après ma poussée ; (c) libellés gardés.
- Bloqué : le ton des écrans d'import.
- Peut continuer : tout le reste.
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
- 2026-09-30T16:55Z — **R4 (EC-19)** : banc nouveau `tests/integration/portfolio-bench.test.ts` (équivalence toujours
  exécutée : `portfolio.overview` identique à la composition directe des fonctions pures ; mesure sous
  `PORTFOLIO_BENCH=1`), jeu de données `scripts/bench/portfolio-data.ts`, lanceur Electron
  `scripts/bench/portfolio-electron.mjs` ; banc de F inchangé. Profil CPU : `computeCockpit` (tri `localeCompare`),
  lecture des objets, `phases.overview` — hors des fichiers de R (demande R-5). Optimisation dans les fichiers de R
  (`portfolio/service.ts`) : **synthèse gardée tant que la base ne change pas** (marque `total_changes()` +
  `PRAGMA data_version`, date du jour, filtre ; copie rendue), invalidée par toute écriture locale ou d'une autre
  connexion (testé). **Mesures** (conteneur Linux, jeux générés, médiane de 7) :

  | Jeu | Moteur | Sans changement | Après une écriture |
  |---|---|---:|---:|
  | 30 × 400 (12 000 objets) | Node 24 (Vitest) | 5,1 ms (avant : 266 ms) | 261 ms |
  | 60 × 500 (30 000 objets) | Node 24 (Vitest) | 7,1 ms | 705 ms |
  | 30 × 400 | Electron 44.4.5 (Node 24.21.0) | 2,3 ms | 243 ms |
  | 60 × 500 | Electron 44.4.5 | 6,8 ms | 672 ms |

  **Limites** : le seuil de 200 ms reste dépassé **après une écriture** sur ces jeux générés (le calcul complet est
  refait) ; correctif mesuré du tri (−14 % et −22 %) proposé à la coordination (R-5) ; mesure sous Windows : non
  vérifiée (propriétaire, même lanceur). `indicators.ts` non modifié : aucun gain possible sans seconde implémentation
  des règles du tableau de bord. **Choix réversible, à revoir** : cache en mémoire par session, une seule entrée.
- 2026-09-30T17:20Z — Branche de coordination fusionnée (`09cba6d`). **R3 débloqué** par la coordination (V7-08,
  LIV-20260930-1540-R ; texte du message non reçu dans cette session à cette heure, contenu lu dans
  `REGISTRE_DECISIONS.md` et la ligne `UC25.remplacer-export` du registre). Fait : aide commune
  `src/backend/util/export-target.ts` (jamais dans l'espace, remplacement seulement confirmé, atomique, fichier
  protégé jamais remplacé, droits gardés, `replaced` rendu pour la trace ; réutilise `writeFileAtomic` et
  `copyFileAtomic`) ; `chooseSaveTarget` dans `src/main/shell-handlers.ts` (Windows, macOS : confirmation de la
  fenêtre du système ; ailleurs, l'application demande « Remplacer / Annuler »). Vérifié :
  `tests/unit/save-dialog-export-target.test.ts` (6), `tests/unit/save-dialog-handler.test.ts` (3, fenêtres
  simulées). **Non vérifié** : fenêtres natives de Windows et macOS (recette). **Reste** : demande R-6, puis
  enregistrement du gestionnaire et e2e ; la migration de chaque export revient à son responsable.
  **Choix réversible, à revoir** : sous Linux, confirmation par l'application (la fenêtre GTK ou le portail ne
  garantissent pas la question).
- 2026-09-30T17:35Z — **Vérifié** : `npm run verify` sortie 0 sur `9fe9bd7` (fusion de la coordination `09cba6d` comprise ;
  chevauchements « aucun chevauchement trouvé » ; Vitest 164 fichiers, 1923 tests réussis, 8 ignorés ; e2e 76 réussis,
  1 ignoré).

2026-10-29 — **Annonce d'ORCH (P-6) : passage accordé à K-LIBRE-COLONNES** (D-63, D3 intégrée) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/K-LIBRE-COLONNES.md` : `src/core/studio/simulation.ts` (part de R, phrases seulement). Passage limité à ce que la fiche K-LIBRE écrit (« uniquement … ») ; aucune session ne tourne pour R-noyau.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à F3-RELAIS-PROJET** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/F3-RELAIS-PROJET.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour R-noyau.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL1B-RAPPELS-KANBAN** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL1B-RAPPELS-KANBAN.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour R-noyau.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL2-MENUS-TABLEAU-COLONNE** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL2-MENUS-TABLEAU-COLONNE.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour R-noyau.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à CORR-VERSION-PROJET** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/CORR-VERSION-PROJET.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour R-noyau.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL3-FILTRES-COMPLETS** (D-63) pour `src/core/contracts/api/shell.ts` (deux méthodes du réglage des touches seulement), `src/main/shell-handlers.ts` et `src/main/main.ts` (câblage seulement), « uniquement » ce que `docs/chantiers/TL3-FILTRES-COMPLETS.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour R.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F1B-SIGNATURE-FICHIER** (D-63, suite de F1A, F2 et F3 ; D-87 (4), D-88 et D-94 du propriétaire : les fichiers du projet sont signés) pour `src/core/contracts/api/core.ts` (uniquement l'entrée `project_signer_out` ajoutée en fin de `HISTORY_KINDS`), « uniquement » ce que `docs/chantiers/F1B-SIGNATURE-FICHIER.md` écrit dans « Fichiers attribués » (ajouts en fin de liste) ; aucune session ne tourne pour R.

## Compte rendu d'étape (2026-09-30T17:35Z) — mission non terminée, en attente des réponses R-1 à R-6

| Lot | UC | État | Fichiers | Vérification |
|---|---|---|---|---|
| R1 EC-14 | UC-21 | service fait ; interface bloquée (R-1) | `src/backend/modules/core/history.ts` | `tests/integration/history-amont.test.ts` |
| R2 CH-12, CH-15 | transversal | fait | `src/core/domain/text.ts`, `studio/editing.ts`, `meetings/similarity.ts`, `meetings/config.ts`, `studio/ModulesEditor.tsx`, `portfolio/workload.ts`, `portfolio/service.ts` | `tests/unit/text-normalisation.test.ts` (équivalence) |
| R3 EC-51 | UC-25, UC-27, UC-03 | aide, contrat et méthode `shell.chooseSaveTarget` faits (LIV-20260930-1540-R) ; migration des exports : leurs responsables ; catalogue : R-6 | `src/backend/util/export-target.ts`, `src/main/shell-handlers.ts`, `src/core/contracts/api/shell.ts`, `src/backend/modules/shell/index.ts` (une ligne) | `tests/unit/save-dialog-*.test.ts`, `tests/e2e/save-dialog.spec.ts` |
| R4 EC-19 | UC-21 | cache fait ; temps « à froid » dépendant de R-5 | `src/backend/modules/portfolio/service.ts`, `scripts/bench/**` | `tests/integration/portfolio-bench.test.ts` ; mesures Node et Electron ci-dessus |
| R5 EC-55 | UC-19, UC-18 | capture et comparaison faites ; affichage bloqué (R-2) | `src/core/finance/budget.ts`, `src/backend/modules/core/baselines.ts` | `tests/integration/baselines-cost.test.ts` |
| R6 EC-45 | UC-06 | UTF-16 de bout en bout fait ; lectures faites ; branchement bloqué (R-3) | `src/core/imports/{vcard,mpx,mspdi,formats-extra}.ts`, `src/backend/modules/imports/service.ts` | `tests/integration/imports-utf16.test.ts`, `tests/unit/imports-formats-extra.test.ts` |
| R7 UC09.roles | UC-09 | ADR-R7 proposée ; aucun code (R-4) | cette fiche | — |

**Limites** : aucun UC n'est déclaré « vérifié » par ce compte rendu (interfaces manquantes pour R1, R3, R5, R6 ;
seuil de 200 ms dépassé à froid pour R4) ; rien n'est vérifié sous Windows (fenêtres natives d'enregistrement,
mesure du portefeuille : propriétaire, `node scripts/bench/portfolio-electron.mjs`). Aucune dépendance nouvelle.
**Questions ouvertes** : R-1 à R-6 (coordination).
- 2026-09-30T17:50Z — **LIV-20260930-1540-R reçu** (message déclenché à 15:27:02Z, lu à 17:45Z dans cette
  session). Appliqué : `shell.chooseSaveTarget` ajoutée au contrat `src/core/contracts/api/shell.ts` (ajout seul,
  `SaveTarget`) et enregistrée dans `src/main/shell-handlers.ts` ; Linux : question demandée à la fenêtre
  (`showOverwriteConfirmation`), comme le décrit la livraison (mon choix précédent — question de l'application sous
  Linux — est remplacé ; l'application ne demande plus elle-même que sur une autre plateforme) ; bouchon d'une ligne
  dans `src/backend/modules/shell/index.ts` (fichier de la coordination, rendu nécessaire par le type ; annoncé en
  R-6) ; aide : chemin, taille et empreinte rendus ; tests « échec au milieu du remplacement » et « deux remplacements
  simultanés » ; e2e `tests/e2e/save-dialog.spec.ts` (Electron réel, fenêtres remplacées) ; note d'usage ci-dessus.
  Vérifié : `tests/unit/save-dialog-export-target.test.ts` (8), `save-dialog-handler.test.ts` (3), e2e (1). **Non
  vérifié** : fenêtres natives réelles (Windows, macOS, GTK). Journal de `CONTRACTS.md` : coordination.
- 2026-09-30T18:00Z — **Vérifié** : `npm run verify` sortie 0 (Vitest 1925 réussis, 8 ignorés ; e2e 77 réussis,
  1 ignoré ; aucun chevauchement).
- 2026-09-30T18:45Z — **LIV-20260930-1845-R reçu** : R-1, R-2, R-3 (a, contrats par R), R-4 (ADR-R7 acceptée, en
  dernier), R-5 (b : `cockpit.ts` confié pour le seul comparateur), R-6 (a), anomalies QA-01 et QA-02 (UTF-16).
- 2026-09-30T19:05Z — **R-5 appliquée** : `src/core/domain/cockpit.ts`, seul changement : `Intl.Collator('fr',
  { numeric: true })` créé une fois pour `byDateThenRef` (ordre identique ; tests existants verts). **QA-01, QA-02
  corrigées** : `decodeBytes` reconnaît le BOM UTF-16 BE (`FE FF`) et l'UTF-16 LE ou BE sans BOM quand le motif
  d'octets nuls est net (`detectUtf16WithoutBom`, détection automatique seulement) ; `ImportEncoding` += `utf-16be`
  (contrat `imports.ts`, ajout seul) ; octets nuls restants (motif ambigu, encodage imposé contre le motif, binaire) :
  problème bloquant nommant les octets nuls (`hasNulBytes`), jamais une lecture de travers ; libellé « UTF-16
  (big-endian) » dans l'assistant. Vérifié : `tests/unit/imports-utf16-detection.test.ts` (3),
  `tests/integration/imports-utf16.test.ts` (3), tests de Q `tests/qualite/import-utf16.spec.ts` rejoués sur cet
  assemblage (copie temporaire) : UTF-16 LE, QA-01, QA-02 réussis ; QA-03 échoue toujours (limite « UTF-16 refusé »
  de `src/core/imports/formats.ts` : coordination, correction de la matrice, NOUVEAU-V7-09). **À signaler à M** :
  `src/backend/modules/connectors/files.ts:107` refuse l'UTF-16 par `=== 'utf-16le'` ; un fichier UTF-16 BE y est
  désormais lu correctement au lieu d'être refusé (test à élargir : `encoding.startsWith('utf-16')`).
- 2026-09-30T19:40Z — **R1 terminé** : contrat `history.list.includeIncomingLinks` (ajout, `core.ts`) ;
  `ProjectHistory.tsx` : ligne « Dépendance entrante » (création, suppression ; projet aval nommé ; ouvre l'élément
  amont). Vérifié : `tests/integration/history-amont.test.ts` (4, dont l'espace d'équipe : dépendance venue d'un projet
  non lisible masquée), e2e `tests/e2e/history-amont.spec.ts`. **R5 terminé** : `BaselineComparison.budgetCaptured` et
  `budget` (contrat `entities.ts`, types déplacés tels quels et réexportés par `budget.ts`) ; `baselines.compare` les
  renvoie ; onglet « Références » : tableau « Coût prévu (budget) » (prévu, engagé, réalisé, enveloppe ; « non
  configuré » plutôt qu'un montant ; devise changée sans écart ; référence antérieure signalée seulement si la méthode
  configure un budget). Vérifié : `tests/integration/baselines-cost.test.ts` (5), e2e `tests/e2e/baselines-cost.spec.ts`,
  `baselines.spec.ts` inchangé et vert.
- 2026-09-30T20:05Z — **R6 branché** : contrat `ImportSource.format` += `vcf`, `mpx`, `mspdi` (ajout, `imports.ts`) ;
  service de l'import (`loadSpecialText`) : reconnaissance à l'extension ou au contenu, lectures communes rendues au
  format CSV (mêmes correspondances, contrôles, plan, traces) ; MPX et MSPDI : table « Tâches » ou « Ressources » par
  les champs existants `sheets`/`sheet` ; problèmes bloquants pour un fichier illisible, vide ou une table inconnue ;
  assistant : filtre « Contacts (vCard) et planification (MPX, XML de projet) », format et table affichés, choix de la
  table, séparateur masqué hors CSV ; libellé « Fichier à importer (CSV ou XLSX) » inchangé (sélecteurs e2e de Q et de
  l'import). Déclarations `formats-extra.ts` passées à `covered` avec preuve (`vcf`, `mpp` : preview et import) ; limite
  UTF-16 réécrite pour la matrice. Vérifié : `tests/integration/imports-formats-extra.test.ts` (4, marques
  `formats:vcf:preview`, `formats:vcf:import`, `formats:mpp:preview`, `formats:mpp:import`), unitaires (11), e2e
  `tests/e2e/imports-formats-extra.spec.ts`, `imports.spec.ts` inchangé et vert. **Reste à la coordination** :
  brancher `IMPORTS_FORMATS_EXTRA` dans la liste agrégée, régénérer la matrice, corriger la limite UTF-16 de
  `formats.ts` (QA-03). **Limite** : prédécesseurs importés comme texte, pas comme liens ; `.mpp` binaire non lu.
- 2026-09-30T20:50Z — **R7 réalisé** (ADR-R7 acceptée, R-4) : contrat `ProjectRoleSchema`,
  `MethodDefinition.projectRoles`, `PhaseDef.ownerRole`, `MilestoneDef.deciderRole` (`method.ts`),
  `ProjectRoleView` et `PhaseOverview.roles` (`entities.ts`), `phases.assignRole` (`core.ts`) ; migration
  `core.0009_project_roles` (colonne `projects.role_assignments`, table déjà répliquée : aucune déclaration de
  réplication modifiée) ; service (`phases.ts` : rôles de la méthode et rôles encore attribués absents de la version,
  attribution tracée, décision de jalon par une autre personne que le décideur attendu acceptée et tracée
  `expectedDecider`) ; contrôles additifs (`method-validation.ts` : rôle en double, rôle inconnu d'une phase, d'un jalon,
  de la clôture) ; simulation (`project_role` : rôle jamais cité, phase sans pilote) ; Studio (`ViewsPhasesEditor.tsx` :
  rôles de projet, pilote et décideur par phase, retrait refusé d'un rôle cité) ; projet (`PhasesTab.tsx` : « Rôles du
  projet », rappel pilote et décideur dans la phase en cours). **Lignes hors des fichiers de R, rendues nécessaires par
  les types (à accepter par la coordination)** : `src/backend/modules/core/handlers.ts` (une ligne `phases.assignRole`),
  `src/renderer/features/studio/SimulationPanel.tsx` (libellé `project_role`), `src/backend/modules/core/migrations.ts`
  (migration autorisée par R-4). Vérifié : `tests/unit/phase-roles.test.ts` (4, dont « méthodes sans rôle inchangées »),
  `tests/integration/phase-roles.test.ts` (4), e2e `tests/e2e/phase-roles.spec.ts`. **Reste** : entrée du catalogue des
  droits de `phases.assignRole` (K ; règle par défaut en attendant) ; tests de G (packs) rejoués par la vérification
  complète ci-dessous.
- 2026-09-30T21:00Z — **Vérifié** : fusion de la coordination à jour (`09cba6d`, rien de nouveau) ; `npm run verify`
  sortie 0 (typecheck, frontières, chevauchements « aucun chevauchement trouvé » ; Vitest 1942 réussis, 8 ignorés, tests
  de G, M, N compris ; e2e 81 réussis, 1 ignoré). Aucune dépendance nouvelle (`npm run licenses` sans objet).

## Compte rendu final des lots R1 à R7 (2026-09-30T21:00Z)

| Lot | UC | État | Preuves |
|---|---|---|---|
| R1 EC-14 | UC-21 | fait : dépendance entrante dans l'historique du projet amont, filtrée par les droits | `tests/integration/history-amont.test.ts`, `tests/e2e/history-amont.spec.ts` |
| R2 CH-12, CH-15 | transversal | fait : `stripAccents`, `foldText`, libellés de sections uniques | `tests/unit/text-normalisation.test.ts` (équivalence) |
| R3 EC-51 | UC-25, UC-27, UC-03 | fait côté R : `shell.chooseSaveTarget`, aide `export-target.ts`, note d'usage ; migration des exports : leurs responsables | `tests/unit/save-dialog-*.test.ts`, `tests/e2e/save-dialog.spec.ts` |
| R4 EC-19 | UC-21 | fait : synthèse gardée sans changement (2 à 7 ms), comparateur unique (R-5) ; à froid encore au-dessus de 200 ms sur les gros jeux générés | `tests/integration/portfolio-bench.test.ts`, mesures du journal |
| R5 EC-55 | UC-19, UC-18 | fait : coût prévu capturé et comparé, onglet « Références » | `tests/integration/baselines-cost.test.ts`, `tests/e2e/baselines-cost.spec.ts` |
| R6 EC-45 | UC-06 | fait : UTF-16 LE/BE avec ou sans BOM (QA-01, QA-02), vCard, MPX, MSPDI branchés, déclarations couvertes | `tests/integration/imports-utf16.test.ts`, `imports-formats-extra.test.ts`, `tests/unit/imports-*.test.ts`, `tests/e2e/imports-formats-extra.spec.ts` |
| R7 UC09.roles | UC-09 | fait : rôles de projet (Studio, projet, trace de la décision), information seulement | `tests/unit/phase-roles.test.ts`, `tests/integration/phase-roles.test.ts`, `tests/e2e/phase-roles.spec.ts` |

**Limites** : rien n'est vérifié sous Windows (fenêtres natives d'enregistrement, mesure du portefeuille :
`node scripts/bench/portfolio-electron.mjs`) ; R4 : seuil de 200 ms dépassé après une écriture sur les jeux générés
(pistes restantes hors de R : alertes et prochaine action inutiles au portefeuille dans `cockpit.ts`, lecture des objets) ;
R6 : prédécesseurs importés comme texte, `.mpp` binaire non lu ; R7 : aucun droit attaché aux rôles (décision du
propriétaire si un jour souhaité, R-03). Aucune validation de cas d'usage n'est prononcée par R.
**Reste à la coordination** : branchement de `IMPORTS_FORMATS_EXTRA`, régénération de la matrice et limite UTF-16 de
`formats.ts` (QA-03) ; journal de `CONTRACTS.md` (contrats ajoutés par R : `history.list.includeIncomingLinks`,
`BaselineComparison.budgetCaptured/budget`, `ImportSource.format`, `ImportEncoding` += `utf-16be`,
`shell.chooseSaveTarget`, rôles de projet et `phases.assignRole`) ; acceptation des lignes hors fichiers
(`shell/index.ts`, `core/handlers.ts`, `SimulationPanel.tsx`) ; catalogue des droits par K (`shell.chooseSaveTarget`,
`phases.assignRole`) ; signaler à M `connectors/files.ts:107` (UTF-16 BE). **Questions ouvertes** : aucune de R.
- 2026-09-30T19:25Z (heure réelle) — **LIV-20260930-1940-R reçu** : revue du moment C de `84952df` levée sous réserves.
- 2026-09-30T19:31Z — **Correction MC10-R-3 (horodatage)** : plusieurs heures de ce journal ont été estimées au lieu d'être
  lues (`date -u`) ; seules les heures des commits font foi : `7f3abd9` 15:15Z (accusé), `766a6a7` R1 service,
  `4f52046` R2, `8151ee2` R5 capture, `1156497` R6 UTF-16, `aa0cdaa` R6 lectures, puis R4, R3 (`9fe9bd7` 15:55Z,
  `2f39ff3` 16:02Z, `84952df` 16:12Z), `89711af` 18:50Z (R-5, QA-01/02 ; titre du commit « R5-cockpit » : lire R4),
  `298428d` 18:52Z (R1), `d6262f8` 18:54Z (R5), `63ec851` 19:04Z (R6), `d103f53` 19:25Z (R7). Les lignes datées
  « 17:35Z » à « 21:00Z » ci-dessus ont été écrites avant ces commits et leurs heures sont fausses ; leur contenu
  (fait, vérifié) reste exact, prouvé par les commits cités. Désormais : heure lue par `date -u` au moment d'écrire.
- 2026-09-30T19:31Z — **Réserves MC10 traitées** : **R-1** `parseMspdi` : entité numérique hors d'Unicode → erreur
  lisible « XML de projet illisible : caractère codé hors d'Unicode », plus d'exception (test) ; **R-2** lecture vCard
  linéaire (morceaux joints une fois, nature quoted-printable établie une fois), texte borné à 20 Mo (refus lisible) ;
  test de temps sur plus de 2 Mo (< 2 s ; l'ancienne lecture, mesurée sur le même texte : 62 s) ; **R-6**
  `baselines.compare` : budget rendu seulement si l'appel imbriqué `finance.budget` est permis au compte (dispatcher),
  sinon `budget: null`, `budgetCaptured` inchangé (gestionnaire `src/backend/modules/core/handlers.ts`, fichier de la
  coordination, annoncé) ; test en espace d'équipe ; **R-3** ci-dessus ; **mineurs** : test « mesure non configurée
  capturée comme `null`, jamais 0 » (mutation M12) ; fenêtre de `writeExportFile` documentée, demande R-7.
- 2026-09-30T19:37Z — **Vérifié** : `npm run verify` sortie 0 (Vitest 1945 réussis, 8 ignorés ; e2e 81 réussis ; aucun chevauchement).
- 2026-09-30T21:38Z — **LIV-20260930-2130-R reçu** ; assemblage `c893e7b` fusionné.
- 2026-09-30T21:41Z — **Relance MC11** : **R-7** `writeExportFile` publie sans jamais remplacer (`publishWithoutReplace`, exportée par la
  coordination `6159cfa`) quand le remplacement n'est pas confirmé ; test (lien cassé apparu au dernier moment :
  `CONFLICT`, lien intact ; le test échoue avec l'ancien code). **MC11-R-1** budget des références décidé par
  `access.myPermissions` (aucune trace de refus) ; test : aucun événement de refus après `baselines.compare`.
  **MC11-R-3** tests : attribution sur projet clôturé refusée (M4), `budgetCaptured: false` par l'API (M21), retour doux
  quoted-printable après une ligne repliée (M19), réglages confirmés sans encodage UTF-16 enregistré (M22) ; M20 déjà
  couvert (`tasks: []` après `RangeError`). **MC11-R-4** `phases.assignRole` : `accountId` inconnu refusé
  (`VALIDATION`), compte de l'espace accepté (lecture seule de `access_accounts`, choix réversible, à revoir).
  **MC11-R-5** message fatal MSPDI une seule fois (test). **QA-05** refus « octets nuls » posé avant toute lecture :
  ni encodage détecté, ni séparateur, ni lignes (`encoding: null`, `dataRows: 0`) ; tests (motif ambigu, cyrillique
  sans BOM, encodage imposé). MC11-R-2 : livré à M par la coordination.
- 2026-09-30T21:50Z — **Vérifié** : `npm run verify` sortie 0 (Vitest 2123 réussis, 29 ignorés ; e2e 89 réussis ; chevauchements statiques :
  aucun) ; `node scripts/controle/check-overlaps.mjs --chantier R` sortie 0, « aucun chevauchement trouvé » (0 bloquant ;
  7 `UC_PARTAGE` à découper au registre par la coordination ; 21 informations CH-40), après ajout à cette fiche de la
  ligne des fichiers R3 (registre `UC25.remplacer-export`), qui levait 3 `FICHIER_HORS_ATTRIBUTION`.
- 2026-09-30T23:29Z — **LIV-20260930-2345-R reçu** ; assemblage `7ecc59a` fusionné.
- 2026-09-30T23:32Z — **Relance MC12** : **R-1** test refait : trois consultations de `baselines.compare` par un compte sans droit sur le
  budget, **sans appel préalable** à `finance.budget`, puis comptage de **toutes** les lignes de `events` (aucune
  ajoutée) ; témoin : un vrai refus de `finance.budget` en ajoute une. Mutation RM1 (ancien appel imbriqué) rejouée :
  **détectée**. **R-2** test « droit sur le budget du projet A seulement » : budget rendu sur A, masqué sur B ; mutation
  RM2 (`access.myPermissions` sans `projectId`) : **détectée**. **R-3** (QA-05) : refus au chargement → seul le refus
  dans `problems` (plus « fichier vide » ni « Associez une colonne au titre ») ; assistant : « aucune ligne lue (voir le
  problème signalé) » au lieu de « 0 ligne(s) de données (en-tête ligne 0) » ; essai de Q
  `QA_PREUVE=1 … tests/qualite/import-utf16.spec.ts` : **5 réussis sur 5** (QA-05 compris). **R-4** test M20 (entité
  hors d'Unicode après une tâche valable : aucun projet partiel) ; mutation M20 rejouée : **détectée**. **Correction** :
  la phrase « M20 déjà couvert » de l'entrée précédente était fausse (le test d'alors ne l'aurait pas détectée). M3
  (`authorizeServiceWrite` retiré d'`assignRole`) et M23 (comparateur) : **non couverts par un test de R** (limite).
  **En-tête** de `formats-extra.ts` : la liste est branchée par L (`6415555`). `core/handlers.ts` : bloc
  `baselines.compare` seul (CH-40 accepté), non modifié dans cette relance.
- 2026-09-30T23:42Z — **Vérifié** : `npm run verify` sortie 0 (Vitest 2158 réussis, 29 ignorés ; e2e 89 réussis ; chevauchements statiques : aucun). `check-overlaps --chantier R` : lancé **après** la poussée, résultat consigné dans l'entrée suivante (MC12-R-5).
- 2026-09-30T23:42Z — **check-overlaps après poussée** (MC12-R-5) : `node scripts/controle/check-overlaps.mjs --chantier R` sur la tête distante `0b3ec32` (vérifiée par `git fetch` : identique à la tête locale) : **sortie 0**, « aucun chevauchement trouvé » ; 0 bloquant nouveau, 0 bloquant connu ; 7 `UC_PARTAGE` à découper au registre (coordination) ; 21 informations CH-40. Ce commit ne change que cette fiche.
- 2026-10-01T00:20Z — **LIV-20261001-0045-R reçu** ; assemblage `b44cce0` fusionné.
- 2026-10-01T00:21Z — **MC13-R-1** : e2e `tests/e2e/imports-refus.spec.ts` (dans `verify`) : fichier refusé (octets nuls, UTF-16 LE
  cyrillique sans BOM) → « aucune ligne lue (voir le problème signalé) », aucun « N ligne(s) de données », aucun
  « Détecté : », ni « Associez une colonne au titre » ni « fichier vide » ; sélecteurs sur « Automatique (—) ».
  Mutation (résumé rétabli, `unread = false`) : **détectée**. **QA-06** : demande R-8 (libellé et nature proposés à K).
- 2026-10-01T00:31Z — **Vérifié** : `npm run verify` sortie 0 (Vitest 2176 réussis, 29 ignorés ; e2e 90 réussis ; chevauchements statiques : aucun).
- 2026-10-01T00:31Z — **check-overlaps après poussée** sur la tête distante `6a6d5c5` : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; À examiner par la revue (7) (`UC_PARTAGE`, registre). Ce commit ne change que cette fiche.
- 2026-10-01T01:28Z — **LIV-20261001-0125-R reçu** ; assemblage `cde9ca3` fusionné.
- 2026-10-01T01:33Z — **MC14-R-1 (réserve)** : lectures MPX et XML de projet bornées **pendant** l'analyse (`PLANNING_LIMITS`,
  `src/core/imports/mpx.ts`, choix réversibles, à revoir : 500 champs déclarés, 20 000 lignes par table,
  1 000 000 de cellules, 10 000 caractères par valeur, 20 000 000 de caractères par table produite) : tâche ou ressource
  vide ignorée sans cellule construite (information `cut`, pas un problème) ; redéfinition des champs (`61`, `41`)
  ignorée et signalée, donc colonne « Notes » ajoutée une seule fois ; `mspdiTaskTable` s'arrête avant le budget de
  caractères (coupure signalée), noms de ressources dédoublonnés par `Set` ; aperçu d'import : au plus 5 001 lignes
  lues puis refus « plus de 5000 lignes » seul affiché. Mesures (`tests/unit/imports-planning-bornes.test.ts`, processus
  Node séparé, tas limité à 256 Mo, `maxRSS`) : MPX 2 000 / 12 000 / 30 000 champs × 20 000 tâches vides (89, 141,
  249 Ko) : 0 cellule, 40 à 56 ms, 67 à 72 Mo ; MPX 8 000 cycles (238 Ko) : 24 000 cellules (linéaire), 68 ms, 77 Mo ;
  XML 863 Ko (ressource de 500 000 caractères × 3 000 tâches) : 19 999 735 caractères, 1 997 tâches puis coupure
  signalée, 79 ms, 78 Mo. **Ancienne lecture sur les mêmes fichiers : « JavaScript heap out of memory » pour les trois
  formes** (rejoué). Aperçu d'un MPX de 20 000 tâches : refus en moins de 3 s (test d'intégration). Tests de L (lecture
  des pièces) verts. **MC14-R-2** : R-8 passée à « répondue ». **MC14-R-3** (information) : l'écran déduit toujours le
  refus ; exposer `refused` dans `ImportPreview` relève du contrat (coordination), non demandé.
- 2026-10-01T01:43Z — **Vérifié** : `npm run verify` sortie 0 (Vitest 2195 réussis, 29 ignorés ; e2e 90 réussis ; chevauchements statiques : aucun).
- 2026-10-01T01:43Z — **check-overlaps après poussée** sur la tête distante `a8622fc` : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; À examiner par la revue (7). Ce commit ne change que cette fiche.
- 2026-10-01T07:29Z — **LIV-20261001-0230-R reçu** (relance MC14 non intégrée) ; assemblage `45e3c65` fusionné.
- 2026-10-01T07:39Z — **Relance MC15** : **R-1** (bloquant) `PLANNING_LIMITS.maxRows` porté à 50 000 (au-dessus des 20 000 de L) ;
  en-tête de `mpx.ts` : « tout appelant doit montrer `cut` » ; `mspdiTaskTable` verse ses coupures dans
  `project.cut` ; vérifié sur la branche fusionnée : `node scripts/run-e2e.mjs tests/e2e/documents-pieces.spec.ts`
  **2 réussis** (dont « Tâches : 20 000 premières lignes sur 20 001 »). **R-3** `maxValueChars` = `LONGTEXT_MAX`
  (100 000) ; message exact « valeur de N caractères, au-delà de la limite de 100000 caractères d’un texte ; coupée à
  la lecture » ; test : planning de 400 tâches avec une note de 12 000 caractères **importé** (400 créées), note de
  120 000 → refus au message exact. **R-2** `joinBounded` (ressources, prédécesseurs) n'assemble rien au-delà de la
  limite ; valeur coupée **copiée** (`detach`), marque « … » comprise dans la limite ; mesures (processus séparé, tas
  256 Mo) : XML 9,7 Mo (200 ressources de 1 000 car. × 620 tâches) : Node 960 ms, 229 Mo ; **Electron 804 ms, 242 Mo**
  (revue : 1 569 Mo) ; XML 10,1 Mo (400 prédécesseurs × 300 tâches) sous Electron : 844 ms, 236 Mo. **R-4** coupure des
  cellules XML signalée ; notes cumulées bornées et signalées ; plus de « note sans tâche » après l'arrêt d'une table.
  **R-6** tests : plafond de cellules (RM4) ; aperçu d'un MPX de 20 000 lignes × 100 champs → refus « plus de 5000
  lignes ». RM8 rejouée : **d'abord non détectée** (même message de refus quelle que soit la ligne d'arrêt) ; message
  complété (« lecture arrêtée après N lignes ») et test « arrêtée après 5001 lignes » : RM8 **détectée**. **K-15** : signature
  proposée ci-dessus (aucun code). MC15-R-5 : non touché (coordination, EC-57).
- 2026-10-01T08:02Z — **Vérifié** : `npm run verify` sortie 0 (Vitest 2211 réussis, 29 ignorés ; e2e 91 réussis, dont `documents-pieces.spec.ts` de L ; chevauchements statiques : aucun).
- 2026-10-01T08:02Z — **check-overlaps après poussée** sur la tête distante `fca25d1` : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; À examiner par la revue (7). Ce commit ne change que cette fiche.
- 2026-10-01T09:58Z — **LIV-20261001-0910-R reçu** (relance MC15 intégrée sous réserves) ; assemblage `79f6d36` fusionné.
- 2026-10-01T10:02Z — **Relance MC16** : **R-2** test sur `p.cut` **seul** après `mspdiTaskTable` (projet construit sans
  `readProject`) : liste coupée, table coupée, identifiant de 150 000 caractères ; assertion
  `PLANNING_LIMITS.maxRows > PLANNING_TEXT_LIMITS.rowsPerTable` ; mutations RM10, RM18 **détectées**, RM11 gardée par
  l'assertion. **R-3** forme de la revue (tâche à l'identifiant de 10 000 caractères, 1 000 liens × 140 tâches,
  11,6 Mo) sous Electron : 574 ms, **243 Mo** (< 450) ; mutation RM14b (jointure entière, tranche non copiée) :
  **détectée** (« JavaScript heap out of memory » sous 256 Mo). **R-4** message XML qui situe la tâche ou la ressource et
  le champ ; identifiant cité coupé à 40 caractères (`quoteShort`) ; coupure jamais au milieu d'une paire de
  substitution (`safeEnd`, test emoji). **R-5** coupures de `mspdiTaskTable` dédoublonnées dans `p.cut` (second appel :
  rien de plus). **K-15** proposition révisée (événement par `session.record()`, sans renvoi au point) ; demande R-9
  (`recordedAs`). EC-57, EC-58 : non touchés.
- 2026-10-01T10:11Z — **Vérifié** : `npm run verify` sortie 0 (Tests  2230 passed | 29 skipped (2259) ; e2e 91 passed (5.9m) ; chevauchements statiques : aucun).
- 2026-10-01T10:11Z — **check-overlaps après poussée** sur la tête distante `c9bbdd7` : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; À examiner par la revue (7). Ce commit ne change que cette fiche.
- 2026-10-01T11:48Z — **LIV-20261001-1200-R reçu** ; assemblage `6221106` fusionné ; R-9 répondue (option a).
- 2026-10-01T11:55Z — **K-15** écrite (section K-15, révision 3) : `recordedAs?` dans `RecordInput` (ajout seul),
  `recordReplicatedDecision` et `resetReplicatedDecision` ; décision locale contraire remplacée et rendue, idempotence
  sur `decision_operation`, `policy_applied` ; 6 tests d'intégration. Branchement : à faire par K.
  **EC-58 (MC17-EC58-1)** : CSV lu par `readTable(texte, séparateur, { maxRecords })`, borne `CSV_MAX_RECORDS` =
  2 × (5 000 + 1) = **10 002 enregistrements, lignes vides comprises** (choix réversible, à revoir : 5 000 lignes suivies
  de plus de 5 001 lignes vides sont refusées) ; refus `refused` avant le plan et l'aperçu, seul problème : « Le fichier
  contient plus de 5000 lignes : la limite est de 5000 par import (lecture arrêtée après 10002 lignes du fichier) » ou
  « (N lignes de données) » ; même borne et même refus pour une feuille XLSX (« La feuille « X » … ») — la feuille est
  lue entière par `readSheet` (plafond de cellules existant ; `xlsx.ts` est à la coordination), seule la table est
  bornée. Test `tests/integration/imports-bornes-csv.test.ts` : CSV de 9,5 Mo d'une colonne (4 750 000 lignes) refusé en
  moins de 3 s, exécution refusée ; 5 000 lignes acceptées, 5 001 refusées ; lignes vides au-delà de la borne ; XLSX de
  5 001 lignes refusé, 5 000 acceptées. Mutation (lecture sans `maxRecords`) : **détectée** (2 tests en échec).
  **MC17-R-2** : « `${where} sans nom.` » (identifiant cité coupé à 40 caractères) ; **MC17-R-3** : un message par champ
  du projet (« Projet, champ Name », « Projet, champ Title ») ; mutations (ancien code) : **détectées**. **MC17-R-6** :
  titre du test corrigé (« environ 11,6 Mo »). MC17-R-4 : information, rien à faire. `src/core/imports/csv.ts` non touché.
- 2026-10-01T12:04Z — **Vérifié** : `npm run verify` sortie 0 (Tests  2278 passed | 30 skipped (2308) ; e2e 93 passed (6.2m) ; chevauchements statiques : aucun). Fusion ensuite de la coordination `f57eb75` (`LIVRAISONS.md` seul).
- 2026-10-01T12:05Z — **check-overlaps après poussée** sur la tête distante `5b21039` : sortie 1, Verdict : chevauchement à résoudre ; Bloquants nouveaux (0) ; Bloquants déjà connus (2) : régression de CH-19 sur `src/backend/modules/core/proposals.ts` (fichier K-15 autorisé par LIV-20261001-1200-R, absent de CH-40) ; À examiner par la revue (7). Sans ce fichier dans la fiche : Bloquants nouveaux (2, `HORS_ATTRIBUTION`, tête `3d82003`). Levée par le registre seul : demande R-10.
- 2026-10-01T13:26Z — **LIV-20261001-1330-R reçu** ; assemblage `dc65187` fusionné ; R-10 répondue (option b, CH-44).
- 2026-10-01T13:32Z — **Relance MC18** : **R-1** (EC-58, XLSX) : `readSheet(…, { maxRows: CSV_MAX_RECORDS })`, feuille
  coupée avant son analyse ; tranche après lecture retirée ; message vrai « (lecture arrêtée après 10 002 lignes de la
  feuille) » ; test d'un XLSX de 200 000 lignes (**R-7**) : refus « lecture arrêtée », mutation sans `maxRows`
  **détectée** (le refus dirait « 200 000 lignes de données »). **R-6** : borne de lignes contrôlée sur les
  enregistrements lus (`parseCsv` puis `tooManyRows`), **avant** `tableFromRecords` et sa borne de cellules ; test CSV
  de 500 colonnes × 10 200 lignes (sous 10 Mo) : refus « plus de 5 000 lignes » ; mutation (table construite avant le
  refus) **détectée**. **R-5** : nombres des messages d'import (CSV, XLSX, MPX, XML) en `toLocaleString('fr-FR')`
  (espace fine insécable, comme `csv.ts`). **R-2** : règle « même statut, autre opération » appliquée et testée.
  **R-3** : libellé proposé (section K-15). **R-8** : commentaire « à appeler ». **R-9** : aucun « Détecté : … » pour
  un fichier refusé (`ImportWizard.tsx`) ; e2e `imports-refus.spec.ts` (CSV de 5 001 lignes) ; mutation (ancien
  affichage) **détectée**. **MC18-L-8** : `writeExportFile`, remplacement confirmé, par un temporaire propre à l'appel
  (`replaceWithTemp`, commun avec `copyExportFile`) : un fichier `<cible>.project-os-tmp` de la personne n'est plus
  supprimé ; test, mutation **détectée** ; le cas « échec d'écriture du temporaire » reste couvert par les tests de
  `writeFileAtomic`. **MC18-L-5** : valeurs MPX au-delà des champs déclarés annoncées aussi dans `cut` (une fois par
  table, information), en plus du problème de la ligne ; seules les valeurs au-delà du nombre de champs **déclarés**
  (avant la borne `maxFields`) comptent, sinon double signal avec la coupure des champs (vu par le test de L
  `formats-pieces.test.ts`, « MPX, champs », au premier `verify` : sortie 1, corrigé) ; tests. MC18-VSDX-7, -8 : hors de mes fichiers, rien fait [motif **inexact**, corrigé le 2026-10-01T15:07Z (MC19-R-4) : `export-target.ts` et `shell-handlers.ts` sont de mon lot R3 ; traités au tour MC19].
  MC18-R-4, R-10 : coordination et K.
- 2026-10-01T13:46Z — **Vérifié** : `npm run verify` sortie 0, HOME et XDG redirigés vers le dossier temporaire de la session (Tests  2316 passed | 30 skipped (2346) ; e2e 95 passed (5.8m) ; chevauchements statiques : aucun). Premier passage (13:35Z) : sortie 1, `formats-pieces.test.ts` (MC18-L-5, double signal), corrigé.
- 2026-10-01T13:46Z — **check-overlaps après poussée** sur la tête distante `f7f2d9a` (fusion de la coordination `3292034`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-01T15:02Z — **LIV-20261001-1500-R reçu** ; assemblage `20825d9` (déjà contenu par la branche, avance rapide).
- 2026-10-01T15:07Z — **Relance MC19** (écrit à 15:07Z, après le travail) : **R-1** classeur `truncated` avec
  `blankTail` lu comme complet ; même règle pour un CSV (`csvBlankTail` : texte après le dernier enregistrement lu fait
  seulement de blancs, séparateurs, guillemets ; dernier enregistrement vide sur sa ligne, sinon refus — choix prudent,
  réversible) ; message exact sinon : « … compte plus de 10 002 lignes écrites (lignes vides comprises), avec des
  valeurs au-delà : la lecture s'arrête là [2026-11-13 : le texte affiché dit maintenant « s’arrête là », apostrophe typographique, V2-3] (N lignes de données lues ; limite de 5 000 …). » + conseil ; « plus de
  5 000 lignes » seulement si les lignes de données lues dépassent la limite. Tests : classeur de 4 000 lignes mis en
  forme jusqu'à 20 000 **importé** (4 000 créées) ; valeur au-delà → message exact ; CSV de 5 000 lignes + 6 001 lignes
  vides désormais **accepté** ; 4 000 lignes + 7 000 vides + une valeur → message exact. Mutations (`blankTail` ignoré ;
  `csvBlankTail` toujours vrai) : **détectées**. **R-2** règle précisée appliquée, testée, mutation **détectée**.
  **R-5** commentaire « appelée par » (K branché). **R-6** `declaredCount` = identifiants valides ; test `61,1,` et
  `61,1,abc`. **R-7** nombres de l'écran d'import (`ImportWizard.tsx`) mis en forme. **R-4** (VSDX-7, -8, lot R3) :
  option `extension` de `prepareExportTarget` (limite : à passer par les appelants) ; lien pendant refusé au message
  propre, même confirmé ; tests ; note d'usage complétée ; motif inexact du journal corrigé. R-8 (coordination), R-9 :
  notés.
- 2026-10-01T15:16Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés vers le dossier temporaire de la session (Tests  2334 passed | 30 skipped (2364) ; e2e 95 passed (5.8m) ; chevauchements statiques : aucun).
- 2026-10-01T15:16Z — **check-overlaps après poussée** sur la tête distante `6a3d909` (fusion de la coordination `1fbe638`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-01T16:49Z — **LIV-20261001-1650-R reçu** (relance `4964b6e` non intégrée : réserve MC20-R-1) ; assemblage `d0d6e65` fusionné.
- 2026-10-01T16:52Z — **Relance MC20** : **R-1** (réserve, perte silencieuse) : ma règle `csvBlankTail` (lignes comptées
  par « \n » seul, guillemets admis comme blancs) **retirée** ; fin vide d'un CSV jugée par `read.blankTail` de
  `parseCsv` (coordination, `4da4aa4`), mêmes fins de ligne et guillemets que la lecture. **R-2** : condition « dernier
  enregistrement vide » retirée. Tests par l'API réelle : C2b (20 notes entre guillemets avec CR seul, « Total;4000 »
  juste après la coupe) **refusé** ; C3 (`""""`, `";"` après la coupe) **refusés** ; C4 (valeur au 10 002e
  enregistrement, fin vide) **accepté** (4 001) ; CSV et classeur à fin vide légitimes toujours acceptés. Mutation (toute
  coupe lue comme fin vide) : **détectée**. **R-3** : nom complété par l'extension et déjà existant : `CONFLICT` quel que
  soit `overwrite` ; test, mutation **détectée** ; note d'usage corrigée. **R-5** : conseil « retirez la mise en forme
  ou les formules sous le tableau ». **R-6** : compte rendu « Import terminé : 4 000 créé(s) » mis en forme ; limite
  écrite : le nombre de lignes vides annoncé ne compte que celles lues avant la coupe (aucun signal du nombre sauté,
  choix réversible, à revoir). R-4 (décalage des valeurs après un identifiant invalide, MPX), R-7 : notés.
- 2026-10-01T17:02Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés (Tests  2353 passed | 30 skipped (2383) ; e2e 95 passed (5.9m) ; chevauchements statiques : aucun).
- 2026-10-01T17:02Z — **check-overlaps après poussée** sur la tête distante `5aec0e4` (fusion de la coordination `6ee17da`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-01T18:35Z — **LIV-20261001-1835-R reçu** (relance `3f9f10c` intégrée, verdict : levée) ; assemblage `5a1d5a5` (avance rapide).
- 2026-10-01T18:36Z — **MC21-R-2** : tests C2 (en-tête et 4 000 lignes en CR seul, « Tardive » juste après la coupe :
  **refusé**) et C1b (CSV tout en CR seul, 7 000 lignes vides : **accepté**, 4 000 créées) ajoutés à
  `imports-bornes-csv.test.ts` ; mutations (toute coupe lue comme fin vide ; aucune fin vide reconnue) **détectées**.
  MC21-R-1 (guillemet jamais refermé après la coupe refusé, sens prudent), R-3, R-4 : notés.
- 2026-10-01T18:46Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés (Tests  2359 passed | 30 skipped (2389) ; e2e 95 passed (6.1m) ; chevauchements statiques : aucun).
- 2026-10-01T18:46Z — **check-overlaps après poussée** sur la tête distante `2c4e1e6` (fusion de la coordination `24147a3`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-01T19:21Z — **LIV-20261001-1920-R reçu** (relance MC21 intégrée, verdict : levée) ; assemblage `9f3af10` (avance rapide).
- 2026-10-01T19:22Z — **MC22-R-1** : C2 complété (5 000 lignes vides en LF après « Tardive ») et commentaire corrigé ;
  mutation RR1 (ancienne règle `csvBlankTail` de `4964b6e` remise) : **détectée à l'attente de C2** (ligne 135 :
  « Tardive » perdue, aperçu sans problème), et non plus seulement par C1b.
- 2026-10-01T19:31Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés (Tests  2362 passed | 34 skipped (2396) ; e2e 95 passed (5.7m) ; chevauchements statiques : aucun).
- 2026-10-01T19:32Z — **check-overlaps après poussée** sur la tête distante `0c285f2` (fusion de la coordination `156efa7`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-01T20:16Z — **LIV-20261001-2015-R reçu** (relance MC22 intégrée, verdict : levée ; aucune relance) ; assemblage `7d2622c` (avance rapide) ; disponible.
- 2026-10-01T20:31Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG, `npm_config_cache` et TMPDIR redirigés (Tests  2370 passed | 34 skipped (2404) ; e2e 95 passed (5.7m) ; chevauchements statiques : aucun). Premier passage (20:22Z) avec TMPDIR sous le dossier de la session : sortie 1, e2e 92 en échec au lancement d'Electron (« Socket path too long » : chemin de `SingletonSocket` au-delà de la limite), Vitest réussi ; TMPDIR court `/tmp/claude-0/rt` ensuite (choix réversible, à revoir).
- 2026-10-01T20:31Z — **check-overlaps après poussée** sur la tête distante `2abc9f5` (fusion de la coordination `657dceb`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-01T21:31Z — **LIV-20261001-2130-R reçu** (accusé intégré, verdict : levée ; aucune relance) ; assemblage `c194e8b` (avance rapide) ; MC24-R-2 appliqué : TMPDIR court hors du dossier de la session pour les parcours Electron, retiré après chaque `verify` ; disponible.
- 2026-10-01T21:39Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2373 passed | 34 skipped (2407) ; e2e 95 passed (5.2m) ; chevauchements statiques : aucun).
- 2026-10-01T21:39Z — **check-overlaps après poussée** sur la tête distante `d2aa046` (fusion de la coordination `4de4d80`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-01T22:24Z — **LIV-20261001-2225-R reçu** (accusé intégré, verdict : levée ; aucune relance) ; assemblage `2ffbfbf` (avance rapide) ; disponible.
- 2026-10-01T22:32Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2393 passed | 34 skipped (2427) ; e2e 95 passed (5.1m) ; chevauchements statiques : aucun).
- 2026-10-01T22:32Z — **check-overlaps après poussée** sur la tête distante `1b7a7a0` (fusion de la coordination `6584967`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-01T23:58Z — **LIV-20261001-2355-R reçu** (accusé intégré, verdict : levée ; aucune relance ; MC18-R-3 fait par la coordination, libellé de `reset_from_point` repris de la section K-15) ; assemblage `149bafb` (avance rapide) ; disponible.
- 2026-10-02T00:10Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2421 passed | 34 skipped (2455) ; e2e 96 passed (6.9m) ; chevauchements statiques : aucun).
- 2026-10-02T00:10Z — **check-overlaps après poussée** sur la tête distante `b7bf00e` (fusion de la coordination `8776506`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-02T01:22Z — **LIV-20261002-0119-R reçu** (accusé intégré, verdict : levée ; aucune relance ; MC27-L-1 noté : `imports-planning-bornes.test.ts` « MC15-R-2 … sous Electron » au-delà de 20 s sous charge chez L, à garder en vue) ; assemblage `b4ddbcc` (avance rapide) ; disponible.
- 2026-10-02T01:34Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2421 passed | 34 skipped (2455), dont `imports-planning-bornes.test.ts` dans son délai ; e2e 96 passed (6.8m) ; chevauchements statiques : aucun).
- 2026-10-02T01:34Z — **check-overlaps après poussée** sur la tête distante `fd1131c` (fusion de la coordination `eebb251`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-02T02:20Z — **LIV-20261002-0217-R reçu** (accusé intégré, verdict : levée ; aucune relance ; MC28-R-1 noté) ; assemblage `6e3e7a9` (avance rapide) ; disponible.
- 2026-10-02T02:31Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2422 passed | 34 skipped (2456) ; e2e 96 passed (6.7m) ; chevauchements statiques : aucun).
- 2026-10-02T02:32Z — **check-overlaps après poussée** sur la tête distante `171eddd` (fusion de la coordination `232cec8`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-02T03:12Z — **LIV-20261002-0310-R reçu** (accusé intégré, verdict : levée ; aucune relance ; MC29-R-1 noté) ; assemblage `c29515d` (avance rapide) ; disponible.
- 2026-10-02T03:23Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2422 passed | 34 skipped (2456) ; e2e 96 passed (6.7m) ; chevauchements statiques : aucun).
- 2026-10-02T03:24Z — **check-overlaps après poussée** sur la tête distante `cef4748` (fusion de la coordination `cb19102`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-04T13:31Z — **LIV-20261004-1335-R reçu** (recette Windows du propriétaire, RW-R-1, RW-R-2) ; assemblage `83e6c36` fusionné.
- 2026-10-04T13:36Z — **RW-R-1** (`tests/unit/save-dialog-export-target.test.ts`, « remplacement confirmé ») : sous POSIX,
  assertion inchangée (`0o600`) ; sous `win32`, le test compare le mode rapporté après le remplacement à celui rapporté
  avant (`chmod 0o600` laisse sous NTFS un fichier inscriptible, rapporté `0o666`) et vérifie qu'il reste inscriptible :
  c'est ce que Windows garde (attribut lecture seule) ; un fichier en lecture seule n'est jamais remplacé (test « fichier
  protégé en écriture », inchangé). Aucun test sauté ni affaibli sous POSIX ; Linux : 11 réussis. **Non vérifié sous
  Windows** (à rejouer par le propriétaire : `npx vitest run tests/unit/save-dialog-export-target.test.ts`).
  **RW-R-2** : mesure séparée ajoutée au banc de R (`tests/integration/portfolio-bench.test.ts`, « RW-R-2 »,
  désactivée par défaut, sans assertion stricte) : « après modification » = une vraie écriture par l'API
  (`items.update`, hors chronométrage) avant chacune des 7 mesures ; « répété » = base inchangée après échauffement.
  Le banc de F (`portfolio-perf.test.ts`) n'est pas modifié (fichier de F : demande R-11, choix réversible, à revoir).
  Linux (Node, cette machine), médianes en ms, « après modification / répété » :

  | Appel | 500 obj. | 3 000 | 12 000 | 30 000 |
  |---|---:|---:|---:|---:|
  | `portfolio.overview` | 12,2 / 0,3 | 49,1 / 0,8 | **219,2** / 2,7 | **516,8** / 6,4 |
  | `portfolio.dependencies` (ensemble) | 3,9 / 6,5 | 23,5 / 22,1 | 96,8 / 111,5 | **247,4 / 305,0** |
  | `portfolio.dependencies` (1 projet) | 2,5 / 2,4 | 13,8 / 12,4 | 39,3 / 43,5 | 96,9 / 91,4 |
  | `portfolio.targets` (recherche) | 3,6 / 3,3 | 20,8 / 18,1 | 110,7 / 94,9 | **258,8** / 194,8 |
  | `portfolio.workload` (semaine) | 9,5 / 8,7 | 43,5 / 49,1 | 174,9 / 183,3 | **438,4 / 433,1** |
  | `portfolio.workload` (mois) | 6,9 / 7,0 | 33,1 / 30,3 | 125,1 / 131,3 | **335,0 / 321,6** |

  Au-delà de 200 ms (médiane) : `portfolio.overview` après modification **dès 12 000 objets** (30 × 400) ; à 30 000
  objets (60 × 500), aussi `dependencies` (ensemble), `targets` (après modification) et `workload` (semaine, mois),
  **cache ou non** : seul `overview` garde un résultat, les autres recalculent à chaque appel. Résultat : le seuil de
  200 ms d'UC-21 n'est **pas tenu** à 30 000 objets pour le premier calcul (ni pour les appels répétés de quatre
  appels) ; les médianes répétées de `overview` (0,3 à 6,4 ms) ne mesurent que la copie de la synthèse gardée.
  Mesure Windows : non faite (propriétaire). Optimisation : non faite ce tour (non demandée ; à décider).
- 2026-10-04T13:46Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2733 passed | 36 skipped (2769) ; e2e 97 passed (5.8m) ; chevauchements statiques : aucun). Mesure RW-R-2 : `PORTFOLIO_BENCH=1 PORTFOLIO_BENCH_SIZES="5x100,12x250,30x400,60x500" npx vitest run tests/integration/portfolio-bench.test.ts -t "RW-R-2"`, sortie 0 (13:33Z à 13:35Z).
- 2026-10-04T13:46Z — **check-overlaps après poussée** sur la tête distante `cf0a0b17` (fusion de la coordination `1ad93e86`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-04T14:23Z — **LIV-20261004-1425-R reçu** (moment C MC55 : intégré, levée sous réserves) ; assemblage `8008ee9` fusionné ; R-11 répondue (a).
- 2026-10-04T14:25Z — **MC55-R-1** : la commande de mesure consignée à 13:46Z n'affichait pas les tableaux sous
  Vitest 5 ; commande exacte (vérifiée ici, tableaux affichés) : `PORTFOLIO_BENCH=1
  PORTFOLIO_BENCH_SIZES="5x100,12x250,30x400,60x500" npx vitest run tests/integration/portfolio-bench.test.ts -t "RW-R-2"
  --disableConsoleIntercept --silent=false` (les mesures de 13:33Z à 13:35Z ont été faites avec `--silent=false
  --reporter=verbose`) ; sous PowerShell : `$env:PORTFOLIO_BENCH="1"; $env:PORTFOLIO_BENCH_SIZES="5x100,12x250,30x400,60x500";
  npx vitest run tests/integration/portfolio-bench.test.ts -t "RW-R-2" --disableConsoleIntercept --silent=false` ;
  en-tête du banc corrigé (et `-t` pour ne générer qu'un jeu par taille, MC55-R-5). **MC55-R-3** : limite écrite (note
  d'usage, point 6, et en-tête de `export-target.ts`). **MC55-R-2** (facultatif, fait) : garde non temporelle dans la
  mesure « après modification » de `overview` (la synthèse rendue montre la dernière écriture) ; mutation (synthèse
  jamais invalidée dans le service) **détectée**. **MC55-R-6** (facultatif, fait) : le test « fichier protégé » vérifie
  que la protection reste posée après le refus. MC55-R-4 (bascule au-dessus de 200 ms dépendante du poste ; `workload`
  semaine près du seuil dès 12 000 objets : un ordre de grandeur) : noté.
- 2026-10-04T14:35Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2738 passed | 36 skipped (2774) ; e2e 97 passed (5.9m) ; chevauchements statiques : aucun).
- 2026-10-04T14:35Z — **check-overlaps après poussée** sur la tête distante `7d39218a` (fusion de la coordination `c69f5338`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-04T15:29Z — **LIV-20261004-1530-R reçu** (moment C MC56 : intégré, levée) ; assemblage `c1390ca` (avance rapide). Facultatifs faits : MC56-R-4 (commandes de mesure d'une seule ligne, section « Commandes de mesure du portefeuille » ; forme PowerShell qui retire ses variables), MC56-R-2 (limites voisines écrites, note d'usage point 6) ; MC56-R-1 noté (même section).
- 2026-10-04T15:39Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2742 passed | 36 skipped (2778) ; e2e 97 passed (5.7m) ; chevauchements statiques : aucun).
- 2026-10-04T15:39Z — **check-overlaps après poussée** sur la tête distante `256813ef` (fusion de la coordination `e028b0b9`, documentation seule) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-04T16:14Z — **LIV-20261004-1615-R reçu** (moment C MC57 : intégré, levée) ; assemblage `a020ce1` fusionné. Facultatifs faits : MC57-R-1 (droit de suppression), MC57-R-2 (groupe, liens physiques), MC57-R-3 (renvois depuis la note d'usage, point 3, et l'en-tête d'`export-target.ts`).
- 2026-10-04T16:25Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2743 passed | 36 skipped (2779) ; e2e 97 passed (5.9m) ; chevauchements statiques : aucun).
- 2026-10-04T16:25Z — **check-overlaps après poussée** sur la tête distante `341847b0` (fusion de la coordination `9b16d770`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-04T17:38Z — **LIV-20261004-1745-R reçu** (moment C MC58 : intégré, levée) ; assemblage `1dead8e` fusionné. Facultatifs faits (fiche, note d'usage point 6) : MC58-R-1 (nom du droit côté dossier), MC58-R-2 (autre nom d'un lien physique), MC58-R-3 (titre du point 6), MC58-R-4 (fichier ouvert sous Windows : message générique, à relever en recette).
- 2026-10-04T17:48Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2744 passed | 36 skipped (2780) ; e2e 97 passed (5.5m) ; chevauchements statiques : aucun).
- 2026-10-04T17:48Z — **check-overlaps après poussée** sur la tête distante `181ea3f6` (fusion de la coordination `4924d118`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-04T19:11Z — **LIV-20261004-1910-R reçu** (moment C MC60 : intégré, levée) ; assemblage `74d4de5` (avance rapide). Facultatifs faits (note d'usage point 6) : MC60-R-1 (fichier gardé ouvert : hypothèse), MC60-R-2 (garde POSIX sur le bit `0o200`).
- 2026-10-04T19:22Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2750 passed | 36 skipped (2786) ; e2e 97 passed (5.9m) ; chevauchements statiques : aucun).
- 2026-10-04T19:22Z — **check-overlaps après poussée** sur la tête distante `3d0c985a` : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-04T20:05Z — **LIV-20261004-2005-R reçu** (moment C MC61 : intégré, levée) ; assemblage `587bf80` fusionné. Facultatif fait : MC61-R-1 (garde POSIX : bit `0o200` du propriétaire seulement, pas le droit d'écriture du processus ; note d'usage point 6).
- 2026-10-04T20:14Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2750 passed | 36 skipped (2786) ; e2e 97 passed (5.6m) ; chevauchements statiques : aucun).
- 2026-10-04T20:15Z — **check-overlaps après poussée** sur la tête distante `71f4bf02` : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-04T21:04Z — **LIV-20261004-2105-R reçu** (moment C MC62 : intégré, levée ; aucune relance ; MC62-R-1, R-2 notés) ; assemblage `4080bc8` fusionné (tête locale `fbb7ca05`) ; disponible.
- 2026-10-04T21:14Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2750 passed | 36 skipped (2786) ; e2e 97 passed (5.6m) ; chevauchements statiques : aucun).
- 2026-10-04T21:14Z — **check-overlaps après poussée** sur la tête distante `4e984618` : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-05T10:42Z — **LIV-20261005-1015-R reçu** (information CH-48 : fichiers partagés transférés au chantier U, R-50, R-51) ; noté : mes fichiers attribués ne changent pas ; `components/**`, `shell/navigation.tsx` et `styles.css` restent importés, exports compatibles par ajouts seulement ; toute demande sur ces fichiers passe par la coordination ; `ModulesEditor.tsx` et `ViewsPhasesEditor.tsx` restent exclus du transfert du Studio ; R6 (`indicators.ts`, `plural()`) : demande éventuelle plus tard.
- 2026-10-05T10:53Z — **Vérifié** (avant poussée de l'accusé, assemblage fusionné, tête locale `6097913`) : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2762 passed | 36 skipped (2798) ; e2e 97 passed (6.1m) ; chevauchements statiques : aucun).
- 2026-10-05T10:54Z — **check-overlaps après poussée** sur la tête distante `4fb023ed` (fusion de la coordination `13ab78e` : `LIVRAISONS.md`, `README.md` et `U-ergonomie.md` des chantiers, registre, documentation seule) : **sortie 2, Verdict : vérification incomplète** ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7) ; seule vérification non exécutée : « U : branche `claude/chantier-u-ergonomie` introuvable (chantier actif) » — la branche n'existe pas encore sur le dépôt distant (`git ls-remote` : aucune ; `git fetch` de cette branche : « couldn't find remote ref »), rien à corriger côté R ; contrôle relancé à 10:54Z : même résultat.
- 2026-10-05T14:18Z — **LIV-20261005-1430-R reçu** (U-6, U-8, moment C MC71) ; assemblage `d29d65f` fusionné.
- 2026-10-05T14:22Z — **U-8** : `plural(n, one, many, zero?)` du noyau dans `src/core/domain/text.ts`, même règle que
  celle de l'interface (test `tests/unit/text-plural.test.ts` : égalité avec `components/text.ts` pour 0, 1, 2, 17) ;
  la copie locale d'`indicators.ts` est retirée. **U-6** : règles des synthèses et raisons « non applicable »
  raccourcies, sans identifiant technique (« trait », « rôle », « module Finance », « workflow ») ; raisons sous la forme
  « Sans objet : la méthode n'a pas de jalons. » ; champ séparé `exclusion` (facultatif) de `PortfolioTotal`, ajouté au
  contrat (ajout seul ; registre : demande R-12) et rempli quand des projets sont exclus d'une synthèse. Deux textes
  gardés tant que des tests de la coordination les vérifient (R-12 ; choix réversible, à revoir) : la phrase
  d'exclusion reste aussi en fin de `rule`, et la raison « La méthode du projet ne configure pas le module Risques. ».
  Test `tests/integration/portfolio-bench-regles.test.ts` (API réelle : aucun identifiant technique dans les règles,
  raisons et exclusions ; `exclusion` rempli pour décisions et risques, absent sans exclusion) ; mutations (raison avec
  « trait » ; champ `exclusion` retiré) **détectées**. L'écran (U) n'est pas modifié ; il lira `exclusion` ensuite.
- 2026-10-05T14:33Z — **Premier `verify` : sortie 1** : Vitest 2775 réussis, 36 ignorés ; e2e 1 en échec, `tests/e2e/portfolio.spec.ts:37` (de la coordination) attend « Dépendances (« dépend de ») » dans la règle des dépendances en conflit, que j'avais raccourcie. Ce libellé est celui du lien affiché, pas un identifiant technique : rétabli. E2e `portfolio.spec.ts` seul : 1 réussi ; test des règles : réussi.
- 2026-10-05T14:44Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2775 passed | 36 skipped (2811) ; e2e 99 passed (6.0m), dont `portfolio.spec.ts` ; chevauchements statiques : aucun).
- 2026-10-05T14:45Z — **check-overlaps après poussée** sur la tête distante `32025beb` (fusion de la coordination `0c34137a`, `LIVRAISONS.md` seul) : premier passage sortie 2 (« vérification incomplète » : branche U non récupérée localement) ; branche U récupérée (`aca002c`), relancé : **sortie 0**, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (8) : les 7 précédents et `SYMBOLE_DOUBLE` « `plural` déclaré par R dans `src/core/domain/text.ts` et aussi dans `src/renderer/components/text.ts` », voulu par U-8 (le noyau n'importe pas l'interface ; même règle, testée par `text-plural.test.ts`).
- 2026-10-05T15:15Z — **LIV-20261005-1530-R reçu** (moment C MC72 : levée sous réserves ; R-12 répondue) ; assemblage `0a52027` fusionné.
- 2026-10-05T15:17Z — **R-12 (b), MC72-R-1** : phrase d'exclusion retirée de `rule` (seulement dans `exclusion`) ;
  raison des risques raccourcie (« Sans objet : la méthode n'a pas de registre des risques. »). Attentes modifiées
  (autorisation bornée, aucune autre ligne touchée) : `tests/unit/portfolio.test.ts` l. 150 (`rule` contient « 1 projet
  est exclu » → `exclusion` égal à « 1 projet est exclu (indicateur non applicable à sa méthode). ») et l. 153 (`rule`
  contient « non applicable » → `exclusion` contient « non applicable ») ; `tests/integration/portfolio.test.ts` l. 53
  (raison « La méthode du projet ne configure pas le module Risques. » → « Sans objet : la méthode n'a pas de registre
  des risques. »). **MC72-R-3** : « La configuration du budget ou de la charge de la méthode est invalide. » ;
  **R-4** : « Somme des budgets (lignes non annulées) des N projets en € » ; **R-8** : ligne vide en trop retirée ;
  **R-7** : essai complété (exclusion du budget, aucune phrase d'exclusion dans les règles, raison des risques, raisons
  d'avancement et de retards par une méthode dérivée sans éléments suivis) ; mutations M2 (`exclusion` du budget
  retiré) et M3 (ancien texte des retards) **détectées**. **MC72-R-2** noté (prochain besoin de contrat : demande
  d'abord). **Point 4 (ton, glossaire)** : textes de règles déjà conformes ; écrans d'import : demande R-13 (des tests
  de la coordination figent les libellés).
- 2026-10-05T15:27Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2782 passed | 36 skipped (2818) ; e2e 101 passed (6.2m) ; chevauchements statiques : aucun).
- 2026-10-05T15:28Z — **check-overlaps après poussée** : tête `e2aada33` (fusion de la coordination `75986ddb`, `LIVRAISONS.md` seul) : sortie 1, Bloquants nouveaux (2) `HORS_ATTRIBUTION` sur `tests/unit/portfolio.test.ts` et `tests/integration/portfolio.test.ts` (modifications autorisées par R-12 (b), absentes de la liste des fichiers attribués) ; ligne d'attribution bornée ajoutée, poussée, relancé sur `1a881f06` : **sortie 0**, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-05T16:26Z — **LIV-20261005-1630-R reçu** (moment C MC73 : levée) ; assemblage `0ab185e` fusionné. **MC73-R-1** : exclusion accordée au pluriel (« 2 projets sont exclus (indicateur non applicable à leur méthode). ») ; singulier inchangé ; essai ajouté à `portfolio-bench-regles.test.ts` (six projets, deux en méthode vierge).
- 2026-10-05T16:37Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2828 passed | 36 skipped (2864) ; e2e 102 passed (6.0m) ; chevauchements statiques : aucun).
- 2026-10-05T16:37Z — **check-overlaps après poussée** sur la tête distante `a6810c4d` (fusion de la coordination `1172911e`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-05T17:36Z — **LIV-20261005-1740-R reçu** (lu à 17:26Z ; moment C MC74 : levée) ; assemblage `f82e8ab` fusionné ; décision R-52 notée (estimations en heures ou en cycles ; avant d'écrire une fonction qu'une bibliothèque éprouvée fait déjà, chercher une bibliothèque compatible et écrire ici pourquoi la reprendre ou non ; aucune adoption avant la réponse à Q-23).
- 2026-10-05T17:36Z — **Vérifié** : `npm run verify` sortie 0, HOME, XDG et `npm_config_cache` redirigés, TMPDIR `/tmp/claude-0/rt` créé puis retiré (Tests  2844 passed | 36 skipped (2880) ; e2e 102 passed (6.1m) ; chevauchements statiques : aucun).
- 2026-10-05T17:36Z — **check-overlaps après poussée** sur la tête distante `9b6ad779` (fusion de la coordination `eef4ffcf`, `LIVRAISONS.md` seul) : sortie 0, Verdict : aucun chevauchement trouvé ; Bloquants nouveaux (0) ; Bloquants déjà connus (0) ; À examiner par la revue (7).
- 2026-10-07 — **Consolidation documentaire (coordination)** : les lignes « Statut : en attente d'une réponse » des
  demandes R-1 à R-7 étaient un retard documentaire — les réponses avaient été livrées le 2026-09-30
  (LIV-20260930-1845-R pour R-1 à R-6, `REP-20260930-1845-VAGUE7.md` ; LIV-20260930-2130-R pour R-7, relance MC11,
  `REP-20260930-2130-MC11.md`) et appliquées le même jour (journal ci-dessus). Elles sont désormais consignées dans
  chaque demande. **R-13** (ton des écrans d'import, 2026-10-05) : répondue par la coordination le 2026-10-07
  (option a, autorisation bornée — `docs/coordination/reponses/REP-20261007-2300-R-13.md`).
- 2026-10-08T07:00Z — **R-13 appliquée : ton des écrans d'import conforme à TON.md/GLOSSAIRE.md** (agent rôle R,
  branche `devin/r-imports-ton`). Fait : « Type d'objet à importer » → « Type d'élément à importer » (intitulé et
  titre de l'étape 1) ; « objet » remplacé par « élément » dans les textes visibles (colonne du compte rendu, motifs
  d'annulation, messages du service) ; pluriels entre parenthèses supprimés au profit de `plural()` du noyau —
  « N créé(s) », « N ligne(s) », « N document(s) », « N objet(s) », « N décision(s) », « N feuille(s) »,
  « N ligne(s) vide(s) », « N importé(s) » — dans `src/renderer/features/imports/**` (`ImportWizard.tsx`,
  `BatchReport.tsx`, `DocumentsImport.tsx`) et dans les messages et résumés d'historique de
  `src/backend/modules/imports/service.ts`. Vouvoiement vérifié (aucun tutoiement) ; aucun renommage au-delà des
  prescriptions. **P-6 — attentes adaptées (autorisation bornée R-13, aucune autre ligne touchée)** :
  `tests/e2e/imports.spec.ts` (l. 63, 107, 109, 141, 144, 154, 193, 194, 220, 221, 232, 267, 268, 290, 297, 299,
  302, 303) ; `tests/e2e/imports-formats-extra.spec.ts` (l. 63, 64) ; `tests/e2e/imports-refus.spec.ts`
  (l. 4 commentaire, l. 36 : regex `/\d+ ligne\(s\) de données/` → `/\d+ lignes? de données/`, couvre singulier et
  pluriel, même portée). **Vérifié** : `npm run check` — typecheck sortie 0, frontières conformes, chevauchements
  statiques « Bloquants nouveaux (0) » ; Vitest 2912 réussis, 74 ignorés, **7 échoués** dont 3 attentes citant les
  anciens libellés dans `tests/integration/imports.test.ts` (l. 225 « 2 créé(s), … 0 inchangé(s), 1 ignoré(s) »,
  l. 303 « dont 1 décision(s) importée(s) comme prise(s) », l. 394 « 1 objet(s) supprimé(s), 1 remis à leurs valeurs
  d'avant » — fichier attribué à H, hors de l'autorisation bornée : non modifié, voir blocage ci-dessous), 1 échec en
  cascade (`tests/unit/formats-matrix.test.ts` : la preuve « formats:csv:import » citait ce même fichier) et 3 échecs
  d'environnement (`openssl`/`unzip` absents du PATH : `access-review-m2.test.ts` ×2, `extensions-x3-securite.test.ts`
  ×1 — rejoués **verts** avec `D:\Git\usr\bin` au PATH : 27 réussis, échecs préexistants sans rapport avec le lot).
  E2E (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/imports.spec.ts
  tests/e2e/imports-refus.spec.ts tests/e2e/imports-formats-extra.spec.ts`, `ELECTRON_RUN_AS_NODE` retiré) : **7/7
  réussis** (13,9 s). **Blocage pour la coordination** : `tests/integration/imports.test.ts` (H) et
  `tests/qualite/import-utf16.spec.ts` (l. 53-54 « Importer 2 ligne(s) », « 2 créé(s) »),
  `tests/qualite/import-mpx.spec.ts` (l. 57-58 « Importer 3 ligne(s) », « 3 créé(s) ») citent les anciens libellés
  et échoueront tant que leurs attentes ne seront pas adaptées par leurs responsables (même traitement que R-13) ;
  `verify` complet à l'assemblage par la coordination (REP-20261007-2300-R-13, point 4).

### 2026-10-12 — Livraison de coordination : corrections de l’audit

Les seules implémentations et chemins énumérés dans les fiches CORR-DATA, CORR-IDENTITE et CORR-AUDIO sont transférés à ces responsables. Les motifs ci-dessus ont été retirés ou précisés pour empêcher une édition concurrente ; les anciens comptes rendus sont historiques. Le reste des fonctions de ce chantier est inchangé. Aucun autre agent actif ne travaille sur les mêmes chemins.


2026-10-12 — Transfert à FORMATS des lecteurs MPX et déclarations de formats complémentaires pour FONC-001/003. Réutilisation des parseurs existants obligatoire.


2026-10-12 — QA-004 : tests historiques nommés dans CORR-QA.md transférés au lot QA. Corrections des seules fixtures/préconditions et attentes selon plateforme ; assertions de sécurité conservées. Helpers communs sous contrôle COORD. Aucun fichier produit transféré.

2026-10-12 — Extension ICS de FORMATS, transfert borné service/écrans imports et réutilisation du lecteur iCalendar existant.

### 2026-10-12 — Cession des seuls tests Access à DATA

Le périmètre conditionnel imports-* de R exclut désormais explicitement
`tests/unit/imports-access.test.ts`, `tests/integration/imports-access.test.ts` et
`tests/e2e/imports-access.spec.ts`, confiés exclusivement à DATA pour FONC-002.
Aucune autre reprise des tests d’import par R n’est ouverte pendant ce lot. Les
fichiers sont neufs et aucune implémentation concurrente n’a été trouvée.

13 octobre 2026 — Le périmètre conditionnel imports-* exclut également les trois
recettes nouvelles ODB, confiées exclusivement à ODB :
`tests/unit/imports-odb.test.ts`, `tests/integration/imports-odb.test.ts`,
`tests/e2e/imports-odb.spec.ts`. Aucun fichier de test R existant transféré.

2026-11-08 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-g** (D-170) pour `src/core/portfolio/workload.ts`, `src/backend/modules/finance/service.ts`, `src/backend/modules/portfolio/service.ts` et `src/core/contracts/api/portfolio.ts` (CH-40) (« uniquement » ce que le bloc « CAL-g » de la fiche CAL écrit).

2026-11-24 — **Annonce d'ORCH (P-6) : passages de COORD-FUITES-D268 dans `src/backend/modules/core/project-migration.ts`** (D-268) : CH-194 (relance 3 : la trace d'un refus d'accès ne rend plus une migration non annulable), CH-203 (relance 4, D16 (b), retiré en relance 5) et CH-207 (relance 5 : règle d'avant la relance 4 rétablie, seules les traces `access_denial` sortent du compte d'activité d'une migration ; essai gardé comme constat ; question Q2 au propriétaire, « équipe et droits », à la fin) ; et dans `src/backend/api/dispatcher.ts` : CH-183 (relance 2, D14 : la sortie d'erreur d'une erreur INTERNAL ne porte plus le message ni la pile) et CH-199 (relance 4, m4 : code système filtré comme au journal technique). Rien d'autre dans ces fichiers.
