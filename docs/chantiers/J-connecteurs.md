# Chantier J — Connecteurs vers des outils externes

- **Branche** : `claude/chantier-j-connecteurs` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-39 (« Expert : connecter un outil externe. Correspondances et système maître sont explicites ; conflit,
  erreur de synchronisation et reprise sont visibles »)
- **Dépend de** (lecture seule) : projets, objets, liens, phases et méthodes du noyau (`projects.*`, `items.*`,
  `links.*`, `phases.*`, `methods.*`), option de service `correlationId` des services d'objets (opérations d'ensemble,
  voir `CONTRACTS.md`), lecture CSV et XLSX et conversions de l'import (`src/core/imports/csv.ts`,
  `src/core/imports/xlsx.ts`, `src/core/imports/convert.ts` : **à réutiliser, jamais à réécrire**), écriture CSV
  unique `src/core/domain/csv.ts`, réunions (`meetings.*`, lecture), dialogues natifs (`shell.*`), historique
  (`history.*`), utilitaire ZIP partagé `src/backend/util/zip.ts` (petits fichiers)
- **Session** : `session_01TmewG1KrtoHLBsLMRLpV79` (lancée le 2026-09-27) ; **responsable** au registre des responsabilités : ligne `UC39.connecteurs`
- **Question au propriétaire déjà posée** : R-18 (outils externes prioritaires, connecteur réseau) ; ne pas la
  reposer, avancer sur les connecteurs par fichiers

## Principes (décidés par la coordination)

- **Local d'abord** : en V1, un connecteur échange par des **fichiers** choisis par l'utilisateur (aucun réseau,
  aucun compte, aucun service externe). Un connecteur réseau vers un outil précis relève d'une décision du propriétaire
  (question R-18, déjà posée).
- **Connexion explicite** : une connexion appartient à un projet et décrit l'outil (genre de connecteur), le fichier,
  le type d'objet, les **correspondances** (colonne ↔ champ, libellé ↔ état ou option) et le **système maître de chaque
  champ** (Project OS ou le fichier externe), modifiables et affichés.
- **Synchronisation en deux temps** : *analyse* sans écriture (changements de chaque côté depuis la dernière
  synchronisation, **conflits** quand les deux côtés ont changé la même valeur, erreurs par ligne expliquées) puis
  *application* confirmée par un humain, qui tranche chaque conflit (garder la valeur de Project OS, prendre celle du
  fichier, ignorer). Aucune correction silencieuse ; aucune valeur devinée.
- **Erreur et reprise visibles** : une synchronisation qui échoue (fichier verrouillé par un tableur, valeur invalide,
  fichier modifié pendant l'opération) ne modifie rien (transaction ; écriture du fichier en dernier, par fichier
  temporaire puis renommage, version précédente conservée) ; la cause est affichée ; reprendre = relancer l'analyse.
  Chaque synchronisation est tracée (qui, quand, fichier et empreinte, changements, conflits et choix, erreurs).
- **Aucune suppression automatique** : un objet absent du fichier, ou une ligne disparue, est signalé et n'est jamais
  supprimé sans choix explicite.
- Les changements passent par les services du noyau (révision optimiste, workflows, contrôles bloquants de la
  méthode, option `correlationId`) ; une ligne en erreur n'est pas appliquée.
- **Acceptation humaine** (règle 5 de `docs/CONTRACTS.md`, étendue aux connecteurs le 2026-09-27) : la confirmation
  explicite de l'application vaut acceptation, à quatre conditions — changements et états visés montrés ligne par
  ligne, conflits tranchés un à un ; décision arrivant dans un état terminé signalée et confirmée à part ;
  provenance `{ kind: 'connector', connectionId, syncId, sourceLabel }` et auteur enregistrés ; aucune condition de
  transition contournée.
- **Réutilisation imposée, jamais de réécriture** (revue indépendante du lancement, 2026-09-27) :
  - lecture : `src/core/imports/csv.ts`, `xlsx.ts`, `encoding.ts` ; correspondances : `src/core/imports/mapping.ts`
    (`importTargets`, `suggestMapping`, `statePath`) ; conversions : `src/core/imports/convert.ts` ; rapprochement
    initial (première synchronisation, par référence puis titre) : `buildPlan` de `src/core/imports/plan.ts` ; tout
    changement nécessaire dans `src/core/imports/**` est une **demande** au coordinateur (moment B), jamais une copie ;
  - écriture : `csvCell` et `csvLines` de `src/core/domain/csv.ts`, relecture de ce que J a écrit par `readCsvCell`
    (aller-retour fidèle, nombres jamais préfixés ; une correction de cette règle se fait dans `csv.ts` par la
    coordination, jamais dans J) ; l'import (H) lit les fichiers d'autres outils tels quels, sans `readCsvCell` ; une option à choix multiples dont un libellé contient un
    séparateur (`;`, `,`, `|`) est écrite par sa clé ; aller-retour prouvé par des tests ;
  - dates des événements d'agenda : `roleDate` de `src/core/domain/method-model.ts` (règle unique, CH-25) ;
  - **analyse** : les contrôles du noyau sont expliqués par ses fonctions pures (`checkTransition`,
    `transitionOptions` de `src/core/domain/workflow.ts`, `evaluateRules`, `applyFieldPatch`, `missingRequired`),
    jamais par un rejeu dans une transaction annulée (ce serait une copie de `simulate` de l'import) ;
  - **application d'une synchronisation** : moteur propre à J (maître par champ, conflits, valeur vidée côté maître =
    valeur effacée, identifiants stables après la première synchronisation), qui compose les services du noyau ; ce
    n'est pas une seconde implémentation de l'import (sémantique différente : une cellule vide ne vaut pas « valeur
    conservée »), inscrit au registre ; il ne recopie ni `simulate` ni `applyRow` du module d'import ;
  - un écrivain XLSX éventuel est une fonction nouvelle, inscrite au registre au nom de J (ligne `TECH.xlsx-ecriture`
    à demander) ; à défaut, le tableur d'échange s'écrit en CSV.
