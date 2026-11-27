# BAO-10 — Marchés et contrats (avenants, plafond, échéances) et achats détaillés (devis, commandes, factures, fournisseurs)

- **Préalables** : aucun pour les étapes 1 à 3 (fichiers neufs) ; l'étape 4 (raccord au budget) attend l'intégration de
  BAO-8 (extension par BAO-8 de `computeBudget`, paramètre facultatif `extra` : Demande 1) ; l'étape 5 (préavis dans le
  centre « Rappels ») attend le point d'extension « échéances des modules » créé par BAO-11 étape 4, lui-même après
  l'intégration de BAO-21.
- **Branche** : `claude/bao-10-marches-achats`
- **UC** : UC-18 (budget et achats ; « une organisation peut étendre son modèle » ; aucun seuil imposé, R-06, R-12),
  UC-15 (encart du tableau de bord et échéances dans les rappels, en lecture), UC-08 (lectures filtrées selon les droits,
  sur le modèle de `finance.budget`)
- **État** : actif — session lancée le 2026-11-19 (moment A, D-259) ; étapes 1 à 3 (contrat et calcul pur, module en lecture, écran) intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; étape 5 (préavis dans le centre « Rappels ») et demande reçue BAO-16-R3 faites sur la branche le 2026-11-20 (relance D-264/D-265), à relire et à intégrer ; étape 4 (date de paiement, pièces datées au raccord, D-274) faite sur la branche le 2026-11-27, à relire et à intégrer ; branchement au budget : BAO-8, 4c-3
- **Niveau du modèle** : **niveau 1, Opus 5.5, effort moyen** (confirmé par la coordination, relecture du moment A, les
  corrections des droits et de l'IA étant écrites ci-dessous). Raison : calculs purs, un module en lecture seule, un écran ;
  aucune table nouvelle. Points sensibles cadrés : filtre des objets illisibles (fournisseurs compris, explications sans
  titre ni n°) et classement des montants pour l'IA (Demande 2).
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Courriel et marchés » parmi les
  outils primordiaux à lancer maintenant. Mission tirée de la ligne BAO-10 du relevé
  (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md`, l. 39) : « Marchés et contrats (numéro, montants, avenants, plafond,
  alertes d’échéance) et achats détaillés (devis, commandes, factures, fournisseurs) » ; constat du relevé : « aucun
  objet marché ou contrat ; un seul objet par dépense (`recommended.ts:70-88`) » ; taille estimée « moyen à gros ».
  Vérifié au moment A : aucun objet ni code de marché, d'avenant, de devis ou de facture dans `src/` ni dans les branches
  poussées (le mot « facture » n'apparaît que dans des textes d'aide : `recommended.ts`, description du montant réalisé,
  et `fields-help.tsx`) ;
  le mot « fournisseur » du produit désigne aujourd'hui les **fournisseurs d'IA et de stockage** (`providers.*`), pas
  les fournisseurs d'achats.

  **Principe proposé (à confirmer par la coordination)** : comme le budget, tout est porté par des **objets de la
  méthode** (types d'éléments configurables dans le Studio), désignés par un bloc nouveau `modules.procurement`. Le
  module calcule à la lecture ; il n'a **aucune table**. Historique, équipe, vues, export des vues, corbeille et rappels
  viennent donc du noyau, sans code nouveau. Le registre des marchés est la vue liste du type « Marché ».

  À construire, en étapes **livrables seules**, dans l'ordre :
  1. **Contrat et calcul pur.** Bloc `modules.procurement` validé ; calcul de chaque marché (montant initial, avenants,
     montant actuel, commandé, facturé, reste sur plafond, échéance, préavis) ; alertes ; exemple recommandé
     (types et statuts génériques) ; **contrat du raccord au budget** publié (fonction pure, sans branchement).
  2. **Module en lecture.** `procurement.config`, `procurement.validateConfig`, `procurement.summary` ; droits ; filtre
     des objets illisibles.
  3. **Écran.** Onglet « Marchés et achats », encart du tableau de bord, réglage guidé et « Partir de l'exemple recommandé »
     au Studio par un emplacement `studioInserts` ;
     échéance de fin visible dans les rappels existants (sans code : rôle « échéance » du type).
  4. **Raccord au budget** (après BAO-8) : engagé et réalisé des pièces montrés **à côté** des lignes budgétaires liées,
     avec une alerte d'écart ; la saisie n'est jamais remplacée.
  5. **Préavis dans le centre « Rappels »** (après BAO-11 étape 4) : une ligne à la date limite de préavis, par le point
     d'extension « échéances des modules » de BAO-11.

  Aucune règle d'une collectivité particulière (CLAUDE.md : pas de règle Exempleville dans le noyau). Seuils et procédures
  des marchés publics : **des champs et des alertes seulement**, jamais une décision juridique. Aucun seuil légal codé :
  les seuils sont saisis par l'organisation dans sa méthode, et l'alerte dit « à vérifier par une personne ».

## Résultats attendus

- Étape 1 : `validateProcurementConfig` refuse un bloc incohérent (type inconnu, champ absent ou de mauvais type, champ
  « référence » qui ne vise pas le type de marché) avec un chemin `modules.procurement.…` ; essai unitaire
  `tests/unit/bao10-config.test.ts`.
- Étape 1 (postes anciens) : un poste sans le module publie le bloc sans le contrôler (`core/methods.ts` l. 307-308,
  `if (!validate) continue`). `resolveProcurementConfig` ne lève donc jamais : un bloc invalide donne « configuration
  invalide » et ses problèmes, comme `resolveFinanceConfig`. Essai sur un bloc d'une version future (clé inconnue) dans
  `bao10-config.test.ts`.
- Étape 1 : `computeProcurement` rend, par marché : montant initial, somme des avenants, montant actuel, part des avenants
  (en % du montant initial), commandé, facturé, reste sous le plafond, devis non suivis de commande ; chaque nombre a son
  **explication** (champs lus, nombre d'objets retenus, valeurs vides comptées pour 0, objets annulés exclus), comme
  `computeBudget` (budget.ts l. 128-150). Les explications ne contiennent que des nombres et des libellés de champs,
  **jamais un titre ni un n° d'objet**. Essai `tests/unit/bao10-calcul.test.ts`.
- Étape 1 : alertes — plafond atteint au seuil choisi par la méthode (`warningRatio`, facultatif) puis dépassé ; facturé
  supérieur au commandé ; date limite de préavis proche (horizon de la méthode) ou passée, marché encore ouvert ; montant
  supérieur ou égal à un **seuil saisi par la méthode** (« à vérifier par une personne ») ; part des avenants au-delà d'un
  ratio **saisi par la méthode**. Sans réglage : aucune alerte de seuil (R-06). Essai `tests/unit/bao10-alertes.test.ts`.
- Étape 1 : `procurementBudgetFeed` rend, par ligne budgétaire liée, l'engagé (commandes) et le réalisé (factures) avec
  leur explication, plus les pièces liées à aucune ligne ; aucun appel à `computeBudget`. Sa sortie a la forme du
  paramètre `extra` de la Demande 1. Essai `tests/unit/bao10-raccord-budget.test.ts`.
- Étape 1 : `withRecommendedProcurement(def)` ajoute les types et statuts d'exemple sans remplacer une clé existante ; la
  définition obtenue passe `validateMethodDraft` ; la « date limite de préavis » est un champ calculé (`add_days`,
  existant). Essai `tests/unit/bao10-exemple.test.ts`.
- Étape 2 : en mode individuel, `procurement.summary` rend le calcul de l'étape 1 ; en équipe, un compte qui ne lit pas
  un type (droit par type) ne reçoit aucune désignation d'un objet illisible (ligne, alerte, pièce, fournisseur), comme
  `finance.budget` : un fournisseur et un devis illisibles sont absents de **toute la réponse sérialisée** (explications
  comprises) ; un administrateur reçoit la même réponse qu'en mode individuel (`toEqual`). Essais
  `tests/integration/bao10-module.test.ts` et `tests/integration/bao10-droits.test.ts`.
- Étape 3 : e2e `tests/e2e/bao10-marches.spec.ts` — méthode avec l'exemple, un marché, un avenant créé depuis le marché
  (référence préremplie), une commande et une facture liées ; l'onglet montre les montants et l'alerte de plafond ;
  l'encart du tableau de bord la reprend ; le marché dont la fin tombe dans trois jours de travail est dans
  « Échéances proches » du centre « Rappels » ; projet clos : lecture seule ; compte sans droit sur le module : ni onglet
  appelé, ni refus inscrit au Journal.
- Étape 4 : lignes budgétaires liées : engagé et réalisé selon les pièces montrés **à côté** de la saisie, avec une
  alerte d'écart ; totaux saisis inchangés, aucune valeur saisie écrasée ; essais à écrire avec BAO-8 (voir précisions).
- Étape 5 : une ligne « Préavis du marché … » dans le centre « Rappels », par le point d'extension « échéances des
  modules » de BAO-11, comptée en jours de travail par `reminderWork` ; essai unitaire et e2e.
- Chaque étape : essais rouges puis verts, trois mutations tuées, guide `06-risques-budget.md` complété.

## Fichiers attribués (seuls modifiables)

- `src/core/procurement/**`
- `src/core/contracts/api/procurement.ts`
- `src/backend/modules/procurement/**`
- `src/renderer/features/procurement/**`
- `tests/unit/bao10-*.test.ts`
- `tests/integration/bao10-*.test.ts`
- `tests/unit-web/bao10-*.test.ts`
- `tests/e2e/bao10-*.spec.ts`
- `docs/chantiers/BAO-10-MARCHES-ACHATS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/contracts/api/index.ts` : une ligne d'import de `procurement.ts`, l'entrée `procurement: procurementParams`
  dans `API_MODULE_PARAMS` (vers l. 64) ; `ProcurementApi` ajouté aux lignes `ApiSpec` (l. 47), d'export des paramètres
  (l. 118) et des types (l. 119) — prolongement de ligne admis, comme AP-T15 D8 ; dis-le au journal.
- `src/backend/modules/registry.ts` (COORD) : une ligne d'import et `procurementModule` dans `BACKEND_MODULES`, juste après
  `financeModule` (l. 49).
- `src/renderer/features/registry.ts` (COORD) : une ligne d'import et `procurementFeature` juste après `financeFeature`
  (l. 35).
- `src/core/access/catalog.ts` : trois entrées en lecture, dans un bloc commenté « Chantier BAO-10 », groupe existant
  `finance` (« Budget et charge »), **après le bloc de BAO-24, lui-même placé après celui de BAO-8** (après
  `finance.setCapacity`, l. 449) : `procurement.config` (`project()`), `procurement.validateConfig` (sans portée, comme
  `finance.validateConfig`), `procurement.summary` (`project()`). Aucun groupe nouveau.
- `docs/guide/06-risques-budget.md` : une section nouvelle « ## Marchés et achats » après « ## Au tableau de bord »
  (l. 173-177), **avant la section « Analyses du projet » de BAO-22** ; aucune ligne des sections « Budget » ou « Charge
  et capacité » (BAO-8).

## Passages bornés

- `src/backend/modules/access/service.ts` (zone UC08 et SEC, actives) : ajouter `'procurement.summary'` à
  `MODULE_VIEWS` (l. 266-292) et un `case 'procurement.summary'` dans `filterModuleView` (l. 1450 et suivantes), écrit
  sur le modèle exact de `case 'finance.budget'` (l. 1526-1530) : `itemReader` sur tous les identifiants désignés
  (marchés, avenants, pièces, alertes), objets illisibles retirés. Rien d'autre.
- **Studio : aucun passage** (décision de la coordination pour toute la vague) : ni `src/core/studio/module-blocks.ts`,
  ni `src/renderer/features/studio/ModulesEditor.tsx`. Un `ModulesEditor` qui importerait `features/procurement/`
  échouerait d'ailleurs à `npm run lint:boundaries` (`scripts/check-boundaries.mjs` l. 122-126). Le formulaire guidé du bloc
  et « Partir de l'exemple recommandé » passent par un emplacement `studioInserts` (`src/renderer/features/types.ts`
  l. 66-86) de `procurementFeature`, qui rend un brouillon complet validé par `validateMethodDefinition` avant `apply`.
  Les erreurs du bloc viennent de `validateMethodBlock` du module (`core/methods.ts` l. 303-316). Limite écrite : le bloc
  figure dans « Autres blocs conservés tels quels » de `ModulesEditor` (l. 692).

Après BAO-8 seulement (étape 4), sur accord de la coordination qui donnera les lignes exactes à ce moment :
`src/core/finance/budget.ts`, `src/backend/modules/finance/service.ts` (l. 46-49, `budget`) et l'écran du budget —
voir précisions. Avant cela, aucun fichier de BAO-8 n'est touché.

## Règles de la session (communes aux chantiers de D-259)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour BAO-10

**À lire d'abord** : `src/core/finance/budget.ts` (en entier), `src/core/finance/config.ts`, `src/core/finance/recommended.ts`,
`src/core/contracts/api/finance.ts` (l. 1-12 : principes), `src/backend/modules/finance/index.ts` et `service.ts`
(l. 37-49), `src/core/reminders/compute.ts`, `src/core/studio/module-blocks.ts`. Le module `finance` est celui du
chantier E (clos) : BAO-8 le refond pendant la vague. **Tu le lis, tu ne le modifies pas.**

**Ordre et livraison.** Livre et pousse les étapes dans l'ordre 1, 2, 3. Pousse l'étape 1 **dès qu'elle est verte** :
BAO-8 lit le contrat du raccord (`src/core/procurement/budget-feed.ts`) sur ta branche. Une étape est close par ses
essais (et son e2e pour l'étape 3) ; écris au journal l'étape atteinte. Les étapes 4 et 5 ne commencent que sur accord
écrit de la coordination dans cette fiche. Si le temps manque, 1 et 2 livrées valent mieux que trois étapes à moitié.

**Modèle de données (proposé, générique).** Rien n'est imposé : tout est désigné par le bloc `modules.procurement`.
- `contracts` : types de marché ou contrat — `typeKey`, `numberField` (texte), `supplierField` (référence ou texte),
  `initialAmountField` (nombre), `ceilingField` (nombre, plafond ou maximum, facultatif), `startField`, `endField`
  (dates), `noticeDaysField` (nombre de jours de préavis, facultatif), `procedureField` (liste d'options **saisies par la
  méthode**, facultatif). Le rôle « échéance » (`roles.due`) du type d'exemple est la date de fin : c'est ce qui le fait
  entrer dans les rappels existants.
- `amendments` : types d'avenant — `typeKey`, `contractField` (champ `reference` vers un type de marché), `amountField`
  (nombre, positif ou négatif), `dateField`.
- `pieces` : types de pièces d'achat — `typeKey`, `kind` (`quote` devis, `order` commande, `invoice` facture),
  `amountField`, `contractField` (facultatif), `budgetLineField` (facultatif, champ `reference` vers un type de trait
  `cost` du bloc `modules.finance`), `supplierField`, `dateField`. Un même type peut avoir un champ « nature » à la place
  de trois types : dans ce cas, `kindField` + correspondance d'options → choisis la forme la plus simple et dis-la au
  journal.
- `suppliers` : types de fournisseur — `typeKey` seulement (le titre est le nom). Contact : champ de type `person`
  (il est alors pseudonymisé par l'export anonymisé existant, `backup/anonymize.ts` l. 216-225). Un courriel ou un
  téléphone saisi dans un champ texte n'est **pas** couvert par cet export : limite à écrire au guide et au journal
  (SAV-ANON-COURRIELS traite les courriels de l'export ; ne touche pas `anonymize.ts`).
- Réglages facultatifs : `currency` (sinon celle du bloc `modules.finance`, sinon « € »), `warningRatio` (0 < r ≤ 1,
  même règle que `BudgetConfigSchema`, `config.ts` l. 23-30), `noticeHorizonDays`, `thresholds` (liste `{ label, amount }`
  **vide par défaut**), `amendmentRatio` (facultatif). Aucun nombre légal dans le code ni dans l'exemple.
- Pas de nouveau **trait** (`TRAITS`, `src/core/contracts/method.ts` l. 282-293, contrat de la coordination) : le bloc
  désigne les types par leur clé, comme `budget.types`. Pas de nouveau type de champ : `reference` existe (l. 58,
  « identifiant d'un objet du même projet, du type `refType` »).

**Étape 1 — points d'appui (CH-12 : ne réécris aucune de ces aides).**
- Lecture d'un montant : `num` et `fieldIn` (`budget.ts` l. 28-36) sont privées : copie locale de ces deux aides de
  trois lignes **assumée et signalée au journal** (pas de passage sur `budget.ts`, tenu par BAO-8) ; arrondis et affichage :
  `roundAmount`, `formatAmount` (`src/core/finance/format.ts` l. 4-9) — importés, jamais recopiés.
- Statut et exclusion des annulés : `findType`, `findWorkflow`, `findState` (`src/core/domain/method-model.ts`) ; un objet
  dont la catégorie d'état est `cancelled` est exclu, comme `budget.ts` l. 112.
- Explications et pluriels : `plural` (`src/core/domain/text.ts`), même forme que `budget.ts` l. 128-150.
- Dates : `dayNumber`, `addDays`, `isIsoDate` (`src/core/domain/dates.ts` l. 4-35) ; date d'un rôle : `roleDate`
  (`method-model.ts` l. 35). Le préavis est compté en **jours du calendrier** (terme d'un contrat) ; l'affichage « dans
  N jours de travail » reprend `reminderWork` (`src/core/reminders/compute.ts` l. 55), jamais un second compte.
- Validation : schéma zod strict comme `FinanceConfigSchema` (`config.ts` l. 12-54), puis contrôle croisé avec la
  définition comme `crossCheckFinanceConfig` (l. 69-104) ; `validateProcurementBlock(block, definition?)` sur le modèle de
  `validateFinanceBlock` (l. 131-137, lecteur `readDeclared`). Paramètres de `procurement.validateConfig` :
  `jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES)` pour `block` et `definition`, comme `finance.validateConfig`
  (`contracts/api/finance.ts` l. 248) ; la ligne correspondante de `tests/unit/contrats-bornes-sec-d7.test.ts` est une
  Demande (Demande 3).
- Exemple : `withRecommendedProcurement` sur le modèle de `withRecommendedFinance` (`recommended.ts` l. 125-136) : ne
  remplace aucune clé existante ; si le bloc `modules.finance` manque, **ne l'ajoute pas** (le raccord est alors sans
  objet, et l'écran le dit). Types d'exemple : Marché ou contrat, Avenant, Devis, Commande, Facture, Fournisseur ; statuts
  d'exemple génériques (par exemple « En préparation », « Notifié », « En cours », « Soldé », « Annulé »). Les options de
  « Procédure » de l'exemple restent neutres (« Procédure 1 »…) ou vides : **aucun libellé ni seuil d'un droit national ou
  d'une collectivité** ; la méthode les saisit.
- **Contrat du raccord** (`src/core/procurement/budget-feed.ts`) : `procurementBudgetFeed(def, state, items)` →
  `{ lines: { lineId, committed, actual, sources: { itemId, ref, kind, amount }[], explanation }[], unattached: … }`,
  convertible sans perte vers le paramètre `extra` de `computeBudget` (Demande 1).
  Fonction pure, sans dépendance au module `finance` hormis les **types** de `contracts/api/finance.ts`. Documente-la
  dans `contracts/api/procurement.ts` ; demande sa ligne au journal § 8 de `docs/CONTRACTS.md` (Demande, l'orchestrateur
  l'écrit).

**Étape 2 — points d'appui.**
- Module : sur le modèle exact de `src/backend/modules/finance/index.ts` (l. 11-26) — `validateMethodBlock`, gestionnaires,
  **sans** `migrations`, `replication` ni `tableScopes` (aucune table). Service : `this.s.projects.get`,
  `this.s.projects.methodOf(project)`, `this.s.items.list({ projectId })` comme `FinanceService.budget` (l. 46-49).
- Un module backend n'importe pas un autre module backend (`scripts/check-boundaries.mjs`) : importe seulement
  `src/core/**`. Pas de lecture des calendriers côté serveur (sinon une exception de plus à `check-boundaries.mjs`,
  l. 46 : à éviter).
- Méthodes en lecture seule : aucune entrée dans `src/backend/modules/sync/recovery-fields.ts`, aucune dans
  `tests/integration/f3b-garde-inventaire.test.ts` (ils ne classent que les écritures) ; aucune migration
  (`tests/unit/migrations-frozen.test.ts` inchangé) ; aucune table (`tests/integration/connectors-portees.test.ts`
  inchangé) ; aucune table nouvelle pour `backup/anonymize.ts`. **Vérifie-le** en lançant ces quatre essais à la fin de
  l'étape 2, et écris le résultat au journal. Si tu ajoutes une écriture, arrête et écris une Demande.
- Droits : les trois lectures du groupe `finance` sont accordées aux préréglages qui lisent le budget ;
  `tests/unit/presets-sans-assistant.test.ts` (l. 28-31 : « toutes les autres lectures restent accordées ») doit rester
  vert sans modification — lance-le.
- Filtre (passage borné `access/service.ts`) : `itemReader` aussi sur les **fournisseurs** désignés ; aucune explication
  ne cite un titre ni un n° d'objet (sinon retirer les lignes ne suffirait pas). Essai calqué sur
  `tests/integration/acces-fuites-listes.test.ts`
  (l. 195-240, membre `group('finance')` + `readType(...)`) dans **ton** fichier `bao10-droits.test.ts`. Les totaux d'un
  marché restent ceux du projet entier pour un lecteur partiel : même **limite écrite** que le budget (en attente de D9,
  `acces-fuites-listes.test.ts` l. 9-12) ; dis-le au guide et au journal.
- Essais d'autres chantiers qui figent une liste et pourraient rougir (à mettre en **Demande**, l'orchestrateur les
  adapte ; ne les modifie pas) : `tests/integration/acces-fuites-balayage-complet.test.ts` (l. 554 : liste des groupes ;
  l. 586 : vues de modules filtrées), `tests/unit/access.test.ts` (l. 511 : groupes), et tout essai qui compte les
  méthodes du catalogue. `tests/unit/providers-admin-context.test.ts` (l. 55, 65, 115) fige `['finance', 'meetings',
  'risks']` : **ne touche pas** `ADMIN_MODULE_BLOCKS` (`src/backend/modules/providers/admin-context.ts` l. 32, zone AP) ;
  l'assistant d'administration ne connaîtra pas le bloc (limite écrite).
- IA (AP-T15) : `src/backend/modules/providers/contexts/classes.ts` (l. 52-63) ne classe comme « montants » que les champs
  désignés par `modules.finance` ; sans correction, les montants des marchés et des pièces partiraient vers une IA même
  case « montants » décochée. **Demande 2** (zone AP, après le passage de BAO-8 sur la l. 52). Sans accord : limite écrite
  au guide et au journal ; ne la contourne pas.

**Étape 3 — points d'appui.**
- Onglet : sur le modèle de `src/renderer/features/finance/index.tsx` (l. 18-46) ; `isAvailable` = la méthode a un bloc
  `modules.procurement` ; groupe `pilotage`, **ordre 34** (32 : BAO-5, 33 : BAO-4) ; encart du tableau de bord aussi
  ordre 34. Ouverture d'un objet : `ctx.openItem` ;
  création d'un avenant ou d'une pièce depuis un marché : `ctx.createItem(typeKey, { fields: { <référence>: id } })`
  (`src/renderer/features/types.ts` l. 30-32) — aucun formulaire neuf : la fiche d'élément existante.
- Encart du tableau de bord (`cockpitCards`) : c'est une lecture facultative → `callIfAllowed` ou `permissionFor`
  (`src/renderer/components/permissions.ts` l. 70-92), **jamais** un appel « pour voir » qui inscrirait un refus au Journal
  en équipe (défaut trouvé à D-257). Même règle pour toute lecture du budget faite par l'onglet.
- Projet clos, archivé ou copie reçue : boutons de création absents (`projectWritable`, comme `BudgetTab.tsx` l. 98).
- Rappels : **aucun code**. Le marché d'exemple a `roles.due` = date de fin ; `computeReminders`
  (`src/core/reminders/compute.ts` l. 136-228) le place en « Échéances proches » (`SOON_DAYS` = 3 jours de travail) puis
  « En retard » par `computeCockpit`. **Piège** : un marché terminé doit passer à un état de catégorie `done` (« Soldé »),
  sinon il reste « en retard » au tableau de bord ; dis-le au guide. L'e2e le prouve.
- Registre des marchés, impression et export : la vue liste générique du type et ses exports existants (TL3B, TL3C) ;
  vérifie-le dans l'e2e et dis-le au guide. Un export PDF ou Excel propre aux marchés relève de BAO-16 : hors mission.
- Studio : formulaire guidé du bloc dans un composant neuf de `src/renderer/features/procurement/`, monté par
  l'emplacement `studioInserts` de `procurementFeature` (modèles : `features/packs/index.tsx`, `features/providers/index.tsx`) ;
  écriture du bloc par `setModuleBlock` et choix des champs par `fieldsOfType` (`module-blocks.ts` l. 39-47, 90-92), importés
  en lecture, jamais copiés.

**Étape 4 — raccord au budget (après BAO-8).**
- BAO-8 étend `computeBudget` (`budget.ts` l. 74-277) pendant la vague (partie `outlook`, totaux existants inchangés).
  Ordre retenu : (a) BAO-10 pousse le contrat du raccord à l'étape 1 ; (b) BAO-8, dans son étape 1, ajoute le
  **paramètre facultatif `extra`** (sans lui, résultat identique) — Demande 1 ; (c) après l'intégration de BAO-8, la coordination accorde à
  BAO-10 (ou à BAO-8 s'il est encore actif) le branchement : lecture du bloc `modules.procurement` dans
  `FinanceService.budget` par `src/core/procurement` (un module backend peut importer `src/core/**`), passage du résultat
  de `procurementBudgetFeed` à `computeBudget`, mention « dont N € par commandes et factures liées » à l'écran.
- Règle de cumul : celle de la question 1, appliquée en attendant : pièces montrées **à côté** (engagé et réalisé selon
  les pièces), alerte d'écart, totaux saisis inchangés. Jamais une valeur saisie écrasée ; jamais une écriture dans une
  ligne budgétaire (calcul à la lecture seulement). L'exemple du budget exige `montant_engage` et `montant_realise`
  remplis pour « Commander » et « Payer » (`recommended.ts` l. 81-83) : une règle « seulement si le champ est vide » ne
  compterait jamais les pièces, d'où ce choix.
- Toute modification du `case 'finance.budget'` de `access/service.ts` (pièces sources à filtrer) passe par une demande
  à UC08 ; pas de passage propre.
- La forme `extra` est **commune à BAO-10 seulement** : BAO-5 reste dans `outlook` (BAO-8 étape 3, à côté des lignes) et
  BAO-15 reste sur `items.create` / `items.update` d'une ligne (décision de la coordination, moment A).

**Étape 5 — préavis dans le centre « Rappels » (après BAO-11 étape 4).**
- Titulaire unique des rappels (décision de la coordination) : BAO-11 étape 4 crée un point d'extension « échéances des
  modules » (dans `src/core/reminders/compute.ts`, `reminders-model.ts`, `ReminderCenter.tsx`), après l'intégration de
  BAO-21. L'étape 5 de BAO-10 l'emploie ensuite, **sans passage propre sur ces fichiers** : les dates de préavis sont
  fournies depuis `src/core/procurement/`, comptées par `reminderWork`. Tant que ce point n'est pas intégré : ne fais pas
  l'étape 5 ; la date limite de préavis reste visible dans l'onglet, l'encart et les vues (champ calculé).

**Pièges.**
- Montants HT ou TTC : le produit ne convertit rien ; la méthode nomme ses champs (« Montant HT »…). Le raccord additionne
  ce que la méthode désigne : l'écran affiche le libellé des champs lus.
- Un avenant négatif est permis (moins-value) ; le montant actuel ne descend jamais en dessous de 0 sans alerte.
- Facture sans commande liée : comptée en réalisé du marché, signalée « sans commande ».
- Une pièce liée à un marché d'un autre type que ceux du bloc : ignorée et dite dans l'explication.
- Champ `reference` vers un objet supprimé (corbeille) : traité comme absent, dit dans l'explication.
- Fournisseur entrepreneur individuel : son nom (titre de l'objet) reste en clair dans l'export anonymisé ; limite à
  écrire au guide et au journal.

## Étape 4, lancement (moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A), relue au niveau 3 (« prête avec corrections », corrections faites). Arbre lu :
`claude/orch-sauvegarde`, tête `b379be875` ; numéros de ligne vérifiés sur cette tête. Demande du propriétaire du 2026-11-27 : les
suites du budget. *(Orchestrateur, moment A, D-274.)*

- **Recalage à la tête de lancement** : depuis `b379be875`, aucun de vos fichiers ni des essais cités n'a bougé ; seul le guide 06 a reçu des ajouts (« Par année et par nature » l. 253 inchangée, « Marchés et achats » passée à la l. 759). Le commit C1 est sur la base de votre branche. *(Orchestrateur, moment A, D-274.)*

- **Niveau 1, Opus 5.5, effort moyen** (calcul pur et écran de vos fichiers ; aucun droit, aucun taux, aucune table). **UC** : UC-18,
  UC-08 (lecture filtrée inchangée). Branche `claude/bao-10-marches-achats`, depuis la tête de `claude/orch-sauvegarde` qui contient
  cette section et le commit C1 de la coordination. *(Orchestrateur, moment A, D-274.)*
- **Ce que devient l'étape 4 (choix de la coordination, Demande 1 (c))** : BAO-8 est actif ; le **branchement** dans la lecture du
  budget, l'affichage dans l'onglet Budget et le filtre des droits sont confiés à **BAO-8, sous-étape 4c-3** (CH-179), après vous.
  Votre étape 4 ne fait que vos fichiers : date de paiement (BAO-8-D15), pièces datées dans le raccord, « dont payé » en montant.
  Aucun fichier de BAO-8 n'est touché. *(Orchestrateur, moment A, D-274.)*

**Constat vérifié** *(Orchestrateur, moment A, D-274.)*
- Contrat avant C1 : `ProcurementPieceTypeConfig` l. 63-80 sans date de paiement ; `ProcurementPieceRow` l. 180-203 sans `paidDate` ;
  `ProcurementFeedSource` l. 253-258 (`itemId`, `ref`, `kind`, `amount`) ; copie de `BudgetExtra` l. 283-286. *(Orchestrateur, moment A, D-274.)*
- `procurementBudgetFeed` (`src/core/procurement/budget-feed.ts` l. 19-68) : source l. 36 ; explication l. 57-63, dont l. 59 « …, dont
  payé : non connu » (CH-229) ; `toBudgetExtra` l. 71-75 ne transmet que `itemId` (l. 73) ; appelées par vos essais seulement.
  *(Orchestrateur, moment A, D-274.)*
- Schéma strict des pièces `config.ts` l. 37-47 ; contrôle des champs `date` l. 155 ; lignes de pièces `compute.ts` l. 186-215 (date
  l. 200 et 212) ; exemple `recommended.ts` l. 145, 157-166, 217 ; onglet `ProcurementTab.tsx` l. 156 ; Studio
  `ProcurementStudioInsert.tsx` l. 19-24 (marché seulement). *(Orchestrateur, moment A, D-274.)*
- La phrase « dont payé : non connu » est figée aussi hors de vos fichiers : `tests/unit/bao8-mots-outil.test.ts` l. 157-163 (BAO-8) ;
  la méthode d'exemple sert à `tests/integration/bao-16-tableau-de-bord.test.ts` (BAO-16, l. 566-606). *(Orchestrateur, moment A, D-274.)*

**Contrat (commit C1 de la coordination ; vous ne modifiez ni `procurement.ts` ni `finance.ts`)** : `paymentDateField?` (facture),
`ProcurementPieceRow.paidDate?`, `ProcurementFeedSource.date?` et `paidDate?`, `ProcurementFeedLine.paid?` et `paidUnknownCount?`,
`BudgetExtra` réexporté de `finance.ts` (qui accepte `paid`, `paidUnknownCount`, `explanation` par ligne). Facultatifs au commit C1 :
**vous les remplissez toujours** ; la coordination les rend obligatoires à votre moment C. Un besoin nouveau va en demande.
*(Orchestrateur, moment A, D-274.)*

**Attendu** (D-270, réponses 3 et 6 ; D-271, réponses 9 et 10, mot pour mot dans `docs/DECISIONS.md`) *(Orchestrateur, moment A, D-274.)*
1. **Date de paiement** : `paymentDateField` admis sur une facture seulement ; sur une commande ou un devis, problème « Date de
   paiement : seule une facture est payée. » au chemin `modules.procurement.pieces.N.paymentDateField` ; contrôlé comme `dateField`
   (l. 155) ; ajouté au schéma l. 37-47. *(Orchestrateur, moment A, D-274.)*
2. **Résumé et onglet** : `paidDate` lu comme `date` (`isIsoDate`, sinon `null`) ; mention « Payée le JJ/MM/AAAA » ; « Non payée » pour
   une facture d'un type qui désigne le champ sans l'avoir rempli ; rien pour un type qui ne le désigne pas. Montants et alertes du
   marché **inchangés** (une facture compte toujours dans le facturé du marché). *(Orchestrateur, moment A, D-274.)*
3. **Raccord** : chaque source porte `date` et, pour une facture, `paidDate` ; `paid` = somme des factures liées non annulées qui ont
   une date de paiement ; `paidUnknownCount` = factures liées non annulées d'un type qui ne désigne pas `paymentDateField`. Mots
   (réponse 10 : facturé ne vaut jamais payé), l. 59 :
   - `paidUnknownCount` = 0 : « facturé selon les pièces : 1 500 € (2 factures non annulées liées), dont payé : 1 000 € » ;
   - `paidUnknownCount` = nombre de factures : « …, dont payé : non connu » (inchangé) ;
   - entre les deux (**choix de la coordination**, prudent : jamais une facture dite payée sans date) : « …, dont payé : 1 000 € ;
     1 facture d'un type sans date de paiement ».
   `committed`, `actual` (facturé) et l'ordre des sources inchangés. *(Orchestrateur, moment A, D-274.)*
4. **`toBudgetExtra`** : par ligne `committed`, `actual`, `paid`, `paidUnknownCount`, `explanation` ; par source `itemId`, `kind`,
   `amount`, `date`, `paidDate`. Sans appel à `computeBudget` ni import de `src/core/finance/budget*.ts`. *(Orchestrateur, moment A, D-274.)*
5. **Exemple et Studio** (**choix de la coordination**) : un champ « Date de paiement » (`date_paiement`, `date`) sur le seul type
   « Facture » de l'exemple (l. 217) et `paymentDateField: 'date_paiement'` ; une méthode qui a déjà appliqué l'exemple n'est pas
   changée (dit au guide) ; dans `ProcurementStudioInsert.tsx`, un choix « Date de paiement » par type de facture du bloc
   (`fieldsOfType`, importé) ; rien dans `module-blocks.ts` ni `ModulesEditor.tsx`. *(Orchestrateur, moment A, D-274.)*
6. **Date de paiement à venir** (**choix de la coordination**, signalé) : comptée telle qu'elle est saisie ; le guide dit « Écrivez la
   date de paiement une fois la facture payée. ». *(Orchestrateur, moment A, D-274.)*
7. **Question 75** (votre question 1) : **réponse du propriétaire** (D-274, réponse 5) : « Écart sur la ligne seulement » — l'écart avec
   les pièces est montré sous la ligne du budget, sans alerte du projet ; il est construit par BAO-8 en 4c-3. Elle ne change rien à votre
   étape (rien n'est écrasé, aucun total du budget ne change, rien n'est montré dans l'onglet Budget avant 4c-3). *(Orchestrateur, moment A, D-274.)*

**Fichiers** *(Orchestrateur, moment A, D-274.)*
- Modifiables : `src/core/procurement/budget-feed.ts`, `config.ts`, `compute.ts`, `recommended.ts`,
  `src/renderer/features/procurement/ProcurementTab.tsx`, `ProcurementStudioInsert.tsx`, `tests/{unit,unit-web,integration}/bao10-*`,
  `tests/e2e/bao10-*.spec.ts`, cette fiche. *(Orchestrateur, moment A, D-274.)*
- **Guide 06 (R12)** : ajouts seuls dans votre section « ## Marchés et achats » (l. 759 et suivantes ; l. 699 à la tête `b379be875`), aucune ligne existante d'une
  autre section modifiée ; la sous-étape 4c-2 de BAO-8 ajoute en même temps dans « Par année et par nature » (l. 253) : la coordination
  fusionne. *(Orchestrateur, moment A, D-274.)*
- **Essais d'autres chantiers (R6)** : `tests/unit/bao8-mots-outil.test.ts` l. 157-163 (BAO-8) et
  `tests/integration/bao-16-tableau-de-bord.test.ts` (BAO-16) rougiront peut-être pour une raison voulue (phrase « dont payé », champ
  nouveau de l'exemple) : **vous ne les modifiez pas** ; listez au journal chaque attente rougie avec la sortie ; la coordination les
  aligne au moment C, annonce P-6 au journal de BAO-8 et de BAO-16. *(Orchestrateur, moment A, D-274.)*
- Jamais : `src/core/contracts/api/*.ts`, `src/core/finance/**`, `src/backend/modules/finance/**`, `access/service.ts`,
  `src/renderer/features/finance/**`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord (sortie gardée)** *(Orchestrateur, moment A, D-274.)*
- `bao10-config.test.ts` : `paymentDateField` sur une facture (admis), sur une commande et un devis (problème au bon chemin), vers un
  champ `text` (refusé), vers un champ absent (refusé). *(Orchestrateur, moment A, D-274.)*
- `bao10-raccord-budget.test.ts` (valeurs à la main) : commande 6 000 € du 2026-03-10, facture 2 000 € du 2026-12-20 payée le
  2027-01-10, facture 1 000 € sans date de paiement, même ligne → `committed` 6 000, `actual` 3 000, `paid` 2 000, `paidUnknownCount` 0,
  « … facturé selon les pièces : 3 000 € (2 factures non annulées liées), dont payé : 2 000 € » ; sans `paymentDateField` →
  `paid` 0, `paidUnknownCount` 2, « dont payé : non connu » ; types mêlés (« ; 1 facture d'un type sans date de paiement ») ; facture
  annulée payée (absente partout) ; date illisible (`null`) ; avoir de −200 € payé (gardé avec son signe) ; `toBudgetExtra` en `toEqual`
  exact ; chaîne sans `computeBudget` (qui réduit encore les sources, `budget.ts` l. 122, jusqu'à 4c-3) : `realByYear` sur les sources de
  `toBudgetExtra`, ligne 2026-2027, commandé 6 000 et payé 3 000 saisis → 2026 : commandé 6 000 ; 2027 : payé 2 000 ; année non
  connue : payé 1 000. *(Orchestrateur, moment A, D-274.)*
- `bao10-module.test.ts` : `procurement.summary` rend `paidDate` ; compte qui ne lit pas une facture : sa ligne absente (filtre existant),
  aucune date d'elle nulle part. Unit-web : mentions de l'onglet, choix du Studio sur une facture seulement. E2e `bao10-marches.spec.ts`
  prolongé. Inventaires de la méthode d'exemple rejoués ; un essai non attribué rougi : arrêt et demande. *(Orchestrateur, moment A, D-274.)*

**Mutations** : (m1) facture sans date de paiement dans `paid` ; (m2) `paymentDateField` admis sur une commande ; (m3) `paidDate` lue
dans `dateField` ; (m4) « dont payé : 0 € » au lieu de « non connu » ; (m5) facture annulée dans `paid` ; (m6) `toBudgetExtra` sans
`paidDate` ; (m7) `paidUnknownCount` compté sur les factures d'un type qui désigne le champ. Chacune tuée, sortie au journal.
*(Orchestrateur, moment A, D-274.)*

**Règles** : celles de « Règles de la session (communes aux chantiers de D-259) » ; un seul vitest à la fois ; ni tolérance ni
retentative ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ;
`check-overlaps --statique --chantier BAO-10` au début et à la fin. **Limite au guide et au journal** : en équipe, un poste d'une
version antérieure lit un bloc qui porte `paymentDateField` comme « configuration invalide » (schéma strict) : mêmes versions sur
tous les postes. *(Orchestrateur, moment A, D-274.)*

**Dépendances** : commit C1 ; rien d'autre. En même temps que 4c-2, les réserves du portefeuille et BAO-15 étape 4. Après vous :
BAO-8 4c-3. *(Orchestrateur, moment A, D-274.)*

## Demandes au coordinateur

1. **À BAO-8 (son étape 1) — paramètre `extra` de `computeBudget`** (retenue par la coordination au moment A) :
   `computeBudget(def, state, items, projectFields, extra?: { lines?: Record<lineId, { committed?: number; actual?: number;
   sources: { itemId: string }[] }> })`. Sans `extra`, résultat identique (essai `toEqual`). Forme commune à BAO-10
   seulement ; BAO-5 reste dans `outlook`, BAO-15 sur `items.create`.
2. **À AP (après le passage de BAO-8 sur `classes.ts` l. 52)** : classer comme « montants » les champs désignés par
   `modules.procurement` (montant initial, plafond, avenants, pièces). Sans accord : limite écrite.
3. **À l'orchestrateur** : une ligne pour `procurement.validateConfig` (document trop grand refusé) dans
   `tests/unit/contrats-bornes-sec-d7.test.ts`.
4. **À BAO-8 (constat de l'e2e de BAO-10, 2026-11-19)** : l'encart « Budget » du tableau de bord
   (`src/renderer/features/finance/BudgetCockpitCard.tsx`, `call('finance.budget', …)`) inscrit un refus
   `access_denial` « Lire le budget » au Journal quand un compte sans le groupe « Budget et charge » ouvre le tableau de
   bord d'un projet dont la méthode a un type de trait `cost` (même défaut que celui trouvé à D-257). Proposition :
   `callIfAllowed`, comme l'encart « Marchés et achats ». L'e2e `bao10-marches.spec.ts` le relève sans l'exiger (il
   n'exige l'absence de refus que pour `procurement.*` et tolère ce seul `finance.budget`) : à resserrer après correction.
5. **À l'orchestrateur (registre, intégration)** : la méthode d'exemple ajoute une vue liste `registre_marches`
   (« Registre des marchés ») : un nouvel onglet de vues n'apparaît que pour une méthode qui applique l'exemple ; aucune
   méthode fournie n'est modifiée.
6. **À l'orchestrateur (essai de BAO-11, étape 5 de BAO-10, 2026-11-20)** : `tests/unit/raid-rappels.test.ts` l. 144
   (« droit absent : groupe `modules` vide… ») fige les droits demandés par les aides à `['risks.register']` ; avec la seconde
   entrée de `MODULE_DEADLINES` il reçoit `['risks.register', 'procurement.summary']` et rougit (1 échec sur 18, sortie au
   journal). Les autres essais de ce fichier ne figent plus la longueur (M3 de BAO-11). Proposition : attendre
   `[...new Set(MODULE_DEADLINES.map((e) => e.needs))]`, ou seulement `toContain('risks.register')`. Fichier de BAO-11 : non
   touché.
7. **À la coordination (confirmation, étape 5)** : l'emploi du point d'extension demande deux ajouts dans
   `src/core/reminders/compute.ts`, fichier des rappels : une ligne d'import (`procurementNoticeDeadlines`, depuis
   `../procurement/reminders`) et l'entrée `{ needs: 'procurement.summary', helper: procurementNoticeDeadlines }` ajoutée **en
   prolongement de la ligne** `MODULE_DEADLINES` (la liste tient sur une ligne ; « Un module ajoute ici une ligne, rien
   d'autre », commentaire de BAO-11), comme AP-T15 D8. Aucun autre changement de ce fichier ni de `reminders-model.ts`,
   `ReminderCenter.tsx`, `data.ts`, `work.ts`, `module-deadlines.ts` : c'est ainsi que j'ai lu « sans passage propre ». Si la
   coordination l'entend autrement, retirer ces deux ajouts suffit (l'aide reste dans `src/core/procurement/reminders.ts`).
8. **À BAO-16 (réponse à BAO-16-R3)** : `procurementCockpitFigures(summary)` (`src/core/procurement/screen.ts`, exportée par
   `src/core/procurement/index.ts`) rend `{ openContracts, consumed, invoiced, currency, alerts, alertCount, tone }`, la règle
   même de l'encart (qui l'emploie désormais). Entrée : la réponse de `procurement.summary` déjà filtrée sous les droits
   (`contracts`, `alerts`, `currency`). L'encart n'affiche que les 4 premières alertes (`MAX_ALERTS`, constante de l'écran) :
   l'export peut toutes les prendre ou couper au même nombre, au choix de BAO-16.

## Demandes reçues

Recopiées par la coordination (P-9) le 2026-11-20. *(Orchestrateur, moment A, D-265, après relecture.)*

- **BAO-16-R3 (de BAO-16, relance D-264/D-265)** — « Marchés et achats » entre dans l'export du tableau de bord à l'**étape E4 de
  BAO-16** (lecture `procurement.summary` sous les droits). Demande à BAO-10 : rendre lisibles par une aide du noyau
  (`src/core/procurement/**`, par exemple `screen.ts`) les chiffres que l'encart calcule à l'écran, s'il en calcule. Source :
  `docs/chantiers/BAO-16-EXPORTS-IMPRESSION.md`, « Demandes au coordinateur ».
  - **Faite le 2026-11-20** (BAO-10) : `procurementCockpitFigures` dans `src/core/procurement/screen.ts` ; voir Demande 8.

- **BAO-8-D15 (de BAO-8, étape 4, D-269 et D-270)** — **dates des pièces dans le raccord au budget**, pour que le réel par année
  du budget vienne des dates des commandes et des **paiements** (D-269, réponse 11 ; D-270, réponses 3, 4 et 6 : une facture compte
  dans le payé de l'année de sa date de paiement ; sans date de paiement, elle reste dans le commandé). Dans les fichiers de BAO-10
  seulement : (1) un champ facultatif `paymentDateField` (champ `date`, « date de paiement ») sur le type de **facture**
  (`ProcurementPieceTypeConfig`, `src/core/contracts/api/procurement.ts` l. 63-80), contrôlé comme `dateField`, lu dans le résumé
  (`ProcurementPieceRow.paidDate`, à côté de `date` l. 191) et montré dans l'onglet ; (2) `ProcurementFeedSource` (l. 253) reçoit
  `date` et `paidDate` (`null` : pas encore payée), remplis par `procurementBudgetFeed` (`src/core/procurement/budget-feed.ts` l. 34) ;
  (3) `toBudgetExtra` (l. 69-73) transmet `kind`, `amount`, `date` et `paidDate`, et la copie de `BudgetExtra` (l. 284) suit la forme
  de BAO-8. Totaux et explications du raccord inchangés ; essais `tests/unit/bao10-raccord-budget.test.ts` et
  `tests/unit/bao10-config.test.ts` complétés. Le branchement dans la lecture du budget n'est pas demandé ici (CH-179, après
  `COORD-FUITES-D268`). Source : `docs/chantiers/BAO-8-BUDGET-COMPLET.md`, « Étape 4 » et « Demandes au coordinateur ». *(Orchestrateur, moment A, D-269 et D-270.)*

## Questions au propriétaire

1. **Commandes et factures liées à une ligne budgétaire qui a déjà un montant saisi.** Proposition prudente appliquée en
   attendant : les pièces liées sont montrées **à côté** de la ligne (engagé et réalisé selon les pièces) ; la valeur
   saisie n'est **jamais remplacée** et une alerte « écart entre le montant saisi et les pièces liées » est montrée.
   Rien n'est écrasé ; les totaux du budget restent ceux des montants saisis.
2. **Fournisseurs communs à tous les projets ?** Proposition prudente appliquée en attendant : un type « Fournisseur »
   dans chaque projet (aucune table, aucun annuaire partagé). Un annuaire commun demanderait une table, sa réplication,
   ses droits et l'export anonymisé : chantier à part, sur votre accord.
3. **Un marché qui sert plusieurs projets (accord-cadre partagé) ?** Proposition prudente appliquée en attendant : un
   marché appartient à un projet ; un autre projet le cite par un lien ordinaire, sans cumul des commandes entre projets.
   Une vue des marchés au portefeuille serait un chantier suivant.
4. **Horizon du préavis dans le centre « Rappels » (étape 5).** Proposition appliquée en attendant : la ligne « Préavis du
   marché » suit la règle commune du centre (limite passée, ou aujourd'hui et les 3 jours de travail suivants, `SOON_DAYS`),
   comme les revues de risques. L'horizon `noticeHorizonDays` de la méthode (jours du calendrier) ne règle que l'alerte de
   l'onglet et de l'encart. Autre choix possible, sur votre accord : faire entrer le préavis dans les rappels dès l'horizon
   de la méthode (un préavis de trois mois se prépare plus de trois jours avant) ; il demanderait de régler le centre par
   module, donc l'accord de BAO-11.

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
- 2026-11-19 — **étape 1 atteinte** (contrat et calcul pur), poussée seule sur `claude/bao-10-marches-achats`.
  - UC : UC-18 (marchés, avenants, pièces d'achat, fournisseurs ; aucun seuil imposé, R-06, R-12).
  - Fichiers attribués créés : `src/core/contracts/api/procurement.ts` (types du bloc, du calcul, du raccord ; paramètres
    des trois méthodes, non encore branchés), `src/core/procurement/{index,config,compute,budget-feed,recommended}.ts`,
    `tests/unit/bao10-{config,calcul,alertes,raccord-budget,exemple}.test.ts`.
  - Fichier partagé (ajout seul) : `docs/guide/06-risques-budget.md`, section « ## Marchés et achats » ajoutée après
    « ## Au tableau de bord » (dernière section du fichier sur ma base ; à placer avant « Analyses du projet » de BAO-22 à
    l'intégration).
  - Choix de forme (fiche : « choisis la forme la plus simple et dis-la ») : **un type de pièce = une nature** (`kind`
    fixe : `quote`, `order`, `invoice`), pas de `kindField`. Liens entre pièces : `quoteField` (commande → devis suivi) et
    `orderField` (facture → commande facturée), facultatifs. « Consommé » d'un marché = le plus grand du commandé et du
    facturé ; sans plafond saisi, le montant actuel sert de plafond (dit dans l'explication). Sans `noticeHorizonDays`,
    seule une date limite de préavis **passée** donne une alerte (aucun horizon inventé). Seuils : une alerte par marché,
    le plus haut seuil atteint, sur le montant actuel (sinon initial). Un type ne joue qu'un rôle dans le bloc (refus d'un
    type désigné deux fois).
  - Copie locale assumée de `num` et `fieldIn` (trois lignes chacune, privées dans `finance/budget.ts`, tenu par BAO-8) dans
    `src/core/procurement/compute.ts` ; `roundAmount`, `formatAmount`, `plural`, `findType/findWorkflow/findState`,
    `addDays/dayNumber/isIsoDate` importés. `config.ts` et `recommended.ts` lisent `validateFinanceConfig` (lecture seule)
    pour connaître les types de ligne budgétaire ; `budget-feed.ts` n'importe du module finance que `roundAmount`.
  - Contrat du raccord : `procurementBudgetFeed(def, state, items)` → `{ configured, lines: { lineId, committed, actual,
    sources: { itemId, ref, kind, amount }[], explanation }[], unattached }` et `toBudgetExtra(feed)` → forme `extra` de
    la Demande 1 (`{ lines: Record<lineId, { committed, actual, sources: { itemId }[] }> }`). Aucun appel à
    `computeBudget` (essai par espion).
  - Vérifications : rouge d'abord (index vidé : `Test Files 5 failed (5)`, sortie gardée), puis
    `npx vitest run tests/unit/bao10-` → **5 fichiers, 34 essais réussis, 0 échoué, 0 ignoré** ; `npm run typecheck` :
    sans erreur ; `npm run lint:boundaries` : conformes.
  - Mutations tuées (5) : avenant annulé compté (2 essais rouges) ; seuil `>=` → `>` (1) ; devis comptés dans le raccord
    (1, après retrait d'un double contrôle qui la masquait) ; contrôle `refType` retiré (1) ; préavis ajouté au lieu de
    retranché (3).
  - Limites : rien n'est branché (ni module, ni écran) ; le raccord au budget reste un contrat (étape 4 après BAO-8).
- 2026-11-19 — **étape 2 atteinte** (module en lecture), poussée seule.
  - UC : UC-18 (lecture des marchés et achats), UC-08 (lectures filtrées selon les droits, modèle `finance.budget`).
  - Fichiers attribués créés : `src/backend/modules/procurement/{index,service}.ts` (aucune migration — liste vide —,
    ni réplication, ni portée de table) ; `src/core/procurement/filter.ts` (`procurementSummaryIds`,
    `reduceProcurementSummary`, purs) ; `tests/integration/bao10-{module,droits}.test.ts`. `today` du résumé :
    `toIsoDate(new Date(this.s.now()))`, comme `meetings/service.ts` ; aucun calendrier lu côté serveur.
  - Fichiers partagés (ajouts seuls, à fusionner par l'orchestrateur) :
    - `src/core/contracts/api/index.ts` : une ligne d'import ; `procurement: procurementParams` dans `API_MODULE_PARAMS` ;
      **prolongement de trois lignes existantes** (comme AP-T15 D8) : `ApiSpec` (`& ProcurementApi`), export des
      paramètres (`procurementParams`) et des types (`ProcurementApi`), ajoutés en fin de ligne.
    - `src/backend/modules/registry.ts` : import et `procurementModule` juste après `financeModule`.
    - `src/core/access/catalog.ts` : bloc commenté « Chantier BAO-10 » de trois lectures (groupe `finance`), après
      `finance.setCapacity` (à placer après les blocs de BAO-8 et BAO-24 à l'intégration).
    - `docs/guide/06-risques-budget.md` : suite de la section « Marchés et achats » (droits, limites).
  - Passage borné `src/backend/modules/access/service.ts` : `'procurement.summary'` dans `MODULE_VIEWS` (après
    `finance.workload`), un `case 'procurement.summary'` après `case 'finance.workload'` (`itemReader` sur tous les
    identifiants désignés : marchés, avenants, pièces, fournisseurs, liens et alertes ; réduction par
    `reduceProcurementSummary` du noyau), deux lignes d'import. Rien d'autre.
  - Vérifications : `npx vitest run tests/integration/bao10-module.test.ts` (2 réussis) et
    `tests/integration/bao10-droits.test.ts` (1 réussi) ; unitaires `tests/unit/bao10-` (34 réussis) ;
    `npm run typecheck` sans erreur ; `npm run lint:boundaries` conformes.
  - Rouge et mutations tuées (5) : `procurement.summary` retiré de `MODULE_VIEWS` (droits rouge, sortie gardée) ;
    fournisseur illisible non retiré ; alertes non filtrées ; `previousId` (devis illisible) non retiré ; service sans objets
    (module rouge).
  - Essais de garde lancés, **inchangés et verts** : `f3b-garde-inventaire`, `migrations-frozen`, `connectors-portees`,
    `sync-dossier-recuperation` (lit `recovery-fields`), `presets-sans-assistant`, `acces-fuites-balayage-complet`,
    `access`, `contrats-bornes-sec-d7`, `providers-admin-context` → 9 fichiers, **274 réussis, 1 ignoré (préexistant), 0
    échoué**. Puis les essais qui balaient le catalogue ou l'API (`recovery-fields-inventory`, `access-review-r3`,
    `t12-sans-methode-cachee`, `ap-t15-donnees-ia`, `ap-t15-relance1`, `cal-workcal-droits`, `acces-lecture-seule-regle`,
    `access-reach`, `collab-doc-contrats`, `t11-balayage`, `t10-sans-methode-ecriture`, `contrat-k14`,
    `b3-reprise-droits`, `stu-starter`, `tl1b-notification`, `sm13-consommateurs`, `res-pers-personnes`,
    `res-pers2-suite`) → 18 fichiers, **267 réussis, 0 échoué**. Aucune écriture ajoutée : aucune entrée de
    `recovery-fields.ts`, aucune migration, aucune table.
  - Limites écrites (guide et ici) : montants d'un marché lisible = ceux du projet entier pour un lecteur partiel (comme le
    budget, en attente de D9) ; montants des marchés et pièces non classés « montants » pour l'IA tant que la Demande 2
    n'est pas accordée ; `ADMIN_MODULE_BLOCKS` non touché (l'assistant d'administration ne connaît pas le bloc) ; nom
    d'un fournisseur (titre) et courriel ou téléphone saisis en texte restent en clair dans l'export anonymisé.
- 2026-11-19 — **étape 3 atteinte** (écran), poussée seule.
  - UC : UC-18 (onglet, réglage guidé, exemple), UC-15 (encart du tableau de bord, échéance de fin dans les rappels
    existants, en lecture), UC-08 (lecture par `callIfAllowed`, aucun refus inscrit).
  - Fichiers attribués créés : `src/renderer/features/procurement/{index.tsx,ProcurementTab.tsx,ProcurementCockpitCard.tsx,
    ProcurementStudioInsert.tsx,procurement.css}` ; `tests/e2e/bao10-marches.spec.ts` (deux parcours). Modifié :
    `src/core/procurement/recommended.ts` (vue liste « Registre des marchés » ajoutée à l'exemple, sans remplacer une vue
    de même clé ; essai d'exemple complété).
  - Fichier partagé (ajout seul) : `src/renderer/features/registry.ts`, import et `procurementFeature` juste après
    `financeFeature` ; `docs/guide/06-risques-budget.md` (écran, registre, rappels et piège « Soldé », Studio).
  - Onglet : groupe `pilotage`, ordre 34 ; encart ordre 34 ; `isAvailable` = bloc `modules.procurement` présent. Lecture
    `procurement.summary` et `workcal.get` par `callIfAllowed`. « dans N jours de travail » par `reminderWork`, calendrier
    `calendarFor(assigneeOf(...), calendarsForProject(workcal, projet))` (même résolution que le centre « Rappels ») ;
    jours non lus : jours du calendrier, dits. Création d'un avenant ou d'une pièce : `ctx.createItem(type, { fields: {
    <référence>: id } })`, fiche existante. Studio : emplacement `studioInserts` (`target: 'types'`, ordre 40) ; brouillon
    complet validé par `validateMethodDefinition` avant `apply` ; `setModuleBlock` et `fieldsOfType` importés ; aucun
    passage sur `module-blocks.ts` ni `ModulesEditor.tsx`.
  - Vérifications : `node scripts/build.mjs` ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao10-marches.spec.ts tests/e2e/finance.spec.ts tests/e2e/a4-rappels.spec.ts tests/e2e/studio-2.spec.ts
    tests/e2e/tranche1.spec.ts` → **16 réussis, 0 échoué, 0 ignoré** (dont les 2 parcours BAO-10). Premier passage rouge
    gardé (sélecteur, refus `finance.budget` relevé → Demande 4 ; navigation après clôture), puis vert. `npm run
    typecheck` sans erreur ; `npm run lint:boundaries` conformes ; `npx vitest run tests/unit/bao10- tests/integration/bao10-`
    → 7 fichiers, 37 réussis.
  - Mutations tuées (3, e2e après reconstruction) : boutons de création sans `projectWritable` (projet clos rouge) ;
    création sans référence préremplie (rouge) ; `call` direct au lieu de `callIfAllowed` (compte sans droit rouge).
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-10` : avant le premier changement et à la fin,
    **aucun chevauchement** ; deux signes « à examiner » préexistants (UC-08 et UC-18 partagés sans découpage au
    registre), hors de ma main (le registre est tenu par l'orchestrateur).
  - Limites : préavis absent du centre « Rappels » (étape 5, après BAO-11 étape 4) ; raccord au budget non branché
    (étape 4, après BAO-8) ; le réglage guidé ne couvre que le premier type de marché et les réglages d'alerte (avenants,
    pièces, fournisseurs : bloc brut dans « Autres blocs conservés tels quels ») ; encart « Budget » de finance qui inscrit
    un refus (Demande 4) ; le Studio du navigateur ne vérifie pas le bloc par le module serveur (la publication le fait).
- 2026-11-19 — **Relance 1** (corrections de la relecture adverse indépendante). Étapes 4 et 5 toujours non commencées.
  - Poste : `node_modules` absent du conteneur au départ ; `npm ci --ignore-scripts` exécuté avant les vérifications (le
    premier `npm run typecheck` avait échoué sur « type definition file for 'node' », sans rapport avec le code).
  - Fichiers : nouveau `src/core/procurement/screen.ts` (aides pures, exportées par `index.ts`) ; essai nouveau
    `tests/unit/bao10-relance1.test.ts` (7 essais). Aucun fichier hors attribution.
  1. **Fait.** `piecesWithoutReadableContract` écarte les pièces annulées (`screen.ts:10-12`) ; l'onglet l'emploie
     (`ProcurementTab.tsx:219`) et titre « Pièces sans marché lisible » (`ProcurementTab.tsx:269`). `filter.ts` non modifié :
     le lien vide d'un marché illisible y est déjà remis à `null` (l. 44), c'est l'écran qui le dit.
  2. **Fait.** `attemptProcurementDraft` valide la définition puis le bloc (`validateProcurementConfig(bloc, brouillon)`)
     (`screen.ts:28-37`), employé par `ProcurementStudioInsert.tsx` (`commit`) ; 150 % est refusé avant le brouillon
     (essai). Ratio affiché par `percentText` (`screen.ts:23-25`, `0.07` → « 7 ») aux deux champs (l. 109 et 130).
  3. **Fait.** `openContractsTotal` arrondit par `roundAmount` (`screen.ts:16-18`), employé par `ProcurementCockpitCard.tsx`
     (`sum`).
  4. **Fait.** L'espion sur l'espace de noms est conservé tel quel ; ajout d'une garde des imports de `budget-feed.ts`
     (commentaires retirés, seul import « finance » admis : `../finance/format`, aucun `computeBudget`) :
     `bao10-relance1.test.ts`, bloc « point 4 ».
  5. **Fait.** `compute.ts:388` : `current ?? initial` remplacé par `current` (équivalent : `current` n'est nul que si
     `initial` l'est aussi) ; pas d'essai rouge possible, comportement inchangé, les essais de calcul restent verts.
     `config.ts:127-132` : un rôle `start` ou `due` qui n'est pas une date est signalé sous `…contracts.N.roles.start` ou
     `…roles.due`, message « Début (rôle « début » du type) » / « Fin (rôle « échéance » du type) » (essai).
  6. **Fait, avec une limite.** `ProcurementTab.tsx` : `permissionFor('items.create', projet)` lu par `useQuery`, jamais
     par un appel « pour voir » ; les boutons (toolbar et marchés) exigent `yes`. Un droit « selon le type » (`partial`)
     vaut refus : aucun bouton (limite de `permissionFor`, `permissions.ts` l. 15). Le droit par type n'est donc pas
     distingué. Pas d'essai unitaire (écran) ; l'e2e existant passe.
  - Rouge d'abord : `npx vitest run tests/unit/bao10-relance1.test.ts` avant le code → `Test Files 1 failed (1)`,
    `Tests 7 failed (7)` (sortie gardée dans le scratchpad de la session). Puis vert.
  - Mutations tuées (2) : import de `computeBudget` dans `budget-feed.ts` (1 rouge) ; somme sans `roundAmount` (1 rouge).
  - Commandes (décomptes recopiés) : `npm run typecheck` au départ (après `npm ci`) et à la fin : sans erreur ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-10` : « aucun chevauchement trouvé » (début et fin) ;
    `npx vitest run tests/unit/bao10-` → 6 fichiers, 41 réussis ; `npx vitest run tests/unit/bao10- tests/integration/bao10-`
    → `Test Files 8 passed (8)`, `Tests 44 passed (44)` ; `npm run lint:boundaries` : conformes ;
    `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao10-marches.spec.ts`
    → `2 passed`.
  - Non lancés : e2e des autres fichiers ; essais du lecteur OneNote (échecs connus, non touchés).

- 2026-11-20 — **Étape 5 et demande reçue BAO-16-R3** (relance D-264/D-265, vague 2, moment A), poussées sur
  `claude/bao-10-marches-achats` (base `claude/scr-integration` `a992ee74`). Étape 4 non commencée (attend BAO-8).
  - UC : UC-15 (préavis dans le centre « Rappels » et la notification du bureau ; chiffres de l'encart), UC-18, UC-08 (sans
    `procurement.summary` dans le projet : ni ligne ni nombre).
  - Fichiers attribués : nouveau `src/core/procurement/reminders.ts` (`procurementNoticeDeadlines`, `noticeReminderTitle`) ;
    `src/core/procurement/screen.ts` (`procurementCockpitFigures`) ; `src/core/procurement/index.ts` (export) ;
    `src/renderer/features/procurement/ProcurementCockpitCard.tsx` (lit l'aide, rendu inchangé) ; nouveaux
    `tests/unit/bao10-rappels.test.ts` (7 essais), `tests/unit/bao10-encart.test.ts` (3 essais) ;
    `tests/e2e/bao10-marches.spec.ts` (préavis dans « Échéances des modules », absent pour le compte sans droit ; nombre de
    marchés ouverts de l'encart passé à 2 par le marché ajouté). Fichiers partagés, ajouts seuls : `src/core/reminders/compute.ts`
    (import et entrée de `MODULE_DEADLINES` en prolongement de ligne, Demande 7) ; `docs/guide/06-risques-budget.md`
    (paragraphe « Préavis dans les rappels » de ma section, phrase « pas encore une ligne des rappels » retirée).
  - Règle : date limite de préavis lue dans `computeProcurement` (aucun second calcul) ; marché ouvert ; limite passée, ou
    `work.after` (sinon jours du calendrier) ≤ `SOON_DAYS`, `reminderWork` avec le calendrier des rappels et `assigneeOf`, comme
    `riskReviewDeadlines` ; import de `work.ts` et `module-deadlines.ts` seulement (aucun cycle). Horizon : question 4.
  - Rouge d'abord : `npx vitest run tests/unit/bao10-rappels.test.ts tests/unit/bao10-encart.test.ts` avant le code →
    `Test Files 2 failed (2)`, `Tests 9 failed | 1 passed (10)` (le cas « projet en copie » passait déjà) ; sortie gardée dans
    le scratchpad de la session. Puis `Tests 10 passed (10)`.
  - Mutations tuées (7) : entrée retirée de `MODULE_DEADLINES` (unitaires 3 rouges ; **e2e reconstruit rouge** :
    « Échéances des modules (1) » introuvable, `1 failed`) ; `> SOON_DAYS` → `>=` (4) ; contrôle `c.open` retiré (3) ; horizon
    ignoré (4) ; ton « danger » jamais rendu (2) ; alertes non triées (1).
  - Commandes (décomptes recopiés) : `npm run typecheck` sans erreur ; `npm run lint:boundaries` conformes ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-10` → « aucun chevauchement trouvé » ;
    vitest de `tests/unit/bao10-`, `tests/integration/bao10-`, essais des rappels (`a4-rappels*`, `bao12-plan-rappels`,
    `raid-rappels*`, `reminder`, `t7-rappels-cases-calcul`, unit-web `a4-rappels*`, `cal-rappels*`, `raid-rappels*`,
    `t4-rappels-chargement`, `t7-rappels*`, `raid-rappels-droits`), gardes `onglets-projet-garde`, `t4-sans-effet`,
    `t5-sans-effet`, `f1a-sans-migration`, `f3-ecrans` → `Test Files 1 failed | 32 passed (33)`, `Tests 1 failed | 280 passed
    (281)` : l'échec est `raid-rappels.test.ts` l. 144 (liste des droits figée, Demande 6). `node scripts/build.mjs` puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao10-marches.spec.ts tests/e2e/raid-rappels.spec.ts
    tests/e2e/a4-rappels.spec.ts tests/e2e/finance.spec.ts` → `11 passed` ; puis `tests/e2e/rappels.spec.ts
    tests/e2e/cal-rappels-jours.spec.ts tests/e2e/t7-rappels-cases.spec.ts tests/e2e/tl1b-rappels-cartes.spec.ts` → `17 passed`.
  - Limites : un marché dont la fin est déjà proche ou passée n'a pas de ligne de préavis en plus (règle du point d'extension) ;
    horizon commun de 3 jours de travail (question 4) ; pas d'essai unit-web propre de l'encart (rendu inchangé, couvert par
    l'e2e) ; `raid-rappels.test.ts` rouge tant que la Demande 6 n'est pas traitée.

- 2026-11-23 — **annonce P-6 (D-269 et D-270, moment A, ORCH)** : BAO-8 (étape 4, sous-étape 4c) lira dans le paramètre `extra`
  de `computeBudget` la date des commandes et la date de paiement des factures ; demande BAO-8-D15 (d'abord numérotée D11, renumérotée :
  D11 à D14 sont des demandes de la relance 1 de l'étape 3 de BAO-8) recopiée dans « Demandes reçues » (P-9). Aucun fichier de BAO-10
  n'est modifié par BAO-8 ; la question 1 de cette fiche (pièces à côté de la saisie) reste ouverte. *(Orchestrateur, moment A, D-269 et D-270.)*

### 2026-11-27 — annonce de la coordination (P-6, D-274, budget)

- **Commit C1 sur votre contrat** (`src/core/contracts/api/procurement.ts`) : `paymentDateField?`, `ProcurementPieceRow.paidDate?`,
  `ProcurementFeedSource.date?` et `paidDate?`, `ProcurementFeedLine.paid?` et `paidUnknownCount?` ; la copie de `BudgetExtra` devient un
  réexport de `finance.ts` (CH-12). Journal des contrats, § 8, même date. *(Orchestrateur, moment A, D-274.)*
- **Après votre étape 4** : BAO-8, sous-étape 4c-3 (CH-179), lira `procurementBudgetFeed` et `toBudgetExtra` sans les modifier. *(Orchestrateur, moment A, D-274.)*
- **CH-254** : les attentes rougies de `tests/unit/bao8-mots-outil.test.ts` et de `tests/integration/bao-16-tableau-de-bord.test.ts` sont
  alignées par la coordination à votre moment C, jamais par vous. *(Orchestrateur, moment A, D-274.)*

### 2026-11-27 — étape 4 faite sur la branche (date de paiement et pièces datées au raccord ; à relire et à intégrer)

- **Départ et machine (vérifié)** : branche `claude/bao-10-marches-achats` à la tête `8fc894b` de `claude/orch-sauvegarde` (C1
  `75ca44c` contenu). `node_modules`, Electron (`node_modules/electron/dist`), `build/one`, `build/access` et Bubblewrap
  (`/usr/bin/bwrap`) présents. Clone superficiel : `git fetch --deepen=2000 origin claude/orch-sauvegarde`, puis `990da057` lisible
  (`git cat-file -t` → `commit`). `check-overlaps --statique --chantier BAO-10` au début et à la fin : « aucun chevauchement trouvé ».
- **UC** : UC-18 (date de paiement, raccord daté), UC-08 (lecture filtrée inchangée : aucun droit, aucun rôle, aucun filtre changé).
- **Fait, point par point (section « Étape 4, lancement »)** :
  1. `paymentDateField` au schéma strict des pièces (`config.ts`) ; sur une commande ou un devis : « Date de paiement : seule une
     facture est payée. » au chemin `modules.procurement.pieces.N.paymentDateField` ; sur une facture, contrôlé comme `dateField`
     (champ `date`, rôle « Date de paiement »).
  2. `ProcurementPieceRow.paidDate` toujours rempli (`compute.ts`) : facture d'un type qui désigne le champ, valeur `isIsoDate`,
     sinon `null` ; `null` pour une commande ou un devis. Montants et alertes du marché inchangés. Onglet : colonne « Remarque » du
     tableau des pièces d'un marché, « Payée le JJ/MM/AAAA » ou « Non payée » ; rien pour un type qui ne désigne pas le champ (jointe
     par « · » à « Sans commande liée » s'il y a lieu). Aide pure `payableInvoiceTypes(def)` et `paymentMention(row, types)` dans
     `src/core/procurement/screen.ts` (fichier attribué `src/core/procurement/**`, non cité dans la liste de l'étape 4 : **proposition**,
     pour garder l'écran sans règle) ; `ContractCard` exporté pour l'essai unit-web (rendu statique).
  3. `procurementBudgetFeed` : chaque source porte `date` (`dateField`) et `paidDate` (facture seulement) ; `paid` = factures liées
     non annulées qui ont une date de paiement ; `paidUnknownCount` = factures liées non annulées d'un type sans `paymentDateField`.
     Mots : « dont payé : 2 000 € » ; « dont payé : non connu » (toutes inconnues) ; « dont payé : 2 000 € ; 1 facture d’un type sans
     date de paiement » (mêlées). `committed`, `actual` et l'ordre des sources inchangés. **Cas rare non écrit, proposition** : une
     ligne liée à des commandes seulement (aucune facture) dit « dont payé : 0 € » (les deux règles s'appliquent à 0 ; j'ai suivi la
     première, rien n'est dit payé ; essai « ligne sans facture »).
  4. `toBudgetExtra` : par ligne `committed`, `actual`, `paid`, `paidUnknownCount`, `explanation` ; par source `itemId`, `kind`,
     `amount`, `date`, `paidDate` (la référence `ref` n'est pas transmise). Aucun import de `src/core/finance/budget*.ts` dans le code
     (seul l'essai importe `realByYear` pour la chaîne).
  5. Exemple : champ « Date de paiement » (`date_paiement`, `date`, après « Date ») sur le seul type « Facture » ; bloc :
     `paymentDateField: 'date_paiement'` sur la facture. Méthode qui a déjà appliqué l'exemple : inchangée (essai `toEqual`). Studio :
     `PaymentDateChoices` dans `ProcurementStudioInsert.tsx`, une liste « Date de paiement : <type> » (champs `date`, `fieldsOfType`) par
     type de facture du bloc ; rien dans `module-blocks.ts` ni `ModulesEditor.tsx`.
  6. Date à venir comptée telle quelle ; guide : « Écrivez la date de paiement une fois la facture payée. »
  7. Réponse 5 de D-274 : rien dans l'onglet Budget ; aucun total du budget, aucune valeur saisie touchés.
- **Fichiers modifiés** : `src/core/procurement/{config,compute,budget-feed,recommended,screen}.ts`,
  `src/renderer/features/procurement/{ProcurementTab,ProcurementStudioInsert}.tsx`, `tests/unit/bao10-{config,exemple,raccord-budget}.test.ts`,
  `tests/integration/bao10-module.test.ts`, `tests/unit-web/bao10-paiement.test.ts` (nouveau), `tests/e2e/bao10-marches.spec.ts`,
  `docs/guide/06-risques-budget.md` (ajouts dans « ## Marchés et achats » seulement : paragraphe « Date de paiement des factures »,
  phrases ajoutées au paragraphe « Raccord au budget (à venir) », une limite « mêmes versions sur tous les postes »), cette fiche.
  Ni contrat (`procurement.ts`, `finance.ts`), ni fichier de BAO-8, ni `access/service.ts`, ni `.github/`.
- **Rouge d'abord** : `npx vitest run tests/unit/bao10-config.test.ts tests/unit/bao10-exemple.test.ts tests/unit/bao10-raccord-budget.test.ts
  tests/unit-web/bao10-paiement.test.ts tests/integration/bao10-module.test.ts` avant le code → `Test Files 5 failed (5)`, `Tests 19 failed |
  20 passed (39)` (sortie gardée dans le scratchpad de la session). Puis, après le code (et l'essai « ligne sans facture » ajouté) :
  `Test Files 5 passed (5)`, `Tests 40 passed (40)`.
- **Mutations (toutes tuées ; essais visés entre parenthèses)** : (m1) facture sans date dans `paid` → `Tests 9 failed | 4 passed (13)`
  (raccord) ; (m2) `paymentDateField` admis sur une commande → `1 failed | 12 passed (13)` (config) ; (m3) `paidDate` lue dans `dateField`
  dans `compute.ts` → `2 failed | 5 passed (7)` (module et unit-web), et dans `budget-feed.ts` → `4 failed | 9 passed (13)` ; (m4) « dont
  payé : 0 € » au lieu de « non connu » → `1 failed | 12 passed (13)` ; (m5) facture annulée gardée (sources, facturé, payé) → `1 failed |
  12 passed (13)` ; (m6) `toBudgetExtra` sans `paidDate` → `3 failed | 10 passed (13)` ; (m7) `paidUnknownCount` compté sur toute facture
  → `8 failed | 5 passed (13)`. Chaque fichier restauré après sa mutation (essais verts ensuite).
- **Commandes (résultats recopiés)** : `npm run typecheck` sans erreur ; `npm run lint:boundaries` → « Frontières d’architecture :
  conformes. » ; `npx vitest run tests/unit/bao10- tests/integration/bao10- tests/unit-web/bao10-` → `Test Files 11 passed (11)`,
  `Tests 72 passed (72)` ; `npx vitest run tests/unit/cal-mots-depart.test.ts tests/unit/bao26-nivellement.test.ts
  tests/unit-web/ui-sombre-clair-identique.test.ts tests/unit/onglets-projet-garde.test.ts` → `Tests 119 passed (119)` ;
  `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao10-marches.spec.ts tests/e2e/finance.spec.ts`
  → `4 passed` ; `… tests/e2e/bao-16-tableau-de-bord.spec.ts` → `2 passed`.
- **Inventaires rejoués (essais d'autres chantiers qui lisent l'exemple ou le raccord)** : `npx vitest run tests/unit/bao-16-meteo-marches.test.ts
  tests/unit/raid-rappels.test.ts tests/unit/bao8-mots-outil.test.ts tests/unit/bao-16-disposition.test.ts tests/unit/dashboard.test.ts
  tests/integration/bao-16-tableau-de-bord.test.ts tests/unit-web/bao-16-disposition.test.ts` → `Test Files 1 failed | 6 passed (7)`,
  `Tests 1 failed | 157 passed (158)`. **Rougi pour une raison voulue (CH-254), non modifié** :
  `tests/unit/bao8-mots-outil.test.ts` l. 163, « partie 11 — raccord des pièces » : attendu `/facturé selon les pièces : 1\s500 € \(2 factures
  non annulées liées\), dont payé : non connu/`, reçu « … facturé selon les pièces : 1 500 € (2 factures non annulées liées), dont payé : 0 € ;
  champ lu : « Montant ». … » (l'exemple désigne désormais la date de paiement ; aucune facture de l'essai n'en a une). L'attente l. 164
  (`not.toMatch(/… payé : \d/)`) rougira aussi après alignement de la l. 163 si elle reste. `tests/integration/bao-16-tableau-de-bord.test.ts`
  passe (champ nouveau sans effet sur ses attentes).
- **Limites** : en équipe, un poste d'une version antérieure lit un bloc qui porte `paymentDateField` comme « configuration invalide »
  (schéma strict) : mêmes versions sur tous les postes (dit au guide). Les champs du contrat restent facultatifs jusqu'au moment C (je les
  remplis toujours). Aucun branchement dans le budget (BAO-8, 4c-3). L'e2e prolongé n'a pas été joué rouge avant le code (le rouge est
  porté par les essais unitaires, d'intégration et unit-web). (m5) mute l'exclusion entière de la facture annulée, pas le seul `paid`.

## Bilan de session (2026-11-19)

- **Étapes livrées et poussées seules** : 1 (contrat et calcul pur), 2 (module en lecture), 3 (écran). Étapes 4 et 5 non
  commencées : elles attendent l'accord écrit de la coordination (BAO-8 intégré ; point d'extension de BAO-11 étape 4).
- **UC couverts (partiellement, sur la branche)** : UC-18, UC-15 (encart, échéance de fin dans les rappels existants),
  UC-08 (lectures filtrées). L'intégration sur le produit assemblé reste à faire par l'orchestrateur.
- **Décisions ouvertes** : questions au propriétaire 1 à 3 (inchangées, propositions prudentes appliquées) ; Demandes 1 à 5.
  Choix de forme à confirmer par la coordination : un type de pièce = une nature ; consommé = max(commandé, facturé) ;
  plafond par défaut = montant actuel ; sans horizon, alerte de préavis seulement une fois passée.
- 2026-11-20 — **Demande reçue** recopiée par la coordination (P-9, relances D-264/D-265) : section « Demandes reçues ». *(Orchestrateur, moment A, D-265, après relecture.)*

- 2026-11-24 — **annonce P-6 (D-271, réponse 9, moment A, ORCH)** : passage borné **CH-229** de BAO-8 (sous-étape 4a, relance 1, partie « Mots de l'outil ») sur
  `src/core/procurement/budget-feed.ts` l. 56 : « Commandé selon les pièces » au lieu de « Engagé selon les pièces » ; **l. 57 (« réalisé
  selon les pièces ») ne change pas** : c'est une question au propriétaire (factures non encore payées, question 19 de la fiche BAO-8).
  Rien d'autre. Votre essai `tests/unit/bao10-raccord-budget.test.ts` l. 51 et 58 rougira pour cette raison voulue : il n'est pas modifié
  par BAO-8 (demande au coordinateur). *(Orchestrateur, moment A, D-271.)*
- 2026-11-24 — **annonce P-6 (D-271, réponse 10, moment A, ORCH)** : le passage borné **CH-229** de BAO-8 s'étend à la l. 57 de
  `src/core/procurement/budget-feed.ts` : « facturé selon les pièces : N factures non annulées liées, dont payé : non connu » au lieu de
  « réalisé selon les pièces : … » (réponse du propriétaire : le mot est « facturé », et la part payée reste visible, facturé ne vaut
  jamais payé). Rien d'autre : ni les montants (`committed`, `actual`, `sources`), ni `toBudgetExtra`, ni le contrat. Votre essai
  `tests/unit/bao10-raccord-budget.test.ts` l. 51 et 58 rougira aussi pour cette raison voulue : il n'est pas modifié par BAO-8 (demande
  au coordinateur). *(Orchestrateur, moment A, D-271.)*
- 2026-11-24 — **dépendance pour votre étape 4 (D-271, réponse 10)** : la part payée en montant (forme attendue : « facturé selon les
  pièces : 1 500 € (2 factures), dont payé : 1 000 € ») attend la date de paiement des factures que votre étape 4 apporte (demande
  BAO-8-D15, section « Demandes reçues ») ; quand `paidDate` existe, « non connu » devient la somme des factures liées qui ont une date de
  paiement. Le détail est au point 11 (c) de la section « Étape 4a, relance 1 » de la fiche BAO-8. *(Orchestrateur, moment A, D-271.)*
- 2026-11-24 — **annonce P-6 complétée (D-271, contre-relecture du moment A, ORCH)** : le passage **CH-229** de BAO-8 change, dans vos
  fichiers, les mots seulement : *(Orchestrateur, moment A, D-271.)*
  - `src/core/procurement/budget-feed.ts` l. 57 : « facturé selon les pièces : 1 500 € (2 factures non annulées liées), dont payé : non
    connu » ; le montant est `actual` (l. 54), déjà calculé ; la devise est lue par votre aide `procurementCurrency(def, config)`
    (`compute.ts` l. 50), une fois, et le montant mis en forme comme à `compute.ts` l. 125 ; lignes touchées : l. 16 (`formatAmount` ajouté
    à l'import), une ligne d'import de `procurementCurrency` depuis `./compute`, la constante de la devise, l. 57. Ce texte remplace celui
    de l'annonce précédente (« N factures non annulées liées, dont payé : non connu »). *(Orchestrateur, moment A, D-271.)*
  - « dont payé : non connu » est un choix de la coordination, en attendant votre étape 4 ; la forme cible de votre étape 4 devient
    « facturé selon les pièces : 1 500 € (2 factures non annulées liées), dont payé : 1 000 € » (elle remplace la forme « (2 factures) » de
    l'entrée précédente). Ces conséquences de la réponse 10 sont une lecture de la coordination, dite au propriétaire (D-271), pas des
    règles confirmées. *(Orchestrateur, moment A, D-271.)*
  - `src/core/procurement/recommended.ts` l. 60 (description du champ « Ligne budgétaire » d'une pièce) : « Ligne du budget du projet que
    cette pièce commande ou facture. Ses montants saisis ne sont jamais remplacés. » au lieu de « … engage ou réalise. » ; aucun essai ne
    cite ce texte. `src/core/procurement/config.ts` l. 157 (« un devis n’engage rien ») ne change pas : sens général « n'oblige à rien ».
    Votre essai `tests/unit/bao10-raccord-budget.test.ts` l. 51 et 58 rougira pour ces raisons voulues : il n'est pas modifié par BAO-8
    (demande au coordinateur). *(Orchestrateur, moment A, D-271.)*

2026-11-25 — **Annonce d'ORCH (P-6) : attentes d'un essai de ce chantier alignées par la coordination à l'intégration** (D-271, réponses 9 à 11 ; demande BAO-8-D21) : `tests/unit/bao10-raccord-budget.test.ts` (les deux explications du premier cas) ; l'explication du raccord dit désormais « Commandé selon les pièces … ; facturé selon les pièces : N € (… facture(s) non annulée(s) liée(s)), dont payé : non connu » (passage CH-229 de BAO-8). Seules ces attentes changent (mots), aucun calcul ni aucun autre essai. *(Orchestrateur, D-271.)*
- 2026-11-26 — **information (D-271, moment A, reprise de 4c de BAO-8, ORCH)** : la sous-étape 4c-1 de BAO-8 écrit au contrat de BAO-8
  (`src/core/contracts/api/finance.ts`) la forme des sources datées attendues de votre étape 4 (`BudgetExtra.lines[].sources[]` :
  `kind`, `amount`, `date`, `paidDate`, demande BAO-8-D15) ; elle ne touche aucun de vos fichiers. Le branchement des pièces datées au
  budget (CH-179) vient après votre étape 4, par un moment A à part. *(Orchestrateur, moment A, D-271.)*
