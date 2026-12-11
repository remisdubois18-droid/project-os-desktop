> **Cadrage de la coordination (lecture seule, 2026-12-09, sur `0ff51043f`).** Les réponses du propriétaire D-298 à D-304
> (`docs/DECISIONS.md`, 2026-12-09) prévalent sur les options et questions de ce texte. La consigne de chaque tranche
> (`consignes/<code>.md`) prévaut sur les propositions qui suivent ; les numéros de ligne sont à revérifier.

# Cadrage v7 — suites du Studio (Demandes D1 à D4 de la tranche s05)

Lecture seule. Arbre `/home/user/wt-mandat`, branche `claude/mandat-autonomie-cp`, tête `0ff51043f` (identique à
`origin/claude/mandat-autonomie-cp`). `git fetch --all --prune` fait le 2026-12-09 ; 135 branches distantes non intégrées dans la
tête. Aucun fichier du dépôt modifié, aucun essai ni build lancé.

Légende : **[F]** fait vérifié (fichier:ligne) · **[H]** hypothèse · **[P]** proposition · **[O]** point ouvert.

---

## 0. En bref

- **[F] Intitulés exacts** (`docs/chantiers/mandat-autonomie/livraisons/s05.md:160-171`) :
  - D1 « une règle de la méthode ne compare pas un nombre » ;
  - D2 « réunion attendue sans sorte « réunion » » ; proposition de la note : « un bouton « Ajouter un type Réunion » dans le message » ;
  - D3 « libellé au pluriel d'un type neuf » ;
  - D4 « fenêtre de décision d'un point refusé » (la raison est sous le point, pas dans « Décider le point »).
- **[F] D1** : le format accepte `lt`, `lte`, `gt`, `gte` dans le « Si » d'une règle depuis SM-13, et le moteur les évalue. Seul
  l'éditeur de règles du Studio ne les propose pas. Aucun changement de format, de contrat, de moteur, de migration ni de droit.
- **[F] D2, D3** : Studio seul (fonctions pures et écran). **D4** : écran du projet seul ; les raisons sont déjà dans les données lues.
- **[F]** Aucune branche distante non intégrée ne traite D1 à D4.
- **[P]** Deux tranches aux fichiers disjoints :
  - **A « studio-suites »** (D1, D2, D3), taille **M**, lançable dans la même vague que J4 ;
  - **B « decision-motif »** (D4), taille **S**, **après J4** : même fichier `PhasesTab.tsx` que la délégation datée de J4.
- **[O]** Deux questions au propriétaire : Q-S05-b (recommandé : oui), Q-S05 (recommandé : garder le choix prudent).

---

## 1. Faits vérifiés

### 1.1 Registre et note s05

- [F] Ligne `V6-s05` : « intégré et vérifié (Linux, 2026-12-09, `b86abccda`) ; Demandes D1 à D4 … ; questions Q-S05, Q-S05-b »
  (`docs/chantiers/mandat-autonomie/SUIVI.md:69`).
- [F] Ligne détaillée `S05` : « partiel », « besoin à confirmer », « ouvert » (`SUIVI.md:597`).
- [F] « Prochaines tranches : S36-a, J4 (S04-b, S04-c, D-297), R-2, suites du Studio (D1 à D4), RD-0e » (`SUIVI.md:329`).
- [F] s05 n'a écrit aucun fichier de `src/` ; ses fichiers : e2e, intégration, guide 03 (`docs/chantiers/MANDAT-AUTONOMIE.md:88`).
- [F] Q-S05 et Q-S05-b : `s05.md:187-190`.

### 1.2 D1 — une règle qui compare un nombre

**Format (contrat partagé)**
- [F] `MethodRuleCondition` contient `{ op: CompareOp; field; value: Scalar }`, avec `CompareOp = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte'`
  (`src/core/contracts/method-v2.ts:182`, `:189-198`). Le schéma reprend `ConditionCompareValueSchema` (`method-v2.ts:200-212` ;
  `src/core/contracts/method.ts:158-163`).
- [F] Présent depuis SM-13 (`f1e23c59c`, 2026-11-10). Toute version qui lit le format 2 lit donc une règle `lt`.

