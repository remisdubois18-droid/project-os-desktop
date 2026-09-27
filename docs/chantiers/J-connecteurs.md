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
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier J — session session_01TmewG1KrtoHLBsLMRLpV79 — branche claude/chantier-j-connecteurs — commit 28b7bc9 — 2026-09-27T03:10Z
- Session destinataire : session_01TmewG1KrtoHLBsLMRLpV79
- Question exacte : « Ajouter aux libellés d'entité du Journal (`src/renderer/features/history/JournalPage.tsx`) `connector: 'Connecteur'` et `connector_sync: 'Synchronisation de connecteur'` ? »
- Contexte : les événements du module portent `entityKind` `connector` (connexion créée, modifiée, retirée : actions du noyau `created`, `updated`, `archived`, déjà libellées) et `connector_sync` (synchronisation appliquée ou échouée : action `created`), tous avec `data.summary` ; l'historique du projet est donc lisible, mais le filtre « genre » du Journal affichera la clé brute.
- Options : (a) libellés ajoutés par la coordination (fichier de la coordination) ; (b) statu quo (clé brute dans le Journal).
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### J-2 — Écriture du tableur d'échange en XLSX
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier J — session session_01TmewG1KrtoHLBsLMRLpV79 — branche claude/chantier-j-connecteurs — commit 28b7bc9 — 2026-09-27T03:10Z
- Session destinataire : session_01TmewG1KrtoHLBsLMRLpV79
- Question exacte : « Faut-il un écrivain XLSX pour le tableur d'échange (ligne de registre `TECH.xlsx-ecriture` au nom de J), ou le CSV suffit-il en V1 ? »
- Contexte : la fiche prévoit « à défaut, le tableur d'échange s'écrit en CSV » ; c'est ce qui est livré (CSV UTF-8 avec BOM, séparateur conservé, lisible et enregistrable par les tableurs courants). Une connexion refuse un fichier `.xlsx` avec un message qui invite à enregistrer la feuille en CSV. Un écrivain XLSX serait une fonction nouvelle (parties XML + `ZipWriter` de `src/backend/util/zip.ts`), sans dépendance.
- Options : (a) CSV seul en V1 (livré) ; (b) ligne `TECH.xlsx-ecriture` attribuée à J, écrivain XLSX et lecture par `readSheet` de `src/core/imports/xlsx.ts` (réutilisée) ; (c) écrivain XLSX confié à un autre responsable.
- Bloqué : format XLSX du tableur d'échange seulement
- Peut continuer : tout le reste
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### J-3 — Documentation partagée à l'intégration
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier J — session session_01TmewG1KrtoHLBsLMRLpV79 — branche claude/chantier-j-connecteurs — commit 28b7bc9 — 2026-09-27T03:10Z
- Session destinataire : session_01TmewG1KrtoHLBsLMRLpV79
- Question exacte : « À l'intégration, la coordination peut-elle inscrire le module `connectors` dans `docs/ARCHITECTURE.md` §7 bis, le contrat `connectors.*` et la migration `connectors.0001_init` au journal de `docs/CONTRACTS.md`, et UC-39 dans `docs/STATUS.md` ? »
- Contexte : fichiers de la coordination. Texte proposé pour §7 bis : « `connectors` (chantier J) — Connexions par fichier : tableur d'échange CSV bidirectionnel (maître par champ, conflits tranchés un à un), agenda ICS sortant — Tables `connector_connections`, `connector_links` (dernier état synchronisé), `connector_syncs` (trace immuable par déclencheurs) ; fichier écrit en dernier (temporaire puis renommage, version précédente sous `files/connectors/<connexion>/`) ; événements `connector` et `connector_sync` avec `data.summary`, corrélés à la synchronisation ; provenance `connector` ; confirmation de l'application = acceptation humaine (règle 5) ».
- Options : (a) inscrit par la coordination à l'intégration ; (b) autre rédaction.
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### J-4 — `tests/integration/module-data.test.ts` compare `moduleData` à l'identique
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier J — session session_01TmewG1KrtoHLBsLMRLpV79 — branche claude/chantier-j-connecteurs — commit 28b7bc9 — 2026-09-27T03:12Z
- Session destinataire : session_01TmewG1KrtoHLBsLMRLpV79
- Question exacte : « Remplacer, dans `tests/integration/module-data.test.ts` (lignes 29, 33 et 45), `expect(….moduleData).toEqual({ documents: X })` par `expect(….moduleData.documents).toBe(X)` (ou `toMatchObject`), pour que la déclaration de `hasProjectData` par un autre module ne casse pas le test ? »
- Contexte : la livraison LIV-20260927-0248-J-EC21 demande à J de déclarer `hasProjectData` dans son module backend (fait). `moduleData` contient alors `{ documents, connectors }` et les trois assertions `toEqual` échouent : `npm run verify` sur la branche J = 1 test en échec (`module-data.test.ts:29`), tout le reste vert. Fichier de la coordination : J ne le modifie pas (règle 13). Preuve que le correctif suffit : `npm run verify` vert dans un arbre temporaire avec ce seul changement (journal ci-dessous).
- Options : (a) assertions ciblées sur `documents` (proposé) ; (b) J retire `hasProjectData` et l'onglet de projet (contraire à la livraison EC-21).
- Bloqué : `npm run verify` vert sur la branche J (un seul test) et donc l'intégration de J telle quelle
- Peut continuer : tout le reste
- Réponse en vigueur : aucune
- Historique des réponses : aucune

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
- 2026-09-27T03:03Z — **LIV-20260927-0248-J-EC21 reçu** (écart EC-21 livré, `cbcb381`), lu dans `LIVRAISONS.md` de la
  branche de coordination au moment de sa fusion (le message n'a pas été vu plus tôt dans la session). Fait : fusion
  de `origin/claude/cool-curie-c6snmd` (`784af3e`) sans conflit ; `hasProjectData` du module backend (une connexion
  existe pour le projet) ; onglet de projet « Connecteurs » (`isAvailable: (ctx) => ctx.moduleData.connectors ===
  true`) ; section 3 et fichiers attribués de la fiche mis à jour. Vérifié : test d'intégration (`moduleData.connectors`
  faux puis vrai), e2e `connectors.spec.ts` (onglet présent après relance) et `tranche1.spec.ts` (liste des onglets
  inchangée) : 4 e2e passés.
- 2026-09-27 — tranche 3 faite : section d'espace « Connecteurs » (création et modification d'une connexion, fichier
  par dialogue natif, correspondances et maître par champ, analyse avec conflits et décisions par ligne, application
  confirmée, état, historique, retrait motivé), e2e `tests/e2e/connectors.spec.ts`. Défaut trouvé par l'e2e et
  corrigé : le choix d'un conflit s'affichait seulement au retour de l'analyse (bouton radio contrôlé par la réponse)
  → choix affichés tout de suite. Questions J-1 à J-3 consignées (aucune bloquante).