- Aucune IA ; aucune règle métier propre à une organisation ; aucune dépendance nouvelle sans revue de licence
  consignée (préférer aucune).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/connectors.ts` (méthodes `connectors.*`)
- `src/core/connectors/**` (logique pure : connexions, comparaison, conflits, formats d'échange)
- `src/backend/modules/connectors/**` (migrations `connectors.NNNN_nom`, service, état de synchronisation)
- `src/renderer/features/connectors/**` (section d'espace « Connecteurs » ; onglet de projet « Connecteurs »
  seulement pour un projet qui a une connexion, depuis la livraison d'EC-21 : LIV-20260927-0248-J-EC21)
- `tests/unit/connectors*.test.ts`, `tests/integration/connectors*.test.ts`, `tests/e2e/connectors.spec.ts`,
  fichiers de test sous `tests/fixtures/connectors/`
- `docs/chantiers/J-connecteurs.md`

Le module est pré-câblé par la coordination (contrat vide, backend, interface, registres). Tout autre fichier est en
lecture seule, en particulier `src/core/imports/**` (à réutiliser tel quel) : les demandes vont dans « Demandes au
coordinateur » (ex. une option d'une fonction de `src/core/imports/**`), avec un contournement si possible. La
provenance `connector` existe déjà dans le contrat des entités.

## Résultats attendus

1. **Tableur d'échange (CSV ou XLSX)**, connecteur bidirectionnel : création d'une connexion (fichier, type d'objet,
   correspondances, maître par champ), première synchronisation (export des objets du projet ou rapprochement avec un
   fichier existant), puis synchronisations suivantes avec analyse, conflits tranchés et application confirmée.
2. **Agenda (fichier ICS, RFC 5545)**, connecteur sortant (Project OS maître) : échéances d'actions, dates prévues des
   jalons de phase et réunions, exportées dans un fichier lisible par les agendas courants ; identifiants stables pour
   que la mise à jour remplace les événements au lieu de les dupliquer.
3. **Section « Connecteurs » de l'espace** (création d'une connexion pour un projet, état de chaque connexion :
   dernière synchronisation, erreurs, conflits en attente, historique, reprise) : entrée principale. **Onglet de
   projet « Connecteurs »** permis depuis la livraison d'EC-21 (LIV-20260927-0248-J-EC21) **seulement** par
   `isAvailable: (ctx) => ctx.moduleData.connectors === true`, avec `hasProjectData` déclaré dans le module backend
   de J (une connexion existe pour le projet) : la liste des onglets figée par `tests/e2e/tranche1.spec.ts` (ligne
   partagée, CH-23) ne change pas.
4. Historique du projet lisible (`data.summary`) ; événements d'une synchronisation corrélés (`correlationId`).

## Critères de validation

- Unitaires : comparaison à trois points (dernier état synchronisé, Project OS, fichier), conflits, maître par champ,
  lignes disparues, erreurs par ligne ; écriture ICS (échappement, fins de ligne, dates, identifiants stables).
- Intégration : analyse sans écriture ; application → objets modifiés par les services du noyau, fichier réécrit
  pour les champs dont Project OS est maître ; conflit non tranché bloquant l'application de cette ligne seulement ;
  échec au milieu → rien de modifié, cause lisible ; projet clôturé refusé ; persistance après réouverture.
- e2e `tests/e2e/connectors.spec.ts` (Electron réel, dialogues natifs simulés) : connexion à un tableur d'échange →
  modification des deux côtés → analyse avec un conflit → choix → application → vues à jour et fichier réécrit →
  relance : état et historique conservés ; export d'agenda.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md` (une entrée par question, ID stable `J-<n>`, statut exact
`en attente d'une réponse`, session, branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer).

### J-1 — Libellés du Journal pour les événements des connecteurs
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier J — session session_01TmewG1KrtoHLBsLMRLpV79 — branche claude/chantier-j-connecteurs — commit 4171db6 — 2026-09-27T03:06Z
- Session destinataire : session_01TmewG1KrtoHLBsLMRLpV79
- Question exacte : « Ajouter aux libellés d'entité du Journal (`src/renderer/features/history/JournalPage.tsx`) `connector: 'Connecteur'` et `connector_sync: 'Synchronisation de connecteur'` ? »
- Contexte : les événements du module portent `entityKind` `connector` (connexion créée, modifiée, retirée : actions du noyau `created`, `updated`, `archived`, déjà libellées) et `connector_sync` (synchronisation appliquée ou échouée : action `created`), tous avec `data.summary` ; l'historique du projet est donc lisible, mais le filtre « genre » du Journal affichera la clé brute.
- Options : (a) libellés ajoutés par la coordination (fichier de la coordination) ; (b) statu quo (clé brute dans le Journal).
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : REP-20260927-0313-J-1
- Historique des réponses : REP-20260927-0313-J-1
- Travaux : fait par la coordination (`src/renderer/features/history/JournalPage.tsx` : « Connecteur », « Synchronisation de connecteur ») ; constaté après fusion de `origin/claude/cool-curie-c6snmd` et `npm run verify` vert (journal du 2026-09-27T03:27Z).

### J-2 — Écriture du tableur d'échange en XLSX
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier J — session session_01TmewG1KrtoHLBsLMRLpV79 — branche claude/chantier-j-connecteurs — commit 4171db6 — 2026-09-27T03:06Z
- Session destinataire : session_01TmewG1KrtoHLBsLMRLpV79
- Question exacte : « Faut-il un écrivain XLSX pour le tableur d'échange (ligne de registre `TECH.xlsx-ecriture` au nom de J), ou le CSV suffit-il en V1 ? »
- Contexte : la fiche prévoit « à défaut, le tableur d'échange s'écrit en CSV » ; c'est ce qui est livré (CSV UTF-8 avec BOM, séparateur conservé, lisible et enregistrable par les tableurs courants). Une connexion refuse un fichier `.xlsx` avec un message qui invite à enregistrer la feuille en CSV. Un écrivain XLSX serait une fonction nouvelle (parties XML + `ZipWriter` de `src/backend/util/zip.ts`), sans dépendance.
- Options : (a) CSV seul en V1 (livré) ; (b) ligne `TECH.xlsx-ecriture` attribuée à J, écrivain XLSX et lecture par `readSheet` de `src/core/imports/xlsx.ts` (réutilisée) ; (c) écrivain XLSX confié à un autre responsable.
- Bloqué : format XLSX du tableur d'échange seulement
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260927-0404-J-2 (remplace REP-20260927-0313-J-2)
- Historique des réponses : REP-20260927-0313-J-2, REP-20260927-0404-J-2
- Travaux : faits par J (tests : refus d'un `.xlsx` à la création, relance 1, et à l'analyse, relance 2, message identique) ; le tableur d'échange reste en CSV, refus expliqué d'un `.xlsx` conservé ; écriture fidèle dans un classeur XLSX suivie par la coordination (écart EC-30).

### J-3 — Documentation partagée à l'intégration
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier J — session session_01TmewG1KrtoHLBsLMRLpV79 — branche claude/chantier-j-connecteurs — commit 4171db6 — 2026-09-27T03:06Z
- Session destinataire : session_01TmewG1KrtoHLBsLMRLpV79
- Question exacte : « À l'intégration, la coordination peut-elle inscrire le module `connectors` dans `docs/ARCHITECTURE.md` §7 bis, le contrat `connectors.*` et la migration `connectors.0001_init` au journal de `docs/CONTRACTS.md`, et UC-39 dans `docs/STATUS.md` ? »
- Contexte : fichiers de la coordination. Texte proposé pour §7 bis : « `connectors` (chantier J) — Connexions par fichier : tableur d'échange CSV bidirectionnel (maître par champ, conflits tranchés un à un), agenda ICS sortant — Tables `connector_connections`, `connector_links` (dernier état synchronisé), `connector_syncs` (trace immuable par déclencheurs) ; fichier écrit en dernier (temporaire puis renommage, version précédente sous `files/connectors/<connexion>/`) ; événements `connector` et `connector_sync` avec `data.summary`, corrélés à la synchronisation ; provenance `connector` ; confirmation de l'application = acceptation humaine (règle 5) ».
- Options : (a) inscrit par la coordination à l'intégration ; (b) autre rédaction.
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : REP-20260927-0313-J-3
- Historique des réponses : REP-20260927-0313-J-3
- Travaux : coordination, à l'intégration de J, à partir du compte rendu final.

### J-4 — `tests/integration/module-data.test.ts` compare `moduleData` à l'identique
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier J — session session_01TmewG1KrtoHLBsLMRLpV79 — branche claude/chantier-j-connecteurs — commit 4171db6 — 2026-09-27T03:06Z
- Session destinataire : session_01TmewG1KrtoHLBsLMRLpV79
- Question exacte : « Remplacer, dans `tests/integration/module-data.test.ts` (lignes 29, 33 et 45), `expect(….moduleData).toEqual({ documents: X })` par `expect(….moduleData.documents).toBe(X)` (ou `toMatchObject`), pour que la déclaration de `hasProjectData` par un autre module ne casse pas le test ? »
- Contexte : la livraison LIV-20260927-0248-J-EC21 demande à J de déclarer `hasProjectData` dans son module backend (fait). `moduleData` contient alors `{ documents, connectors }` et les trois assertions `toEqual` échouent : `npm run verify` sur la branche J = 1 test en échec (`module-data.test.ts:29`), tout le reste vert. Fichier de la coordination : J ne le modifie pas (règle 13). Preuve que le correctif suffit : `npm run verify` vert dans un arbre temporaire avec ce seul changement (journal ci-dessous).
- Options : (a) assertions ciblées sur `documents` (proposé) ; (b) J retire `hasProjectData` et l'onglet de projet (contraire à la livraison EC-21).
- Bloqué : `npm run verify` vert sur la branche J (un seul test) et donc l'intégration de J telle quelle
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260927-0313-J-4
- Historique des réponses : REP-20260927-0313-J-4
- Travaux : fait par la coordination (assertions sur `moduleData.documents`) ; vérifié sur la branche J après fusion : `npm run verify` code 0 (journal du 2026-09-27T03:27Z).

## Journal

- 2026-09-27 — fiche créée par la coordination (moment A de `docs/chantiers/controle/PROCEDURE.md`).
- 2026-09-27 — lancement du chantier (session `session_01TmewG1KrtoHLBsLMRLpV79`), branche créée depuis
  `origin/claude/cool-curie-c6snmd` (`12d9b60`). Base constatée verte : `npm ci` puis `npm run verify` (types,
  frontières, chevauchements statiques, 475 tests unitaires et d'intégration, 35 e2e : code 0). `git fetch --all` :
  aucune écriture ICS ni moteur de synchronisation dans les branches non intégrées. Reste à faire : contrat
  `connectors.*`, logique pure, backend, section « Connecteurs », e2e.
- 2026-09-27 — tranches 1 et 2 faites : contrat `connectors.*` (10 méthodes), logique pure `src/core/connectors/`
  (valeurs, comparaison à trois points, conflits, lignes disparues, fichier de sortie ; ICS ; agenda), module backend
  (migration `connectors.0001_init`, service, écriture sûre du fichier). Réutilisés sans copie : `convertCell`,
  `resolveChoice`, `importTargets`, `suggestMapping`, `statePath`, `buildPlan` (première synchronisation),
  `decodeBytes`, `detectDelimiter`, `readTable` de `src/core/imports/**` ; `csvLines`, `CSV_BOM`, `readCsvCell` de
  `src/core/domain/csv.ts` ; `roleDate` ; `applyFieldPatch`, `initialFieldValues`, `missingRequired`,
  `applyFormulas`, `evaluateRules`, `checkTransition` du noyau ; services d'objets avec `correlationId`. Vérifié :
  `npx vitest run tests/unit/connectors.test.ts tests/integration/connectors.test.ts` (23 + 11 tests), mutation de
  la détection de conflit → 2 échecs (tests probants), puis `npm run check` (509 tests, chevauchements : aucun).
  Reste à faire : section « Connecteurs », e2e, compte rendu.
- 2026-09-27 — tranche 3 faite : section d'espace « Connecteurs » (création et modification d'une connexion, fichier
  par dialogue natif, correspondances et maître par champ, analyse avec conflits et décisions par ligne, application
  confirmée, état, historique, retrait motivé), e2e `tests/e2e/connectors.spec.ts`. Défaut trouvé par l'e2e et
  corrigé : le choix d'un conflit s'affichait seulement au retour de l'analyse (bouton radio contrôlé par la réponse)
  → choix affichés tout de suite.
- 2026-09-27T03:03Z — **LIV-20260927-0248-J-EC21 reçu** (écart EC-21 livré, `cbcb381`), lu dans `LIVRAISONS.md` de la
  branche de coordination au moment de sa fusion (le message n'a pas été vu plus tôt dans la session). Fait : fusion
  de `origin/claude/cool-curie-c6snmd` (`784af3e`) sans conflit ; `hasProjectData` du module backend (une connexion
  existe pour le projet) ; onglet de projet « Connecteurs » (`isAvailable: (ctx) => ctx.moduleData.connectors ===
  true`) ; section 3 et fichiers attribués de la fiche mis à jour. Vérifié : test d'intégration (`moduleData.connectors`
  faux puis vrai), e2e `connectors.spec.ts` (onglet présent après relance) et `tranche1.spec.ts` (liste des onglets
  inchangée) : 4 e2e passés.
- 2026-09-27T03:06Z — questions J-1 à J-4 consignées (commit `4171db6`) ; J-4 bloquait `npm run verify` (un test de
  la coordination). Puis fusion de `origin/claude/cool-curie-c6snmd` (`c0c8c51`, EC-22) sans conflit ; libellés du module
  préfixés `SYNC_…` (homonymes signalés par `check-overlaps --chantier J`, désormais sans constat). Compte rendu
  final ci-dessous.
- 2026-09-27T03:14Z — message de LIV-20260927-0248-J-EC21 (déclencheur `trig_01CufrB114q6eMQykAizGRar`, parti à 02:47:34Z) lu
  dans la file de notifications de la session, après le travail. Tout ce qu'il demande était déjà fait : fusion,
  accusé de réception à 03:03Z, section 3, `hasProjectData` et onglet conditionnel. Rien de plus à faire.
- 2026-09-27T03:27:53Z — **LIV-20260927-0327-J-REP reçu** (réponses J-1 à J-4, rapports
  `docs/coordination/reponses/REP-20260927-0313-J-<n>.md`). Fait : fusion de `origin/claude/cool-curie-c6snmd`
  (intégration du chantier I comprise) sans conflit ; statuts J-1 à J-4 mis à jour ; horodatages des questions
  corrigés (03:06Z, heure du commit `4171db6` qui les a introduites, et non 03:10Z / 03:12Z). Vérifié sur `33fd083` :
  `npm run verify` code 0 (545 tests, 4 ignorés, 41 e2e ; chevauchements : aucun) et `npm run licenses` code 0.
- 2026-09-27T04:09:36Z — **LIV-20260927-0409-J-RELANCE reçu** : branche intégrée (fusions `1457325`, `53b7028`),
  revue du moment C (`docs/chantiers/controle/revue-2026-09-27-vague-6.md`), relance C-J-5 à C-J-11. Modification
  de la coordination dans les fichiers de J, consignée ici : C-J-1, `backupFileName` de
  `src/backend/modules/connectors/files.ts` passe par `slugify` du noyau (`53b7028`). Fusion de
  `origin/claude/cool-curie-c6snmd` (`f0e7640`) sans conflit. Travaux : section « Relance du 2026-09-27 ».
- 2026-09-27T05:13:48Z — **LIV-20260927-0513-J-RELANCE2 reçu** : relance 1 intégrée (fusion `0d3f791`,
  documentation `c67ffcf`), revue du moment C de la relance 1 (NOUVEAU-J-1 accepté comme dette, CH-31), relance 2 :
  NOUVEAU-J-5 à J-9 tout de suite, NOUVEAU-J-1, J-3, J-4 et l'aide commune de J-7 après le complément annoncé. Fusion de
  `origin/claude/cool-curie-c6snmd` (`c67ffcf`) sans conflit. Travaux : section « Relance 2 du 2026-09-27 ».
- 2026-09-27T05:24:08Z — **LIV-20260927-0523-J-COMPLEMENT reçu** (ajouts de la coordination `df4bc71` :
  `columnValueChoices`, `warningDetails`, `parseCsv(…, { raw: true })`, `isWithinDirectory` / `realPathOf`). Fusion sans
  conflit, puis NOUVEAU-J-1, J-3, J-4 et J-7 faits (voir section « Relance 2 »).
- 2026-09-27T06:05:54Z — **LIV-20260927-0605-J-RELANCE3 reçu** : relance 2 intégrée (fusion `b53dbe7`,
  documentation `369be37`), revue du moment C « aucun chevauchement trouvé », relance 3 (NOUVEAU-J2-1 à J2-7, CH-11).
  Fusion de `origin/claude/cool-curie-c6snmd` (`369be37`) sans conflit. Travaux : section « Relance 3 du 2026-09-27 ».
- 2026-09-27T06:48:08Z — **LIV-20260927-0646-J-RELANCE4 reçu** : revue du moment C de la relance 3 (NOUVEAU-J2-1 et
  J2-2 levés ; chevauchement limité à CH-11, défaut de l'aide commune corrigé par la coordination, `197289b`), relance 4.
  Fusion de `origin/claude/cool-curie-c6snmd` sans conflit. Travaux : section « Relance 4 du 2026-09-27 ».
- 2026-09-27T07:46:24Z — **LIV-20260927-0745-J-CLOTURE reçu** : relances 3 et 4 intégrées (fusion `bd59c1a`, documentation
  `edb7a08`), revue du moment C sans chevauchement, UC-39 « vérifié » sous Linux (Windows non vérifié). Chantier J clos
  pour cette vague ; points restants (NOUVEAU-J4-1 à J4-7, EC-30, CH-31) repris par la coordination, qui maintient
  désormais les fichiers des connecteurs. Dernier changement poussé sur `claude/chantier-j-connecteurs`.
- 2026-09-27 — **Annotation de la coordination** (fiche close, revue du moment C des relances 3 et 4, NOUVEAU-J4-5) : le
  test cité « ligne plus large que l'en-tête » (tableau de la relance 4, NOUVEAU-J3-5) est le test unitaire de
  `tests/unit/connectors.test.ts` sur la colonne des références placée après l'enregistrement le plus large ; dans la
  section « Relance 4 », lire « les relances » au lieu de « la relances ». Accusé de clôture intégré (`9b959c6`).

## Relance du 2026-09-27 (LIV-20260927-0409-J-RELANCE, points C-J-5 à C-J-11)

Périmètre fixé par la revue indépendante du moment C ; seuls les fichiers attribués à J sont modifiés. Commit de la
relance : `df5d02a` (vérifié sur `df5d02a`).

| Point | Fait | Preuve |
|---|---|---|
| C-J-5 | *(depuis NOUVEAU-J-3 : avertissements de `buildPlan` repris par leur code, `warningDetails` ; les doublons restent formulés à partir de `duplicateOf`)* Plus aucun filtre sur le texte des avertissements de l'import. Référence d'origine d'une ligne nouvelle gardée dans la provenance (`sourceLabel` « … (référence d'origine « T-2 ») », comme `plan.ts`) et message exact | unitaire « identifiants d'un autre outil » ; intégration « fichier d'un autre outil » |
| C-J-6 | *(complété par NOUVEAU-J-4 : texte brut des enregistrements inchangés recopié)* Réécriture des cellules conservées : enregistrements bruts repris dans l'ordre du fichier (lignes vides, en-tête et colonnes libres compris), cellules conservées réécrites par `csvVerbatim` ; séparateur, encodage (Windows-1252 conservé), BOM et fins de ligne d'origine conservés. Réécritures restantes montrées dans l'analyse avant confirmation : identifiant tiers remplacé par la référence Project OS (par ligne), colonne ajoutée, conversion en UTF-8 si une valeur n'est pas représentable en Windows-1252 | unitaire « cellules conservées réécrites à l'identique » (« -1,5 », « +33 6 … », `=A1`, lignes vides, en-tête vide) ; intégration « séparateur `,`, Windows-1252, fins de ligne `\n` » (octets relus) ; mutation (`csvVerbatim` retiré) → 2 échecs |
| C-J-7 | *(calcul remplacé par `columnValueChoices`, NOUVEAU-J-1)* Éditeur des correspondances de valeurs dans l'analyse (valeurs lues, correspondance automatique, choix, « laisser vide ») ; `ConnectorAnalysis.valueChoices` (contrat de J) ; enregistrées dans la connexion (`valueMappings`) ; conservées par une modification de la connexion (API et formulaire) | unitaire « correspondances de valeurs » ; intégration « proposées, choisies, conservées » ; e2e (« Suspendue » → « Bloquée ») |
| C-J-8 | Index des références et des identifiants construit une fois par liste d'objets ; recherche des références non reliées par table | revue du code (`refIndex`, `unlinkedByRef`) |
| C-J-9 | Tests ajoutés : échec au milieu des écritures du noyau (déclencheur SQLite de test sur la 2ᵉ mise à jour : objets, fichier inchangés, cause tracée, reprise), séparateur `,`, refus `.xlsx` à la création (message identique à la lecture), identifiants tiers, cellules conservées ; e2e d'un échec d'écriture puis reprise | 5 tests d'intégration et 4 unitaires nouveaux ; e2e `connectors.spec.ts` étendu |
| C-J-10 | Fiche : commit réel des questions (`4171db6`), journal remis dans l'ordre chronologique (entrée 03:14Z), entrée « tranche 3 » corrigée (J-4 bloquait `verify`) | cette fiche |
| C-J-11 | Commentaire de `ConnectorsPage.tsx` à jour ; `.badge-danger` commun utilisé, copie locale retirée ; échec de `restore()` ajouté à la cause tracée ; copie de la version précédente retirée si l'écriture échoue ; « hors de l'espace » contrôlé sur le chemin réel (liens symboliques résolus, casse ignorée sous Windows, dossier « ..x » reconnu comme dedans, voisin « ..voisin » accepté) ; limite d'écriture = 5 000 lignes (comme la relecture) ; `CONNECTOR_MAX_BYTES`/`MAX_ROWS` repris d'`IMPORT_MAX_BYTES`/`IMPORT_MAX_ROWS` (contrat d'import lu, non modifié) ; caractères de contrôle retirés de l'ICS ; commentaire de transition « Synchronisation confirmée de … » | intégration « refus XLSX ; chemin dans l'espace refusé (lien, « ..x ») », « aucune copie orpheline » (mutation → échec) ; unitaire « caractères de contrôle » |

Décision prise dans le périmètre (hypothèse réversible) : `hasProjectData` compte aussi les connexions retirées, car
l'onglet de projet est le seul endroit où leur historique reste consultable (la section d'espace ne liste que les
connexions actives).

## Relance 2 du 2026-09-27 (LIV-20260927-0513-J-RELANCE2)

Périmètre fixé par la revue du moment C de la relance 1 ; seuls les fichiers attribués à J. Première partie
(NOUVEAU-J-5 à J-9) faite tout de suite (`b24a617`) ; NOUVEAU-J-1, J-3, J-4 et l'aide commune de J-7 (EC-32) faits
après le complément de la coordination (LIV-20260927-0523-J-COMPLEMENT, `df4bc71`).

| Point | Fait | Preuve |
|---|---|---|
| NOUVEAU-J-5 | Encodage sûr (`encodeExchange`) : fichier ASCII sans BOM dont la réécriture contient des caractères non ASCII → Windows-1252 si tout y est représentable, sinon UTF-8 avec BOM ; Windows-1252 non représentable → UTF-8 avec BOM ; tout changement d'encodage annoncé dans l'analyse avant confirmation (« Réécriture de l'encodage : … ») | intégration « fichier ASCII sans BOM et caractères accentués » (octets relus, « Réunion de clôture » lisible en Windows-1252 ; « Ω » → UTF-8 avec BOM) ; mutation → échec |
| NOUVEAU-J-6 | Fusion côté service : une modification sans `valueMappings` garde les correspondances ; un objet fourni les remplace (objet vide = retrait explicite) | intégration (API avec et sans `valueMappings`, objet vide) ; e2e (modification par le formulaire, correspondance « Suspendue » → « Bloquée » gardée) ; mutation → échec |
| NOUVEAU-J-7 (partie J) | Contrôle « fichier hors de l'espace » refait à chaque analyse, donc à chaque application (problème bloquant) ; copie de la version précédente retirée après une restauration réussie. L'aide commune sur le chemin réel (EC-32) sera adoptée avec le complément | intégration « dossier devenu un lien vers l'espace » ; « échec après l'écriture du fichier : version précédente remise en place, copie retirée, échec tracé » |
| NOUVEAU-J-8 | Tests ajoutés : limite d'écriture (5 000 acceptées, 5 001 refusées, unitaire), cause d'un échec de `restore()` (copie supprimée → message), commentaire de transition, refus `.xlsx` à l'analyse (REP-20260927-0404-J-2), liens inchangés dans « échec au milieu » | `tests/unit/connectors.test.ts` (28), `tests/integration/connectors.test.ts` (23) |
| NOUVEAU-J-1 | `sheetValueChoices` passe par `columnValueChoices` de `src/core/imports` (règle unique ; `mappedTo = chosen`, `resolved = resolved !== undefined`) : plus aucune recopie | unitaire et intégration « correspondances de valeurs » inchangés et verts ; e2e |
| NOUVEAU-J-3 | Avertissements de `buildPlan` repris par leur code (`warningDetails`) : `other_type_ref`, `same_title_other_ref`, `ambiguous_title` montrés tels quels ; doublons, référence inconnue, décision prise et règles de méthode formulés par la synchronisation ; aucun filtre sur le texte | unitaire « avertissements du plan repris par leur code » ; mutation (codes vidés) → échec |
| NOUVEAU-J-4 | Lecture `parseCsv(…, { raw: true })` : tout enregistrement inchangé (lignes voisines, en-tête sans colonne ajoutée, lignes vides) est recopié à l'octet près (`raw + end`) ; enregistrement modifié écrit par `csvLines`, et toute normalisation de ses autres cellules (guillemets, espaces de bord, fin de ligne dans une cellule) annoncée dans l'analyse ; fin de fichier sans fin de ligne conservée | unitaires « enregistrements inchangés recopiés à l'octet près » (`"Recenser"`, ` "libre" `, CRLF dans une cellule, sans fin de ligne finale, ligne voisine), « ligne ajoutée à un fichier sans fin de ligne finale » ; mutation → échec |
| NOUVEAU-J-7 (aide commune) | `isWithinDirectory` / `realPathOf` de `src/backend/util/paths.ts` à la création, à l'analyse et à l'application (ma copie `isInside`/`realPath` retirée) ; même fichier = chacun « dans » l'autre selon la même règle | intégration : lien vers l'espace suivi d'un sous-dossier absent refusé, « ..x », dossier devenu un lien |
| NOUVEAU-J-9 | Fiche : J-2 cite REP-20260927-0404-J-2 ; nombres de tests à jour ; « aucune réécriture » remplacé par la dette connue (NOUVEAU-J-1) ; lignes C-J-5 à C-J-7 ramenées à ce que fait le code ; commentaire de `readExchange` rattaché à sa fonction (`files.ts`) | cette fiche |

Vérifié (sur `c67ffcf` avant ce commit de fiche) : `npx vitest run tests/unit/connectors.test.ts tests/integration/connectors.test.ts`
(28 + 23 tests) ; `node scripts/run-e2e.mjs tests/e2e/connectors.spec.ts` (1 passé). Puis, sur l'arbre de ce commit :
`npm run verify` **code 0** (587 tests passés, 4 ignorés ; 43 e2e passés ; chevauchements : aucun) et `npm run licenses`
**code 0**. La vérification de fin de relance (`verify`, `licenses`, `overlaps`) suivra le complément.

## Relance 3 du 2026-09-27 (LIV-20260927-0605-J-RELANCE3)

Périmètre fixé par la revue du moment C de la relance 2 ; seuls les fichiers attribués à J ; aucune fonction nouvelle.
Commit de la relance : `ec70404`, fusionné avec la coordination dans `ce413a2`.

| Point | Fait | Preuve |
|---|---|---|
| NOUVEAU-J2-1 | Ligne nouvelle du fichier : toutes les valeurs écrites vers le fichier annoncées par ligne avant confirmation (« Écriture dans le fichier (cellules de la ligne) : Priorité « Normale » ; Statut « À faire » ; Ref « référence Project OS de l'objet créé » ») | unitaire « ligne nouvelle du fichier : toutes les valeurs écrites… » ; mutation (annonce retirée) → 2 échecs |
| NOUVEAU-J2-2 | Aperçu d'un objet créé calculé comme le noyau le créera (`predictedItem` : valeurs par défaut, champs calculés, statut, phase par défaut) ; encodage annoncé calculé sur ce rendu ; application refusée (CONFLICT, rien de modifié) si l'encodage réel diffère de l'annonce | intégration « valeur par défaut accentuée dans un fichier ASCII » (« Médiane » annoncé, Windows-1252 annoncé puis appliqué) |
| NOUVEAU-J2-3 | Échec de la restauration : message qui ne dit plus « Rien n'a été modifié » (« Project OS n'a pas été modifié, mais le fichier … a été réécrit et la version précédente n'a pas pu être remise en place ») ; trace avec `fileAfter` (empreinte écrite) et `previousCopy`. **Restait** (fait en relance 4, NOUVEAU-J3-1) : issue réelle dans la bannière, le badge d'état et le résumé d'historique ; formulation propre au fichier créé | intégration « échec de la restauration » (fonction SQL de test qui retire la copie avant l'échec) : message, trace et empreinte vérifiés |
| NOUVEAU-J2-4 | Tests des cas corrects non testés : `ambiguous_title` repris, retrait de la dernière ligne d'un fichier sans fin de ligne finale, en-tête normalisé annoncé, en-tête recopié tel quel | 2 tests unitaires « relance 3 » |
| NOUVEAU-J2-5 | Fin de ligne des lignes ajoutées tirée des fins d'enregistrements (`end`), plus du texte entier | intégration « fichier LF avec un CRLF dans une cellule » ; mutation → échec |
| NOUVEAU-J2-7 | Formulation neutre (« réécrit en Windows-1252 pour ses caractères non ASCII ») ; `KEPT_PLAN_WARNINGS: Set<ImportWarningCode>` ; retrait des correspondances de valeurs annoncé quand le type d'une connexion jamais synchronisée change (formulaire : indication sous le type ; historique : « correspondances de valeurs de l'ancien type retirées ») | revue du code ; tests existants |
| CH-11 | Écriture par `writeFileAtomic` de `src/backend/util/files.ts` ; copie de la version précédente, restauration et message de fichier verrouillé conservés. **Défaut constaté par la revue** : l'aide, conçue pour les fichiers de l'espace, utilisait un temporaire `<fichier>.part` (supprimait un fichier `.part` de l'utilisateur voisin) et levait la lecture seule de la cible ; **corrigé par la coordination** (`197289b` : `TEMP_SUFFIX` = `.project-os-tmp`, `replaceReadOnly`) ; tests de J adaptés en relance 4 | tests d'échec d'écriture (intégration, e2e) ; en relance 4 : `.part` de l'utilisateur conservé, fichier protégé refusé |
| NOUVEAU-J2-6 | Fiche : fin de fichier sans fin de ligne conservée ; recopies restantes nommées (lecture de cellule par cible CH-31/C-J-4, `errorMessages` CH-29) ; statut à jour ; C-J-5 (avertissements par code) ; J-2 (tests faits) ; `readTable` retiré des réutilisations | cette fiche |

Vérifié sur `ce413a2` (dernière `origin/claude/cool-curie-c6snmd` fusionnée) : `npm run verify` **code 0** — 611 tests
passés (4 ignorés), 43 e2e passés ; `npm run licenses` **code 0** ; `npm run overlaps -- --chantier J` **code 0**,
« aucun chevauchement trouvé » (seul signalement : `STATUT_CONTRADICTOIRE`, relance 3 non encore intégrée). Tests du
module : 34 unitaires, 26 d'intégration, 1 parcours e2e.

## Relance 4 du 2026-09-27 (LIV-20260927-0646-J-RELANCE4)

Périmètre fixé par la revue du moment C de la relance 3 ; seuls les fichiers attribués à J ; aucune fonction nouvelle.
Commit de la relance : `c080d54`, fusionné avec la coordination dans `2c5be2b`.

| Point | Fait | Preuve |
|---|---|---|
| CH-11 (partie J) | Tests d'échec d'écriture sur un dossier `<fichier>` + `TEMP_SUFFIX` (importé de `src/backend/util/files.ts`) ; refus de l'aide (fichier protégé en écriture, CONFLICT) rendu par le message de fichier verrouillé ou protégé de J | intégration « un fichier suivi.csv.part de l'utilisateur est conservé », « fichier d'échange protégé en écriture : refus expliqué, rien n'est modifié » ; e2e (échec puis reprise) |
| NOUVEAU-J3-2 | Première synchronisation : ligne rapprochée dont la cellule de référence est vide → « La référence A-1 sera écrite dans la colonne « … ». » | unitaire ; mutation → échec |
| NOUVEAU-J3-1 | Issue réelle d'une synchronisation pour le fichier (`fileOutcome` : `intact`, `rewritten`, `created`, contrat de J) dans la trace, l'état de la connexion, le badge (« Échec : projet inchangé, fichier réécrit »…), l'historique des synchronisations et le résumé d'historique du projet ; bannière neutre (« La synchronisation n'a pas été appliquée », la cause dit l'issue) ; fichier créé : « a été créé et il n'a pas pu être retiré » | intégration « échec de la restauration » (résumé, `fileOutcome` `rewritten`) et « échec au milieu » (`intact`) ; e2e (badge « Échec : rien n'a été modifié ») |
| NOUVEAU-J3-3 | Tests : phase par défaut annoncée et écrite (méthode `builtin.phases`, « Phase « Cadrage » ») ; retrait des correspondances tracé au changement de type | intégration (2 tests) |
| NOUVEAU-J3-4 | Une seule fonction, `fillEntries`, produit les cellules écrites : l'annonce (`describeFill`) et l'écriture (`buildSheetFile`) l'utilisent | revue du code ; tests d'annonce et d'écriture inchangés et verts |
| NOUVEAU-J3-5 | Colonnes ajoutées placées après l'enregistrement le plus large (en-tête et lignes), jamais sur une valeur existante | unitaire « ligne plus large que l'en-tête » ; mutation → échec |

Vérifié sur `2c5be2b` (dernière `origin/claude/cool-curie-c6snmd` fusionnée) : `npm run verify` **code 0** — 622 tests
passés (4 ignorés), 43 e2e passés ; `npm run licenses` **code 0** ; `npm run overlaps -- --chantier J` **code 0**,
« aucun chevauchement trouvé » (seul signalement : `STATUT_CONTRADICTOIRE`, relances 3 et 4 non encore intégrées).
Tests du module : 36 unitaires, 30 d'intégration, 1 parcours e2e.

## Compte rendu final (2026-09-27)

**UC couvert** : UC-39 (« Expert : connecter un outil externe. Correspondances et système maître sont explicites ;
conflit, erreur de synchronisation et reprise sont visibles »), par des connecteurs **par fichiers** (V1, aucun
réseau ni compte). Statut : **intégré** (chantier : fusions `1457325`, `53b7028` ; relance 1 : `0d3f791` ; relance 2 : `b53dbe7`) ; la
relances 3 et 4 sont à intégrer ; « vérifié » relève de la coordination. Rien n'est « terminé » avant l'intégration vérifiée par la coordination.

**Résultat vérifié**

1. Tableur d'échange CSV bidirectionnel : connexion (fichier, type, colonne des références, colonne et maître de
   chaque champ), première synchronisation (export, ou rapprochement d'un fichier existant par `buildPlan`), puis
   comparaison à trois points ; conflits tranchés un à un (Project OS / fichier / ignorer ; un conflit non tranché
   bloque sa ligne seulement) ; lignes nouvelles créées sur décision ; ligne disparue ou objet supprimé signalés,
   jamais retirés sans choix explicite ; erreurs par ligne expliquées (valeur illisible, contrôle bloquant, condition
   de transition) par les fonctions pures du noyau ; application par les services du noyau avec `correlationId` ;
   provenance `connector` sur les objets créés ; décision arrivant dans un état terminé confirmée à part.
2. Agenda ICS sortant (RFC 5545) : échéances d'actions (`roleDate` rôle `due`), dates prévues des jalons de phase,
   réunions (`date`, sinon `start`) ; événements journée entière, UID stables, `SEQUENCE` incrémentée, fichier
   modifié hors de Project OS signalé puis remplacé à la confirmation (version précédente conservée).
3. Section d'espace « Connecteurs » (création, modification, analyse, application, état : dernière synchronisation,
   échec et cause, conflits en attente, lignes en erreur ; historique détaillé ; retrait motivé) et onglet de projet
   « Connecteurs » affiché seulement pour un projet qui a une connexion (EC-21).
4. Échec sans effet partiel : transaction ; fichier écrit en dernier (contrôle d'empreinte, copie de la version
   précédente sous `files/connectors/<connexion>/`, fichier temporaire puis renommage ; verrou d'un tableur expliqué) ;
   l'échec est tracé avec sa cause ; reprendre = relancer l'analyse. Empreinte d'analyse (fichier, objets, connexion,
   choix) : une analyse périmée est refusée.
5. Historique du projet lisible (`data.summary`) ; événements d'une synchronisation corrélés ; trace immuable
   (`connector_syncs`, déclencheurs).

**Fichiers** (tous attribués) : `src/core/contracts/api/connectors.ts` ; `src/core/connectors/{values,spreadsheet,
ics,calendar,index}.ts` ; `src/backend/modules/connectors/{index,migrations,service,files}.ts` (migration
`connectors.0001_init`) ; `src/renderer/features/connectors/{index.tsx,ConnectorsPage.tsx,ConnectionForm.tsx,
SyncPanel.tsx,SyncHistory.tsx,ProjectConnectorsTab.tsx,labels.ts,connectors.css}` ; `tests/unit/connectors.test.ts`
(23 tests au premier compte rendu, puis 27, 31, 34 et 36 après les relances 1 à 4) ; `tests/integration/connectors.test.ts` (11, puis 16, 23, 26 et 30 tests) ; `tests/e2e/connectors.spec.ts` (1 parcours, étendu) ; cette
fiche. Aucun autre fichier modifié ; aucune dépendance ajoutée (`package.json` et `package-lock.json` inchangés).

**Réutilisations** (depuis la relance 2 : `columnValueChoices`, `warningDetails`, texte brut de `parseCsv`, `isWithinDirectory` ;
relance 3 : `writeFileAtomic`). **Recopies restantes, acceptées comme dettes** : la lecture d'une cellule par cible
(`readTarget` reprend les règles de lecture du titre de `buildPlan` ; CH-31, C-J-4) et `errorMessages` (CH-29, à
factoriser près de `PosError` par la coordination). Réutilisés : `src/core/imports/**` (`decodeBytes`, `detectDelimiter`, `parseCsv`, `tableFromRecords`,
`convertCell`, `resolveChoice`, `importTargets`, `suggestMapping`, `statePath`, `buildPlan`) ; `csvLines`,
`CSV_BOM`, `readCsvCell` de `src/core/domain/csv.ts` (J relit ses propres fichiers par `readCsvCell`, un fichier
tiers tel quel à la première synchronisation) ; `roleDate` ; `applyFieldPatch`, `initialFieldValues`,
`missingRequired`, `applyFormulas`, `evaluateRules`, `checkTransition` ; `ZipWriter` non utilisé (pas d'XLSX, J-2).
Aucun rejeu en transaction annulée ; ni `simulate` ni `applyRow` de l'import recopiés.

**Commandes exécutées et résultats**

- `npm ci` puis `npm run verify` au lancement : code 0 (475 tests, 35 e2e).
- `npx vitest run tests/unit/connectors.test.ts tests/integration/connectors.test.ts` : 34 tests passés ; mutation
  volontaire de la détection de conflit → 2 échecs (tests probants), correction remise.
- `node scripts/run-e2e.mjs tests/e2e/connectors.spec.ts tests/e2e/tranche1.spec.ts` : 4 passés (liste des onglets
  de `tranche1` inchangée).
- `node scripts/controle/check-overlaps.mjs --chantier J` (après `git fetch --all`) : aucun constat, verdict « aucun
  chevauchement trouvé ».
- `npm run verify` sur la branche (`e30376d`, coordination `c0c8c51` fusionnée) : **1 échec**,
  `tests/integration/module-data.test.ts:29` (assertion `toEqual({ documents: false })` de la coordination, qui ne
  tolère pas le `hasProjectData` demandé à J par LIV-20260927-0248-J-EC21) ; 514 autres tests passés ; e2e non lancés
  par `verify` à cause de cet échec.
- Même commit, arbre temporaire avec le seul correctif proposé en J-4 (3 assertions ciblées sur `documents`, non
  commité) : `npm run verify` **code 0** — 515 tests, 38 e2e, chevauchements : aucun.
- `npm run licenses` : code 0.
- Après LIV-20260927-0327-J-REP (J-4 corrigé par la coordination, chantier I intégré), sur `33fd083` : `npm run verify`
  **code 0** — 545 tests passés (4 ignorés), 41 e2e passés, chevauchements : aucun ; `npm run licenses` **code 0**,
  aucune dépendance ajoutée.

**Limites (assumées, documentées)**

- Tableur d'échange en CSV seulement : un `.xlsx` est refusé avec une invite à enregistrer en CSV (J-2 ; écriture
  dans un classeur suivie par l'écart EC-30). Un fichier sans fin de ligne finale le reste (relance 2, NOUVEAU-J-4).
- Valeurs écrites par Project OS : nombres au format décimal à point (`1234.5`, relu à l'identique) ; une valeur
  produite qui commence par `=`, `+`, `-` ou `@` est neutralisée par `csvCell`. Les cellules conservées sont, elles,
  réécrites à l'identique (relance, C-J-6).
- Maître par champ : une modification faite du côté non maître est remplacée par la valeur du maître, montrée et
  expliquée ligne par ligne dans l'analyse (jamais en silence) ; seules les modifications des deux côtés sont des
  conflits à trancher.
- Agenda : événements journée entière (pas d'heure de réunion dans le modèle de méthode fourni) ; un objet annulé,
  supprimé ou sans date disparaît du fichier (signalé), sans `STATUS:CANCELLED`.
- Un seul type d'objet par connexion ; une connexion par fichier ; fichier hors du dossier de l'espace.
- Qui peut confirmer une synchronisation relève des droits (R-03), non implémentés.

**Vérification de la relance** (sur `df5d02a`, dernière `origin/claude/cool-curie-c6snmd` fusionnée, `f0e7640`) :
`npm run verify` **code 0** — 569 tests passés (4 ignorés), 43 e2e passés ; `npm run licenses` **code 0** ;
`npm run overlaps -- --chantier J` **code 0**, « aucun chevauchement trouvé » (seul signalement : statut
« intégré » du README des chantiers alors que la relance n'est pas encore intégrée, attendu). Tests du module :
27 unitaires, 16 d'intégration, 1 parcours e2e.


**Vérification de fin de relance 2** (sur `ec17079`, dernière `origin/claude/cool-curie-c6snmd` fusionnée) :
`npm run verify` **code 0** — 596 tests passés (4 ignorés), 43 e2e passés ; `npm run licenses` **code 0** ;
`npm run overlaps -- --chantier J` **code 0**, « aucun chevauchement trouvé » (seul signalement :
`STATUT_CONTRADICTOIRE`, la relance 2 n'étant pas encore intégrée). Tests du module : 31 unitaires, 23 d'intégration,
1 parcours e2e.
**Décisions encore ouvertes** : J-1 et J-4 traitées ; J-2 répondue (CSV en V1, XLSX suivi en EC-30) ; J-3
répondue (documentation inscrite par la coordination à l'intégration) ; connecteur réseau vers un outil précis : décision R-18 du
propriétaire (non reposée).