**Moteur**
- [F] `holds` délègue les comparaisons à `evaluateCondition` après `coerceLeaf` (`src/core/domain/obligations.ts:755-762`, `:726-730`).
- [F] `compare` rend `null` pour une valeur vide : `lt`, `gt`… sont alors **faux** (`src/core/domain/conditions.ts:151-156`, `:200-230`).
- [F] `coerceAnswer` change « 5000 » en nombre, mais pas « 40 000 » ni « 12,5 » (`obligations.ts:719-724`).
- [F] Prouvé par l'intégration de s05 : `{ op: 'lt', field: 'montant', value: 40000 }`, borne 40 000 « non inférieure »
  (`tests/integration/mandat-s05-methode-adaptable.test.ts:84`, `:158-159`).

**Écran du Studio (ce qui manque)**
- [F] Forme « à plat » : `FlatCondition.op` vaut `'eq' | 'at_least'` seulement (`src/core/studio/rule-editing.ts:144`).
- [F] `flatOf` ne reconnaît que `point`, `at_least` et `eq` (`rule-editing.ts:150-155`) ; une règle `lt` est donc « avancée » : lue
  en phrase, non modifiable (`src/renderer/features/studio/RuleSentence.tsx:190-192`).
- [F] `fromFlat` n'écrit que `eq` ou `at_least` (`rule-editing.ts:165-169`).
- [F] `answerRow` ne propose que « est » et, pour une liste, « au moins » ; la valeur d'une question nombre est un champ texte
  (`RuleSentence.tsx:93-119`). Changer de question remet « est » (`RuleSentence.tsx:141-146`).
- [F] La phrase sait déjà dire « est inférieur à »… (`SIMPLE_OPS`, `rule-editing.ts:101`, `:131`) ; la valeur est écrite brute
  (« « 40000 » », `valueText`, `rule-editing.ts:103-109`).
- [F] Le Studio sait déjà proposer ces comparaisons ailleurs : transitions (`src/core/studio/condition-builder.ts:9`, `:12-22` ;
  `operatorsFor` nombre et date `:103-111`), avec un champ nombre ou date (`src/renderer/features/studio/ConditionsEditor.tsx:25-31`,
  `:115-123`).

**Contrôles**
- [F] `ruleProblems` signale une valeur qui n'est pas un nombre pour une question nombre (`rule-editing.ts:216`), mais rien pour
  `lt` sur une question à liste ou texte.
- [F] Le contrôle bloquant ne couvre que « au moins » hors liste (`src/core/domain/method-validation.ts:756`).
- [F] Le type d'une question se change sans garde (`src/renderer/features/studio/FieldsEditor.tsx:128`).

**Méthodes fournies**
- [F] Aucune règle de méthode fournie n'utilise `lt`, `lte`, `gt` ou `gte`. Les `gte` trouvés sont des conditions de transition
  entre champs (ex. `src/core/methods/library/hybride-1.3.0.ts:104`).

**Hors Demande, observé**
- [F] Le modèle de règle « Budget » écrit `filled`, donc une condition « avancée », non modifiable
  (`src/core/studio/rule-templates.ts:52-54`).

### 1.3 D2 — réunion attendue sans sorte « réunion »

- [F] `addMeeting` refuse sans type au trait `meeting` : « Ajoutez d’abord une sorte d’élément « réunion » pour porter les réunions
  attendues. » (`src/core/studio/meeting-editing.ts:82`, `meetingKinds` `:38-40`).
- [F] Le bouton « Ajouter une réunion » affiche ce refus dans `<p role="alert">`, sans autre geste
  (`src/renderer/features/studio/StepMeetings.tsx:63-67`, `:161-174`).
- [F] Le contournement de l'e2e s05 : onglet « Types d’éléments », type « Réunion », pluriel « Réunions » saisi, usage « Réunion »
  coché, retour à l'étape (`tests/e2e/mandat-s05-methode-adaptable.spec.ts:261-272`). L'alerte y est vérifiée mot pour mot
  (`:262`, `toHaveText`).
- [F] Une réunion **obligatoire** sans sorte « réunion » est bloquante à la publication (`method-validation.ts:722-724`).
- [F] Sans bloc `modules.meetings`, la configuration par défaut s'applique (`meeting-editing.ts:66-67`) : le trait suffit.
- [F] Une réunion est « tenue » quand son élément est dans un état de catégorie `done` (`obligations.ts:427-429`). `newWorkflow`
  donne « À faire », « En cours », « Terminé » (`src/core/studio/editing.ts:192-203`).

### 1.4 D3 — pluriel d'un type neuf

