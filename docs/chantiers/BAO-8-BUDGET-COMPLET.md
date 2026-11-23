# BAO-8 — Budget complet : atterrissage, reste à payer, plusieurs années, investissement et fonctionnement, export

- **Branche** : `claude/bao-8-budget-complet`
- **UC** : UC-18 (budget et achats : « les calculs et champs appliqués sont visibles et cohérents ») ; UC-17 en lecture
  seule (registre des risques repris dans l'export) ; UC-19 seulement comme point de raccord (rien de fait ici)
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étape 1 intégrée par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relue ; étape 2 (export Excel et PDF) intégrée (D-267, 2026-11-23) ; étape 3 (coût des ressources en totaux) livrée sur la branche le 2026-11-23 (relance D-268), non intégrée ; réalisé valorisé : non relié, attend la demande BAO-8-D8
- **Niveau du modèle** (décision de la coordination, moment A) : **niveau 1, Opus 5.5, effort moyen, pour les étapes 1 et 2** ;
  **niveau 3 pour l'étape 3**. Raison : les étapes 1 et 2 sont des calculs financiers, un contrat de module étendu et un
  export de fichiers, filtrés par l'existant. L'étape 3 touche au taux d'une personne (donnée personnelle, fiche BAO-5) :
  même un total du projet le révèle quand une seule personne y travaille (coût ÷ charge).
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Météo et budget complet » parmi les
  outils primordiaux et « Maintenant aussi » pour les outils secondaires (dont la valeur acquise). Mission tirée de la ligne
  BAO-8 du relevé `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 37) : « Budget complet : atterrissage, reste à payer
  et à faire, plusieurs années, investissement et fonctionnement, export du budget et des risques en Excel et PDF » ; constat
  du relevé : « aucune prévision de fin ; `computeBudget` ne lit aucune date (`budget.ts:82-115`) ; l'export exclut les
  registres des modules (`documents.ts:729`) ». Taille estimée : moyen. Trois étapes, **chacune livrable seule**, dans l'ordre :
  1. **Prévision du budget (onglet Budget).** Pour chaque ligne et pour le projet : atterrissage (montant attendu à la fin),
     reste à engager, reste à payer, écart à l'atterrissage. Ventilation **par année** (date de la ligne) et **par nature**
     (un champ liste de la méthode, par exemple « Investissement » et « Fonctionnement »). Tout est calculé à la lecture,
     avec son explication écrite, sans table nouvelle.
  2. **Export du budget et des risques** en classeur Excel (`.xlsx`) et en PDF, depuis l'onglet Budget, filtré par les
     droits du compte.
  3. **Coût des ressources et réalisé valorisé dans le budget** : le coût prévu calculé par BAO-5 (charge × part × taux) et
     le réalisé valorisé de BAO-4 (temps passés × taux) remontent au budget, à côté des lignes, sans changer leurs totaux.
     BAO-5 et BAO-4 publient les aides pures ; BAO-8 les **importe** et reste seul sur `budget.ts` et le contrat
     `finance.ts` (accord écrit dans les fiches BAO-4 et BAO-5).

  « Reste à faire » est lu ici comme le **reste à engager** (montant prévu pas encore commandé) : c'est une hypothèse,
  posée au propriétaire (question 4) ; le reste à payer est montré à côté dans tous les cas. Le reste à faire **en temps**
  appartient à BAO-4. Rien de propre à une organisation n'est codé : la nature, l'année et
  l'atterrissage viennent de champs que la méthode désigne.
- **Préalables** : aucun pour l'étape 1 (le budget actuel, `computeBudget`, et les graphiques de BAO-6 sont intégrés).
  Étape 2 : l'étape 1 intégrée ; l'étape 1 de BAO-16 intégrée, avec sa brique « document imprimable → classeur », aide
  **pure** tenue par BAO-16 et placée dans `src/core/documents/` (importable par tout module, sans exception de frontière ;
  décision de la coordination) ; pour le PDF, la demande BAO-8-D1 (`finance` dans `PRINT_MODULES`) accordée. Étape 3 :
  BAO-5 étape 1 et BAO-4 étape 2 intégrées (aides `cost.ts` et réalisé valorisé figées). Le passage sur `classes.ts`
  (`forecastField`) : après l'intégration d'IA-REF (CH-127). Ordre : voir « Ordre et découpage avec BAO-4, BAO-5, BAO-16,
  BAO-24 ».

## Résultats attendus

Étape 1 — prévision :

- La méthode peut désigner, pour chaque type budgétaire, deux champs **facultatifs** : la date de la ligne (`dateField`,
  champ `date` ; sinon le rôle `date`, puis le rôle `due` du type) et la nature (`natureField`, champ `enum`). Le troisième,
  le montant d'atterrissage saisi (`forecastField`, champ `number`), **n'est pas livré à l'étape 1** : il vient seulement
  avec son classement « montants » pour l'IA, par le passage sur `classes.ts` après l'intégration d'IA-REF (voir
  « Passages bornés ») ; d'ici là, l'atterrissage est toujours calculé. Une méthode qui ne désigne pas ces champs garde
  **à l'identique** les totaux, écarts, alertes, ventilations et explications existants ; la partie `outlook` et les champs
  nouveaux des lignes sont toujours présents (calculés sans date ni nature). Preuve : `tests/unit/bao8-prevision.test.ts`
  (validation du bloc : champ inconnu, mauvais type) et les essais existants `tests/unit/finance.test.ts`,
  `tests/integration/finance.test.ts` verts sans changement.
- **Demande BAO-10-1 acceptée par la coordination** : `computeBudget` reçoit un dernier paramètre facultatif `extra?`
  (montants venus d'ailleurs), **exactement** de la forme écrite dans la fiche BAO-10 (« Demandes au coordinateur », 1) :
  `extra?: { lines?: Record<lineId, { committed?: number; actual?: number; sources: { itemId: string }[] }> }`. Son effet
  sur une ligne suit la règle de BAO-10 (sa question 1 : montré à côté de la ligne, jamais une valeur saisie remplacée) ;
  BAO-8 n'invente pas de règle de cumul. Sans `extra`, le résultat est identique : essai `toEqual` sur un
  `BudgetSummary` complet calculé avec et sans `extra: undefined`, et `tests/integration/portfolio-bench.test.ts` vert sans
  changement. Rien d'autre n'est fait pour BAO-10 (ni lecture de `modules.procurement`, ni écran).
- Chaque ligne porte son atterrissage, son reste à engager, son reste à payer, sa date, son année et sa nature. Le projet a
  les totaux de ces montants, une ventilation par année et une ventilation par nature, chacune avec son explication écrite.
  Une ligne annulée reste exclue. Preuve : `tests/unit/bao8-prevision.test.ts`, valeurs **écrites à la main** : au moins les
  cas chiffrés de « Règles de calcul » ci-dessous, repris tels quels (ligne sans date, ligne sans nature, réalisé plus grand
  que l'engagé, ligne sans aucun montant, ligne annulée, deux années, deux types).
- Totaux, écarts, alertes, ventilations et explications **existants ne changent pas** : les ajouts vont dans une partie
  nouvelle du résumé (`outlook`). Preuve : `tests/integration/portfolio-bench.test.ts` (équivalence avec le portefeuille),
  `tests/unit/aud-3-trous.test.ts`, `tests/integration/acces-fuites-listes.test.ts` verts sans changement.
- Alertes de prévision au niveau du projet seulement : atterrissage au-delà du prévu, atterrissage au-delà de l'enveloppe.
  Elles vont dans `outlook.alerts` **seulement**, jamais dans `summary.alerts` (l'oracle de `portfolio-bench.test.ts`
  l. 177-186 compare tous les messages de `alerts` et tire le dépassement des alertes « danger »), et sont montrées dans
  une section d'écran distincte. Aucun seuil imposé (décision R-06). Preuve : essai unitaire.
- L'onglet Budget montre une section « Prévision » (chiffres et règle de calcul), un tableau et un graphique **par année**,
  un tableau **par nature**, et les nouvelles colonnes des lignes. Preuve : `tests/unit-web/bao8-*.test.tsx` (modèle du
  graphique, phrase lue) et e2e `tests/e2e/bao8-budget-complet.spec.ts` sur le produit construit.
- Le Studio propose les trois champs dans l'édition guidée du bloc Finance. Preuve : e2e (ou `unit-web`) qui choisit les
  champs et lit le budget.
- Le montant d'atterrissage saisi n'existe qu'avec son classement : quand `forecastField` arrive (après IA-REF), il est
  traité comme les autres montants pour les données envoyées à l'IA (classe « montants », et masquage d'IA-ANON par
  `providers/anonymize.ts:100`, qui lit déjà `classValuesOf`). Preuve : `tests/integration/bao8-montants-ia.test.ts` sur
  `classValuesOf` ; rejoue `ap-t15-*`, `ia-anon-etape1`, `ia-anon-etape5`.
- Au moins trois mutations tuées (par exemple : ligne annulée comptée, `max` remplacé par le prévu, année lue en UTC).

Étape 2 — export :

- Une méthode nouvelle `finance.exportBudget` écrit le budget en `.xlsx` ou en `.pdf` à l'emplacement choisi par la personne.
  Contenu : totaux et prévision, par année, par nature, par catégorie, lignes ; et, si demandé et permis, le registre des
  risques. Un seul document imprimable (`PrintDocument`) sert au PDF et au classeur (brique pure de BAO-16, importée depuis
  `src/core/documents/`) ; aucun texte n'y devient une formule. PDF : seulement après la demande BAO-8-D1 accordée. Preuve : `tests/integration/bao8-export.test.ts` (relit le classeur écrit par le lecteur du produit
  `core/imports/xlsx.ts` ; `%PDF-` contrôlé ; texte « =SOMME(…) » dans un titre resté du texte).
- L'export ne contient **que** les lignes et les risques que le compte lit : il passe par `finance.budget` et
  `risks.register` sous contrôle d'accès. Preuve : essai d'intégration en équipe avec un compte qui ne lit qu'un type.
- Destination : mêmes règles que les autres exports (jamais dans l'espace ; remplacement seulement s'il est confirmé ; dossier
  absent : refus). Sans imprimeur : refus `UNSUPPORTED` pour le PDF, comme `documents.exportView`. Preuve : essai d'intégration.
- Bouton « Exporter le budget » dans l'onglet ; case « Inclure les risques » montrée seulement si le compte lit le registre.
  Aucun appel « pour voir ». Preuve : e2e (fichier écrit puis relu) et `unit-web`.
- Guide : sections nouvelles sous « Budget » dans `docs/guide/06-risques-budget.md`.

Étape 3 — coût des ressources et réalisé valorisé (niveau 3) :

- `BudgetOutlook` reçoit le coût prévu des ressources (aide de BAO-5) et le réalisé valorisé (aide de BAO-4), par année,
  avec leur explication ; un total « budget complet » (lignes + ressources) est montré à part. Les totaux des lignes, les
  alertes existantes et le portefeuille ne changent pas. Sans taux saisi : « coût des ressources non calculé », jamais 0.
  Preuve : `tests/unit/bao8-ressources.test.ts` (valeurs à la main) et e2e.
- Aucune personne ni taux par personne dans la réponse de `finance.budget` : seulement des totaux (le taux d'une personne
  est une donnée personnelle, fiche BAO-5). Toute lecture lisible par Contributeur, Valideur et Observateur
  (`tests/unit/presets-sans-assistant.test.ts` l. 28-30) : un total suffirait à révéler un taux. Donc le service lit
  d'abord `access.myPermissions` (aucune trace de refus, modèle `src/backend/modules/core/handlers.ts` l. 266-275) ; sans
  droit sur la lecture des taux de BAO-5 : « coût des ressources non montré (droit) », **aucun** appel refusé, aucun
  montant tiré des taux. Preuve : essai d'intégration en équipe (compte sans le droit : aucun coût, aucun `access.denied`
  au Journal ; compte avec le droit : totaux).

## Fichiers attribués (seuls modifiables)

- `src/core/finance/budget.ts`
- `src/core/finance/budget-outlook.ts`
- `src/core/finance/budget-export.ts`
- `src/backend/modules/finance/budget-export.ts`
- `src/renderer/features/finance/BudgetTab.tsx`
- `src/renderer/features/finance/BudgetOutlook*.tsx`
- `src/renderer/features/finance/BudgetExport*.tsx`
- `tests/unit/bao8-*.test.ts`
- `tests/integration/bao8-*.test.ts`
- `tests/unit-web/bao8-*.test.ts`
- `tests/unit-web/bao8-*.test.tsx`
- `tests/e2e/bao8-*.spec.ts`
- `tests/fixtures/bao8/**`
- `docs/chantiers/BAO-8-BUDGET-COMPLET.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/finance/config.ts` : trois clés facultatives ajoutées dans `BudgetTypeConfigSchema` (l. 17-23) et leurs contrôles
  ajoutés dans la partie budget de `crossCheckFinanceConfig` (l. 71-80). Rien dans la partie charge (l. 37-50, 87-100).
- `src/core/finance/index.ts` : des lignes `export * from './budget-outlook'` et `'./budget-export'`.
- `src/core/finance/recommended.ts` : dans l'exemple, un champ `nature` (liste « Investissement », « Fonctionnement »,
  exemple modifiable) ajouté au type `ligne_budgetaire` (l. 18-68) et `natureField: 'nature'` ajouté à
  `recommendedFinanceBlock` (l. 99-117). Seulement si la question 3 ne dit pas autre chose. Ce fichier nourrit les méthodes
  d'exemple des essais (`tests/fixtures/example-methods.ts` l. 8-22) : rejoue les essais listés aux inventaires.
- `src/renderer/features/finance/finance.css` : des classes nouvelles préfixées `finance-outlook-` et `finance-export-`.
- `docs/guide/06-risques-budget.md` : des sous-sections nouvelles sous « Budget » (l. 35-57), après « Graphiques du budget ».
  Aucune phrase existante modifiée. BAO-5 et BAO-24 y ajoutent aussi leurs sections.

## Passages bornés

- `src/core/contracts/api/finance.ts` (zone COORD, contrat du module ; le chantier E est clos) — ajouts seulement :
  - dans `BudgetTypeConfig` (l. 21-30) : `dateField?`, `natureField?`, `forecastField?` (chaînes facultatives, commentées) ;
  - dans `BudgetLine` (l. 83-103) : champs facultatifs `date`, `year`, `nature`, `natureLabel`, `forecast`, `toCommit`,
    `toPay` (nombre ou `null`) ;
  - un type nouveau `BudgetOutlook` (totaux de prévision, `byYear`, `byNature`, alertes **sans** `itemId`, explications)
    et un champ facultatif `outlook?: BudgetOutlook` dans `BudgetSummary` (l. 125-142) ;
  - étape 1 : un type nouveau du paramètre `extra` de `computeBudget` (forme de la fiche BAO-10, Demande 1), s'il est
    déclaré au contrat plutôt que dans `budget.ts` ;
  - étape 2 : une entrée `'finance.exportBudget'` dans `financeParams` (l. 241-271) et son résultat dans `FinanceResults`
    (l. 273-280), sur le modèle de `documents.exportView` (`projectId`, `format: 'xlsx' | 'pdf'`, `targetPath`,
    `overwrite?`, `risks?: boolean`) ;
  - étape 3 : dans `BudgetOutlook`, des champs facultatifs de totaux (coût prévu des ressources, réalisé valorisé, par
    année), sans nom de personne ni taux.

  Aucune ligne existante modifiée. BAO-4 et BAO-5 ne touchent pas ce fichier (leurs méthodes sont `timesheets.*` et
  `resources.*`) : BAO-8 en est le seul titulaire pendant la vague.
- `src/backend/modules/finance/index.ts` (module du chantier E, clos ; passage accordé par la coordination) : étape 2
  seulement, une ligne de gestionnaire `'finance.exportBudget': (p) => exportBudget(ctx, p)` dans `createFinanceHandlers`
  (l. 11-21) et son import.
- `src/core/access/catalog.ts` (zone COORD, file de `catalog.ts` avec UC08, SD et AP, à son rang) : étape 2 seulement, un bloc
  commenté `// --- BAO-8` … `// --- fin BAO-8` **juste après** `'finance.setCapacity'` (l. 449), avec une seule
  ligne `'finance.exportBudget': r('Exporter le budget (exige aussi « Lire le budget »)', 'finance', project())`, sur le
  modèle de `portfolio.exportDependenciesVsdx` (l. 456). Aucun groupe nouveau. Ordre fixé par la coordination au même
  endroit : bloc BAO-8, puis bloc BAO-24 juste après, puis bloc BAO-10 après celui de BAO-24.
- `src/renderer/features/studio/ModulesEditor.tsx` (zone COORD, Studio) : trois `FieldSelect` ajoutés après celui de la
  catégorie (l. 378), sur le même modèle (« Date de la ligne », « Nature (liste) », « Atterrissage saisi »). Rien d'autre ;
  `newBudgetTypeConfig` (`src/core/studio/module-blocks.ts` l. 130-137) n'est pas modifié.
- `src/backend/modules/providers/contexts/classes.ts` (zone `providers` d'AP ; **IA-REF, en cours, en est le seul
  responsable actif**, CH-127) : **après l'intégration d'IA-REF seulement**, par passage accordé à ce moment, ajouter
  `'forecastField'` au tableau `AMOUNT_FIELDS` (l. 52), rien d'autre, **dans le même commit** que la clé `forecastField`
  (contrat, `config.ts`, Studio, calcul). Sans cet ajout, le montant d'atterrissage partirait vers une IA même quand la
  classe « montants » est décochée (AP-T15). Tant que ce passage n'est pas accordé : l'étape 1 est livrée sans
  `forecastField`.
- `src/renderer/features/projects/fields-help.tsx` (zone COORD), facultatif : des lignes ajoutées après l. 213 et l. 247 pour
  dire le rôle des trois champs dans l'aide « Comprendre les champs ». Rejoue `tests/unit-web/ux-comprendre-les-champs.test.ts`.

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

## Précisions du moment A pour BAO-8

**Ce qui existe déjà (à réutiliser, règle CH-12)**

- Calcul du budget : `computeBudget` (`src/core/finance/budget.ts` l. 74-272). Les lignes sont faites l. 82-115 ; les totaux
  l. 117-120 ; les alertes l. 176-205 ; les ventilations l. 207-255 ; le résultat l. 257-271. Aides à reprendre telles quelles :
  `num` (l. 28-32), `fieldIn` (l. 34-36), `roundAmount` et `formatAmount` (`format.ts`), `plural` (`core/domain/text.ts`),
  `findType`, `findState`, `findWorkflow`, `roleDate` (`core/domain/method-model.ts` l. 6-41). Pas de seconde façon de
  compter une ligne, de l'exclure ou d'arrondir.
- Configuration : `BudgetTypeConfigSchema` (`config.ts` l. 17-23, objet **strict** : une clé inconnue est refusée, d'où le
  passage), contrôles croisés `check` (l. 62-67) et `crossCheckFinanceConfig` (l. 69-102). Les méthodes de la
  bibliothèque (`src/core/methods/library/*.ts`) et `docs/exemples/exemple-methode-pilotage.json` ne changent pas : les clés
  sont facultatives.
- Graphiques (BAO-6, intégré) : modèle neutre `src/renderer/components/chart/model.ts` (barres seulement ; tons `planned`,
  `committed`, `actual`, `envelope`, `progress`) et `Chart` (`components/chart/Chart.tsx`). Le graphique par année reprend
  ce modèle avec les catégories = années, comme `budgetChartModel` (`BudgetChart.tsx` l. 11-24). **Ne modifie ni
  `BudgetChart.tsx`, ni `components/chart/**`** : écris le tien dans `BudgetOutlook*.tsx`. L'atterrissage n'a pas de ton
  propre : montre-le en chiffre et en tableau, pas comme une série nouvelle (sinon il faudrait un ton nouveau, zone COORD).
- Écran : `BudgetTab.tsx` l. 89-231. La section « Prévision » se place après les chiffres (l. 120-130) ; le graphique par
  année après `<BudgetChart summary={s} />` (l. 155) ; les colonnes nouvelles des lignes dans le tableau l. 157-210 ; le
  bouton d'export dans `finance-toolbar` (l. 111-118). L'encart du tableau de bord (`BudgetCockpitCard.tsx`) n'est **pas**
  modifié (BAO-7, météo, pourrait y toucher).
- Export (étape 2), aides communes à appeler sans les réécrire :
  - **brique de BAO-16** (décision de la coordination, moment A) : la fonction « `PrintDocument` → classeur » est une aide
    **pure** tenue par BAO-16 et placée dans `src/core/documents/` : tout module l'importe, sans exception de frontière
    (`scripts/check-boundaries.mjs` l. 133-139 interdit seulement un module backend vers un autre). BAO-8 l'importe après
    l'intégration de l'étape 1 de BAO-16, sous le nom que BAO-16 a figé. **Ne la recopie pas.** Si la mise en paquet du
    fichier `.xlsx` reste dans `documents/package.ts` (module `documents`, non importable), écris une demande ;
  - destination : `prepareExportTarget` et `writeExportFile` (`src/backend/util/export-target.ts` l. 50 et l. 97) ;
    modèle exact du parcours : PLAN-PDF (`src/backend/modules/documents/timeline-pdf.ts`), cité par BAO-16 ;
    `checkFileName` (`documents/export-board.ts`) est dans le module `documents` : même remarque d'import ;
  - PDF : `printHtml`, `printedBy` et le type `PrintDocument` (`src/core/documents/print-html.ts` l. 17-36, 60, 157), qui
    accepte plusieurs tableaux titrés ; impression par `ctx.print.htmlToPdf` puis contrôle `%PDF-`, comme `export-view.ts`
    l. 108-111. **Piège** : aujourd'hui seul le module `documents` peut imprimer (`src/backend/app/print-gate.ts` l. 42 et
    63, `PRINT_MODULES`) ; le PDF du budget attend la demande BAO-8-D1 (comme BAO-22-D1). Sans elle : export `.xlsx`
    seul. **Ne modifie pas `print-html.ts`** : SCHEMAS y ajoute une figure pendant la vague ; BAO-16 l'emploie aussi ;
  - classeur : jamais un second écrivain. `minimalWorkbook` et `editSheetXml` (`src/core/connectors/xlsx-sheet.ts` l. 342
    et l. 136) sont en zone CF, en lecture seule ; ils n'écrivent qu'une feuille ;
  - choix du fichier à l'écran : `shell.chooseSaveTarget`, comme `ExportViewAction.tsx` l. 50-54 ; si BAO-16 a intégré sa
    boîte commune « Exporter… » (`src/renderer/components/print/**`), emploie-la.
- Étape 3 : aides pures `src/core/resources/cost.ts` (BAO-5) et réalisé valorisé (BAO-4), figées à leur intégration. Importe-les ;
  n'en recalcule rien. Une forme qui ne convient pas : demande.
- Le registre des risques : `risks.register` (`src/core/contracts/api/risks.ts` l. 154-158, `scope: 'all'`).

**Données, droits et pièges**

- **Lecture filtrée par les droits** : le contrôle d'accès filtre déjà `finance.budget` (`src/backend/modules/access/service.ts`
  l. 275 et l. 1526-1530) en ne gardant que les `lines` et les `alerts` des éléments lus. Donc :
  - toute donnée par élément va **dans `BudgetLine`** (filtrée avec la ligne) ; aucun tableau nouveau qui porte un
    `itemId` ailleurs, sinon il échapperait au filtre ;
  - les alertes de prévision n'ont pas d'`itemId` ;
  - les agrégats (par année, par nature) comptent toutes les lignes, comme `byCategory` et `byState` aujourd'hui : même
    limite, déjà écrite ; dis-la au guide.
- **Export** : le service appelle `ctx.app.call('finance.budget', …)` et, si `risks` est vrai, `ctx.app.call('risks.register',
  …)` (sous contrôle d'accès, comme `export-view.ts` l. 77-82). Jamais `computeBudget` en direct, jamais `items.list` sans
  filtre. L'écran ne propose « Inclure les risques » que si `permissionFor('risks.register', projectId)` rend `'yes'`
  (`src/renderer/components/permissions.ts` l. 70-73) ; toute lecture facultative passe par `callIfAllowed`/`permissionFor`,
  jamais un appel « pour voir » qui inscrirait un refus au Journal en équipe (défaut trouvé à D-257).
- **Équivalence avec le portefeuille** : `src/core/portfolio/indicators.ts` (l. 11, l. 305-330) refait totaux et alertes du
  budget, épinglés par `tests/integration/portfolio-bench.test.ts`. Ne change ni `totals`, ni `alerts`, ni l'ordre des
  `explanations` existantes ; tes explications vont dans `outlook.explanations`.
- **Références (UC-19)** : `snapshotBudget` (`budget.ts` l. 280-290) et `baselines.ts` l. 196 ne changent pas.
- **Dates** : une date est une chaîne `AAAA-MM-JJ`. L'année se lit par les quatre premiers caractères après `isIsoDate`
  (`core/domain/dates.ts` l. 4), jamais par `new Date(…).getFullYear()` ni `toISOString` (décalage UTC).
- **Règles de calcul (questions 1, 2 et 4 ; appliquées en attendant, écrites à l'écran, fixées avant tout code)** :
  - montant **configuré mais vide** : compté 0, comme le budget actuel (`budget.ts` l. 144), et dit dans l'explication ;
    montant que le type **ne configure pas** : `null`, jamais 0 inventé ;
  - atterrissage d'une ligne = montant saisi s'il existe (quand `forecastField` sera livré), sinon le plus grand des
    montants **renseignés** parmi prévu, engagé et réalisé ; aucun montant renseigné → `null`, compté 0 dans les totaux et
    dit dans l'explication ;
  - reste à engager = prévu − engagé, ramené à 0 s'il est négatif (le dépassement est déjà une alerte) ; `null` si le type
    ne configure ni le prévu ni l'engagé ;
  - reste à payer = engagé − réalisé, ramené à 0 s'il est négatif ; un réalisé plus grand que l'engagé est dit dans
    l'explication ; `null` si le type ne configure ni l'engagé ni le réalisé ;
  - écart à l'atterrissage = prévu − atterrissage (négatif : dépassement) ;
  - **totaux du projet = somme des valeurs par ligne déjà ramenées à 0** (jamais Σ engagé − Σ réalisé) ; le dépassement
    d'une ligne est dit dans l'explication, jamais compensé par une autre ligne ;
  - année = année civile de la date de la ligne (quatre premiers caractères après `isIsoDate`) ; sans date : « Sans année » ;
  - nature : valeur du champ liste ; sans valeur : « Sans nature ».
- **Cas chiffrés (à reprendre tels quels dans `bao8-prevision.test.ts`)** — un type, prévu, engagé et réalisé configurés :
  - A : prévu 1 000, engagé 600, réalisé 200, date 2026-12-31, « Investissement » → atterrissage 1 000 ; reste à engager
    400 ; reste à payer 400 ; écart 0 ; année 2026 ;
  - B : prévu 500, engagé 700, réalisé 750, date 2027-01-01, « Fonctionnement » → atterrissage 750 ; reste à engager 0
    (500 − 700 ramené à 0) ; reste à payer 0 (700 − 750 ramené à 0, dit) ; écart −250 ; année 2027 (en UTC+1, une
    lecture par `new Date` donnerait 2026 : mutation à tuer) ;
  - C : prévu vide, engagé 300, réalisé vide, sans date, sans nature → atterrissage 300 ; reste à engager 0 ; reste à payer
    300 ; écart −300 ; « Sans année », « Sans nature » ;
  - D : prévu, engagé et réalisé vides → atterrissage `null` (compté 0, dit) ; restes 0 ; écart 0 ;
  - E : comme A mais annulée → exclue de tout ;
  - projet (A + B + C + D) : prévu 1 500 ; atterrissage 2 050 ; reste à engager 400 ; reste à payer 700 (et non
    Σ engagé − Σ réalisé = 1 600 − 950 = 650) ; écart −550 (= 0 − 250 − 300) ; par année : 2026 → atterrissage 1 000,
    2027 → 750, « Sans année » → 300 ; par nature : Investissement 1 000, Fonctionnement 750, « Sans nature » 300 ;
    enveloppe 2 000 → deux alertes de `outlook.alerts` (2 050 > 1 500 prévu ; 2 050 > 2 000 enveloppe) ;
  - type sans `committedField` : reste à engager et reste à payer `null` sur ses lignes.
- **IA** : `classValuesOf` (`src/backend/modules/providers/contexts/classes.ts` l. 66-86, par `amountFields` l. 57-64) ne
  range dans « montants » que les champs `plannedField`, `committedField`, `actualField`. D'où le passage sur
  `AMOUNT_FIELDS` (après IA-REF). Le masquage d'IA-ANON lit déjà cette liste (`providers/anonymize.ts:100`) : il suivra.

**Ordre et découpage avec BAO-4, BAO-5, BAO-16, BAO-24 (proposition ; le propriétaire a été prévenu du séquençage ; même
ordre que les fiches BAO-4 et BAO-5)**

1. **BAO-8 étape 1 (sans `forecastField`), BAO-4 étape 1 et BAO-5 étape 1 en même temps.** Fichiers disjoints : BAO-8 ne
   touche ni `workload.ts`, ni `WorkloadTab.tsx` (passages de PIL), ni `service.ts` ; BAO-4 et BAO-5 ne touchent ni
   `budget.ts`, ni le contrat `finance.ts`, ni `BudgetTab.tsx`. Points communs : `src/core/finance/index.ts` et
   `finance.css` (ajouts seulement), le guide (sections distinctes), le catalogue (blocs distincts : BAO-8 juste après
   l. 449, BAO-5 après l. 460).
2. **`forecastField`** : après l'intégration d'IA-REF, par le passage sur `classes.ts`, dans le même commit que la clé.
3. **BAO-8 étape 2 (export)** dès l'intégration de son étape 1 **et** de l'étape 1 de BAO-16 (brique pure dans
   `src/core/documents/`) ; le PDF après la demande BAO-8-D1.
4. Intégration de BAO-5 étape 1, puis BAO-4 étape 2 (reste à faire dans la charge), puis BAO-5 étape 2.
5. **BAO-8 étape 3** (niveau 3 ; coût des ressources et réalisé valorisé au budget) : après BAO-5 étape 1 et BAO-4 étape 2.
   `budget-outlook.ts` prend dès l'étape 1 **un seul objet de paramètres**, où ces deux entrées s'ajouteront.
6. **BAO-24 (valeur acquise)** : son étape 2 après BAO-8 **intégré et clos, étape 3 comprise** (même contrat, mêmes
   gestionnaires, même `BudgetTab.tsx`).

**Points de raccord pour BAO-15 et BAO-10 (écrits, pas faits)**

- **BAO-15 (changements reportés au budget)** : proposition, une demande approuvée qui change le coût **crée ou modifie une
  ligne budgétaire** par `items.create` / `items.update` (traçable, comptée par le calcul existant, sans code nouveau ici).
- **Atterrissage dans les références** (`BaselineBudgetSnapshot`, `src/core/contracts/entities.ts`, zone COORD ; comparaison
  `compareBudgetSnapshots`, `budget.ts` l. 309-321) : **non attribué**, point ouvert de la coordination ; ni BAO-8 ni
  BAO-15 ne le font. `snapshotBudget` et `baselines.ts` ne changent pas.
- **BAO-10 (marchés, commandes, factures)** : sa fiche publie une fonction pure de raccord (`procurementBudgetFeed` :
  engagé des commandes et réalisé des factures **par ligne budgétaire liée**) et la branche à son étape 4, après BAO-8.
  BAO-8 fait seulement, à l'étape 1, le paramètre facultatif `extra` de `computeBudget` (demande BAO-10-1 acceptée, voir
  « Résultats attendus ») ; rien d'autre. Les restes du projet suivent la règle de BAO-8 (somme des valeurs par ligne
  ramenées à 0). Le reste à payer **par marché** est pour BAO-10. Une facture datée donnera aussi la date du réalisé
  (utile à BAO-24).

**Export : forme proposée (question 3)**

- Un classeur d'**une seule feuille** « Budget », par blocs titrés : chiffres et prévision, par année, par nature, par
  catégorie, lignes, puis « Risques » si demandé (la brique de BAO-16 n'écrit qu'une feuille, comme `minimalWorkbook`).
  Plusieurs feuilles demanderaient un écrivain nouveau en zone CF : hors mission, demande si le propriétaire le veut.
- PDF A4 paysage, un tableau par bloc (après la demande BAO-8-D1). Bornes de `PRINT_HTML_LIMITS` (l. 38) : refus expliqué
  au-delà.
- Un seul `PrintDocument`, fait par une fonction pure (`src/core/finance/budget-export.ts`) à partir du `BudgetSummary` et
  du `RiskRegister` déjà filtrés : le même pour le classeur et le PDF (modèle `dashboard-print.ts` de BAO-16). La brique
  écrit toute cellule en **texte** (`PrintTable.rows: string[][]`) : les montants ne s'additionnent pas dans Excel
  (question 3). Garde-le ; des nombres dans Excel seraient une demande à la brique, pas un second écrivain.

**Inventaires et listes figées**

- Aucune table, aucune migration, aucune donnée nouvelle gardée : **rien à ajouter** dans
  `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/unit/migrations-frozen.test.ts`, `tests/integration/connectors-portees.test.ts`, ni dans
  `src/backend/modules/backup/anonymize.ts` (les montants sont des champs d'éléments, déjà couverts).
- `finance.exportBudget` est une **lecture** (`r`) : rien dans `tests/integration/f3b-garde-inventaire.test.ts` (écritures
  seulement). Elle n'écrit rien dans l'espace et porte un chemin local : jamais captée (règle commune, comme
  `portfolio.exportDependenciesVsdx`). Si `tests/integration/capture-precablage.test.ts` exige une inscription dans
  `replication.uncapturedMethods` du module, écris une demande.
- Catalogue : un bloc commenté BAO-8, groupe `finance` existant. Rejoue `tests/unit/presets-sans-assistant.test.ts` (la
  lecture nouvelle est accordée aux préréglages de lecture), `tests/unit/access.test.ts`,
  `tests/integration/access-exports-l18.test.ts`.
- Essais d'autres zones à rejouer, qui peuvent devenir rouges pour une raison légitime (à mettre en demande, l'orchestrateur
  les adapte) : `tests/unit/finance.test.ts`, `tests/integration/finance.test.ts`, `tests/integration/portfolio-bench.test.ts`,
  `tests/unit/aud-3-trous.test.ts`, `tests/integration/baselines-cost.test.ts`, `tests/integration/acces-fuites-listes.test.ts`,
  `tests/integration/acces-fuites-balayage-complet.test.ts` (sonde `finance.budget` ; une sonde pour l'export y serait une
  demande), `tests/integration/imports-saved-mappings.test.ts`, `tests/unit-web/bao-6-graphiques.test.ts`,
  `tests/unit-web/ux-comprendre-les-champs.test.ts`, `tests/integration/ap-t15-donnees-ia.test.ts`, e2e `finance.spec.ts`,
  `budget-import.spec.ts`, `bao-6-graphiques.spec.ts` ; méthodes d'exemple changées par `recommended.ts` :
  `tests/integration/acces-fuites-charge-colonnes.test.ts`, `tests/integration/sec2c-journal.test.ts`,
  `tests/integration/sync-dossier-recuperation.test.ts`, `tests/integration/portfolio-perf.test.ts`,
  `tests/integration/ia-anon-etape1.test.ts`, `tests/integration/ia-anon-etape5.test.ts`.
- Fin : `node scripts/controle/check-overlaps.mjs --statique`.

## Règles de calcul retenues pour l'étape 1 (écrites avant tout code, session du 2026-11-19)

Reprise des règles des « Précisions du moment A », avec les lectures que la session a dû trancher (proposition, à
confirmer par la coordination ; aucune n'est une décision métier) :

- **Montants d'une ligne** : ceux de `computeBudget` (`num`), sans seconde lecture. « Renseigné » = nombre fini.
- **Date** : si le type désigne `dateField`, seul ce champ est lu (pas de repli sur les rôles quand il est vide) ; sinon
  le rôle `date`, puis le rôle `due` (`roleDate`). Valeur gardée seulement si `isIsoDate`. **Année** = `Number` des quatre
  premiers caractères ; sans date : `null`, groupe « Sans année ».
- **Nature** : valeur (clé) du champ liste `natureField` ; libellé de l'option ; sans valeur ou sans champ : `null`,
  groupe « Sans nature ».
- **Atterrissage** = le plus grand des montants renseignés parmi prévu, engagé, réalisé ; aucun → `null` (compté 0).
- **Reste à engager** = max(0, prévu − engagé), un montant configuré mais vide comptant 0 ; `null` si le type ne configure
  pas **à la fois** le prévu et l'engagé. Lecture tranchée : le texte « `null` si le type ne configure ni le prévu ni
  l'engagé » et le cas chiffré « type sans `committedField` : reste à engager et reste à payer `null` » ne disent pas la
  même chose pour un type qui configure le prévu seul ; le cas chiffré l'emporte (sans engagé suivi, « prévu − 0 »
  prétendrait que tout reste à engager).
- **Reste à payer** = max(0, engagé − réalisé), vide = 0 ; `null` si le type ne configure pas à la fois l'engagé et le
  réalisé (même lecture).
- **Écart à l'atterrissage** = prévu (vide = 0) − atterrissage (`null` = 0) ; `null` si le type ne configure pas le prévu.
- **Totaux du projet** : somme des valeurs par ligne non annulée (`excluded` de `computeBudget`), déjà ramenées à 0,
  arrondie par `roundAmount` ; un total est `null` seulement si aucun type configuré ne permet la mesure (reste à
  engager, reste à payer, écart) ; l'atterrissage total est toujours un nombre.
- **Par année** : années croissantes, puis « Sans année ». **Par nature** : ordre des options des champs de nature des
  types, puis les clés inconnues, puis « Sans nature » ; groupes vides retirés (comme `byCategory`). Chaque groupe porte
  prévu, engagé, réalisé, atterrissage, restes et écart de ses lignes non annulées.
- **Alertes de prévision** (`outlook.alerts`, niveau « warning » : c'est une prévision, pas un dépassement constaté ;
  aucun seuil) : atterrissage total > total prévu (si un type configure le prévu) ; atterrissage total > valeur de
  l'enveloppe (si renseignée).
- **`extra`** (demande BAO-10-1) : pour une ligne présente dans `extra.lines`, un champ `linked` (engagé et réalisé des
  pièces, sources) est **ajouté à côté** ; aucun montant saisi, total, alerte, ventilation ni explication ne change.
  Sans `extra` (ou `extra.lines` absent) : résultat identique, aucun champ `linked`.

## Relance D-267 : étape 2 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2b85a2cd` (étape 1 de BAO-8 et étapes E1 à E5 de
BAO-16 intégrées). Rien n'est construit ici. **Étape 2 : niveau 1, Opus 5.5, effort moyen.** *(Orchestrateur, moment A, D-267.)*
Justification (après relecture) : la partie D1 ajoute seulement `finance` à l'ensemble `PRINT_MODULES` ; les droits restent vérifiés
au serveur à chaque export — le service lit le budget et les risques par `ctx.app.call`, qui passe par le contrôle d'accès
(`check`, `src/backend/modules/access/service.ts` l. 1007, puis `filterResult` l. 1220, cas `'finance.budget'` l. 1532), et
`finance.exportBudget` sera elle-même une entrée `r(…, 'finance', project())` du catalogue, ajoutée par cette étape ; un essai vérifie qu'elle est une lecture du groupe `finance` au périmètre du projet. Le passage D1 sera relu au **niveau 3** à
la relecture de l'étape 2. *(Orchestrateur, moment A, D-267.)*

**Décisions citées (D-267, mot pour mot)**

- Réponse 2 du propriétaire, à « Dans l'export Excel du budget (BAO-8), les montants doivent-ils être de vrais nombres, qu'Excel peut
  additionner, ou du texte déjà mis en forme ? » : « Vrai nombre et sa garde la vrai composition du excel si c'est en euro sa ressort
  en euro si c'est en texte sa ressort en texte etc... ».
- Lecture d'ORCH (2), à corriger par le propriétaire s'il l'entend autrement : « chaque cellule de l'export garde son type : un
  montant est un nombre au format euro (additionnable), un texte reste du texte, une date une date, un pourcentage un pourcentage ».
- La question 3 de cette fiche est donc **répondue** pour la forme des cellules ; « une seule feuille par blocs » reste la proposition
  appliquée en attendant. *(Orchestrateur, moment A, D-267.)*

**UC** : UC-18 (export du budget), UC-17 en lecture (registre des risques repris) ; aucun UC clos. *(Orchestrateur, moment A, D-267.)*

### Demande D1 accordée par la coordination

- Passage borné **d'une ligne** sur `src/backend/app/print-gate.ts` l. 42 (`PRINT_MODULES = new Set(['documents'])`) pour admettre
  `finance`. Titulaire vérifié : fonction `TECH.impression-pdf`, **COORD** (registre). CH-159. *(Orchestrateur, moment A, D-267.)*
- Conséquence vérifiée : `tests/unit/print-gate.test.ts` l. 25-31 (« refuse tout module autre que les documents ») et l. 79-92 ne
  citent pas `finance` (liste l. 27 : `meetings`, `connectors`, `extensions`, `core`, `ui`) : ils restent verts, mais leurs titres
  deviennent faux. Passage du même CH : titres des deux essais et un cas « `finance` imprime » ajouté ; dans `print-gate.ts`, l'en-tête
  l. 5 (« Réservé au module `documents` ») et le message du refus l. 65 (« Seul le module des documents peut imprimer en PDF. »), qui
  deviennent faux eux aussi ; rien d'autre.
  *(Orchestrateur, moment A, D-267.)*

### Réponse 2 de D-267 : cellules typées

- **Devise (proposition d'ORCH, pas une question au propriétaire)** : un montant est un nombre au format de la **devise du budget**
  (`BudgetSummary.currency`, `src/core/contracts/api/finance.ts` l. 194) : l'euro si le budget est en euro. *(Orchestrateur, moment A, D-267.)*

- Constat (vérifié) : la brique de BAO-16, `printWorkbook` (`src/core/documents/print-workbook.ts` l. 93), n'écrit que du **texte**
  (`PrintTable.rows: string[][]`, `print-html.ts` l. 24 ; cellules `inlineStr`, commentaire l. 10). *(Orchestrateur, moment A, D-267.)*
- BAO-8 reçoit donc un passage borné **additif** sur `print-workbook.ts` : une **option** de cellules typées (montant en euro,
  date, pourcentage, texte), sans changer le rendu actuel des autres appelants (tableau de bord, portefeuille : octets égaux avant
  et après, essai à l'appui). CH-160 ; **annonce P-6 au journal de BAO-16** (faite au moment A). *(Orchestrateur, moment A, D-267.)*
- **Point technique à résoudre par la session, sans second écrivain** : `editSheetXml` (`src/core/connectors/xlsx-sheet.ts` l. 136,
  zone CF) accepte déjà des nombres (`appended: (string | number)[][]`, l. 34), mais le style d'une cellule ajoutée vient d'une
  ligne modèle par colonne (`styleFrom`, l. 37-38), et `minimalWorkbook` (l. 342-351) n'a qu'un style sans format. Un format euro,
  date ou pourcentage par cellule demande donc soit des styles écrits par `print-workbook.ts` lui-même dans `xl/styles.xml` et un
  attribut de style par cellule, soit une demande à CF. **Choix de la coordination** : les styles (euro, date, pourcentage) sont écrits
  par `print-workbook.ts` lui-même, dans le passage additif CH-160, sans changer le rendu des autres appelants. Si `xlsx-sheet.ts` doit
  quand même changer : **demande au coordinateur**, rien n'est modifié en zone CF dans cette étape. *(Orchestrateur, moment A, D-267.)*
- La règle « un seul `PrintDocument` pour le classeur et le PDF » tient : le PDF écrit le texte mis en forme (`formatAmount`), le
  classeur la valeur typée de la même cellule. *(Orchestrateur, moment A, D-267.)*

### Lignes recalées (vérifiées sur `2b85a2cd`)

- `src/core/access/catalog.ts` : `'finance.setCapacity'` est l. 475 ; le bloc BAO-8 (`'finance.exportBudget'`) va **entre 475 et
  476** (l. 476 : commentaire du bloc BAO-10, qui dit déjà « après les blocs de BAO-8 et BAO-24 »), et BAO-24 après lui. Les
  l. 449 et 456 citées plus haut sont périmées. *(Orchestrateur, moment A, D-267.)*
- `src/core/contracts/api/finance.ts` : `financeParams` l. 309-339, `FinanceResults` l. 341-348 ; l'entrée
  `'finance.exportBudget'` va à la fin de chacun. Les l. 241-271 et 273-280 citées plus haut sont périmées. *(Orchestrateur, moment A, D-267.)*

### `forecastField` absent

- `src/backend/modules/providers/contexts/classes.ts` l. 52 n'a que trois champs (`plannedField`, `committedField`, `actualField`) ;
  `forecastField` n'existe ni au contrat ni dans `config.ts` (vérifié par recherche). IA-REF est intégré (D-260), mais aucun passage
  n'est ouvert dans cette étape. *(Orchestrateur, moment A, D-267.)*
- Ce que BAO-8 fait sans lui : l'export reprend l'**atterrissage calculé** de l'étape 1 (règle appliquée en attendant, question 1 :
  le plus grand des montants renseignés), colonne « Atterrissage » sans valeur saisie ; aucune colonne « Atterrissage saisi » ;
  aucune clé nouvelle de configuration ; rien vers l'IA. *(Orchestrateur, moment A, D-267.)*

### Questions encore ouvertes du propriétaire (Q1, Q2, Q4)

Elles restent ouvertes. Ce qui en dépend est exclu de l'étape 2, ou appliqué « en attendant » quand une proposition est déjà écrite :
*(Orchestrateur, moment A, D-267.)*

- Q1 (atterrissage sans montant) : proposition écrite appliquée en attendant (voir ci-dessus) ; le fichier dit la règle dans ses
  explications. *(Orchestrateur, moment A, D-267.)*
- Q2 (plusieurs années, enveloppe par année) : ventilation par année civile, appliquée en attendant ; **aucune enveloppe par année**
  dans l'export (exclue). *(Orchestrateur, moment A, D-267.)*
- Q4 (« reste à faire » du budget) : « reste à engager » et « reste à payer » exportés côte à côte, sous ces noms, appliqué en
  attendant ; aucun bloc « reste à faire » ou « reste à réaliser ». *(Orchestrateur, moment A, D-267.)*

### Fichiers attribués et passages bornés de l'étape 2

- Fichiers du chantier (inchangés) : `src/core/finance/budget-export.ts`, `src/backend/modules/finance/budget-export.ts`,
  `src/renderer/features/finance/BudgetExport*.tsx`, `BudgetTab.tsx`, essais `bao8-*`, cette fiche. *(Orchestrateur, moment A, D-267.)*
- Passages bornés : `print-gate.ts` l. 42 et `tests/unit/print-gate.test.ts` (titres, un cas) (CH-159) ; `print-workbook.ts` (option
  additive ; CH-160) ; `catalog.ts`, `finance.ts`, `finance/index.ts` comme écrit plus haut, aux lignes recalées. *(Orchestrateur, moment A, D-267.)*

### Essais attendus

- Rouges d'abord : (a) classeur du budget relu : la cellule d'un montant est un nombre (`<c t="n">` ou sans `t`) avec le format
  de la devise du budget (euro pour un budget en euro ; un budget dans une autre devise : son format), la somme d'une colonne dans Excel (formule ajoutée dans l'essai, jamais dans le fichier) égale le total ; une date est une
  date, un pourcentage un pourcentage, un libellé reste du texte (y compris « =1+1 », jamais une formule) ; (b) le PDF du budget
  sort (`%PDF-`) ; (c) le classeur du tableau de bord et celui du portefeuille sont **égaux à l'octet** à ceux d'avant l'option.
  *(Orchestrateur, moment A, D-267.)*
- Droits : compte sans le budget : rien n'est lu ni exporté, aucun refus inscrit à l'ouverture de l'onglet ; risques demandés
  seulement si `permissionFor('risks.register')` rend `'yes'`. *(Orchestrateur, moment A, D-267.)*
- **Mutations (au moins trois)** : (1) montant écrit en texte ; (2) option typée appliquée par défaut à tous les appelants (l'essai
  d'égalité du tableau de bord rougit) ; (3) date écrite en texte ; (4) `finance` retiré de `PRINT_MODULES` (PDF refusé). *(Orchestrateur, moment A, D-267.)*

**Règles de la session (D-267)** *(Orchestrateur, moment A, D-267.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

### Étape 3

L'étape 3 (coût des ressources et réalisé valorisé, niveau 3) attend **BAO-5 étape 2** : la demande R-a3 change les totaux de
`src/core/resources/cost.ts` (l. 154 et 216). *(Orchestrateur, moment A, D-267.)*

## Relance D-268 : étape 3

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2e4d14ff` (intégration locale de D-267 : BAO-5 étape 2
et sa relance 1, BAO-8 étape 2, BAO-16 relance 7 comprises). Rien n'est construit ici. **Étape 3 : niveau 3** (taux d'une personne,
donnée personnelle). *(Orchestrateur, moment A, D-268.)*

**UC** : UC-18 (coût des ressources au budget) ; aucun UC clos. *(Orchestrateur, moment A, D-268.)*

### Ce que la fiche prévoit (rappel, section « Résultats attendus », étape 3)

- Coût prévu des ressources et réalisé valorisé remontés au budget, **en totaux seulement**, sans nom ni taux ; totaux des lignes,
  alertes et portefeuille inchangés ; le service lit d'abord `access.myPermissions` (modèle `src/backend/modules/core/handlers.ts`
  l. 266-275, `baselines.compare`) : sans le droit, « coût des ressources non montré (droit) », aucun appel refusé.
  *(Orchestrateur, moment A, D-268.)*

### Recalage sur le code actuel (vérifié sur `2e4d14ff`)

- **Sens de `total` changé (R-a3)** : `computeResourceCost` (`src/core/resources/cost.ts` l. 109) compte dans `total` les éléments
  **terminés** ; `remaining` (l. 90, 220) ne compte que les non terminés ; `includeDone` n'a plus d'effet (journal des contrats,
  `docs/CONTRACTS.md` § 8, ligne R-a3 du 2026-11-22, l. 449 ; D-267, réponse 7 : « Oui, total avec terminés »). Donc : « coût prévu
  des ressources » = `total.cost` ; « coût restant des ressources » = `remaining.cost`, montré à côté, sous ce nom (jamais « reste
  à faire », Q4). *(Orchestrateur, moment A, D-268.)*
- **D'où vient le coût** : le budget n'appelle pas `computeResourceCost` lui-même (il lui manque les taux, que seul le module
  `resources` lit). Il prend `cost` de la réponse de `resources.project` (`src/core/contracts/api/resources.ts` l. 100 :
  `ResourceCost | null`, `null` sans le droit des taux `resources.setRate`, jamais un refus). Ordre : `access.myPermissions` d'abord ;
  si `resources.project` n'est pas accordée sur le projet, **aucun appel** ; sinon `ctx.app.call('resources.project', …)` ; `cost`
  `null` : « coût des ressources non montré (droit) ». *(Orchestrateur, moment A, D-268.)*
- **Affectations** : le budget ne lit jamais les affectations par la clé `resources.assignments`. S'il devait le faire, ce serait par
  `forProjectIfReadable` (`src/core/resources/index.ts` l. 63), jamais `forProject` (même règle que la fuite 3 de
  `COORD-FUITES-D268`). *(Orchestrateur, moment A, D-268.)*
- **Pas de ventilation par année pour les ressources** : `ResourceCost` n'a pas de date. Totaux seulement (Q2 : en attendant, aucune
  année pour le coût des ressources ; une demande à BAO-5 si une année est voulue). *(Orchestrateur, moment A, D-268.)*
- **Réalisé valorisé : aucune source aujourd'hui (vérifié)**. L'aide `valueActuals` (`src/core/timesheets/valued.ts` l. 101) n'est
  appelée par aucun fichier de `src/` ; aucune clé de service ni méthode d'API ne rend les temps datés avec les taux. La session
  écrit d'abord la forme voulue en demande (**BAO-8-D8**, titulaire BAO-4 : une lecture des totaux valorisés du projet, rendue
  seulement avec `resources.setRate`). En attendant : « réalisé valorisé non relié dans cette version », aucun montant.
  *(Orchestrateur, moment A, D-268.)*
- **Sans taux** : charge non nulle et `cost` 0 avec `unratedLoad` égal à la charge : « coût des ressources non calculé (aucun taux) »,
  jamais 0. *(Orchestrateur, moment A, D-268.)*

### Ajouts de cette relance

- **m5 / D3** : `src/renderer/features/finance/BudgetExportButton.tsx` passe `formatDetails={{ xlsx: '…' }}` à `ScreenExportButton`
  (l. 54-63 ; option de BAO-16 relance 7, `ScreenExportDialog.tsx` l. 48 et 100), pour que la boîte dise que les cellules sont typées
  (montants en nombres au format de la devise, dates en dates). La note l. 20 de `BUDGET_EXPORT_NOTES` peut alors être raccourcie.
  Essai : `tests/unit-web/bao8-*.test.ts` (le détail du format `xlsx` n'est plus « valeurs en texte »). *(Orchestrateur, moment A, D-268.)*
- **Essai d'égalité** : `tests/unit/bao8-classeur-egalite.test.ts` compare la brique actuelle (`printWorkbook` sans l'option) à la
  brique d'avant l'option, figée dans `tests/fixtures/avant-ch160/print-workbook.ts`, **octet par octet**, pour le tableau de bord
  et le portefeuille, au lieu d'une empreinte fixe (relevée deux fois déjà, cause BAO-7). Le fichier figé est la copie exacte de
  `c805f825:src/core/documents/print-workbook.ts` (dernier état avant `80330aa4`), imports seuls réécrits vers `src/`, avec un
  en-tête « figé, ne pas modifier ; référence de CH-160 ». Ce n'est pas une seconde implémentation (CH-12) : il n'est importé que
  par cet essai. *(Orchestrateur, moment A, D-268.)*
- **Questions encore ouvertes Q1, Q2, Q4** : rien de l'étape 3 n'en dépend sans écrit « en attendant ». Q1 : l'atterrissage
  ne reçoit pas le coût des ressources (en attendant). Q2 : aucune année pour le coût des ressources (ci-dessus). Q4 : « coût restant
  des ressources », jamais « reste à faire ». *(Orchestrateur, moment A, D-268.)*

### Fichiers attribués et passages bornés de l'étape 3

- Fichiers du chantier (inchangés) : `budget-outlook.ts`, `BudgetOutlook*.tsx`, `BudgetExport*.tsx`, essais `bao8-*`, cette fiche.
  *(Orchestrateur, moment A, D-268.)*
- Passages bornés : `src/core/contracts/api/finance.ts`, `BudgetOutlook` (l. 162) : champs facultatifs de totaux seulement, comme
  prévu ; `src/backend/modules/finance/index.ts` (module E clos, COORD) : le gestionnaire `'finance.budget'` (l. 17) et un import ;
  `tests/fixtures/avant-ch160/print-workbook.ts` (nouveau) (CH-164). Rien d'autre. *(Orchestrateur, moment A, D-268.)*

### Chevauchements

- L'étape 3 **ne touche pas** `src/backend/modules/access/service.ts` (fuites de `COORD-FUITES-D268`) ni
  `src/backend/modules/finance/service.ts` (fuite 3, l. 63). Aucun ordre imposé. Si la session voit qu'il faut changer le filtre de
  `finance.budget` : demande, après l'intégration de `COORD-FUITES-D268`. *(Orchestrateur, moment A, D-268.)*

### Essais attendus

- Rouges d'abord : `tests/unit/bao8-ressources.test.ts` (valeurs à la main : total terminés compris, restant, sans taux) ;
  `tests/integration/bao8-*.test.ts` en équipe : compte sans `resources.project` (aucun appel, aucun `access.denied`), compte avec
  `resources.project` sans `resources.setRate` (non montré, aucun refus), compte avec les deux (totaux), mode individuel ; e2e
  `bao8-*` (onglet Budget et export). *(Orchestrateur, moment A, D-268.)*
- **Lecteur partiel (relecture du moment A, m7)** : `tests/integration/bao8-*.test.ts`, compte qui lit une partie des éléments du
  projet avec `resources.project` et `resources.setRate` : les totaux viennent de `resources.project`, qui ne compte que les éléments
  lus (`src/backend/modules/resources/service.ts` l. 89-90) ; le filtre de `finance.budget` (`access/service.ts` l. 1532-1536), qui
  ne garde que les lignes et alertes lues, ne doit pas les fausser (totaux égaux au calcul à la main sur les seuls éléments lus).
  *(Orchestrateur, moment A, D-268.)*
- **Mutations (au moins trois)** : (1) `total` pris sans les terminés ; (2) appel de `resources.project` sans lire le droit (un refus
  s'inscrit) ; (3) coût montré 0 sans taux ; (4) option typée appliquée par défaut (l'essai d'égalité rougit contre la brique figée).
  *(Orchestrateur, moment A, D-268.)*

**Règles de la session (D-268)** *(Orchestrateur, moment A, D-268.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

## Relance 1 de l'étape 3 (D-268, consignes d'ORCH)

Consignes de l'orchestrateur, recopiées mot pour mot (2026-11-23). La relecture indépendante (niveau 3) de l'étape 3 est
« conforme avec réserves », sans fuite trouvée. À corriger :

- **m1** : quand la méthode ne configure pas la charge, tout compte lit « Coût des ressources non montré (droit). », même en mode individuel et pour l'administrateur. Cause : `resources.project` rend `cost: null` dans ce cas (`src/backend/modules/resources/service.ts` l. 200 environ), que le gestionnaire prend pour un droit manquant (`src/backend/modules/finance/index.ts` l. 31 environ). L'état `not_configured` (`src/core/finance/budget-outlook.ts` l. 311 environ) n'est jamais atteint par le vrai service. Corrige sans rien révéler : un compte qui a le droit et dont la méthode ne configure pas la charge lit l'état `not_configured` ; un compte sans le droit lit toujours `hidden`, quel que soit l'état réel (il ne doit pas pouvoir distinguer « non configuré », « aucun taux » ou « aucune charge »).
- **m2** : `finance/index.ts` l. 32-34, le `catch` avale toute erreur : une panne de `resources.project` s'affiche « non montré (droit) » à un administrateur. Ce `catch` n'est atteint que par un compte qui a le droit (le droit est lu avant l'appel) : une phrase distincte, sans montant ni nom, est donc sans fuite. Utilise un état existant si l'un convient ; sinon ajoute un état et décris l'ajout de contrat en « Demandes au coordinateur » (la coordination écrit `docs/CONTRACTS.md`). Ne journalise ni montant, ni taux, ni nom.
- **m3** : `budget-outlook.ts` l. 340 environ, l'explication dit à la fois « sur les éléments que votre compte lit » et « total du projet seulement », contradictoire pour un lecteur partiel. Rends la phrase exacte pour chaque cas (lecteur partiel : le prévu des lignes et le coût des ressources portent sur ce que le compte lit, dis-le simplement).
- **m4** : `tests/unit-web/bao8-ressources-ecran.test.ts` l. 75 recopie le texte d'une constante de BAO-16 (`SCREEN_EXPORT_FORMATS_LABELS.xlsx.detail`) : importe la constante au lieu du texte.
- **m5** : ajoute un essai d'intégration de l'état `not_configured` par le vrai service (mode individuel, et administrateur en équipe), et la contre-épreuve : un compte sans le droit lit `hidden` dans le même cas.

Sache aussi : les deux essais `tests/integration/acces-fuites-listes.test.ts` et `tests/integration/acces-fuites-balayage-complet.test.ts` restent rouges sur ta branche (BAO-8-D9) ; la coordination les a déjà alignés dans l'intégration. **Ne les touche pas.** Ne touche pas non plus `src/backend/modules/access/service.ts` (une autre session y travaille). La question 5 (« budget complet ») est posée au propriétaire par la coordination : garde la proposition appliquée telle quelle.

## Demandes au coordinateur

- **BAO-8-D1** (prévue au moment A, comme BAO-22-D1) : ajouter `finance` à `PRINT_MODULES`
  (`src/backend/app/print-gate.ts` l. 42, coordination) pour le PDF du budget. Sans accord : export `.xlsx` seul.
- **BAO-8-D2** (session du 2026-11-19, pour l'étape 4 de BAO-10, rien d'urgent) : le filtre d'accès de `finance.budget`
  (`src/backend/modules/access/service.ts`, cas `'finance.budget'`) garde une ligne par son identifiant, mais pas les
  `linked.sources` (pièces liées venues du paramètre `extra`). Avant de brancher `extra`, soit BAO-10 ne passe que des
  pièces lues par le compte, soit le filtre retire les sources illisibles (zone `access`). À trancher par la coordination.
- **BAO-8-D3** (session du 2026-11-22, étape 2 ; rien de bloquant) : la boîte commune « Exporter… » de BAO-16
  (`src/renderer/components/print/ScreenExportDialog.tsx`, `SCREEN_EXPORT_FORMATS_LABELS.xlsx.detail`) écrit « classeur
  d'une feuille, valeurs en texte » pour tous les écrans ; pour le budget, c'est faux depuis CH-160 (montants en nombres,
  dates en dates). La boîte du budget le corrige par une note, mais les deux phrases se contredisent à l'écran. Proposition :
  une propriété facultative du détail par format dans `ScreenExportProps` (titulaire BAO-16 / coordination).
- **BAO-8-D4** (session du 2026-11-22, étape 2) : `checkFileName` (noms réservés de Windows, « : », noms de programmes) est dans
  le module `documents` (`documents/export-board.ts`), que `finance` ne peut pas importer (frontières). L'export du budget fait
  comme `portfolio.exportDependenciesVsdx`, `surveys`, `meetings` : `prepareExportTarget` seul (extension imposée). Proposition :
  déplacer `checkFileName` dans `src/backend/util/` (titulaire coordination) et l'appeler dans tous les exports.
- **BAO-8-D5** (constat de l'e2e, 2026-11-22 ; défaut connu, Demande BAO-16-D9) : à l'ouverture d'un projet, l'encart
  « Risques » du tableau de bord (`src/renderer/features/risks/RisksCockpitCard.tsx` l. 17) appelle `risks.register` sans lire
  le droit : un compte qui ne lit pas les risques reçoit un refus inscrit au Journal. Ce n'est pas l'export du budget (prouvé
  dans `tests/e2e/bao8-export-budget.spec.ts`), mais la règle « aucun refus pour voir » n'est pas tenue sur ce parcours.

- **BAO-8-D6** (relance 1 de l'étape 2, m5 ; à appliquer par la coordination à l'intégration) : ma base (`789cbb44`) ne
  contient pas BAO-16 relance 6 (aucun `callIfAllowed` dans `RisksCockpitCard.tsx`) ; je ne touche donc pas l'e2e. Sur la
  tête de `claude/scr-integration` qui contient BAO-16 relance 6 (D9), dans `tests/e2e/bao8-export-budget.spec.ts` l. 161-164 :
  remplacer `expect(await deniedSince(page, seq)).toEqual(['risks.register']);` par
  `expect(await deniedSince(page, seq)).toEqual([]);`, et le commentaire des l. 161-163 par : « Aucun refus : ni l'export
  (il n'a demandé ni les risques ni rien de refusé ; sinon le serveur aurait refusé `risks: true`), ni l'encart « Risques »
  du tableau de bord, qui lit le droit avant d'appeler (`callIfAllowed`, BAO-16 relance 6, D9). » Puis rejouer cet e2e.
  Cela clôt aussi BAO-8-D5.
- **BAO-8-D7** (relance 1 de l'étape 2, m3 ; zone COORD, hors de mon passage) : commentaire de `printer` dans
  `src/backend/app/backend-app.ts` l. 67-69, faux depuis D1 (`PRINT_MODULES` = `documents` et `finance`). Phrase corrigée
  proposée : « Imprimeur en PDF du processus principal (`src/main/print-host.ts`, demande L-17) ; sans lui (essais, assistant
  hors ligne), `ctx.print` répond `UNSUPPORTED`. Jamais conservé sur l'application : seuls les modules de
  `PRINT_MODULES` (`src/backend/app/print-gate.ts` : `documents` et `finance`, BAO-8-D1) l'atteignent, par
  `ModuleContext.print`. »

- **BAO-8-D8** (étape 3, D-268 ; titulaire BAO-4) : **réalisé valorisé au budget**. Aucune source ne le rend aujourd'hui
  (`valueActuals`, `src/core/timesheets/valued.ts`, n'est appelée par aucun fichier de `src/`). Forme voulue par BAO-8 : une
  lecture des **totaux valorisés d'un projet**, par exemple `timesheets.valuedTotals({ projectId })`, qui rend
  `{ configured, unit, currency, total: { time, cost, unratedTime }, byYear?: { year, time, cost, unratedTime }[] } | null` :
  - `null` (jamais un refus, rien au Journal) pour un compte sans le droit des taux (`resources.setRate` sur l'espace), comme
    `cost` de `resources.project` ;
  - seulement les temps des éléments que le compte lit ; **aucune personne, aucun taux, aucun montant par élément ni par
    jour** (un seul temps daté d'une seule personne donnerait son taux) ;
  - temps sans taux appliqué compté à part (`unratedTime`), jamais valorisé à 0 ;
  - si le module `timesheets` déclare ses méthodes non captées, la lecture ne doit être appelée par le budget que dans
    l'opération `finance.budget` ou `finance.exportBudget` (garde déjà en place, voir le journal du 2026-11-23).
  En attendant : `outlook.resources.valuedActual = { value: null, message: « Réalisé valorisé non relié dans cette version. » }`,
  aucun montant. Le champ est prêt à recevoir la valeur.
- **BAO-8-D9** (étape 3, D-268 ; zone `access`, essais d'une autre zone devenus rouges pour une raison voulue) : depuis
  l'étape 3, la réponse de `finance.budget` **dépend du droit des taux** (`outlook.resources` : « non calculé (aucun taux) »
  en mode individuel, « non montré (droit) » pour un lecteur de tout l'espace sans `resources.setRate`). Deux essais comparent
  encore la réponse entière d'un lecteur de tout l'espace à celle du mode individuel :
  - `tests/integration/acces-fuites-listes.test.ts` l. 247-258 (« mode individuel, administrateur, lecteur de tout l'espace et
    lecteur de chaque objet : réponses inchangées ») : échec sur `budget.outlook.resources` pour Lou (l. 252) ; Tom (l. 258)
    aura la même différence ;
  - `tests/integration/acces-fuites-balayage-complet.test.ts` l. 583-587 (boucle « Lecteur de tout l'espace : mêmes réponses
    que le mode individuel ») : `finance.budget`.
  Proposition : dans ces deux comparaisons, comparer `finance.budget` **hors `outlook.resources`**, et ajouter que ce champ
  vaut `status: 'hidden'`, tous montants `null`, pour le lecteur sans le droit des taux (c'est la règle voulue, pas une
  fuite : le lecteur reçoit moins, jamais plus). L'administrateur (l. 250), lui, reçoit la même réponse que le mode
  individuel. Je n'ai pas touché ces fichiers.
- **BAO-8-D10** (constat de l'étape 3, pour tous les essais « aucun refus inscrit ») : un refus identique (même compte, même
  méthode, même projet) n'est pas réinscrit pendant `DENIAL_REPEAT_MS` (`src/backend/modules/access/service.ts`,
  `recordDenial`). Un essai qui provoque d'abord le refus par un appel direct, puis compte les refus autour du parcours
  essayé, ne voit donc **pas** un second appel refusé : ma mutation « appel sans lire le droit » a d'abord survécu pour
  cette raison (essai corrigé : aucun appel direct avant la mesure, contre-épreuve après). À vérifier dans les autres essais
  de ce modèle (par exemple `bao5-ressources.test.ts`, `bao8-export.test.ts`).

- **BAO-8-D11** (relance 1 de l'étape 3, m2 ; **ajout de contrat à inscrire par la coordination** dans `docs/CONTRACTS.md`) :
  `src/core/contracts/api/finance.ts`, type `BudgetResourcesStatus` : valeur nouvelle **`'unavailable'`** (« Coût des ressources
  non lu : sa lecture a échoué. »). Aucun état existant ne convenait (`hidden` dit un droit manquant ; `no_rate`, `no_load`,
  `not_configured` disent un état réel du projet). Ajout seul : aucune valeur ni aucun champ existant ne change ; comme pour
  tout état hors `shown`, `unit`, `total`, `remaining`, `complete` sont `null`. Rendu **seulement** à un compte qui lit
  `resources.project` sur le projet et dont l'aperçu des permissions sur l'espace accorde `resources.setRate` ; tout autre
  compte lit `hidden`. Écran et export n'ont pas changé (ils rendent la phrase du serveur pour tout état hors `shown`).
  Aides pures nouvelles de `src/core/finance/budget-outlook.ts` (fichier du chantier) : `resourceCostForBudget`,
  `ratesReadable` ; `withResourcesOutlook` et `resourcesOutlook` reçoivent une option facultative `unavailable`.
- **BAO-8-D12** (relance 1, m3 ; zone `access`, constat) : la consigne m3 dit que, pour un lecteur partiel, « le prévu des
  lignes et le coût des ressources portent sur ce que le compte lit ». **Vérifié sur le vrai service, ce n'est pas le cas du
  prévu** : `finance.budget` calcule ses totaux sur toutes les lignes du projet (`finance/service.ts`, `budget`), et le filtre
  d'accès (`access/service.ts`, cas `'finance.budget'`) retire les lignes et alertes illisibles **sans recalculer les totaux**
  (essai : compte qui lit « Licences » 2 000 € et pas « Matériel » 1 000 € → `totals.planned` = 3 000). J'ai donc écrit la
  phrase exacte (« le total prévu compte toutes les lignes du budget du projet ; le coût des ressources ne compte que les
  éléments que votre compte lit »), sans toucher ce filtre. À trancher par la coordination : ce total du projet rendu à un
  lecteur partiel est-il voulu (limite déjà écrite à l'étape 1) ? Si le filtre recalcule un jour les totaux, l'essai
  « lecteur partiel (relance 1, m3) » rougira et la phrase sera à reprendre.
- **BAO-8-D13** (relance 1, constat ; essai de BAO-5 instable) : `tests/integration/bao5-relance1.test.ts` l. 93 cherche
  « 457 » et « 311 » dans le JSON entier de `resources.project`, qui contient des identifiants tirés au hasard : échec vu une
  fois (« itemId … d260eb911457 »), réussi au rejeu seul. Proposition : chercher ces nombres hors des identifiants (comme
  `expectHidden` de `bao8-ressources.test.ts`, qui retire les lignes), ou choisir des taux non numériques en hexadécimal.
- **BAO-8-D14** (relance 1, m2, constat ; zone `src/backend/api/`) : quand `resources.project` échoue, appelée par le budget,
  le serveur écrit lui-même sur sa sortie d'erreur la ligne « [api] resources.project » suivie de l'erreur (vu dans la sortie
  des essais : « [api] resources.project Error: panne Marie Durand 450 », texte de ma panne simulée). Le gestionnaire du budget
  n'écrit rien, mais si le texte d'une vraie erreur de `resources` portait un nom ou un taux, cette ligne commune le porterait.
  À voir par la coordination (même ligne pour tout appel en échec, budget ou non).

## Questions au propriétaire

1. **Atterrissage sans montant saisi.** Proposition appliquée en attendant : le plus grand de prévu, engagé et réalisé de la
   ligne, et un champ « Atterrissage » facultatif pour saisir une autre valeur. Autre choix : réalisé + reste à engager.
2. **Plusieurs années.** Proposition appliquée : chaque ligne compte pour l'année civile de sa date ; une dépense sur deux
   ans se saisit en deux lignes. Pas d'exercice décalé ni d'enveloppe par année dans cette tranche. Voulez-vous une enveloppe
   par année (plafond annuel) ?
3. **Investissement et fonctionnement, et forme de l'export.** Proposition appliquée : la nature est un champ liste de la
   méthode (exemple fourni « Investissement », « Fonctionnement », modifiable dans le Studio) ; l'Excel a une seule feuille
   par blocs. Autre choix : une feuille par bloc (demande une aide nouvelle du classeur). Dans le classeur, les montants
   sont écrits en **texte** (brique commune) : Excel ne peut pas les additionner. Est-ce acceptable, ou faut-il des
   nombres (demande à la brique de BAO-16) ?
   *Répondue pour la forme des cellules (D-267, réponse 2) : montants en nombres au format de la devise, dates en dates,
   textes en texte — appliqué à l'étape 2 (session du 2026-11-22). « Une seule feuille par blocs » reste appliquée en attendant.*
4. **« Reste à faire » du budget.** Proposition appliquée : reste à engager (prévu − engagé) ; le reste à payer
   (engagé − réalisé) est montré à côté. Autre choix : reste à réaliser (engagé non payé) comme seul « reste à faire ».
5. **« Budget complet » (étape 3).** Proposition appliquée en attendant : budget complet = **total prévu des lignes + coût
   prévu des ressources** (éléments terminés compris), montré à part, sans changer ni les totaux des lignes, ni
   l'atterrissage, ni les alertes ; l'écran dit que le coût de personnes déjà compté dans une ligne du budget y est compté
   deux fois. Autres choix : atterrissage des lignes + coût des ressources ; ou ne montrer que le coût des ressources, sans
   total « budget complet ». Faut-il aussi une alerte quand le budget complet dépasse l'enveloppe (aucune aujourd'hui) ?

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
- 2026-11-19 — **session BAO-8, étape 1 livrée sur la branche** (pas encore intégrée ni vérifiée sur le produit assemblé
  par l'orchestrateur). Étapes 2 (export, attend BAO-16 étape 1 et BAO-8-D1) et 3 (niveau 3, après BAO-5 et BAO-4) non
  commencées ; `forecastField` non livré (attend IA-REF et le passage sur `classes.ts`).
  - **UC** : UC-18 (prévision du budget : atterrissage, reste à engager, reste à payer, écart, par année, par nature).
    UC-17 et UC-19 : rien ici.
  - **Règles de calcul** écrites et commitées avant le code (section « Règles de calcul retenues pour l'étape 1 »).
  - **Fichiers attribués** : `src/core/finance/budget.ts` (paramètre `extra`, appel de la prévision ; rien d'autre ne
    change), `src/core/finance/budget-outlook.ts` (nouveau ; un seul objet de paramètres par fonction),
    `src/renderer/features/finance/BudgetTab.tsx`, `src/renderer/features/finance/BudgetOutlookSection.tsx` (nouveau),
    `tests/unit/bao8-prevision.test.ts`, `tests/unit-web/bao8-prevision-ecran.test.ts`, `tests/e2e/bao8-budget-complet.spec.ts`,
    cette fiche.
  - **Fichiers partagés (ajouts seulement)** : `src/core/finance/config.ts` (`dateField`, `natureField` dans
    `BudgetTypeConfigSchema` et leurs deux contrôles dans la partie budget) ; `src/core/finance/index.ts`
    (`export * from './budget-outlook'`) ; `src/core/finance/recommended.ts` (champ `nature` « Investissement /
    Fonctionnement » au type d'exemple, `natureField: 'nature'` au bloc) ; `docs/guide/06-risques-budget.md` (sections
    « Prévision du budget » et « Par année et par nature » après « Graphiques du budget »). `finance.css` : **aucun
    ajout** (voir limites).
  - **Passages bornés** : `src/core/contracts/api/finance.ts` (ajouts : `dateField?`, `natureField?` ; champs facultatifs
    de `BudgetLine` `date`, `year`, `nature`, `natureLabel`, `forecast`, `toCommit`, `toPay`, **et en plus** de la liste
    `forecastVariance` (écart par ligne, demandé par « Résultats attendus ») et `linked` (effet du paramètre `extra`) ;
    types `BudgetLinkedAmounts`, `BudgetExtra`, `BudgetOutlookAmounts`, `BudgetOutlookGroup`, `BudgetOutlookAlert`,
    `BudgetOutlook` ; `outlook?` dans `BudgetSummary`) ; `src/renderer/features/studio/ModulesEditor.tsx` (deux
    `FieldSelect` « Date de la ligne » et « Nature (liste) » après celui de la catégorie ; le troisième, « Atterrissage
    saisi », viendra avec `forecastField`). Non touchés : `classes.ts`, `catalog.ts`, `backend/modules/finance/index.ts`,
    `fields-help.tsx` (facultatif, non fait).
  - **Vérifications exécutées** :
    - essais rouges d'abord : `npx vitest run tests/unit/bao8-prevision.test.ts` → 18 échecs, 2 réussis (les deux
      attendus : `forecastField` déjà refusé, `extra` absent) ; puis 20/20 verts ;
    - mutations tuées (5) : ligne annulée comptée (8 échecs), `max` remplacé par le prévu (8), année lue par
      `new Date(…).getFullYear()` sous fuseau UTC−3 (4), reste à payer non ramené à 0 (5), alerte « au-delà du prévu »
      supprimée (1) ;
    - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : conformes ;
    - `npx vitest run tests/unit tests/unit-web` + intégration `finance`, `portfolio-bench`, `baselines-cost`,
      `acces-fuites-listes`, `acces-fuites-balayage-complet`, `acces-fuites-charge-colonnes`, `sec2c-journal`,
      `sync-dossier-recuperation`, `ia-anon-etape1`, `ia-anon-etape5`, `ap-t15-donnees-ia`, `imports-saved-mappings`,
      `access-exports-l18` : 10 648 réussis, 75 ignorés, 15 échoués. Échecs : 1 de BAO-8 (`ui-sombre-clair-identique`,
      `finance.css`, corrigé ensuite et rejoué vert) ; 14 sans lien (`one-wasm-component`, `one-wasm-parity`,
      `formats-pieces`, `formats-matrix` : composant ONE/wasm non construit dans ce conteneur, `build/one/win32-x64`
      absent). Rejoués aussi auparavant, verts : `sync-dossier-recuperation-renvoi`, `portfolio-perf` (mesure ignorée sans
      `PORTFOLIO_BENCH`), `acces-fuites-executions-assistant`, `risks`, `res-pers-charge`, `cal-*` ;
    - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur
      `bao8-budget-complet.spec.ts`, `finance.spec.ts`, `budget-import.spec.ts`, `bao-6-graphiques.spec.ts`,
      `studio-2.spec.ts` : 7/7 réussis (Linux ; Windows non vérifié). Captures regardées : section « Prévision »,
      tableau par année, colonnes des lignes ;
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` au début et à la fin : aucun chevauchement.
  - **Limites** : les ventilations par année et par nature comptent toutes les lignes, même illisibles pour un compte
    d'équipe (comme `byCategory`, écrit au guide) ; l'atterrissage n'est pas une série du graphique (pas de ton propre) ;
    l'essai UI-SOMBRE fige toute feuille CSS existante, donc les classes `finance-outlook-` prévues n'ont pas été
    ajoutées : l'écran réemploie les classes existantes (une règle nouvelle dans `finance.css` demanderait une entrée
    dans `ADDED_OK` de cet essai, hors de mes fichiers) ; le fuseau du cas B de la fiche est inexact (le décalage par
    `new Date('2027-01-01')` se produit à l'ouest d'UTC, pas en UTC+1) : l'essai force UTC−3 ; suite vitest complète non
    passée en entier (au-delà de dix minutes dans ce conteneur).
  - **Décisions ouvertes** : questions 1 à 4 au propriétaire (règles appliquées en attendant, dites à l'écran) ; lecture
    tranchée du « `null` » des restes (voir les règles) à confirmer par la coordination ; BAO-8-D1 ; BAO-8-D2 (sources
    liées et filtre d'accès, pour BAO-10).
- 2026-11-19 — **Relance 1 (étape 1 seulement ; étapes 2 et 3 non permises, non touchées)**, suite à la relecture adverse
  indépendante (« à corriger (léger) »). Rien de nouveau n'est intégré ni vérifié sur le produit assemblé.
  - **Point 1 — écart à l'atterrissage et lignes dont le type ne suit pas le prévu** : fait.
    `src/core/finance/budget-outlook.ts` l. 193-206 : l'explication de l'écart dit « N lignes dont le type ne suit pas le
    prévu, non comptées » (comme les restes) et ajoute aussi les lignes annulées exclues. Choix de la session (proposition) :
    quand au moins une ligne est non comptée, « (marge attendue) » n'est plus affirmé, car l'alerte peut dire que
    l'atterrissage dépasse le prévu ; il reste affiché sinon. Essai à deux types (K sans `plannedField`) :
    `tests/unit/bao8-prevision.test.ts`, section « type qui ne suit pas le prévu » (atterrissage 2 090, écart −550, phrase
    lue, sans « marge attendue » à écart 0 avec alerte).
  - **Point 2 — mineurs** :
    - nature hors liste : `budget-outlook.ts` l. 140-141, libellé « Valeur hors liste » (jamais la valeur brute) ; essai
      « nature hors liste ».
    - essai « existants inchangés » : `bao8-prevision.test.ts` (test « les totaux, alertes… ne bougent pas ») compare à des
      valeurs écrites à la main (totaux 1 500 / 1 600 / 950, quatre alertes, écarts −100 et 550), plus à la comparaison des
      deux méthodes ; l'assertion vide `[o1, l1].length` est retirée. Première écriture à la main fausse (alertes, écart
      engagé : 1 500 − 1 600 = −100), corrigée avant de passer ; cet essai décrit un comportement existant, donc vert dès
      qu'il est juste (pas de rouge possible sur ce seul essai).
    - `TZ` : `bao8-prevision.test.ts` l. 9-20 (`beforeAll` / `afterAll`, valeur restaurée, comme `cal-d-integration`). Les
      calculs des deux blocs « cas A à E » et « projet » sont déplacés dans `beforeAll` : sinon ils s'exécutaient à la
      collecte, avant le fuseau. Mutation « année lue par `new Date(…).getFullYear()` » rejouée : 4 échecs, donc toujours tuée.
    - guillemets simples : `BudgetOutlookSection.tsx` (hors attributs JSX, comme le reste du renderer) ; essai de source.
    - choix des colonnes une seule fois : `outlookColumns(summary)` dans `BudgetOutlookSection.tsx` (clé de groupe `key` et
      clé de ligne `lineKey`), utilisé par les tableaux de groupes et par `BudgetTab.tsx` l. 112 ; le bloc en double de
      `BudgetTab.tsx` est supprimé.
    - colonne « Année » : `hasLineDates(summary)` (`BudgetOutlookSection.tsx`), `BudgetTab.tsx` l. 113, 180, 209 : seulement
      si une ligne a une date.
    - `finance-capacity-unit.spec.ts` rejoué : vert (voir ci-dessous).
  - **Contrat** : `forecastVariance`, `linked`, `BudgetLinkedAmounts`, `natureConfigured` conservés (pris en acte par
    l'orchestrateur). Non touchés : D1, D2, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`, `.github/`.
  - **Environnement** : `node_modules` était absent du conteneur ; `npm ci --ignore-scripts` exécuté (hors dépôt suivi). Le
    typecheck « de début » n'avait donc rien prouvé ; ceux-ci sont faits après installation.
  - **Commandes exécutées (décomptes recopiés de la sortie)** :
    - début : `npm run typecheck` sans erreur (après installation) ; `check-overlaps.mjs --statique --chantier BAO-8` :
      « aucun chevauchement trouvé » ;
    - rouge : `npx vitest run tests/unit/bao8-prevision.test.ts` → 4 échoués, 19 réussis (23) ; puis, après correction de mon
      écriture à la main, 3 échecs attendus ; `tests/unit-web/bao8-prevision-ecran.test.ts` → 4 échoués (`outlookColumns` et
      `hasLineDates` absents, `BudgetTab` redéfinit les colonnes, guillemets doubles) ;
    - vert : `bao8-prevision.test.ts` + `bao8-prevision-ecran.test.ts` → 2 fichiers, 33 réussis ;
    - rejoués : `tests/unit/finance.test.ts`, `tests/integration/finance.test.ts`, `portfolio-bench`, `aud-3-trous`,
      `acces-fuites-listes`, `bao-6-graphiques`, `ux-comprendre-les-champs`, `bao8-*` → 9 fichiers, 141 réussis, 3 ignorés ;
      `ui-sombre-clair-identique` et `ui-sombre-couleurs` → 2 fichiers, 308 réussis ;
    - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `finance-capacity-unit.spec.ts`,
      `bao8-budget-complet.spec.ts`, `finance.spec.ts` → 4 réussis (Linux ; Windows non vérifié) ;
    - fin : `npm run typecheck` sans erreur ; `npm run lint:boundaries` conformes ; `check-overlaps.mjs --statique
      --chantier BAO-8` : aucun chevauchement trouvé.
  - **Limites** : suite vitest complète non rejouée ; échecs du lecteur OneNote (`build/one` absent) non touchés ; aucune
    capture d'écran regardée pour la colonne « Année » masquée (couverte par l'essai de la fonction et de la source).
- 2026-11-22 — **Relance D-267, étape 2 (export du budget) livrée sur la branche**, partie de `claude/scr-integration`
  (`0e4d750c`). Pas encore intégrée ni vérifiée sur le produit assemblé par l'orchestrateur. Étape 3 non touchée (attend
  BAO-5 étape 2). Q1, Q2, Q4 toujours ouvertes : seules les règles « en attendant » sont appliquées.
  - **UC** : UC-18 (export du budget en `.xlsx` et en PDF) ; UC-17 en lecture (registre des risques repris si demandé et
    lu). Aucun UC clos.
  - **Fait, point par point** :
    - `finance.exportBudget` : PDF (A4 paysage) ou `.xlsx` ; destination par `prepareExportTarget` / `writeExportFile`
      (jamais dans l'espace, remplacement seulement confirmé, dossier absent refusé, extension imposée, dossier refusé) ;
      lectures par `ctx.app.call` sous les droits : `projects.get`, `finance.budget`, et `risks.register` (tous les
      risques, un appel par type) **seulement** si `risks: true`. Sans imprimeur : `UNSUPPORTED`, rien d'écrit.
    - Un seul document (`budgetExportDocument`, noyau) : chiffres, prévision, alertes (du budget, puis de prévision),
      par année, par nature (si configurée), par catégorie, par état, lignes, explications, puis un tableau par registre
      de risques. Valeur absente « — ». Atterrissage calculé (Q1), reste à engager et reste à payer côte à côte (Q4),
      par année civile sans enveloppe par année (Q2) ; aucune colonne « Atterrissage saisi ».
    - Cellules typées (D-267, réponse 2) : montant → nombre au format de la devise du budget (`BudgetSummary.currency`,
      `#,##0.00\ "€"` pour « € », `"USD"` pour « USD ») ; date de ligne → date (`dd/mm/yyyy`) ; *(relance 1, m2 : nombre
      de lignes, année et criticité → nombre au style général ; échéance du traitement → date ; voir le journal)* ; les
      libellés en texte (« =1+1 » compris, jamais une formule). Le PDF garde le texte mis en forme de la même cellule. Pourcentage : pris en
      charge par la brique, non employé par le budget (aucun pourcentage dans le `BudgetSummary`).
    - D1 (CH-159) : `finance` dans `PRINT_MODULES` ; en-tête et message du refus corrigés (« Seuls les modules des
      documents et du budget peuvent imprimer en PDF. ») ; `tests/unit/print-gate.test.ts` : deux titres et un cas.
    - CH-160 : option additive `printWorkbook(doc, sheetName?, typed?)`. Styles écrits par `print-workbook.ts` (un
      `xl/styles.xml` propre à l'option : montant, date, pourcentage) ; valeurs écrites par `editSheetXml` **inchangé**
      (cellules vides stylées en départ, dont il garde le style ; date convertie par son `dateToSerial`). Sans l'option :
      classeurs du tableau de bord et du portefeuille égaux à l'octet (empreintes relevées **avant** toute modification,
      commit `33a92e7`). Rien de changé en zone CF.
    - Écran : « Exporter… » dans la barre de l'onglet (boîte commune `ScreenExportButton` de BAO-16, montrée par
      `permissionFor`) ; case « Inclure les risques » seulement si le compte peut exporter et lit le registre ; droit relu
      au clic avant d'envoyer `risks: true`.
    - Règle unique des colonnes : `outlookColumns` et `hasLineDates` déplacées dans `src/core/finance/budget-export.ts`
      (l'écran les réexporte, `BudgetOutlookSection.tsx`) : l'écran et l'export ont les mêmes colonnes.
    - Guide : section « Exporter le budget » sous « Par année et par nature ».
  - **Fichiers attribués** : `src/core/finance/budget-export.ts` (nouveau), `src/backend/modules/finance/budget-export.ts`
    (nouveau), `src/renderer/features/finance/BudgetExportButton.tsx` (nouveau), `BudgetTab.tsx` (import et bouton),
    `BudgetOutlookSection.tsx` (réexport de la règle), `tests/unit/bao8-export.test.ts`, `tests/unit/bao8-classeur-egalite.test.ts`,
    `tests/integration/bao8-export.test.ts`, `tests/unit-web/bao8-export-ecran.test.ts`, `tests/e2e/bao8-export-budget.spec.ts`,
    cette fiche.
  - **Fichiers partagés (ajouts seulement)** : `src/core/finance/index.ts` (`export * from './budget-export'`) ;
    `docs/guide/06-risques-budget.md` (section nouvelle).
  - **Passages bornés** : `print-gate.ts` et `tests/unit/print-gate.test.ts` (CH-159) ; `print-workbook.ts` (CH-160) ;
    `catalog.ts` (bloc `// --- BAO-8` entre `finance.setCapacity` et le commentaire de BAO-10 :
    `r('Exporter le budget (exige aussi « Lire le budget »)', 'finance', project())`) ; `contracts/api/finance.ts` (entrée
    `'finance.exportBudget'` à la fin de `financeParams` et de `FinanceResults`, résultat `ScreenExportResult` et formats
    `SCREEN_EXPORT_FORMATS` repris du contrat de BAO-16, une ligne d'import) ; `backend/modules/finance/index.ts` (import et
    une ligne de gestionnaire).
  - **Commandes exécutées (décomptes recopiés de la sortie)** :
    - empreintes « avant » : `npx vitest run tests/unit/bao8-classeur-egalite.test.ts` sur l'arbre non modifié → 2 réussis,
      commit `33a92e7` avant tout code ;
    - rouge : `npx vitest run tests/unit/bao8-export.test.ts tests/unit/print-gate.test.ts tests/integration/bao8-export.test.ts`
      → 3 fichiers échoués ; 11 échoués, 4 réussis (`budget-export` introuvable ; « Opération inconnue :
      finance.exportBudget » ; « Seul le module des documents peut imprimer en PDF ») ;
    - vert : les mêmes + `bao8-classeur-egalite` → 22 réussis (unitaires), 8 réussis (intégration) ;
    - mutations (5, toutes tuées) : (1) montant écrit en texte → 5 échecs ; (2) option typée par défaut pour tous les
      appelants → 2 échecs (égalité à l'octet du tableau de bord et du portefeuille) ; (3) date écrite en texte → 3 échecs ;
      (4) `finance` retiré de `PRINT_MODULES` → 5 échecs ; (5) risques envoyés sans relire le droit → 2 échecs
      (`unit-web`). L'essai `unit-web` a été écrit après le composant : sa preuve est la mutation (5), pas une sortie rouge ;
    - rejeu ciblé : `bao8-*`, `print-gate`, `presets-sans-assistant`, `access`, `access-exports-l18`, `capture-precablage`,
      `f3b-garde-inventaire`, `sync-capacites-declarations`, `bao-16-*` (unit, intégration, unit-web), `finance` (unit et
      intégration), `portfolio-bench`, `aud-3-trous`, `acces-fuites-listes`, `acces-fuites-balayage-complet`,
      `bao-6-graphiques`, `ux-comprendre-les-champs`, `ui-plural-unique` → 32 fichiers, 482 réussis, 3 ignorés ;
    - `npx vitest run tests/unit tests/unit-web` (entier) → 1 032 fichiers réussis, 4 échoués ; 12 690 tests réussis,
      14 échoués, 72 ignorés. Les 14 échecs : `one-wasm-component`, `one-wasm-parity`, `formats-pieces`, `formats-matrix`
      (composant ONE/wasm non construit dans ce conteneur, `build/one` absent), les mêmes qu'à l'étape 1 ;
    - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `bao8-export-budget.spec.ts`,
      `bao8-budget-complet.spec.ts`, `finance.spec.ts`, `bao-16-tableau-de-bord.spec.ts`, `bao-16-portefeuille.spec.ts`,
      `print-port.spec.ts` → 8 réussis (Linux ; Windows non vérifié). Capture regardée : boîte « Exporter le budget ».
      Premiers passages de l'e2e nouveau rouges pour des raisons d'essai (titre du PDF relu par `pdfjs-dist`, droits du
      compte d'équipe sans le groupe `items`), puis le constat BAO-8-D5 (ci-dessous) ;
    - fin : `npm run typecheck` sans erreur ; `npm run lint:boundaries` conformes ; `check-overlaps.mjs --statique
      --chantier BAO-8` : aucun chevauchement trouvé.
  - **Limites** : la boîte commune dit « valeurs en texte » pour Excel, que la note du budget contredit (BAO-8-D3) ;
    `checkFileName` non appelé (BAO-8-D4) ; en e2e, un refus `risks.register` est inscrit à l'ouverture du projet par
    l'encart « Risques » du tableau de bord, pas par l'export (BAO-8-D5) ; totaux, ventilations et explications restent
    ceux du projet entier pour un lecteur partiel (limite déjà écrite, D9) ; ~~nombres de lignes, années et criticités
    restent du texte dans le classeur~~ (levée à la relance 1, m2 : chaque cellule garde son type) ; une seule feuille (question 3, forme) ;
    Windows non vérifié.
  - **Décisions ouvertes** : Q1, Q2, Q4 au propriétaire ; BAO-8-D2 à D5 à la coordination ; relecture de niveau 3 du
    passage D1 prévue par la fiche.
- 2026-11-22 — **Relance 1 de l'étape 2 (relecture de niveau 3 : m2, m6, m5, m3)**, partie de la tête `789cbb44`. Pas
  encore intégrée ni vérifiée sur le produit assemblé par l'orchestrateur. D3 et D4 restent ouvertes (non traitées).
  - **UC** : UC-18 (export du budget) ; UC-17 en lecture. Aucun UC clos.
  - **m2 — chaque cellule garde son type** (D-267, réponse 2) :
    - `print-workbook.ts` (passage CH-160, additif) : valeur typée nouvelle `{ kind: 'number' }`, écrite en nombre au style
      général (style 0, sans format) ; nombre non fini refusé comme un montant. Sans l'option, rien ne change (égalité à
      l'octet rejouée : `bao8-classeur-egalite` vert).
    - `budget-export.ts` (noyau) : nombre de lignes (tous les tableaux groupés) → nombre ; année (groupe « Par année » et
      colonne « Année » des lignes) → nombre entier, « Sans année » et « — » restent du texte ; criticité d'un risque →
      nombre ; colonnes de traitement typées selon le champ de la méthode (champ `date` → date : l'« Échéance du
      traitement » ; champ `number` → nombre ; tout autre champ → texte, même s'il ressemble à une date). Entrée nouvelle
      facultative `method` ; le service (`backend/.../budget-export.ts`) passe `detail.method.definition` (déjà lu par
      `projects.get`, aucune lecture de plus).
    - Fiche, guide (`06-risques-budget.md`, seulement le paragraphe « chaque cellule garde son type » de la section
      « Exporter le budget » de BAO-8) et note de la boîte (`BudgetExportButton.tsx`) mis d'accord avec le code.
  - **m6 — injection** : essais unitaires et d'intégration (API réelle) : libellés `<script>alert(1)</script>` et
    `<img src=x onerror=alert(1)>` (titre de ligne, catégorie, nom du projet, titre et responsable d'un risque) échappés dans
    le HTML envoyé à l'imprimeur ; libellés `+33`, `-5`, `@SUM(A1)`, `=cmd|' /C calc'!A0` écrits en `inlineStr`, aucune
    `<f>` dans la feuille, relus tels quels par le lecteur du produit.
  - **m5** : BAO-16 relance 6 absente de ma base → demande **BAO-8-D6** (correction écrite), e2e non touché.
  - **m3** : phrase corrigée de `backend-app.ts` l. 67-69 → demande **BAO-8-D7**.
  - **Fichiers modifiés** : `src/core/documents/print-workbook.ts` (CH-160), `src/core/finance/budget-export.ts`,
    `src/backend/modules/finance/budget-export.ts`, `src/renderer/features/finance/BudgetExportButton.tsx`,
    `tests/unit/bao8-export.test.ts`, `tests/integration/bao8-export.test.ts`, `docs/guide/06-risques-budget.md` (passage
    BAO-8 seulement), cette fiche.
  - **Commandes exécutées (décomptes recopiés de la sortie)** :
    - rouge : `npx vitest run tests/unit/bao8-export.test.ts` → 4 échoués, 13 réussis (nombre au style général ; criticité
      en nombre ; nombre de lignes et année ; échéance en date) ; `npx vitest run tests/integration/bao8-export.test.ts` →
      1 échoué, 9 réussis (« A25: expected 'inlineStr' to be null »). Les essais d'injection étaient verts dès l'écriture
      (l'échappement existait) : leur preuve est les mutations (8) et (9) ;
    - vert : les mêmes → 17 réussis ; 10 réussis ;
    - mutations (9, toutes tuées, une par type) : (1) nombre au style du montant ; (2) nombre de lignes en texte ; (3) année
      d'une ligne en texte ; (4) année d'un groupe en texte ; (5) criticité en texte ; (6) échéance en texte ; (7) champ
      non `number` typé en nombre ; (8) PDF sans échappement (`print-html.ts`, temporaire) ; (9) libellé « = + - @ » écrit en
      formule (`xlsx-sheet.ts`, temporaire) → chaque fois au moins 1 échec ; fichiers rétablis (`git diff` vide sur eux) ;
    - rejeu : `bao8-*` (unit, intégration, unit-web), `bao-16-*` (unit, intégration), `print-gate`, `finance` (unit et
      intégration) → 16 fichiers, 222 réussis ;
    - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-export-budget.spec.ts
      tests/e2e/bao8-budget-complet.spec.ts` → 2 réussis (Linux) ;
    - `npm run typecheck` sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture : conformes ».
  - **Limites** : l'échéance est relue depuis le texte d'affichage (`JJ/MM/AAAA` de `displayValue`), le contrat du registre
    ne portant pas la valeur brute ; une date qui ne se relit pas reste du texte. Suite vitest complète non rejouée ;
    `scripts/check-overlaps.mjs` absent de la branche (non exécuté) ; Windows non vérifié.
  - **Décisions ouvertes** : Q1, Q2, Q4 au propriétaire ; BAO-8-D2 à D7 à la coordination.

- 2026-11-22 — **annonce de BAO-16 (relance 7), réponse à la demande D3** : la boîte commune « Exporter… »
  (`src/renderer/components/print/ScreenExportDialog.tsx`) reçoit `formatDetails?: Partial<Record<ScreenExportFormat, string>>`,
  facultatif, passé par l'appelant (`ScreenExportButton` le transmet) : le détail donné remplace, pour ce format seul, celui
  de `SCREEN_EXPORT_FORMATS_LABELS` (`xlsx` : « classeur d’une feuille, valeurs en texte »). La boîte du budget peut donc
  passer `formatDetails={{ xlsx: '…' }}` pour dire ses cellules typées (CH-160) ; le texte reste à écrire par BAO-8.
  Tableau de bord et portefeuille inchangés. Preuve : `tests/unit-web/bao-16-export-detail-format.test.ts` (3 cas) ; branche
  `claude/bao-16-exports` (journal de la fiche BAO-16).

### 2026-11-23 — coordination, intégration D-267

- **D6 faite** par la coordination (`43729113`) : `tests/e2e/bao8-export-budget.spec.ts` attend `toEqual([])` depuis BAO-16-D9.
- **D7 faite** par la coordination (`43729113`) : commentaire de `src/backend/app/backend-app.ts` l. 67-69 corrigé.
- `tests/unit/bao8-classeur-egalite.test.ts` : empreinte du tableau de bord relevée de nouveau (cause : BAO-7 `593ba067`, météo « non lue » ; la brique n'y est pour rien, prouvé par la relecture). Suite proposée : comparer à la brique d'avant l'option, figée dans `tests/fixtures/`, plutôt qu'à une empreinte (étape 3).
- Reste à BAO-8 (étape 3) : passer `formatDetails` à la boîte d'export du budget (D3, désormais possible depuis BAO-16 relance 7), pour qu'elle ne dise plus « valeurs en texte ».

### 2026-11-23 — session BAO-8, relance D-268 : étape 3 livrée sur la branche

Partie de la tête de `claude/scr-integration` (`374a9479`). **Pas encore intégrée ni vérifiée sur le produit assemblé par
l'orchestrateur.** Aucun rôle ni droit changé ; `catalog.ts`, `access/service.ts`, `finance/service.ts` non touchés.

- **UC** : UC-18 (coût des ressources au budget, en totaux). Aucun UC clos.
- **Fait, point par point** :
  - **Coût des ressources dans `finance.budget`** (`outlook.resources`, champ facultatif) : coût prévu = `total.cost` de
    `resources.project` (terminés compris, R-a3), coût restant = `remaining.cost`, charge et charge sans taux des deux
    totaux, « budget complet » = total prévu des lignes + coût prévu (à part). **Totaux seulement** : le calcul pur
    (`resourcesOutlook`, `withResourcesOutlook`, `src/core/finance/budget-outlook.ts`) ne reçoit qu'un type réduit
    (`ResourceCostTotals` : `configured`, `unit`, `total`, `remaining`) et recopie les nombres un par un ; ni `people`, ni
    `items`, ni `notApplied`, ni les explications de BAO-5 (elles citent des taux). Totaux des lignes, écarts, alertes,
    atterrissage (Q1), ventilations, explications et portefeuille **inchangés** (essai `toEqual` hors `resources`).
  - **Droit lu d'abord** (gestionnaire `'finance.budget'`, `src/backend/modules/finance/index.ts`) :
    `access.myPermissions` ; sans `resources.project` entière (`always` ou `granted` ; `partial` vaut non, choix prudent)
    sur le projet : **aucun appel** ; sinon `ctx.app.call('resources.project')` et son `cost` (`null` sans
    `resources.setRate`). Dans les deux cas sans droit : même état `hidden`, même phrase « Coût des ressources non montré
    (droit). », tous montants `null`, unité `null` — la réponse ne dit pas lequel des deux droits manque, ni s'il existe
    des taux. Un échec de cette lecture facultative vaut « non montré » (le budget reste lu).
  - **Sans taux** : charge non nulle, coût 0, charge sans taux = charge → « Coût des ressources non calculé (aucun taux). »,
    aucun montant (jamais 0). Aussi : « aucune charge saisie » et « la méthode ne configure pas la charge », sans montant.
    Une partie de la charge sans taux : coût sur la partie qui a un taux, charge sans taux dite.
  - **Pas d'année** pour le coût des ressources (Q2) ; « coût restant des ressources », jamais « reste à faire » (Q4).
  - **Réalisé valorisé** : « Réalisé valorisé non relié dans cette version. », aucun montant ; forme voulue écrite en
    **BAO-8-D8**.
  - **Seulement dans l'opération `finance.budget` ou `finance.exportBudget`** (constat de la session, non prévu par la
    fiche) : `resources.*` est déclaré non capté ; appelé en imbriqué, il rendait **non captée toute écriture qui lit le
    budget** (`tests/integration/capture-precablage.test.ts`, « appel imbriqué non capturable », devenu rouge :
    `uncaptured: "declared"` au lieu de `null`). Le gestionnaire lit donc la méthode de l'opération
    (`session.callInfo().method`) : budget lu au sein d'une autre opération (point d'avancement, tableau de bord, écriture
    captée) → rendu **sans** `outlook.resources`, aucun appel de plus. Ces usages ne lisaient que les totaux des lignes.
  - **Écran** : section « Coût des ressources » sous « Prévision » (`BudgetOutlookResources.tsx`, monté dans `BudgetTab.tsx`) :
    trois chiffres avec leur règle, ou la phrase seule ; aucun appel de plus par l'écran.
  - **Export** (`src/core/finance/budget-export.ts`) : bloc « Coût des ressources » après « Prévision » (trois montants typés,
    ou la phrase et « — ») et ligne « Réalisé valorisé » sans montant ; note nouvelle dans la boîte (le total figure
    seulement si le compte lit les taux : transmettre le fichier en connaissance de cause).
  - **m5 / D3** : `BudgetExportButton.tsx` passe `formatDetails={BUDGET_EXPORT_FORMAT_DETAILS}` (« classeur d'une feuille,
    cellules typées : montants en nombres au format de la devise, dates en dates, libellés en texte ») ; la note des types
    est raccourcie. La boîte ne dit plus « valeurs en texte » pour le budget (vu sur capture).
  - **Essai d'égalité (CH-164)** : `tests/fixtures/avant-ch160/print-workbook.ts`, copie exacte de
    `c805f825:src/core/documents/print-workbook.ts` (`diff` : seules les six lignes d'import diffèrent ; en-tête « figé »),
    importée seulement par `tests/unit/bao8-classeur-egalite.test.ts`, qui compare les parties des deux classeurs octet par
    octet (tableau de bord, portefeuille) ; plus aucune empreinte fixe.
  - **Guide** : section nouvelle « Coût des ressources au budget » sous « Exporter le budget »
    (`docs/guide/06-risques-budget.md`, ajout seulement).
- **Fichiers attribués** : `src/core/finance/budget-outlook.ts`, `src/core/finance/budget-export.ts`,
  `src/renderer/features/finance/BudgetOutlookResources.tsx` (nouveau), `BudgetTab.tsx` (import, montage, en-tête),
  `BudgetExportButton.tsx`, `tests/unit/bao8-ressources.test.ts`, `tests/unit/bao8-classeur-egalite.test.ts`,
  `tests/integration/bao8-ressources.test.ts`, `tests/unit-web/bao8-ressources-ecran.test.ts`,
  `tests/e2e/bao8-ressources.spec.ts`, cette fiche.
- **Passages bornés** : `src/core/contracts/api/finance.ts` — champ facultatif `resources?` dans `BudgetOutlook`, et, **en
  plus** de « champs facultatifs de totaux », trois types nouveaux qu'il porte (`BudgetResourceAmounts`,
  `BudgetResourcesStatus`, `BudgetOutlookResources`) ; aucune ligne existante modifiée. `src/backend/modules/finance/index.ts`
  — gestionnaire `'finance.budget'` et import. `tests/fixtures/avant-ch160/print-workbook.ts` (CH-164).
  **Fichier partagé** : `docs/guide/06-risques-budget.md` (ajout).
- **Commandes exécutées (décomptes recopiés de la sortie)** :
  - rouge : `npx vitest run tests/unit/bao8-ressources.test.ts` → 13 échoués, 1 réussi (14) (« withResourcesOutlook is not a
    function »…) ; `npx vitest run tests/integration/bao8-ressources.test.ts` → 9 échoués (9) (« Cannot read properties of
    undefined (reading 'status') ») ; `npx vitest run tests/unit-web/bao8-ressources-ecran.test.ts` → fichier échoué, aucun
    essai (composant absent). L'essai « budget lu au sein d'une autre opération » a été écrit avec sa correction : sa preuve
    est le rouge de `capture-precablage` (1 échoué) et la mutation (7) ci-dessous ;
  - vert : `bao8-*` (unit, unit-web, intégration, 9 fichiers) → 96 réussis, puis `bao8-ressources` (10 essais) et
    `capture-precablage` ensemble → 42 réussis ;
  - **mutations (7, toutes tuées)** : (1) coût prévu pris sur `remaining` (sans les terminés) → au moins 8 échecs ;
    (2) `resources.project` appelée sans lire le droit → 1 échec (« expected 1 to be +0 » refus inscrit ; **avait survécu
    au premier passage**, voir BAO-8-D10 ; essai corrigé puis mutation rejouée) ; (3) coût montré 0 sans taux → 4 échecs ;
    (4) option typée appliquée par défaut dans `print-workbook.ts` → 2 échecs (égalité contre la brique figée) ;
    (5) décision `partial` admise → 1 échec ; (6) objet du coût recopié en entier (personnes, taux) → 4 échecs ;
    (7) garde d'opération retirée → 2 échecs (dont `capture-precablage`). Fichiers rétablis par `git checkout` ;
  - `npx vitest run tests/unit tests/unit-web` + 106 fichiers d'intégration (budget, ressources, accès et fuites, exports,
    rapports, capture, portefeuille, références, IA : `bao5-*`, `ap-t15-*`, `ia-anon-*`) → **1 141 fichiers réussis,
    6 échoués, 3 ignorés ; 13 790 essais réussis, 16 échoués, 79 ignorés**. Les 16 échecs : 14 dans `one-wasm-component`,
    `one-wasm-parity`, `formats-pieces`, `formats-matrix` (composant ONE/wasm non construit dans ce conteneur, `build/one`
    absent, comme aux étapes 1 et 2) ; 2 voulus, en **BAO-8-D9** (`acces-fuites-listes`, `acces-fuites-balayage-complet`) ;
  - `node scripts/build.mjs` (réussi) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao8-ressources.spec.ts tests/e2e/bao8-export-budget.spec.ts tests/e2e/bao8-budget-complet.spec.ts
    tests/e2e/finance.spec.ts --trace off` → **5 réussis** (Linux ; Windows non vérifié). Captures regardées : section avec
    les trois chiffres (4 800 €, 3 600 €, 6 800 €), section « non montré (droit) » du compte sans le droit des taux, boîte
    d'export avec le détail du format Excel ;
  - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture : conformes » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « aucun chevauchement trouvé ».
- **Limites** :
  - deux essais de la zone `access` sont **rouges** sur cette branche (BAO-8-D9), par l'effet voulu du droit ;
  - lecteur partiel qui a le droit des taux : le coût porte sur les éléments qu'il lit, mais le total prévu des lignes est
    celui du projet entier (limite déjà écrite des totaux) ; le « budget complet » mélange donc les deux, dit à l'écran
    (« sur les éléments que votre compte lit ») ;
  - un fichier exporté par un compte qui lit les taux contient le total du coût : il sort du contrôle des droits une fois
    transmis (note dans la boîte et au guide) ;
  - le budget lu dans une autre opération n'a pas le coût des ressources (voulu) ; le tableau de bord et les points
    d'avancement ne le montrent donc pas ;
  - aucune alerte ne compare le budget complet à l'enveloppe (question 5) ; aucune année pour le coût (Q2) ;
  - réalisé valorisé non relié (BAO-8-D8) ; `forecastField` toujours absent ;
  - suite d'intégration complète non rejouée (106 fichiers choisis) ; Windows non vérifié.
- **Décisions ouvertes** : Q1, Q2, Q4 et la question 5 nouvelle au propriétaire ; BAO-8-D2, D3 (traitée ici côté budget, à
  clore par la coordination), D4, D8, D9, D10 à la coordination.

### 2026-11-23 — session BAO-8, relance 1 de l'étape 3 (D-268) : m1 à m5 traités sur la branche

Partie de `b0ade7d6`. **Pas encore intégrée ni vérifiée sur le produit assemblé par l'orchestrateur.** Aucun rôle ni droit
changé ; `access/service.ts`, `resources/service.ts`, `finance/service.ts`, les deux essais `acces-fuites-*` non touchés.
Dépendances installées par `npm ci` (conteneur neuf, `node_modules` absent) ; aucune dépendance nouvelle.

- **UC** : UC-18 (coût des ressources au budget). Aucun UC clos.
- **Fait, point par point** :
  - **m1** : aide pure `resourceCostForBudget` (`budget-outlook.ts`), appelée par le gestionnaire sur la réponse entière de
    `resources.project`. Elle lit **d'abord** `rateAccess` : sans le droit des taux → `null` → `hidden`, que la charge soit
    configurée ou non ; avec le droit et `configured: false` → totaux « non configurés » → état `not_configured` ; sinon les
    deux totaux et l'unité, recopiés champ par champ. Un compte sans `resources.project` : toujours aucun appel, `hidden`.
    Essai : un compte sans le droit reçoit **le même** `outlook.resources` (`toEqual`) dans quatre mondes (coût calculé,
    aucun taux, charge non configurée, aucune charge saisie), pour deux comptes (observateur ; sans `resources.project`).
  - **m2** : état nouveau `unavailable` (aucun état existant ne convenait ; ajout de contrat décrit en **BAO-8-D11**),
    phrase « Coût des ressources non lu : sa lecture a échoué. », aucun montant. Gestionnaire : deux `try` séparés. Aperçu
    des permissions illisible → droit non établi → `hidden`. `resources.project` en échec → `unavailable` **seulement** si
    l'erreur n'est pas un refus (`FORBIDDEN` → `hidden`) et si l'aperçu des permissions, relu sur l'espace
    (`access.myPermissions` sans projet, aucune trace), accorde `resources.setRate` (`ratesReadable`). **Choix plus prudent
    que la consigne** : un compte qui lit `resources.project` sans le droit des taux (observateur, responsable limité à un
    projet) lit `hidden` même pendant la panne, donc toujours la même réponse. Le gestionnaire ne rend ni ne journalise
    l'erreur (voir BAO-8-D14 pour la ligne commune du serveur).
  - **m3** : explications réécrites. Coût prévu : « … éléments terminés compris, annulés exclus : X pour N de charge. Ce coût
    ne compte que les éléments que votre compte lit. Un seul total est montré, sans personne ni taux. … » (« total du projet
    seulement » retiré). Budget complet : « … Le total prévu compte toutes les lignes du budget du projet ; le coût des
    ressources ne compte que les éléments que votre compte lit. … ». **Écart avec la consigne**, vérifié sur le vrai
    service : le total prévu d'un lecteur partiel compte toutes les lignes du projet, pas seulement celles qu'il lit
    (**BAO-8-D12**) ; j'ai écrit ce qui est vrai.
  - **m4** : `tests/unit-web/bao8-ressources-ecran.test.ts` compare `BUDGET_EXPORT_FORMAT_DETAILS.xlsx` à la constante
    importée `SCREEN_EXPORT_FORMATS_LABELS.xlsx.detail` (`not.toBe`) ; plus aucune copie de son texte.
  - **m5** : `tests/integration/bao8-ressources.test.ts`, méthode d'essai sans la partie « charge » : `not_configured` en mode
    individuel (avec et sans taux saisis), pour l'administrateur et un responsable de projet de l'espace ; contre-épreuve
    `hidden` pour l'observateur, le compte sans `resources.project` et le responsable limité à un projet, aucun refus inscrit.
  - **Guide** (`docs/guide/06-risques-budget.md`, section « Coût des ressources au budget », ajouts) : phrase du lecteur
    partiel, phrase « non lu : sa lecture a échoué », et « non montré (droit) » dit dans tous les cas.
- **Fichiers** : `src/core/finance/budget-outlook.ts` ; passages bornés `src/backend/modules/finance/index.ts` (gestionnaire
  `'finance.budget'` et import) et `src/core/contracts/api/finance.ts` (`BudgetResourcesStatus` : valeur et commentaire) ;
  `tests/unit/bao8-ressources.test.ts`, `tests/unit-web/bao8-ressources-ecran.test.ts`,
  `tests/integration/bao8-ressources.test.ts` ; `docs/guide/06-risques-budget.md` ; cette fiche.
- **Commandes exécutées (décomptes recopiés de la sortie)** :
  - rouge : `npx vitest run tests/unit/bao8-ressources.test.ts tests/unit-web/bao8-ressources-ecran.test.ts
    tests/integration/bao8-ressources.test.ts` → **11 échoués, 32 réussis (43)** : « expected 'hidden' to be
    'not_configured' » (m1, m5, deux essais), « expected 'hidden' to be 'unavailable' » (m2, trois essais), « resourceCostForBudget
    is not a function » (trois), « not to match /total du projet seulement/ » et « to contain 'Ce coût ne compte que… » (m3),
    « to contain 'data-finance-resources="unavailable"' » (écran). Les contre-épreuves `hidden` étaient vertes dès le rouge
    (comportement à garder) : leur preuve est la mutation A ;
  - vert : les mêmes trois fichiers → **43 réussis (43)** ;
  - **mutations (5, toutes tuées, fichiers rétablis par copie)** : (A, m1 et m5) « non configuré » rendu avant de lire le
    droit des taux → 3 échecs (« expected 'not_configured' to be 'hidden' ») ; (B, m1 et m5) gestionnaire qui reprend `cost`
    tel quel → 2 échecs ; (C, m2) panne rendue « non montré (droit) » → 2 échecs ; (D, m2) panne dite sans relire le droit
    des taux → 1 échec (« expected 'unavailable' to be 'hidden' ») ; (E, m2) refus pendant l'appel dit « lecture échouée »
    → 1 échec ;
  - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « aucun chevauchement trouvé » ;
  - `npx vitest run` sur `bao8-*` (unit, unit-web, intégration : 9 fichiers), `capture-precablage`, `bao5-*`,
    `texte-invisibles` → 17 fichiers, **220 réussis, 1 échoué**, 1 échec attendu (222) ; l'échec est
    `bao5-relance1.test.ts` l. 93, instable (**BAO-8-D13**) ; rejoué seul : 9 réussis, 1 échec attendu (10) ;
  - `npx vitest run tests/unit tests/unit-web` → 1 038 fichiers réussis, 4 échoués, 2 ignorés ; 12 771 essais réussis,
    14 échoués, 72 ignorés ; les 14 : `one-wasm-component`, `one-wasm-parity`, `formats-pieces`, `formats-matrix` (composant
    ONE/wasm non construit dans ce conteneur, comme aux étapes précédentes) ;
  - `acces-fuites-listes` et `acces-fuites-balayage-complet` : toujours **2 échoués** (12 réussis), non touchés (BAO-8-D9) ;
  - `node scripts/build.mjs` (réussi), puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao8-ressources.spec.ts tests/e2e/bao8-export-budget.spec.ts tests/e2e/bao8-budget-complet.spec.ts
    tests/e2e/finance.spec.ts --trace off` → **5 réussis** (Linux ; Windows non vérifié).
- **Limites** :
  - les états `not_configured` et `unavailable` sont prouvés par le vrai service (intégration) et par le rendu de l'écran
    (unit-web), **pas par un e2e** sur le produit construit (non demandé) ;
  - la panne est simulée en remplaçant le gestionnaire `resources.project` de l'application d'essai ; aucune panne réelle
    n'a été observée ;
  - pendant une panne, la relecture du droit des taux se fait dans l'aperçu des permissions de l'espace, pas par
    `rateAccess` du module `resources` (inatteignable, puisque c'est lui qui a échoué) : si les deux divergeaient, l'erreur
    irait vers `hidden` ou `unavailable`, jamais vers un montant ;
  - lecteur partiel : le budget complet additionne un prévu du projet entier et un coût des seuls éléments lus (dit à l'écran
    et au guide ; BAO-8-D12) ;
  - suite d'intégration complète non rejouée ; les limites de l'étape 3 restent (réalisé valorisé, année, alerte, Windows).
- **Décisions ouvertes** : BAO-8-D11 (contrat), D12, D13, D14 à la coordination ; question 5 inchangée (proposition gardée).
- 2026-11-23 — **Annonce P-6 de la session COORD-FUITES-D268 (relance 2, point D12 ; passage borné CH-182)**. La demande
  BAO-8-D12 est traitée sur la branche `claude/coord-fuites-d268` : le budget d'un compte qui ne lit pas toutes les lignes est
  recalculé sur les seules lignes lues (`access/service.ts`, passage CH-181 ; fonction du noyau `computeBudget`, inchangée).
  Quatre fichiers de BAO-8 sont modifiés par cette session, et seulement ceci : (1) `src/core/finance/budget-outlook.ts`,
  une phrase de l'explication `budget_complete` (« Le total prévu ne compte que les lignes du budget que votre compte lit ; … »
  au lieu de « … compte toutes les lignes du budget du projet ; … ») ; la phrase de `resources_cost` reste vraie, non modifiée ;
  (2) `docs/guide/06-risques-budget.md`, le paragraphe « Si votre compte ne lit qu'une partie des éléments du projet » de la
  section « Coût des ressources au budget » ; (3) `tests/integration/bao8-ressources.test.ts`, l'essai « lecteur partiel
  (relance 1, m3) » (prévu 2 000 € et budget complet 5 600 €, au lieu de 3 000 € et 6 600 €) ; (4)
  `tests/unit/bao8-ressources.test.ts`, la seule attente qui cite la phrase de `budget_complete` (non nommée par la consigne,
  mais elle rougit avec la phrase). La branche `claude/bao-8-budget-complet` (tête `7202bcd`) a été fusionnée dans
  `claude/coord-fuites-d268` pour ce point ; rien n'est poussé sur la branche de BAO-8. *(Session COORD-FUITES-D268, relance 2.)*
- 2026-11-23 — **Annonce P-6 de la session COORD-FUITES-D268 (relance 4, point m1 ; passage borné CH-197)**. Deux phrases de
  `docs/guide/06-risques-budget.md`, devenues fausses depuis D12 (budget d'un lecteur partiel recalculé sur les lignes lues),
  sont corrigées sur la branche `claude/coord-fuites-d268`, et rien d'autre dans ce guide : (1) section « Par année et par
  nature » — « ces tableaux comptent toutes les lignes du projet, même celles qu'un compte d'équipe ne lit pas (…) » devient
  « ces tableaux ne comptent, pour un compte d'équipe qui ne lit pas toutes les lignes du budget, que les lignes que ce compte
  lit » ; (2) section « Exporter le budget » — « les totaux et les ventilations restent ceux du projet entier, comme à l'écran »
  devient « les totaux et les ventilations ne comptent que ces lignes, comme à l'écran ». L'étape 4a de BAO-8 travaille sur ce
  guide : un conflit de fusion sur ces deux paragraphes se résout en gardant ces deux phrases. *(Session COORD-FUITES-D268, relance 4.)*