- [F] `newObjectType` écrit `pluralLabel: label.trim()` (`src/core/studio/editing.ts:206-217`, l. 210).
- [F] Appelé par l'onglet « Types d’éléments » (`src/renderer/features/studio/TypesEditor.tsx:275-283`) ; le pluriel se corrige
  à la main (`TypesEditor.tsx:143-146`) ; l'e2e s05 le fait (`mandat-s05-methode-adaptable.spec.ts:225`, `:267`).
- [F] Le pluriel sert aux vues, aux étapes et au jalon (`ViewsPhasesEditor.tsx:90`, `StepPanel.tsx:111`, `:155`,
  `milestone-editing.ts:131`).
- [F] Seul autre appelant : le type « Jalon », qui impose « Jalons » (`src/core/studio-extras/milestone-type.ts:55-56`).
- [F] Même défaut dans l'assistant pour « autre chose » : pluriel = libellé (`src/core/studio/guided.ts:549`). Hors de la Demande.
- [F] Aucun outil de pluriel français dans le code (`src/core/domain/text.ts:42` choisit entre deux mots déjà écrits).

### 1.5 D4 — motif dans la fenêtre de décision

- [F] `pointKinds` ne garde que « Refusé » (avec ou sans exception) quand `canApprove` est faux ou que l'approbation réservée
  n'est pas pour ce compte (`src/renderer/features/projects/PhasesTab.tsx:47-51`) ; même règle pour le jalon (`:54-57`).
- [F] `DecisionDialog` n’a ni texte ni propriété pour la raison (`PhasesTab.tsx:166-252`). Il est appelé pour un point (`:615-636`),
  pour le jalon (`:638-656`) et par la clôture (`ClosurePanel.tsx:13`).
- [F] La raison existe déjà dans les données lues : `PointOverview.checks`, `canApprove`, `approval.reason`
  (`src/core/contracts/entities.ts:518-536`, `:495-512`, `CheckResult` `:424-430`). Elle s'affiche sous le point
  (`ApprovalNote` `PhasesTab.tsx:67-85`, `CheckList` sous le point, `:555`).
- [F] Une phrase unique « ce qui manque » existe déjà : `missingTexts` (`src/renderer/features/projects/DecisionRequestDialog.tsx:67-73`),
  employée par la demande de décision.
- [F] Texte attendu dans s05 : « Manquant : « Délibération budgétaire » (visa de Marie Martin (« Responsable du budget ») manquant
  sur la version 1) » (`mandat-s05-methode-adaptable.spec.ts:561`) ; détail rendu par `deliverablesCheck`
  (`obligations.ts:356-375`).
- [F] L'e2e s05 constate le manque sans le corriger (`mandat-s05-methode-adaptable.spec.ts:564-572`, commentaire l. 566).

### 1.6 Branches non intégrées

- [F] Parmi les 135 branches distantes non intégrées dans `0ff51043f`, seules six portent `rule-editing.ts`. Cinq ont un contenu
  identique à la tête ; `origin/claude/sm-23-studio-essai` est plus ancienne (`LABEL_MAX` 200 au lieu de 120) et sans comparaison.
- [F] Aucune ne porte un pluriel proposé, un bouton « type Réunion », ni un motif dans `PhasesTab.tsx` ou `ClosurePanel.tsx`
  (recherche de chaînes sur les 135 branches). Sur toutes, `newObjectType` garde `pluralLabel: label.trim()`.

### 1.7 Compatibilité

- [F] Référence du Studio : `scripts/fixtures/regenerer-reference-studio.mjs` recalcule `tests/fixtures/studio-reference/*.json`
  par `tests/integration/sm02-reference.test.ts`, sur les méthodes fournies et la sortie de l'API (`phases.overview`). Elle
  n'appelle ni `rule-editing.ts`, ni `newObjectType`, ni `meeting-editing.ts` (`tests/fixtures/studio-reference/calculer-reference.ts:1-40`).
- [F] Empreintes figées : `tests/unit/builtin-frozen.test.ts`, `tests/unit/sm36-methodes.test.ts:46`,
  `tests/unit/mandat-ch-rd-m-methodes.test.ts`. A et B ne touchent aucun fichier de `src/core/methods/**`.

### 1.8 Registre des responsabilités

- [F] Studio et noyau : responsable COORD (CTRL-10). Lignes : `SM-20` (`StepMeetings.tsx`, `meeting-editing.ts`), `SM-22`
  (`RuleSentence`, `obligations.ts`), `UC07.studio-types-champs` (`TypesEditor.tsx`), `UC20.jalons` (`PhasesTab.tsx`)
  (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md:273`, `:276`, `:511`, `:549`). Chantiers clos.
- [F] MANDAT-AUTONOMIE est « actif » (`REGISTRE_RESPONSABILITES.md:472`) ; chaque tranche reçoit ses fichiers par une entrée CH
  (dernière : CH-349, `:1783` ; s05 = CH-348, `:1782`).
- [F] Aucun chantier actif (SD, EQUIPE-DROITS, SAV-, AP-, CR-MODELE) n'inscrit ces fichiers.
- [F] Précédent : une tranche a reçu un seul passage d'un fichier partagé (`SessionPanel.tsx (l. 234 seulement)`,
  `MinutesPanel.tsx (DraftEditor seulement)`, `MANDAT-AUTONOMIE.md`, vague 6).

---

## 2. Gestes et critères d'acceptation

### D1 — « Montant estimé est inférieur à 40 000 »

- **[P] Geste.** Méthodes → brouillon → onglet **Règles de la méthode** → **Ajouter une règle de la méthode**.
  - **Question** : « Montant estimé ».
  - **Comparaison** : « est », « est inférieur à », « est inférieur ou égal à », « est supérieur à », « est supérieur ou égal à ».
  - **Valeur** : champ nombre ; « 40000 » ou « 40 000 » sont acceptés.
  - Ligne **En clair** : « Si « Montant estimé » est inférieur à « 40 000 », alors … ».
- **[P] Critères d'acceptation.**
  1. `methods.get` relit `{ op: 'lt', field: <clé de Montant estimé>, value: 40000 }`. La valeur est un nombre, pas un texte.
  2. Question à liste : comparaisons inchangées, « est » et « au moins ». L'essai `tests/unit-web/sm22-ecrans-regles.test.ts:202`
     reste vert. Case à cocher et texte : « est » seul.
  3. Essayer ma méthode : 20 000 retire le point, alors que 60 000, 40 000 et « sans réponse » le gardent. Sans réponse, la
     condition est fausse.
  4. Si la question change de type après coup (nombre → liste), une phrase s'affiche sous la règle. Elle ne bloque pas.
  5. Une règle `lt` déjà enregistrée (pack, API) devient modifiable. Elle ne s'affiche plus comme « avancée ».
  6. **[O] Date** : à décider par la tranche. Recommandé : l'inclure avec ses propres mots (« est avant le », « est au plus tard le »,
     « est après le », « est au plus tôt le »), un champ date et une date écrite JJ/MM/AAAA. Sinon, la dire hors périmètre.
- **[F] Méthodes publiées et projets existants.** Format et moteur inchangés, donc aucune version publiée ni aucun projet ne change.
  Une règle `lt` n'existe que dans un nouveau brouillon, publié puis migré au choix. Pas de nouvelle version du format. La
  référence du Studio est attendue « inchangée ». Aucune empreinte de méthode fournie n'est touchée.

### D2 — bouton pour ajouter le type « Réunion »

- **[P] Geste.** Panneau d'une étape → **Ajouter une réunion**. L'alerte reste identique. À côté, hors du `role="alert"`, un
  bouton **Ajouter le type « Réunion »**. Un clic :
  - ajoute au brouillon le type « Réunion » : pluriel « Réunions », usage « Réunion », statuts dédiés « À faire », « En cours »,
    « Terminé » ;
  - **[O]** ajoute ensuite la réunion demandée (« Réunion N »). Recommandé : oui, c'était le geste en cours. Sinon, un second clic.
  - affiche un message d'état : « Type « Réunion » ajouté au brouillon (usage « Réunion »). »
- **[P] Critères d'acceptation.**
  1. `methods.get` relit un seul type de trait `meeting`, avec un état de catégorie `done`, et la réunion attendue dans l'étape.
  2. Un second **Ajouter une réunion** n'ajoute pas de second type.
  3. Un type nommé « Réunion » existe déjà sans l'usage : aucun bouton, aucun type en double. La phrase dit de cocher l'usage
     « Réunion » de ce type dans **Types d’éléments**. C'est une proposition prudente.
  4. La réunion rendue obligatoire laisse « 0 bloquant ».
  5. Lecture seule : aucun bouton.
- **[F] Méthodes publiées et projets existants.** Seul le brouillon change, aucune version publiée.

### D3 — pluriel d'un type neuf

- **[P] Geste.** **Types d’éléments** → **Nouveau type d’élément** « Contribution » → **Ajouter le type**. Le champ **Libellé au
  pluriel** affiche déjà « Contributions ». Il reste modifiable.
- **[P] Critères d'acceptation.**
  1. Une table de cas en unitaire. Exemples : Contribution → Contributions ; Réunion → Réunions ; Avis → Avis ; Prix → Prix ;
     Bureau → Bureaux ; Journal → Journaux ; Ligne budgétaire → Lignes budgétaires ; Demande de changement → Demandes de
     changement ; Procès-verbal → Procès-verbaux ; sigle en capitales (PV) → inchangé.
  2. Le pluriel est une proposition, jamais imposée. Il ne s'applique jamais à un type existant.
  3. L'e2e s05 ne remplit plus le pluriel : il le lit (`toHaveValue('Contributions')`). La case de la vue s'appelle « Contributions ».
- **[O] Options hors Demande, non retenues par défaut.**
  - D3-b : le pluriel suit un renommage du libellé tant qu'il n'a pas été retouché.
  - D3-c : même proposition dans l'assistant pour « autre chose » (`guided.ts:549`) ; cela change les définitions qu'il produit.
- **[F] Méthodes publiées et projets existants.** Inchangés : seule la création d'un type neuf est concernée.

### D4 — motif dans la fenêtre de décision

- **[P] Geste.** **Étapes et jalons** → **Décider le point « Arbitrage budgétaire »…**. Dans la fenêtre, sous « Décision », un bloc
  **Pourquoi « Validé » n'est pas proposé** reprend :
  - « Documents obligatoires fournis : 0 sur 1 fourni. Manquant : « Délibération budgétaire » (visa de Marie Martin (« Responsable
    du budget ») manquant sur la version 1). » ;
  - pour une approbation réservée à un autre compte : la phrase du noyau (`approval.reason`).
  - Même bloc pour **Décider le jalon…** (prérequis, points obligatoires non décidés). **[O]** Clôture (`ClosurePanel.tsx`) :
    recommandé, pour la même règle.
- **[P] Critères d'acceptation.**
  1. Le texte est identique à celui écrit sous le point. Une seule source : `missingTexts` (importée, non modifiée).
  2. Aucun bloc quand « Validé » est proposé.
  3. Les décisions proposées restent les mêmes (`pointKinds`, `exitKinds` inchangées). Aucun appel ni aucune écriture de plus
     (instantané identique, comme `mandat-s05-methode-adaptable.spec.ts:572`).
  4. Le bloc est relié au groupe « Décision » (`aria-describedby`). Son texte ne dépend jamais d'une couleur.
- **[F] Méthodes publiées et projets existants.** Aucun effet : affichage seul.

---

## 3. Proposition de découpage

### Tranche A « studio-suites » (D1, D2, D3) — taille M

**Fichiers à attribuer (liste exacte)**
- `src/core/studio/rule-editing.ts`. Contenu :
  - `FlatCondition.op` élargi à `lt`, `lte`, `gt`, `gte` ;
  - `flatOf` et `fromFlat` ;
  - comparaisons offertes selon le type de la question (fonction pure exportée) ;
  - nombre saisi « 40 000 » ou « 12,5 » normalisé **ici**, sans toucher `coerceAnswer` ;
  - `valueText` : nombre écrit « 40 000 » (date JJ/MM/AAAA si D1-date) ;
  - phrase de `ruleProblems` pour une comparaison sur une question ni nombre ni date.
- `src/renderer/features/studio/RuleSentence.tsx` : `answerRow`, avec un champ nombre ou date.
- `src/core/studio/plural.ts` (nouveau) : `suggestPlural(label)`.
- `src/core/studio/editing.ts` : `newObjectType` seulement (pluriel proposé).
- `src/core/studio/meeting-editing.ts` : nouvelle fonction pure `addMeetingKind(def)`. Elle crée le type et son workflow, ou refuse
  avec une phrase si un type « Réunion » existe déjà. `addMeeting` est inchangée.
- `src/renderer/features/studio/StepMeetings.tsx` : bouton à côté de l'alerte.
- `src/renderer/features/studio/TypesEditor.tsx` : seulement si D3-b est retenue ; sinon, non attribué.
- `docs/guide/03-methodes-studio.md` :
  - § « Types d’éléments et champs » : le pluriel proposé ;
  - § « Exemple : un jalon budgétaire et une consultation » (l. 651-700) : la règle lit « Montant estimé », bouton « type Réunion » ;
  - la limite l. 698-699 est retirée ;
  - la mention « pas encore intégrée » (l. 653) est mise à jour.
- Essais :
  - `tests/unit/mandat-studio-suites.test.ts` (nouveau) : aller-retour `toFlat`/`fromFlat` avec `lt`, `lte`, `gt`, `gte` ; « 40 000 »
    lu 40000 ; phrase ; `ruleProblems` ; table des pluriels ; `addMeetingKind` ;
  - `tests/unit-web/mandat-studio-suites-ecrans.test.ts` (nouveau) : comparaisons par type (liste inchangée) ; champ nombre ;
    bouton de `StepMeetings` ; pluriel affiché ;
  - `tests/integration/mandat-studio-suites.test.ts` (nouveau) : règle écrite par `fromFlat`, brouillon puis publication par l'API ;
    projets à 39 999, 40 000 et sans réponse ; version précédente gardant son empreinte ;
  - `tests/e2e/mandat-s05-methode-adaptable.spec.ts` (reprise, attribuée à A) :
    - en-tête l. 14-17 ;
    - question « Tranche » retirée ; recommandé, sinon gardée inutilisée (l. 68-70, 97, 178-181, 396-398) ;
    - règle « Petit montant » sur « Montant estimé » « est inférieur à » 40 000, avec relecture de `when` (l. 336-374) ;
    - pluriel lu (l. 225) ;
    - bouton « type Réunion » à la place du détour (l. 261-272) ;
    - tout le reste inchangé ;
  - `docs/chantiers/mandat-autonomie/livraisons/studio-suites.md` (nouveau).

**Contrat, migration, droits**
- Contrat : aucun. Format de méthode inchangé ; `docs/CONTRACTS.md` § 8 sans ligne.
- Migration : aucune.
- Droits : aucun. Pas d'API neuve, enregistrement par les gestes existants du brouillon ; totaux des droits inchangés.

**Fichiers à ne pas toucher**
- `obligations.ts`, `conditions.ts`, `method-validation.ts`, `method-v2.ts`, `method.ts`, `src/core/methods/**`.
- `tests/fixtures/studio-reference/**` : « inchangée » attendu.

**Vérifications à exécuter**
- `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
- Unitaires et unit-web voisins : `sm22-*`, `sm20-*`, `studio-pack-editing`, `sm25-*`, `sm09-*`.
- Intégration : `sm22-*`, `sm30-chaine-studio-projet`, `mandat-s05-*`.
- `node scripts/fixtures/regenerer-reference-studio.mjs` (attendu : « inchangée ») ; `node docs/guide/verifier-guide.mjs`.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …`) :
  - `mandat-s05-methode-adaptable`, `sm22-regles`, `sm20-reunions-attendues`, `sm30-recette-principale` ;
  - `studio`, `studio-2`, `sm11-versions`, `packs`, `bao26-jalons` (types ajoutés au Studio) ;
  - `sm23-essai-scenarios`, `mandat-l3-2-migration`.

**Mutations attendues rouges**
- `fromFlat` écrit `eq` au lieu de `lt`.
- `answerRow` propose « est inférieur à » pour une liste.
- `suggestPlural` rend le libellé tel quel.
- `addMeetingKind` sans trait `meeting`.
- Normalisation de « 40 000 » retirée.

### Tranche B « decision-motif » (D4) — taille S

**Fichiers à attribuer (liste exacte)**
- `src/renderer/features/projects/PhasesTab.tsx` : `DecisionDialog` (propriété `why`, bloc rendu) et ses deux appels (point, jalon).
- `src/renderer/features/projects/decision-why.ts` (nouveau) : lignes du motif. Il utilise `missingTexts` et `approval.reason`, en
  import seul.
- `src/renderer/features/projects/ClosurePanel.tsx` : seulement si la clôture est retenue ([O]).
- `docs/guide/05-phases-jalons.md` : une phrase au paragraphe « Décider le point « … »… » (l. 172-175).
- Essais :
  - `tests/unit-web/mandat-decision-motif.test.ts` (nouveau) : point bloqué par un document, approbation réservée, jalon avec points
    manquants, aucun bloc si « Validé » est proposé ;
  - e2e : étape 6c de `tests/e2e/mandat-s05-methode-adaptable.spec.ts` (l. 564-572), le motif lu dans la fenêtre. Seulement
    **après l'intégration de A**, qui tient ce fichier. Sinon, un e2e neuf `tests/e2e/mandat-decision-motif.spec.ts`.
  - `docs/chantiers/mandat-autonomie/livraisons/decision-motif.md` (nouveau).

**Contrat, migration, droits** : aucun. `phases.overview` et `entities.ts` inchangés ; référence du Studio inchangée.

**Vérifications** : unit-web `mandat-j3-approbation-ecrans`, `w4-6-boutons-grises` ; e2e `sm14-points`, `phase-roles`,
`mandat-j3-go-mep`, `mandat-ch-rd-reserves`, `mandat-ch-rd-m-methodes`, `mandat-s05-methode-adaptable`, `phases`.

**Mutation attendue rouge** : bloc rendu vide, ou bloc rendu même quand « Validé » est proposé.

### Variante refusée : une seule tranche D1 à D4

Elle tiendrait seule l'e2e s05. Mais elle serait bloquée par J4 sur `PhasesTab.tsx` et retarderait D1 à D3, qui ne gênent personne.

---

## 4. Chevauchements avec la même vague

### J4 (S04-b, S04-c, D-297)

**Faits**
- [F] D-297 : un visa exigé d'un rôle peut être donné, pendant l'absence datée du titulaire, « par un délégataire que la méthode
  prévoit pour ce rôle ». Aucun délégataire choisi hors méthode (`docs/DECISIONS.md:305`).
- [F] Aujourd'hui, les délégataires ne sont prévus que par jalon : `delegateRoles`, « sans dates (la délégation datée relève d'une
  autre tranche) » (`method.ts:420-425`).
- [F] Le rôle de projet n'a que `key`, `label` et `description` (`method.ts:391-395`). La preuve à visas n'a que `level`,
  `visaRoles`, `visaOf` et `reserves` (`method-v2.ts:133-141`).
- [F] S04-b prévoit « Délégation datée facultative dans l'attribution de rôle (colonne JSON existante) » ; S04-c, une « lecture par
  le jalon » (`SUIVI.md:463-464`).
- [F] L'attribution de rôle se fait dans `ProjectRoles` de `PhasesTab.tsx` (l. 356) par `phases.assignRole`
  (`src/core/contracts/api/core.ts:470-475`).

**[H] Effets probables de J4 sur le format et le Studio, selon le choix de sa session**
- (a) Elle reprend `delegateRoles` du point qui demande le document. Pas de changement de format ni de Studio. Cela ne vaut que si
  le rôle qui vise est aussi le décideur, comme dans s05.
- (b) Elle ajoute `visaDelegates` à `DeliverableEvidenceSchema`. Fichiers touchés : `method-v2.ts`, `method-validation.ts`,
  `method-reader.ts`, `method-diff.ts`, `obligations.ts` (`evidenceOf`, `withDeliverableEvidence`, `carrierEvidence`) et, au Studio,
  `StepDeliverables.tsx`.
- (c) Elle ajoute des délégataires au rôle de projet (`ProjectRoleSchema`). Fichiers touchés : `method.ts`, `method-validation.ts`,
  `method-reader.ts`, `method-diff.ts`, `milestone-editing.ts` (`projectRoleUsed`, l. 716), `simulation.ts` (l. 360) et, au Studio,
  `ViewsPhasesEditor.tsx` (`ProjectRolesEditor`, l. 201).
- Dans tous les cas, J4 touche aussi :
  - `PhasesTab.tsx` (`ProjectRoles`, et sans doute `ApprovalNote` et `delegateComment`) ;
  - `entities.ts` (`ProjectRoleView`, `MilestoneApprovalView`) ;
  - `core.ts` (`phases.assignRole`) ;
  - le module docreviews ;
  - les guides 05 et 08, et le guide 03 en (b) ou (c).

**[F] Chevauchements avec A**
- Aucun fichier de code commun avec les trois formes (a), (b), (c).
- Fichier partagé : `docs/guide/03-methodes-studio.md`. J2, J2b et J3 l'ont tenu pour leur part du Studio
  (`MANDAT-AUTONOMIE.md:39`, `:52`, `:65`).
- **[P]** A tient le guide 03. J4 remet ses phrases du guide 03 à la coordination (forme « Phrases du guide pour la coordination »,
  comme CH-334).

**[F] Chevauchements avec B**
- `PhasesTab.tsx` est partagé.
- `missingTexts` vit dans `DecisionRequestDialog.tsx`, que J4 touchera sans doute (délégataire cité dans la demande). B ne fait que
  l'importer.
- **[P]** B après J4. Sinon, attribution par fonction : `DecisionDialog` et ses deux appels à B ; `ProjectRoles`, `ApprovalNote` et
  `delegateComment` à J4. Dans ce cas, l'intégration est faite par la coordination.

**Guide 05**
- B et J4 le visent tous deux. **[P]** J4 le tient. B remet sa phrase à la coordination, ou l'écrit lui-même s'il passe après J4.
- La phrase de D1 pour le § « Règles de la méthode » (l. 259-283) va aussi à la coordination.

### S36-a (`backup/**`)
- [F] Aucun fichier commun. A et B n'ajoutent ni table ni donnée gardée : rien pour l'export anonymisé ni pour l'inventaire de
  sauvegarde.

### R-2, RD-1a, RD-2g, RD-1b (réunions)
- [F] Ces tranches visent le module Réunions : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/**`,
  `src/renderer/features/meetings/**` et le guide 09 (`SUIVI.md:530-531`, `:540` ; `MANDAT-AUTONOMIE.md:383`).
- [F] D2 touche les réunions **attendues par la méthode** au Studio (`src/core/studio/meeting-editing.ts`, `StepMeetings.tsx`). Il ne
  lit ni n'écrit rien du module Réunions ; seul le mot est commun.
- [F] `ExpectedMeetings.tsx` (projet) n'est pas touché.

### Registre
- **[P]** Nouvelles entrées CH (CH-350 pour A, CH-351 pour B, numéros à fixer par la coordination) et ligne de vague dans
  `MANDAT-AUTONOMIE.md`, avant le lancement.
- `npm run lint:overlaps` doit rendre « aucun chevauchement » avec J4 inscrit.

---

## 5. Risques et questions

### Risques
1. **Valeur vide (D1).**
   - « est inférieur à » sur une question sans réponse est faux. Une règle « est retiré » ne s'applique donc pas : choix prudent.
   - Une règle « devient obligatoire si … est supérieur à » ne s'applique pas non plus tant que le montant manque.
   - Il faut le dire sous la règle et au guide, comme pour « n’est pas » (`docs/guide/05-phases-jalons.md:280-283`).
2. **Saisie à la française (D1).** `coerceAnswer` ne lit ni « 40 000 » ni « 12,5 ». A normalise dans `rule-editing.ts`, sans
   toucher `obligations.ts`, que J4 tiendra.
3. **Question dont le type change (D1).** Une comparaison sur une liste reste évaluée par ordre alphabétique des clés. Elle n'est
   signalée qu'en « à vérifier ». Un contrôle bloquant demanderait `method-validation.ts`, laissé hors de A à cause de J4. Passage
   possible de la coordination ensuite.
4. **Pluriel heuristique (D3).** Certains noms composés auront un pluriel faux (ex. « Fiche projet »). Le pluriel reste visible et
   modifiable. Il n'est jamais appliqué aux types existants.
5. **e2e voisins (D3).** Des parcours ajoutent un type au Studio puis lisent des libellés (`studio`, `sm11-versions`, `packs`). Ils
   sont à rejouer.
6. **Ordre B après J4.** B (taille S) attend J4. C'est acceptable : D4 n'empêche aucun geste, il manque seulement une explication.

### Questions au propriétaire (deux au plus)

- **Q-S05-b — Une règle de la méthode doit-elle comparer un nombre (« Montant estimé est inférieur à 40 000 ») ?**
  - Recommandation : **Oui** (« est inférieur à », « est inférieur ou égal à », « est supérieur à », « est supérieur ou égal à »
    pour une question nombre ; dates comprises si vous le souhaitez).
  - Impact :
    - aucun changement de format ni de projet ;
    - la tranche A est lancée entière ;
    - l'exemple s05 n'a plus besoin de la question « Tranche du montant estimé ».
  - Si « Non » : A se réduit à D2 et D3 (taille S), et l'écran garde la question à liste.
- **Q-S05 — Le jalon budgétaire reste-t-il un document visé et une décision humaine, sans lecture des montants du module Budget ?**
  - Recommandation : **Oui** (choix prudent de s05).
  - Impact :
    - « Oui » : D1 suffit ; la règle lit une réponse de la fiche du projet.
    - « Non » : une autre tranche serait nécessaire, avec le moteur des obligations qui lit le Budget, des droits de lecture du
      Budget et un changement de contrat. Elle chevaucherait J4 sur `obligations.ts`.

**Règles métier** : les exemples (« Aménagement de quartier », 40 000) sont fictifs, repris de s05. Aucune règle de la méthodologie
Exempleville n'est introduite ; elle reste un pack facultatif.
