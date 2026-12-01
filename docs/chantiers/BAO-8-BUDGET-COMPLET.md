# BAO-8 — Budget complet : atterrissage, reste à payer, plusieurs années, investissement et fonctionnement, export

- **Branche** : `claude/bao-8-budget-complet`
- **UC** : UC-18 (budget et achats : « les calculs et champs appliqués sont visibles et cohérents ») ; UC-17 en lecture
  seule (registre des risques repris dans l'export) ; UC-19 seulement comme point de raccord (rien de fait ici)
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étape 1 intégrée par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relue ; étape 2 (export Excel et PDF) intégrée (D-267, 2026-11-23) ; étape 3 (coût des ressources en totaux) livrée sur la branche le 2026-11-23 (relance D-268), non intégrée ; réalisé valorisé : non relié, attend la demande BAO-8-D8 ; étape 4 (coût final estimé et dépassement, budget complet et alerte, plusieurs années ; D-269 et D-270) écrite au moment A le 2026-11-23 et reprise après D-270, en trois sous-étapes 4a, 4b (niveau 3), 4c, à partir de la tête qui contient la relance 1 de l'étape 3 ; sous-étape 4a relue et fusionnée dans l'assemblage local (`07d11c34`, contenue dans `16c6c1fab`) ; relance 1 de 4a (D-271 et relecture de 4a) écrite au moment A le 2026-11-24, niveau 1, à lancer avant 4b. *(Orchestrateur, moment A, D-271.)*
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
- `src/renderer/features/finance/BudgetOverrun*.tsx` (relance 1 de 4a, D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/finance/budget-overrun*.ts` (étape 4d, D-271, réponse 14). *(Orchestrateur, moment A, D-271.)*
- `src/renderer/features/finance/budget-overrun*.css` (relance 1 de l'étape 4d, B1). *(Orchestrateur, moment A, D-271.)*
- `src/core/finance/budget-years.ts` (sous-étape 4c-1, reprise D-271). *(Orchestrateur, moment A, D-271.)*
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

## Étape 4 (D-269, moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Rien n'est construit ici. *(Orchestrateur, moment A, D-269.)*
Reprise après D-270 sur la tête `08374e30` de la branche locale `integ-g61` (étape 3 et sa relance 1 fusionnées, `COORD-FUITES-D268`
fusionnée, lignes D-269 et D-270 consignées), puis corrigée après la relecture indépendante du moment A (niveau 3, « conforme avec
réserves » : B1, m1 à m12) sur `8b57da86` (réponses 10 à 14 de D-270), puis recalée après la contre-relecture sur `735717ab`, qui
contient le code de la relance 1 de COORD-FUITES-D268 (`access/service.ts` a pris 164 lignes). **Le constat vaut sur `735717ab`** :
chaque numéro de ligne ci-dessous y a été vérifié ; hors de `access/service.ts`, les fichiers cités n'ont pas changé depuis `08374e30`.
*(Orchestrateur, moment A, D-269 et D-270.)*

Sources : les lignes **D-269** et **D-270** de `docs/DECISIONS.md` (réponses du propriétaire mot pour mot et règles confirmées ;
D-270 précise D-269 et remplace les propositions des questions 6 à 11), la règle des fuites de D-267 (toute fuite se corrige par le
choix prudent : ne rien révéler, sans changer aucun rôle ni aucun droit) et D-268 (étape 3, R-a3). *(Orchestrateur, moment A, D-269 et D-270.)*

**UC** : UC-18 (budget et achats : coût final estimé, dépassement, budget complet, plusieurs années) ; UC-15 en lecture (l'alerte
de dépassement dans l'encart « Budget » du tableau de bord) ; UC-17 et UC-19 : rien. Aucun UC clos. *(Orchestrateur, moment A, D-269 et D-270.)*

### Règles de D-269 et D-270, telles qu'elles s'appliquent

- Par ligne : **payé**, **commandé** et **reste à commander** toujours montrés ; le commandé **comprend** le payé (commande de
  6 000 € dont 3 000 € payés : commandé 6 000 €, payé 3 000 €). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Coût final estimé** d'une ligne = la valeur **saisie à la main** si elle existe ; sinon le **commandé** s'il est supérieur à 0 ;
  sinon le **montant du devis** s'il est saisi ; sinon le **prévu** ; **jamais moins que le payé**, même pour une valeur saisie
  (« valeur saisie relevée au payé », réponse 10). Le champ « montant du devis » remplace la case « devis reçus » de D-269. *(Orchestrateur, moment A, D-269 et D-270.)*
- Le réel (commandé et payé) reste à 0 tant que rien n'est commandé. *(Orchestrateur, moment A, D-269 et D-270.)*
- Un payé au-delà du commandé crée un **dépassement** : son coût est calculé (payé − commandé) et reste modifiable ; une **alerte
  « dépassement à expliquer »** reste sur la ligne, au tableau de bord et au portefeuille (réponse 11, sans classer tout le projet
  « en dépassement ») tant que la **cause** n'est pas écrite ; rien n'est bloqué. Un payé sans commande (commandé 0 €, payé 500 €)
  est aussi un dépassement à expliquer (réponse 12). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Budget complet** = somme des coûts finaux estimés des lignes + coût prévu des ressources (BAO-5, R-a3), avec une **alerte** quand
  il dépasse l'enveloppe, montrée **seulement aux comptes qui ont le droit des taux** (règle des fuites, D-267). *(Orchestrateur, moment A, D-269.)*
- **Reste à faire** = reste à engager, inchangé ; la colonne « prévu − commandé » s'appelle **« Reste à commander »**.
  *(Orchestrateur, moment A, D-269 et D-270.)*
- Une ligne peut couvrir **plusieurs années** ; une répartition prévue par année est facultative et modifiable ; une facture compte
  dans le payé de l'année de sa **date de paiement** (champ nouveau) ; sans date de paiement, elle reste dans le commandé, pas dans
  le payé. Une ligne d'**une seule année** garde son réel (payé et commandé) dans son année, même sans pièce datée (réponse 13) ;
  pour une ligne sur **plusieurs années**, le payé et le commandé non couverts par une pièce datée vont dans **« année non connue »**
  (réponses 4 et 14 : 5 000 € de factures datées sur 6 000 € payés → 5 000 € à leurs années, 1 000 € en « année non connue »). *(Orchestrateur, moment A, D-269 et D-270.)*
- Le mot « atterrissage » est remplacé par **« coût final estimé »** à l'écran, dans les exports, le guide et les messages.
  *(Orchestrateur, moment A, D-269.)*

### Constat sur le code réel (vérifié sur `735717ab`)

**Montants d'une ligne.** *(Orchestrateur, moment A, D-269.)*

- Une ligne budgétaire est un élément d'un type de trait `cost` ; ses montants sont trois champs `number` désignés par la méthode :
  `plannedField`, `committedField`, `actualField` (`src/core/contracts/api/finance.ts` l. 23-36 ; schéma strict
  `src/core/finance/config.ts` l. 17-26). Ils sont lus par `num` (`src/core/finance/budget.ts` l. 30-34) dans la boucle des lignes
  (l. 88-125). *(Orchestrateur, moment A, D-269.)*
- Champs d'une ligne (`BudgetLine`, `finance.ts` l. 89-124) : `planned`, `committed`, `actual`, `excluded`, `overruns` (dépassement
  du **prévu** seulement), `date`, `year`, `nature`, `natureLabel`, `forecast` (l'atterrissage), `toCommit`, `toPay`,
  `forecastVariance`, `linked`. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Aucun atterrissage saisi n'existe** : la clé `forecastField` n'a jamais été livrée (refusée par le schéma, essai
  `tests/unit/bao8-prevision.test.ts` l. 257) et `AMOUNT_FIELDS` ne compte que les trois montants
  (`src/backend/modules/providers/contexts/classes.ts` l. 52). Aucune donnée n'est donc enregistrée sous l'ancien nom ; ce qui doit
  rester lu, ce sont les noms techniques (`forecast`, `forecastVariance`, clés d'explication `forecast` et `forecast_variance`), qui
  ne changent pas. Un champ qu'un utilisateur a lui-même appelé « Atterrissage » dans sa méthode est sa donnée : jamais renommé.
  *(Orchestrateur, moment A, D-269.)*
- **Aucun montant du devis, aucun coût ni aucune cause de dépassement, aucune répartition par année** sur une ligne : le bloc Finance ne désigne que les trois
  montants, la catégorie, la date et la nature. Les devis existent dans BAO-10 comme pièces (`kind: 'quote'`), jamais comptés au
  budget (`src/core/procurement/budget-feed.ts` l. 6 et 23) ; D-270 demande un champ **sur la ligne**. *(Orchestrateur, moment A, D-269 et D-270.)*

**Atterrissage, reste à engager, écart, alertes.** *(Orchestrateur, moment A, D-269.)*

- Atterrissage d'une ligne = le **plus grand** des montants renseignés parmi prévu, engagé, réalisé (`src/core/finance/budget-outlook.ts`
  l. 70-71), écrit « proposé en attendant » dans l'explication (l. 155-164). Il ne suit pas D-270 : prévu 10 000 €, devis 9 000 €,
  rien de commandé donne 10 000 € au lieu de 9 000 €. *(Orchestrateur, moment A, D-269 et D-270.)*
- Reste à engager = max(0, prévu − engagé) (l. 79) ; reste à payer = max(0, engagé − réalisé) (l. 80) ; écart = prévu − atterrissage
  (l. 81). *(Orchestrateur, moment A, D-269.)*
- **« Toujours montrés » n'est pas tenu** : `outlookColumns` (`src/core/finance/budget-export.ts` l. 41-49, employée par l'écran
  `BudgetTab.tsx` l. 115 et par l'export) cache une colonne qu'aucun type ne mesure ; le libellé est « Reste à engager » (l. 45).
  *(Orchestrateur, moment A, D-269 et D-270.)*
- **Description contraire à D-270 dans l'exemple** : la méthode d'exemple décrit le montant engagé comme « Somme commandée mais pas
  encore payée » (`src/core/finance/recommended.ts` l. 53-58) ; D-270 (réponse 1) dit que le commandé comprend le payé, comme le
  calcul le lit déjà (reste à payer = engagé − réalisé). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Aucune alerte « payé au-delà du commandé »** : les alertes par ligne (`budget.ts` l. 208-215, dans `summary.alerts`, avec
  `itemId`) disent seulement un engagé ou un réalisé **au-delà du prévu** et un montant sans prévu. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Chemin des alertes du budget vers le tableau de bord (vérifié)** : `summary.alerts` est lu par l'encart « Budget »
  (`src/renderer/features/finance/BudgetCockpitCard.tsx` l. 42-78 : tri, ton, quatre premières), par l'export du tableau de bord
  (`src/core/documents/dashboard-print.ts` l. 196, qui nomme toute alerte `warning` « Seuil d'alerte », via `finance.budget` dans
  `src/backend/modules/documents/bao16-dashboard.ts` l. 50) et par l'export du budget (`budget-export.ts` l. 165-166, qui la nomme
  « Attention »). Le filtre d'accès (`src/backend/modules/access/service.ts`
  l. 1769-1773) retire toute alerte dont l'`itemId` désigne un élément que le compte ne lit pas. Le portefeuille **recalcule** les
  mêmes alertes à part (`src/core/portfolio/indicators.ts` l. 306-359, « mêmes règles, même ordre d'alertes »), et
  `tests/integration/portfolio-bench.test.ts` l. 172-187 compare tous leurs messages à ceux de `computeBudget` : une alerte nouvelle
  dans `summary.alerts` doit être ajoutée aux deux endroits. Au portefeuille, l'alerte perd son `itemId` (`indicators.ts` l. 357 :
  seuls les messages sont gardés) ; le filtre `filterPortfolioOverview` (`access/service.ts` l. 2279, budget l. 2317) **vide toutes**
  les alertes du budget d'un projet dès que le compte ne lit pas tous ses éléments ; et l'écran du portefeuille ne les montre qu'en
  info-bulle (`src/renderer/features/portfolio/IndicatorsPanel.tsx` l. 250), la seule marque visible étant « Dépassement », liée à
  `overrun` (l. 258). `outlook.alerts` (prévision) n'est lu que par l'onglet Budget et son export. *(Orchestrateur, moment A, D-269 et D-270.)*

**Montants par année.** *(Orchestrateur, moment A, D-269.)*

- Une ligne a **une seule date** (`budgetLineDate`, `budget-outlook.ts` l. 53-59 ; année l. 62) et tous ses montants vont à cette
  année (`byYear`, l. 132-136) ; l'explication dit « une dépense sur deux ans se saisit en deux lignes » (l. 217). Aucune ligne ne
  couvre deux années, aucune répartition n'existe. La méthode d'exemple porte une seule « Date de commande » par ligne
  (`recommended.ts` l. 68), aucune date de paiement. *(Orchestrateur, moment A, D-269.)*

**Source datée des commandes et des paiements.** *(Orchestrateur, moment A, D-269.)*

- **Dans BAO-8 : aucune** ; engagé et réalisé sont des nombres sans date. *(Orchestrateur, moment A, D-269.)*
- **Dans BAO-10 : des pièces datées, mais pas de date de paiement, et rien n'arrive au budget.** Le type d'une pièce peut désigner
  une date facultative et une référence vers une ligne budgétaire (`dateField`, `budgetLineField` :
  `src/core/contracts/api/procurement.ts` l. 63-80) ; la date est lue dans le résumé des achats (`ProcurementPieceRow.date`, l. 191 ;
  `src/core/procurement/compute.ts` l. 163-174). Il n'existe **aucun champ de date de paiement** : la facture est la dernière pièce,
  comptée comme réalisé (`budget-feed.ts` l. 52-54). Le raccord `procurementBudgetFeed` (`budget-feed.ts` l. 18-66) ne garde de chaque
  pièce que `itemId`, `ref`, `kind`, `amount` (`ProcurementFeedSource`, `procurement.ts` l. 253), et `toBudgetExtra` (l. 69-73) que
  `itemId`. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Le raccord n'est appelé nulle part** : la lecture du budget appelle `computeBudget` sans `extra`
  (`src/backend/modules/finance/service.ts` l. 50-53), et le filtre de `finance.budget` (`access/service.ts` l. 1769-1773) ne filtre
  pas `linked.sources` (demande BAO-8-D2, ouverte). C'est l'étape 4 de BAO-10, pas faite. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Conclusion** : le réel par année ne peut pas venir aujourd'hui de dates qui n'existent pas. Le plus petit moyen fidèle à D-269
  (réponse 11) et D-270 (réponses 3, 4, 6, 13 et 14) : lire la date des **commandes** et la **date de paiement** des **factures** de
  BAO-10 liées à la ligne (champ nouveau sur la facture, titulaire BAO-10 : demande BAO-8-D15) ; une facture sans date de paiement
  reste dans le commandé ; le réel non couvert par une pièce datée reste dans l'année d'une ligne d'une seule année, et va dans
  « année non connue » pour une ligne sur plusieurs années. Aucune règle métier n'est
  inventée : les dates viennent de champs que la méthode désigne. *(Orchestrateur, moment A, D-269 et D-270.)*

**Budget complet de l'étape 3 (après la relance 1).** *(Orchestrateur, moment A, D-269 et D-270.)*

- `complete` = **total prévu des lignes** + coût prévu des ressources (`resourcesOutlook`, `budget-outlook.ts` l. 360 ; explication
  l. 383-389 ; `withResourcesOutlook` l. 400-404, qui passe `summary.totals.planned`). D-269 demande les **coûts finaux estimés** à
  la place du prévu. *(Orchestrateur, moment A, D-269 et D-270.)*
- Le gestionnaire (`src/backend/modules/finance/index.ts` l. 29-52) lit d'abord `access.myPermissions` (`resourcesReadable`) ; sans
  `resources.project` : `hidden`, aucun appel ; sinon `resources.project`, dont le droit des taux est lu par `resourceCostForBudget`
  (`budget-outlook.ts` l. 293) ; en cas d'échec, `unavailable` seulement pour un compte qui a aussi les taux (`ratesReadable`, l. 281 ;
  demande BAO-8-D11 de la relance), sinon `hidden`. Toujours seulement dans l'opération `finance.budget` ou `finance.exportBudget`
  (l. 32). États possibles : `shown`, `hidden`, `no_rate`, `no_load`, `not_configured`, `unavailable` (`finance.ts` l. 178) ; hors
  `shown`, tous montants `null` (`budget-outlook.ts` l. 317-326). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Aucune alerte** ne compare le budget complet à l'enveloppe. *(Orchestrateur, moment A, D-269.)*
- **Lecteur partiel** : le total prévu compte toutes les lignes du projet, même celles qu'un lecteur partiel ne lit pas (BAO-8-D12,
  explication l. 389). C'est une fuite que la coordination corrigera **hors de BAO-8**, dans la zone `access` ; elle n'est pas
  attribuée ici. Le budget complet (et son alerte) d'un lecteur partiel **dépendra de cette correction**. *(Orchestrateur, moment A, D-269 et D-270.)*

**Occurrences du mot « atterrissage »** (`grep -rn -i atterrissage src docs tests`, sur `08374e30`). *(Orchestrateur, moment A, D-269 et D-270.)*

- Produit (textes montrés et commentaires, à changer) : `src/core/finance/budget-outlook.ts` (9 : l. 2, 157, 160, 198, 205, 210, 234,
  240, 306 ; et l. 389), `src/core/finance/budget-export.ts` (3 : l. 10, 44, 47), `src/renderer/features/finance/BudgetOutlookSection.tsx`
  (5 : l. 2-5, 153, 181), `src/renderer/features/finance/BudgetTab.tsx` (1 : l. 4), `src/core/contracts/api/finance.ts` (3
  commentaires : l. 115, 120, 202 ; zone COORD, passage). *(Orchestrateur, moment A, D-269 et D-270.)*
- Guide : `docs/guide/06-risques-budget.md` (8 : l. 127, 132, 136, 139-140, 146, 171, 184), sections de BAO-8 seulement.
  *(Orchestrateur, moment A, D-269.)*
- Essais de BAO-8 (attentes à recaler) : `tests/unit/bao8-prevision.test.ts` (12), `tests/unit/bao8-export.test.ts` (6),
  `tests/unit-web/bao8-prevision-ecran.test.ts` (5), `tests/e2e/bao8-budget-complet.spec.ts` (5), `tests/unit/bao8-ressources.test.ts`
  (1), `tests/e2e/bao8-ressources.spec.ts` (1). *(Orchestrateur, moment A, D-269.)*
- Documents de conception et d'histoire, **non changés** (écrits datés, pas des textes du produit) : `docs/DECISIONS.md`,
  `docs/STATUS.md`, `docs/CONTRACTS.md`, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, le registre, le relevé
  `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md`, `docs/coordination/reponses/REP-20261009-1920-K-L4-7B.md`, les fiches BAO-5,
  BAO-7, BAO-15, BAO-24 et les sections passées de cette fiche. *(Orchestrateur, moment A, D-269.)*
- Aucun autre module ne lit `outlook` ni `forecast` (vérifié) ; les références (`BaselineBudgetSnapshot`,
  `src/core/contracts/entities.ts` l. 601-607) ne portent pas l'atterrissage. *(Orchestrateur, moment A, D-269.)*

### Résultats attendus de l'étape 4

**Coût final estimé, dépassement et vocabulaire (sous-étape 4a).** *(Orchestrateur, moment A, D-269 et D-270.)*

- La méthode peut désigner, par type budgétaire, quatre champs facultatifs nouveaux : **« Montant du devis »** (`quoteAmountField`, champ
  `number` ; le nom `quoteField` est déjà pris dans `ProcurementPieceTypeConfig`, `procurement.ts` l. 77), **« Coût final estimé saisi »** (`forecastField`, champ `number`, nom de clé prévu depuis l'étape 1), **« Coût du
  dépassement »** (`overrunCostField`, champ `number`) et **« Cause du dépassement »** (`overrunCauseField`, champ `longtext`, pour
  qu'elle soit dans la classe « textes longs » envoyée ou non à l'IA). La clé `quotesReceivedField` de D-269 **n'existe pas** (D-270,
  réponse 9). Choix de la coordination : les deux champs du dépassement sont refusés si le type ne suit pas à la fois le commandé
  et le payé (contrôle de `crossCheckFinanceConfig`). *(Orchestrateur, moment A, D-269 et D-270.)*
- Règle par ligne, dans cet ordre : (1) valeur saisie dans `forecastField` ; (2) sinon le commandé s'il est supérieur à 0 ; (3) sinon
  le montant du devis s'il est saisi ; (4) sinon le prévu ; puis **jamais moins que le payé** (le coût final estimé vaut le plus
  grand du montant retenu et du payé). Chaque ligne dit d'où vient son coût final (`estimateSource` : `entered`, `committed`,
  `quote`, `planned`, `actual` quand le payé l'a relevé, ou `null` sans aucune valeur). Le plancher du payé s'applique aussi à une
  valeur saisie plus petite, et l'écran dit « valeur saisie relevée au payé » (D-270, réponse 10 : payé 6 500 €, 6 000 € tapés →
  6 500 €). Un payé sans commande (commandé vide ou 0) est un dépassement à expliquer (réponse 12). *(Orchestrateur, moment A, D-269 et D-270.)*
- Exemples chiffrés (écrits à la main dans l'essai) : prévu 10 000 €, rien d'autre → **10 000 €** ; devis 9 000 € saisi, rien de
  commandé → **9 000 €** (réel : commandé 0 €, payé 0 €) ; commandé 6 000 €, payé 3 000 € → **6 000 €** ; commandé 6 000 €, payé
  6 500 € → **6 500 €** ; 9 500 € saisis → **9 500 €**. Dans tous les cas l'écran montre aussi payé, commandé et reste à commander
  (prévu 10 000 €, commandé 6 000 € → reste à commander 4 000 €). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Dépassement** : quand le payé dépasse le commandé, vide compté 0 (et que le type suit les deux), la ligne porte un dépassement ; son **coût**
  vaut la valeur de `overrunCostField` si elle est saisie, sinon payé − commandé (calculé, montré comme tel) ; sa **cause** est la
  valeur de `overrunCauseField`. Exemple : commandé 6 000 €, payé 6 500 € → coût du dépassement **500 €** ; 450 € saisis → **450 €**.
  Le coût du dépassement est montré à côté, il **n'entre dans aucun total** et ne change pas le coût final estimé (qui suit la règle
  ci-dessus) : choix de la coordination. Rien n'est bloqué, rien n'est écrit par l'outil dans l'élément (calcul à la lecture). Exemple
  du payé sans commande : commandé 0 €, payé 500 € → coût final estimé 500 €, dépassement 500 €. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Alerte « dépassement à expliquer »** tant que la cause est vide (ou faite d'espaces) : une alerte de niveau `warning` dans
  `summary.alerts`, avec l'`itemId` de la ligne et un message sur le modèle des alertes de ligne existantes (`budget.ts` l. 210-213) :
  « LB-3 « Licences » : payé 6 500 € au-delà du commandé 6 000 € — dépassement à expliquer (coût 500 €) ». Choix de la
  coordination : le montant du message est le coût du dépassement **retenu** (la valeur saisie si elle existe, sinon le calcul).
  L'alerte porte une marque `kind: 'paid_overrun'` (contrat) : un écran ou un export la reconnaît **par cette donnée, jamais par son
  texte** (choix de la coordination après la contre-relecture : un titre de ligne libre peut contenir « dépassement à expliquer »). Elle
  arrive par `summary.alerts` dans l'onglet Budget et l'encart « Budget » du tableau de bord (sans changement de leur code) ; l'export
  du budget la nomme « Dépassement à expliquer » (`budget-export.ts` l. 166, fichier du chantier) et l'export du tableau de bord
  aussi, au lieu de « Seuil d'alerte » (passage CH-170 sur `dashboard-print.ts` l. 196). Cause écrite : plus d'alerte, le dépassement
  reste montré sur la ligne. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Aucune fuite par cette alerte** : elle ne porte que sur les montants d'une ligne (payé, commandé, coût du dépassement), déjà
  lus par qui lit le budget et la ligne ; elle ne lit ni taux ni coût des ressources, et reste identique avec ou sans taux. Elle est
  filtrée comme les autres alertes de ligne : un compte qui ne lit pas la ligne ne la reçoit pas (`access/service.ts` l. 1769-1773,
  par `itemId`). Le texte de la cause n'est jamais dans le message. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Portefeuille** (D-270, réponse 11) : la même alerte est ajoutée au recalcul du portefeuille (`indicators.ts`, passage CH-180),
  pour garder l'égalité vérifiée par `portfolio-bench.test.ts` (une seule façon de compter, CH-12). Elle est de niveau `warning` :
  elle ne rend pas le projet « en dépassement » (`overrun`, qui ne lit que les alertes `danger`). Pour qu'elle **se voie** (aujourd'hui
  les alertes ne sont qu'une info-bulle, `IndicatorsPanel.tsx` l. 250), la ligne du projet montre une marque distincte « Dépassement
  à expliquer » (classe existante `portfolio-flag-warning`, `portfolio.css` l. 19), reconnue **par une donnée, pas par le texte**
  (choix de la coordination) : `BudgetLineLite` porte le booléen « dépassement à expliquer » (vrai quand un dépassement n'a pas de
  cause ; CH-180) et le portefeuille rend `PortfolioBudget.paidOverrunToExplain` (contrat `src/core/contracts/api/portfolio.ts`
  l. 85-94, passage CH-172), lu par l'écran (passage CH-169).
  Lecteur partiel : `filterPortfolioOverview` vide toutes les alertes du budget d'un projet dont il ne lit pas tous les éléments
  (`access/service.ts` l. 2317), mais **ne connaît pas** ce champ nouveau : laissé tel quel, il dirait à ce lecteur qu'une ligne qu'il
  ne lit pas est en dépassement (fuite au sens de D-267). Le filtre doit donc le remettre à `false` dans la même ligne l. 2317
  (passage **CH-171**, zone `access`). Choix de la coordination : cette **seconde moitié** (champ `paidOverrunToExplain` dans
  `budgetIndicator`, CH-172 au contrat, marque CH-169, filtre CH-171) est livrée par **une relance de BAO-8 lancée après le moment C
  de COORD-FUITES-D268**, au **niveau 3** (CH-171 est un filtre d'accès), pas par la session 4a ; CH-171 est la seule ligne de
  `access/service.ts` qu'elle touche, sous un passage nommé. La session 4a livre l'alerte au portefeuille dans l'info-bulle seulement,
  sans le champ ni la marque. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Payé, commandé, reste à commander toujours montrés**, par ligne et au total : un montant que le type ne suit pas s'écrit « — »
  avec la raison (« non suivi par la méthode »), jamais une colonne cachée ni 0. Le reste à payer reste montré à côté.
  *(Orchestrateur, moment A, D-269.)*
- **Reste à commander** : même calcul et même nom technique que le reste à engager (`toCommit`, prévu − commandé ramené à 0, par
  ligne) ; seul le libellé montré change (écran, export, guide, explication). *(Orchestrateur, moment A, D-269 et D-270.)*
- Écart : « Écart au coût final estimé » = prévu − coût final estimé. Alertes de prévision renommées : « Coût final estimé au-delà
  du prévu », « Coût final estimé au-delà de l'enveloppe » (aucun taux lu ; restent dans `outlook.alerts`). *(Orchestrateur, moment A, D-269.)*
- **Méthode d'exemple** : champs « Montant du devis », « Coût du dépassement », « Cause du dépassement » ajoutés au type
  `ligne_budgetaire` et désignés dans `recommendedFinanceBlock` ; la description du montant engagé (`recommended.ts` l. 53-58)
  corrigée : « Somme commandée, déjà payée comprise. Exemple : bon de commande de 1 200 € signé, dont 400 € déjà payés : 1 200 €. »
  *(Orchestrateur, moment A, D-269 et D-270.)*
- **Vocabulaire** : « atterrissage » remplacé par « coût final estimé » dans les libellés, explications, alertes, messages, colonnes
  de l'écran et de l'export, commentaires du produit, aide « Comprendre les champs » et guide (sections de BAO-8). Après la
  sous-étape, `grep -rn -i atterrissage src tests docs/guide` ne rend **rien**, hors d'un essai qui vérifie l'absence du mot.
  *(Orchestrateur, moment A, D-269.)*
- **Anciennes données** : aucune valeur n'est enregistrée sous l'ancien nom ; les noms techniques ne changent pas, donc une réponse
  ou un fichier lu par un poste plus ancien garde son sens. Une méthode existante sans clé nouvelle garde ses totaux, `byCategory`,
  `byState` et alertes existantes à l'identique ; seuls `forecast`, l'écart et les alertes de prévision suivent la règle nouvelle
  (voulu par D-269 et D-270, dit dans l'explication). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Montants vers l'IA** (vérifié sur `735717ab`) : le contexte envoyé à une IA est une **liste blanche** : un élément n'y porte que
  sa référence, son titre, son état, sa phase et ses dates de rôle, plus les valeurs de classe des seules classes cochées
  (`src/backend/modules/providers/contexts/project.ts` l. 83-111 ; `classValuesOf`, `classes.ts` l. 66-86). Un champ qui n'est dans
  aucune classe **ne part donc jamais**. `forecastField`, `quoteAmountField` et `overrunCostField` entrent dans `AMOUNT_FIELDS`
  (`classes.ts` l. 52), dans le même commit que les clés, pour qu'ils partent **avec** la classe « montants » quand elle est cochée,
  comme les trois montants actuels, et qu'IA-ANON les masque (`providers/anonymize.ts` l. 100-104 relève les nombres de la classe). La cause est un champ `longtext`, déjà classé « textes longs » par son type (`classes.ts` l. 71-79). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Lecteur partiel (BAO-8-D12)** : le devis, la valeur saisie et le plancher du payé entrent dans `outlook.totals.forecast`, qui
  compte aujourd'hui toutes les lignes du projet, même celles qu'un lecteur partiel ne lit pas. La correction est faite par la
  coordination hors de BAO-8 (zone `access`) ; les essais du lecteur partiel de 4a sont écrits pour la règle en vigueur et repris
  après cette correction. *(Orchestrateur, moment A, D-269 et D-270.)*

**Budget complet et alerte (sous-étape 4b, niveau 3).** *(Orchestrateur, moment A, D-269.)*

- Budget complet = **somme des coûts finaux estimés des lignes non annulées** (`outlook.totals.forecast`, règle de 4a, payé
  compris) + **coût prévu des ressources** (`total.cost`, terminés compris, R-a3), montré à part ; aucun autre total ne change.
  Exemple : lignes 15 000 €, ressources 4 000 € → **19 000 €**. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Alerte** « Budget complet au-delà de l'enveloppe » quand il dépasse l'enveloppe renseignée. Exemple : enveloppe 18 000 € →
  « Budget complet au-delà de l'enveloppe : le budget complet (19 000 €) dépasse « Enveloppe budgétaire » (18 000 €) de 1 000 €. » ;
  enveloppe 20 000 € → aucune alerte. Aucun seuil (R-06). *(Orchestrateur, moment A, D-269.)*
- **Aucune fuite** (D-267) : l'alerte vit **seulement** dans `outlook.resources` (champ nouveau `alerts`), présente seulement à l'état
  `shown` ; jamais dans `outlook.alerts` ni dans `summary.alerts` (lus sans le droit des taux, par l'encart du tableau de bord et le
  portefeuille). Pour un compte sans le droit des taux (ou sans `resources.project`), la réponse de `finance.budget` **et** le
  fichier exporté sont **identiques**, que le budget complet dépasse l'enveloppe ou non, que des taux existent ou non : même état
  `hidden`, même phrase, `complete` `null`, et le champ `alerts` toujours sous la même forme (absent partout, ou tableau vide partout :
  un seul choix, figé par l'essai). L'état `unavailable` (relance 1) ne porte ni montant ni alerte. *(Orchestrateur, moment A, D-269 et D-270.)*
- Le budget lu au sein d'une autre opération (point d'avancement, tableau de bord, rapports, courriel) reste rendu **sans**
  `outlook.resources` (`finance/index.ts` l. 32) : l'alerte n'y apparaît jamais. *(Orchestrateur, moment A, D-269 et D-270.)*
- Écran (section « Coût des ressources ») et export : budget complet et alerte avec leur règle écrite ; les phrases « Règle proposée
  en attendant la décision du propriétaire » et « Le total prévu compte toutes les lignes… » sont reprises pour la règle nouvelle
  (l. 389) ; « si des lignes du budget comptent déjà le coût de personnes, il est compté deux fois » reste. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Lecteur partiel** : le budget complet additionne les coûts finaux estimés et le coût des ressources tels que la réponse les rend ;
  il **dépendra de la correction de BAO-8-D12** par la coordination (zone `access`, hors de BAO-8). La sous-étape n'y touche pas ;
  son essai du lecteur partiel est écrit pour la règle en vigueur et sera repris après cette correction. *(Orchestrateur, moment A, D-269 et D-270.)*

**Plusieurs années, réel par année, répartition prévue (sous-étape 4c).** *(Orchestrateur, moment A, D-269.)*

- Choix de la coordination : la méthode peut désigner, par type budgétaire, un champ facultatif **« Fin de la ligne »**
  (`endDateField`, champ `date`) ; la ligne couvre les années civiles de sa date (début) à sa fin. Sans fin, ou fin avant le début :
  une seule année (dit). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Répartition prévue facultative et modifiable, portée par la ligne elle-même** (choix de la coordination après la relecture, B1) :
  un champ facultatif de la ligne, **« Répartition prévue »** (`plannedSplitField`, champ `text`), où la personne écrit une liste
  « année : montant » (par exemple « 2026 : 8000 ; 2027 : 1000 »), lue par une aide pure de `budget-outlook.ts`. La répartition est
  donc lue **exactement sous le droit de la ligne** : un compte qui ne lit pas la ligne ne reçoit ni ses montants par année, ni rien
  qui en vienne (le filtre de `finance.budget` retire déjà la ligne entière, `access/service.ts` l. 1769-1773). Aucun type d'élément
  nouveau, aucune table, aucune méthode d'API, aucun droit nouveaux ; la saisie se fait par la modification ordinaire de la ligne.
  Une liste illisible (année non numérique, montant négatif, année hors des années de la ligne, année répétée) n'est pas devinée :
  la ligne dit « répartition illisible » et tout son prévu reste « Non réparti ». *(Orchestrateur, moment A, D-269 et D-270.)*
- Prévu par année d'une ligne sur plusieurs années : les montants de sa répartition, chacun à son année ; le reste du prévu va dans
  « **Non réparti** » (jamais forcé, jamais partagé à parts égales : D-269, réponse 8). Choix de la coordination : « Non réparti »
  n'est **jamais négatif** ; quand la répartition dépasse le prévu, il vaut 0 et l'écart est dit à part (« répartition supérieure au
  prévu de 500 € »). Exemple : 10 000 € sur 2026-2027, répartition « 2026 : 8000 ; 2027 : 1000 » → 2026 : 8 000 € ; 2027 : 1 000 € ;
  non réparti : 1 000 €. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Réel par année**, quand les pièces de BAO-10 liées à la ligne arrivent au budget avec leurs dates (demande BAO-8-D15, branchement
  CH-179) : une **commande** compte dans le commandé de l'année de sa date ; une **facture** compte dans le **payé** de l'année de sa
  **date de paiement**, même si cette année est hors des années de la ligne (choix de la coordination) ; une facture **sans date de
  paiement** ne compte pas dans le payé. Exemple : commande de 6 000 € du 2026-03-10, facture de 2 000 € du 2026-12-20 payée le
  2027-01-10, facture de 1 000 € pas encore payée ; ligne sur 2026-2027 qui porte commandé 6 000 €, payé 3 000 € → 2026 : commandé
  6 000 € ; 2027 : payé 2 000 € ; année non connue : payé 1 000 €. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Reste non daté** (D-270, réponses 4, 13 et 14) : pour une ligne d'**une seule année**, le payé et le commandé non couverts par une
  pièce datée restent dans **son année** (3 000 € payés sans facture datée sur une ligne de 2026 → 2026) ; pour une ligne sur
  **plusieurs années**, ils vont dans « **année non connue** » (8 000 € commandés, une commande datée de 5 000 € en mars 2026 →
  2026 : 5 000 € ; année non connue : 3 000 €). Choix de la coordination : des pièces datées **supérieures** au payé ou au commandé
  saisis sur la ligne sont montrées à leurs années, avec l'écart signalé, sans toucher les montants de la ligne (le reste non daté
  vaut alors 0, jamais négatif). *(Orchestrateur, moment A, D-269 et D-270.)*
- **En attendant le branchement** (CH-179) : aucune pièce n'arrive datée ; une ligne d'une seule année garde donc tout son réel dans
  son année ; une ligne sur plusieurs années met tout son commandé et tout son payé dans « année non connue » (réponse 4 : « 6 000 €
  payés, année non connue »). *(Orchestrateur, moment A, D-269 et D-270.)*
- L'explication `by_year` ne dit plus « une dépense sur deux ans se saisit en deux lignes » ; elle dit la règle ci-dessus.
  *(Orchestrateur, moment A, D-269.)*
- La répartition est faite de **montants** pour l'IA. Constat (vérifié sur `735717ab`) : un champ `text` n'est dans aucune classe
  et le contexte est une liste blanche (`contexts/project.ts` l. 83-111) : **sans CH-178, la répartition ne partirait jamais**, même
  classe « montants » cochée. CH-178 sert seulement à la faire partir **avec** cette classe, comme les autres montants : une valeur de
  classe par entrée lisible (« Répartition prévue 2026 » : « 8000 € »), et non la liste entière, parce qu'IA-ANON relève le nombre de
  chaque valeur par `Number.parseFloat` (`anonymize.ts` l. 100-104 ; sur « 2026 : 8000 ; … » il ne relèverait que 2026). Une liste
  illisible n'envoie rien. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Lecteur partiel (BAO-8-D12)** : les rangées par année, « Non réparti » et « année non connue » sont des sommes de lignes ; tant
  que la coordination n'a pas corrigé D12 (zone `access`, hors de BAO-8), elles comptent toutes les lignes du projet, comme les
  autres ventilations (limite déjà écrite à l'étape 1). Les essais du lecteur partiel de 4c sont écrits pour la règle en vigueur et
  repris après cette correction. *(Orchestrateur, moment A, D-269 et D-270.)*

### Découpage

Trois sous-étapes, **dans cet ordre** (mêmes fichiers, `budget-outlook.ts` en tête : une seule session à la fois) : 4a, puis 4b, puis
4c. Chacune est livrable seule. *(Orchestrateur, moment A, D-269.)*

#### Sous-étape 4a — coût final estimé, dépassement et vocabulaire

- **Niveau 1, Opus 5.5, effort moyen.** Raison : calcul pur d'une ligne, quatre clés de configuration, une alerte de ligne, des
  libellés ; aucun taux, aucune donnée personnelle, aucun droit. Les points sensibles (montants et cause vers l'IA ; égalité du
  portefeuille ; alerte filtrée par `itemId` ; lecteur partiel au portefeuille) sont cadrés par CH-176, CH-180, CH-169, CH-170 et
  leurs essais. *(Orchestrateur, moment A, D-269 et D-270.)*
- **UC** : UC-18 ; UC-15 (encart du tableau de bord sans changement de son code ; libellé de l'export du tableau de bord) ; UC-21
  (marque au portefeuille). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Fichiers attribués (seuls modifiables)** : `src/core/finance/budget-outlook.ts`, `src/core/finance/budget.ts` (lecture des champs
  nouveaux de la ligne et l'alerte « dépassement à expliquer », après l. 213 ; rien d'autre), `src/core/finance/budget-export.ts`,
  `src/renderer/features/finance/BudgetOutlook*.tsx`, `src/renderer/features/finance/BudgetTab.tsx`,
  `src/renderer/features/finance/BudgetExport*.tsx`, essais `bao8-*` (unit, unit-web, intégration, e2e), `tests/fixtures/bao8/**`
  (chemin réservé, encore inexistant), cette fiche. `BudgetCockpitCard.tsx` **n'est pas modifié** : il lit déjà `summary.alerts`. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Fichiers partagés (ajouts annoncés au journal)** : `src/core/finance/config.ts` (quatre clés dans `BudgetTypeConfigSchema`
  l. 17-26 et leurs contrôles après l. 84) ; `src/core/finance/recommended.ts` (trois champs, leurs clés dans `recommendedFinanceBlock`
  l. 109-121, et la description du montant engagé l. 53-58 **corrigée**, D-270 réponse 1) ; `docs/guide/06-risques-budget.md` :
  **exception accordée**, les phrases des sections de BAO-8 (« Prévision du budget », « Par année et par nature », « Exporter le
  budget », « Coût des ressources au budget »), ainsi que « ## Budget » (guide l. 100-105, liste des alertes) et « ## Au tableau de
  bord » (l. 563), peuvent être modifiées pour le mot, le libellé, la règle et l'alerte nouveaux ; aucune phrase des sections de BAO-5,
  BAO-10, BAO-22 ou BAO-24. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Passages bornés** : *(Orchestrateur, moment A, D-269 et D-270.)*
  - **CH-176** — `src/backend/modules/providers/contexts/classes.ts` (zone `providers` d'AP ; IA-REF, intégré à D-260, reste le
    responsable actif, CH-127) : ajouter `'forecastField'`, `'quoteAmountField'` et `'overrunCostField'` au tableau `AMOUNT_FIELDS`
    (l. 52), **rien d'autre**, dans le même commit que les clés. Annonce P-6 au journal d'IA-REF. *(Orchestrateur, moment A, D-269 et D-270.)*
  - **CH-177** — `src/renderer/features/studio/ModulesEditor.tsx` (zone COORD, Studio) : quatre `FieldSelect` après celui de la
    nature (l. 381), sur le même modèle : « Montant du devis », « Coût final estimé saisi », « Coût du dépassement » (champs
    `number`), « Cause du dépassement » (champs `longtext`) ; `newBudgetTypeConfig` (`src/core/studio/module-blocks.ts`) inchangé.
    Facultatif, même numéro : `src/renderer/features/projects/fields-help.tsx` (zone COORD), des lignes ajoutées pour dire le rôle de
    ces champs. *(Orchestrateur, moment A, D-269 et D-270.)*
  - **CH-180** — `src/core/portfolio/indicators.ts` (fonction `UC21.indicateurs`, chantier F clos, zone COORD) : dans
    `budgetIndicator` (l. 306-359), l'alerte « dépassement à expliquer » ajoutée **juste après** celle « sans montant prévu »
    (l. 346-347), même texte, même ordre que `computeBudget` ; `BudgetLineLite` (l. 293-301) et la préparation des lignes reçoivent
    le payé, le coût du dépassement retenu et un **booléen « dépassement à expliquer »** (vrai quand un dépassement n'a pas de
    cause), jamais le texte de la cause. Rien d'autre en 4a. La relance de la seconde moitié (après le moment C de COORD-FUITES-D268)
    y ajoute seulement : `budgetIndicator` en tire `paidOverrunToExplain` (vrai si une ligne comptée est « dépassement à expliquer »).
    Rejoue
    `tests/integration/portfolio-bench.test.ts`, `tests/unit/portfolio.test.ts`, `tests/integration/portfolio.test.ts`.
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - **CH-169** — `src/renderer/features/portfolio/IndicatorsPanel.tsx` (fonction `UC21.indicateurs`, F clos, zone COORD ; BAO-7 a un
    accord sur ce fichier pour sa colonne « Météo » : annonce P-6 au journal de BAO-7) : dans la cellule du budget (l. 245-259), une
    marque « Dépassement à expliquer » (classe `portfolio-flag-warning`) quand `b.paidOverrunToExplain` est vrai (jamais d'après le
    texte des alertes), à côté de la marque « Dépassement » (l. 258), et la même mention dans le libellé lu (l. 249). Rien d'autre.
    **Pas dans la session 4a** : livré par la relance de la seconde moitié, avec CH-171 et CH-172. *(Orchestrateur, moment A, D-269 et D-270.)*
  - **CH-171, à résoudre (conditionné)** — `src/backend/modules/access/service.ts` (zone `access`, COORD-FUITES-D268) : dans
    `filterPortfolioOverview`, ligne du budget (l. 2317), remettre `paidOverrunToExplain` à `false` pour un lecteur qui ne lit pas tous
    les éléments du projet, comme `alerts: []` ; seule ligne de ce fichier touchée. **Pas dans la session 4a** : fait par la relance
    de la seconde moitié (niveau 3), sous ce passage nommé, après le **moment C** de COORD-FUITES-D268 (relances 1 et 2 relues,
    vérifiées et intégrées). *(Orchestrateur, moment A, D-269 et D-270.)*
  - **CH-172, à résoudre (conditionné à CH-171)** — `src/core/contracts/api/portfolio.ts` (fonction `UC21.indicateurs`, F clos, zone COORD) : dans
    `PortfolioBudget` (l. 85-94), le champ facultatif `paidOverrunToExplain?: boolean`, rien d'autre. **Pas dans la session 4a** : même
    relance, même condition que CH-171. *(Orchestrateur, moment A, D-269 et D-270.)*
  - **CH-170** — `src/core/documents/dashboard-print.ts` (BAO-16, actif ; annonce P-6 au journal de BAO-16) : dans le tableau des
    alertes du budget (l. 196), le libellé « Dépassement à expliquer » pour une alerte `kind === 'paid_overrun'` au lieu de « Seuil
    d'alerte ». Rien d'autre ; rejoue les essais `bao-16-*` du tableau de bord (dont l'essai d'égalité de `bao8-classeur-egalite`).
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - `src/core/contracts/api/finance.ts` (zone COORD, contrat du module ; BAO-8 seul titulaire, comme CH-164) : ajouts de la liste
    « Contrats » ci-dessous et les trois commentaires qui disent « atterrissage » (l. 115, 120, 202) réécrits ; aucune autre ligne.
    *(Orchestrateur, moment A, D-269 et D-270.)*
- **Essais attendus (rouges d'abord, sortie gardée)** : *(Orchestrateur, moment A, D-269 et D-270.)*
  - unitaires `tests/unit/bao8-cout-final.test.ts` (nouveau ; valeurs écrites à la main) : les cinq exemples ci-dessus ; commandé 0
    saisi et devis saisi (le devis) ; valeur saisie 0 (l'emporte) ; ligne annulée exclue ; dépassement calculé 500 € puis saisi
    450 € ; alerte présente quand la cause est vide ou faite d'espaces, absente quand elle est écrite ; type qui ne suit pas le
    payé : aucun dépassement et clés refusées ; mauvais type de champ refusé ; `quotesReceivedField` refusée (clé inconnue) ; colonnes
    payé, commandé, reste à commander présentes quand un type ne suit pas l'engagé ; aucun mot « atterrissage » dans les textes
    rendus ; `tests/unit/bao8-prevision.test.ts` l. 257 inversé et attentes recalées ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - intégration `tests/integration/bao8-montants-ia.test.ts` (nouveau) sur `classValuesOf` : devis, coût final saisi et coût du
    dépassement classés « montants », cause classée « textes longs » ; rejoue `ap-t15-*`, `ia-anon-etape1`, `ia-anon-etape5` ;
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - intégration en équipe : compte qui ne lit pas la ligne en dépassement → aucune alerte de dépassement, ni dans `finance.budget`
    ni dans l'export du tableau de bord ; compte qui la lit → l'alerte, nommée « Dépassement à expliquer » dans les deux exports ;
    réponse identique avec et sans taux saisis ; `portfolio-bench.test.ts` vert (égalité des messages) ; **lecteur partiel au
    portefeuille** (compte qui ne lit pas tous les éléments du projet) : aucune alerte de dépassement dans `portfolio.overview` (4a),
    ni marque (avec CH-171, relance de la seconde moitié) ; lecteur de tout le projet : l'alerte, `overrun` inchangé ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - unit-web (avec CH-171, relance de la seconde moitié) : la marque « Dépassement à expliquer » de `IndicatorsPanel` présente quand
    `paidOverrunToExplain` est vrai, absente sinon ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - unit-web `tests/unit-web/bao8-*.test.ts` : colonnes et libellés nouveaux (« Reste à commander »), dépassement sur la ligne ;
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - e2e `tests/e2e/bao8-budget-complet.spec.ts` recalé : champs choisis au Studio, devis saisi, coût final estimé lu à l'écran et dans
    l'export relu, alerte « dépassement à expliquer » vue dans l'encart du tableau de bord puis disparue après la saisie de la cause ;
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - inchangés et verts : `tests/unit/finance.test.ts`, `tests/integration/finance.test.ts`, `tests/unit/aud-3-trous.test.ts`,
    `tests/integration/acces-fuites-listes.test.ts`, `tests/integration/acces-fuites-balayage-complet.test.ts` ;
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - **titre piégé** (unit et unit-web) : une ligne **sans** dépassement dont le titre contient « dépassement à expliquer » → aucune
    alerte `paid_overrun`, libellé « Seuil d'alerte » ou « Attention » inchangé dans les exports pour ses autres alertes (4a) ;
    `paidOverrunToExplain` faux et aucune marque au portefeuille (avec CH-171, relance de la seconde moitié) ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - **mutations (au moins trois)** : (1) le devis pris avant le commandé ; (2) le plancher du payé retiré, ou non appliqué à une
    valeur saisie ; (3) `quoteAmountField` retiré de `AMOUNT_FIELDS` ; (4) alerte gardée quand la cause est écrite ; (5) alerte
    ajoutée à `computeBudget` mais pas au portefeuille (`portfolio-bench` rougit) ; (6) colonne cachée quand un type ne suit pas
    l'engagé ; (7) montant calculé dans le message quand un coût est saisi ; avec CH-171 (relance de la seconde moitié) : (8) marque
    du portefeuille absente ; (9) marque reconnue par le texte des alertes (l'essai du titre piégé rougit) ; (10)
    `paidOverrunToExplain` non remis à `false` pour un lecteur partiel. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Dépendances** : la relance 1 de l'étape 3 est intégrée (`08374e30`, contenu dans `735717ab`) ; 4a part de l'assemblage qui la
  contient. La seconde moitié (champ `paidOverrunToExplain`, CH-169, CH-171, CH-172) n'est pas dans la session 4a : une relance de
  BAO-8 au niveau 3, lancée après le moment C de COORD-FUITES-D268, la livre. *(Orchestrateur, moment A, D-269 et D-270.)*

#### Seconde moitié du portefeuille (reprise D-271, moment A, ORCH)

Reprise de la seconde moitié écrite avec 4a (D-269 et D-270 : champ du portefeuille, marque visible CH-169, filtre CH-171, contrat
CH-172), pour qu'elle soit lançable dès maintenant. Arbre lu : branche `moment-a-bao8-4bc`, tête `77a8e639d` ; chaque numéro de ligne
cité y a été vérifié. COORD-FUITES-D268 est clos (moment C fait) : la condition d'origine est levée. *(Orchestrateur, moment A, D-271.)*
Recalée le 2026-11-26 sur `7432db641` (relance 1 de 4d intégrée, fusionnée dans `moment-a-bao8-4bc` par `integ-g64`) : aucun fichier
cité dans cette section n'a changé ; les numéros de ligne restent justes. *(Orchestrateur, moment A, D-271.)*
Recalée le 2026-11-26 sur `80dc92e2b` après la relecture de niveau 3 de la reprise (« conforme avec réserves », aucune fuite) : réponse
21 du propriétaire écrite (les deux sortes) ; `portfolio-bench.test.ts` ajouté à CH-236 (R1). Le contrat `portfolio.ts` (CH-172) reste
écrit par la session de cette partie, seule à le toucher. *(Orchestrateur, moment A, D-271.)*

- **Niveau 3, effort élevé** (CH-171 touche un filtre d'accès). **UC** : UC-21 (indicateurs du portefeuille), UC-18 en raccord. *(Orchestrateur, moment A, D-271.)*
- **Constat** : *(Orchestrateur, moment A, D-271.)*
  - l'alerte du dépassement payé au-delà du commandé est déjà au portefeuille, **des deux sortes**, dans l'info-bulle (relance 1 de 4a,
    CH-212) : `BudgetLineLite.paidOverrun` porte `kind`, `computed`, `required` (`src/core/portfolio/indicators.ts` l. 293-305),
    rempli par `linePaidOverrun` et `paidOverrunAlertKind` (l. 431-441 : marque « dépassement disparu », retour exact et somme gardée
    déjà pris en compte, puisque c'est la même aide que le budget) ; message ajouté à `alerts` (l. 354) ; `overrun` ne lit que les
    alertes `danger` (l. 356) ; *(Orchestrateur, moment A, D-271.)*
  - `PortfolioBudget` (`src/core/contracts/api/portfolio.ts` l. 85-94) n'a pas de champ pour cette alerte ; la cellule du budget
    (`src/renderer/features/portfolio/IndicatorsPanel.tsx` l. 242-262) ne montre que la marque « Dépassement » (l. 258) et l'info-bulle
    (`title`, l. 250) ; classe `portfolio-flag-warning` existante (`portfolio.css` l. 19) ; le filtre « Dépassement de budget » ne lit
    que `overrun` (l. 58) ; *(Orchestrateur, moment A, D-271.)*
  - **lecteur partiel** : le portefeuille calcule déjà chaque ligne de projet sur les **seuls éléments lus** (`seenItems`,
    `src/backend/modules/portfolio/service.ts` l. 382-396, et `computeProjectRow` sur ces éléments, l. 592-596 ; essais
    `tests/integration/sec2a-portefeuille-totaux.test.ts`) : une sorte d'alerte tirée de ces lignes ne peut pas parler d'une ligne non
    lue. Il reste seulement que `filterPortfolioOverview` vide `alerts` pour un compte qui ne lit pas tous les éléments du projet
    (`src/backend/modules/access/service.ts` l. 2391), par prudence (textes sans identifiant), sans connaître le champ nouveau. *(Orchestrateur, moment A, D-271.)*
- **Ce que D-271 change** : deux sortes d'alerte (`paid_overrun`, cause obligatoire, « dépassement à expliquer » ; `paid_overrun_optional`,
  facultative, « dépassement de N € ») au lieu d'une ; un dépassement vu ou expliqué n'a pas d'alerte ; la marque « dépassement
  disparu » et le retour exact sont déjà lus par l'aide partagée. Le booléen `paidOverrunToExplain` prévu (une seule sorte) ne suffit
  plus. *(Orchestrateur, moment A, D-271.)*
- **Résultats attendus** : *(Orchestrateur, moment A, D-271.)*
  - **Contrat (CH-172)** : `PortfolioBudget.paidOverrunKind?: 'paid_overrun' | 'paid_overrun_optional' | null` — la sorte la plus forte
    parmi les lignes comptées du projet (obligatoire l'emporte sur facultative), `null` sans alerte ; il **remplace** le booléen
    `paidOverrunToExplain`, jamais livré. *(Orchestrateur, moment A, D-271.)*
  - **Calcul (CH-180)** : `budgetIndicator` en tire `paidOverrunKind` des `BudgetLineLite.paidOverrun` (jamais du texte d'une alerte) ;
    `overrun` et l'ordre des alertes inchangés ; égalité de `tests/integration/portfolio-bench.test.ts` gardée, son oracle recalé
    par CH-236 (ci-dessous). *(Orchestrateur, moment A, D-271.)*
  - **Marque visible (CH-169)** : à côté de « Dépassement » (l. 258), une marque de classe `portfolio-flag-warning` selon
    `b.paidOverrunKind` ; mention dans le libellé lu (l. 249). **Règle du propriétaire (D-271, réponse 21, question 23 : « Les deux »)** :
    **les deux sortes** portent une marque, mots de l'export du budget (`paidOverrunAlertLabel`) : « Dépassement à expliquer »
    (`paid_overrun`), « Dépassement du commandé » (`paid_overrun_optional`) ; un dépassement déjà vu ou expliqué ne porte pas de
    marque. Le filtre « Dépassement de budget » ne change pas. *(Orchestrateur, moment A, D-271.)*
  - **Filtre (CH-171), choix prudent de la coordination** : `paidOverrunKind` remis à `null` dans la même ligne que `alerts: []`
    (`access/service.ts` l. 2391), pour un compte qui ne lit pas tous les éléments du projet. La fuite que CH-171 devait fermer est
    déjà fermée en amont (calcul sur les éléments lus) ; ce qui reste est la cohérence avec les alertes vidées : sans elle, la marque
    se montrerait sans aucune alerte dans l'info-bulle. Coût dit : un lecteur partiel ne voit pas la marque, même pour ses lignes ; il
    voit l'alerte dans l'onglet Budget du projet. *(Orchestrateur, moment A, D-271.)*
  - **Guide (CH-235)** : `docs/guide/07-portefeuille.md`, une phrase sur la marque dans la colonne du budget (sortes, mots, lecteur
    partiel). Mots de D-271 (« commandé », « payé ») déjà en place. *(Orchestrateur, moment A, D-271.)*
  - Hors de cette partie, sans changement : l'export du portefeuille (`src/core/documents/portfolio-print.ts`, BAO-16) et le tableau de
    bord. *(Orchestrateur, moment A, D-271.)*
- **Fichiers et passages** : *(Orchestrateur, moment A, D-271.)*
  - **CH-180** (accepté, recalé) — `src/core/portfolio/indicators.ts` : `budgetIndicator` (l. 311-365) en tire `paidOverrunKind`,
    rien d'autre (prolonge aussi CH-212) ; *(Orchestrateur, moment A, D-271.)*
  - **CH-172** (passe à « accepté ») — `src/core/contracts/api/portfolio.ts` l. 85-94 : le champ facultatif `paidOverrunKind`, rien
    d'autre ; *(Orchestrateur, moment A, D-271.)*
  - **CH-169** (passe à « accepté ») — `IndicatorsPanel.tsx` l. 245-259 : marque et libellé, rien d'autre ; BAO-7 tient un accord sur
    ce fichier (colonne « Météo ») : **annonce P-6 écrite** au journal de BAO-7 ; *(Orchestrateur, moment A, D-271.)*
  - **CH-171** (passe à « accepté ») — `src/backend/modules/access/service.ts` l. 2391 seulement : `paidOverrunKind: null` à côté de
    `alerts: []` ; zone COORD (COORD-FUITES-D268 clos) ; UC08 et SEC, actifs, tiennent des parties de ce fichier : **annonces P-6
    écrites** à leurs fiches ; *(Orchestrateur, moment A, D-271.)*
  - **CH-235** (nouveau) — `docs/guide/07-portefeuille.md` : une phrase, zone COORD (F clos) ; *(Orchestrateur, moment A, D-271.)*
  - **CH-236** (nouveau) — attentes d'essais existants du portefeuille, **seulement** si un rejeu les montre rouges à cause du champ
    nouveau (forme d'un `toEqual`) : `tests/unit/portfolio.test.ts`, `tests/integration/portfolio.test.ts` (F, clos),
    `tests/unit-web/ux-portefeuille-priorites.test.ts` (U, clos), `tests/integration/coord-d268-relance3-portefeuille.test.ts`
    (COORD), `tests/integration/sec2a-portefeuille-totaux.test.ts` (SEC-2a, clos) ; liste écrite au journal **avant** de les
    modifier ; `tests/unit/bao-16-portefeuille-document.test.ts` (BAO-16, actif) : demande au coordinateur, sans le modifier. *(Orchestrateur, moment A, D-271.)*
    Ajout du 2026-11-26 (relecture de niveau 3 de la reprise, R1) : **`tests/integration/portfolio-bench.test.ts`** (EC-19, COORD,
    CH-65) rougira **à coup sûr** : son oracle `oracleBudget` (l. 172-188 sur `80dc92e2b`) rend un `PortfolioBudget` sans le champ
    nouveau, comparé par `toEqual` à `computeProjectRow` (l. 258). Seule modification permise : dans `oracleBudget`, ajouter
    `paidOverrunKind`, tiré du `kind` des alertes de `computeBudget(...)` (`b.alerts`, déjà calculé l. 177) — `'paid_overrun'` si une
    alerte porte ce `kind`, sinon `'paid_overrun_optional'` si une alerte porte celui-là, sinon `null` —, **jamais** de `BudgetLineLite`
    ni de `budgetIndicator` : l'oracle reste un calcul à part, et l'égalité prouve la sorte. Toujours présent, `null` sans alerte, comme
    dans `budgetIndicator`. Rien d'autre dans ce fichier. Titulaires de CH-236 : F, U, COORD (EC-19 et COORD-D268), SEC-2a, BAO-8. *(Orchestrateur, moment A, D-271.)*
  - Essais `bao8-*` de BAO-8 (nouveau `tests/integration/bao8-portefeuille-marque.test.ts`, `tests/unit-web/bao8-portefeuille-marque.test.ts`). *(Orchestrateur, moment A, D-271.)*
- **Essais attendus (rouges d'abord)** : `paidOverrunKind` selon les sortes (une ligne facultative non vue : `paid_overrun_optional` ;
  une obligatoire et une facultative : `paid_overrun` ; vue ou expliquée : `null` ; marque posée puis dépassement nouveau : la sorte ;
  retour exact : `null`) ; égalité du message et de la sorte avec `computeBudget` ; **lecteur partiel** : `paidOverrunKind` et `alerts`
  vides, marque absente, réponse égale pour une ligne lue et une non lue ; lecteur de tout le projet : marque présente ; titre piégé
  (« dépassement à expliquer » dans un titre) : aucune marque ; écran : marque et libellé lu selon la sorte, jamais d'après le texte. *(Orchestrateur, moment A, D-271.)*
- **Mutations** (lettre p, propres à cette partie) : (p1) sorte tirée du texte des alertes ; (p2) facultative l'emporte sur obligatoire ;
  (p3) `paidOverrunKind` non remis à `null` par le filtre (CH-171) ; (p4) marque pour un dépassement vu ou expliqué ; (p5) `overrun`
  rendu vrai par l'alerte `warning` ; (p6) marque d'après `alerts.length`. *(Orchestrateur, moment A, D-271.)*
- **Dépendances** : relance 1 de 4a intégrée (CH-212) ; COORD-FUITES-D268 clos. Aucun fichier commun avec la relance 1 de 4d, 4b ni 4c
  (tableau « Ordre et lancements en parallèle ») ; question 23 répondue (D-271, réponse 21 : les deux sortes). *(Orchestrateur, moment A, D-271.)*

#### Sous-étape 4b — budget complet et alerte réservée au droit des taux

- **Niveau 3.** Raison : le budget complet et son alerte se calculent avec le coût des ressources, donc avec les taux des personnes
  (donnée personnelle, BAO-5) ; une alerte, son absence ou un total peut révéler ce coût (règle des fuites, D-267). L'alerte de
  dépassement de 4a, elle, ne lit aucun taux : elle reste en 4a. *(Orchestrateur, moment A, D-269 et D-270.)*
- **UC** : UC-18. *(Orchestrateur, moment A, D-269.)*
- **Fichiers attribués (seuls modifiables)** : `src/core/finance/budget-outlook.ts` (`resourcesOutlook`, `withResourcesOutlook`),
  `src/core/finance/budget-export.ts` (bloc « Coût des ressources »), `src/renderer/features/finance/BudgetOutlookResources.tsx`,
  essais `bao8-*`, cette fiche ; guide : la section « Coût des ressources au budget » (même exception que 4a). *(Orchestrateur, moment A, D-269.)*
- **Passages bornés** : `src/core/contracts/api/finance.ts`, `BudgetOutlookResources` (l. 185-200) : un champ `alerts` et le
  commentaire de `complete` (l. 195) réécrit (sens nouveau). **Aucun autre** : `src/backend/modules/finance/index.ts` n'a pas à
  changer (le gestionnaire passe déjà le résumé entier à `withResourcesOutlook`, l. 39 et 51) ; s'il le fallait, c'est une demande.
  *(Orchestrateur, moment A, D-269 et D-270.)*
- **Essais attendus (rouges d'abord)** : *(Orchestrateur, moment A, D-269.)*
  - unitaires `tests/unit/bao8-ressources.test.ts` : 15 000 + 4 000 = 19 000 ; alerte à 18 000, aucune à 20 000 ni à 19 000 (égal :
    pas de dépassement) ; enveloppe vide : aucune alerte ; `hidden`, `no_rate`, `no_load`, `not_configured`, `unavailable` : ni
    montant ni alerte ; une ligne au payé plus grand que son commandé compte pour son payé dans le budget complet ;
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - intégration `tests/integration/bao8-ressources.test.ts`, **essai de non-fuite** : le même projet lu trois fois — sans taux, avec
    un taux qui laisse le budget complet sous l'enveloppe, avec un taux qui le fait dépasser (les taux sont sur l'espace) ; pour un
    compte sans `resources.setRate` (et pour un compte sans `resources.project`) : les trois réponses de `finance.budget` **égales**
    (`toEqual`) et les trois fichiers `.xlsx` exportés égaux (hors date de production) ; aucun `access.denied` au Journal ; pour un
    compte avec le droit : l'alerte à la troisième lecture seulement ; `summary.alerts` et `outlook.alerts` égaux dans les trois
    lectures pour tous les comptes ; tableau de bord, point d'avancement et portefeuille égaux avec et sans taux ; mode individuel ;
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - e2e `tests/e2e/bao8-ressources.spec.ts` : alerte lue par le compte avec le droit ; « non montré (droit) » et aucune alerte pour
    l'autre ; *(Orchestrateur, moment A, D-269.)*
  - **mutations (au moins trois)** : (1) `complete` calculé sur le prévu ; (2) alerte posée dans `outlook.alerts` ou `summary.alerts` ;
    (3) alerte calculée aussi hors de l'état `shown` ; (4) champ `alerts` absent seulement quand il n'y a pas de dépassement.
    *(Orchestrateur, moment A, D-269 et D-270.)*
- **Dépendances** : après 4a intégrée (la somme des coûts finaux vient de 4a). Le budget complet d'un lecteur partiel dépendra de la
  correction de BAO-8-D12 par la coordination (zone `access`, non attribuée à BAO-8). *(Orchestrateur, moment A, D-269 et D-270.)*
  Ajout du 2026-11-25 (D-271, réponse 14) : 4b vient aussi **après la relance 2 de 4a, la relance 3, l'étape 4d et sa relance 1** intégrées (la
  relance 3 et 4d sont faites par une même session) (mêmes fichiers d'écran
  et d'export, `BudgetTab.tsx` et `budget-export.ts` : une seule session à la fois). *(Orchestrateur, moment A, D-271.)*

#### Sous-étape 4b (reprise D-271, moment A, ORCH)

Reprise de la sous-étape 4b ci-dessus (écrite avant D-271), pour qu'elle soit lançable dès l'intégration de la relance 1 de 4d. Arbre
lu : `moment-a-bao8-4bc`, tête `77a8e639d` ; chaque numéro de ligne cité y a été vérifié. *(Orchestrateur, moment A, D-271.)*
Recalée le 2026-11-26 sur `7432db641` : la relance 1 de 4d est **intégrée** (relue au niveau 3 « conforme avec réserves », aucune
fuite) ; la condition de départ de 4b est remplie. Depuis `77a8e639d`, parmi les fichiers cités ici, seuls ont changé
`src/core/access/catalog.ts` (D24 : le libellé est bien l. 477), `src/core/finance/budget-export.ts` (tableau « Dépassements », hors du
bloc « Coût des ressources ») et le guide 06 (la section « Coût des ressources au budget » passe de la l. 273 à la l. 289, recalée
ci-dessous) ; `budget-outlook.ts`, le contrat `finance.ts`, `finance/index.ts` et `access/service.ts` n'ont pas changé. Ses deux réserves
sont ajoutées à 4b (même titulaire, mêmes fichiers) : point « Réserves de la relance 1 de 4d » ci-dessous. *(Orchestrateur, moment A, D-271.)*
Recalée le 2026-11-26 sur `80dc92e2b` après la relecture de niveau 3 de la reprise (« conforme avec réserves », aucune fuite) : R2
(contrat écrit par la coordination avant le lancement), R5 (textes exacts, tueur de (b6), essai d'écran, `complete` sans prévu) ; les
numéros de ligne cités restent justes sur cette tête. *(Orchestrateur, moment A, D-271.)*

- **Niveau 3, effort élevé** (inchangé : le budget complet et son alerte se calculent avec les taux des personnes). **UC** : UC-18. *(Orchestrateur, moment A, D-271.)*
- **Constat** : *(Orchestrateur, moment A, D-271.)*
  - le budget complet existe depuis l'étape 3, mais au sens ancien : `complete` = **total prévu** des lignes + coût prévu des ressources
    (`src/core/finance/budget-outlook.ts` l. 633, dans `resourcesOutlook` l. 581-670 ; contrat `BudgetOutlookResources.complete`,
    `src/core/contracts/api/finance.ts` l. 259-260) ; aucune alerte de ressources (`BudgetOutlookResources` l. 249-264 n'a pas
    d'`alerts`) ; *(Orchestrateur, moment A, D-271.)*
  - le coût final estimé par ligne et son total sont livrés par 4a (`lineEstimate` l. 315 ; `outlook.totals.forecast`), avec deux alertes
    de prévision de projet, sans taux (`computeBudgetOutlook`, l. 503-515 : coût final estimé au-delà du prévu, au-delà de l'enveloppe) ;
    *(Orchestrateur, moment A, D-271.)*
  - le gestionnaire `finance.budget` ajoute les ressources seulement à la lecture du budget ou à son export, après le droit des taux
    (`src/backend/modules/finance/index.ts` l. 29-51) ; le lecteur partiel (demande BAO-8-D12, **faite**) : le budget est recalculé sur
    ses lignes lues et le budget complet refait par la **même** aide `withResourcesOutlook` (`src/backend/modules/access/service.ts`
    l. 2177-2198) : une alerte ajoutée dans `resourcesOutlook` y suit sans changement de ce fichier ; *(Orchestrateur, moment A, D-271.)*
  - **D24 et le libellé « des lignes »** : faits par la relance 1 de 4d (CH-234, `src/core/access/catalog.ts` l. 477) ; **4b n'y touche
    pas** : ni `catalog.ts`, ni le bouton d'export, ni `overrunHistory`. *(Orchestrateur, moment A, D-271.)*
- **Ce que D-271 change pour 4b** : les mots seulement — « commandé », « payé », « Reste à commander » dans tout texte nouveau (balayage
  de `tests/unit/bao8-mots-outil.test.ts`, qui fait rougir un mot ancien ; correction du 2026-11-26, R5 : ce balayage ne lit **pas** les
  textes des ressources, `withResourcesOutlook` n'y est pas appelé ; les textes de 4b sont gardés par les égalités exactes de
  `bao8-ressources`, point « Textes exacts » ci-dessous) ; l'alerte de 4b n'est **pas** une alerte de dépassement payé :
  ni `kind`, ni sorte `paid_overrun`, ni marque, ni somme gardée ; elle ne va ni dans `summary.alerts`, ni au portefeuille, ni au tableau de
  bord. Rien de l'historique n'est touché (réponse 12). *(Orchestrateur, moment A, D-271.)*
- **Ce qui reste à faire** (règles de D-269 et D-270, inchangées) : *(Orchestrateur, moment A, D-271.)*
  - `complete` = **somme des coûts finaux estimés** des lignes comptées (`outlook.totals.forecast`) + coût prévu des ressources ; une ligne
    au payé plus grand que son commandé compte pour son coût final estimé, qui n'est jamais moins que le payé (`lineEstimate`) ;
    *(Orchestrateur, moment A, D-271.)*
  - alerte « Budget complet au-delà de l'enveloppe : le budget complet (19 000 €) dépasse « Enveloppe » (18 000 €) de 1 000 € » dans
    `outlook.resources.alerts`, **seulement à l'état `shown`** (droit des ressources et des taux) ; égal : pas d'alerte ; enveloppe vide :
    aucune ; même enveloppe que l'alerte existante (`summary.envelope`), aucune lecture nouvelle ; *(Orchestrateur, moment A, D-271.)*
  - explication `budget_complete` réécrite (somme des coûts finaux estimés) ; la phrase « Règle proposée en attendant la décision du
    propriétaire » retirée (la règle est décidée : D-269 et D-270, budget complet = somme des coûts finaux estimés + coût prévu des
    ressources, alerte au-delà de l'enveloppe montrée aux seuls comptes qui ont le droit des taux) ; écran (`BudgetOutlookResources.tsx`) et export (bloc « Coût des
    ressources ») montrent l'alerte ; guide 06, section « Coût des ressources au budget » (l. 289 sur `7432db641`). *(Orchestrateur, moment A, D-271.)*
- **Textes exacts** (R5 ; proposition de la coordination pour les mots, à reprendre mot pour mot ; la règle, elle, est décidée) : *(Orchestrateur, moment A, D-271.)*
  - alerte, `level: 'warning'`, sur le modèle des deux alertes de prévision (`budget-outlook.ts` l. 503-515), avec l'apostrophe ’ du
    code : « Budget complet au-delà de l’enveloppe : le budget complet (19 000 €) dépasse « Enveloppe » (18 000 €) de 1 000 €. » —
    « Enveloppe » est le libellé du champ de l'enveloppe (`summary.envelope.label`) ; *(Orchestrateur, moment A, D-271.)*
  - explication `budget_complete` (libellé inchangé, « Budget complet (lignes + ressources) ») : « Somme des coûts finaux estimés des
    lignes + coût prévu des ressources : 15 000 € + 4 000 € = 19 000 €. Les coûts finaux estimés ne comptent que les lignes du budget
    que votre compte lit ; le coût des ressources ne compte que les éléments que votre compte lit. Montré à part : les totaux des
    lignes, le coût final estimé et les alertes du budget ne changent pas. Si des lignes du budget comptent déjà le coût de personnes,
    il est compté deux fois ici. » (la phrase « Règle proposée en attendant la décision du propriétaire. » disparaît) ; *(Orchestrateur, moment A, D-271.)*
  - ces deux textes sont exigés **en entier** (`toBe`, espaces normalisés comme aujourd'hui) dans `tests/unit/bao8-ressources.test.ts` ;
    l'écran (`tests/unit-web/bao8-ressources-ecran.test.ts`) et l'export (`tests/integration/bao8-ressources.test.ts`) les montrent ;
    **tueur de (b6)** : l'égalité exacte de l'alerte dans `tests/unit/bao8-ressources.test.ts` (un mot ancien la fait rougir). *(Orchestrateur, moment A, D-271.)*
- **`complete` quand aucun type ne suit le prévu** (R5) : aujourd'hui `null`, avec l'explication « Aucun type de ligne ne suit le
  montant prévu : budget complet non calculé. » (`budget-outlook.ts` l. 633 et 661 ; essai `tests/unit/bao8-ressources.test.ts`
  l. 135-140). **Proposition de la coordination** (lecture de la règle D-269 et D-270, qui ne parle pas du prévu) : `complete` est
  calculé dès l'état `shown`, même sans prévu, puisque la somme des coûts finaux estimés est toujours un nombre
  (`BudgetOutlookAmounts.forecast`, « une ligne sans aucun montant compte 0 ») ; `null` seulement hors de l'état `shown` ; l'essai
  l. 135-140 devient « aucun type ne suit le prévu : budget complet = somme des coûts finaux estimés + coût » ; la phrase « non
  calculé » n'a plus lieu d'être. Autre choix : garder `null` sans prévu, comme aujourd'hui. Le choix est fixé dans le commentaire du
  contrat écrit par la coordination avant le lancement (point « Contrat » ci-dessous) ; 4b suit ce commentaire. *(Orchestrateur, moment A, D-271.)*
- **Réserves de la relance 1 de 4d, faites par 4b** (relecture de niveau 3 du 2026-11-26 sur `7432db641`, « conforme avec réserves »,
  aucune fuite) : *(Orchestrateur, moment A, D-271.)*
  - **m1 — essai manquant : la relecture d'une ligne part avec le compte de la lecture gardée.** Le code le fait déjà :
    `src/renderer/features/finance/BudgetOverrunSection.tsx` l. 222 (`fill`, dans `OverrunHistoryStore`) appelle
    `this.deps.callFor(read.account, 'history.list', q)`, épinglé au compte de la lecture gardée ; si le compte du poste a changé, le
    noyau refuse l'appel sans rien lire et sans inscription au Journal (`callFor`, `src/renderer/api/client.ts` l. 200-208). Aucun essai
    ne le prouve. Exemple : Marie (aperçu « oui ») a la section ouverte, son historique est lu ; le poste passe à Paul (aperçu « oui »
    lui aussi, pour qu'un appel non épinglé réussisse et se voie) ; l'avis de changement de la ligne LB-3 (genre `item`) arrive
    **avant** l'avis de compte (`access_account`). Attendu : un seul appel, `{ account: 'marie', id: 'id-LB-3' }`, refusé ; rien de lu
    sous Paul n'entre dans l'historique gardé de Marie ; puis, à l'avis de compte, tout est vidé et relu sous Paul (trois appels
    `paul`), sans erreur à la fin. Essai du magasin dans `tests/unit-web/bao8-espace-depassements-ecran.test.ts`, bloc « 4d, relance 1
    — relectures bornées… », avec le poste d'essai `post()` déjà écrit (il refuse un appel dont le compte n'est pas celui du poste).
    Cet essai est **vert sur le code d'aujourd'hui** (il protège un comportement déjà juste) : sa preuve est la mutation (b7), à tuer.
    L'essai ne fixe pas ce que l'écran montre entre les deux avis ; si la session y voit un message d'erreur, elle l'écrit en limite au
    journal, sans rien changer d'autre. *(Orchestrateur, moment A, D-271.)*
  - **m2 — commentaire périmé du contrat** au-dessus de `finance.exportBudget` (`src/core/contracts/api/finance.ts` l. 460-463) : il dit
    encore « L'écran ne le demande que si l'aperçu du droit de lire l'historique est acquis sans condition ». Depuis la réponse 20, l'écran
    demande `overrunHistory` si l'aperçu est « oui » ou « selon l'élément » (`yes` ou `partial` ; `BudgetExportButton.tsx` l. 8-10 et
    l. 52), et le refus d'une ligne n'arrête plus l'export : la ligne reste à l'état présent avec sa phrase, toute autre erreur l'arrête
    (`src/backend/modules/finance/budget-export.ts` l. 9-16). **Texte seul** : aucun type, aucun schéma, aucun essai changé. Texte
    proposé (proposition de la coordination, à reprendre mot pour mot ou à mieux dire sans changer le sens) : « Étape 4d (D-271,
    réponses 14 et 20) : tableau « Dépassements » ; `overrunHistory` vrai : le serveur relit aussi l'historique de chaque ligne rendue par
    `finance.budget`, ligne par ligne (`history.list`, sous les droits du compte), pour y écrire les dépassements passés, leurs gestes
    et leurs dates ; une ligne dont le compte ne lit pas l'historique reste à l'état présent, avec sa phrase, et l'export continue ;
    toute autre erreur l'arrête ; absent : l'état présent seulement. L'écran le demande si l'aperçu du droit de lire l'historique est
    « oui » ou « selon l'élément » (`yes` ou `partial`), jamais à « non ». » Répond à la demande BAO-8-D26 (e) : le commentaire est
    attribué à 4b. *(Orchestrateur, moment A, D-271.)*
    Recalé le 2026-11-26 (R2, choix de la coordination) : ce commentaire est **écrit par la coordination** avant le lancement de 4b,
    avec les ajouts de 4b et de 4c au contrat ; 4b ne le modifie pas, il vérifie seulement qu'il est en place. *(Orchestrateur, moment A, D-271.)*
  - **Ordre dans 4b** (recalé le 2026-11-26, R2) : m1 en premier (un fichier d'essai que personne d'autre n'écrit) ; m2 n'est plus fait
    par 4b (écrit par la coordination avant le lancement). *(Orchestrateur, moment A, D-271.)*
- **Fichiers attribués** : `src/core/finance/budget-outlook.ts` (`resourcesOutlook`, `withResourcesOutlook`, rien d'autre) ;
  `src/core/finance/budget-export.ts` (bloc « Coût des ressources » seulement) ; `src/renderer/features/finance/BudgetOutlookResources.tsx` ;
  essais `bao8-ressources` (unitaire, intégration, e2e) et `bao8-classeur-egalite` ; cette fiche ; guide 06, section « Coût des
  ressources au budget » (exception de BAO-8). **Contrat** `finance.ts` : **non attribué à 4b** (R2, choix de la coordination, règle de
  `CLAUDE.md` : stabiliser les contrats partagés avant de déléguer, un seul responsable à la fois) : la coordination y écrit, avant le
  lancement, `BudgetOutlookResources.alerts?: BudgetOutlookAlert[]`, le commentaire de `complete` (l. 259, sens nouveau) et le
  commentaire m2 ; 4b ne modifie pas ce fichier ; un besoin nouveau va en demande au coordinateur. **Aucun passage nouveau** ;
  `finance/index.ts` et `access/service.ts` ne changent pas. Ajout du 2026-11-26 (R5) : `tests/unit-web/bao8-ressources-ecran.test.ts`
  (écran de la section, alerte et explication). *(Orchestrateur, moment A, D-271.)*
  Ajouts du 2026-11-26 (réserves m1 et m2) : `tests/unit-web/bao8-espace-depassements-ecran.test.ts` (un essai nouveau, rien d'autre) ;
  au contrat `finance.ts`, le commentaire au-dessus de `finance.exportBudget` (l. 460-463, texte seul) — retiré le même jour (R2) :
  écrit par la coordination. `BudgetOverrunSection.tsx`
  n'est **pas** attribué : il ne change pas (si l'essai de m1 rougit sur le code d'aujourd'hui, la session s'arrête et le dit au
  coordinateur). Toujours aucun passage nouveau : les deux fichiers sont à BAO-8. *(Orchestrateur, moment A, D-271.)*
- **Essais attendus (rouges d'abord)** : ceux de la section d'origine, recalés sur le code d'aujourd'hui : unitaires (15 000 + 4 000 =
  19 000 ; alerte à 18 000, aucune à 20 000 ni à 19 000 ; enveloppe vide ; `hidden`, `no_rate`, `no_load`, `not_configured`,
  `unavailable` : ni montant ni alerte ; ligne au payé au-delà du commandé comptée à son payé) ; **intégration, non-fuite** (le même projet
  lu sans taux, avec un taux sous l'enveloppe, avec un taux au-delà : pour un compte sans `resources.setRate` ou sans `resources.project`,
  les trois réponses de `finance.budget` égales et les trois classeurs égaux hors date ; aucun refus inscrit ; pour un compte avec le
  droit, l'alerte à la troisième lecture seulement ; `summary.alerts` et `outlook.alerts` égaux dans les trois lectures ; tableau de
  bord, point d'avancement et portefeuille égaux avec et sans taux) ; **lecteur partiel avec le droit des taux** : budget complet égal
  à celui d'un projet qui n'aurait que ses lignes lues (somme de leurs coûts finaux) ; e2e `bao8-ressources` ; balayage des mots
  (`bao8-mots-outil`) vert avec le texte nouveau. *(Orchestrateur, moment A, D-271.)*
  Recalé le 2026-11-26 (R5) : `bao8-mots-outil` ne lit pas les textes des ressources : il reste vert sans rien prouver pour 4b ; la
  preuve des mots est l'égalité exacte des deux textes (point « Textes exacts ») ; écran : `tests/unit-web/bao8-ressources-ecran.test.ts`
  montre l'alerte et l'explication nouvelle pour un compte à l'état `shown`, aucune alerte dans les autres états ; essai « aucun type
  ne suit le prévu » selon le choix fixé au contrat. *(Orchestrateur, moment A, D-271.)*
- **Mutations** (lettre b) : (b1) `complete` calculé sur le prévu ; (b2) alerte posée dans `outlook.alerts` ou `summary.alerts` ; (b3)
  alerte hors de l'état `shown` ; (b4) `alerts` absent seulement sans dépassement ; (b5) budget complet d'un lecteur partiel sur toutes
  les lignes ; (b6) un mot ancien (« engagé ») dans le texte de l'alerte. *(Orchestrateur, moment A, D-271.)*
  Ajout du 2026-11-26 (m1) : (b7) appel non épinglé à `BudgetOverrunSection.tsx` l. 222 : `read.account` remplacé par `undefined` (compte
  global du moment) ou par le compte courant du poste ; l'essai de m1 doit rougir. m2 est un texte : aucune mutation, vérifié par la
  relecture. *(Orchestrateur, moment A, D-271.)*
  Ajout du 2026-11-26 (R5) : tueur de (b6) : l'égalité exacte de l'alerte (`tests/unit/bao8-ressources.test.ts`) ; (b8) `complete`
  remis à `null` quand aucun type ne suit le prévu (si la proposition est gardée ; sinon, mutation inverse : `complete` calculé sans
  prévu). *(Orchestrateur, moment A, D-271.)*
- **Dépendances** : après la relance 1 de 4d intégrée (mêmes fichiers : `budget-outlook.ts`, `budget-export.ts`, contrat, guide 06) ;
  avant 4c-2 (mêmes fichiers). En parallèle possible avec 4c-1 et la seconde moitié du portefeuille (tableau « Ordre et lancements en
  parallèle »). *(Orchestrateur, moment A, D-271.)*
  Condition remplie le 2026-11-26 : relance 1 de 4d intégrée (`7432db641`) ; 4b peut partir, de cette tête ou d'une tête qui la contient. *(Orchestrateur, moment A, D-271.)*

#### Sous-étape 4c — plusieurs années, répartition prévue, réel par année

- **Niveau 1, Opus 5.5, effort moyen.** Raison : dates et sommes par année sur des champs de la ligne elle-même ; aucun taux (le coût
  des ressources reste sans année, Q2 de D-268) ; depuis le choix de B1, plus rien n'y touche un droit de lecture : la répartition
  est lue avec la ligne, sous son droit. Le branchement des pièces de BAO-10 (filtre d'accès des sources) n'est **pas** dans cette
  sous-étape (CH-179). *(Orchestrateur, moment A, D-269 et D-270.)*
- **UC** : UC-18. *(Orchestrateur, moment A, D-269.)*
- **Fichiers attribués (seuls modifiables)** : `src/core/finance/budget-outlook.ts`, `src/core/finance/budget.ts` (lecture de la fin, de
  la répartition et du paramètre `extra` daté ; rien d'autre), `src/core/finance/budget-export.ts`,
  `src/renderer/features/finance/BudgetOutlook*.tsx`, `src/renderer/features/finance/BudgetTab.tsx`, essais `bao8-*`,
  `tests/fixtures/bao8/**` (chemin réservé, encore inexistant), cette fiche. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Fichiers partagés (ajouts annoncés)** : `src/core/finance/config.ts` (`endDateField`, `plannedSplitField` et leurs contrôles :
  champ `date`, champ `text`) ; `src/core/finance/recommended.ts` (champs « Fin de la ligne » et « Répartition prévue » du type
  `ligne_budgetaire`) ; guide (mêmes sections que 4a, même exception). *(Orchestrateur, moment A, D-269 et D-270.)*
- **Passages bornés** : *(Orchestrateur, moment A, D-269 et D-270.)*
  - `src/core/contracts/api/finance.ts` : ajouts de la liste « Contrats » (4c) ; *(Orchestrateur, moment A, D-269.)*
  - **CH-178** — `src/backend/modules/providers/contexts/classes.ts` : dans `classValuesOf` (l. 66-86), une valeur de classe
    « montants » par entrée lisible de `plannedSplitField` (champ `text`), à côté des champs de `amountFields` (l. 57-64), même commit
    que la clé ; annonce P-6 au journal d'IA-REF. Essai dans les deux sens, avec le constat écrit par la session : classe « montants »
    décochée → aucune valeur de la répartition dans le contexte ; cochée → chaque montant présent, et masqué par IA-ANON ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - **CH-177** (prolongé) — `ModulesEditor.tsx` : deux `FieldSelect` « Fin de la ligne » (champs `date`) et « Répartition prévue »
    (champs `text`) sur le même modèle. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Essais attendus (rouges d'abord)** : unitaires `tests/unit/bao8-annees.test.ts` (nouveau ; valeurs à la main) : ligne 2026-2027 sans
  répartition (tout « Non réparti »), avec « 2026 : 8000 ; 2027 : 1000 » (non réparti 1 000), répartition au-delà du prévu (non réparti
  0, écart dit), répartition illisible (tout non réparti, dit), fin avant début (une année) ; ligne d'une année sans pièce datée
  (réel dans son année) ; ligne sur deux ans sans pièce (« 6 000 € payés, année non connue ») ; avec un `extra` daté (calcul pur, sans
  branchement) : l'exemple 6 000 / 2 000 / 1 000, la facture sans date de paiement absente du payé, une date de paiement hors des années
  de la ligne (comptée dans son année), une commande datée de 5 000 € sur 8 000 € commandés (3 000 € en « année non connue »), des
  pièces supérieures aux montants de la ligne (écart dit, non daté 0) ; **intégration en équipe : un compte qui ne lit pas la ligne ne
  reçoit ni ses montants par année, ni sa répartition, ni la rangée de son année** (réponse de `finance.budget` et export) ; classe
  « montants » de la répartition (`classValuesOf`) ; e2e `bao8-*` : ligne sur deux ans, sa répartition saisie sur la ligne, à l'écran et
  dans l'export ; **mutations** : (1) prévu partagé à parts égales ; (2) facture comptée à sa date de facture ; (3) facture sans date de
  paiement comptée payée ; (4) réel d'une ligne d'une seule année mis en « année non connue » ; (5) année lue en UTC ; (6) « Non
  réparti » négatif ; (7) `plannedSplitField` non classé « montants ». *(Orchestrateur, moment A, D-269 et D-270.)*
- **Dépendances** : après 4b intégrée (mêmes fichiers). Le réel daté **à l'écran** attend en plus : la demande BAO-8-D15 faite par
  BAO-10 (date de commande, date de paiement des factures) ; un passage, à donner à un moment A suivant, sur la lecture du budget
  (`src/backend/modules/finance/service.ts` l. 50-53 : appel de `computeBudget` avec `extra`) et sur le filtre de `finance.budget`
  (`src/backend/modules/access/service.ts` l. 1769-1773 : retirer les pièces que le compte ne lit pas, demande BAO-8-D2) — inscrit
  **CH-179, à résoudre, non attribué**, après le **moment C** de COORD-FUITES-D268 (relances 1 et 2 relues, vérifiées et intégrées ;
  elles touchent ces zones). D'ici là,
  4c livre le calcul pur prêt à recevoir les dates et l'écran « en attendant ». *(Orchestrateur, moment A, D-269 et D-270.)*
  Ajout du 2026-11-25 (D-271, réponse 14) : 4c vient donc aussi **après l'étape 4d** (par 4b ; mêmes fichiers d'écran et d'export). *(Orchestrateur, moment A, D-271.)*

#### Sous-étape 4c (reprise D-271, moment A, ORCH)

Reprise de la sous-étape 4c ci-dessus (écrite avant D-271), pour qu'elle soit lançable dès l'intégration de la relance 1 de 4d, et
coupée en trois parties pour tourner au plus tôt (4c-1 n'attend pas la relance 1 de 4d). Arbre lu : `moment-a-bao8-4bc`, tête `77a8e639d` ; chaque numéro de ligne cité y a
été vérifié. *(Orchestrateur, moment A, D-271.)*
Recalée le 2026-11-26 sur `7432db641` (relance 1 de 4d intégrée) : parmi les fichiers cités ici, seuls `src/core/finance/budget-export.ts`
(sans numéro de ligne cité) et le guide 06 ont changé ; la section « Par année et par nature » passe de la l. 237 à la l. 253, recalée
ci-dessous. *(Orchestrateur, moment A, D-271.)*
Recalée le 2026-11-26 sur `80dc92e2b` après la relecture de niveau 3 de la reprise (« conforme avec réserves », aucune fuite) : R2
(contrat écrit par la coordination avant le lancement), R3 (facture sans date de paiement), R4 (`index.ts`, CH-178 élargi, limite de
4c-1 seule, arrêt sur un essai non attribué) ; les numéros de ligne cités restent justes sur cette tête. *(Orchestrateur, moment A, D-271.)*

- **Niveau 1, Opus 5.5, effort moyen** (inchangé : dates et sommes par année sur des champs de la ligne, aucun taux). **UC** : UC-18. *(Orchestrateur, moment A, D-271.)*
- **Constat** : *(Orchestrateur, moment A, D-271.)*
  - « Par année » existe depuis l'étape 1 : une ligne compte pour l'année de **sa** date (`budgetLineDate`,
    `src/core/finance/budget-outlook.ts` l. 64 ; groupes l. 403-407, « Sans année » ; explication l. 490 : « une dépense sur deux ans se
    saisit en deux lignes ») ; aucune fin de ligne, aucune répartition, aucun réel daté : `BudgetTypeConfigSchema`
    (`src/core/finance/config.ts` l. 17-34) n'a ni `endDateField` ni `plannedSplitField` ; *(Orchestrateur, moment A, D-271.)*
  - le paramètre `extra` ne porte que `committed`, `actual` et `sources: { itemId }[]` (`src/core/contracts/api/finance.ts` l. 198-200) ;
    le raccord des achats (BAO-10) rend « Commandé selon les pièces … ; facturé selon les pièces : 1 500 € (2 factures …), dont payé :
    non connu » (D-271, réponse 10 ; CH-229) ; la **date de paiement** d'une facture n'existe pas encore (demande BAO-8-D15, étape 4 de
    BAO-10, non faite) ; *(Orchestrateur, moment A, D-271.)*
  - IA : les montants de la ligne partent par la classe « montants » (`AMOUNT_FIELDS`, `src/backend/modules/providers/contexts/classes.ts`
    l. 52 ; `classValuesOf` l. 66-86) ; Studio : les choix de champs du budget sont à `src/renderer/features/studio/ModulesEditor.tsx`
    l. 375-384 (« Montant du devis », « Coût final estimé saisi » de 4a, l. 383-384). *(Orchestrateur, moment A, D-271.)*
- **Ce que D-271 change pour 4c** : les mots — « commandé », « payé », « Reste à commander » ; « Non réparti », « année non connue » ;
  facturé ne vaut jamais payé (réponse 10) : une facture sans date de paiement n'entre dans aucun payé par année ; elle n'ajoute rien au
  commandé par année, qui vient des seules commandes (D-270, réponse 6, inchangée : pas dans le payé ; recalé le 2026-11-26, R3 : la
  phrase d'avant, « reste dans le commandé de son année », était une précision non décidée) ; rien n'est effacé de l'historique (une répartition réécrite garde l'ancienne valeur, réponse 12).
  Le dépassement, sa cause, sa marque et l'espace des dépassements ne sont pas touchés par 4c. *(Orchestrateur, moment A, D-271.)*
- **Avant et après la date de paiement (BAO-8-D15), sans rien inventer** : *(Orchestrateur, moment A, D-271.)*
  - **avant** (ce que 4c livre) : prévu par année d'après la répartition saisie (`plannedSplitField`), « Non réparti » pour le reste ;
    payé et commandé d'une ligne **d'une seule année** dans cette année ; ceux d'une ligne **sur plusieurs années** en « année non
    connue » ; le calcul pur reçoit déjà des pièces datées (`extra`) et les range (essais avec un `extra` écrit à la main), mais **aucune
    pièce datée n'arrive au budget** ; à l'écran, la phrase « Le réel par année des pièces d'achat viendra des dates des commandes et des
    paiements des factures. » ; *(Orchestrateur, moment A, D-271.)*
  - **après** l'étape 4 de BAO-10 (date de commande, `paidDate` des factures) **et** le branchement CH-179 (lecture du budget avec
    `extra`, `src/backend/modules/finance/service.ts` ; filtre des sources, `src/backend/modules/access/service.ts`), tous deux hors
    de BAO-8 : les commandes vont à l'année de leur date ; une facture va au payé de l'année de sa date de paiement ; une facture
    sans date de paiement n'entre dans aucun payé par année et n'ajoute rien au commandé par année, qui vient des seules commandes
    (recalé le 2026-11-26, R3). **Ordre à noter** : D-272 met l'étape 4 de BAO-10 après la fin de l'étape 4 de BAO-8 ; le
    branchement daté (CH-179) n'est donc **pas** dans l'étape 4 de BAO-8 : il vient après l'étape 4 de BAO-10, par un moment A à part
    (4c-3). *(Orchestrateur, moment A, D-271.)*
- **Découpage proposé par la coordination** (pour lancer au plus tôt) : *(Orchestrateur, moment A, D-271.)*
  - **4c-1 — calcul et configuration**, sans écran : fichier **nouveau** `src/core/finance/budget-years.ts` (calcul pur : lecture de la
    répartition « année : montant », prévu par année et non réparti, payé et commandé par année d'une ligne, rangement des pièces datées
    d'un `extra`) et son essai `tests/unit/bao8-annees.test.ts` ; `src/core/finance/config.ts` (clés `endDateField`, champ `date`, et
    `plannedSplitField`, champ `text`, et leurs contrôles) ; `src/core/finance/recommended.ts` (champs « Fin de la ligne » et
    « Répartition prévue » de l'exemple) ; contrat `finance.ts` (ajouts 4c de la liste « Contrats » : `BudgetTypeConfig`, `BudgetLine`,
    `BudgetOutlookGroup.kind`, forme des sources de `BudgetExtra` et `BudgetLinkedAmounts`) ; **CH-177** (Studio, deux `FieldSelect`
    après l. 384) ; **CH-178** (`classValuesOf`, l. 66-86 : la répartition part avec la classe « montants »). *(Orchestrateur, moment A, D-271.)*
    Recalé le 2026-11-26 après la relecture de niveau 3 de la reprise : *(Orchestrateur, moment A, D-271.)*
    - **contrat (R2, choix de la coordination)** : les ajouts de 4c à `src/core/contracts/api/finance.ts` (l. 23-212 sur `80dc92e2b`)
      sont **écrits par la coordination avant le lancement**, avec ceux de 4b ; 4c-1 (et ensuite 4c-2) ne modifient pas ce fichier ; un
      besoin nouveau va en demande au coordinateur ; *(Orchestrateur, moment A, D-271.)*
    - **`src/core/finance/index.ts` attribué (R4)** : une ligne ajoutée, `export * from './budget-years';`, rien d'autre (fichier
      partagé, ajout annoncé au journal) ; *(Orchestrateur, moment A, D-271.)*
    - **CH-178 élargi (R4)** à `src/backend/modules/providers/contexts/classes.ts` l. 52-86 : `AMOUNT_FIELDS` (l. 52), `amountFields`
      (l. 56-64, qui relit la configuration du bloc budget par `validateFinanceConfig`) et `classValuesOf` (l. 66-86) ; la répartition
      est lue dans la configuration du type comme les autres champs de montant, puis découpée en une valeur par entrée lisible ;
      rien d'autre dans ce fichier ; annonces P-6 de l'élargissement écrites au journal d'IA-REF et à la fiche d'AP ; *(Orchestrateur, moment A, D-271.)*
    - **limite de 4c-1 seule (R4)** : tant que 4c-2 n'est pas intégrée, « Fin de la ligne » et « Répartition prévue » se désignent au
      Studio et se saisissent sur la ligne, mais **n'ont aucun effet sur le budget** (ni rangée, ni montant, ni alerte) ; l'explication
      « Ventilation par année » dit encore « une dépense sur deux ans se saisit en deux lignes » (`src/core/finance/budget-outlook.ts`
      l. 490) jusqu'à 4c-2 ; la répartition part déjà à l'IA avec la classe « montants » (CH-178). Limite à écrire au journal de 4c-1 et
      au guide seulement par 4c-2 ; *(Orchestrateur, moment A, D-271.)*
    - **méthode d'exemple (R4)** : `recommended.ts` nourrit les méthodes d'exemple des essais ; si un essai **non attribué** à BAO-8
      rougit à cause des deux champs nouveaux, la session **s'arrête** et écrit une demande au coordinateur, sans modifier cet essai. *(Orchestrateur, moment A, D-271.)*
  - **4c-2 — branchement à l'écran et à l'export** : `src/core/finance/budget.ts` (lecture de la fin, de la répartition et de `extra`
    daté), `src/core/finance/budget-outlook.ts` (groupes par année, rangées « Non réparti » et « année non connue », l'explication l. 490
    réécrite), `src/core/finance/budget-export.ts`, `src/renderer/features/finance/BudgetOutlook*.tsx` et `BudgetTab.tsx` ; guide 06,
    section « Par année et par nature » (l. 253 sur `7432db641`) ; essais d'intégration et e2e. *(Orchestrateur, moment A, D-271.)*
  - **4c-3 — réel daté des pièces** : après l'étape 4 de BAO-10 ; CH-179 (à résoudre, non attribué) attribué par un moment A à part. *(Orchestrateur, moment A, D-271.)*
- **Fichiers partagés et passages** : `config.ts` et `recommended.ts` (ajouts de BAO-8, annoncés au journal ; `recommended.ts` nourrit
  les méthodes d'exemple des essais : rejouer les inventaires) ; **CH-177** (accepté ; recalé : après « Coût final estimé saisi »,
  l. 384) et **CH-178** (accepté ; recalé : `classValuesOf` l. 66-86, `AMOUNT_FIELDS` l. 52) : **annonces P-6 écrites** aux journaux
  d'IA-REF et à la fiche d'AP (CH-178) ; aucun passage nouveau. *(Orchestrateur, moment A, D-271.)*
- **Essais attendus (rouges d'abord)** : ceux de la section d'origine, recalés sur les mots de D-271 (unitaires `bao8-annees` : ligne
  2026-2027 sans répartition, avec « 2026 : 8000 ; 2027 : 1000 », répartition au-delà du prévu, illisible, fin avant début ; ligne d'une
  année sans pièce ; ligne sur deux ans sans pièce « 6 000 € payés, année non connue » ; `extra` daté écrit à la main : l'exemple 6 000 /
  2 000 / 1 000 (recalé le 2026-11-26, R3, ci-dessous), date de paiement hors des années de la ligne,
  commande datée de 5 000 € sur 8 000 € commandés, pièces supérieures aux montants de la ligne) ; **intégration en équipe** (4c-2) : un
  compte qui ne lit pas la ligne ne reçoit ni ses montants par année, ni sa répartition, ni la rangée de son année (`finance.budget` et
  export) ; lecteur partiel : rangées égales à celles d'un projet qui n'aurait que ses lignes ; classe « montants » de la répartition
  dans les deux sens ; e2e (4c-2) ; balayage des mots vert. *(Orchestrateur, moment A, D-271.)*
  **Exemple d'origine repris (R3)** : commande de 6 000 € du 2026-03-10, facture de 2 000 € du 2026-12-20 payée le 2027-01-10,
  facture de 1 000 € pas encore payée ; ligne sur 2026-2027 qui porte commandé 6 000 €, payé 3 000 € → **2026 : commandé 6 000 € ;
  2027 : payé 2 000 € ; année non connue : payé 1 000 €** (le payé de la ligne non couvert par une facture datée : 3 000 − 2 000).
  L'essai vérifie aussi que la facture non payée n'entre dans aucun payé par année et n'ajoute rien au commandé : 2026 reste à
  6 000 € de commandé (pas 7 000 €), et aucun commandé n'apparaît en 2027 ni en « année non connue ». *(Orchestrateur, moment A, D-271.)*
- **Mutations** (lettre c) : (c1) prévu partagé à parts égales ; (c2) facture comptée à sa date de facture ; (c3) facture sans date de
  paiement comptée payée ; (c4) réel d'une ligne d'une seule année mis en « année non connue » ; (c5) année lue en UTC ; (c6) « Non
  réparti » négatif ; (c7) `plannedSplitField` non classé « montants » ; (c8) « facturé » compté comme « payé » dans une année. *(Orchestrateur, moment A, D-271.)*
  Ajout du 2026-11-26 (R3) : (c9) facture sans date de paiement ajoutée au commandé de son année (2026 : 7 000 € au lieu de 6 000 €). *(Orchestrateur, moment A, D-271.)*
- **Dépendances** : 4c-1 peut tourner **en même temps que 4b**, et même dès maintenant, pendant la relance 1 de 4d (aucun fichier
  commun avec elle), sur une branche à part ;
  4c-2 après 4b intégrée (mêmes fichiers) ; 4c-3 après l'étape 4 de BAO-10 (voir le tableau « Ordre et lancements en parallèle »). *(Orchestrateur, moment A, D-271.)*

### Règles de la session (étape 4, toutes sous-étapes)

- Mêmes règles que les sections D-268 : aucune dépendance nouvelle ; le produit ne lit jamais une variable d'environnement d'essai ;
  ni tolérance ni retentative dans les essais ; onglets d'un projet dans les e2e seulement par `ongletProjet` / `ongletsProjet` ; un
  seul titulaire par contrat ; pas de seconde implémentation d'une aide partagée (CH-12) ; pas de `git stash` ; un seul vitest à la
  fois ; e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`. *(Orchestrateur, moment A, D-269.)*
- Jamais touchés : `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `docs/CONTRACTS.md` (la coordination y inscrit les
  ajouts au § 8). *(Orchestrateur, moment A, D-269.)*
- **Aucun rôle ni droit changé** ; aucune entrée nouvelle dans `src/core/access/catalog.ts`. Ni `src/backend/modules/access/service.ts`,
  ni `src/backend/modules/finance/service.ts`, ni `core/history.ts`, `backup/audit.ts`, `workspace/session.ts` (relance 1 de
  `COORD-FUITES-D268`, CH-173 à CH-175) ; seule exception, pour la relance de la seconde moitié et non pour 4a, 4b ou 4c : la ligne
  de CH-171. *(Orchestrateur, moment A, D-269 et D-270.)*
- Aucune décision métier prise par la session : les règles de D-269 et D-270 et les choix de la coordination écrits ici s'appliquent
  tels quels ; un cas nouveau, non écrit, va en question au propriétaire dans le journal, sans être tranché. *(Orchestrateur, moment A, D-269 et D-270.)*
- Fin de chaque sous-étape : journal de la fiche (UC, fichiers, commandes et décomptes, limites, demandes), `npm run typecheck`,
  `npm run lint:boundaries`, `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8`. *(Orchestrateur, moment A, D-269.)*

### Dépendances connues

- **BAO-8 étape 3, relance 1** : intégrée dans `integ-g61` (`08374e30`, contenu dans `735717ab`) ; l'étape 4 part d'un assemblage
  qui la contient ; ses demandes D11 à D14 restent à la coordination. *(Orchestrateur, moment A, D-269 et D-270.)*
- **COORD-FUITES-D268** : le code de sa relance 1 est dans l'intégration (`735717ab`), sa relecture est en cours et une relance 2
  suit. Rien ne lui est pris ; CH-179, et la relance de BAO-8 qui livrera CH-169, CH-171 et CH-172, attendent son **moment C** (relances 1 et 2 relues, vérifiées et intégrées), pas la
  seule présence du code ; la correction de BAO-8-D12 (total prévu d'un lecteur partiel, zone `access`) est faite par la coordination hors de
  BAO-8, et le budget complet d'un lecteur partiel en dépend. *(Orchestrateur, moment A, D-269 et D-270.)*
- **BAO-10** : date de commande et **date de paiement** des factures, demande **BAO-8-D15** (recopiée dans la fiche BAO-10, P-9) ; son
  étape 4 (raccord au budget) et sa question 1 restent les siennes. *(Orchestrateur, moment A, D-269 et D-270.)*
- **BAO-5** : rien de nouveau ; le coût prévu reste `total.cost` de `resources.project` (R-a3). *(Orchestrateur, moment A, D-269.)*
- **IA-REF / AP** : passages CH-176 et CH-178 sur `classes.ts`, annoncés au journal d'IA-REF. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Portefeuille (F, clos ; COORD)** : passages CH-180 sur `indicators.ts` et CH-169 sur `IndicatorsPanel.tsx` ; **BAO-7** a un accord
  sur `IndicatorsPanel.tsx` (colonne « Météo ») : annonce P-6 à son journal. *(Orchestrateur, moment A, D-269 et D-270.)*
- **BAO-16** : passage CH-170 sur `dashboard-print.ts` (libellé de l'alerte), annoncé au journal de BAO-16. *(Orchestrateur, moment A, D-269 et D-270.)*
- **Note, rien d'attribué à BAO-8** : le booléen existant `overrun` de `PortfolioBudget` est rendu à un lecteur partiel par
  `filterPortfolioOverview` (`access/service.ts` l. 2317) alors qu'il compte les lignes non lues (`indicators.ts` l. 350) ; la
  coordination le corrige dans la relance 3 de COORD-FUITES-D268, de la famille de BAO-8-D12. *(Orchestrateur, moment A, D-269 et D-270.)*
- **BAO-4** : le réalisé valorisé reste sans source (BAO-8-D8) ; il n'entre pas dans le budget complet. *(Orchestrateur, moment A, D-269.)*

### Ordre et lancements en parallèle (reprise D-271, moment A, ORCH)

Fait le 2026-11-26 sur `77a8e639d`, fichier par fichier, pour que la coordination lance le plus de parties en même temps. Règle tenue :
un fichier n'est écrit que par une session à la fois ; deux sessions de BAO-8 en même temps travaillent sur des **branches à part** et
écrivent chacune leur journal sous **son propre titre** dans cette fiche (ajout en fin de section « Journal » ; la coordination fusionne). *(Orchestrateur, moment A, D-271.)*

| Fichier | Relance 1 de 4d (en cours) | 4b | 4c-1 | 4c-2 | Portefeuille |
|---|---|---|---|---|---|
| `src/core/finance/budget-outlook.ts` | — | oui (`resourcesOutlook`, `withResourcesOutlook`) | — | oui (années) | — |
| `src/core/finance/budget-export.ts` | oui (Dépassements) | oui (bloc des ressources) | — | oui (années) | — |
| `src/core/finance/budget.ts` | — | — | — | oui | — |
| `src/core/finance/budget-years.ts` (nouveau) | — | — | oui | lu | — |
| `src/core/finance/budget-overruns.ts` | oui | — | — | — | — |
| `src/core/finance/config.ts`, `recommended.ts` | — | — | oui | — | — |
| `src/core/contracts/api/finance.ts` (BAO-8 seul titulaire) | — | — (écrit par la coordination avant le lancement, R2 du 2026-11-26) | — (idem) | — | — |
| `src/core/finance/index.ts` (une ligne, R4 du 2026-11-26) | — | — | oui | — | — |
| `src/backend/modules/finance/budget-export.ts` | oui | — | — | — | — |
| `src/renderer/features/finance/BudgetOutlookResources.tsx` | — | oui | — | — | — |
| `src/renderer/features/finance/BudgetOutlook*.tsx` (autres), `BudgetTab.tsx` | — | — | — | oui | — |
| `src/renderer/features/finance/BudgetOverrun*.tsx`, `BudgetExport*.tsx`, `finance.css`, `budget-overrun*.css` | oui | — | — | — | — |
| `src/core/access/catalog.ts` (CH-234) | oui | — | — | — | — |
| `src/renderer/features/studio/ModulesEditor.tsx` (CH-177) | — | — | oui | — | — |
| `src/backend/modules/providers/contexts/classes.ts` (CH-178) | — | — | oui | — | — |
| `src/core/portfolio/indicators.ts` (CH-180), `src/core/contracts/api/portfolio.ts` (CH-172), `IndicatorsPanel.tsx` (CH-169), `access/service.ts` l. 2391 (CH-171), guide 07 (CH-235) | — | — | — | — | oui |
| `docs/guide/06-risques-budget.md` | oui (« Dépassements ») | oui (« Coût des ressources ») | — | oui (« Par année ») | — |
| essais | `bao8-espace-*`, `ui-sombre-*`, `coord-d268-refus-projet` | `bao8-ressources*`, `bao8-classeur-egalite` | `bao8-annees` | intégration et e2e des années | CH-236, `bao8-portefeuille-*` |

*(Orchestrateur, moment A, D-271.)*

- **Dès maintenant, en même temps que la relance 1 de 4d** : la **seconde moitié du portefeuille** (aucun fichier commun) et **4c-1**
  (aucun fichier commun). *(Orchestrateur, moment A, D-271.)*
- **Après l'intégration de la relance 1 de 4d** : **4b** (communs avec elle : `budget-export.ts`, guide 06). 4b peut tourner **en même
  temps que 4c-1 et le portefeuille**. Seul fichier commun à 4b et 4c-1 : le contrat `finance.ts`, dans des interfaces distinctes
  (`BudgetOutlookResources` pour 4b ; `BudgetTypeConfig`, `BudgetLine`, `BudgetOutlookGroup`, `BudgetExtra`, `BudgetLinkedAmounts`
  pour 4c-1) ; même titulaire (BAO-8). ~~Choix de la coordination : 4c-1 écrit ses ajouts au contrat dans un premier commit, que la
  coordination intègre avant que 4b ne touche le contrat ; si ce n'est pas possible, 4b part après 4c-1.~~ Remplacé le 2026-11-26 (R2,
  ci-dessous) : la coordination écrit le contrat avant les lancements. *(Orchestrateur, moment A, D-271.)*
- **Après 4b intégrée** : **4c-2** (communs avec 4b : `budget-outlook.ts`, `budget-export.ts`, guide 06). *(Orchestrateur, moment A, D-271.)*
- **Après l'étape 4 de BAO-10** (date de paiement, BAO-8-D15) : **4c-3** (CH-179), par un moment A à part. *(Orchestrateur, moment A, D-271.)*
- **Niveaux** : 4b et portefeuille au niveau 3 ; 4c-1 et 4c-2 au niveau 1. *(Orchestrateur, moment A, D-271.)*
- Attention aux essais qui lisent la méthode d'exemple (`recommended.ts`, deux champs nouveaux en 4c-1) : la coordination rejoue,
  après chaque fusion, les inventaires de la relance 1 de 4a (Studio, aide des champs, IA, imports). *(Orchestrateur, moment A, D-271.)*
- **Recalage du 2026-11-26 sur `7432db641`** : la colonne « Relance 1 de 4d » est **intégrée** ; 4b peut partir. Ses réserves m1 et m2
  ajoutent à 4b deux fichiers : `tests/unit-web/bao8-espace-depassements-ecran.test.ts` (écrit par aucune autre partie) et le
  commentaire de `finance.exportBudget` dans le contrat `finance.ts` (l. 460-463, dans `financeParams`, loin des interfaces de 4c-1,
  l. 23-212) ; m2 part avec le commit du contrat de 4b, sous la même règle (remplacé le même jour par R2, ci-dessous : m2 est écrit
  par la coordination). Rien ne change donc aux lancements en parallèle : 4b, 4c-1 et la seconde moitié du portefeuille peuvent
  tourner en même temps. *(Orchestrateur, moment A, D-271.)*
- **Contrat `finance.ts` (R2, choix de la coordination, 2026-11-26)** — règle de `CLAUDE.md` : stabiliser les contrats partagés avant
  de déléguer, un seul responsable à la fois. **La coordination écrit elle-même, avant les lancements, toutes les additions de 4b et
  de 4c au contrat `src/core/contracts/api/finance.ts`, et le commentaire m2** ; ni 4b, ni 4c-1, ni 4c-2 ne modifient ce fichier (un
  besoin nouveau va en demande). La colonne « `finance.ts` » du tableau passe donc à « — » pour 4b et 4c-1 ; le contrat n'est plus un
  fichier commun : 4b, 4c-1 et la seconde moitié du portefeuille n'ont **aucun** fichier commun. La seconde moitié du portefeuille
  garde son contrat `src/core/contracts/api/portfolio.ts` (CH-172), écrit par sa session, seule à le toucher. Autres fichiers
  ajoutés le même jour : `src/core/finance/index.ts` (4c-1, une ligne), `tests/unit-web/bao8-ressources-ecran.test.ts` (4b),
  `tests/integration/portfolio-bench.test.ts` (portefeuille, CH-236) ; aucun n'est commun à deux parties. *(Orchestrateur, moment A, D-271.)*

### Contrats (à inscrire par la coordination au § 8 de `docs/CONTRACTS.md`)

Tous facultatifs, ajoutés sans modifier une ligne existante (sauf les commentaires dits) ; aucune méthode d'API nouvelle, aucun champ
de paramètre de méthode nouveau. *(Orchestrateur, moment A, D-269.)*

- `src/core/contracts/api/finance.ts`, 4a : *(Orchestrateur, moment A, D-269 et D-270.)*
  - `BudgetTypeConfig` : `quoteAmountField?: string` (« Montant du devis », `number` ; pas `quoteField`, déjà employé par
    `ProcurementPieceTypeConfig`, `procurement.ts` l. 77), `forecastField?: string` (« Coût final estimé
    saisi », `number`), `overrunCostField?: string` (« Coût du dépassement », `number`), `overrunCauseField?: string` (« Cause du
    dépassement », `longtext`) ; **pas** de `quotesReceivedField` ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - `BudgetLine` : `quote?: number | null`, `forecastEntered?: number | null`, `estimateSource?: 'entered' | 'committed' | 'quote' |
    'planned' | 'actual' | null`, `forecastRaised?: boolean` (« valeur saisie relevée au payé »), `paidOverrun?: { computed: number;
    cost: number; entered: boolean; explained: boolean } | null` (dépassement payé − commandé, à côté de `overruns` qui reste le
    dépassement du prévu ; jamais le texte de la cause) ; le sens de `forecast` devient « coût final estimé » (commentaire
    l. 115) et celui de `forecastVariance` « écart au coût final estimé » (l. 120) ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - `BudgetOutlook` : commentaire l. 202 réécrit ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - `BudgetAlert` : `kind?: 'paid_overrun'` (l'alerte de dépassement reste une alerte de ligne ordinaire, `warning`, avec
    `itemId`), seule façon de la reconnaître (jamais par son texte). *(Orchestrateur, moment A, D-269 et D-270.)*
- `src/core/contracts/api/portfolio.ts` (F, clos ; COORD), passage CH-172, par la session de la seconde moitié du portefeuille (seule à
  toucher ce fichier) : `PortfolioBudget.paidOverrunKind?: 'paid_overrun' | 'paid_overrun_optional' | null` (sorte la plus forte des
  lignes comptées du projet, `null` sans alerte ; remis à `null` par le filtre pour un lecteur partiel, CH-171), dans `PortfolioBudget`
  (l. 85-94 sur `80dc92e2b`) ; il remplace le booléen `paidOverrunToExplain`, jamais livré (recalé le 2026-11-26, D-271, réponse 21). *(Orchestrateur, moment A, D-271.)*
- `finance.ts`, 4b : `BudgetOutlookResources.alerts?: BudgetOutlookAlert[]` (seulement à l'état `shown`) ; `complete` = somme des coûts
  finaux estimés + coût prévu des ressources (commentaire l. 195 réécrit ; **sens changé**, à dire au journal § 8). *(Orchestrateur, moment A, D-269 et D-270.)*
  Recalé le 2026-11-26 : le commentaire de `complete` est l. 259 sur `80dc92e2b` ; R2 : les ajouts de 4b et de 4c à `finance.ts` et le
  commentaire m2 (l. 460-463) sont écrits **par la coordination avant les lancements** (texte exact remis au coordinateur le
  2026-11-26 ; le contrat écrit fait foi). *(Orchestrateur, moment A, D-271.)*
- `finance.ts`, 4c : *(Orchestrateur, moment A, D-269.)*
  - `BudgetTypeConfig.endDateField?: string` (`date`) ; *(Orchestrateur, moment A, D-269.)*
  - `BudgetTypeConfig.plannedSplitField?: string` (champ `text` de la ligne, « Répartition prévue », liste « année : montant ») ;
    plus de `yearParts` (B1) ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - `BudgetLine` : `endDate?`, `endYear?`, `plannedByYear?: { year: number; amount: number }[]`, `plannedUnallocated?: number | null`
    (jamais négatif), `plannedSplitIssue?: 'unreadable' | 'over_planned' | null`, `actualByYear?` et `committedByYear?` (`{ year:
    number | null; amount: number }[]`, `null` = « année non connue »), `datedOverLine?: boolean` (pièces datées supérieures aux
    montants de la ligne) ; *(Orchestrateur, moment A, D-269 et D-270.)*
  - `BudgetOutlookGroup.kind?: 'year' | 'unallocated' | 'unknown_year'` (rangées « Non réparti » et « année non connue ») ;
    *(Orchestrateur, moment A, D-269 et D-270.)*
  - `BudgetExtra.lines[].sources[]` et `BudgetLinkedAmounts.sources[]` : `kind?: 'order' | 'invoice'`, `amount?: number`,
    `date?: string | null` (date de la commande), `paidDate?: string | null` (date de paiement d'une facture ; `null` : pas encore
    payée) — forme demandée à BAO-10 (BAO-8-D15). *(Orchestrateur, moment A, D-269 et D-270.)*
- `src/core/contracts/api/procurement.ts` (titulaire BAO-10, par BAO-8-D15) : `ProcurementPieceTypeConfig.paymentDateField?: string`
  (facture seulement, champ `date`) ; `ProcurementPieceRow.paidDate: string | null` ; `ProcurementFeedSource.date: string | null` et
  `paidDate: string | null` ; la copie de `BudgetExtra` (l. 284) alignée sur la forme ci-dessus. *(Orchestrateur, moment A, D-269 et D-270.)*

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

- **BAO-8-D15** (étape 4, D-269 et D-270, moment A ; titulaire BAO-10 ; recopiée dans la fiche BAO-10, P-9) : **dates des pièces
  dans le raccord au budget.** Pour que le réel par année vienne des dates des commandes et des paiements (D-269, réponse 11 ;
  D-270, réponses 3, 4, 6, 13 et 14), dans les fichiers de BAO-10 seulement : (1) un champ facultatif **`paymentDateField`** (champ `date`,
  « date de paiement ») sur le type de **facture** dans `ProcurementPieceTypeConfig` (`src/core/contracts/api/procurement.ts`
  l. 63-80), contrôlé comme `dateField`, lu dans le résumé des achats (`ProcurementPieceRow.paidDate`, à côté de `date` l. 191) et
  montré dans l'onglet « Marchés et achats » ; (2) `procurementBudgetFeed` (`src/core/procurement/budget-feed.ts` l. 34) garde pour
  chaque source `date` (champ `dateField`, déjà lu par `compute.ts` l. 163-174) et, pour une facture, `paidDate` (`null` : pas encore
  payée) dans `ProcurementFeedSource` (`procurement.ts` l. 253) ; (3) `toBudgetExtra` (l. 69-73) transmet `kind`, `amount`, `date` et
  `paidDate` de chaque source, et la copie de `BudgetExtra` (l. 284) suit la forme de BAO-8 (liste « Contrats » de l'étape 4).
  Totaux et explications du raccord inchangés (une facture compte toujours dans le facturé du marché) ; essais
  `tests/unit/bao10-raccord-budget.test.ts` et `tests/unit/bao10-config.test.ts` complétés ; la date de paiement est une date
  ordinaire de la méthode (aucune classe IA à ajouter). Le branchement dans la lecture du budget reste CH-179 (après
  `COORD-FUITES-D268`). *(Orchestrateur, moment A, D-269 et D-270.)*

- **BAO-8-D16** (étape 4, sous-étape 4a, session du 2026-11-23 ; **ajouts de contrat à inscrire par la coordination** au § 8
  de `docs/CONTRACTS.md`) : dans `src/core/contracts/api/finance.ts`, livrés tels que la liste « Contrats » de l'étape 4 les
  décrit : `BudgetTypeConfig.quoteAmountField`, `forecastField`, `overrunCostField`, `overrunCauseField` ; `BudgetLine.quote`,
  `forecastEntered`, `estimateSource`, `forecastRaised`, `paidOverrun` ; `BudgetAlert.kind?: 'paid_overrun'` ; commentaires de
  `forecast`, `forecastVariance` et de `BudgetOutlook` réécrits (sens « coût final estimé »). Aides pures exportées par
  `src/core/finance/budget-outlook.ts` (une seule façon de compter, partagées avec le portefeuille) : `lineEstimate`,
  `linePaidOverrun`, `paidOverrunToExplain`, `paidOverrunMessage` ; par `budget-export.ts` (partagées avec l'écran) :
  `lineMeasures`, `estimateSourceLabel`, `paidOverrunLabel`, `budgetAlertLabel`, `BUDGET_NOT_TRACKED`.
- **BAO-8-D17** (4a, constat ; fichier non attribué `scripts/bench/portfolio-data.*`) : le jeu de `portfolio-bench.test.ts` ne
  saisit aucun montant réalisé ; il ne peut donc pas voir une alerte « dépassement à expliquer » ajoutée d'un seul côté (mutation
  5 de la fiche). La mutation est tuée par `tests/integration/bao8-depassement-equipe.test.ts` (égalité stricte des messages
  budget ↔ portefeuille). Proposition : ajouter au jeu du banc quelques lignes payées au-delà du commandé.
- **BAO-8-D18** (4a, passages de la relance 2 de COORD-FUITES-D268 touchés, pour l'intégration) : seul le mot a changé, rien
  d'autre : dans l'explication `budget_complete` de `src/core/finance/budget-outlook.ts`, « l’atterrissage » → « le coût final
  estimé » ; dans la section « Coût des ressources au budget » de `docs/guide/06-risques-budget.md`, même remplacement d'un mot.
  Le commentaire de `resourcesOutlook` (« ni atterrissage — question 1, en attendant — ») est aussi réduit à « ni coût final
  estimé ». Conflit textuel attendu sur ces lignes seulement.

- **BAO-8-D19** (4a, **deux essais hors de mes fichiers devenus rouges pour une raison voulue** ; à corriger par leur titulaire ou
  la coordination, je ne les ai pas touchés) : (1) `tests/unit/finance.test.ts` l. 132-136 : la ligne « prévu 100 €, commandé
  vide, payé 250 € » de la méthode d'exemple reçoit désormais l'alerte « B-16 « Objet 16 » : payé 250 € au-delà du commandé 0 € —
  dépassement à expliquer (coût 250 €) », voulue par D-270 (réponse 12, payé sans commande) parce que la méthode d'exemple désigne
  maintenant le champ de cause (fiche, « Méthode d'exemple ») ; la fiche demandait cet essai « inchangé et vert » : les deux ne
  tiennent pas ensemble. Proposition : ajouter ce troisième message attendu. (2) `tests/integration/baselines-cost.test.ts`
  l. 170-177 retire `actualField` et `committedField` de la méthode d'exemple mais garde `overrunCostField` et
  `overrunCauseField` : la méthode est refusée (choix de la coordination : clés du dépassement refusées pour un type qui ne suit
  pas les deux). Proposition : retirer aussi ces deux clés dans l'essai. Aucun autre essai de la suite complète ne rougit à cause de
  4a (voir le journal).
  *Suite (D-271, moment A) : les deux essais sont rouges sur `16c6c1fab` (rejoués le 2026-11-24) ; (1) reste rouge après la relance 1 de 4a, avec le message de la forme facultative, et s'aligne sous le passage CH-214 ; (2) redevient vert sans changement (clés retirées de l'exemple, clé ancienne orpheline tolérée), à constater au journal de la relance.* *(Orchestrateur, moment A, D-271.)*
  *Fait par la coordination dans l'intégration (`c0e8e867`, après la suite ci-dessus) : (1) le troisième message de 4a est
  ajouté à l'attente de `tests/unit/finance.test.ts` ; il rougira à la relance 1 de 4a (forme facultative) et s'alignera sous
  CH-214 ; (2) `tests/integration/baselines-cost.test.ts` retire aussi `overrunCostField` et `overrunCauseField` : vert ; la
  relance le rejoue sans le modifier.* *(Orchestrateur, D-271.)*

- **BAO-8-D20** (2026-11-24, relance 1 de 4a, non bloquante) : une ligne qui porte des données de l'outil
  (`BUDGET_LINE_TOOL_FIELDS`) sous une méthode dont le bloc Finance entré par le relais est mal formé (`budget.types` qui n'est pas une
  liste) est refusée par `readItem` (`WORKSPACE_INVALID`), et avec elle la liste du projet. Proposition : décider si `budgetToolFields`
  doit aussi déclarer les quatre clés quand le bloc est illisible mais que la ligne les porte, ou si le refus est voulu.
  *Suite (D-271, moment A de la relance 2 de 4a) : avis du relecteur, pas une régression ; durcissement prudent repris au point 5 de la section « Étape 4a, relance 2 » : à la lecture seulement (`readItem`, CH-231), les clés de l'outil bien typées sont tolérées sous un bloc Finance mal formé ; `update` inchangé ; essai par le relais du fichier du projet.* *(Orchestrateur, moment A, D-271.)*

- **BAO-8-D21** (2026-11-25, relance 1 de 4a, partie 11, D-271 réponses 9 à 11) : trois essais de chantiers actifs citent les mots
  anciens et rougissent (CH-214 ne les couvre pas ; non modifiés) : `tests/unit/bao-7-depuis.test.ts` (ligne d'écart du point de suivi,
  CH-225 : « prévu …, commandé …, payé … ») ; `tests/unit/bao10-raccord-budget.test.ts` (explication du raccord, CH-229 : « Commandé
  selon les pièces … ; facturé selon les pièces : 300 € (1 facture non annulée liée), dont payé : non connu ») ;
  `tests/unit/bao24-valeur-acquise.test.ts`, six essais (CH-230 : « réalisé valorisé … » pour une tâche, « payé … » pour une ligne).
  Demande : que leurs titulaires (BAO-7, BAO-10, BAO-24) alignent ces attentes, ou que la coordination les ouvre à CH-214.

- **BAO-8-D22** (2026-11-25, relance 1 de 4a) : `tests/e2e/fin-b1-cout-references.spec.ts` (FIN-B1, hors CH-214) passe à `473e867f3`,
  et échoue seul, à chaque rejeu, depuis le commit `9d9d890` de cette relance (il était passé une fois dans un lot, sur `08521ce`) :
  l. 78, `dialog.getByRole('button', { name: 'Annuler' })` trouve deux boutons (celui de la boîte de commentaire de transition, encore
  affichée tant que `items.transition` n'a pas répondu, et celui du pied). La transition elle-même réussit (vérifié par l'API et par une
  capture d'écran : « Approuvée »). Lecture de la session : l'essai clique « Annuler » sans attendre la fin de la transition ; la cause
  exacte du changement de délai n'est pas trouvée. Demande : examen par le titulaire de l'essai (attente de la fermeture de la boîte de
  commentaire), ou par la relecture de cette relance si elle trouve un lien avec `items.ts`.

- **BAO-8-D23** (2026-11-25, relance 3 de 4a ; écart d'écriture, pas une règle) : la question 18 de D-271, et la fiche après elle
  (sources et point 1 de la relance 3), disent « un avoir partiel ramène le payé à 6 400 € : il reste 100 € de dépassement » et « alerte
  de 100 € ». Avec un commandé de 6 000 €, un payé de 6 400 € laisse **400 €** ; 100 € correspond à un payé de 6 100 €. La règle répondue
  (« seul le retour aux montants exacts du « vu » est reconnu ») ne dépend pas de ce chiffre : le code donne l'alerte du dépassement
  calculé (400 € à 6 000 / 6 400 ; 100 € à 6 000 / 6 100), et les essais portent les deux lectures. Demande : corriger l'exemple dans la
  fiche (et le dire au propriétaire si la coordination le juge utile). Rien n'est tranché par la session.

  *Fait par la coordination (2026-11-25) : erreur de calcul reconnue et dite au propriétaire ; note ajoutée à la ligne D-271 et à
  la relance 3 (lire 6 100 € pour un dépassement de 100 €) ; règle inchangée.* *(Orchestrateur, D-271.)*
  *Suite : réponse 19 du propriétaire (D-271, mot pour mot) : « Oui, seul le chiffre (Recommandé) » : seul le chiffre de l'exemple de la question 18 était faux ; à 6 000 / 6 400, l'alerte est de 400 € ; la règle reste.* *(Orchestrateur, moment A, D-271.)*
- **BAO-8-D24** (2026-11-25, étape 4d, non bloquante) : le libellé du droit `finance.exportBudget` au catalogue
  (`src/core/access/catalog.ts`, « Exporter le budget (exige aussi « Lire le budget ») ») ne dit pas que l'export **avec** l'historique
  des dépassements (`overrunHistory`) exige aussi « Lire l'historique » du projet. Le contrôle est fait (l'export lit `history.list`
  par l'API, sous les droits du compte : refus sinon) ; seul le mot manque. Zone `access`, non touchée par la session.
  *Suite : reprise par la relance 1 de 4d, point 7 (passage CH-234, texte seulement).* *(Orchestrateur, moment A, D-271.)*
- **BAO-8-D25** (2026-11-25, étape 4d ; cas non écrits par la fiche, lecture de la session à confirmer ou corriger, rien de métier
  tranché) : (a) une marque « dépassement disparu » retirée **sans geste et sans changement du payé ni du commandé** (possible par
  l'API seulement, la clé envoyée à vide) : la section fait reprendre le dépassement d'avant, étape « disparu du … au …, marque
  « dépassement disparu » retirée » — comme `linePaidOverrun`, pour qui le geste vaut de nouveau ; (b) sont listés comme gestes, avec
  leur date et leur auteur, aussi un coût saisi seul (« Coût saisi »), une somme gardée changée seule (« Somme gardée ») et une cause
  ou un « vu » remis à vide (« Geste retiré ») — réponse 12, rien n'est effacé ; (c) l'export demandé **sans** `overrunHistory` par un
  compte qui lit pourtant l'historique (appel direct de l'API ; le bouton, lui, le demande toujours) écrit l'état présent et la même
  phrase « votre compte ne lit pas l'historique de ce projet », inexacte dans ce seul cas : faut-il une autre phrase (« l'historique
  des dépassements n'a pas été demandé ») ? (d) un compte dont les droits de lecture sont donnés **par nature sur des types** a un
  aperçu `partial` pour `history.list` : il ne voit donc que l'état présent (choix de la fiche), alors qu'il pourrait lire l'historique
  de chaque ligne une à une (`history.list({ entityId })` sans `projectId`) ; la section ne le fait pas (aucun appel sous condition).
  C'est le cas de bien des rôles de lecture « par type » : à savoir avant l'annonce de la fonction.
  *Suite : (a) acceptée, avec l'auteur et la date du retrait (relance 1 de 4d, point 3) ; (b) acceptée (point 8) ; (c) phrase neutre, choix de la coordination (point 8) ; (d) répondue par le propriétaire (D-271, réponse 20 : « Oui, ceux des lignes lues ») : lecture ligne par ligne (point 6).* *(Orchestrateur, moment A, D-271.)*

- **BAO-8-D26** (2026-11-26, relance 1 de 4d ; lectures de la session à confirmer ou corriger, rien de métier tranché) :
  (a) une ligne lue dont l'historique est refusé et qui n'a **aucun dépassement présent** est quand même listée, avec la seule
  phrase « Historique de cette ligne non lu par votre compte. » (écran, et une ligne du tableau à l'export) : sans cela, rien ne
  dirait que son passé n'est pas connu ; proposition : garder ; (b) à l'export, les gestes sans dépassement et les lignes refusées
  sans dépassement suivent les dépassements de leur ligne, ou viennent en fin de tableau si la ligne n'a aucun dépassement ;
  (c) textes choisis par la session : « écrite le … avant le dépassement, par … », colonne « Geste » « Cause écrite (avant le
  dépassement) », et un geste « Marque retirée » sans cause, coût ni somme (« — ») ; (d) hors équipe (poste individuel), un export
  sans `overrunHistory` écrit « n’est pas dans ce fichier » (le poste lit tout) ; (e) le commentaire du contrat
  `src/core/contracts/api/finance.ts` au-dessus de `finance.exportBudget` dit encore « acquis sans condition » : fichier hors de la
  liste de cette relance, non touché ; à aligner par la coordination ou à m'attribuer ; (f) à inscrire au § 8 de
  `docs/CONTRACTS.md` avec `BudgetOverrunEpisode` : `BudgetOverrunSection` porte `refused` et `loose`, `BudgetOverrunGesture` porte
  le genre `mark_removed` et `beforeOverrun`, `readOverrunHistory(list, lines)` n'a plus de `projectId` (types du noyau, pas du
  contrat d'API).
  *Suite (2026-11-26) : (e) attribué à 4b, réserve m2 de la relance 1 de 4d (commentaire du contrat, texte seul ; section « Sous-étape
  4b (reprise D-271, moment A, ORCH) »). Les points (a) à (d) et (f) ne sont pas traités par cette reprise.* *(Orchestrateur, moment A, D-271.)*
  *Recalé le même jour (R2) : (e) est écrit par la coordination avant le lancement de 4b, avec les ajouts au contrat.* *(Orchestrateur, moment A, D-271.)*

- **BAO-8-D27** (2026-11-26, sous-étape 4b ; lectures de la session à confirmer ou corriger, rien de métier tranché) :
  (a) **commentaire périmé hors de mes fichiers** : `src/backend/modules/access/service.ts`, au-dessus de `budgetOfReadLines` et dans
  la fonction (« seul le budget complet est refait … avec le prévu des lignes lues », « budget complet refait avec le prévu des lignes
  lues ») : depuis 4b, il est refait avec la somme des **coûts finaux estimés** des lignes lues et l'enveloppe du résumé recalculé. Le
  code de ce fichier est juste et n'a pas changé (essai du lecteur partiel, mutation (b5)) ; seul le texte est à aligner, par la
  coordination ; (b) **mots non fixés par la fiche**, choisis par la session : dans l'export, la rangée de l'alerte s'appelle « Alerte
  du budget complet » (colonne « Montant » : « — », colonne « Explication » : le texte exact de l'alerte), placée après « Budget
  complet (lignes + ressources) » ; à l'écran, la pastille de l'alerte dit « Budget complet » ; sans dépassement, la section ne montre
  aucune phrase « aucune alerte » (une telle phrase n'existerait qu'à l'état « montré », donc sans fuite ; non ajoutée faute de
  demande) ; (c) **type du noyau, pas du contrat d'API** : `ResourcesOutlookInput` (`budget-outlook.ts`) perd `planned` et reçoit
  `forecast: number` et `envelope?: { label, value } | null` ; `withResourcesOutlook(summary, cost, opts)` garde sa signature (les deux
  appelants, `finance/index.ts` et `access/service.ts`, ne changent pas) ; à inscrire au § 8 de `docs/CONTRACTS.md` si la coordination
  le juge utile ; (d) **m1, ce que l'écran montre entre les deux avis** : le magasin garde une erreur (`error` non nul, code rendu par
  `toApiError` : `INTERNAL` avec le poste d'essai) jusqu'à l'avis de compte, qui la vide ; la section montrerait donc un bandeau
  d'erreur pendant cet intervalle. Rien n'est changé (fiche : « elle l'écrit en limite au journal, sans rien changer d'autre ») ;
  (e) **guide 06** : dans la section « Coût des ressources au budget », trois phrases existantes sont réécrites (puce « Budget
  complet », fin du paragraphe du lecteur partiel, dernière phrase d'état), ce que la fiche de 4b demande (« explication réécrite »,
  « phrase retirée ») ; aucune autre section du guide n'est touchée.

- **BAO-8-PF1** (2026-11-26, seconde moitié du portefeuille, non bloquante) : (a) inscrire au § 8 de `docs/CONTRACTS.md` le champ
  `PortfolioBudget.paidOverrunKind` (CH-172), tel qu'écrit dans `src/core/contracts/api/portfolio.ts` ; (b) CH-169 : une ligne
  d'import ajoutée en tête de `src/renderer/features/portfolio/IndicatorsPanel.tsx` (`paidOverrunAlertLabel`), hors de la borne
  l. 245-259 — à accepter ou à faire autrement ; (c) l'export du portefeuille (`portfolio-print.ts`, BAO-16) ne dit pas la sorte :
  à décider par la coordination s'il faut le demander à BAO-16 ; (d) le guide 07 dit « Pas encore intégré ni vérifié sur le produit
  assemblé » : phrase à recaler au moment C, avec `docs/STATUS.md`. *(Session BAO-8, seconde moitié du portefeuille.)*

- **BAO-8-PF2** (2026-11-27, réserves de 4b et du portefeuille, non bloquante) : (a) `tests/integration/acces-fuites-balayage-complet.test.ts`
  (hors de mes fichiers, non touché) est **rouge le 2026-11-27** : il pose des réunions cachées datées `2026-11-2n` (l. 377) et
  cherche ces dates dans toutes les réponses ; le jour même, la date du jour (horodatages de création) est prise pour une valeur
  cachée (38 signalements, tous « 2026-11-27 », dès `projects.list`) — sans rapport avec cette partie ; à corriger par son titulaire
  (dates hors du calendrier courant) ; (b) `IndicatorsPanel.tsx` : la fonction `render` de la cellule du budget va maintenant des
  l. 246 à 267 (constante locale, quatre lignes de plus) ; (c) guide 07 : la phrase nouvelle dit « pas encore intégré ni vérifié
  sur le produit assemblé » — à recaler au moment C, avec `docs/STATUS.md` ; (d) la colonne nouvelle n'est relue dans aucun PDF
  (voir limites du journal) : à demander à BAO-16 si la coordination le veut. *(Session BAO-8, réserves de 4b et du portefeuille.)*

## Questions au propriétaire

1. **Atterrissage sans montant saisi.** Proposition appliquée en attendant : le plus grand de prévu, engagé et réalisé de la
   ligne, et un champ « Atterrissage » facultatif pour saisir une autre valeur. Autre choix : réalisé + reste à engager.
   *Répondue (D-269, réponses 3, 6, 7 et 9, précisées par D-270) : le mot devient « coût final estimé » ; il vaut la valeur
   saisie, sinon le commandé s'il est supérieur à 0, sinon le montant du devis, sinon le prévu, jamais moins que le payé ;
   étape 4, sous-étape 4a.* *(Orchestrateur, moment A, D-269 et D-270.)*
2. **Plusieurs années.** Proposition appliquée : chaque ligne compte pour l'année civile de sa date ; une dépense sur deux
   ans se saisit en deux lignes. Pas d'exercice décalé ni d'enveloppe par année dans cette tranche. Voulez-vous une enveloppe
   par année (plafond annuel) ?
   *Répondue (D-269, réponses 8 et 11) : pas de plafond par année ; une ligne peut couvrir plusieurs années, le réel par année
   vient des dates des commandes et des paiements, une répartition prévue est facultative ; étape 4, sous-étape 4c.* *(Orchestrateur, moment A, D-269.)*
3. **Investissement et fonctionnement, et forme de l'export.** Proposition appliquée : la nature est un champ liste de la
   méthode (exemple fourni « Investissement », « Fonctionnement », modifiable dans le Studio) ; l'Excel a une seule feuille
   par blocs. Autre choix : une feuille par bloc (demande une aide nouvelle du classeur). Dans le classeur, les montants
   sont écrits en **texte** (brique commune) : Excel ne peut pas les additionner. Est-ce acceptable, ou faut-il des
   nombres (demande à la brique de BAO-16) ?
   *Répondue pour la forme des cellules (D-267, réponse 2) : montants en nombres au format de la devise, dates en dates,
   textes en texte — appliqué à l'étape 2 (session du 2026-11-22). « Une seule feuille par blocs » reste appliquée en attendant.*
4. **« Reste à faire » du budget.** Proposition appliquée : reste à engager (prévu − engagé) ; le reste à payer
   (engagé − réalisé) est montré à côté. Autre choix : reste à réaliser (engagé non payé) comme seul « reste à faire ».
   *Répondue (D-269, réponse 4) : « Reste à engager (Recommandé) », inchangé.* *(Orchestrateur, moment A, D-269.)*
5. **« Budget complet » (étape 3).** Proposition appliquée en attendant : budget complet = **total prévu des lignes + coût
   prévu des ressources** (éléments terminés compris), montré à part, sans changer ni les totaux des lignes, ni
   l'atterrissage, ni les alertes ; l'écran dit que le coût de personnes déjà compté dans une ligne du budget y est compté
   deux fois. Autres choix : atterrissage des lignes + coût des ressources ; ou ne montrer que le coût des ressources, sans
   total « budget complet ». Faut-il aussi une alerte quand le budget complet dépasse l'enveloppe (aucune aujourd'hui) ?
   *Répondue (D-269, réponses 2, 5 et 10) : budget complet = coûts finaux estimés des lignes + coût prévu des ressources, avec
   une alerte au-delà de l'enveloppe, réservée aux comptes qui ont le droit des taux ; étape 4, sous-étape 4b.* *(Orchestrateur, moment A, D-269.)*

Questions nouvelles de l'étape 4 (D-269, moment A). Chaque question donne d'abord la proposition, appliquée en attendant
la réponse et dite à l'écran. *(Orchestrateur, moment A, D-269.)*

6. **Le « commandé » comprend-il ce qui est déjà payé ?** Proposition : oui. Exemple : une commande de 6 000 €, dont
   3 000 € déjà payés → vous saisissez commandé 6 000 € et payé 3 000 € (et non commandé 3 000 €). C'est ce que l'outil
   calcule déjà (reste à payer = commandé − payé = 3 000 €), et c'est ce qui donne un coût final estimé juste (6 000 €).
   L'exemple de méthode dit aujourd'hui « somme commandée mais pas encore payée » : il serait corrigé. Autre choix :
   commandé = seulement le non payé ; le coût final estimé serait alors commandé + payé. *(Orchestrateur, moment A, D-269.)*
   *Répondue (D-270, réponse 1) : « Oui : commandé 6 000, payé 3 000 (Recommandé) » — le commandé comprend le payé ; la description de l'exemple est corrigée en 4a.* *(Orchestrateur, moment A, D-269 et D-270.)*
7. **« Devis reçus » coché, mais rien n'est encore commandé.** Proposition : tant que le montant commandé est vide, le
   coût final estimé reste le prévu, et l'écran dit « devis reçus, rien de commandé : prévu gardé ». Exemple : prévu
   10 000 €, case cochée, commandé vide → 10 000 € ; dès que vous saisissez commandé 6 000 € → 6 000 €. Autre choix :
   prendre 0 €. Et une ligne **sans prévu** ? Proposition : le commandé, sinon le payé. Exemple : prévu vide, rien de coché,
   commandé 300 € → coût final estimé 300 € (jamais 0 € quand une somme est connue). *(Orchestrateur, moment A, D-269.)*
   *Répondue (D-270, réponses 7 et 9) : « je dirai que si rien n'est commandé rien n'est engagé donc e cout final réel est 0 par contre le cout final estimé est égal au devis » ; un champ « montant du devis » remplace la case « devis reçus » : coût final estimé = valeur saisie, sinon commandé > 0, sinon devis, sinon prévu (4a).* *(Orchestrateur, moment A, D-269 et D-270.)*
8. **Une facture compte-t-elle comme payée à sa date ?** L'onglet « Marchés et achats » connaît les devis, les commandes et
   les factures, pas les paiements. Proposition : la date de la facture tient lieu de date de paiement. Exemple : facture
   de 2 000 € datée du 20 décembre 2026, payée le 10 janvier 2027 → comptée payée en 2026. Autre choix : ajouter sur la
   facture une case « date de paiement » ; la facture serait alors comptée payée en 2027. *(Orchestrateur, moment A, D-269.)*
   *Répondue (D-270, réponses 3 et 6) : l'année du paiement (2027) ; une facture sans date de paiement reste dans le commandé, pas dans le payé (champ nouveau de BAO-10, BAO-8-D15 ; 4c).* *(Orchestrateur, moment A, D-269 et D-270.)*
9. **Payé plus que commandé, une fois les devis reçus.** Proposition : le coût final estimé ne descend jamais sous ce qui
   est déjà payé. Exemple : case cochée, commandé 6 000 €, payé 6 500 € (un supplément) → coût final estimé 6 500 €, et
   l'écran le dit. En attendant votre réponse, la règle confirmée est appliquée telle quelle (6 000 €) et l'écran signale
   « payé au-delà du commandé ». Autre choix : garder 6 000 € sans rien dire. *(Orchestrateur, moment A, D-269.)*
   *Répondue (D-270, réponses 2 et 5) : « jamais moins que le payé » ; le coût du dépassement est calculé (payé − commandé) et modifiable, une alerte « dépassement à expliquer » reste sur la ligne et au tableau de bord tant que la cause n'est pas écrite, rien n'est bloqué (4a).* *(Orchestrateur, moment A, D-269 et D-270.)*
10. **Nom du « reste à faire ».** Proposition : l'écrire « Reste à commander » (le même calcul : prévu − commandé), comme
    dans la question que vous avez validée (réponse 9). Exemple : prévu 10 000 €, commandé 6 000 € → reste à commander
    4 000 €. En attendant : « Reste à engager ». Autre choix : garder « Reste à engager ». *(Orchestrateur, moment A, D-269.)*
   *Répondue (D-270, réponse 8) : « Reste à commander (Recommandé) » (4a).* *(Orchestrateur, moment A, D-269 et D-270.)*
11. **Ligne sur deux ans sans commande ni facture datée.** Proposition : l'outil ne devine pas l'année ; il montre le réel
    dans une rangée « réel non daté ». Exemple : ligne de 10 000 € sur 2026 et 2027, payé 6 000 €, aucune facture saisie dans
    « Marchés et achats » → « 6 000 € payés, année non connue ». Pour avoir le réel par année, il suffit de saisir les
    commandes et factures avec leur date. Autre choix : tout compter dans la première année. Et si les factures datées ne font
    que 5 000 € alors que la ligne dit payé 6 000 € ? Proposition : 5 000 € à leurs années, 1 000 € « non daté » ; la valeur
    saisie sur la ligne n'est jamais remplacée (question 1 de BAO-10). *(Orchestrateur, moment A, D-269.)*
   *Répondue (D-270, réponse 4) : « 6 000 € payés, année non connue (Recommandé) » (4c).* *(Orchestrateur, moment A, D-269 et D-270.)*

Questions posées après D-270, toutes répondues depuis (réponses 10 à 12 de D-270 ; les règles sont dans la section « Étape 4 »). *(Orchestrateur, moment A, D-269 et D-270.)*

12. **Valeur tapée à la main plus petite que le payé.** D-269 dit qu'une valeur saisie l'emporte toujours, D-270 dit « jamais
    moins que le payé ». Proposition : le payé l'emporte, car c'est une somme déjà sortie ; l'écran dit « valeur saisie relevée
    au payé ». Exemple : payé 6 500 €, vous tapez 6 000 € → coût final estimé 6 500 €. Autre choix : garder 6 000 € et
    signaler l'écart. *(Orchestrateur, moment A, D-269 et D-270.)*
    *Répondue (D-270, réponse 10) : « Le payé : 6 500 € (Recommandé) ». La proposition devient la règle. (Orchestrateur, D-270.)*
13. **L'alerte « dépassement à expliquer » au portefeuille.** Le portefeuille reprend les alertes du budget de chaque projet.
    Proposition : oui, la même alerte y figure (sans rendre le projet « en dépassement », c'est une alerte simple). Exemple :
    une ligne payée 6 500 € pour 6 000 € commandés, cause vide → l'alerte apparaît au tableau de bord du projet et dans sa
    ligne du portefeuille. Autre choix : seulement au tableau de bord du projet. *(Orchestrateur, moment A, D-269 et D-270.)*
    *Répondue (D-270, réponse 11) : « Oui, la même alerte (Recommandé) ». La proposition devient la règle. (Orchestrateur, D-270.)*
14. **Payé sans rien de commandé.** Proposition : c'est aussi un dépassement à expliquer. Exemple : commandé 0 €, payé 500 €
    (un achat réglé directement) → coût final estimé 500 €, dépassement 500 €, alerte jusqu'à la saisie de la cause. Autre
    choix : pas d'alerte quand aucune commande n'a été saisie. *(Orchestrateur, moment A, D-269 et D-270.)*
    *Répondue (D-270, réponse 12) : « Oui, dépassement à expliquer (Recommandé) ». La proposition devient la règle. (Orchestrateur, D-270.)*

15. **Dépassement sans champ de cause dans la méthode.** La fiche demande que les méthodes sans champ nouveau gardent leurs
    alertes à l'identique. Exemple : prévu 100 €, commandé vide, payé 250 €. Si la méthode n'a pas de champ « Cause du
    dépassement », la cause ne peut jamais être écrite :
    une alerte « dépassement à expliquer » resterait pour toujours. Choix prudent appliqué par la session (4a) : **l'alerte
    n'apparaît que si la méthode désigne un champ de cause** ; le dépassement (250 €) reste montré sur la ligne et dans l'export.
    Autre choix : l'alerte toujours, même sans champ de cause (elle ne pourrait alors être retirée qu'en ajoutant ce champ à la
    méthode). La méthode d'exemple désigne le champ : rien ne change pour elle. *(Session BAO-8, sous-étape 4a, 2026-11-23.)*
    *Répondue (D-271, réponse 1) : « alors la cause du dépassement ne doit pas être dans la méthode sa doit être implementé dans l'outil après dans la méthode on peut dire si c'est obligatoire ou non de le renseigné juste. Mais dans tous les cas il faut une alerte » ; l'alerte est toujours présente, la cause est une donnée de l'outil, la méthode dit seulement si elle est obligatoire (réponses 2, 4 et 7) ; relance 1 de 4a.* *(Orchestrateur, moment A, D-271.)*

Questions nouvelles du moment A de D-271 (réponse 9, cas douteux ; les questions 16 à 18, nées de la relecture de la rédaction perdue,
sont répondues par D-271, réponses 2 à 7). Proposition donnée, **rien n'est changé avant la réponse**. *(Orchestrateur, moment A, D-271.)*

19. **« Réalisé selon les pièces » (raccord des achats au budget, BAO-10).** L'explication des montants venus des pièces dit « réalisé
    selon les pièces : N factures non annulées liées » (`src/core/procurement/budget-feed.ts` l. 57). Ce sont des **factures** : une
    facture sans date de paiement n'est pas payée (D-270, réponse 6). Proposition : « facturé selon les pièces ». Autre choix : « payé
    selon les pièces » (même mot que le budget). Exemple : 2 factures liées, de 1 000 € et 500 €, dont une seule payée → « facturé : 1 500 € ». *(Orchestrateur, moment A, D-271.)*
    *Répondue (D-271, réponse 10) : « facturé mais du coup il faut avoir la partie payé de visible ne pas pensé que ce qui est facturé est payé meme si normalement c'est tout le temps le cas car sinon c'est pas une facture mais un devis » ; lecture de la coordination, dite au propriétaire (D-271), pas une règle confirmée : le mot est « facturé selon les pièces », avec le montant facturé, et la part payée reste visible (facturé ne vaut jamais payé) ; le module des achats ne connaît pas encore le paiement d'une facture, donc « dont payé : non connu » (choix de la coordination, en attendant l'étape 4 de BAO-10) ; la part payée en montant attend l'étape 4 de BAO-10 (demande BAO-8-D15) ; point 11 (c) et CH-229.* *(Orchestrateur, moment A, D-271.)*
20. **« Réalisé » dans la valeur acquise (BAO-24).** Le coût réel additionne le « réalisé valorisé » des tâches (temps passés × taux, qui
    reste « réalisé valorisé ») et le « réalisé » des lignes budgétaires (`src/core/finance/earned-value.ts` l. 467-471), et les éléments
    écartés sont dits « réalisé annulé », « réalisé sans montant », « réalisé sans date », « réalisé sans avancement » (l. 205-220).
    Proposition : « payé » pour les lignes budgétaires seulement (« plus le payé des lignes budgétaires datées »), « réalisé valorisé »
    gardé pour les tâches, et les mots des éléments écartés dits selon leur sorte. Autre choix : ne rien changer dans la valeur acquise,
    dont « coût réel » est le mot d'usage. *(Orchestrateur, moment A, D-271.)*
    *Répondue (D-271, réponse 11) : « j'ai pas compris mais on dit payé que pour ceux qu'on paie pas pour le cout de la masse salariale qui est présent que le projet soit la ou pas. Après si on a une prestation du coup on a un devis et on est facturé sur une prestation » ; lecture de la coordination, dite au propriétaire (D-271), pas une règle confirmée : « payé » seulement pour ce qu'on paie (les lignes du budget : achats, prestations avec devis et facture) ; le coût de la masse salariale (temps passés × taux) n'est jamais dit « payé » et garde « réalisé valorisé » ; dans la valeur acquise, le « réalisé » des lignes budgétaires devient « payé », celui des tâches reste « réalisé valorisé », et chaque élément écarté est dit selon sa sorte ; point 11 (c) et CH-230.* *(Orchestrateur, moment A, D-271.)*

Questions nouvelles du moment A de la relance 2 de 4a (D-271, réponses 12 et 13). Proposition donnée, **rien n'est construit avant la
réponse**. *(Orchestrateur, moment A, D-271.)*

21. **Un espace qui montre tous les dépassements avec leur justification** (idée du propriétaire, D-271 réponse 13 : « pourquoi pas
    un avoir un espace qui montre tous les dépassement avec leur justification »). Proposition : dans l'onglet Budget, une section
    « Dépassements » qui liste, pour chaque ligne que le compte lit, chaque dépassement passé ou présent : dates, payé et commandé du
    moment, cause, coût, « vu », qui a fait le geste, et s'il a disparu ; lue dans l'historique des lignes (rien de stocké en plus) ;
    jointe à l'export du budget. Ce qu'elle demanderait : (a) une lecture de l'historique des lignes du budget par le module Finance, sous
    le droit de chaque ligne et sous le droit de lire l'historique (un compte qui lit le budget sans lire l'historique ne verrait que
    l'état présent : à choisir) ; (b) une aide pure qui reconstruit les dépassements depuis les événements ; (c) une section d'écran et
    des colonnes d'export ; (d) une étape à part de BAO-8, de niveau 3 (historique et droits), après 4b. Autre choix : ne rien ajouter ;
    l'historique de chaque ligne et le Journal gardent déjà tout (relance 2, point 4). Exemple : ligne LB-3, « vu » pour 500 € le 3 mars,
    disparu le 10 avril (commande relevée), nouveau dépassement de 300 € le 2 mai, cause « Frais de port » écrite le 5 mai → deux
    dépassements dans l'espace, chacun avec sa justification. *(Orchestrateur, moment A, D-271.)*
    *Répondue (D-271, réponse 14) : « Oui, tout de suite » (option décrite : « Elle passe avant le budget complet (4b) et la répartition par année (4c). ») ; section « Étape 4d — espace des dépassements » ; pour le point (a), choix de la coordination (règle des fuites, D-267) : un compte qui lit le budget mais pas l'historique de la ligne ne voit que l'état présent ; rien d'une ligne qu'il ne lit pas, ni son existence.* *(Orchestrateur, moment A, D-271.)*
22. **Un payé qui redescend sous le commandé, puis remonte.** Exemple : commandé 6 000 €, payé 6 500 €, « vu » pour 500 € ; un avoir fait
    passer le payé à 5 900 € (plus de dépassement) ; puis le payé remonte à 6 300 € (dépassement de 300 €). La règle proposée (relance 2,
    point 3) ne voit pas cette disparition : le budget se calcule sans rien écrire, et les valeurs de début et de fin sont celles d'une
    simple baisse de 500 € à 300 € → **pas d'alerte**. Proposition : garder cette limite (cas rare), dite au guide. Autre choix : l'outil
    écrit lui-même, à chaque modification de la ligne qui fait disparaître le dépassement, une marque « dépassement disparu » sur la ligne
    (visible dans l'historique) ; l'alerte de 300 € apparaît alors ; mais c'est une écriture automatique de l'outil, et en équipe tous
    les postes doivent avoir la même version pour calculer la même marque. *(Orchestrateur, moment A, D-271.)*
    *Répondue (D-271, réponse 15) : « Alerte pour 300 € (Recommandé) » (option décrite : « L'outil écrit la marque « dépassement disparu », visible dans l'historique, et le nouveau dépassement donne une alerte, comme votre réponse « s'il y a un nouveau dépassement il faut une alerte ». En équipe, tous les postes doivent avoir la même version. ») ; point 3 de la relance 2 réécrit : marque écrite par l'outil dans `items.update`, avec la modification de la ligne ; la clé « commandé au geste » est retirée.* *(Orchestrateur, moment A, D-271.)*

Question nouvelle du moment A de la reprise de 4b, 4c et du portefeuille (D-271). Proposition donnée, appliquée en attendant la
réponse (une seule ligne change si la réponse est autre). *(Orchestrateur, moment A, D-271.)*

23. **Portefeuille : quelle sorte de dépassement donne une marque visible ?** Aujourd'hui, au portefeuille, les dépassements du payé au-delà
    du commandé ne sont que dans l'info-bulle du budget. Exemple : projet Alpha, ligne « Licences », commandé 6 000 €, payé 6 500 €, cause
    facultative (le défaut), pas encore vue → au budget, alerte « dépassement de 500 € » ; projet Bêta, même ligne, mais sa méthode rend la
    cause obligatoire → « dépassement à expliquer (500 €) ». Proposition : une marque visible pour les **deux** sortes, avec des mots
    distincts : « Dépassement du commandé » pour Alpha, « Dépassement à expliquer » pour Bêta (les mots de l'export du budget). Autre
    choix : une marque pour la **seule** sorte obligatoire (Bêta) ; Alpha garde l'info-bulle seulement. Dans les deux cas, un dépassement
    vu ou expliqué n'a pas de marque, et le filtre « Dépassement de budget » ne change pas. *(Orchestrateur, moment A, D-271.)*
    *Répondue (D-271, réponse 21) : « Les deux (Recommandé) » — la proposition appliquée devient la règle.* *(Orchestrateur, D-271.)*

Questions nouvelles de la session 4c-1 (D-271 ; numéros à recaler par la coordination si une autre session en ajoute). Proposition
appliquée en attendant la réponse, dans `src/core/finance/budget-years.ts` seulement (rien n'est encore branché sur le budget). *(Session BAO-8, 4c-1.)*

24. **Écriture des montants de la « Répartition prévue ».** La fiche ne dit que « 2026 : 8000 ; 2027 : 1000 ». Proposition appliquée :
    lisibles aussi « 8 000 » (espaces des milliers), « 8 000,50 » ou « 999.5 » (virgule ou point décimal), et le retour à la ligne comme
    séparateur ; **illisibles** (tout le prévu « Non réparti », « répartition illisible ») : « 8000 € » (devise écrite), « -8000 »,
    « 8 00 », une année à deux chiffres. Autre choix : accepter aussi la devise écrite (« 8 000 € »). *(Session BAO-8, 4c-1.)*
    **Répondue le 2026-11-26 (D-271, réponse 22)** : « Oui, accepter « € » (Recommandé) » — « 2026 : 8 000 € » est lu comme 8 000 € pour 2026, le
    signe est ignoré ; la proposition appliquée est à recaler (le reste de la lecture inchangé). *(Orchestrateur, D-271.)*
    **Note (relance 1 de 4c-1, point 5, m3)** : ces règles de lecture décident aussi de ce qui part à l'IA par la classe « montants »
    (CH-178) : une entrée lue y part (« 8 000 € » lu 8000), une liste illisible (« 8.000 », « € 8 000 », …) n'envoie rien. *(Session BAO-8, relance 1 de 4c-1.)*
25. **Répartition sur une ligne d'une seule année, ou sans date.** Proposition appliquée : sur une ligne d'une seule année, la
    répartition est lue (seule son année est lisible) mais « Non réparti » est sans objet (`null`, comme le dit le contrat) ; une
    répartition sur une ligne **sans date** est illisible (aucune année à vérifier) ; une « Fin de la ligne » sans date de début n'est
    pas retenue (aucune année connue, dit). Exemple : ligne de 2026, prévu 10 000 €, « 2026 : 10000 » → prévu de 2026 : 10 000 €.
    Autre choix : ignorer la répartition d'une ligne d'une seule année. *(Session BAO-8, 4c-1.)*
    **Répondue le 2026-11-26 (D-271, réponse 23)**, pour la ligne **sans date de début** : « Lire la répartition (Recommandé) » — exemple
    « 2026 : 6 000 ; 2027 : 4 000 », prévu 10 000 € : prévu de 2026 6 000 €, de 2027 4 000 € ; les années viennent de la répartition
    elle-même ; la proposition appliquée (« illisible ») est à recaler. La ligne d'une seule année et la « Fin » sans début gardent la
    proposition appliquée (non contredite). *(Orchestrateur, D-271.)*
    **Suite (2026-11-26, D-271, réponse 24)**, ligne d'**une seule année** partiellement répartie (relecture de 4c-1, m2 a) : « 2026 :
    4 000 € et Non réparti : 6 000 € » — la répartition est lue telle quelle, le reste va en « Non réparti », comme pour une ligne sur
    plusieurs années (le commentaire de `plannedUnallocated` au contrat, « `null` pour une ligne d'une seule année », est à recaler par la
    coordination). *(Orchestrateur, D-271.)*
    **Note (relance 1 de 4c-1, point 5, m3)** : ces règles décident aussi de ce qui part à l'IA par la classe « montants » (CH-178) :
    la répartition lisible d'une ligne sans date y part désormais, entrée par entrée ; une répartition illisible n'envoie rien. *(Session BAO-8, relance 1 de 4c-1.)*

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

### 2026-11-23 — coordination, moment A de D-269 : étape 4 écrite

- Section « Étape 4 (D-269, moment A, ORCH) » écrite d'après le code de `8ebd9525` : sous-étapes 4a (niveau 1), 4b (niveau 3),
  4c (niveau 1) ; passages CH-169 à CH-171 ; CH-172 à résoudre (non attribué, après `COORD-FUITES-D268`) ; demande BAO-8-D11 à
  BAO-10 ; questions 6 à 11 au propriétaire ; questions 1, 2, 4 et 5 marquées répondues. Rien n'est construit. *(Orchestrateur, moment A, D-269.)*
  Numéros repris le même jour (reprise D-270) : CH-169 à CH-172 deviennent CH-176 à CH-179 (CH-173 à CH-175 pris par la
  relance 1 de `COORD-FUITES-D268`) et la demande à BAO-10 devient BAO-8-D15 (D11 à D14 : relance 1 de l'étape 3). *(Orchestrateur, moment A, D-269 et D-270.)*

### 2026-11-23 — coordination, moment A de D-269 et D-270 : étape 4 reprise

- Section « Étape 4 » reprise après D-270 sur `08374e30` : règle du coût final estimé (valeur saisie, commandé > 0, montant du
  devis, prévu ; jamais moins que le payé), champ « montant du devis » à la place de la case « devis reçus », dépassement (coût
  calculé et modifiable, cause, alerte « dépassement à expliquer » par `summary.alerts`) en 4a ; date de paiement des factures en
  4c ; « Reste à commander ». Passages renumérotés CH-176 à CH-178 et CH-180, CH-179 à résoudre ; demande à BAO-10 renumérotée
  BAO-8-D15 (D11 à D14 sont celles de la relance 1). Questions 6 à 11 répondues ; questions 12 à 14 posées (répondues ensuite,
  voir plus bas). Rien n'est
  construit. *(Orchestrateur, moment A, D-269 et D-270.)*

### 2026-11-23 — coordination : questions 12 à 14 répondues (`0e740907`) et réponses 13 et 14 (`8b57da86`)

- `0e740907` (ORCH) : mentions « Répondue (D-270) » ajoutées aux questions 12 à 14 (réponses 10 à 12 de D-270) ; `8b57da86` : réponses
  13 et 14 de D-270 (ligne d'une seule année, commandé non daté). Fusionnés dans `moment-a-d269`. *(Orchestrateur, moment A, D-269 et D-270.)*

### 2026-11-23 — coordination, moment A de D-269 et D-270 : corrections de la relecture indépendante

- Relecture indépendante du moment A (niveau 3) : « conforme avec réserves ». Corrigé dans la section « Étape 4 » : **B1** (fuite au
  sens de D-267 : la répartition prévue n'est plus portée par des éléments « Part prévue par année » hors filtre, mais par un champ de
  la ligne, `plannedSplitField`, lu sous le droit de la ligne ; essai « un compte qui ne lit pas la ligne ne reçoit ni ses montants
  par année, ni la rangée de son année ») ; réponses 10 à 14 de D-270 intégrées aux règles ; choix de la coordination étiquetés ;
  m1 à m12 (textes périmés retirés, portefeuille : marque visible CH-169 et lecteur partiel, libellés des exports CH-170, exception
  du guide élargie, citations recalées, D12 dit en 4a et 4c, condition de CH-179, chemin réservé `tests/fixtures/bao8/**`,
  `quoteAmountField` et `paidOverrun`, booléen « expliqué » au portefeuille). Passages : CH-176 à CH-178, CH-180, CH-169 et CH-170 ; CH-179
  à résoudre ; seuls CH-171 et CH-172 restent libres (CH-169 et CH-170 repris pour le portefeuille et l'export du tableau de bord, CH-181 et suivants étant réservés à la relance 2 de COORD-FUITES-D268) ; CH-173 à CH-175 sont réservés par la relance 1 de COORD-FUITES-D268. Rien n'est
  construit. *(Orchestrateur, moment A, D-269 et D-270.)*
- Renumérotation (même jour) : le passage sur `IndicatorsPanel.tsx` devient **CH-169** et celui sur `dashboard-print.ts` **CH-170**
  (d'abord écrits CH-181 et CH-182, réservés à la relance 2 de COORD-FUITES-D268) ; seuls CH-171 et CH-172 restent libres. Les
  anciennes mentions de CH-169 et CH-170 plus haut dans ce journal visent la première numérotation, reprise depuis. *(Orchestrateur, moment A, D-269 et D-270.)*

### 2026-11-23 — coordination, moment A de D-269 et D-270 : retouches de la contre-relecture (`735717ab`)

- Contre-relecture (niveau 3) « conforme avec réserves », B1 levé. **r1** : constat recalé sur `735717ab` (filtre de `finance.budget`
  l. 1769-1773, `filterPortfolioOverview` l. 2279 et l. 2317). **r2** : CH-179 attend le moment C de COORD-FUITES-D268. **r3** : le
  contexte de l'IA est une liste blanche, un champ hors classe ne part jamais ; CH-176 et CH-178 servent à faire partir ces montants
  avec la classe « montants » cochée (une valeur par entrée de la répartition) ; essai dans les deux sens. **r4** : la marque du
  portefeuille est reconnue par une donnée (`PortfolioBudget.paidOverrunToExplain`), jamais par le texte ; ce champ demande que le
  filtre du portefeuille le remette à `false` pour un lecteur partiel (CH-171, à résoudre, après le moment C de COORD-FUITES-D268),
  et n'est livré qu'avec lui ; essai du titre piégé. Seul CH-172 reste libre. *(Orchestrateur, moment A, D-269 et D-270.)*

### 2026-11-23 — coordination, moment A de D-269 et D-270 : derniers points de la vérification finale (`741c8deb`)

- Vérification finale (niveau 3) « conforme avec réserves », aucun bloquant, étape lançable. **s1** : l'ajout au contrat du
  portefeuille reçoit CH-172 ; aucun numéro de CH-169 à CH-172 ne reste libre. **s2** : la seconde moitié (champ
  `paidOverrunToExplain`, CH-169, CH-171, CH-172) est livrée par une relance de BAO-8 au niveau 3, après le moment C de
  COORD-FUITES-D268, pas par la session 4a ; essais et mutations qui en dépendent marqués « avec CH-171 ». **s3** : un seul sens
  pour le booléen de `BudgetLineLite` : « dépassement à expliquer ». Note sur `overrun` (relance 3 de COORD-FUITES-D268). *(Orchestrateur, moment A, D-269 et D-270.)*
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

### 2026-11-23 — session BAO-8, étape 4, sous-étape 4a (D-269, D-270) : livrée sur la branche, pas intégrée

Base : `d7d78e05` (tête de `claude/scr-integration`). Branche `claude/bao-8-budget-complet`. Rien de 4b, 4c ni de la seconde
moitié (champ `paidOverrunToExplain`, CH-169, CH-171, CH-172) ; `access/service.ts` et `finance/service.ts` non touchés ;
aucun rôle ni droit changé ; aucune dépendance nouvelle. *(Session BAO-8, 4a.)*

**UC** : UC-18 (coût final estimé, dépassement, reste à commander) ; UC-15 (alerte dans l'encart « Budget », sans changer son code ;
libellé de l'export du tableau de bord) ; UC-21 (alerte dans l'info-bulle du portefeuille seulement). Aucun UC clos.

**Fait, point par point (résultats attendus de 4a)** :
- Coût final estimé (`lineEstimate`, `budget-outlook.ts`) : valeur saisie, sinon commandé > 0, sinon devis, sinon prévu, jamais
  moins que le payé ; `estimateSource`, `forecastRaised` (« valeur saisie relevée au payé »), `quote`, `forecastEntered`.
- Quatre clés (`config.ts`) avec contrôle du type de champ ; `overrunCostField` et `overrunCauseField` refusés si le type ne suit
  pas commandé et payé ; `quotesReceivedField` refusée (clé inconnue).
- Dépassement (`linePaidOverrun`) : coût saisi sinon payé − commandé (vide = 0), cause écrite = expliqué ; hors de tout total.
  Alerte `warning`, `itemId`, `kind: 'paid_overrun'`, message de la fiche (`paidOverrunMessage`), après l'alerte « sans montant
  prévu » (`budget.ts`) ; même alerte, même ordre au portefeuille (CH-180 : `BudgetLineLite` reçoit le coût retenu et le booléen,
  jamais la cause). **Choix de la session** : alerte seulement si le type désigne un champ de cause (question 15).
- Export du budget : « Dépassement à expliquer » reconnu par `kind` ; colonnes « Origine du coût final estimé » et « Dépassement du
  commandé ». Export du tableau de bord (CH-170) : même libellé, par `kind`.
- Payé, commandé, reste à commander, reste à payer toujours montrés (écran et export) : « — » avec « Non suivi par la méthode » ;
  l'écart reste caché sans prévu suivi (inchangé).
- Vocabulaire : « Coût final estimé », « Reste à commander », « Écart au coût final estimé », alertes de prévision renommées ;
  phrase « Règles proposées en attendant… » remplacée par la règle du propriétaire. `grep -rn -i atterrissage src tests docs/guide`
  ne rend plus que des essais qui vérifient l'absence du mot.
- Méthode d'exemple : « Montant du devis », « Coût du dépassement », « Cause du dépassement » ajoutés et désignés ; description
  du montant engagé corrigée (D-270, réponse 1).
- IA (CH-176) : `forecastField`, `quoteAmountField`, `overrunCostField` ajoutés à `AMOUNT_FIELDS`, rien d'autre.
- Studio (CH-177) : quatre `FieldSelect` après la nature. `fields-help.tsx` (facultatif) non touché.
- Guide : sections « Budget », « Prévision du budget », « Par année et par nature », « Exporter le budget », « Au tableau de bord » ;
  « Coût des ressources au budget » : un mot seulement (BAO-8-D18).

**Fichiers** : `src/core/contracts/api/finance.ts`, `src/core/finance/{config,budget,budget-outlook,budget-export,recommended}.ts`,
`src/core/portfolio/indicators.ts` (CH-180), `src/core/documents/dashboard-print.ts` (CH-170),
`src/backend/modules/providers/contexts/classes.ts` (CH-176), `src/renderer/features/studio/ModulesEditor.tsx` (CH-177),
`src/renderer/features/finance/{BudgetOutlookSection,BudgetTab}.tsx`, `docs/guide/06-risques-budget.md`, cette fiche ; essais
nouveaux `tests/unit/bao8-cout-final.test.ts`, `tests/integration/bao8-montants-ia.test.ts`,
`tests/integration/bao8-depassement-equipe.test.ts` ; recalés `tests/unit/bao8-{prevision,export,ressources}.test.ts`,
`tests/unit-web/bao8-prevision-ecran.test.ts`, `tests/e2e/bao8-budget-complet.spec.ts`, `tests/e2e/bao8-ressources.spec.ts` (un
commentaire).

**Annonces P-6** (passages bornés touchés) : IA-REF (CH-176, `classes.ts`), BAO-16 (CH-170, `dashboard-print.ts`), portefeuille F
clos / COORD (CH-180, `indicators.ts`), COORD (CH-177, `ModulesEditor.tsx` ; `finance.ts`). BAO-7 : rien (CH-169 non fait).

**Commandes et résultats réels** :
- Rouges d'abord : `npx vitest run tests/unit/bao8-cout-final.test.ts` → 28 échecs sur 30 ; `bao8-montants-ia` → 1 sur 2 ;
  `bao8-depassement-equipe` → 7 sur 7 (méthode refusée : clés inconnues).
- Verts : les trois essais nouveaux → 40 réussis sur 40 (31 + 7 + 2) ; `bao8-prevision` 23/23, `bao8-export` + `bao8-prevision-ecran`
  + `bao8-ressources` 46/46.
- Suite complète `npx vitest run` (une exécution) : 1950 fichiers réussis, 8 en échec, 21 essais en échec. Dont **2 dus à 4a** :
  `finance.test.ts` et `baselines-cost.test.ts` (BAO-8-D19). Les 19 autres (`one-wasm-component`, `one-wasm-parity`,
  `documents-one`, `formats-pieces` unit et intégration, `formats-matrix`) cherchent le composant ONE absent de ce conteneur
  (`build/one/win32-x64/manifest.json` introuvable) ; aucun fichier de 4a n'y touche. `portfolio-bench`, `portfolio` (unit et
  intégration), `integration/finance`, `aud-3-trous`, `acces-fuites-listes`, `acces-fuites-balayage-complet`, `ap-t15-*`,
  `ia-anon-etape1`, `ia-anon-etape5`, `bao-16-*`, `bao8-classeur-egalite` : verts dans cette exécution.
- Mutations (script : appliquée, essai lancé, fichier restauré par `git checkout`) : 10 sur 10 tuées — (1) devis avant le
  commandé ; (2a) plancher du payé retiré ; (2b) plancher non appliqué à une valeur saisie ; (3) `quoteAmountField` hors de
  `AMOUNT_FIELDS` ; (4) alerte gardée cause écrite ; (5) alerte absente du portefeuille (tuée par `bao8-depassement-equipe`, pas
  par `portfolio-bench` : BAO-8-D17) ; (6) colonne « Reste à commander » cachée ; (7) montant calculé dans le message ; (8) alerte
  reconnue par le texte (titre piégé) ; (9) libellé CH-170 non changé.
- `npm run typecheck`, `npm run lint:boundaries` (« conformes »), `npm run lint:overlaps` et
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` (« aucun chevauchement trouvé ») : verts.
- e2e, après `node scripts/build.mjs` : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-export-budget.spec.ts
  tests/e2e/bao8-ressources.spec.ts tests/e2e/bao8-budget-complet.spec.ts` → 3 réussis (le premier passage de
  `bao8-budget-complet` avait échoué sur un sélecteur `main` inexistant de l'essai, corrigé en `div.finance`).

**Limites** :
- La cause du dépassement est écrite dans l'e2e par l'appel `items.update` (pont), pas par la fiche de l'élément à l'écran ;
  l'export est relu après `finance.exportBudget` par le pont, pas par la boîte « Exporter… » (couverte par `bao8-export-budget`).
- Lecteur partiel (BAO-8-D12, non corrigée ici) : le coût final estimé du projet (`outlook.totals.forecast`), avec devis, valeur
  saisie et plancher du payé, compte encore toutes les lignes. **Essais à reprendre après l'intégration de la correction** :
  `bao8-depassement-equipe` (« compte qui ne lit pas la ligne » : y ajouter l'égalité des totaux avec ceux des seules lignes lues)
  et `bao8-prevision` (totaux d'un lecteur partiel). Au portefeuille, le lecteur partiel n'a aucune alerte du budget (règle en
  vigueur) ; la marque et `paidOverrunToExplain` attendent la relance de la seconde moitié.
- Une ligne dont le type n'a pas de champ de cause montre « Dépassement à expliquer (coût …) » sur la ligne mais ne donne pas
  d'alerte (question 15).
- Windows non essayé ; rien n'est intégré au produit assemblé.


### 2026-11-23 — session BAO-8, sous-étape 4a, fin du travail (relance d'ORCH, D-269 et D-270) : compléments, pas intégrés

Session lancée sur `85ce7522` ; pendant le travail, la session précédente a poussé `efe9574b` (journal ci-dessus, mutations 1 à 9,
demande D19) : fusionné sans conflit (`9af1a9b2`). Cette entrée ne dit que ce qui s'ajoute. Rien de 4b, 4c ni de la seconde moitié
(CH-169, CH-171, CH-172) ; `access/service.ts`, `finance/service.ts`, le guide et le code du produit **non touchés** par cette
session ; aucun rôle ni droit changé ; aucune dépendance nouvelle (`npm ci` seul, conteneur neuf). *(Session BAO-8, 4a, fin.)*

**Comparaison point par point de `85ce7522` à 4a** : résultats attendus (quatre clés et contrôles, règle du coût final estimé et
`estimateSource`, dépassement et alerte `kind: 'paid_overrun'`, portefeuille en info-bulle, colonnes toujours montrées, « Reste à
commander », vocabulaire, méthode d'exemple, IA), passages CH-170, CH-176, CH-177, CH-180 : **présents**, conformes à la fiche
(choix de la question 15 mis à part, toujours ouvert). Guide : dans « Coût des ressources au budget », un seul mot changé (consigne
COORD-FUITES-D268 respectée). Manquaient seulement des essais, ajoutés ici :
- **unit-web** `tests/unit-web/bao8-depassement-ecran.test.ts` (nouveau ; onglet Budget rendu par `react-dom/server` depuis le vrai
  `computeBudget`, seul `useQuery` remplacé) : « Dépassement à expliquer (coût 500 €, calculé) » sur la ligne et alerte nommée ;
  coût saisi 450 € (ligne et message) ; cause écrite → « Dépassement expliqué », plus d'alerte, texte de la cause jamais montré ;
  **titre piégé** (aucune marque, libellés « Dépassement » et « Attention » seulement) ; colonnes « Reste à commander », « Reste à
  payer », « Origine du coût final estimé », aucun « Reste à engager » ni « atterrissage » ; type sans engagé → colonne, reste à
  commander et total du commandé « — » avec « Non suivi par la méthode » ;
- **unit** `bao8-cout-final` : export du **tableau de bord** (CH-170) : « Dépassement à expliquer » par `kind`, et « Seuil d'alerte »
  inchangé pour une ligne au titre piégé ;
- **intégration** `bao8-depassement-equipe` : avec et sans taux saisis, toute la réponse de `finance.budget` est égale hors
  `outlook.resources` (seule partie qui dépend des taux, 4b).

**Commandes et résultats réels** :
- Rouges d'abord (même essai copié sur `d7d78e05`, code d'avant 4a, copie à part) : `bao8-depassement-ecran` → 5 échecs sur 6 (le
  titre piégé, garde de non-régression, passe des deux côtés) ; essai CH-170 de `bao8-cout-final` → échec. Verts sur la branche :
  6/6 et 32/32 ; `bao8-depassement-equipe` 7/7.
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « conformes » ; `npm run lint:overlaps` et
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « aucun chevauchement trouvé ».
- Vitest, **un fichier à la fois**, 80 fichiers (`bao8-*`, `portfolio*`, `bao-16-*`, essais qui lisent `docs/guide`, `ap-t15-*`,
  `ia-anon-etape1`, `ia-anon-etape5`, `finance`, `aud-3-trous`, `acces-fuites-*`, `baselines-cost`, `bao-6-graphiques`,
  `ux-comprendre-les-champs`, `sec2c-journal`, `sync-dossier-recuperation`, `imports-saved-mappings`, `studio*`) : **78 verts**
  (dont `portfolio-bench` : 3 réussis, 3 sautés par l'essai lui-même hors banc ; `portfolio-perf` : 3 sautés, idem) ; **2 rouges**,
  les deux de BAO-8-D19, pour la raison voulue déjà écrite : `tests/unit/finance.test.ts` (« alerte sur les dépassements de ligne… »)
  et `tests/integration/baselines-cost.test.ts` (« mesure non configurée… », méthode refusée). Non touchés (hors de mes fichiers).
- `node scripts/build.mjs` : « Build terminé ». Puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur
  `bao8-budget-complet`, `bao8-export-budget`, `bao8-ressources`, `finance`, `finance-capacity-unit`, `bao-16-tableau-de-bord`,
  `portfolio`, `portfolio-export-vsdx` : **10 réussis (50,1 s)**, aucun échec.
- Mutations (chacune dans une copie neuve, `git worktree` hors de la copie de travail, supprimée ensuite) : **7 sur 7 tuées** —
  (4) alerte gardée cause écrite : unit, unit-web, intégration ; (6) « Reste à commander » caché : unit, unit-web ; (6b) montant non
  suivi caché (`lineMeasures`) : unit, unit-web ; (7) montant calculé dans le message malgré un coût saisi : unit, unit-web ;
  (8) libellé CH-170 retiré : unit (nouvel essai), intégration ; (9) alerte reconnue par son texte : unit, unit-web (titres piégés) ;
  (10) alerte sans `kind` : unit (5 échecs), intégration (3).

**Limites** : l'écran est essayé en rendu statique (pas de clic) ; l'e2e garde celles écrites plus haut (cause écrite par le pont).
`fields-help.tsx` (facultatif) non touché. Windows non essayé. Rien n'est intégré ni vérifié sur le produit assemblé.

**Demandes au coordinateur** (rien de nouveau) : inscrire au § 8 de `docs/CONTRACTS.md` les ajouts de BAO-8-D16 (inchangés) ;
corriger les deux essais de BAO-8-D19 ; BAO-8-D17 (banc du portefeuille sans ligne payée) et BAO-8-D18 (conflit textuel attendu
avec COORD-FUITES-D268 sur l'explication `budget_complete` et la section « Coût des ressources au budget » du guide : un mot).

**Essais à reprendre après l'intégration de la correction BAO-8-D12 (COORD-FUITES-D268)** : `tests/integration/bao8-depassement-equipe.test.ts`
(compte qui ne lit pas la ligne : égalité des totaux, `outlook.totals.forecast` compris, avec ceux des seules lignes lues ;
portefeuille du lecteur partiel), `tests/unit/bao8-prevision.test.ts` (totaux d'un lecteur partiel), `tests/integration/bao8-ressources.test.ts`
(phrase « Le total prévu compte toutes les lignes… »), puis les e2e `bao8-*` et `bao-16-tableau-de-bord`. Rejouer aussi
`bao8-depassement-ecran` et `bao8-cout-final` si la relance 4 de COORD-FUITES-D268 change l'explication `budget_complete`.

**Question au propriétaire** : aucune nouvelle ; la question 15 (alerte seulement si la méthode désigne un champ de cause) reste
ouverte. *(Session BAO-8, 4a, fin.)*

### 2026-11-24 — coordination, moment A de D-271 : relance 1 de 4a écrite

- Section « Étape 4a, relance 1 (D-271 et relecture, moment A, ORCH) » écrite en fin de fiche, d'après le code de la tête `16c6c1fab`
  (branche locale `moment-a-d271` : sous-étape 4a relue et fusionnée, fuites de COORD-FUITES-D268, ligne D-271). Rien n'est construit. *(Orchestrateur, moment A, D-271.)*
- Réécrite après la perte de la machine de travail : la rédaction précédente, relue « non conforme » puis corrigée et contre-relue
  « conforme avec réserves », est perdue ; ses choix sont repris (bloquant B1 corrigé : CH-211 couvre `readItem` et `update` ; réserves
  r1 à r3 reprises). *(Orchestrateur, moment A, D-271.)*
- Passages CH-211 à CH-216 et CH-218 pour BAO-8 ; CH-217 et CH-219 pour le lot D-271 de METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.
  Question 15 marquée répondue (D-271, réponse 1) ; les questions 16 à 18 de la relecture perdue ne sont pas dans cette fiche : la section
  dit quelles réponses de D-271 elle applique. *(Orchestrateur, moment A, D-271.)*
- **Annonce P-6 (coordination, lot D-271 de METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS)** : ce lot écrit dix versions nouvelles des méthodes
  de la bibliothèque (`src/core/methods/library/`) avec la même table de mots que `src/core/finance/recommended.ts` (section ci-dessous,
  point 5). Mêmes mots, fichiers distincts : aucun fichier de BAO-8 n'est touché par ce lot, et aucun ordre n'est imposé entre les deux
  sessions. *(Orchestrateur, moment A, D-271.)*

### 2026-11-24 — coordination, moment A de D-271 : corrections de la relecture indépendante (tête `90f5d511e`)

- Relecture indépendante du moment A : « non conforme » pour un seul bloquant (B1 : annonces P-6 promises par CH-211, CH-213, CH-215 et
  CH-218, mais non écrites), sinon « conforme avec réserves » (m1 à m10). *(Orchestrateur, moment A, D-271.)*
- **B1** : annonces P-6 écrites aux journaux des titulaires réels, vérifiés au registre et dans les fiches : BAO-2 (CH-211 et CH-218),
  BAO-16 et BAO-7 (CH-213), COORD-FUITES-D268 (CH-215), GANTT-LIENS (CH-218). BAO-16 retiré de CH-218 : son seul passage sur
  `history-text.ts` (BAO-16-R5, réexport l. 57) est fait, et le registre ne lui donne pas ce fichier. *(Orchestrateur, moment A, D-271.)*
- **m1** `budgetToolFields` sans exception sur un bloc mal formé ; **m2** aide de l'exemple (`fields-help.tsx` l. 150-164) dans CH-216 et
  son essai (`ux-comprendre-les-champs` l. 151-156) dans CH-214 ; **m3** constat des essais recalé (verts au départ, message de 4a
  l. 137) et CH-181 à CH-210 dits inscrits ; **m4** repli de l'ancien coût étiqueté « choix de la coordination » ; **m5** copies
  étiquetées et essayées ; **m6** phrase de l'IA précisée (ancienne cause en « texte long », ancien coût orphelin en « montants ») ;
  **m7** coût du dépassement en cellule nombre, origine à part ; **m8** préfixe `finance-overrun-` accordé dans `finance.css` ;
  **m10** mutations (19) à (22). m9 est dans la fiche METHODES. *(Orchestrateur, moment A, D-271.)*
- Non touchés en attendant la réponse du propriétaire : l'ancienne cause sans somme gardée quand le dépassement grandit, et les mots
  propres de l'outil. *(Orchestrateur, moment A, D-271.)*

### 2026-11-24 — coordination, moment A de D-271 : réponse 8 du propriétaire appliquée (tête `63975b123`)

- D-271, réponse 8 : une cause d'un ancien champ sans somme gardée est montrée mais ne compte pas comme traitée ; l'alerte facultative est
  présente une fois, jusqu'à un geste de l'outil qui garde la somme. Recalés : règles, résultats attendus (« Anciennes méthodes »,
  écran, info-bulle « à confirmer dans l'outil », boîte préremplie), anciennes données, essais unitaires et unit-web, mutation (23). Le
  choix de la coordination écrit d'abord pour r3 est retiré. *(Orchestrateur, moment A, D-271.)*

### 2026-11-24 — coordination, moment A de D-271 : réponse 9 du propriétaire, partie « Mots de l'outil » écrite

- D-271, réponse 9 : « engagé » devient « commandé » et « réalisé » devient « payé » pour les montants du budget, partout. Point 11 de la
  section : inventaire sur `63975b123`, noms techniques inchangés, cas non changés, questions 19 et 20 (cas douteux), passages CH-220 à
  CH-229, CH-214 étendu, balayage et mutations (24) à (30), proposition de la faire en seconde moitié de la session. Annonces P-6
  écrites aux journaux de BAO-7 (CH-223, CH-225), BAO-16 (CH-224), PIL (CH-226), IA-REF (CH-227) et BAO-10 (CH-229). *(Orchestrateur, moment A, D-271.)*

### 2026-11-24 — coordination, moment A de D-271 : réponses 10 et 11 du propriétaire appliquées (tête `de434a3bc`)

- D-271, réponse 10 (question 19) ; conséquences : lecture de la coordination, dite au propriétaire (D-271) : « facturé selon les pièces », et la part payée visible ; le module des achats ne connaît pas le
  paiement d'une facture (vérifié sur la tête et dans les branches), donc « dont payé : non connu » ; la part payée en montant attend
  l'étape 4 de BAO-10 (demande BAO-8-D15) ; montants comptés inchangés ; CH-229 étendu à la l. 57 ; annonce P-6 au journal de BAO-10. *(Orchestrateur, moment A, D-271.)*
- D-271, réponse 11 (question 20) ; conséquences : lecture de la coordination, dite au propriétaire (D-271) : « payé » pour les lignes du budget seulement ; « réalisé valorisé » pour les tâches (masse
  salariale) ; mots de la valeur acquise vérifiés ligne par ligne selon la sorte de l'élément ; passage nouveau CH-230
  (`earned-value.ts`, BAO-24) ; annonce P-6 au journal de BAO-24. *(Orchestrateur, moment A, D-271.)*
- Essais : ceux de COORD-FUITES-D268 (clos à cet envoi) passent sous CH-214 ; oubliés de l'inventaire ajoutés (`finance.spec.ts` l. 96,
  98, 159, `risks.spec.ts` l. 196, `budget-import.spec.ts` l. 134, `coord-d268-relance5-budget.test.ts` l. 245) ; mutations (31) à (34). *(Orchestrateur, moment A, D-271.)*

### 2026-11-24 — coordination, moment A de D-271 : contre-relecture « conforme avec réserves », R1, R3, R4 et R5 faites (tête `31d3ccc8a`)

- R1 : `recommended.ts` l. 60 (« … que cette pièce commande ou facture ») ajouté à CH-229 ; `config.ts` l. 157 (« un devis n’engage
  rien ») rangé en (c), inchangé. R3 : l. 57 de `budget-feed.ts` montre dès maintenant le montant facturé (`actual`, devise lue par
  `procurementCurrency`) ; forme cible de l'étape 4 de BAO-10, essai du raccord et mutation (31) recalés. R4 : les conséquences des
  réponses 10 et 11 sont dites « lecture de la coordination, dite au propriétaire (D-271) ». R5 : annonce P-6 de CH-227 écrite aussi à
  AP. Annonces complétées aux journaux de BAO-10 et BAO-24. R2 (clôture de COORD-FUITES-D268) est faite par la coordination. *(Orchestrateur, moment A, D-271.)*

### 2026-11-24 — session BAO-8, relance 1 de 4a (D-271), points 1 à 10 : livrés sur la branche, pas intégrés

Partie de la tête `473e867f3` de `claude/scr-integration` (avance rapide de la branche, aucun conflit).

**Liste CH-214, écrite avant toute modification d'un essai hors de BAO-8** (complétée au fil des rejeux ; chaque entrée est un rejeu
rouge à cause de cette relance) :

- `tests/unit/finance.test.ts` l. 137 (E, clos) : message de 4a « … — dépassement à expliquer (coût 250 €) » → forme facultative
  « … — dépassement de 250 € » (connu de la fiche).
- `tests/unit-web/ux-comprendre-les-champs.test.ts` l. 151-156 (U, clos) : titre et attentes de l'aide de l'exemple (« Montant engagé »,
  « Montant réalisé » → « Montant commandé », « Montant payé » ; CH-216 (a), connu de la fiche).
- `tests/e2e/finance.spec.ts` l. 83, `tests/e2e/risks.spec.ts` l. 181, `tests/e2e/bao-6-graphiques.spec.ts` l. 132, 159, 185 et 243 (E, BAO-6 :
  clos) : libellés de la méthode d'exemple « Montant engagé », « Montant réalisé » → « Montant commandé », « Montant payé » (rejeu rouge
  du 2026-11-25 : `locator.fill` sans champ « Montant engagé » ; connus de la fiche).

**UC** : UC-18 (dépassement du payé, cause, « vu », mots de l'exemple), UC-15 (encart et export du tableau de bord), UC-21 (alerte
au portefeuille), UC-14 en raccord (migration), UC-37 en raccord (historique). Aucun UC clos.

**Fait, point par point (fiche, « Étape 4a, relance 1 »)**

- Point 1 : `BUDGET_LINE_TOOL_FIELDS` (contrat) ; `budgetToolFields(def, typeKey)` dans `budget-outlook.ts` (quatre `FieldDef`, bloc lu
  tel qu'écrit, ne lève jamais, ne redonne pas une clé déjà déclarée par le type) ; refus d'une méthode dont un type budgétaire déclare
  une clé réservée (`config.ts`).
- Point 2 (CH-211) : `readItem` et `update` de `items.ts` lisent et contrôlent avec champs du type + `budgetToolFields` ; rien d'autre.
- Point 3 : `overrunCauseRequired` (schéma et contrat) ; `linePaidOverrun` réécrite (cause et coût de l'outil, anciens champs en repli,
  `required`, `seen`, `causeText`, `causeSource`, `costSource`, `treatedFor`, `returned`) ; `paidOverrunAlertKind` (alerte toujours,
  `paid_overrun` obligatoire, `paid_overrun_optional` facultative) ; message au dépassement calculé ; `paidOverrunGesture` (geste =
  valeurs + somme gardée, une seule façon) ; `itemPaidOverrun` (relecture d'une ligne par la boîte, même aide). Retour à la hausse, rien
  à la baisse ; geste sans somme gardée ou ancienne cause sans somme : non traité (réponse 8).
- Point 4 : anciennes clés tolérées même orphelines (plus aucun refus dans `config.ts`), lues seulement si le champ existe avec le bon
  type ; exemple (`recommended.ts`) sans `cout_depassement`, `cause_depassement` ni leurs clés.
- Point 5 : table commune appliquée à `recommended.ts` (8 remplacements, une occurrence chacun).
- Écran : `BudgetOverrunDialog.tsx` (nouveau : état, coût et origine, cause ou ancienne cause avec l'info-bulle, « Écrire la cause… »,
  « Marquer vu », boîte relue par `items.get`, refus de version dit puis relecture) ; `BudgetTab.tsx` l'emploie ; boutons montrés si
  projet modifiable et aperçu `items.update` à `yes` **ou `partial`** (choix de la session : un droit limité au type des lignes donne
  `partial` ; un refus du serveur est dit dans la boîte). Aucune classe CSS `finance-overrun-` n'a eu besoin d'une règle dans
  `finance.css` (non modifié).
- Export (`budget-export.ts`) : colonnes « Cause du dépassement », « Coût du dépassement » (cellule montant), « Origine du coût du
  dépassement », « Dépassement vu » ; « — » sur une ligne annulée (m1) ; `paidOverrunAlertLabel` partagé (« Dépassement à expliquer »,
  « Dépassement du commandé »).
- CH-212 : `indicators.ts`, ligne légère `{ kind, computed, required }`, message par `paidOverrunMessage`. CH-213 :
  `dashboard-print.ts` l. 196 par `paidOverrunAlertLabel`. CH-215 : `migration.ts` (plan) et `project-migration.ts` (exécution).
  CH-216 : Studio (listes retirées, case « Cause du dépassement obligatoire », lignes « lu en repli » / « (ignoré) ») ; aide de
  l'exemple (`fields-help.tsx`, (a) et (b)). CH-218 : `history-text.ts` et `journal-labels.ts`.
- Contrat `finance.ts` : ajouts du point 10 et commentaires dits (l. 40-43, `paidOverrun`, `kind`, `toCommit`).
- Guide 06 : « ## Budget », paragraphe du dépassement, « Exporter le budget », « ## Au tableau de bord ».

**Fichiers** : `src/core/contracts/api/finance.ts`, `src/core/finance/{budget-outlook,budget,budget-export,config,recommended}.ts`,
`src/core/portfolio/indicators.ts`, `src/core/documents/dashboard-print.ts`, `src/core/domain/migration.ts`,
`src/backend/modules/core/{items,project-migration}.ts`, `src/renderer/features/finance/{BudgetTab,BudgetOverrunDialog}.tsx`,
`src/renderer/features/studio/ModulesEditor.tsx`, `src/renderer/features/projects/{fields-help.tsx,history-text.ts}`,
`src/renderer/features/history/journal-labels.ts`, `docs/guide/06-risques-budget.md`. Essais nouveaux :
`tests/unit/bao8-depassement-outil.test.ts`, `tests/unit/bao8-mots-budget.test.ts`,
`tests/integration/bao8-depassement-outil-equipe.test.ts`, `tests/unit-web/bao8-depassement-outil-ecran.test.ts`,
`tests/e2e/bao8-depassement-outil.spec.ts`. Recalés (BAO-8) : `bao8-cout-final`, `bao8-prevision`, `bao8-depassement-equipe`,
`bao8-montants-ia`, `bao8-depassement-ecran`, `bao8-budget-complet.spec`. CH-214 : liste ci-dessus.

**Commandes et résultats réels**

- Rouge d'abord : `npx vitest run tests/unit/bao8-depassement-outil.test.ts` avant le code : « 33 failed | 2 passed (35) » (sortie gardée
  dans le bloc-notes de la session). Les autres essais nouveaux ont été écrits après le code : leur rouge est prouvé par les mutations.
- Verts : `bao8-depassement-outil` 37/37 ; `bao8-mots-budget` 3/3 ; `bao8-cout-final` 31/31 ; `bao8-prevision` 23/23 ; `finance` 22/22 ;
  `bao8-depassement-outil-equipe` 12/12 ; `bao8-depassement-equipe` 7/7 ; `bao8-montants-ia` 4/4 ; `bao8-depassement-ecran` 6/6 ;
  `bao8-depassement-outil-ecran` 12/12 ; `ux-comprendre-les-champs` 14/14 ; rejoués un par un et verts : `bao2-historique`,
  `gantt-liens-historique-portefeuille`, `code-journal-libelles`, `w4-1-journal-detail-libelles`, `portfolio-bench` (3 passés,
  3 ignorés par conception), `portfolio` (unit et intégration), les onze `bao-16-*`, `bao8-classeur-egalite`, `sm06-changement-version`,
  `migration-traits`, `coord-d268-relance3-migration`, `coord-d268-relance4-migration`, les quatre `copies-*` (point ouvert du point 9 :
  verts, aucune demande), `acces-fuites-listes`, `acces-fuites-balayage-complet`, `aud-3-trous`, `baselines-cost` (sans changement).
- Suite complète `npx vitest run` (une fois) : « 8 failed | 1968 passed | 5 skipped » fichiers. Sans rapport avec la relance : six
  fichiers du composant OneNote (`one-wasm-*`, `documents-one`, `formats-*` : composant non construit sur cette machine) et
  `ui-sombre-clair-identique` (lit l'historique git : clone superficiel). Lié : `v2-1-nom-court` (le mot « clé » dans un commentaire
  ajouté au Studio) : corrigé, vert.
- `npm run typecheck`, `npm run lint:boundaries` (« conformes ») ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` :
  « aucun chevauchement trouvé ».
- e2e (`node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …`) : `bao8-depassement-outil` et
  `bao8-budget-complet` verts ; CH-214 rouges d'abord (`finance`, `risks`, `bao-6-graphiques` : `locator.fill` sans « Montant
  engagé »), puis verts ; 19 autres e2e qui emploient le budget d'exemple (portefeuille, tableau de bord, marchés, ressources, export,
  références, Studio, formulaires…) : « 23 passed ».
- Mutations (chacune appliquée dans la copie de travail, essai rejoué, fichier rendu par `git checkout`) : (1) à (23) toutes **tuées**,
  dont (7) en deux formes (refusée, lue), (10) en unitaire et par l'API, (11) en deux formes (par le texte, sans `kind`), (13) dans une
  copie jetée de `access/service.ts`, (16) au plan et à l'exécution, (17) à la fiche et au Journal. Deux survivaient au premier tour
  (7b : clé orpheline lue ; 11a : alerte reconnue par le texte dans l'export du budget) : deux cas ajoutés à l'essai unitaire, puis tuées.

**Limites et points ouverts**

- Une ligne qui porte des données de l'outil, sous une méthode dont le bloc Finance est mal formé (`types` qui n'est pas une liste,
  entré par le relais), ne se relit plus (`WORKSPACE_INVALID`) : `budgetToolFields` rend alors une liste vide, comme la fiche le veut.
  L'essai d'intégration de m1 n'a pas pu être rejoué (une version publiée ne se modifie pas en base : garde `IMMUTABLE`) ; m1 est
  prouvé au niveau de `budgetToolFields` (unitaire et mutation 21). Voir « Demandes au coordinateur ».
- IA : l'essai reste au niveau de la liste blanche (`classValuesOf`), le cas « classes décochées » n'est pas rejoué par le paquet de
  contexte (règle inchangée, déjà couverte par les essais de la zone `providers`).
- Un lecteur partiel n'ouvre pas la page du projet (« La vue partielle n'est pas encore disponible sur ce poste ») : l'e2e le constate.

### 2026-11-25 — session BAO-8, relance 1 de 4a, partie 11 (« Mots de l'outil ») : liste CH-214 (e), écrite avant de modifier

Rejeu du 2026-11-25 après les changements de mots (sortie gardée dans le bloc-notes de la session), essais rouges à cause de cette
partie seulement :

- `tests/unit/finance.test.ts` l. 75, 121, 129, 130, 134, 135, 141 (E, clos) ; `tests/integration/finance.test.ts` l. 52, 53, 64, 92 (E).
- `tests/integration/imports-saved-mappings.test.ts` l. 120, 146 (H, clos) ; la l. 202 (colonne « Engagé » d'un fichier importé) est une
  donnée d'entrée : non touchée.
- `tests/unit-web/ux-comprendre-les-champs.test.ts` l. 216-217 (U, clos ; les l. 80-81 sont la méthode d'essai, donnée d'entrée).
- `tests/integration/coord-d268-relance2-budget.test.ts` l. 125, `tests/integration/coord-d268-relance4-budget.test.ts` l. 134 et 146,
  `tests/integration/coord-d268-relance5-budget.test.ts` l. 214, 230 et 245 (COORD-FUITES-D268, clos, zone COORD).
- e2e : `tests/e2e/finance.spec.ts` l. 96, 98, 100, 113 et 159, `tests/e2e/risks.spec.ts` l. 184 et 196, `tests/e2e/budget-import.spec.ts`
  l. 134 (rejoués après la construction ; les lignes qui rougissent sont confirmées au rejeu).
- Essais `bao8-*` (recalés par la session, hors CH-214) : `bao8-cout-final`, `bao8-prevision`, `bao8-budget-complet.spec`.
- Chantiers **actifs**, non modifiés (demande BAO-8-D21) : `tests/unit/bao-7-depuis.test.ts` (1 rouge), `tests/unit/bao10-raccord-budget.test.ts`
  (1 rouge), `tests/unit/bao24-valeur-acquise.test.ts` (6 rouges).
- Verts sans changement : `bao-6-graphiques` (unit-web), `ux-portefeuille-priorites`, `ap-t15-data-classes`, `bao4-ra-regles`,
  `portfolio-bench`, `bao-16-portefeuille` (unit et intégration), `baselines-cost`, `bao8-export` (unit et intégration),
  `bao8-depassement-equipe`, les écrans `bao8-*`.

### 2026-11-25 — session BAO-8, relance 1 de 4a, partie 11 (« Mots de l'outil », D-271 réponses 9 à 11) : livrée sur la branche, pas intégrée

**Fait** (les mots seulement, rien d'autre ; noms techniques inchangés) :

- Fichiers de BAO-8 : `budget.ts` (`MEASURE_NAME`, message « montant commandé ou payé sans montant prévu »), `budget-outlook.ts`
  (explications des restes : « prévu − commandé », « commandé − payé », « ligne commandée au-delà du prévu », « le payé dépasse le
  commandé », « le prévu et le commandé », « le commandé et le payé » ; commentaire des totaux), `budget-export.ts` et `BudgetTab.tsx`
  (« Dépassement (commandé, payé) ») ; `config.ts` l. 88-89 et 146 (exception accordée, mots seulement).
- CH-220 `ModulesEditor.tsx` (« Montant commandé », « Montant payé ») ; CH-221 `fields-help.tsx` (seuil, conditions des transitions,
  badges « commandé » et « payé », « Commandé : champ… », « Payé : champ… ») ; CH-222 `indicators.ts` (`MEASURE_FR`, message, valeur
  « prévu … · commandé … · payé … », règle « Projets dont le commandé ou le payé dépasse le prévu ») ; CH-223 `IndicatorsPanel.tsx` ;
  CH-224 `portfolio-print.ts` (« Budget commandé », « Budget payé ») ; CH-225 `report-values.ts` et guide 15 l. 289 ; CH-226
  `BaselinesTab.tsx` (« Total commandé », « Total payé ») ; CH-227 `data-classes.ts` et guide 12 l. 580 et 747 ; CH-228 guide 04 l. 59 ;
  CH-229 `budget-feed.ts` (« Commandé selon les pièces … ; facturé selon les pièces : 1 500 € (2 factures non annulées liées), dont
  payé : non connu », devise par `procurementCurrency`, montant `actual` inchangé) et `procurement/recommended.ts` l. 60 (« commande ou
  facture ») ; CH-230 `earned-value.ts` (« réalisé valorisé » pour une tâche et pour un réalisé sans date d'une tâche comptée, « payé »
  pour une ligne, coût réel « plus le payé des lignes budgétaires », phrases mixtes de la fiche) ; guide 06 l. 111.
- Essais : nouveau `tests/unit/bao8-mots-outil.test.ts` (rendu, valeur acquise, raccord des pièces, balayage des sources et des guides) ;
  part unit-web ajoutée à `tests/unit-web/bao8-depassement-outil-ecran.test.ts` (onglet Budget, Studio, aide). CH-214 (e) : liste
  écrite ci-dessus avant de modifier, puis attentes alignées. `bao8-cout-final`, `bao8-prevision`, `bao8-budget-complet.spec` recalés.

**Commandes et résultats réels**

- Rouge d'abord : `npx vitest run tests/unit/bao8-mots-outil.test.ts` avant les changements : « 9 failed (9) » (sortie gardée) ; après :
  « 9 passed (9) ». Part unit-web : 13/13 ; rouge prouvé par deux mutations (rôle du Studio, mots de l'aide).
- Rejeu CH-214 après alignement : `finance` (unit 22/22, intégration 7/7), `imports-saved-mappings` 7/7, `ux-comprendre-les-champs` 14/14,
  `coord-d268-relance2-budget` 10/10, `coord-d268-relance4-budget` 6/6, `coord-d268-relance5-budget` 11/11, `bao8-cout-final` 31/31,
  `bao8-prevision` 23/23.
- e2e (après `node scripts/build.mjs`) : 16 e2e du budget, du portefeuille, des références, des marchés, du Studio et de la météo :
  rouges attendus (`finance`, `risks`, `budget-import`, `bao8-budget-complet`), alignés puis verts (« 6 passed » au rejeu) ; les autres
  verts. `fin-b1-cout-references` rouge : voir demande BAO-8-D22.
- Mutations (24) à (34) : toutes tuées ((25) aussi par `portfolio-bench`, (30) par `finance.test.ts`, (31) en quatre formes) ; (31c)
  survivait au premier tour (commandes et factures de même total dans l'essai) : montant changé, puis tuée.
- `npm run typecheck`, `npm run lint:boundaries` : conformes. Suite complète `npx vitest run` (rejouée après le remplacement de la
  machine) : « 10 failed | 1967 passed | 5 skipped » fichiers ; rouges sans rapport : six fichiers du composant OneNote (non construit
  ici), `ui-sombre-clair-identique` (clone superficiel) ; rouges attendus de chantiers actifs : `bao-7-depuis`, `bao10-raccord-budget`,
  `bao24-valeur-acquise` (BAO-8-D21). Aucun autre.

**Limites** : `fin-b1-cout-references.spec.ts` rouge depuis `9d9d890` (demande BAO-8-D22) ; les trois essais de chantiers actifs (BAO-7, BAO-10, BAO-24) restent rouges, non modifiés (demande BAO-8-D21). La
valeur acquise n'est montrée nulle part (étape 2 de BAO-24 non faite) : seul le texte est vérifié.

### 2026-11-25 — coordination, moment A de la relance 2 de 4a (relecture de la relance 1, D-271 réponses 12 et 13 ; tête `0b6ecec9a`)

- Section « Étape 4a, relance 2 » écrite : m1 (minimum 0 à l'écriture, lecture tolérante), m2 (cas d'essai de `paidOverrunTreated`),
  réponse 13 (cinquième clé « Commandé au geste » : un geste ne vaut plus quand le commandé atteint le payé du geste ; proposition de la
  coordination), réponse 12 (historique vérifié : rien ne disparaît sans trace ; repli des libellés, CH-232), demande BAO-8-D20 (lecture
  tolérante, CH-231), m3 (limite des versions mêlées au guide ; aucune négociation de version), reprises du journal de la session,
  mutations (35) à (48). Questions 21 (espace des dépassements) et 22 (payé qui redescend puis remonte) au propriétaire. Annonces P-6
  écrites aux journaux de BAO-2 (CH-231, CH-232) et de GANTT-LIENS (CH-232). *(Orchestrateur, moment A, D-271.)*

### 2026-11-25 — coordination, moment A de D-271 : réponses 14 et 15 appliquées (tête `7f7beac78`)

- Réponse 15 (question 22, « Alerte pour 300 € ») : point 3 de la relance 2 réécrit : marque « dépassement disparu »
  (`outil_depassement_disparu`) écrite par l'outil dans `items.update`, dans la même opération que la modification de la ligne et sous
  le droit de celui qui la modifie (passage CH-233) ; la marque suffit, la clé « commandé au geste » est retirée ; relais et rejeu la
  recalculent ou la portent ; tous les postes à la même version (limite et phrase du guide) ; mutations (39) à (50) reprises. *(Orchestrateur, moment A, D-271.)*
- Réponse 14 (question 21, « Oui, tout de suite ») : section « Étape 4d — espace des dépassements », niveau 3, après la relance 2 et
  avant 4b et 4c (dépendances de 4b et 4c complétées) ; choix de la coordination (règle des fuites) : un compte sans historique voit
  l'état présent seulement ; aucun passage nouveau ; mutations (51) à (60). Questions 21 et 22 marquées répondues. Annonce P-6 écrite au
  journal de BAO-2 (CH-233). *(Orchestrateur, moment A, D-271.)*

### 2026-11-25 — coordination, moment A de D-271 : relecture de niveau 3 de la relance 2 et de 4d (« conforme avec réserves »), m1 à m10 et réponse 16 (tête `85920a9a8`)

- Relance 2, point 3 : annulation, suppression et migration retirent aussi un dépassement (m1) ; réponse 16 : un dépassement n'est
  « nouveau » que par la marque, l'annulation ou la suppression puis le retour n'en posent pas et ne redonnent pas d'alerte ; marque
  posée seulement si le correctif change le payé ou le commandé (m5) ; geste lu sur les valeurs brutes (m6) ; limite du rejeu avec une
  écriture locale non retenue (m10) ; point 5 : la sorte (b) garde le filtre des clés déclarées et vaut pour tout type, en lecture
  seule (m7) ; essais et mutations (50a) à (50c). *(Orchestrateur, moment A, D-271.)*
- Étape 4d : épisodes coupés seulement par la marque, annulation et disparition sans marque montrées comme étapes du même dépassement ;
  événements d'une ligne lue rendus tels quels (m2) ; refus ou historique vide, jamais un geste passé (m3) ; ligne supprimée hors de
  l'espace, restaurée y revient (m4, guide) ; section repliée, lue à la demande (m9) ; mutations (61) et (62). Registre : fichiers de
  `BAO8.boite-a-outils` complétés (m8) ; CH-233 précisé ; annonce P-6 complétée au journal de BAO-2. *(Orchestrateur, moment A, D-271.)*

### 2026-11-25 — session BAO-8, relance 2 de 4a (D-271, réponses 12, 13, 15, 16 ; m1, m2, BAO-8-D20) : livrée sur la branche, pas intégrée

Partie de `b9d9cde23` (tête de `claude/scr-integration`, avance rapide depuis `5330d127f`). Commits `b9286f8` (noyau), `6ae62a9`
(CH-231, CH-233), `f82de87` (CH-232, boîte, guide), `f9a3023` (e2e). Ni 4d, ni 4b, ni 4c. *(Session BAO-8, relance 2.)*

**Machine** : trouvés prêts `node_modules`, Electron (`node_modules/electron/dist`), `build/one`, `build/access`, Bubblewrap
(`/usr/bin/bwrap`) ; rien installé. Dépôt en clone superficiel.

**Fait, point par point** (section « Étape 4a, relance 2 ») :

1. m1 — `min: 0` sur le coût et la somme gardée (`TOOL_FIELD_DEFS`) ; `items.update` refuse −5 et −1 (« doit être ≥ 0 »), 0 admis.
   Lecture sans borne (`budgetToolReadFields`) ; au calcul, une valeur négative de ces deux clés est lue comme absente (`toolAmount`).
2. m2 — cas ajouté (ancien champ de cause, « vu » pour 500 €, cause rendue obligatoire → « dépassement à expliquer (500 €) ») ; code inchangé.
3. Réponses 13, 15, 16 — clé `outil_depassement_disparu` (« Dépassement disparu », `BUDGET_LINE_TOOL_FIELDS.gone`) ; aide
   `paidOverrunGoneMark` (conditions de la fiche, geste lu brut m6, changement du payé ou du commandé m5, clé envoyée qui l'emporte) ;
   `linePaidOverrun` rend `lapsed` (ni cause — outil ou ancien champ —, ni « vu », coût de l'outil ignoré, `returned` faux, `treatedFor`
   gardé) ; `paidOverrunTreated` exige `!lapsed` ; `paidOverrunGesture` écrit la marque à vide à chaque geste et, sur `lapsed`, remet à
   vide cause et coût (« vu ») ou « vu » (cause) ; `paidOverrunLabel` : « Dépassement de 300 € — nouveau : le précédent, traité pour
   500 €, a disparu ; sa trace reste dans l'historique de la ligne » ; boîte ouverte vide avec une phrase. CH-233 : dans `update`,
   après `applyFormulas`, marque ajoutée aux valeurs (même transaction, même écriture, même événement, même contrôle des droits).
   Annulation, suppression et restauration ne posent pas de marque (réponse 16).
4. Réponse 12 — rien à corriger au stockage (constat de la fiche) ; CH-232 : `budgetToolFieldDef` en repli dans `describeItemEvent`,
   `describeProjectEvent` et `fieldDef` du Journal (événements d'élément seulement).
5. BAO-8-D20 — `budgetToolReadFields` (sortes a, b, c ; ne lève jamais ; filtre des clés déclarées gardé) ; CH-231 : `readItem` seul.
   Bloc Finance présent sans partie budget (charge seule) : compté **bien formé** (liste vide), choix prudent de la session.
6. m3 — phrase du guide écrite (guide 06, paragraphe du dépassement, avec la marque, la réponse 16, « rien n'est effacé » et le coût
   jamais négatif). Aucune négociation de version.
7. Reprises : la clé de la marque n'entre pas dans le contexte de l'IA : `bao8-montants-ia` parcourt `BUDGET_LINE_TOOL_FIELDS` (cinq
   clés) et passe au rejeu (point 9).

**Choix de la session (mots, pas de règle)** : la fin du texte proposé « sa cause reste dans l'historique de la ligne » est écrite « sa
trace reste… » : le geste d'avant peut être un « vu » sans cause, et le contrat (point 10) ne dit pas lequel ; « trace » reprend la
réponse 12. Si la coordination préfère le texte proposé, c'est une ligne de `budget-export.ts`.

**Fichiers** : `src/core/contracts/api/finance.ts` (ajouts du point 10 seulement), `src/core/finance/budget-outlook.ts`,
`src/core/finance/budget-export.ts`, `src/renderer/features/finance/BudgetOverrunDialog.tsx`, `src/backend/modules/core/items.ts`
(CH-231 l. 158, CH-233 dans `update`, import l. 25-26), `src/renderer/features/projects/history-text.ts` et
`src/renderer/features/history/journal-labels.ts` (CH-232), `docs/guide/06-risques-budget.md` (paragraphe du dépassement) ; essais
`tests/unit/bao8-depassement-outil.test.ts`, `tests/unit/bao8-cout-final.test.ts` (champ `lapsed`), `tests/unit-web/bao8-depassement-outil-ecran.test.ts`,
`tests/integration/bao8-depassement-outil-equipe.test.ts`, `tests/e2e/bao8-depassement-outil.spec.ts`. `BudgetTab.tsx` non modifié (rien n'y était à changer).

**Commandes et résultats réels**

- Rouges d'abord (sorties gardées) : `npx vitest run tests/unit/bao8-depassement-outil.test.ts` avant le code : « 34 failed | 33 passed
  (67) » ; écran et intégration joués sur une copie de `b9d9cde23` portant les essais nouveaux : unit-web « 4 failed | 13 passed (17) »,
  intégration « 14 failed | 11 passed (25) » (dont le relais : `WORKSPACE_INVALID`) ; e2e sur le produit construit de cette copie :
  « 1 failed, 1 passed » (« Dépassement vu » reçu au lieu de l'alerte de 300 €).
- Verts : unitaire 67/67 ; unit-web 17/17 ; intégration 25/25 (après recalage de l'essai : le champ calculé `reste_a_engager` change
  dans le même événement, et la transition demande un commentaire — écarts de l'essai, pas du code) ; e2e après
  `node scripts/build.mjs` : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-depassement-outil.spec.ts` « 2 passed ».
- Rejeu des essais nommés (148 fichiers : `bao8-*`, `bao2-historique`, `gantt-liens-historique-portefeuille`, `code-journal-libelles`,
  `w4-1-journal-detail-libelles`, `sm06-changement-version`, `migration-traits`, `portfolio*`, `bao-16-*`, `acces-fuites-listes`,
  `acces-fuites-balayage-complet`, `aud-3-trous`, `imports-*`, `sync-*`, `copies-*`, `items*`, en unit, unit-web et intégration) :
  « 146 passed | 2 skipped (148) » fichiers, « 1559 passed | 1 expected fail | 32 skipped ».
- `npx vitest run tests/unit` (qui prend aussi `tests/unit-web`) : « 1 failed | 1049 passed | 2 skipped (1052) » ; seul rouge
  `ui-sombre-clair-identique` (« la base est lisible (historique git présent) » : clone superficiel), sans rapport.
- Mutations (35) à (50c), chacune dans une copie jetée de `b9286f8`+ (script `mutations.py`, essais unit, unit-web et intégration de
  BAO-8) : **23 formes, toutes tuées** — 35, 36, 37, 38, 39, 40, 41, 42a (cause), 42b (« vu »), 43, 44, 45, 46 (problèmes des clés de
  l'outil ignorés à la lecture), 47a (fiche et projet), 47b (Journal), 48a (« vu »), 48b (cause), 49 (seconde écriture et second
  événement), 50, 50a, 50b, 50c (transition qui pose la marque).
- `npm run typecheck` et `npm run lint:boundaries` : conformes. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` :
  « aucun chevauchement trouvé ».

**Limites** : celles de la fiche (migration qui fait disparaître le dépassement sans marque ; données d'avant cette relance ; poste
resté à une version plus ancienne ; marque qui peut différer au rejeu jusqu'au réalignement) ; la migration n'est essayée que pour les
libellés de l'historique. Suite complète `npx vitest run` non rejouée en entier (rejeux ciblés ci-dessus, plus unit et unit-web
entiers). Inscriptions au § 8 de `docs/CONTRACTS.md` (point 10) laissées à la coordination. Rien d'intégré.

### 2026-11-25 — coordination, moment A de D-271 : relance 3 de 4a écrite (relecture du code de la relance 2, réponse 17 ; tête `b11ceae01`)

- Section « Étape 4a, relance 3 » : réponse 17 (sixième clé « Commandé au geste » ; sous la marque, le geste vaut de nouveau si les
  montants sont exactement ceux du geste ; la marque reste ; lignes d'avant sans commandé gardé : choix prudent, alerte) ; essais
  manquants m1 (contrôle du service par un appelant interne), m2 (geste et montant dans le même correctif), m3 (cause d'un ancien champ
  sous la marque) ; mutations (63) à (67) ; contrats ; aucun passage nouveau, aucune annonce P-6. Section 4d : la session fait d'abord la
  relance 3, l'envoie, puis 4d ; reconstruction, essai et mutation (68) du retour exact ; dépendances de 4d et de 4b complétées. *(Orchestrateur, moment A, D-271.)*

### 2026-11-25 — coordination, moment A de D-271 : relance 3, retour exact recalé (tête `b4f7f3b81`)

- Choix de la coordination, pour tenir ensemble les réponses 6, 15 et 17 : au retour exact aux montants du geste, l'outil retire la
  marque « dépassement disparu » par le même chemin que la pose (CH-233 étendu, même opération, sous le droit de celui qui modifie) ; la
  règle ordinaire s'applique ensuite (rien ne revient s'il baisse) ; la lecture « à dire au propriétaire » n'a plus lieu ; pas
  d'info-bulle ; `exactReturn` retiré du contrat ; essai (7 000 → 6 000, puis 6 400, puis 6 800) et mutations (67), (69) à (71) ; 4d
  recalée ; annonce P-6 complétée au journal de BAO-2. *(Orchestrateur, moment A, D-271.)*

### 2026-11-25 — coordination, moment A de D-271 : relecture de niveau 3 de la relance 3 et de 4d (« conforme avec réserves »), R1 à R8 et réponse 18 (tête `36d74a03b`)

- Réponse 18 citée (seul le retour aux montants exacts du geste est reconnu : 6 000 / 6 400 après l'erreur → alerte de 100 €). R1 :
  dépassement nouveau sous la marque puis retour exact (marque retirée, « vu » de 500 € qui vaut de nouveau ; dans 4d, le dépassement
  nouveau se clôt « revenu aux montants du geste précédent », le premier reprend ; retrait par l'outil distingué d'un geste) ; R2 : cas
  inverse (6 200 / 6 700) ; R3 : droits du retrait par un appelant interne ; R4 : l. 1486 = annulation d'un lot, essai import puis
  annulation ; R5 : `committedCounted` obligatoire, `gone` et `lapsed` déjà inscrits ; R6 : « revenu aux montants du geste », colonnes de
  l'export ; R7 : numéros recalés ou relus par la session ; R8 : mutation (67) distincte de (63) ; mutations (72) à (75). *(Orchestrateur, moment A, D-271.)*

### 2026-11-25 — session BAO-8, relance 3 de 4a (D-271, réponses 17 et 18 ; m1 à m3 ; R1 à R4) : livrée sur la branche, pas intégrée

Partie de `512088418` (tête de `claude/scr-integration`). Commit `d2863be` (noyau, contrat, CH-233 étendu, guide, essais), puis ce
journal. Ni 4b ni 4c ; 4d suit dans la même session. *(Session BAO-8, relance 3.)*

**Machine** : trouvés prêts `node_modules`, Electron (`node_modules/electron/dist`), `build/one` (`linux-x64`, `win32-x64`),
`build/access` (les deux `.jar`), Bubblewrap (`/usr/bin/bwrap`, 0.9.0) ; rien installé.

**Fait, point par point** (section « Étape 4a, relance 3 ») :

1. Réponse 17 — sixième clé `outil_depassement_commande` (« Commandé au geste », `number`, `min: 0`, `BUDGET_LINE_TOOL_FIELDS.committed`),
   ajoutée à la liste unique des définitions : clés réservées, lecture et écriture, migration, historique et Journal la prennent sans
   changement de leur code (vérifié par les essais qui parcourent la constante). `linePaidOverrun` rend `committedCounted` (vide compté
   0), rien d'autre n'y change (`lapsed` reste « marque posée »). `paidOverrunGesture` écrit le commandé compté à chaque geste (« vu »
   comme cause). `paidOverrunGoneMark` rend désormais **les valeurs à écrire** : inchangées, marque ajoutée, ou marque **retirée** (clé
   absente, jamais `null`) quand, sous la marque, avec un commandé au geste gardé, le correctif change le payé ou le commandé et ramène
   la ligne au commandé du geste **et** à la somme gardée, au centime ; mêmes conditions que la pose (clé non envoyée par le correctif,
   m5, geste lu brut après le correctif, m6). `items.ts` (CH-233 étendu, même ligne, l. 324) prend ces valeurs telles quelles : même
   transaction, même écriture, même événement, même contrôle des droits. Jamais à la lecture.
2. Réponse 18 et R1, R2 — couverts par la même règle (aucun code de plus) : 6 000 / 6 100 après l'erreur → marque gardée, alerte ;
   5 900 puis 6 300 puis 6 500 → marque retirée, plus d'alerte ; 6 200 / 6 700 sous la marque → marque gardée. Geste sans commandé
   gardé (ligne d'avant cette relance) : marque gardée, alerte (choix prudent de la fiche).
3. Essais manquants de la relance 2 — m1 (contrôle du service par un appelant interne), m2 (geste et montant dans le même correctif),
   m3 (cause d'un ancien champ sous la marque) : écrits, code inchangé. **m1 et R3** : l'appelant interne est `imports.execute`, pour un
   compte qui lit les lignes, lit et écrit les imports, et n'écrit aucune ligne ; aucun contrôle de l'import ne refuse avant :
   `items.update` est atteint, et c'est son contrôle (`authorizeServiceWrite`) qui refuse — prouvé par les deux mutations « contrôle
   sauté quand la marque est posée / retirée », tuées par ces deux essais seulement.
4. Guide 06 (paragraphe du dépassement) : la phrase de la fiche, plus « l'outil garde avec chaque cause ou chaque « vu » le commandé
   du moment (« Commandé au geste » dans l'historique) ».
5. Contrat `finance.ts` (seul titulaire) : `BUDGET_LINE_TOOL_FIELDS.committed`, `BudgetLine.paidOverrun.committedCounted` (obligatoire),
   commentaire du bloc complété ; aucune méthode d'API nouvelle ; `exactReturn` non ajouté.

**Écart signalé, pas tranché** (demande BAO-8-D23) : la question 18 dit « payé à 6 400 € : il reste 100 € » ; à 6 000 / 6 400 le
dépassement calculé est 400 €. La règle répondue est appliquée telle quelle ; les essais portent 6 100 € (alerte de 100 €) et 6 400 €
(alerte de 400 €).

**Fichiers** : `src/core/contracts/api/finance.ts` ; `src/core/finance/budget-outlook.ts` ; `src/backend/modules/core/items.ts`
(CH-233 étendu : une ligne et son commentaire) ; `docs/guide/06-risques-budget.md` ; essais `tests/unit/bao8-depassement-outil.test.ts`,
`tests/unit/bao8-cout-final.test.ts` (champ `committedCounted`), `tests/integration/bao8-depassement-outil-equipe.test.ts`. La boîte
(`BudgetOverrunDialog.tsx`) n'est pas modifiée : elle écrit ce que rend `paidOverrunGesture`.

**Commandes et résultats réels**

- Rouges d'abord (sorties gardées), essais nouveaux joués sur une copie de `512088418` : `npx vitest run tests/unit/bao8-depassement-outil.test.ts
  tests/unit/bao8-cout-final.test.ts` « 56 failed | 67 passed (123) » ; `npx vitest run tests/integration/bao8-depassement-outil-equipe.test.ts`
  « 11 failed | 21 passed (32) ». À dire : m1 et R3 y sont rouges parce que la base refuse la clé nouvelle écrite par leur préparation,
  pas par un défaut des droits (le code livré était juste, comme la relecture le dit) ; leur preuve est la mutation, ci-dessous.
- Verts : unitaire « 123 passed (123) » (deux fichiers) ; intégration « 32 passed (32) ».
- Mutations, chacune dans une copie jetée de l'arbre, essais unitaires ou d'intégration de BAO-8 : **24 formes, toutes tuées** — 63, 64,
  65, 66a (« vu »), 66b (cause), 66c (non remis à jour), 66d (vide non compté 0), 67 × 5 (cause, coût, « vu », somme, commandé au
  geste), 69a (retrait hors de l'écriture de la modification), 69b (retrait à la lecture), 70, 71 (marque à `null`), 71b (`items.ts`
  qui fusionne encore), 72, 73, m1, R3, m2, m3.
- Rejeu (168 fichiers : `bao8-*`, `bao2-historique`, `gantt-liens-historique-portefeuille`, `code-journal-libelles`,
  `w4-1-journal-detail-libelles`, `sm06-changement-version`, `migration-traits`, `portfolio*`, `bao-16-*`, `acces-fuites-listes`,
  `acces-fuites-balayage-complet`, `aud-3-trous`, `imports-*`, `sync-*`, `copies-*`, `items*`, `coord-d268*`, en unit, unit-web et
  intégration) : « Test Files 166 passed | 2 skipped (168) », « Tests 1734 passed | 1 expected fail | 32 skipped (1767) ».
- e2e après `node scripts/build.mjs` (« Build terminé ») : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/bao8-depassement-outil.spec.ts --trace off` « 2 passed (15.5s) ».
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « aucun chevauchement trouvé ».

**Limites** : celles de la fiche (lignes d'avant cette relance sans commandé gardé : alerte jusqu'à un geste ; poste resté à une
version plus ancienne : il ne relit plus une ligne qui porte la sixième clé et ne retire pas la marque) ; le retour exact n'est pas
essayé par le rejeu de la synchronisation (la pose l'est depuis la relance 2, même chemin) ; suite complète `npx vitest run` non
rejouée en entier (rejeu ciblé ci-dessus). Inscriptions au § 8 de `docs/CONTRACTS.md` laissées à la coordination. Rien d'intégré.

### 2026-11-25 — session BAO-8, étape 4d (D-271, réponse 14) : espace des dépassements livré sur la branche, pas intégré

Même session que la relance 3, juste après elle (journal ci-dessus, envoyé avant). Commits `423e9de` (noyau, écran, export, contrat,
essais unitaires, d'écran et de droits), `9f3c166` (garde de lecture passée au noyau), `a364d16` (e2e, guide, essai de la vue
repliée), puis ce journal. Ni 4b ni
4c. UC-18, UC-37, UC-08, UC-17 en lecture ; aucun UC clos. *(Session BAO-8, étape 4d.)*

**Fait, point par point** (section « Étape 4d ») :

1. **Reconstruction** — fichier nouveau `src/core/finance/budget-overruns.ts` : `budgetOverrunEpisodes(def, cfgs, line, events)`
   (et `budgetOverrunReplay`, qui rend aussi le dépassement de fin de rejeu) rejoue les événements d'une ligne par `seq` depuis les
   valeurs de `created` ; après chaque événement, le dépassement est celui de `linePaidOverrun` sur les valeurs rejouées (aucun second
   calcul). Règles de la fiche : apparition quand payé > commandé d'une ligne ni annulée ni supprimée ; fin, et dépassement suivant
   nouveau, **par la marque seulement** ; annulation, suppression, disparition sans marque : étapes du même dépassement ; marque
   retirée sans geste (retour exact, relance 3) : le dépassement d'avant reprend (« disparu du … au …, revenu aux montants du
   geste »), le dépassement nouveau ouvert sous la marque se clôt « revenu aux montants du geste précédent » ; marque retirée par un
   geste : le geste va au dépassement nouveau. Gestes = changements des clés de geste de l'outil, chacun avec la date et l'auteur de
   **son** événement, tous gardés. Sans `created` lisible : départ « non connu ». Un événement d'une autre ligne est écarté. Type du
   noyau `BudgetOverrunEpisode` (pas dans le contrat d'API).
2. **Section de l'onglet Budget** — fichier nouveau `BudgetOverrunSection.tsx`, montée sous les alertes : repliée au départ (état
   présent, lu sur le budget déjà reçu, aucun appel `history.list`) ; bouton « Afficher les dépassements passés » seulement si
   l'aperçu du droit `history.list` (lu sans trace) est `yes` ; à l'ouverture, le droit est relu (`decisionFor`) puis, à `yes`
   seulement, un `history.list({ projectId, entityId, kinds: ['item'], limit: 1000 })` par ligne du budget, page après page par
   `beforeSeq`, pour le compte de l'aperçu. `no` ou `partial` : état présent et la phrase, aucun appel. Ordre : référence de ligne,
   puis date. Limite « version actuelle de la méthode » dite sur la section ouverte. Rien d'écrit, rien gardé.
3. **Export** — tableau « Dépassements (N) » après les lignes (PDF et Excel), colonnes de la fiche, une ligne par geste et une ligne
   pour un dépassement sans geste, montants en cellules nombre, dates en dates, « — » où rien n'est connu ; retour exact et
   dépassement clos par ce retour écrits comme la fiche le dit (R6). Paramètre facultatif `overrunHistory` de `finance.exportBudget`
   (contrat, seul ajout) : vrai, le serveur lit l'historique des **seules lignes rendues par `finance.budget`**, par l'API, sous les
   droits du compte (un refus arrête l'export, rien n'est écrit) ; absent : état présent et la phrase, dans un bloc « Dépassements —
   historique ». Le bouton ne le demande que si l'aperçu, relu au clic, est `yes`.
4. **Guide 06** — sous-section nouvelle « Dépassements » sous « Budget » (ce que la section montre, compte sans historique, même
   contenu à l'export, ligne supprimée ou restaurée, limites).
5. Aucune méthode d'API nouvelle, aucun filtre d'accès nouveau, aucune table, aucun rôle ni droit changé ; `src/core/access/**`,
   `access/service.ts`, `core/history.ts`, `finance/service.ts` non touchés.

**Fichiers** : nouveaux — `src/core/finance/budget-overruns.ts`, `src/renderer/features/finance/BudgetOverrunSection.tsx`,
`tests/unit/bao8-espace-depassements.test.ts`, `tests/unit-web/bao8-espace-depassements-ecran.test.ts`,
`tests/integration/bao8-espace-depassements-droits.test.ts`, `tests/e2e/bao8-espace-depassements.spec.ts` ; modifiés —
`src/core/finance/budget-export.ts`, `src/backend/modules/finance/budget-export.ts`, `src/renderer/features/finance/BudgetTab.tsx`,
`src/renderer/features/finance/BudgetExportButton.tsx`, `src/core/contracts/api/finance.ts` (`overrunHistory`, rien d'autre ; *correction de la coordination, m5 : la relance 3 y a aussi
ajouté `BUDGET_LINE_TOOL_FIELDS.committed` et `paidOverrun.committedCounted`* *(Orchestrateur, moment A, D-271.)*),
`tests/unit-web/bao8-export-ecran.test.ts` (le bouton lit désormais l'aperçu de `history.list` au clic). **Ajouts annoncés aux
fichiers partagés** : `src/core/finance/index.ts` (une ligne `export * from './budget-overruns'`) ; `finance.css` (trois classes
`finance-overrun-list`, `finance-overrun-past`, `finance-overrun-actions`) ; `docs/guide/06-risques-budget.md` (sous-section).

**Commandes et résultats réels**

- Rouges d'abord (sorties gardées) : `npx vitest run tests/unit/bao8-espace-depassements.test.ts` avant le code « 33 failed | 1 passed
  (34) » ; `tests/unit-web/bao8-espace-depassements-ecran.test.ts` avant le composant : fichier en échec (« Cannot find module …
  BudgetOverrunSection ») ; `tests/integration/bao8-espace-depassements-droits.test.ts` sur une copie de `512088418` : fichier en
  échec (« Cannot find module … budget-overruns ») ; e2e sur le produit construit avant 4d : « 1 failed » (section absente).
- Verts : unitaire « 34 passed (34) » ; écran « 13 passed (13) » et `bao8-export-ecran` « 6 passed » ; droits « 10 passed (10) » ;
  e2e après `node scripts/build.mjs` : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-espace-depassements.spec.ts
  --trace off` « 1 passed » ; puis les cinq e2e du budget ensemble (`bao8-espace-depassements`, `bao8-depassement-outil`,
  `bao8-export-budget`, `bao8-budget-complet`, `bao8-ressources`) « 6 passed (27.6s) ».
- Essai des droits, cas par cas (API réelle, équipe) : (1) compte qui ne lit pas « Licences » : ni ligne, ni geste, ni nombre, aucun
  appel pour elle, aucun `access.denied` de plus ; classeur exporté avec l'historique **égal** (hors la mention de production) à
  celui d'un projet sans cette ligne ; `history.list` demandé directement pour elle : liste vide, sans trace ; (2) compte sans
  historique : aperçu `no`, zéro appel `history.list`, zéro refus inscrit, état présent et la phrase ; export avec
  `overrunHistory: true` forcé : `FORBIDDEN`, fichier non écrit ; (3) lecteur partiel avec l'historique du projet : ses seuls
  dépassements, égaux à ceux d'un projet qui n'aurait que ses lignes, aucun événement d'une autre ligne reçu ; (4) aperçu `partial`
  (historique accordé sur un type, ou lecture « par nature » des types) : comme (2) ; (5) compte qui lit tout : exemple de la
  réponse 14 complet, à l'écran et dans le classeur.
- Mutations, chacune dans une copie jetée, essais unitaires, d'écran ou de droits de 4d : **22 formes, toutes tuées** — 51, 52, 53,
  54a (écran), 54b (noyau), 55a (raison « payé baissé »), 55b (disparition sans marque), 56, 57, 58, 58b, 59a (serveur), 59b
  (bouton), 59c (phrase), 60 (écran), 60b (export), 61, 62, 62b (vue repliée), 68, 74, 75. À dire : 62b a d'abord **survécu**
  (aucun essai ne donnait un historique à une vue repliée) ; essai ajouté, mutation rejouée, tuée. 51 n'est tuée que par l'essai
  unitaire (au serveur, le filtre d'accès ne rend déjà aucun événement d'une autre ligne).
- Rejeux : intégration ciblée (51 fichiers : `bao8-*` dont `bao8-export`, `acces-fuites-listes`, `acces-fuites-balayage-complet`,
  `coord-d268*`, `bao-16-*`, `bao2-historique`, `imports-*`, `items*`, `portfolio*`, `aud-3-trous`, `capture*`, `*export*`)
  « Test Files 49 passed | 2 skipped (51) », « Tests 454 passed | 31 skipped (485) » ; `npx vitest run tests/unit` (unit et unit-web
  entiers, dont `bao8-classeur-egalite` et `bao8-export`) « Test Files 1 failed | 1051 passed | 2 skipped (1054) », « Tests 1 failed |
  13122 passed | 49 skipped » ; seul rouge `ui-sombre-clair-identique` (« la base est lisible (historique git présent) » : dépôt en
  clone superficiel, « invalid object name »), sans rapport, déjà dit à la relance 2.
  *Correction de la coordination (relecture de niveau 3, B1 et m5) : ce rouge n'était pas sans rapport : sur une base lisible, l'essai rougit pour `finance.css` (six déclarations ajoutées l. 35-37 par cette étape) ; repris par la relance 1 de 4d, point 1.* *(Orchestrateur, moment A, D-271.)*
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « aucun chevauchement trouvé ».
- À dire : le commit `423e9de`, envoyé en cours de route, ne passait pas `npm run typecheck` (l'essai des droits importait le
  composant d'écran, ce qui cassait les types des essais e2e) ; corrigé au commit suivant (garde `gatedOverrunHistory` dans le noyau).

**Limites** : celles de la fiche (champs de la version actuelle de la méthode ; ligne supprimée ou de type devenu non budgétaire
hors de l'espace ; relecture à chaque ouverture, un appel par ligne, sans cache) ; les dates sont le jour local de l'événement ; un
départ « non connu » déduit ses valeurs du premier changement de chaque champ et de la ligne d'aujourd'hui (les données de l'outil
jamais changées depuis ne sont pas connues) ; quand le rejeu ne retrouve pas le dépassement présent de la ligne (historique
incomplet), l'état présent de la ligne lue fait foi et le dépassement est montré sans date ; le PDF n'est pas relu par un essai propre
à 4d (même document que le classeur, relu) ; suite d'intégration complète non rejouée en entier (rejeu ciblé ci-dessus). Cas non
écrits et mots : demandes BAO-8-D24 et BAO-8-D25. Aucune question nouvelle au propriétaire. Inscriptions au § 8 de
`docs/CONTRACTS.md` (`overrunHistory`, `BudgetOverrunEpisode`) laissées à la coordination. Rien d'intégré : pas vérifié sur le
produit assemblé de la branche d'intégration.

### 2026-11-26 — coordination, moment A de D-271 : relance 1 de l'étape 4d écrite (relecture de 4d « non conforme », réponses 19 et 20 ; tête `24cff6225`)

- Section « Étape 4d, relance 1 » : B1 (règles de la section sorties de `finance.css` vers une feuille nouvelle `budget-overruns.css`,
  l'essai d'UI-SOMBRE ignorant une feuille née après la base, vérifié dans son code) ; m1 recalé par la réponse 20 (export ligne par
  ligne, écart dit) ; m2 (auteur d'une marque retirée à la main) ; m3 (geste hors dépassement rattaché au suivant, proposition) ; m4
  (relectures bornées) ; réponse 20 (lecture ligne par ligne, sans `projectId`, aucune trace) ; D24 (libellé, passage CH-234) ; D25 (b) et
  (c) ; mutations (76) à (85). Journal de 4d corrigé par des notes (m5) ; note de la réponse 19 à D23. Annonces P-6 écrites aux fiches
  d'UC08, SD et AP (CH-234). *(Orchestrateur, moment A, D-271.)*

### 2026-11-26 — coordination, moment A de D-271 : relance 1 de 4d recalée après sa relecture de niveau 3 (« non conforme » pour B1 ; tête `3713c2015`)

- B1 : une ligne lue dont le compte ne lit pas l'historique donne un refus tracé, pas une liste vide. Aucune décision à blanc par
  élément n'est exposée (cherchée : `access.myPermissions`, `access.effective`, `decisionFor`, onglet d'historique d'un élément,
  `checkServiceWrite`) ; choix 2 de la coordination : l'aide attrape `FORBIDDEN` ligne par ligne, la ligne est montrée à l'état présent
  avec sa phrase, l'export ne casse jamais ; limite dite : un refus inscrit par ligne lue sans historique, à chaque lecture (recalé
  ensuite : au plus un par ligne et par minute, entrée suivante). Constat,
  points 2 et 6, essai (v) et mutations (82), (82b), (86) recalés. R1 : historique de l'écran vidé à tout changement de compte, d'aperçu
  ou de ligne, mutation (87) ; R2 à R6 faits. Mutations de la relance : (76) à (87), avec (82b). *(Orchestrateur, moment A, D-271.)*

### 2026-11-26 — coordination, moment A de D-271 : contre-relecture de la relance 1 de 4d (« conforme avec réserves », B1 levé ; tête `a2c4106ad`)

- R-A : « au plus un refus inscrit par ligne lue sans historique et par minute ; la première lecture en inscrit exactement un » (refus identique non réinscrit pendant 60 secondes) remplace « un refus par ligne et par lecture » aux
  points 2 et 6, à l'essai (v) (+1 puis +0) et au registre. R-B : l'avis `access_denial` ne vide plus l'historique gardé par l'écran ;
  essai « un appel par ligne, pas deux », mutation (88). Écart voulu avec la règle d'abstention de l'écran dit, avec sa raison ; bruit au
  Journal renvoyé à « équipe et droits » (D-259). *(Orchestrateur, moment A, D-271.)*

### 2026-11-26 — session BAO-8 : relance 1 de l'étape 4d (D-271, réponses 19 et 20) — livrée sur `claude/bao-8-budget-complet`, pas intégrée

**Départ** : tête de `claude/orch-sauvegarde` `6731346d5` (avance rapide de la branche, sans fusion). **Machine** : `node_modules`
(320 paquets), Electron (`node_modules/electron/dist`), `build/one`, `build/access` et `/usr/bin/bwrap` présents, préparés par le
script de l'environnement. Le clone était superficiel et la base `990da057` illisible ; récupérée par
`git fetch --deepen=2000 origin claude/orch-sauvegarde` (`git cat-file -t 990da057` → `commit`). Ni 4b ni 4c. **UC** : UC-18, UC-37,
UC-08, UC-17 en lecture ; aucun UC clos.

**Fait, point par point** (section « Étape 4d, relance 1 »)

1. **B1** — les trois règles `finance-overrun-*` sont retirées de `finance.css` (rien d'autre n'y change) et mises telles quelles dans
   la feuille nouvelle `src/renderer/features/finance/budget-overruns.css`, importée par `BudgetOverrunSection.tsx`. L'essai
   `ui-sombre-clair-identique` n'est pas touché.
2. **m1** — l'export lit l'historique ligne par ligne, sans `projectId` (point 6) ; le refus d'une ligne lue sans historique ne casse
   plus l'export. Essais (a) et (b) de la fiche écrits ; mutations (76) et (77).
3. **m2, D25 (a)** — marque retirée à la main (sans geste ni changement du payé ou du commandé) : le dépassement d'avant reprend comme
   avant ; le retrait est un geste de genre `mark_removed`, avec la date et l'auteur de son événement ; l'étape dit « disparu du … au
   … » ; texte « marque « dépassement disparu » retirée le … par … » ; export : ligne de geste « Marque retirée ». Mutation (78).
4. **m3** — un geste écrit alors qu'aucun dépassement n'est ouvert est rattaché au dépassement qui suit (`beforeOverrun`, texte
   « cause « Port » écrite le … avant le dépassement, par … ») ; s'il n'en suit aucun, il est rendu à part (`loose`, « geste sans
   dépassement », sous la ligne à l'écran, une ligne du tableau à l'export). Vaut aussi pour un geste écrit à la création et pour un
   geste écrit sous la marque sans dépassement nouveau. Mutation (79).
5. **m4** — l'historique est gardé par un magasin hors de React (`OverrunHistoryStore`, dans `BudgetOverrunSection.tsx`) : lu en
   entier à l'ouverture et à « Actualiser » ; relu pour la seule ligne qu'un avis `item` désigne ; un budget relu ne relit rien (une
   ligne nouvelle est lue seule) ; vidé puis relu à tout avis `access_*` sauf `access_denial`, à tout avis `workspace` et dès qu'une
   ligne sort du budget ; fermer la section le vide. Les relectures d'une ligne sont épinglées au compte de la lecture gardée
   (`callFor`). Mutations (80), (87), (88).
6. **Réponse 20** — `readOverrunHistory(list, lines)` et `readOverrunLine` (noyau) : `history.list({ entityId, kinds: ['item'],
   limit: 1000 })` sans `projectId`, page après page ; seul `FORBIDDEN` est attrapé, pour la ligne (entrée `null`), toute autre
   erreur remonte. Garde de l'écran (`gatedOverrunHistory`) : `no` → aucun appel ; `yes` ou `partial` → lecture. Section : la ligne
   refusée reste à l'état présent, avec « Historique de cette ligne non lu par votre compte. » sur cette ligne seule. Le bouton
   d'export demande `overrunHistory` sous `yes` ou `partial`. Mutations (81), (82), (82b), (83), (84), (86).
7. **D24, passage CH-234** — `src/core/access/catalog.ts` l. 477, texte du libellé seulement ; attente alignée dans
   `tests/integration/coord-d268-refus-projet.test.ts` (table `LABELS`). Ni méthode, ni groupe, ni règle, ni droit changés.
8. **D25 (b)** — déjà rendu par 4d (« Coût saisi », « Somme gardée », « Geste retiré », avec date et auteur ; essai existant
   « geste retiré … et coût saisi seul » rejoué vert). **D25 (c)** — l'export demandé sans `overrunHistory` écrit « L’historique des
   dépassements n’est pas dans ce fichier. » si l'aperçu des droits du compte, lu par l'API (`access.status`, `access.myPermissions`),
   est `yes` ou `partial` ; sinon la phrase du compte sans historique. Mutation (85).
9. **m5 et D23** — notes de la coordination, rien à construire ; l'essai `ui-sombre-clair-identique` est ici joué sur une base lisible.
10. **Guide 06**, sous-section « Dépassements » : lecteur par type ou par élément, phrase de la ligne, refus inscrit attendu,
    « Actualiser », marque retirée, geste avant le dépassement, phrase du fichier sans historique.

`src/backend/modules/access/service.ts`, `src/backend/modules/finance/service.ts`, `src/core/contracts/api/finance.ts`, `.github/`,
`docs/DECISIONS.md`, `docs/STATUS.md`, le registre et `docs/CONTRACTS.md` ne sont pas touchés. Aucun rôle ni droit changé, aucun
filtre d'accès nouveau, aucune méthode d'API nouvelle, aucune dépendance nouvelle.

**Fichiers** : nouveau — `src/renderer/features/finance/budget-overruns.css` ; modifiés — `src/core/finance/budget-overruns.ts`,
`src/core/finance/budget-export.ts`, `src/backend/modules/finance/budget-export.ts`,
`src/renderer/features/finance/BudgetOverrunSection.tsx`, `src/renderer/features/finance/BudgetExportButton.tsx`,
`tests/unit/bao8-espace-depassements.test.ts`, `tests/unit-web/bao8-espace-depassements-ecran.test.ts`,
`tests/unit-web/bao8-export-ecran.test.ts`, `tests/integration/bao8-espace-depassements-droits.test.ts`,
`tests/e2e/bao8-espace-depassements.spec.ts`, cette fiche. **Part partagée** : `finance.css` (retrait des trois règles de 4d, rien
d'autre) ; `docs/guide/06-risques-budget.md` (sous-section « Dépassements »). **Passage CH-234** : `src/core/access/catalog.ts`
(une ligne) et `tests/integration/coord-d268-refus-projet.test.ts` (une ligne).

**Commandes et résultats réels**

- Rouges d'abord (sorties gardées dans le dossier de travail de la session) :
  `npx vitest run tests/unit-web/ui-sombre-clair-identique.test.ts tests/unit-web/ui-sombre-couleurs.test.ts`, base lisible, avant le
  point 1 : « Tests 1 failed | 377 passed (378) » (six déclarations « ajoutée » de `finance.css`) ;
  `tests/unit/bao8-espace-depassements.test.ts` avant le code : « 15 failed | 33 passed (48) » ; dans une copie à part de l'ancien
  code (`git worktree` sur `0f63455e7`, essais nouveaux copiés) : `tests/integration/bao8-espace-depassements-droits.test.ts`
  « 12 failed | 3 passed (15) », `tests/unit-web/bao8-espace-depassements-ecran.test.ts` « 12 failed | 11 passed (23) ».
  À dire : l'essai (86) du noyau était vert avant le code (une erreur remontait déjà) ; il garde la mutation (86). Le serveur et le
  bouton d'export ont été écrits avant leurs essais ; le rouge de ces essais vient de la copie de l'ancien code.
- Verts : `ui-sombre-clair-identique` et `ui-sombre-couleurs` « Test Files 2 passed », « Tests 380 passed (380) » (base `990da057`
  lisible) ; unitaire « 48 passed (48) » ; écran « 23 passed (23) » ; `bao8-export-ecran` « 6 passed (6) » ; droits « 15 passed
  (15) » ; `coord-d268-refus-projet` « 6 passed (6) ».
- Essai des droits, cas par cas (API réelle, équipe) : (i) lecteur par type et (ii) lecteur par élément : aperçu `partial`, un seul
  appel, pour leur ligne, sans `projectId` ; les deux dépassements de « Licences » avec leurs auteurs ; rien des frais ; zéro refus
  inscrit ; export forcé : même contenu, `history.list` appelé pour cette seule ligne (appels du serveur relevés par l'essai) ;
  (iii) ligne non lue : aucun appel pour elle, à l'écran comme à l'export ; `history.list({ entityId })` demandé directement : liste
  vide, sans trace ; (iv) compte sans historique : aperçu `no`, zéro appel, zéro refus ; export forcé : fichier écrit, deux lignes à
  l'état présent avec la phrase de ligne, **+2** refus inscrits (un par ligne lue), puis **+0** à l'export suivant ; jamais un geste
  passé ; (v) compte qui lit « Licences » sans son historique et l'historique des frais : « Licences » à l'état présent avec sa
  phrase, « Frais » lu ; **+1** refus à la première lecture, **+0** à la relecture de l'écran puis à l'export ; export d'abord : il
  ne casse pas, **+1**, puis **+0** ; (vii) compte qui lit tout : événements égaux avec et sans `projectId`, ligne par ligne.
  Constat réel à dire : un rôle qui lit un type « par nature » lit l'historique de ses objets (aperçu `partial`, rien de refusé) ;
  la ligne « lue sans historique » de l'essai est faite avec `items.list` et `items.get` accordés par type.
- Mutations (76) à (88), chacune dans une copie jetée (`git worktree`), essais de droits, unitaires ou d'écran : **14 formes, toutes
  tuées** — (76) 6 essais rouges ; (77) 3 ; (78) 2 ; (79) 5 ; (80) 2 ; (81) 7 ; (82) 4 ; (82b) 1 ; (83) 1 ; (84) 6 ; (85) 3 ; (86) 2 ;
  (87) 2 ; (88) 1. (83) est jouée dans la copie de l'essai (le lecteur d'essai relit la ligne refusée sous le compte administrateur) :
  l'essai (v) rougit.
- Rejeux : intégration ciblée (`bao8-*`, `acces-fuites-listes`, `acces-fuites-balayage-complet`, `coord-d268*`, `bao-16-*`, avec
  `tests/unit/bao8-classeur-egalite` et `tests/unit/bao-16*`) « Test Files 36 passed (36) », « Tests 366 passed (366) » ;
  `npx vitest run tests/unit tests/unit-web` « Test Files 1052 passed | 2 skipped (1054) », « Tests 13149 passed | 49 skipped
  (13198) ».
- e2e, après `node scripts/build.mjs` (code de sortie 0) :
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-espace-depassements.spec.ts` « 1 passed (6.4s) » (parcours
  de la réponse 14, « Actualiser », export, compte sans historique) ; les quatre autres fichiers e2e `bao8-*` « 5 passed (25.6s) ».
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « Verdict : aucun chevauchement trouvé ».

**Limites**

- Au plus un refus inscrit par ligne lue sans historique et par minute (limite de la fiche, mesurée : +1 puis +0).
- m4 : une ligne n'est relue que sur un avis de genre `item` qui la désigne ; un changement qui n'émettrait pas cet avis n'est vu
  qu'à « Actualiser » ou à la réouverture. Le nombre d'appels est essayé sur le magasin, avec un faux serveur ; le branchement React
  (abonnement à `data.changed`) n'est exercé que par l'e2e.
- Aucun e2e nouveau pour le lecteur par type ou par élément, ni pour le changement de compte section ouverte (essais de droits et
  d'écran seulement).
- Le PDF n'est pas relu par un essai propre (même document que le classeur). Suite d'intégration complète non rejouée en entier.
- Rien d'intégré : pas vérifié sur le produit assemblé de la branche d'intégration.

**Demandes au coordinateur** : BAO-8-D26 (plus haut). **Questions au propriétaire** : aucune nouvelle.

### 2026-11-26 — coordination, moment A de D-271 : reprise de 4b, de 4c et de la seconde moitié du portefeuille (tête `77a8e639d`)

- Sections de reprise écrites après leurs sections d'origine, sans les effacer : seconde moitié du portefeuille (sorte d'alerte au
  contrat `paidOverrunKind`, marque des deux sortes proposée, question 23 ; CH-171 gardé par prudence, la fuite étant déjà fermée par le
  calcul sur les éléments lus ; CH-235 et CH-236 nouveaux), 4b (budget complet = coûts finaux estimés + ressources, alerte réservée au
  droit des taux ; D24 non rouvert ; aucun passage nouveau), 4c (coupée en 4c-1, 4c-2, 4c-3 ; ce qui se fait avant et après la date de
  paiement de BAO-10 ; CH-177 et CH-178 recalés) ; tableau « Ordre et lancements en parallèle ». Annonces P-6 écrites aux journaux de
  BAO-7 (CH-169), IA-REF (CH-178), BAO-10 (forme des sources datées), et aux fiches d'AP (CH-178), d'UC08 et de SEC (CH-171). *(Orchestrateur, moment A, D-271.)*
- Recalage du même jour sur `7432db641` (relance 1 de 4d intégrée, relue au niveau 3 « conforme avec réserves », aucune fuite ;
  `integ-g64` fusionnée dans `moment-a-bao8-4bc`, branche de documents seuls ; conflit du journal réglé en gardant les deux entrées) :
  réserves m1 (essai du magasin : la relecture d'une ligne part avec le compte de la lecture gardée ; mutation (b7) « appel non
  épinglé ») et m2 (commentaire du contrat au-dessus de `finance.exportBudget`, texte seul ; réponse à BAO-8-D26 (e)) ajoutées à 4b ;
  guide 06 recalé (l. 289 et l. 253) ; lancements en parallèle inchangés. *(Orchestrateur, moment A, D-271.)*
- Relecture de niveau 3 de la reprise (« conforme avec réserves », aucune fuite ; tête `80dc92e2b`, avance rapide, réponse 21 du
  propriétaire comprise) : R1 (`portfolio-bench.test.ts` dans CH-236, `oracleBudget` seulement, sorte tirée du `kind` des alertes de
  `computeBudget` ; SEC-2a parmi les titulaires) ; R2 (choix de la coordination : contrat `finance.ts` de 4b et de 4c, et commentaire
  m2, écrits par la coordination avant les lancements ; ni 4b ni 4c ne le modifient) ; R3 (une facture sans date de paiement n'entre
  dans aucun payé par année et n'ajoute rien au commandé par année ; exemple d'origine repris ; mutation (c9)) ; R4 (`index.ts`
  attribué à 4c-1 ; CH-178 élargi à `classes.ts` l. 52-86 ; limite de 4c-1 seule ; arrêt sur un essai non attribué) ; R5 (textes
  exacts de l'alerte et de l'explication, tueur de (b6), essai d'écran nommé, `complete` sans prévu : proposition, mutation (b8)) ;
  R6 (question 23 dite répondue ; liste « Contrats » recalée ; « Conditionné à CH-171 » retiré au registre). Lancements en parallèle :
  4b, 4c-1 et la seconde moitié du portefeuille n'ont plus aucun fichier commun. Annonces P-6 écrites : SEC (CH-236), IA-REF et AP
  (CH-178 élargi). *(Orchestrateur, moment A, D-271.)*

### 2026-11-26 — session BAO-8 : sous-étape 4b (reprise D-271) — budget complet et alerte réservée au droit des taux, m1 — livrée sur `claude/bao-8-budget-complet`, pas intégrée

**Départ** : tête de `claude/scr-integration` `b5f8164bd` (déjà dans la copie ; la branche distante `claude/bao-8-budget-complet`
était en retard, premier push en avance rapide, sans fusion). **Machine** : `node_modules` (320 paquets), Electron
(`node_modules/electron/dist`), `build/one`, `build/access` et `/usr/bin/bwrap` présents, préparés par le script de l'environnement.
Le clone était superficiel et la base `990da057` illisible ; récupérée par `git fetch --deepen=2000 origin claude/scr-integration`
(`git cat-file -t 990da057` → `commit`). Ni 4c, ni le portefeuille. **UC** : UC-18 ; aucun UC clos. **Contrat** : `finance.ts` non
modifié ; vérifié en place : `BudgetOutlookResources.alerts`, le commentaire de `complete` (calculé dès l'état `shown`, même sans
prévu) et le commentaire m2 au-dessus de `finance.exportBudget` (« … si l'aperçu … est « oui » ou « selon l'élément » (`yes` ou
`partial`), jamais à « non » »).

**Fait, point par point** (section « Sous-étape 4b (reprise D-271, moment A, ORCH) »)

1. **m1 (en premier)** — essai nouveau du magasin dans `tests/unit-web/bao8-espace-depassements-ecran.test.ts`, bloc « 4d, relance 1 —
   relectures bornées… », titre « (m1 de 4b) … » : Marie (aperçu « oui ») ouvre la section, trois lignes lues ; le poste passe à Paul
   (aperçu « oui ») ; l'avis `item` de `id-LB-3` arrive avant l'avis de compte → un seul appel `{ account: 'marie', id: 'id-LB-3' }`,
   refusé par le poste d'essai ; l'historique gardé de LB-3 est le même objet qu'avant ; l'aperçu n'est pas redemandé ; puis l'avis
   `access_account` : tout est vidé, trois appels `paul`, aucune erreur à la fin. `BudgetOverrunSection.tsx` n'est pas modifié.
   Vert sur le code d'aujourd'hui (24 essais du fichier). Entre les deux avis, le magasin garde une erreur : limite, demande D27 (d).
2. **m2** — non fait par 4b (écrit par la coordination, `7c8e67df`) ; vérifié en place seulement.
3. **`complete`** — `resourcesOutlook` : `complete` = `forecast` (somme des coûts finaux estimés des lignes comptées,
   `outlook.totals.forecast`) + coût prévu des ressources, à l'état `shown`, même quand aucun type ne suit le prévu (choix fixé au
   contrat) ; `null` dans tout autre état. `withResourcesOutlook` passe `summary.outlook.totals.forecast` et `summary.envelope`
   (aucune lecture nouvelle) ; sa signature ne change pas, donc ni `finance/index.ts` ni `access/service.ts`.
4. **Alerte** — « Budget complet au-delà de l’enveloppe : le budget complet (19 000 €) dépasse « Enveloppe » (18 000 €) de 1 000 €. »,
   `level: 'warning'`, sans `kind` ni `itemId`, dans `outlook.resources.alerts` : liste présente (vide sans dépassement) à l'état
   `shown` ; champ **absent** dans les cinq autres états ; égal : aucune ; enveloppe vide ou méthode sans enveloppe : aucune.
   `summary.alerts` et `outlook.alerts` ne sont jamais touchés.
5. **Explication `budget_complete`** — texte exact de la fiche (« Somme des coûts finaux estimés des lignes + coût prévu des
   ressources : … ») ; la phrase « Règle proposée en attendant la décision du propriétaire. » et la phrase « non calculé » ont disparu.
6. **Écran** — `BudgetOutlookResources.tsx` : liste `data-finance="cout-ressources-alertes"` sous les chiffres, seulement à l'état
   « montré » et s'il y a une alerte (`resourcesAlerts` : une liste reçue dans un autre état n'est jamais rendue). Ni `BudgetTab.tsx`
   ni `BudgetOutlookSection.tsx` ne lisent `resources.alerts`.
7. **Export** — `src/core/finance/budget-export.ts`, bloc « Coût des ressources » seulement : une rangée « Alerte du budget complet »
   par alerte, après « Budget complet (lignes + ressources) » ; le bloc « Alertes » est inchangé.
8. **Guide 06** — section « Coût des ressources au budget » : budget complet sur les coûts finaux estimés, alerte, qui la lit, où
   elle n'est pas ; mention « pas encore intégré ».

**Fichiers** : `src/core/finance/budget-outlook.ts` (`ResourcesOutlookInput`, `resourcesOutlook`, `withResourcesOutlook`, rien
d'autre), `src/core/finance/budget-export.ts` (2 lignes dans le bloc « Coût des ressources »),
`src/renderer/features/finance/BudgetOutlookResources.tsx`, `tests/unit/bao8-ressources.test.ts`,
`tests/unit-web/bao8-ressources-ecran.test.ts`, `tests/unit-web/bao8-espace-depassements-ecran.test.ts` (un essai),
`tests/integration/bao8-ressources.test.ts`, `tests/e2e/bao8-ressources.spec.ts`, `docs/guide/06-risques-budget.md` (la section
attribuée), cette fiche. Non touchés : contrat `finance.ts`, `access/service.ts`, `finance/index.ts`, `catalog.ts`,
`BudgetOverrunSection.tsx`, `BudgetTab.tsx`, `bao8-classeur-egalite` (rejoué, vert, sans changement), `.github/`, `DECISIONS`,
`STATUS`, registre, `CONTRACTS`. Aucune dépendance nouvelle. Commits : `d0a4f8a41` (m1), `a06e3416d` (calcul, export, écran, essais
unitaires et d'écran), `c9ebf4039` (intégration), `c522042b7` (guide, e2e), puis ce journal ; un push après chaque partie.

**Essais rouges d'abord** (sorties gardées dans le dossier de travail de la session, hors dépôt ; décomptes recopiés ici)

- `npx vitest run tests/unit/bao8-ressources.test.ts`, avant le code : `Tests 14 failed | 13 passed (27)` (dont les sept essais
  nouveaux du bloc « 4b », l'explication exacte, « aucun type ne suit le prévu », le bloc d'export). L'essai « `hidden`, `no_rate`,
  `no_load`, `not_configured`, `unavailable` : ni montant ni alerte » était vert dès le départ (il garde un comportement à conserver ;
  sa preuve est la mutation (b3)).
- `npx vitest run tests/unit-web/bao8-ressources-ecran.test.ts`, calcul écrit mais écran pas encore : `Tests 1 failed | 9 passed (10)`
  (l'alerte n'est pas rendue).
- `npx vitest run tests/integration/bao8-ressources.test.ts`, écrit après le code puis **rejoué sur le code d'avant 4b** (les trois
  fichiers source remis à `d0a4f8a41` le temps de la commande, puis rétablis) : `Tests 5 failed | 17 passed (22)`.
- e2e : application reconstruite sur le code d'avant 4b, `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/bao8-ressources.spec.ts` : `1 failed` (`expect(locator).toHaveCount(expected)` : attendu 1, reçu 0, sur
  `[data-finance="cout-ressources-alertes"] li`).
- m1 : vert d'emblée, comme la fiche le prévoit ; sa preuve est la mutation (b7).

**Essais verts** (commandes réellement lancées, un seul vitest à la fois)

- `npx vitest run tests/unit/bao8- tests/unit-web/bao8- tests/integration/bao8- tests/unit-web/ui-sombre-clair-identique.test.ts` :
  `Test Files 22 passed (22)`, `Tests 503 passed (503)` — dont `bao8-ressources` unitaire 27, écran 10, intégration 22,
  `bao8-espace-depassements-ecran` 24, `bao8-classeur-egalite`, `bao8-mots-outil`, et `ui-sombre-clair-identique` (**vert**, base
  `990da057` lisible).
- `npx vitest run tests/integration/acces-fuites-balayage-complet.test.ts tests/integration/acces-fuites-listes.test.ts
  tests/integration/coord-d268-relance4-budget.test.ts tests/unit/bao8-mots-outil.test.ts` (les essais hors `bao8-` qui lisent le coût
  des ressources) : `Test Files 4 passed (4)`, `Tests 29 passed (29)`.
- `node scripts/build.mjs` (code 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-ressources.spec.ts` :
  `1 passed`.
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « Verdict : aucun chevauchement trouvé ».

**Ce que l'essai de non-fuite prouve** (`tests/integration/bao8-ressources.test.ts`, bloc « sous-étape 4b », vrai serveur) : le même
projet (enveloppe 18 000 € ; coûts finaux estimés 9 000 + 6 000 = 15 000 €, total prévu 12 000 €) lu trois fois — sans taux ; taux
210 et 105 €/j (2 100 €, budget complet 17 100 €) ; taux 355 et 305 €/j (4 060 €, budget complet 19 060 €). Pour l'observateur (lit
`resources.project`, pas les taux), le responsable limité au projet (pas de droit des taux sur l'espace) et un compte sans
`resources.project` : les trois réponses de `finance.budget` égales (`toEqual`), les trois classeurs égaux hors pied de production,
aucun `access.denied` de plus, aucun des nombres 19 060, 17 100, 4 060, 2 100, 2 840, 1 680, 1 220, 1 060 ni « Budget complet
au-delà » ni « Alerte du budget complet » dans la réponse ou le classeur ; les trois comptes reçoivent le même `outlook.resources`.
Pour l'administrateur et le responsable de projet de l'espace : `no_rate` sans `alerts`, puis 17 100 € et liste vide, puis 19 060 €
et l'alerte exacte, lue aussi dans le classeur. Pour tous : `summary.alerts`, `outlook.alerts` et tout le résumé hors
`outlook.resources` égaux dans les trois lectures. Tableau de bord (export), point d'avancement (cliché, totaux, écarts) et rangée
du portefeuille : égaux dans les trois lectures, même pour l'administrateur. Lecteur partiel avec le droit des taux (lit « Matériel »
et « Serveurs ») : 6 000 + 2 840 = 8 840 €, aucune alerte à 18 000 € (le projet entier dépasserait), alerte « (8 840 €) … de 840 € »
à 8 000 € ; `outlook.resources` égal à celui d'un projet qui n'aurait que ces éléments. Mode individuel : l'exemple de la fiche,
15 000 + 4 000 = 19 000 €, alerte exacte.

**Mutations** (chacune appliquée seule, `npx vitest run` sur les trois fichiers `bao8-ressources`, fichier rétabli ; 59 essais)

| Mutation | Résultat |
|---|---|
| (b1) `complete` sur le total prévu | tuée : 11 échecs (unitaire, intégration) |
| (b2) alerte recopiée dans `outlook.alerts` | tuée : 4 échecs (unitaire, intégration) |
| (b2) alerte recopiée dans `summary.alerts` | tuée : 4 échecs (unitaire, intégration) |
| (b3) alerte calculée hors de l'état `shown` | tuée : 3 échecs (unitaire, intégration) |
| (b3 bis) `alerts: []` présent hors de l'état `shown` | tuée : 3 échecs (unitaire, intégration) |
| (b4) `alerts` présent seulement s'il y a un dépassement | tuée : 7 échecs (unitaire, intégration) |
| (b5) budget complet d'un lecteur partiel sur toutes les lignes (mutation posée dans `access/service.ts` le temps de l'essai, fichier rétabli, non modifié) | tuée : 2 échecs (intégration) |
| (b6) mot ancien « engagé » dans le texte de l'alerte | tuée : 7 échecs (égalité exacte unitaire ; écran ; intégration) |
| (b7) appel non épinglé, `read.account` → `undefined` (`BudgetOverrunSection.tsx` l. 222, fichier rétabli) | tuée : l'essai m1 rougit (`account: undefined` au lieu de `'marie'`) |
| (b7) appel au compte courant du poste (aperçu relu) | tuée : l'essai m1 rougit (`account: 'paul'`), et l'essai (80) |
| (b8) `complete` remis à `null` quand aucun type ne suit le prévu | tuée : 1 échec (unitaire) |
| (b9, ajoutée) `>` → `>=` (alerte à égalité) | tuée : 2 échecs (unitaire, écran) |
| (b10, ajoutée) l'écran rend une liste d'alertes hors de l'état « montré » | tuée : 1 échec (écran) |
| (b11, ajoutée) l'export recopie l'alerte au bloc « Alertes » | tuée : 1 échec (unitaire) |
| (b12, ajoutée) enveloppe non transmise | tuée : 8 échecs |

**Limites**

- Pas intégré, pas vérifié sur le produit assemblé ; pas de relecture indépendante de niveau 3 (à la coordination).
- L'essai e2e ne joue qu'un compte sans le droit des taux (rôle de lecture `projects`, `items`, `finance`) ; les autres profils sans
  droit sont joués en intégration.
- Le tableau de bord, le point d'avancement et le portefeuille sont comparés sous le compte administrateur seulement (le compte qui
  aurait le plus à y voir) ; ils ne lisent pas `outlook.resources` (le gestionnaire ne l'ajoute que pour `finance.budget` et
  `finance.exportBudget`), ce que l'essai « budget lu au sein d'une autre opération » garde déjà.
- `bao8-mots-outil` reste vert sans rien prouver pour 4b (il ne lit pas les textes des ressources, comme le dit la fiche) : la preuve
  des mots est l'égalité exacte des deux textes.
- L'export PDF du bloc n'est pas essayé à part : le PDF et le classeur partent du même document (`budgetExportDocument`), essayé.
- m1 : entre l'avis de la ligne et l'avis de compte, le magasin garde une erreur (demande D27 (d)) ; rien n'est changé.
- Les sorties rouges et vertes complètes ne sont pas dans le dépôt (dossier de travail de la session) ; les décomptes ci-dessus en
  sont recopiés.

**Demandes** : BAO-8-D27 (commentaire périmé de `access/service.ts` ; mots de la rangée d'export et de la pastille ; type du noyau
`ResourcesOutlookInput` ; état de l'écran entre deux avis ; phrases réécrites du guide). **Questions au propriétaire** : aucune
nouvelle (la règle est décidée : D-269, D-270 ; les mots viennent de la fiche).

### 2026-11-26 — session BAO-8, sous-étape 4c-1 (D-269, D-270, D-271) : calcul et configuration des années, livrés sur `claude/bao-8-annees`, pas intégrés

Départ : tête `b5f8164bd` de `claude/scr-integration` (contrat de 4c écrit par la coordination, `7c8e67df`, **non modifié**). Machine :
`node_modules`, Electron (`node_modules/electron/dist/electron`), `build/one`, `build/access` présents ; Bubblewrap 0.9.0. **UC** : UC-18
(rien de clos). Aucun rôle ni droit changé, contrôle d'accès non touché, aucune dépendance nouvelle, aucune donnée gardée nouvelle.

- **Fait** :
  - `src/core/finance/budget-years.ts` (**nouveau**, calcul pur) : années de la ligne (`lineSpan`, `budgetLineSpan` : date de la ligne
    → fin ; sans fin, ou fin avant le début, une seule année ; année lue sur la chaîne, jamais par `Date`) ; lecture de la répartition
    « année : montant » (`readPlannedSplit` : illisible pour année non numérique, montant négatif ou mal écrit, année hors de la ligne,
    année répétée) ; prévu par année et « Non réparti » (`plannedByYear` : jamais négatif, jamais partagé à parts égales, écart dit
    `plannedSplitExcess` quand la répartition dépasse le prévu ; centimes exacts) ; payé et commandé par année (`realByYear` : commande à
    l'année de sa `date`, facture au payé de l'année de sa `paidDate` même hors de la ligne, facture sans date de paiement nulle part,
    reste non daté dans l'année d'une ligne d'une seule année sinon en « année non connue », pièces datées supérieures : écart
    `datedOverLine`, reste 0) ; `lineYearsOutlook` (les huit champs 4c de `BudgetLine`, prêt pour 4c-2) ; `plannedSplitEntries` (entrées
    lisibles, pour l'IA).
  - `src/core/finance/config.ts` (partagé, ajout) : clés `endDateField` et `plannedSplitField` au schéma ; contrôles « Fin de la ligne »
    (champ `date`) et « Répartition prévue » (champ `text`).
  - `src/core/finance/recommended.ts` (partagé, ajout) : champs « Fin de la ligne » (`fin_ligne`, `date`) et « Répartition prévue »
    (`repartition_prevue`, `text`) du type `ligne_budgetaire`, désignés dans `recommendedFinanceBlock`.
  - `src/core/finance/index.ts` (R4) : une ligne, `export * from './budget-years';`.
  - **CH-178** (`src/backend/modules/providers/contexts/classes.ts`, `amountFields` et `classValuesOf` seulement) : la répartition part
    avec la classe « montants », une valeur par entrée lisible (« Répartition prévue 2026 » : « 8000 € ») ; liste illisible ou champ non
    désigné : rien. Annonce P-6 : passage annoncé par la coordination aux journaux d'IA-REF et à la fiche d'AP (moment A) ; rien d'autre
    dans ce fichier.
  - **CH-177** (`src/renderer/features/studio/ModulesEditor.tsx`) : deux `FieldSelect` « Fin de la ligne » (champs `date`, « (une seule
    année) ») et « Répartition prévue » (champs `text`, « (aucune) ») après « Coût final estimé saisi ».
  - Essais : `tests/unit/bao8-annees.test.ts` (42 essais, valeurs à la main, fuseau forcé à UTC−3) et
    `tests/unit-web/bao8-annees-studio.test.ts` (3 essais, Studio).
- **Commandes et résultats réels** :
  - rouge d'abord : `npx vitest run tests/unit/bao8-annees.test.ts` avant `budget-years.ts` → « Test Files 1 failed », `lineSpan` absent ;
    Studio, `ModulesEditor.tsx` remis à la tête → « Tests 3 failed (3) » ; puis verts : 42 sur 42 et 3 sur 3.
  - mutations (chacune sur le fichier, essai rejoué, fichier rétabli et comparé à sa copie) : **toutes tuées** — c1 (prévu à parts
    égales) 1 échec ; c2 (facture à sa date de facture) 6 ; c3 (facture sans date de paiement comptée payée, en « année non connue »)
    1 ; c4 (réel d'une ligne d'une seule année en « année non connue ») 2 ; c5 (année par `new Date(…).getFullYear()`) 2 ; c6
    (« Non réparti » négatif) 2 ; c7 (répartition classée « textes longs ») 3 et c7b (répartition non envoyée) 3 ; c8 (facturé compté
    payé à sa date) 3 ; c9 (facture sans date de paiement ajoutée au commandé de son année) 2.
  - essais qui lisent la méthode d'exemple, le Studio, les classes IA et le module Finance (inventaires de la relance 1 de 4a compris,
    hors e2e) : 87 fichiers, 1 293 réussis, 4 sautés, 0 échec ; puis 140 autres fichiers (`example-methods`, `withRecommended*`,
    `finance`, mots de la méthode) : 139 réussis, 1 sauté, 2 088 essais réussis, 2 « expected fail », 35 sautés, 0 échec ; unit-web
    Studio et outil de 4a : 3 fichiers, 39 réussis. Essais qui lisent les fiches de chantier (`docs/chantiers`), sur cette fiche à jour : 37 fichiers,
    856 réussis, 1 sauté, 0 échec. **Aucun essai non attribué n'a rougi** avec les deux champs nouveaux : aucune demande.
  - `npm run typecheck` : 0 ; `npm run lint:boundaries` : « conformes » ; `node scripts/controle/check-overlaps.mjs --statique
    --chantier BAO-8` : « aucun chevauchement trouvé ».
  - e2e : aucun lancé (aucun écran du budget changé ; e2e des années prévus en 4c-2).
- **Limites (4c-1 seule, R4)** : « Fin de la ligne » et « Répartition prévue » se désignent au Studio et se saisissent sur la ligne
  mais **n'ont aucun effet sur le budget** (ni rangée, ni montant, ni alerte) tant que 4c-2 n'est pas intégrée ; l'explication
  « Ventilation par année » dit encore « une dépense sur deux ans se saisit en deux lignes » (`budget-outlook.ts`) ; la répartition
  part déjà à l'IA avec la classe « montants » (CH-178). Aucune pièce datée n'arrive au budget (CH-179, 4c-3). L'essai d'équipe (un
  compte qui ne lit pas la ligne ne reçoit rien de ses années) est celui de 4c-2. Suite vitest complète non lancée.
- **Questions** : 24 (écriture des montants de la répartition) et 25 (ligne d'une seule année ou sans date), propositions appliquées
  dans le seul calcul pur. **Demandes** : aucune. *(Session BAO-8, 4c-1.)*

### 2026-11-26 — session BAO-8, seconde moitié du portefeuille (D-271, réponse 21) : livrée sur `claude/bao-8-portefeuille`, pas intégrée

**Liste CH-236, écrite avant de modifier ces essais.** Rejeu de tous les essais qui nomment le portefeuille (162 fichiers de
`tests/unit`, `tests/unit-web`, `tests/integration`), après les passages CH-172, CH-180, CH-171 et CH-169 : 2 essais rouges, tous
deux à cause de la seule forme d'un `toEqual` (le champ nouveau `paidOverrunKind: null`), 1 808 verts. *(Session BAO-8, seconde moitié du portefeuille.)*

- `tests/integration/portfolio-bench.test.ts` (EC-19, COORD), essai « computeProjectRow identique à la composition des modules » :
  l'oracle `oracleBudget` rend un `PortfolioBudget` sans le champ. Modification prévue, celle de la fiche et elle seule : dans
  `oracleBudget`, `paidOverrunKind` tiré du `kind` des alertes de `computeBudget` (`b.alerts`). *(Session BAO-8, seconde moitié du portefeuille.)*
- `tests/integration/coord-d268-relance3-portefeuille.test.ts` (COORD), essai « lecteur de « Licences » seule : budget 2 000 / 500 /
  100, `overrun` faux, aucune alerte ; export « Non » » (l. 195) : l'objet attendu n'a pas le champ. Modification prévue :
  `paidOverrunKind: null` ajouté à cet objet attendu, rien d'autre. *(Session BAO-8, seconde moitié du portefeuille.)*
- Restés verts, **non modifiés** : `tests/unit/portfolio.test.ts`, `tests/integration/portfolio.test.ts`,
  `tests/unit-web/ux-portefeuille-priorites.test.ts`, `tests/integration/sec2a-portefeuille-totaux.test.ts`,
  `tests/unit/bao-16-portefeuille-document.test.ts` (BAO-16 : aucune demande à faire). *(Session BAO-8, seconde moitié du portefeuille.)*

**Compte rendu de fin.** Départ : `b5f8164bd` (tête de `claude/scr-integration`). Commits : `d52b300` (passages, essais nouveaux,
guide, liste CH-236), `715981e` (CH-236, e2e), puis ce journal. Rien n'est intégré ni vérifié sur le produit assemblé par la
coordination : tout ce qui suit est vérifié **sur cette branche**, sous Linux. *(Session BAO-8, seconde moitié du portefeuille.)*

- **UC** : UC-21 (indicateurs du portefeuille) ; UC-18 en raccord (même aide que le budget, aucun second calcul). *(Session BAO-8, seconde moitié du portefeuille.)*
- **Machine** : `node_modules` (320 entrées), Electron (`node_modules/electron/dist`), `build/one` (`linux-x64`, `win32-x64`),
  `build/access` (`project-os-access.jar`, `jackcess-5.0.3.jar`) et Bubblewrap (`/usr/bin/bwrap`) présents au départ, préparés par le
  script de l'environnement. `tests/unit-web/ui-sombre-clair-identique.test.ts` n'est pas touché (aucune feuille de style modifiée). *(Session BAO-8, seconde moitié du portefeuille.)*
- **Décision appliquée (confirmée)** : D-271, réponse 21, « Les deux » — les deux sortes portent une marque ; un dépassement déjà vu
  ou expliqué n'en porte pas. **Choix de la coordination appliqué tel quel** : CH-171 (lecteur partiel sans marque). *(Session BAO-8, seconde moitié du portefeuille.)*
- **Fait, point par point** : *(Session BAO-8, seconde moitié du portefeuille.)*
  - **CH-172, contrat** — `src/core/contracts/api/portfolio.ts` : `PortfolioBudget.paidOverrunKind?: 'paid_overrun' |
    'paid_overrun_optional' | null`, avec son commentaire ; rien d'autre. *(Session BAO-8, seconde moitié du portefeuille.)*
  - **CH-180, calcul** — `src/core/portfolio/indicators.ts`, `budgetIndicator` : `paidOverrunKind` lu sur le `kind` des
    `BudgetLineLite.paidOverrun` (obligatoire l'emporte, `null` sans alerte, champ toujours présent) ; `overrun`, les totaux et
    l'ordre des alertes ne changent pas. *(Session BAO-8, seconde moitié du portefeuille.)*
  - **CH-171, filtre** — `src/backend/modules/access/service.ts`, la seule ligne permise : `paidOverrunKind: null` à côté de
    `alerts: []`, pour un compte qui ne lit pas tous les éléments du projet. Aucun rôle, aucun droit, aucune autre ligne. *(Session BAO-8, seconde moitié du portefeuille.)*
  - **CH-169, écran** — `src/renderer/features/portfolio/IndicatorsPanel.tsx` : marque `portfolio-flag portfolio-flag-warning`
    après « Dépassement », mots de `paidOverrunAlertLabel` (« Dépassement à expliquer », « Dépassement du commandé ») ; libellé lu
    complété (« …, dépassement à expliquer — ouvrir le budget du projet … », le mot de la marque en minuscules : lecture de la
    session). **Écart à la borne, annoncé** : une ligne d'import ajoutée en tête du fichier (`paidOverrunAlertLabel` de
    `core/finance/budget-export`), hors des l. 245-259 — demande BAO-8-PF1. Aucune feuille de style touchée. *(Session BAO-8, seconde moitié du portefeuille.)*
  - **CH-235, guide** — `docs/guide/07-portefeuille.md`, section « Indicateurs » : un paragraphe (les deux sortes, les mots, la
    plus forte, le filtre inchangé, le lecteur partiel), suivi de « Pas encore intégré ni vérifié sur le produit assemblé ; Windows
    non vérifié. ». *(Session BAO-8, seconde moitié du portefeuille.)*
  - **CH-236** — les deux modifications de la liste ci-dessus, et elles seules : `oracleBudget` de
    `tests/integration/portfolio-bench.test.ts` (sorte lue sur le `kind` de `b.alerts`) ; l'objet attendu de
    `tests/integration/coord-d268-relance3-portefeuille.test.ts` l. 195. *(Session BAO-8, seconde moitié du portefeuille.)*
  - **Essais nouveaux** : `tests/integration/bao8-portefeuille-marque.test.ts` (13 essais, API réelle),
    `tests/unit-web/bao8-portefeuille-marque.test.ts` (7 essais, rendu de l'écran), `tests/e2e/bao8-portefeuille-marque.spec.ts`
    (1 parcours ; ajout de la session, la fiche ne le demandait pas ; chemin `tests/e2e/bao8-*.spec.ts` attribué à BAO-8). *(Session BAO-8, seconde moitié du portefeuille.)*
- **Rouge d'abord** (avant tout code ; `npx vitest run` des deux fichiers nouveaux) : `Test Files 2 failed (2)`, `Tests 18 failed |
  2 passed (20)` — intégration : 13 rouges sur 13 (« expected undefined to be 'paid_overrun_optional' », « … to be null », objet
  attendu avec `paidOverrunKind: null` absent) ; écran : 5 rouges sur 7 (marque absente) ; les 2 verts d'emblée sont l'essai des
  mots de `paidOverrunAlertLabel` et celui du filtre « Dépassement de budget » (comportements déjà en place, gardés). Un essai
  d'écran était rouge aussi pour une raison d'essai (espaces de `formatAmount` dans le libellé attendu) : attente corrigée avec
  `formatAmount`, rien d'autre. *(Session BAO-8, seconde moitié du portefeuille.)*
- **Vert ensuite** : les deux fichiers nouveaux, `Tests 20 passed (20)`. Rejeu final des 162 fichiers qui nomment le portefeuille
  (`tests/unit`, `tests/unit-web`, `tests/integration`) : `Test Files 161 passed | 1 skipped (162)`, `Tests 1810 passed | 1 expected
  fail | 8 skipped (1819)` (sautés et échec attendu : déjà là avant cette partie, non touchés). La suite entière (1 990 fichiers
  d'essai) n'a **pas** été rejouée. *(Session BAO-8, seconde moitié du portefeuille.)*
- **Mutations** (chacune posée seule, puis retirée ; quatre fichiers rejoués : les deux nouveaux, `portfolio-bench`,
  `coord-d268-relance3-portefeuille`) — toutes tuées : *(Session BAO-8, seconde moitié du portefeuille.)*
  - (p1) sorte tirée du texte des alertes : 1 rouge (« titre piégé ») ; *(Session BAO-8, seconde moitié du portefeuille.)*
  - (p2) facultative l'emporte : 2 rouges (« une obligatoire et une facultative », « lecteur de tout le projet ») ; *(Session BAO-8, seconde moitié du portefeuille.)*
  - (p3) `paidOverrunKind` non remis à `null` par le filtre : 1 rouge (« ligne lue en dépassement : paidOverrunKind null et alerts vides ») ; *(Session BAO-8, seconde moitié du portefeuille.)*
  - (p4) marque pour un dépassement vu ou expliqué — au calcul (`computeProjectRow`) : 3 rouges (« retour exact », « obligatoire
    expliquée », « vue ») ; à l'écran (sorte absente lue comme facultative) : 2 rouges ; *(Session BAO-8, seconde moitié du portefeuille.)*
  - (p5) `overrun` vrai dès qu'il y a une alerte : 1 rouge (« overrun reste faux ») ; *(Session BAO-8, seconde moitié du portefeuille.)*
  - (p6) marque d'après `alerts.length` — à l'écran : 2 rouges (« aucune sorte », « sorte sans aucune alerte ») ; au calcul : 2
    rouges (« titre piégé », et l'égalité de `portfolio-bench`). *(Session BAO-8, seconde moitié du portefeuille.)*
- **E2e** (`node scripts/build.mjs` : « Build terminé », puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/bao8-portefeuille-marque.spec.ts tests/e2e/portfolio.spec.ts --trace off`) : `2 passed`. Le parcours nouveau reprend
  l'exemple du propriétaire : Alpha (cause facultative) porte « Dépassement du commandé », Bêta (obligatoire) « Dépassement à
  expliquer » ; le filtre « Dépassement de budget » ne retient ni l'un ni l'autre ; après « Marquer vu » dans l'onglet Budget
  d'Alpha, sa marque disparaît, celle de Bêta reste. Premier passage rouge pour une raison d'essai (le filtre est une case à cocher,
  pas un bouton) : sélecteur corrigé, aucune retentative ni tolérance. *(Session BAO-8, seconde moitié du portefeuille.)*
- **Contrôles de fin** : `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « Verdict : aucun chevauchement trouvé ». *(Session BAO-8, seconde moitié du portefeuille.)*
- **Règle des fuites (D-267), ce qui est prouvé** : pour un lecteur partiel, la ligne du portefeuille est **égale** (`toEqual` sur
  la ligne entière) que la ligne qu'il ne lit pas dépasse sans être vue, soit expliquée, dépasse davantage ou ne dépasse plus, avec
  une cause facultative comme obligatoire ; ni « Licences », ni la cause, ni `paid_overrun` dans sa réponse ; aucun `access.denied`
  inscrit en plus. Pour une ligne **qu'il lit** en dépassement : `paidOverrunKind` à `null` et `alerts` vides (coût dit par la fiche :
  il lit l'alerte dans l'onglet Budget). *(Session BAO-8, seconde moitié du portefeuille.)*
- **Limites** : *(Session BAO-8, seconde moitié du portefeuille.)*
  - l'export du portefeuille (`src/core/documents/portfolio-print.ts`, BAO-16) et le tableau de bord ne montrent pas la marque
    (hors de cette partie, dit par la fiche) ; *(Session BAO-8, seconde moitié du portefeuille.)*
  - le jeu de `portfolio-bench` ne contient pas de projet aux deux sortes mêlées : son égalité tue (p6) au calcul, pas (p1) ni
    (p2), que tuent les essais `bao8-portefeuille-marque` ; *(Session BAO-8, seconde moitié du portefeuille.)*
  - l'écran est prouvé par un rendu statique et par un e2e sous Linux ; Windows non vérifié ; aucun essai e2e en équipe (le
    lecteur partiel est prouvé par l'API réelle, pas à l'écran) ; *(Session BAO-8, seconde moitié du portefeuille.)*
  - `docs/CONTRACTS.md`, `docs/STATUS.md` et le registre ne sont pas touchés : à la coordination (demande BAO-8-PF1). *(Session BAO-8, seconde moitié du portefeuille.)*
- **Questions au propriétaire** : aucune question nouvelle. *(Session BAO-8, seconde moitié du portefeuille.)*

### 2026-11-27 — session BAO-8, réserves de 4b et de la seconde moitié du portefeuille, colonne « Dépassement du payé » à l'export (D-271, réponse 25) : livrées sur `claude/bao-8-portefeuille`, pas intégrées

**Départ** : tête de `claude/orch-sauvegarde` `2d750b532` (déjà dans la copie ; la branche distante était à `de97162d6`, pousses en
avance rapide). Commits : `571989b40` (réserves de 4b), `d4c42c3e1` (portefeuille et export), puis ce journal et le guide. Rien n'est
intégré ni vérifié sur le produit assemblé par la coordination : tout ce qui suit est vérifié **sur cette branche**, sous Linux. *(Session BAO-8, réserves de 4b et du portefeuille.)*

- **UC** : UC-18 (budget, non-fuite du droit des taux), UC-21 (portefeuille et son export) ; aucun UC clos. *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Machine** : `node_modules` (320 entrées), Electron (`node_modules/electron/dist`), `build/one`, `build/access` et Bubblewrap
  (`/usr/bin/bwrap`) présents au départ, préparés par le script de l'environnement. Clone superficiel, base `990da057` illisible
  au départ ; lue après `git fetch --deepen=2000 origin claude/orch-sauvegarde` (`git cat-file -t 990da057` → `commit`). *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Décision appliquée (confirmée)** : D-271, réponse 25, « Oui, une colonne de plus ». **Choix de la coordination appliqués tels
  quels** (recalage de la consigne) : « — » quand la sorte est `null` ou absente, pour tous les comptes ; « Sans objet (…) » quand
  l'indicateur du budget n'est pas disponible ; CH-171 inchangé (lecteur partiel : sorte `null`). *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Fait, point par point** : *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - **1 (4b, m1, recalé R2.1)** — `tests/integration/bao8-ressources.test.ts`, essai voisin nouveau sur `world4b(8000)` (la liste
    `WITHOUT` de l'essai à 18 000 € n'est pas touchée) : quatre comptes — Pia (lit « Matériel » et « Serveurs », avec
    `resources.project`, sans le droit des taux), Noé (les mêmes lectures, ni l'un ni l'autre droit), Tom (les mêmes lectures,
    `resources.setRate` sans `resources.project`) et Zoé (les deux droits, « Serveurs » seul, aucune ligne du budget). Les droits
    de chacun sont d'abord relus par `access.myPermissions` (`resourcesReadable`, `ratesReadable`). Trois lectures (aucun taux ;
    210 €/j → 7 680 € ; 355 €/j → 8 840 €) : pour Pia, Noé et Tom, trois réponses de `finance.budget` égales, trois classeurs
    égaux, aucun refus inscrit, état `hidden`, et aucun de 19 060, 17 100, 15 000, 4 060, 2 100, 2 840, 1 680, 1 220, 1 060,
    7 680, 8 840, 840, ni « Licences » ni « Recette » ; même `outlook.resources` pour les trois. Zoé : non calculé, puis 1 680 €
    (budget complet 1 680 €), puis 2 840 € (budget complet 2 840 € = 0 € + 2 840 €), aucune alerte, jamais 8 840 ni 19 060 ; sa
    troisième réponse et son classeur sont **égaux** à ceux de l'administrateur sur le projet vidé de ses lignes et de l'action
    cachée. Vert sur le code d'aujourd'hui (aucun code du produit changé pour ce point). *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - **2 (4b, m2, recalé R2.2 ; m3)** — `tests/unit-web/bao8-espace-depassements-ecran.test.ts` : l'assertion sous `if` devient
    `expect(after).toBeDefined()` puis les deux attentes (état affirmé : l'historique gardé existe, mêmes clés, même objet pour
    LB-3) ; `tests/unit-web/bao8-ressources-ecran.test.ts` : « , avec son rôle d’alerte » retiré du titre. *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - **3 (4b, m4, D27 (a) ; CH-237)** — `src/backend/modules/access/service.ts` : deux commentaires de `budgetOfReadLines` réécrits
    sur « la somme des coûts finaux estimés des lignes lues et le coût prévu des ressources » ; **commentaires seuls**, aucune
    ligne de code, aucun droit, nombre de lignes du fichier inchangé (`git diff` : 3 lignes de commentaire retirées, 3 ajoutées). *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - **4 (portefeuille, m1)** — `src/core/portfolio/indicators.ts` (CH-180) : la sorte facultative est testée par son nom
    (`l.paidOverrun?.kind === 'paid_overrun_optional'`). **m2** (CH-169, R2.4) — `IndicatorsPanel.tsx`, fonction `render` de la
    cellule du budget : une constante locale `mark` au lieu de quatre appels ; rendu inchangé (essai d'écran vert, non modifié).
    **m4** — `tests/integration/bao8-portefeuille-marque.test.ts`, trois essais nouveaux, verts sur le code d'avant : ligne annulée
    en dépassement non vu (deux sortes : sorte `null`, aucune alerte, totaux sans la ligne ; rouverte : la sorte revient) ;
    lecteur de tout le projet par portée « projet » (lecture des éléments attribuée sur le projet : sorte et deux alertes, aucun
    refus) ; lecteur partiel qui lit une ligne à cause obligatoire (budget de la ligne du portefeuille égal, sorte `null`, alertes vides). *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - **5 (réponse 25 ; CH-224 élargi, recalé B2.1)** — `src/core/documents/portfolio-print.ts`, trois endroits et eux seuls : ligne
    d'import de `paidOverrunAlertLabel` (`../finance/budget-export`, CH-12 : mêmes mots que l'écran, aucune recopie), une cellule
    de plus dans `detailRow` après « Dépassement » (`cell(r.budget, …)` : libellé de la sorte, sinon « — »), « Dépassement du
    payé » dans la liste des colonnes de « Détails par projet ». `tests/unit/bao-16-portefeuille-document.test.ts` : attente
    **prolongée** (colonnes, « — » sans sorte, largeur de la rangée) et un essai nouveau (deux sortes, `null`, absente, « Sans
    objet (…) »). Quatre essais d'export nouveaux dans `bao8-portefeuille-marque.test.ts`, par `documents.exportPortfolio`
    (`.xlsx` relu) : place de la colonne ; facultative, obligatoire, vue ; titre piégé ; « Oui » et « — » ; lecteur partiel.
    Guide 07 : une phrase dans « Exporter ou imprimer les indicateurs ». *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Rouge d'abord** (avant le code du point 5) : `bao8-portefeuille-marque.test.ts` : `Tests 4 failed | 16 passed (20)` — les
  quatre essais d'export (« expected [ 'Budget payé', 'Dépassement', …(1) ] to deeply equal [ 'Dépassement', …(2) ] », « expected
  undefined to be 'Dépassement à expliquer' », « expected [ 'Oui', undefined ] to deeply equal [ 'Oui', '—' ] », « expected
  undefined to be 'Dépassement du commandé' ») ; `bao-16-portefeuille-document.test.ts` : `Tests 2 failed | 2 passed (4)`
  (« expected [ 'Dépassement', 'Dernière activité' ] to deeply equal [ 'Dépassement', …(2) ] », « expected [ 'Non', '—' ] to
  deeply equal [ 'Non', 'Dépassement à expliquer' ] »). Les essais des points 1, 2 et 4 (m4) portent sur un comportement déjà
  en place : verts d'emblée, prouvés par les mutations. *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Vert ensuite** : les six fichiers du portefeuille (`bao-16-portefeuille-document`, `bao8-portefeuille-marque` intégration et
  écran, `portfolio-bench`, `coord-d268-relance3-portefeuille`, `bao-16-portefeuille`) : `Test Files 6 passed (6)`, `Tests 49
  passed | 3 skipped (52)` ; les trois fichiers de 4b : `Test Files 3 passed (3)`, `Tests 57 passed (57)`. **Rejoués sans
  modification, verts** : `tests/integration/bao-16-portefeuille.test.ts`, `tests/integration/coord-d268-relance3-portefeuille.test.ts`
  (aucune attente à prolonger). Rejeu large (163 fichiers de `tests/unit`, `tests/unit-web`, `tests/integration` qui nomment le
  portefeuille, plus `ui-sombre-clair-identique` et les fichiers de 4b) : `Test Files 1 failed | 164 passed | 1 skipped (166)`,
  `Tests 1 failed | 1963 passed | 1 expected fail | 8 skipped (1973)`. **Le rouge** : `acces-fuites-balayage-complet.test.ts`,
  38 signalements, tous la valeur « 2026-11-27 » (date du jour prise pour la date d'une réunion cachée, dès `projects.list`) :
  essai lié à la date du jour, hors de mes fichiers, **non touché**, sans rapport apparent avec cette partie (**non rejoué sur
  la base** : constat tiré du message et de la l. 377 de l'essai) — demande BAO-8-PF2 (a). La suite entière n'a **pas** été rejouée. *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Mutations** (chacune posée seule, puis retirée ; `git status` propre après chacune) : *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - (p7) lecteur partiel sans le droit des taux qui reçoit l'alerte — `rateAccess()` de `resources/service.ts` rendu toujours
    vrai : **tuée**, 1 rouge (« pia: expected … to deeply equal … », le coût de 1 680 € apparaît à la deuxième lecture) ;
    variante, le module du budget n'écoute plus `resourcesReadable` : **tuée**, 1 rouge (« noe : aucun refus inscrit: expected 1
    to be +0 ») ; *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - (p8) troisième sorte rendue comme facultative (m1 défait) : **équivalente**, comme le dit R2.3 — `Tests 40 passed | 3 skipped
    (43)` ; aucune entrée publique ne fabrique une troisième sorte, aucun essai artificiel écrit ; *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - (p9) colonne avec le texte de la sorte (`paid_overrun…`) au lieu du libellé : **tuée**, 4 rouges (1 unitaire, 3 d'export) ; *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - (p10) sorte non remise à `null` par le filtre (ligne de CH-171 retirée) : **tuée**, 3 rouges, dont l'export sous le compte
    du lecteur partiel par `documents.exportPortfolio`, classeur relu ; *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - (p11) ligne annulée comptée (`category !== 'cancelled'` retiré de `computeProjectRow`) : **tuée**, 1 rouge (« ligne annulée… »). *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **E2e** (`node scripts/build.mjs` : « Build terminé », puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/bao-16-portefeuille.spec.ts tests/e2e/bao8-portefeuille-marque.spec.ts --trace off`) : `2 passed (18.3s)`, les deux
  fichiers **non modifiés** (PDF réel et Excel de l'export produits avec la colonne de plus). *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Contrôles de fin** : `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « Verdict : aucun chevauchement trouvé ». *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Règle des fuites (D-267), ce qui est prouvé** : un lecteur partiel sans le droit des taux, sans `resources.project`, ou avec
  le droit des taux sans `resources.project`, ne distingue pas « aucun taux », « sous l'enveloppe » et « au-delà » (réponses et
  classeurs égaux, aucun refus) ; un compte aux deux droits qui ne lit aucune ligne lit le budget complet d'un projet sans ligne.
  À l'export du portefeuille, le classeur d'un lecteur partiel est **égal** que la ligne qu'il ne lit pas dépasse sans être vue,
  soit expliquée, dépasse davantage ou ne dépasse plus (deux sortes) ; il écrit « — » même pour sa ligne lue en dépassement, et
  ne porte ni mot de la marque, ni « Licences », ni la cause, ni 6 500, ni 9 000 ; aucun `access.denied` inscrit en plus. Aucun
  rôle, aucun droit, aucune entrée du catalogue changés. *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Fichiers** : `tests/integration/bao8-ressources.test.ts`, `tests/unit-web/bao8-espace-depassements-ecran.test.ts`,
  `tests/unit-web/bao8-ressources-ecran.test.ts`, `src/backend/modules/access/service.ts` (commentaires),
  `src/core/portfolio/indicators.ts`, `src/renderer/features/portfolio/IndicatorsPanel.tsx`, `src/core/documents/portfolio-print.ts`,
  `tests/unit/bao-16-portefeuille-document.test.ts`, `tests/integration/bao8-portefeuille-marque.test.ts`,
  `docs/guide/07-portefeuille.md`, cette fiche (journal, demande BAO-8-PF2). Aucun fichier de la section des années (autre
  session), ni contrat, ni registre, ni `docs/DECISIONS.md`, `docs/STATUS.md`, `docs/CONTRACTS.md`, `.github/`. *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Propositions (cas non écrits, choix le plus prudent, dans les essais seulement)** : (a) l'essai du lecteur partiel retire
  les noms de colonnes avant de chercher les mots de la marque (« Dépassement du payé » et « Budget commandé » sont des
  en-têtes, les mêmes pour tous les comptes) ; (b) dans le motif des nombres interdits, « 840 » n'est pas cherché après un
  point (millisecondes d'une heure), pour ne pas rendre l'essai dépendant de l'horloge. *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Limites** : *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - la colonne nouvelle est relue dans le `.xlsx` (API réelle) et dans le document (essai unitaire : même `PrintDocument` pour le
    PDF et le classeur) ; **aucun essai ne relit le texte d'un PDF** pour y trouver la colonne — l'e2e de BAO-16 produit un PDF
    réel sans chercher ce mot ; largeur de la table à onze colonnes en A4 paysage non regardée à l'œil ; *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - le lecteur de tout le projet « par portée projet » passe l'essai, mais l'essai ne distingue pas la branche `entire` (l. 2376)
    de `readsAllLiveItems` : les deux rendent la ligne inchangée ; *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - le tableau de bord ne montre toujours pas la marque (hors de cette partie) ; Windows non vérifié ; aucun e2e en équipe ; *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - `IndicatorsPanel.tsx` : le passage de m2 compte quatre lignes de plus (l. 246-267) — demande BAO-8-PF2 (b) ; *(Session BAO-8, réserves de 4b et du portefeuille.)*
  - prettier signale les six fichiers de code et d'essai vérifiés (non imposé par les contrôles demandés) : aucun reformatage fait. *(Session BAO-8, réserves de 4b et du portefeuille.)*
- **Demandes au coordinateur** : BAO-8-PF2 (plus haut). **Questions au propriétaire** : aucune question nouvelle. *(Session BAO-8, réserves de 4b et du portefeuille.)*

### 2026-11-27 — session BAO-8, relance 1 de 4c-1 (D-271, réponses 22 à 24 ; m1 à m3 ; recalage R1.1 à R1.6) : livrée sur `claude/bao-8-annees`, pas intégrée

Départ : tête `2d750b532` de `claude/orch-sauvegarde` (contrat `finance.ts` recalé par la coordination, **non modifié**). Machine
vérifiée : `node_modules`, Electron (`node_modules/electron/dist/electron`), `build/one` (`linux-x64`, `win32-x64`), `build/access`
présents ; Bubblewrap 0.9.0 ; clone superficiel approfondi (`git fetch --deepen=2000 origin claude/orch-sauvegarde`). **UC** : UC-18
(rien de clos). Aucun rôle ni droit changé, contrôle d'accès non touché, aucune dépendance nouvelle. *(Session BAO-8, relance 1 de 4c-1.)*

- **Fait (point par point)** : *(Session BAO-8, relance 1 de 4c-1.)*
  - **1 et R1.2 (réponse 22, m1)** : `AMOUNT` de `src/core/finance/budget-years.ts` accepte un seul « € » en fin de montant, avec ou
    sans espace ordinaire, insécable (U+00A0), fine insécable (U+202F) ou fine (U+2009), quelle que soit la devise du budget ; partie
    décimale d'**une ou deux** chiffres : « 8.000 » et « 8,000 » deviennent illisibles (choix de la coordination). Illisibles vérifiés :
    « € 8 000 », « 8 000 €€ », « 2026 : € », « 8 000 EUR », « −8 000 € », « -8 000 € », « 8 000,505 », « 0.125 », « 8 €000 ».
    **Attente inversée** (réponse 22) : `tests/unit/bao8-annees.test.ts`, liste des illisibles, « 2026 : 8000 € » retiré (désormais lu
    8 000 €). *(Session BAO-8, relance 1 de 4c-1.)*
  - **2 et R1.3 (réponse 23)** : ligne sans date (y compris « Fin » sans début, fin non retenue) : répartition lue, toute année de 1900
    à 2199 admise, année répétée toujours illisible ; reste en « Non réparti » (jamais négatif), `over_planned` au-delà du prévu ; le
    payé et le commandé non datés restent `year: null` (`realByYear` inchangé ; la distinction « Sans année » / « année non connue »
    est faite à 4c-2). **Attente inversée** : l'essai « ligne sans année connue : toute répartition est illisible » devient « ligne
    sans date (réponse 23) : la répartition est lue… ». *(Session BAO-8, relance 1 de 4c-1.)*
  - **3, R1.1 et R1.4 (réponse 24, m2 a)** : `plannedByYear` : dès qu'une répartition est lisible, `plannedUnallocated` = prévu −
    répartition (≥ 0) quelle que soit la durée ; une seule année sans répartition ou illisible : `null` ; sans date sans répartition ou
    illisible : `null`. **Attente inversée** : « ligne d'une seule année : Non réparti sans objet (null) » (« 2026 : 10000 » sur
    10 000 €) devient `plannedUnallocated: 0`. Essai d'égalité du prévu sur les neuf cas (trois durées × sans, illisible, lisible
    partielle, lisible dépassée). *(Session BAO-8, relance 1 de 4c-1.)*
  - **4 et R1.5 (m2 c)** : prévu négatif sans répartition (ou illisible) d'une ligne sur plusieurs années : « Non réparti » borné à 0 ;
    payé ou commandé saisi négatif sans pièce : rangée de son année (ou `null`) au montant négatif, jamais `datedOverLine` sans pièce
    datée (avant : la rangée disparaissait et `datedOverLine` passait à vrai) ; avoir (facture négative payée) : signe gardé dans le
    payé de son année, essai et mutation ; rien au guide avant 4c-3. *(Session BAO-8, relance 1 de 4c-1.)*
  - **5 et R1.6 (m3)** : notes ajoutées sous les questions 24 et 25 : les règles de lecture décident aussi de ce qui part à l'IA par
    la classe « montants » (CH-178) ; conséquence vérifiée : `plannedSplitEntries` rend désormais les entrées d'une ligne sans date
    (même lecteur) ; rien d'autre changé à CH-178. *(Session BAO-8, relance 1 de 4c-1.)*
- **Fichiers** : `src/core/finance/budget-years.ts`, `tests/unit/bao8-annees.test.ts`, cette fiche. *(Session BAO-8, relance 1 de 4c-1.)*
- **Commandes et résultats réels** : *(Session BAO-8, relance 1 de 4c-1.)*
  - rouge d'abord : `npx vitest run tests/unit/bao8-annees.test.ts`, essais écrits avant le code → « Tests 10 failed | 43 passed
    (53) » (lecture sans date, « € », illisibles, « 8.000 », réponse 24 ×2, réponse 23, prévu négatif, égalité, négatifs saisis) ;
    après le code : « Tests 53 passed (53) ».
  - mutations (fichier modifié, essai rejoué, fichier rétabli et comparé à sa copie par `cmp`) : **toutes tuées** — c10 (« € »
    refusé) 2 échecs ; c10b (signe accepté en tête) 1 ; c11 (« 8.000 » lu 8, décimales libres) 4 ; c12 (répartition d'une ligne sans
    date dite illisible) 2 ; c13 (reste d'une ligne d'une seule année partiellement répartie à `null`) 4 ; c14 (« Non réparti »
    négatif pour un prévu négatif) 1 ; avoir (montant de pièce pris en valeur absolue) 1 ; négatif saisi (reste négatif sans pièce
    effacé) 1.
  - voisins : `bao8-montants-ia`, `ap-t15-data-classes`, `bao8-annees` : 73 réussis ; `tests/unit-web/bao8-annees-studio.test.ts` :
    3 réussis ; essais `tests/unit` et `tests/integration` dont le nom contient bao8, finance, example, recommended, classes,
    context, method (inventaires de la méthode d'exemple compris) : 51 fichiers, 858 réussis, 0 échec.
  - `npm run typecheck` : 0 ; `npm run lint:boundaries` : « conformes » ; `node scripts/controle/check-overlaps.mjs --statique
    --chantier BAO-8` : « aucun chevauchement trouvé ».
- **Limites** : toujours rien de branché sur le budget (4c-2, ci-dessous) ; e2e non lancés (aucun écran changé) ; suite vitest
  complète non lancée. **Demandes** : aucune. *(Session BAO-8, relance 1 de 4c-1.)*

### 2026-11-27 — session BAO-8, sous-étape 4c-2 (D-271 ; recalage D-273, B1.1, B1.2, R1.7) : branchement à l'écran et à l'export, livré sur `claude/bao-8-annees`, pas intégré

Départ : relance 1 de 4c-1 poussée (`b39ddf3e4`). **UC** : UC-18 (rien de clos : réel daté des pièces en 4c-3). Aucun rôle ni droit
changé, contrôle d'accès non modifié (`access/service.ts` touché seulement le temps de la mutation c15, rétabli et comparé), contrat
`finance.ts` non modifié, aucune dépendance nouvelle. *(Session BAO-8, 4c-2.)*

- **Fait** : *(Session BAO-8, 4c-2.)*
  - `src/core/finance/budget.ts` : chaque ligne reçoit les huit champs 4c (`lineYearsOutlook`) ; les pièces d'`extra` (si un jour
    elles portent des dates) sont rangées à leurs années ; la ligne ne rend toujours que l'identifiant des pièces (`linked.sources`).
  - `src/core/finance/budget-outlook.ts` : rangées « Par année » refaites (B1.1) — années croissantes (même hors de la ligne), puis
    « Non réparti » (`kind: 'unallocated'`), « Année non connue » (`unknown_year`), « Sans année » (sans `kind`) ; les rangées
    d'année portent `kind: 'year'`. La ligne entière (compte, coût final estimé, restes, écart, commandé et payé non datés) est dans
    la rangée qui la porte (`budgetLineYearRow` : son année si une seule ; « Année non connue » si plusieurs, ou sans date avec une
    répartition lisible ; « Sans année » sinon) ; les rangées nées de la seule répartition ne portent que du prévu. Aides
    partagées écran/export (CH-12) : `plannedSplitSignal` (« Répartition illisible », « Répartition supérieure au prévu de … »),
    `plannedSplitExcessOf`, `budgetLineYearsText` (« 2026–2027 »). Explication « Ventilation par année » réécrite (plus de « une
    dépense sur deux ans se saisit en deux lignes » ; règle, nombre de lignes illisibles ou dépassées, phrase « le réel par année
    des pièces d'achat viendra des dates des commandes et des paiements des factures »).
  - `src/core/finance/budget-export.ts` : « Par année » prend les nouvelles rangées (années en nombres, « Non réparti » et « Année
    non connue » en texte) ; tableau des lignes : colonne « Fin de la ligne » (date) seulement si une ligne en porte une ; signal de
    la répartition dans « Alerte » (joint au dépassement par « ; »).
  - `src/renderer/features/finance/BudgetTab.tsx` : colonne « Année » écrit « 2026–2027 » pour une ligne sur plusieurs années ;
    signal de la répartition dans la colonne « Alerte » (`data-finance="repartition"`, style d'avertissement existant).
    `BudgetOutlook*.tsx` : rien à changer (ils rendent `byYear` tel quel).
  - Guide 06, « Par année et par nature » : règles des points 1 à 4 (écriture des montants, « € », deux décimales, illisibles,
    « Non réparti », une seule année, sans date, prévu négatif ; ligne entière dans la rangée qui la porte ; égalité des colonnes)
    et limite « aucune pièce datée n'arrive encore au budget » ; la phrase des deux lignes retirée. Rien sur les avoirs (R1.5).
  - Essais nouveaux : `tests/unit/bao8-annees-budget.test.ts` (18), `tests/unit-web/bao8-annees-ecran.test.ts` (4),
    `tests/integration/bao8-annees-equipe.test.ts` (3, vrai serveur), `tests/e2e/bao8-annees.spec.ts` (1).
- **B1.2 — essais existants** : liste dressée avant toute modification : **aucun** essai `bao8-prevision*`, `bao8-export*`,
  `bao8-budget-complet` n'a rougi au branchement ; aucun n'a été modifié. `tests/integration/coord-d268-relance2-budget.test.ts`
  (zone COORD) a rougi une fois (4 échecs) **à cause de mon premier texte d'explication**, qui citait l'exemple « 2026 : 8 000 € ;
  2027 : 1 000 € » : sa sonde de fuite cherche « 2027 » ; texte corrigé (« liste « année : montant » »), l'essai COORD repasse vert
  sans modification, aucune demande. *(Session BAO-8, 4c-2.)*
- **Commandes et résultats réels** : *(Session BAO-8, 4c-2.)*
  - rouge d'abord (essais écrits, puis `budget.ts`, `budget-outlook.ts`, `budget-export.ts`, `BudgetTab.tsx` remis à leur version
    de `b39ddf3e4` le temps du passage, rétablis ensuite) : `bao8-annees-budget` « 14 failed | 4 passed (18) » ;
    `bao8-annees-ecran` « 4 failed (4) » ; `bao8-annees-equipe` « 2 failed | 1 passed (3) » (témoin et lecteur partiel). Verts
    ensuite : 18/18, 4/4, 3/3. L'e2e n'a pas été joué en rouge (il aurait fallu reconstruire l'application sur l'ancien code).
  - mutations (fichier modifié, essais rejoués, fichier rétabli et comparé par `cmp`), **toutes tuées** : **c15** (rangées
    « Par année » du projet entier rendues au lecteur partiel, dans `budgetOfReadLines`) 2 échecs ; r1 (reste du prévu non mis dans
    la rangée qui porte la ligne) 5 ; r2 (ligne sur plusieurs années rangée dans son année de début) 9 ; r3 (champs 4c non
    branchés dans `computeBudget`) 15 ; r4 (signal « Répartition illisible » perdu) 2 ; r5 (pièces datées mises dans la rangée qui
    porte la ligne) 1. Une première écriture de r3 (`({} as never) && …`) ne changeait rien (0 échec) : réécrite, puis tuée.
  - e2e après `node scripts/build.mjs` (0) : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-annees.spec.ts` →
    1 passed ; puis `bao8-budget-complet`, `bao8-export-budget`, `bao8-depassement-outil` (2), `bao8-espace-depassements`,
    `bao8-ressources` → 6 passed.
  - `npm run typecheck` : 0 ; `npm run lint:boundaries` : « conformes » ; `node scripts/controle/check-overlaps.mjs --statique
    --chantier BAO-8` : « aucun chevauchement trouvé ».
  - balayage vitest large (`tests/unit`, `tests/integration`, `tests/unit-web` : fichiers qui citent finance, budget, le guide, les
    fiches, la méthode d'exemple ou `classValuesOf`) : « Test Files 1 failed | 349 passed | 1 skipped (351) », « Tests 1 failed |
    5517 passed | 2 expected fail | 8 skipped (5528) ». Seul échec : `tests/integration/acces-fuites-balayage-complet.test.ts`,
    « aucune réponse ne nomme un objet illisible… » — la valeur relevée est **la date du jour** (« 2026-11-27 », 38 réponses du
    compte Tia) ; **même échec, même décompte, sur le code de départ `2d750b5`** (les cinq fichiers de 4c remis à cette version le
    temps du passage, puis rétablis) : préexistant, dépendant de la date, sans lien avec 4c ; essai non attribué à BAO-8, non
    modifié : demande **BAO-8-D27** ci-dessous.
  - `tests/unit-web/ui-sombre-clair-identique.test.ts` (base `990da057` lisible) : 88 réussis.
- **Propositions (cas rares non écrits, choix prudent appliqué)** : *(Session BAO-8, 4c-2.)*
  - répartition supérieure au prévu : pour garder l'égalité des colonnes (B1.1, R1.4 « prévu = somme des années − écart »), l'écart
    est **retiré de la rangée qui porte la ligne** (ex. ligne 2026-2027 de 8 500 € répartie 8 000 + 1 000 : « Année non connue »
    porte −500 € de prévu) ; le signal est sur la ligne ;
  - pièces datées supérieures aux montants de la ligne (`datedOverLine`, inatteignable avant 4c-3) : de même, l'écart est retiré de
    la rangée qui porte la ligne, qui peut donc devenir négative ; à revoir avec 4c-3 si « jamais négatif » doit l'emporter sur
    l'égalité.
- **Limites** : aucune pièce datée n'arrive au budget (4c-3, CH-179 : le filtre des sources que le compte ne lit pas reste à faire
  avant tout branchement d'`extra` daté) ; « fin avant le début » n'est pas signalé à l'écran (le contrat n'a pas de champ pour
  cela) ; une rangée née de la seule répartition affiche 0 ligne ; Windows non vérifié ; suite vitest complète non lancée.
  **Demandes** : **BAO-8-D27** — `tests/integration/acces-fuites-balayage-complet.test.ts` échoue le 2026-11-27 sur `2d750b5` comme
  sur cette branche : une valeur d'objet égale à la date du jour est prise pour une fuite dans les réponses de `projects.list`,
  `items.get`, etc. (essai dépendant de la date) ; à confier à son titulaire. **Questions au propriétaire** : aucune. *(Session BAO-8, 4c-2.)*

### 2026-11-27 — annonce de la coordination (P-6, D-274, budget)

- **Commit C1 sur votre contrat** (`src/core/contracts/api/finance.ts`, types et commentaires seuls) : `BudgetLinkedAmounts.paid?`,
  `paidUnknownCount?`, `explanation?` (et par ligne de `BudgetExtra.lines`) ; types de la valeur acquise (`EarnedValueSummary` et voisins,
  agrégats seuls). Le commit C2 (`gap?` de la ligne) viendra avant 4c-3. *(Orchestrateur, moment A, D-274.)*
- **Commit C2 écrit** (même jour) : `BudgetLinkedAmounts.gap?` (écart saisi − pièces, `null` si égal ou non connu ; jamais d'alerte, réponse 5). *(Orchestrateur, moment A, D-274.)*
- **Réponse 75 du propriétaire** (D-274, réponse 5) : « Écart sur la ligne seulement » — l'écart avec les pièces se montre sous la ligne,
  sans alerte du projet. *(Orchestrateur, moment A, D-274.)*
- **CH-179 recalé** (4c-3) : `project-budget.ts` (corps de `projectBudget`) et `access/service.ts` (`budgetOfReadLines` seule) ; « accepté »
  au lancement de 4c-3. Annoncé aussi à UC08 et SEC par la ligne du registre. *(Orchestrateur, moment A, D-274.)*
- **CH-253** : BAO-24 étape 2b ajoutera deux lignes à `BudgetTab.tsx`, après 4c-2 et 2a, jamais en même temps que 4c-3. *(Orchestrateur, moment A, D-274.)*
- **CH-254** : votre essai `tests/unit/bao8-mots-outil.test.ts` l. 157-163 rougira peut-être par BAO-10 étape 4 (« dont payé ») ; la
  coordination l'aligne au moment C de BAO-10. *(Orchestrateur, moment A, D-274.)*

### 2026-11-27 — session BAO-8, sous-étape 4c-3 (D-274 ; CH-179 a et b) : réel daté des pièces d'achat, livré sur `claude/bao-8-annees`, pas intégré

Départ : `7e1e769f2` (lancement de 4c-3). Code poussé par une première session en cinq commits (`13ddfc07b`, `50458c7a7`,
`f393f7982`, `7263790b5`, `3e6f5f8da`), arrêtée avant la suite complète et ce journal (limite d'usage) ; une seconde session a
relu le différentiel `7e1e769f2..3e6f5f8da` point par point, rejoué les essais et les mutations, lancé la suite et écrit ce
journal, **sans aucune modification de code** (aucun écart prouvé). **UC** : UC-18, UC-08 (rien de clos sans intégration au produit
assemblé). Aucun rôle ni droit changé, aucun refus inscrit (vérifié par les essais), contrat `finance.ts`, `src/core/procurement/**`,
`finance/service.ts` et le registre non modifiés, aucune dépendance nouvelle. *(Session BAO-8, 4c-3.)*

- **Recalage des numéros de ligne** (tête `3e6f5f8da`) : `projectBudget` `src/core/finance/project-budget.ts` l. 17-19 (et non
  l. 13-15) ; appel du module Finance `src/backend/modules/finance/service.ts` l. 54 ; `budgetOfReadLines` `access/service.ts`
  l. 2184-2209 (pièces l. 2186, décision à blanc `procurement.summary` l. 2191, retour anticipé l. 2193 — l. 2181 de la fiche —,
  recalcul l. 2201) ; `resources.project` à blanc l. 2249 (l. 2238 de la fiche) ; `computeBudget` : `linkedAmounts` l. 88,
  `linkedPiecesText` l. 119, branchement de `linked` l. 177 (l. 122 de la fiche). *(Session BAO-8, 4c-3.)*
- **Fait, point par point** (relu sur le différentiel) : *(Session BAO-8, 4c-3.)*
  1. **Filtre (CH-179 b, `50458c7a7`)** : `itemReader` sur la réunion des lignes et des pièces de `linked.sources` ; pièce gardée
     seulement si lue **et** `procurement.summary` permis sur le projet (`decideFor`, à blanc, sans trace) ; réponse gardée seulement si
     toutes les lignes et toutes les pièces sont gardées ; sinon recalcul par `projectBudget` sur les lignes lues et les pièces gardées
     (explication, décompte, part payée et écart refaits par le module des achats sur cette liste). Projet introuvable avec des pièces :
     refus prudent existant (aucun montant). Commentaire d'en-tête ajouté à la fonction ; rien d'autre dans `access/service.ts`.
  2. **Branchement (CH-179 a, `f393f7982`)** : `projectBudget` passe `toBudgetExtra(procurementBudgetFeed(def,
     resolveProcurementConfig(def), items))` sur la même liste `items` ; signature inchangée ; une phrase d'en-tête. Sans bloc des
     achats, ou sans pièce liée : `toEqual` à l'appel sans `extra` (essais unitaires).
  3. **`budget.ts` (`7263790b5`)** : `linked` rend les sources entières (sorte, montant, date, date de paiement), `paid`,
     `paidUnknownCount`, `explanation` tels que reçus, et `gap` (saisi − pièces, saisi vide compté 0 ; `null` si égalité, mesure non
     suivie, montant des pièces absent, ou, pour `paid`, au moins une facture d'un type sans date de paiement ; absent si `extra` ne porte
     pas la part payée). Aucun total, alerte, dépassement ni ventilation ne change. Rangées « Par année » : par `lineYearsOutlook` de
     4c-2, inchangé (commande à l'année de sa date, facture au payé de l'année de son paiement, facture non payée nulle part, reste selon
     B1.1).
  4. **Écran et export (`3e6f5f8da`)** : `BudgetTab.tsx` ajoute sous une ligne qui a des pièces une rangée
     (`data-pieces-of`) avec l'explication telle quelle (`data-finance="pieces"`) et, s'il y a un écart, « Écart avec les pièces :
     commandé saisi …, commandes liées … » / « payé saisi …, factures liées payées … » (`data-finance="ecart-pieces"`) ; rien sur une
     ligne annulée. Export : colonnes « Pièces d'achat » et « Écart avec les pièces » du tableau « Lignes », seulement si une ligne rendue
     porte des pièces ; mêmes phrases (aide commune `linkedPiecesText`, CH-12). Aucune alerte, rien au tableau de bord (réponse 5).
     Phrase « Le réel par année des pièces d'achat viendra… » remplacée dans `budget-outlook.ts` (explication « Ventilation par année »)
     par la règle des pièces datées.
  5. **Guide 06** : « Par année et par nature » (limite retirée ; paragraphe « Pièces d'achat liées à une ligne » : années, avoir
     R1.5, écart sur la ligne, équipe, limite connue ci-dessous) ; une phrase dans « Marchés et achats ».
- **Écart à la consigne « rejoués sans modification », justifié par la fiche** : trois assertions de 4c-2 ont été recalées par la
  première session, parce que les attendus 3 et 4 les rendent fausses : `tests/unit/bao8-annees-budget.test.ts` (sources rendues
  entières, attendu 3 ; phrase « viendra », attendu 4), `tests/unit-web/bao8-annees-ecran.test.ts` et `tests/e2e/bao8-annees.spec.ts`
  (phrase « viendra », attendu 4). Aucun autre essai existant modifié ; aucun essai d'un autre chantier touché. *(Session BAO-8, 4c-3.)*
- **Commandes et résultats réels** (seconde session ; machine : `node_modules` présent, Electron prêt, `build/one` et `build/access`
  présents, Bubblewrap `/usr/bin/bwrap` ; clone superficiel approfondi par `git fetch --deepen=2000 origin claude/orch-sauvegarde`,
  `990da057` lisible) : *(Session BAO-8, 4c-3.)*
  - essais de 4c-3 : `npx vitest run tests/unit/bao8-pieces.test.ts tests/integration/bao8-pieces-droits.test.ts
    tests/unit-web/bao8-pieces-ecran.test.ts` → « Test Files 3 passed (3) », « Tests 28 passed (28) ».
  - **rouge d'abord et commits verts** (arbre séparé `git worktree`, détaché à chaque commit, mêmes `node_modules`) : sur `13ddfc07b`
    « 2 failed | 25 passed (27) » (facture non lue ; compte sans « Lire les marchés et achats ») — rouge voulu du commit (1) ; sur
    `50458c7a7` « 27 passed (27) » ; sur `f393f7982` « 36 passed (36) » ; sur `7263790b5` « 43 passed (43) ». Jamais de pièce au budget
    sans le filtre (le branchement vient après lui).
  - rejoués sans modification : `coord-d268-relance2-budget`, `bao10-raccord-budget`, `bao8-annees` (unit), `bao8-annees-budget`,
    `bao8-annees-equipe`, `bao8-annees-ecran`, `bao8-annees-studio`, `bao8-export` (unit et intégration), `bao8-export-ecran`,
    `bao8-portefeuille-marque` (intégration et unit-web), `bao8-mots-outil` → « Test Files 13 passed (13) », « Tests 173 passed (173) »
    (CH-254 : `bao8-mots-outil` vert).
  - e2e après `node scripts/build.mjs` (0) : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-pieces.spec.ts
    tests/e2e/bao8-annees.spec.ts tests/e2e/bao8-export-budget.spec.ts tests/e2e/bao8-portefeuille-marque.spec.ts` → « 4 passed »
    (facture payée saisie dans « Marchés et achats », relue dans l'onglet Budget : rangée 2027, explication, écart, export).
  - **mutations**, une à la fois (fichier modifié par un script, trois fichiers d'essais de 4c-3 rejoués, fichier remis par
    `git checkout`, arbre propre ensuite), **toutes tuées** : **c16** retour anticipé sans contrôle des pièces → 4 échecs ; **c17**
    pièces lues retirées du recalcul → 2 ; **c18** `procurement.summary` ignoré → 2 ; **c19** facture sans date de paiement au payé de
    l'année de sa date (`budget-years.ts`) → 11 ; **c20** écart du payé ajouté au total du payé → 4 ; **c21** explication de la réponse
    du module remise sur le recalcul (décompte de la facture non lue) → 4.
  - `npm run typecheck` : 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes » ; `node
    scripts/controle/check-overlaps.mjs --statique --chantier BAO-8` : « aucun chevauchement trouvé ».
  - **suite vitest complète**, `npx vitest run --shard=i/10`, une part après l'autre : les dix parts au code 0 ; fichiers 2 017
    réussis, 5 sautés, aucun échec ; essais 23 105 réussis, 2 « expected fail », 129 sautés. `tests/unit-web/ui-sombre-clair-identique.test.ts`
    rejoué seul : 88 réussis. (`acces-fuites-balayage-complet`, rouge le matin de 4c-2, demande D27, est vert dans cette suite.)
- **Propositions (cas rares non écrits, choix prudent appliqué)** : *(Session BAO-8, 4c-3.)*
  - `gap` n'est calculé que si `extra` porte la part payée (pièces d'achat branchées) : un `extra` écrit à la main sans `paid` garde la
    forme d'avant 4c-3 (ni `paid`, ni écart) ;
  - écart d'une ligne annulée : non écrit (la ligne n'entre dans aucun total) ; l'explication des pièces reste écrite ;
  - projet introuvable alors que la réponse porte des pièces : refus prudent existant (aucun montant), même pour un compte qui lit
    toutes les lignes (avant : réponse gardée) ; cas que le module ne produit pas.
- **Limites** : *(Session BAO-8, 4c-3.)*
  - **compte qui lit sans condition tous les éléments de l'espace sans « Lire les marchés et achats »** : `filterModuleView`
    (`access/service.ts` l. 1723) rend la réponse telle quelle **avant** `budgetOfReadLines` ; sonde jouée par la seconde session (essai
    temporaire, non versé, rôle `projects` + `items` + `finance.budget`) : `procurement.summary` refusé à ce compte, mais
    `finance.budget` lui rend les 3 pièces et `paid` 2 000. Pas une fuite au sens de D-267 (le compte lit chaque pièce, montants et dates
    compris), mais un écart à l'attendu 1 (« aucune pièce sans `procurement.summary` ») ; correction hors du passage CH-179 b
    (`budgetOfReadLines` seule) : demande **BAO-8-D28** ci-dessous ; écrite aussi au guide 06. L'essai d'intégration contourne ce cas par
    des lectures objet par objet (commentaire de `ROLES.sansAchats`).
  - Windows non vérifié ; pas encore intégré au produit assemblé.
- **Demandes** : **BAO-8-D28** (au coordinateur, zones UC08 et SEC) — dans `filterModuleView`, ne pas rendre `finance.budget` tel quel
  à un lecteur sans condition de l'espace quand la réponse porte des pièces liées et que `procurement.summary` n'est pas permis sur le
  projet (par exemple : laisser `finance.budget` passer par `budgetOfReadLines`, qui recalcule déjà sans pièce) ; essai prêt à écrire
  dans `bao8-pieces-droits.test.ts` (même compte que la sonde, attendu : réponse égale à celle du projet sans pièce). **Questions au
  propriétaire** : aucune. *(Session BAO-8, 4c-3.)*

## Étape 4a, relance 1 (D-271 et relecture, moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Rien n'est construit ici. *(Orchestrateur, moment A, D-271.)*
Arbre lu : branche locale `moment-a-d271`, tête `16c6c1fab`, qui contient l'étape 4a de BAO-8 intégrée (relue, fusionnée par `07d11c34`), les fuites de COORD-FUITES-D268
(recalcul du budget d'un lecteur partiel, D12, compris) et la ligne D-271 de `docs/DECISIONS.md`. **Le constat vaut sur `16c6c1fab`** :
chaque numéro de ligne cité ci-dessous y a été vérifié. *(Orchestrateur, moment A, D-271.)*
Recalée le 2026-11-24 sur la tête d'intégration `90f5d511e`, après la relecture indépendante du moment A (« non conforme » pour un seul
bloquant, B1 : annonces P-6 promises mais non écrites ; sinon « conforme avec réserves », m1 à m10) : depuis `16c6c1fab`, seul
`src/backend/modules/reports/service.ts`, qui n'est pas cité ici, a changé dans `src/` ; les numéros de ligne cités restent justes ; les
essais ont changé (constat recalé plus bas). *(Orchestrateur, moment A, D-271.)*
Réécrite le 2026-11-24 après la perte de la machine de travail : la rédaction précédente (relue « non conforme », puis corrigée et
contre-relue « conforme avec réserves ») est perdue ; ses choix sont repris ici, bloquant B1 corrigé (point 2) et réserves r1 à r3
reprises (r1 et r2 dans le lot D-271 de METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS, r3 au point 4). *(Orchestrateur, moment A, D-271.)*

- **Niveau du modèle** : **niveau 1, Opus 5.5, effort moyen.** Raison : calcul pur d'une ligne, quatre clés de données sur la ligne, une
  boîte de dialogue, des libellés ; aucun taux, aucune donnée personnelle, aucun rôle ni droit changé. Les points sensibles (lecture de
  chaque élément par `readItem`, données de l'outil sous le seul droit de la ligne, IA, migration de version) sont cadrés par CH-211,
  CH-215 et leurs essais. *(Orchestrateur, moment A, D-271.)*
- **UC** : UC-18 (dépassement du payé au-delà du commandé, cause, « vu », mots du budget) ; UC-15 (encart « Budget » du tableau de bord
  sans changement de son code, libellé de l'export du tableau de bord) ; UC-21 (alerte dans l'info-bulle du portefeuille) ; UC-14 en
  raccord (migration de version : données de l'outil gardées) ; UC-37 en raccord (libellés de l'historique). Aucun UC clos. *(Orchestrateur, moment A, D-271.)*

### Sources

- **D-271** (`docs/DECISIONS.md`, ligne D-271) : réponses du propriétaire, mot pour mot. (1) à la question 15 : « alors la cause du
  dépassement ne doit pas être dans la méthode sa doit être implementé dans l'outil après dans la méthode on peut dire si c'est
  obligatoire ou non de le renseigné juste. Mais dans tous les cas il faut une alerte » ; (2) « Durée de l'alerte (Recommandé) » ;
  (3) « Elle revient : 800 € (Recommandé) » ; (4) « Facultative (Recommandé) » ; (5) « Tout de suite » ; (6) « Revient dans les deux cas
  (Recommandé) » ; (7) « Facultative, comme par défaut (Recommandé) » (option décrite : « La cause déjà écrite dans l'ancien champ reste
  lue et affichée. »). Le texte exact des questions est perdu (ligne réécrite après l'incident) ; elles sont résumées dans D-271. *(Orchestrateur, moment A, D-271.)*
- **D-271, réponses 8 et 9** (2026-11-24, après la relecture du moment A réécrit ; questions et réponses mot pour mot dans D-271) :
  (8) à la ligne d'une ancienne méthode dont la cause a été écrite pour 500 € sans montant gardé, puis 800 € de dépassement : « Elle
  revient : 800 € (Recommandé) » (option décrite : « L'alerte « dépassement de 800 € » revient une fois ; on marque « vu » ou on réécrit
  la cause. C'est la même règle que votre réponse « Revient dans les deux cas ». ») ; (9) à « Faut-il remplacer partout « engagé » par
  « commandé » et « réalisé » par « payé » ? » : « Oui, partout (Recommandé) » (option décrite : « Exemple : « Le total commandé
  (12 500 €) dépasse l'enveloppe (10 000 €) ». Les mêmes mots sur tout l'écran, les exports et le Studio. »). *(Orchestrateur, moment A, D-271.)*
- **Règle des fuites de D-267** : toute fuite se corrige par le choix prudent (ne rien révéler), sans changer aucun rôle ni aucun droit. *(Orchestrateur, moment A, D-271.)*
- **D-269 et D-270** : leurs règles restent (coût final estimé, payé, commandé et reste à commander toujours montrés, dépassement calculé
  et modifiable, rien n'est bloqué) ; D-271 précise la cause, la durée de l'alerte et la marque « vu ». *(Orchestrateur, moment A, D-271.)*
- **Relecture de la sous-étape 4a, réserves m1 à m3** : **m1**, l'export d'une ligne annulée dit « Dépassement à expliquer » ; **m2**,
  l'explication « N lignes dont la valeur saisie est relevée au payé » est comptée sur toutes les lignes alors qu'elle doit suivre le
  filtre du lecteur partiel (D12) ; **m3**, la méthode d'exemple garde les libellés « Reste à engager », « Montant engagé » et
  « Montant réalisé ». *(Orchestrateur, moment A, D-271.)*

### Règles de D-271, telles qu'elles s'appliquent

- Un payé au-delà du commandé (payé sans commande compris, D-270 réponse 12) est **toujours** en alerte, que la méthode désigne un champ
  de cause ou non (réponse 1). *(Orchestrateur, moment A, D-271.)*
- La **cause**, le **coût** du dépassement et la marque **« vu »** sont des données **de l'outil**, portées par la ligne du budget, pas des
  champs de la méthode ; elles suivent le droit de lecture et d'écriture de la ligne (règle des fuites, D-267). *(Orchestrateur, moment A, D-271.)*
- La méthode dit seulement si la cause est **obligatoire** ; ce choix règle la **durée de l'alerte** (réponse 2) : obligatoire, l'alerte
  « dépassement à expliquer (N €) » reste jusqu'à la saisie de la cause ; facultative, l'alerte « dépassement de N € » reste jusqu'à la
  cause ou jusqu'à la marque « vu ». *(Orchestrateur, moment A, D-271.)*
- Une méthode qui ne dit rien : cause **facultative** (réponse 4) ; une ancienne méthode qui désigne déjà un champ de cause : facultative
  aussi, et la cause déjà écrite dans l'ancien champ reste lue et affichée (réponse 7). *(Orchestrateur, moment A, D-271.)*
- Une cause écrite ou un « vu » valent pour le dépassement calculé (payé − commandé) du **moment du geste** : l'alerte revient, pour la
  somme nouvelle, si ce dépassement grandit (réponses 3 et 6) ; rien ne revient s'il baisse. *(Orchestrateur, moment A, D-271.)*
- Rien n'est jamais bloqué. *(Orchestrateur, moment A, D-271.)*
- Les méthodes de la bibliothèque reçoivent **tout de suite** des versions nouvelles aux mots « Montant commandé », « Montant payé »,
  « Reste à commander » (réponse 5) : lot D-271 de la fiche METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS, avec la table commune du point 5. *(Orchestrateur, moment A, D-271.)*
- Une cause écrite dans un ancien champ sans montant gardé ne vaut pas pour un dépassement plus grand : l'alerte revient (réponse 8). *(Orchestrateur, moment A, D-271.)*
- Dans l'outil, « engagé » devient « commandé » et « réalisé » devient « payé » pour les montants du budget, partout : écran, exports,
  Studio (réponse 9 ; partie « Mots de l'outil » ci-dessous). *(Orchestrateur, moment A, D-271.)*

### Questions de la fiche que D-271 répond

- La question 15 de cette fiche est marquée « Répondue (D-271, réponse 1) » dans « Questions au propriétaire ». *(Orchestrateur, moment A, D-271.)*
- Les questions 16 à 18, nées de la relecture de la rédaction perdue, ne sont pas dans cette fiche (texte perdu avec la machine) ; cette
  section applique les réponses 2 (durée de l'alerte), 3 et 6 (somme gardée, retour à la hausse), 4 (défaut facultatif), 5 (mots de la
  bibliothèque, par le lot de METHODES) et 7 (anciennes méthodes facultatives, ancienne cause lue). *(Orchestrateur, moment A, D-271.)*
- Les deux points laissés ouverts après la relecture du moment A sont répondus : l'ancienne cause sans somme gardée (réponse 8, point 3
  « Anciennes méthodes ») et les mots propres de l'outil (réponse 9, partie « Mots de l'outil »). *(Orchestrateur, moment A, D-271.)*

### Constat sur le code réel (vérifié sur `16c6c1fab`)

**Cause et coût aujourd'hui.** *(Orchestrateur, moment A, D-271.)*

- La cause et le coût du dépassement sont des **champs de la méthode**, désignés par `overrunCauseField` (champ `longtext`) et
  `overrunCostField` (champ `number`) : schéma `src/core/finance/config.ts` l. 26-30, contrat `src/core/contracts/api/finance.ts`
  l. 40-43. *(Orchestrateur, moment A, D-271.)*
- Le contrôle croisé **refuse** ces deux clés si le type ne suit pas à la fois le commandé et le payé, et refuse un champ absent ou du
  mauvais type (`config.ts` l. 93-101 : refus l. 98-99, type l. 100) : une méthode dont le champ désigné a disparu est refusée en entier.
  *(Orchestrateur, moment A, D-271.)*
- Le dépassement est lu par `linePaidOverrun` (`src/core/finance/budget-outlook.ts` l. 76-87) : coût saisi lu dans `overrunCostField`
  (l. 84), cause lue dans `overrunCauseField` (l. 85), « expliqué » = cause non vide (l. 86). *(Orchestrateur, moment A, D-271.)*
- **L'alerte n'existe que si le type désigne un champ de cause** : `paidOverrunToExplain` (l. 89-96, condition `!!cfg?.overrunCauseField`
  l. 95), choix de la session 4a (question 15) **contraire à D-271** (réponse 1 : « dans tous les cas il faut une alerte »). Aucune méthode
  de la bibliothèque ne désigne ce champ : leurs lignes payées au-delà du commandé n'ont aujourd'hui aucune alerte. *(Orchestrateur, moment A, D-271.)*
- Message unique `paidOverrunMessage` (l. 98-101) : « … — dépassement à expliquer (coût N €) », N = coût retenu ; aucune forme
  « dépassement de N € ». *(Orchestrateur, moment A, D-271.)*
- **Aucune marque « vu », aucune somme gardée, aucune notion de cause obligatoire** : ni dans le schéma, ni dans le calcul, ni dans le
  contrat. Une cause écrite éteint l'alerte pour toujours, même si le dépassement grandit ensuite. *(Orchestrateur, moment A, D-271.)*
- L'alerte de ligne est ajoutée par `computeBudget` (`src/core/finance/budget.ts` l. 23 pour l'import, l. 215-218 pour l'alerte, sur les
  lignes comptées seulement, boucle l. 208), avec `kind: 'paid_overrun'`, seule valeur de `BudgetAlert.kind` (`finance.ts` l. 247-253,
  `kind` l. 252). *(Orchestrateur, moment A, D-271.)*
- Le contrat dit de `paidOverrun` « Jamais le texte de la cause » (`finance.ts` l. 135-140) : la cause, champ de la méthode, se lit dans la
  fiche de l'élément ; l'onglet Budget n'a aucun moyen de l'écrire ni de la montrer (`BudgetTab.tsx`, colonne « Alerte » l. 252-265 :
  libellé seulement). *(Orchestrateur, moment A, D-271.)*

**Lecture et écriture d'une valeur hors des champs du type.** *(Orchestrateur, moment A, D-271.)*

- `applyFieldPatch` (`src/core/domain/fields.ts` l. 83-99) refuse toute clé absente des définitions données (« Champ inconnu », l. 89-91). *(Orchestrateur, moment A, D-271.)*
- `readItem` (`src/backend/modules/core/items.ts` l. 149-156) relit **chaque** élément avec les seuls champs de son type (l. 153) et lève
  `WORKSPACE_INVALID` au moindre écart (l. 154) ; `get` (l. 129-133) et `list` (l. 135-147) passent par lui. Une ligne qui porterait une clé
  de l'outil ne se relirait plus, et toute la liste du projet tomberait avec elle (budget, portefeuille, migration, Kanban). *(Orchestrateur, moment A, D-271.)*
- `update` (à partir de la l. 299) applique la saisie avec les seuls champs du type (l. 315), refuse les champs calculés (l. 316) et recalcule les formules
  (l. 317) : une clé de l'outil y serait refusée. *(Orchestrateur, moment A, D-271.)*
- La migration de version d'un projet **perd** toute clé absente des champs du type cible : `migrateFieldValues`
  (`src/core/domain/migration.ts` l. 22-49, retrait l. 26-29), appelé par le plan (l. 211-212, perte inscrite dans `dataLoss`) et par
  l'exécution (`src/backend/modules/core/project-migration.ts` l. 266). Sans passage, migrer un projet vers une version nouvelle (par
  exemple les versions 2.2.0 du lot D-271 de la bibliothèque) effacerait la cause, le coût, la marque et la somme gardée. *(Orchestrateur, moment A, D-271.)*
- Historique : la fiche d'un élément et l'historique du projet nomment un champ par la définition du type, sinon montrent **la clé
  technique** (`src/renderer/features/projects/history-text.ts` l. 170 et 174 ; l. 266-268) ; le Journal écrit « Champ personnalisé »
  (`src/renderer/features/history/journal-labels.ts` l. 44-49 et 54). Il n'existe pas de `src/core/journal/journal-labels.ts`. *(Orchestrateur, moment A, D-271.)*
- Copies : la copie d'une carte (`src/core/domain/card-copy.ts` l. 40-45) et la copie d'un projet (`src/core/domain/project-copy.ts`
  l. 274-284) ne gardent que les champs du type : les données de l'outil ne sont pas copiées et rien n'est refusé. La recherche ne lit que
  les valeurs de rôle (`src/backend/modules/search/service.ts` l. 208-210). Une extension lit un élément sous la décision `items.get`
  (`src/backend/modules/extensions/reads.ts` l. 106-113), donc sous le droit de la ligne. *(Orchestrateur, moment A, D-271.)*
- Choix de la coordination (copies) : une copie de carte ou de projet garde le payé et le commandé, mais ni la cause, ni le coût saisi
  dans l'outil, ni la marque « vu », ni la somme gardée ; l'alerte réapparaît donc sur la copie, ligne nouvelle dont le dépassement n'a
  pas été traité. Un essai d'intégration le prouve (point 7). *(Orchestrateur, moment A, D-271.)*

**Droits.** *(Orchestrateur, moment A, D-271.)*

- Aucun droit par champ n'existe dans `src/backend/modules/access/service.ts` (vérifié : décisions par élément, par type ou par projet) :
  une valeur portée par `Item.fields` est lue et écrite exactement sous le droit de la ligne (`items.get`, `items.list`, `items.update`). *(Orchestrateur, moment A, D-271.)*
- Le budget d'un compte qui ne lit pas toutes les lignes est **recalculé** sur les seules lignes lues (`budgetOfReadLines`,
  `access/service.ts` l. 2166-2198, appelé l. 1812-1813) : totaux, alertes, explications et prévision ne viennent que d'elles. *(Orchestrateur, moment A, D-271.)*

**Réserves m1 à m3 sur la tête.** *(Orchestrateur, moment A, D-271.)*

- **m1 confirmé** : l'export écrit le libellé du dépassement pour **toute** ligne (`src/core/finance/budget-export.ts` l. 250), annulée
  comprise, alors que la même ligne dit « Exclue des totaux (annulée) » (l. 251) et n'a aucune alerte (`budget.ts` l. 208) ; l'écran, lui,
  le cache (`BudgetTab.tsx` l. 256, `!l.excluded && l.paidOverrun`). *(Orchestrateur, moment A, D-271.)*
- **m2** : l'explication est comptée dans `computeBudgetOutlook` sur les lignes comptées (`budget-outlook.ts` l. 219 et 226) ; sur la tête,
  le recalcul D12 la refait sur les seules lignes lues, ce que la relecture de 4a ne pouvait pas voir (branche de BAO-8 sans D12). **Aucun
  essai ne le prouve** : m2 se traite par un essai d'intégration (point 7), et par une correction si cet essai rougit. *(Orchestrateur, moment A, D-271.)*
- **m3 confirmé** : `src/core/finance/recommended.ts` l. 24 (« engagée puis réalisée »), l. 54 (« Montant engagé »), l. 59 (« Montant
  réalisé »), l. 82 et 84 (« Reste à engager », « restent à engager »), l. 112 et 114 (messages des transitions). *(Orchestrateur, moment A, D-271.)*
- **Aide « Comprendre les champs »** (relecture du moment A, m2) : `src/renderer/features/projects/fields-help.tsx` décrit l'exemple sous le
  titre « Budget : prévu, engagé, réalisé (exemple) » (l. 150), avec « Montant engagé : la somme commandée, pas encore payée » (l. 157,
  contraire à D-270, réponse 1 : le commandé comprend le payé), « Montant réalisé » (l. 160) et « Reste à engager … restent à engager »
  (l. 163-164) ; ce texte est lu par `tests/unit-web/ux-comprendre-les-champs.test.ts` (titre l. 151, attentes l. 155-156). *(Orchestrateur, moment A, D-271.)*

**IA.** *(Orchestrateur, moment A, D-271.)*

- Le contexte envoyé à une IA est une liste blanche : un élément n'y porte que les valeurs de classe des classes cochées
  (`src/backend/modules/providers/contexts/project.ts` l. 96 ; `classValuesOf`, `src/backend/modules/providers/contexts/classes.ts`
  l. 66-86), tirées des seuls champs du type (l. 73 et 80) ; IA-ANON relève les montants par la même fonction (`providers/anonymize.ts`
  l. 100). *(Orchestrateur, moment A, D-271.)*
- **Données de l'outil** : une clé de l'outil n'est pas un champ du type ; **la cause écrite dans l'outil ne part jamais**, ni le coût
  saisi dans l'outil, ni la marque, ni la somme gardée (choix prudent ; le payé et le commandé partent déjà avec la classe « montants »).
  *(Orchestrateur, moment A, D-271.)*
- **Anciens champs** (relecture du moment A, m6) : une cause écrite dans l'ancien champ, texte long du type, part avec la classe « texte
  long » quand elle est cochée (`classes.ts` l. 71-77), comme tout texte long de la méthode ; l'ancien champ de coût reste dans
  `AMOUNT_FIELDS` (l. 52), et un ancien champ de coût **orphelin** qui existe encore comme champ `number` du type (par exemple quand le
  type ne suit plus à la fois commandé et payé) part en « montants » (l. 79-84), parce que `amountFields` lit le bloc sans le contrôle
  croisé (l. 57-64). Dans les deux cas c'est une valeur de la ligne, envoyée sous le droit de la ligne et selon les classes choisies : pas
  une fuite. Choix de la coordination : **aucun passage sur la zone de l'IA** ; ces deux cas sont ajoutés à l'essai IA (point 7). *(Orchestrateur, moment A, D-271.)*

**Essais touchés, recalés sur `90f5d511e` (rejoués le 2026-11-24).** *(Orchestrateur, moment A, D-271.)*

- `npx vitest run tests/unit/finance.test.ts` : « 22 passed (22) » ; `npx vitest run tests/integration/baselines-cost.test.ts` :
  « 8 passed (8) ». Les deux sont **verts au départ** : la coordination les a alignés sur 4a (`c0e8e867`, BAO-8-D19). Sur `16c6c1fab`,
  avant cet alignement, ils étaient rouges (« 1 failed | 21 passed » et « 1 failed | 7 passed »). *(Orchestrateur, moment A, D-271.)*
- Le message de 4a attendu par `tests/unit/finance.test.ts` est à la **l. 137** (« … — dépassement à expliquer (coût 250 €) ») : il
  rougira à la relance, qui donne la forme facultative (« … — dépassement de 250 € »), et s'alignera sous CH-214.
  `tests/integration/baselines-cost.test.ts` **reste vert sans changement** (l. 186-187 retirent déjà les deux anciennes clés ; l'exemple
  ne les porte plus). *(Orchestrateur, moment A, D-271.)*
- Les libellés de la méthode d'exemple sont lus par des essais hors de BAO-8 : `tests/e2e/finance.spec.ts` l. 83,
  `tests/e2e/risks.spec.ts` l. 181, `tests/e2e/bao-6-graphiques.spec.ts` l. 132, 159, 185 et 243 (« Montant engagé ») ; l'aide de
  l'exemple est lue par `tests/unit-web/ux-comprendre-les-champs.test.ts` l. 151-156 (« Montant engagé », « Montant réalisé »). *(Orchestrateur, moment A, D-271.)*

### 1. Rangement des données de l'outil (proposition de la coordination)

- Quatre **clés réservées**, portées par `Item.fields` de la ligne du budget (aucune table, aucune colonne, aucune méthode d'API
  nouvelles) : *(Orchestrateur, moment A, D-271.)*
  - `outil_depassement_cause` : texte long, la cause écrite dans l'outil ; *(Orchestrateur, moment A, D-271.)*
  - `outil_depassement_cout` : nombre, le coût du dépassement saisi dans l'outil (vide : calculé) ; *(Orchestrateur, moment A, D-271.)*
  - `outil_depassement_vu` : booléen, la marque « vu » ; *(Orchestrateur, moment A, D-271.)*
  - `outil_depassement_traite` : nombre, la **somme gardée** = le dépassement calculé (payé − commandé) au moment où la cause a été écrite
    ou le « vu » posé. *(Orchestrateur, moment A, D-271.)*
- Ces clés sont déclarées par **une seule** aide pure, `budgetToolFields(def, typeKey)`, placée dans `src/core/finance/budget-outlook.ts`
  (fichier de BAO-8, exportée par `src/core/finance/index.ts`, qui réexporte déjà ce fichier) : quatre `FieldDef` (`longtext`, `number`,
  `boolean`, `number`), libellés « Cause du dépassement », « Coût du dépassement », « Dépassement vu », « Dépassement traité pour », pour
  **tout type budgétaire** ; une liste vide pour tout autre type. *(Orchestrateur, moment A, D-271.)*
- Choix de la coordination : « type budgétaire », pour cette aide, = un type nommé par un `typeKey` de la partie budget du bloc Finance
  de la méthode, **lue telle qu'écrite** (sans le contrôle croisé). Raison : une ligne qui porte déjà des clés de l'outil doit rester
  lisible même si un contrôle de la méthode change un jour ; sinon `readItem` refuserait tout le projet. *(Orchestrateur, moment A, D-271.)*
- **`budgetToolFields` ne lève jamais d'exception** (relecture du moment A, m1) : bloc Finance absent, partie budget absente ou qui n'est
  pas un objet, `types` qui n'est pas un tableau : liste vide ; une entrée qui n'est pas un objet ou dont `typeKey` n'est pas un texte est
  ignorée. Raison : un bloc de module invalide peut entrer par le relais ou le rejeu (`src/backend/modules/core/methods.ts` l. 799-800,
  « seul le relais (ou le rejeu) les laisse entrer ») ; une exception ferait tomber `readItem`, donc tout le projet. Essai et mutation
  nommés au point 7. *(Orchestrateur, moment A, D-271.)*
- Les clés sont lues et écrites sous le **seul droit de la ligne** : aucun filtre nouveau, aucun droit par champ (il n'en existe pas dans
  `src/backend/modules/access/service.ts`), aucun rôle changé. Un compte qui ne lit pas la ligne ne reçoit ni la cause, ni le coût, ni
  la marque, ni la somme gardée (la ligne entière lui est retirée, comme aujourd'hui). *(Orchestrateur, moment A, D-271.)*
- Constante de contrat **`BUDGET_LINE_TOOL_FIELDS`** (`src/core/contracts/api/finance.ts`) : les quatre clés, nommées une seule fois ;
  `budgetToolFields`, l'écran, l'export, l'historique et les essais la lisent (jamais une seconde liste, CH-12). *(Orchestrateur, moment A, D-271.)*
- Le contrôle de la méthode **refuse** une méthode dont un type budgétaire déclare un champ portant l'une de ces quatre clés (collision
  avec l'outil), avec un message qui le dit. *(Orchestrateur, moment A, D-271.)*

### 2. Lecture et écriture des clés de l'outil (bloquant B1 de la relecture perdue, corrigé)

- `readItem` relit chaque ligne avec les seuls champs du type et rejetterait une ligne qui porte une clé de l'outil (constat ci-dessus).
  Le passage **CH-211** couvre donc **les deux** endroits de `src/backend/modules/core/items.ts` : *(Orchestrateur, moment A, D-271.)*
  - **lecture** : `readItem` (l. 149-156 ; contrôle l. 153) ; *(Orchestrateur, moment A, D-271.)*
  - **écriture** : `update` (l. 315-317 : `applyFieldPatch`, `rejectComputed`, `applyFormulas`). *(Orchestrateur, moment A, D-271.)*
- Dans les deux, les définitions passées deviennent **les champs du type + `budgetToolFields(définition, type)`**, rien d'autre : aucune
  autre ligne de `items.ts`, ni `create`, ni `transition`, ni le contrat `Item` (titulaire BAO-2, CH-137), ni la méthode `items.update`
  ne changent. Une valeur de l'outil est contrôlée comme tout champ de son type déclaré (texte long, nombre, booléen) ; la règle des
  champs obligatoires (`missingRequired`, l. 319) reste sur les seuls champs du type. *(Orchestrateur, moment A, D-271.)*
- `create` n'est pas ouvert : les gestes de l'outil se font sur une ligne existante ; une copie ne porte pas les données de l'outil
  (constat). *(Orchestrateur, moment A, D-271.)*

### 3. Résultats attendus

**Alerte et durée.** *(Orchestrateur, moment A, D-271.)*

- Clé de méthode nouvelle, facultative, par type budgétaire : **`overrunCauseRequired?: boolean`** (« Cause du dépassement
  obligatoire »). Absente : cause **facultative** (réponse 4). Choix de la coordination : admise pour tout type budgétaire, sans effet
  tant que le type ne suit pas à la fois le commandé et le payé (même raison que la tolérance des clés anciennes du point 4 : une
  méthode n'est jamais refusée pour une clé sans objet). *(Orchestrateur, moment A, D-271.)*
- Toute ligne non annulée dont le payé dépasse le commandé (vide compté 0) d'un type qui suit les deux porte un dépassement, et une
  **alerte** dans `summary.alerts` (niveau `warning`, `itemId` de la ligne), **que la méthode désigne un champ de cause ou non** : *(Orchestrateur, moment A, D-271.)*
  - **cause obligatoire** (`overrunCauseRequired: true`) : `kind: 'paid_overrun'`, message « LB-3 « Licences » : payé 6 500 € au-delà
    du commandé 6 000 € — dépassement à expliquer (500 €) », jusqu'à la saisie de la cause ; *(Orchestrateur, moment A, D-271.)*
  - **cause facultative** (défaut) : `kind: 'paid_overrun_optional'`, message « LB-3 « Licences » : payé 6 500 € au-delà du commandé
    6 000 € — dépassement de 500 € », jusqu'à la cause ou la marque « vu ». *(Orchestrateur, moment A, D-271.)*
- Choix de la coordination : le montant du message est le **dépassement calculé** (payé − commandé) du moment, et non plus le coût retenu
  (choix de 4a) : c'est lui qui fait revenir l'alerte (réponses 3 et 6) ; un coût saisi plus petit ne doit pas cacher une hausse. Le coût
  (saisi ou calculé) reste montré sur la ligne et dans les exports. *(Orchestrateur, moment A, D-271.)*
- **Cause écrite, ou « vu » valable : plus d'alerte**, le dépassement reste montré sur la ligne. Pour une cause **obligatoire**, seul le
  geste « cause » vaut : aucun « vu » n'est proposé, et une marque « vu » posée quand la cause était facultative ne vaut plus si une version
  nouvelle de la méthode la rend obligatoire. *(Orchestrateur, moment A, D-271.)*
- Un coût saisi n'est pas un geste : il ne fait ni disparaître ni revenir l'alerte. *(Orchestrateur, moment A, D-271.)*

**Pour quelle somme vaut un geste (réponses 3 et 6).** *(Orchestrateur, moment A, D-271.)*

- Écrire la cause ou poser « vu » écrit aussi `outil_depassement_traite` = dépassement calculé du moment ; un **geste nouveau** remet cette
  somme au dépassement du moment. *(Orchestrateur, moment A, D-271.)*
- Le dépassement calculé **grandit** au-delà de la somme gardée : l'alerte **revient**, pour la somme nouvelle (vu pour 500 €, puis 800 € :
  « … — dépassement de 800 € ») ; la ligne dit « revenue : traitée pour 500 € ». Il **baisse** ou reste égal : rien ne revient, la somme
  gardée ne change pas (rien n'est écrit par l'outil à la lecture). *(Orchestrateur, moment A, D-271.)*
- Choix de la coordination : une cause ou un « vu » **de l'outil** sans somme gardée (écrits par un autre chemin que la boîte) ne valent
  pas : l'alerte reste, la boîte écrit toujours le geste et la somme ensemble. *(Orchestrateur, moment A, D-271.)*

**Anciennes méthodes (réponse 7).** *(Orchestrateur, moment A, D-271.)*

- Une méthode qui désigne `overrunCauseField` sans `overrunCauseRequired` : cause **facultative** ; la cause écrite dans l'ancien champ
  reste lue et affichée. *(Orchestrateur, moment A, D-271.)*
- **Règle du propriétaire (D-271, réponse 8)**, qui remplace le choix de la coordination écrit d'abord pour r3 (« l'alerte ne revient
  pas tant qu'aucun geste… ») : sans somme gardée, la cause de l'ancien champ est **montrée**, mais ne compte **pas** comme traitée.
  L'alerte (forme facultative « dépassement de N € » pour une ancienne méthode, réponse 7) est donc présente, une fois, jusqu'à un geste
  de l'outil — « vu », ou cause écrite ou confirmée dans l'outil — qui garde la somme ; ensuite la règle ordinaire s'applique (retour à
  la hausse, rien à la baisse). Exemple de la réponse 8 : cause écrite pour 500 € (payé 6 500 €, commandé 6 000 €) sans montant gardé,
  puis payé 6 800 € → alerte « dépassement de 800 € ». La règle est la même que le dépassement ait grandi ou non (l'outil ne sait pas
  pour quelle somme la cause avait été écrite) : choix simple et prudent de la coordination, lu dans l'option de la réponse 8 (« revient
  une fois ; on marque « vu » ou on réécrit la cause »). L'info-bulle dit « cause d'un ancien champ, à confirmer dans l'outil ». Ce cas
  ne touche que les données d'avant cette relance. *(Orchestrateur, moment A, D-271.)*

**Écran, exports, portefeuille, tableau de bord.** *(Orchestrateur, moment A, D-271.)*

- Rien n'est bloqué ; payé, commandé et reste à commander toujours montrés (D-269), par ligne et au total. *(Orchestrateur, moment A, D-271.)*
- **Écran** (onglet Budget) : sur la ligne, l'état du dépassement (« Dépassement à expliquer (500 €) », « Dépassement de 500 € »,
  « Dépassement expliqué », « Dépassement vu », « revenue : traitée pour 500 € », ancienne cause montrée avec l'info-bulle « cause d'un
  ancien champ, à confirmer dans l'outil », D-271 réponse 8) ; un bouton « Écrire la cause… » ouvre une **boîte de dialogue** (cause en
  texte long, préremplie par l'ancienne cause s'il y en a une, pour la confirmer ; coût facultatif ; rappel du payé, du commandé, du
  reste à commander et du dépassement calculé) ; un bouton « Marquer vu » pour une cause facultative seulement. Boutons montrés seulement si le projet est
  modifiable et si l'aperçu des droits (lu sans trace) accorde `items.update` ; un refus du serveur est dit dans la boîte, rien n'est perdu.
  La boîte relit la ligne (`items.get`) pour son `rev`, tire la somme à garder de l'aide partagée du noyau (jamais un second calcul) et écrit
  le geste par `items.update` avec ce `rev` ; une ligne changée entre-temps : refus de version, la boîte le dit et relit. *(Orchestrateur, moment A, D-271.)*
- **Exports** (budget en PDF et Excel) : colonnes « Cause du dépassement » (texte), « Coût du dépassement », « Origine du coût du
  dépassement » (texte : saisi dans l'outil, ancien champ, calculé) et « Dépassement vu » (« Oui » ou « — »), à côté de « Dépassement du
  commandé ». « Coût du dépassement » est une **vraie cellule nombre** au format de la devise du budget dans le classeur (D-267, réponse 2,
  comme les autres montants), jamais un texte ; l'origine reste dans sa colonne texte à part (relecture du moment A, m7). Libellé de
  l'alerte par `kind` : « Dépassement à expliquer » (`paid_overrun`), « Dépassement du commandé » (`paid_overrun_optional`, choix de la
  coordination). **m1** : une ligne annulée écrit « — » dans ces cinq colonnes, comme l'écran. *(Orchestrateur, moment A, D-271.)*
- **Portefeuille** : la même alerte, des deux sortes, dans l'info-bulle (CH-212), message égal à celui de `computeBudget` ; `overrun`
  inchangé (alerte de niveau `warning`). La marque visible reste à la seconde moitié (CH-169, CH-171, CH-172). *(Orchestrateur, moment A, D-271.)*
- **Tableau de bord** : l'encart « Budget » (`BudgetCockpitCard.tsx`, non modifié) montre les deux sortes par `summary.alerts` ; l'export
  du tableau de bord les nomme par `kind` (CH-213). *(Orchestrateur, moment A, D-271.)*
- Partout la reconnaissance se fait **par `kind`, jamais par le texte** (titre piégé : une ligne sans dépassement dont le titre contient
  « dépassement de » ou « dépassement à expliquer » ne reçoit aucune marque). *(Orchestrateur, moment A, D-271.)*
- **m2** : un lecteur partiel lit l'explication « N lignes dont la valeur saisie est relevée au payé » comptée sur ses seules lignes
  (essai du point 7). **m3** : traité par la table du point 5. *(Orchestrateur, moment A, D-271.)*
- Historique : la fiche de la ligne, l'historique du projet et le Journal nomment les quatre clés par leur libellé (CH-218), jamais par la
  clé technique. *(Orchestrateur, moment A, D-271.)*
- Migration de version : les quatre clés sont gardées quand le type reste budgétaire dans la version cible (CH-215) ; sinon elles sont
  inscrites dans les pertes du plan, comme tout champ retiré. *(Orchestrateur, moment A, D-271.)*

### 4. Anciennes données

- La cause écrite dans le champ désigné par `overrunCauseField` reste **lue et montrée tant que la cause de l'outil est vide** (réponse 7) ;
  sans somme gardée, elle ne compte pas comme traitée (réponse 8, point 3). *(Orchestrateur, moment A, D-271.)*
- Choix de la coordination (relecture du moment A, m4 ; la réponse 7 ne parle que de la cause) : le coût écrit dans le champ désigné par
  `overrunCostField` est lu de même, en repli, **tant que le coût de l'outil est vide**. *(Orchestrateur, moment A, D-271.)*
- Ni l'une ni l'autre valeur n'est effacée ni copiée sans geste ; une valeur écrite par l'outil l'emporte ensuite (`causeSource` et
  `costSource` le disent). *(Orchestrateur, moment A, D-271.)*
- Les deux clés restent admises par le schéma, commentées « anciennes, lues en repli (D-271) » ; le Studio ne les propose plus (CH-216)
  mais les **garde** à la réédition d'une méthode qui les porte ; l'édition guidée montre une ligne « Ancien champ de cause : « … » (lu en
  repli) » (et de même pour le coût), sans bouton. *(Orchestrateur, moment A, D-271.)*
- **Clé ancienne orpheline (réserve r3)** : si le champ désigné n'existe plus, n'a plus le bon type, ou si le type ne suit plus à la fois
  commandé et payé, la clé est **tolérée** — le contrôle de `src/core/finance/config.ts` (boucle l. 93-101) ne la refuse plus — et
  **ignorée** : ni lue, ni affichée, ni exportée ; le Studio dit « (ignoré) » sur sa ligne ; un essai le prouve. *(Orchestrateur, moment A, D-271.)*
- La méthode d'exemple (`src/core/finance/recommended.ts`) ne désigne plus ces clés (l. 141-142 retirées) et perd ses champs
  `cout_depassement` et `cause_depassement` (l. 67-79) ; `overrunCauseRequired` est absent de l'exemple (cause facultative). *(Orchestrateur, moment A, D-271.)*

### 5. Table commune des mots

La même table sert à `src/core/finance/recommended.ts` (cette relance) et au lot D-271 de la fiche METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS ;
elle est recopiée mot pour mot dans les deux fiches, et un essai de chaque lot la vérifie mot pour mot. Établie en lisant `recommended.ts`
et les dix méthodes sources de la bibliothèque (`*-2.1.0.ts`, `*-1.1.0.ts`). Remplacement exact, sensible à la casse ; les clés des champs
(`montant_engage`, `montant_realise`, `reste_a_engager`) ne changent jamais. *(Orchestrateur, moment A, D-271.)*

| N° | Texte ancien (exact) | Texte nouveau (exact) | Où (bibliothèque : chaque méthode source ; exemple : `recommended.ts`) |
|---|---|---|---|
| 1 | `Montant engagé` | `Montant commandé` | libellé du champ `montant_engage` (bibliothèque ; exemple l. 54) |
| 2 | `Montant réalisé` | `Montant payé` | libellé du champ `montant_realise` (bibliothèque ; exemple l. 59) |
| 3 | `engagée puis réalisée` | `commandée puis payée` | description du type `ligne_budgetaire` (bibliothèque ; exemple l. 24) |
| 4 | `le montant engagé` | `le montant commandé` | message de la condition de la transition « Commander » (bibliothèque ; exemple l. 112) |
| 5 | `le montant réalisé` | `le montant payé` | message de la condition de la transition « Payer » (bibliothèque ; exemple l. 114) |
| 6 | `Reste à engager` | `Reste à commander` | libellé du champ calculé `reste_a_engager` (exemple l. 82 seulement) |
| 7 | `− montant engagé` | `− montant commandé` | description du champ `reste_a_engager` (exemple l. 84 seulement) |
| 8 | `restent à engager` | `restent à commander` | même description (exemple l. 84 seulement) |

- Décompte vérifié sur la tête : chaque méthode source de la bibliothèque contient exactement cinq occurrences (lignes 1 à 5 de la table) ;
  « Reste à engager » n'existe que dans l'exemple. Les autres mots voisins restent (« Réalisé, à revoir », « Déclarer réalisé », « Bilan
  après réalisation », « Équipe de réalisation », « Somme commandée, déjà payée comprise », « Somme réellement payée ») : ils ne disent pas
  un montant du budget ou sont déjà justes. *(Orchestrateur, moment A, D-271.)*
- Les mots propres à l'outil (`MEASURE_NAME` de `budget.ts`, messages « total engagé », rôles du Studio, aide « Comprendre les champs »,
  messages de `config.ts`, portefeuille, points de suivi…) ne sont pas dans cette table : D-271, réponse 9, les change aussi ; ils sont
  traités au point 11 « Mots de l'outil ». *(Orchestrateur, moment A, D-271.)*

### 6. Découpage, niveau et fichiers

- Une seule session, **niveau 1, Opus 5.5, effort moyen**. *(Orchestrateur, moment A, D-271.)*
- **Fichiers attribués (seuls modifiables)** : `src/core/finance/budget-outlook.ts` ; `src/core/finance/budget.ts` (**alertes seulement** :
  l'import l. 23 et l'alerte de ligne l. 215-218 ; et, pour le point 11, `MEASURE_NAME` l. 26 et le message l. 213 ; rien d'autre) ; `src/core/finance/budget-export.ts` ;
  `src/renderer/features/finance/BudgetTab.tsx` ; `src/renderer/features/finance/BudgetOutlook*.tsx` ;
  `src/renderer/features/finance/BudgetOverrun*.tsx` (nouveau, si la boîte est extraite) ; essais `bao8-*` (unit, unit-web, intégration,
  e2e) ; `tests/fixtures/bao8/**` ; cette fiche. *(Orchestrateur, moment A, D-271.)*
- **Fichiers partagés (ajouts annoncés au journal)** : *(Orchestrateur, moment A, D-271.)*
  - `src/core/finance/config.ts` : clé `overrunCauseRequired` dans `BudgetTypeConfigSchema` (l. 17-31) ; refus des quatre clés de l'outil
    comme clés de champ d'un type budgétaire ; tolérance des clés anciennes orphelines dans la boucle l. 93-101 (lignes écrites par BAO-8 à
    l'étape 4a, donc modifiables par elle) ; rien dans la partie charge. Pour le point 11, **exception accordée** sur les lignes d'E
    (clos) l. 85-86, 99 et 144 : les mots seulement. *(Orchestrateur, moment A, D-271.)*
  - `src/core/finance/recommended.ts` : **exception accordée** pour les lignes de la table commune (l. 24, 54, 59, 82, 84, 112, 114) ;
    champs l. 67-79 et clés l. 141-142 retirés ; rien d'autre. *(Orchestrateur, moment A, D-271.)*
  - `docs/guide/06-risques-budget.md` : **même exception que 4a**, pour « ## Budget » (l. 102-105), le paragraphe « Dépassement à
    expliquer » de « Prévision du budget » (l. 150-160), « Exporter le budget » (colonnes nouvelles) et « ## Au tableau de bord »
    (l. 586-588) ; aucune phrase des sections de BAO-5, BAO-10, BAO-22 ou BAO-24. Pour le point 11, la même exception couvre aussi
    l. 111 (« Graphiques du budget », section de BAO-6, clos) : les mots seulement. *(Orchestrateur, moment A, D-271.)*
  - `src/renderer/features/finance/finance.css` (relecture du moment A, m8) : la part partagée n'admet aujourd'hui que des classes
    nouvelles préfixées `finance-outlook-` et `finance-export-` (« Fichiers partagés » de cette fiche) ; le préfixe `finance-overrun-`
    n'y est pas admis. Ajout borné accordé par cette relance : des classes nouvelles préfixées `finance-overrun-`, **seulement** si la
    boîte de dialogue ou la ligne en ont besoin ; aucune classe existante modifiée ; annoncées au journal. *(Orchestrateur, moment A, D-271.)*
- **Contrat** `src/core/contracts/api/finance.ts` (zone COORD, contrat du module) : **BAO-8 seul titulaire** ; ajouts de la liste du point 10
  et commentaires dits ; aucune autre ligne. *(Orchestrateur, moment A, D-271.)*
- **Passages bornés** (zone COORD sauf mention ; chacun « rien d'autre ») : *(Orchestrateur, moment A, D-271.)*
  - **CH-211** — `src/backend/modules/core/items.ts` : `readItem` (l. 149-156, contrôle l. 153) et `update` (l. 315-317) ; définitions =
    champs du type + `budgetToolFields` (point 2). **Annonce P-6 écrite** au journal de BAO-2 le 2026-11-24 (titulaire du contrat `Item`,
    CH-137, passages sur ce fichier). *(Orchestrateur, moment A, D-271.)*
  - **CH-212** — `src/core/portfolio/indicators.ts` (fonction `UC21.indicateurs`, F clos) : `BudgetLineLite` (l. 293-304), préparation des
    lignes (l. 429-439, dont l. 437-438) et alerte de `budgetIndicator` (l. 352) tirées de la même aide partagée que `computeBudget`
    (présence, `kind`, message ; la ligne légère garde le `kind`, jamais la cause, ni la marque, ni la somme gardée) ; même ordre que
    `computeBudget`. Rejoue `tests/integration/portfolio-bench.test.ts`, `tests/unit/portfolio.test.ts`, `tests/integration/portfolio.test.ts`. *(Orchestrateur, moment A, D-271.)*
  - **CH-213** — `src/core/documents/dashboard-print.ts` (BAO-16, actif) : le libellé de l'alerte du budget (l. 196) par `kind`, par la
    même aide de libellé que l'export du budget (exportée par `budget-export.ts`, aucune seconde table) ; « Seuil d'alerte » et
    « Dépassement » inchangés pour les autres alertes. **Annonces P-6 écrites** le 2026-11-24 aux journaux de BAO-16 (titulaire du
    fichier) et de BAO-7 (passage CH-153). Rejoue les essais
    `bao-16-*` du tableau de bord et `bao8-classeur-egalite`. *(Orchestrateur, moment A, D-271.)*
  - **CH-214** — attentes d'essais existants hors de BAO-8, **seulement** si un rejeu les montre rouges à cause de cette relance (mots de
    la méthode d'exemple et de son aide, alerte toujours présente) ; liste écrite au journal **avant** de les modifier ; aucun autre
    changement d'essai. Connus : `tests/unit/finance.test.ts` l. 137 (message de 4a, à mettre à la forme facultative ; vert au départ,
    aligné par `c0e8e867`), `tests/e2e/finance.spec.ts` l. 83, `tests/e2e/risks.spec.ts` l. 181, `tests/e2e/bao-6-graphiques.spec.ts`
    l. 132, 159, 185 et 243 (« Montant commandé », « Montant payé »), `tests/unit-web/ux-comprendre-les-champs.test.ts` l. 151-156
    (titre et attentes de l'aide de l'exemple, relecture du moment A, m2). `tests/integration/baselines-cost.test.ts` reste vert sans
    changement. Étendu par le point 11 (e) aux attentes qui citent les mots propres de l'outil (D-271, réponse 9). Essais de chantiers
    clos ou de la zone COORD seulement ; un essai d'un chantier actif qui
    rougit : demande au coordinateur, sans le modifier. *(Orchestrateur, moment A, D-271.)*
  - **CH-215** — migration de version (`UC14.migration`, `UC14.trait-perdu`, COORD) : `src/core/domain/migration.ts` (plan, l. 211) et
    `src/backend/modules/core/project-migration.ts` (exécution, l. 266) ; les définitions source et cible de `migrateFieldValues`
    deviennent champs du type + `budgetToolFields` de chaque version ; aucune autre ligne (le compte des événements, CH-194, CH-203 et
    CH-207 de COORD-FUITES-D268, n'est pas touché). **Annonce P-6 écrite** au journal de COORD-FUITES-D268 le 2026-11-24. Rejoue
    `tests/integration/sm06-changement-version.test.ts`, `tests/unit/migration-traits.test.ts`,
    `tests/integration/coord-d268-relance3-migration.test.ts` et `tests/integration/coord-d268-relance4-migration.test.ts`. *(Orchestrateur, moment A, D-271.)*
  - **CH-216** — `src/renderer/features/studio/ModulesEditor.tsx` (Studio) : retirer les deux listes de choix de 4a (l. 385-386) ; ajouter
    une case « Cause du dépassement obligatoire » (`overrunCauseRequired`, sur le modèle de la case l. 487-488) ; ajouter les lignes
    « Ancien champ de cause : « … » (lu en repli) » et « Ancien champ de coût : « … » (lu en repli) », ou « (ignoré) » pour une clé
    orpheline, sans bouton ; garder les deux clés à la réédition. Même numéro, `src/renderer/features/projects/fields-help.tsx` : (a)
    **obligatoire** (relecture du moment A, m2) : l'aide de l'exemple, titre l. 150 (« Budget : prévu, commandé, payé (exemple) »),
    l. 157 (« Montant commandé » : la somme commandée, **déjà payée comprise**, avec l'exemple de `recommended.ts`, D-270 réponse 1),
    l. 160 (« Montant payé ») et l. 163-164 (« Reste à commander » : prévu − commandé, « restent à commander »), mots de la table du
    point 5 ; les autres lignes de l'aide qui disent les mots propres de l'outil (l. 168, 173, 212-213, 246-247) sont au point 11
    (CH-221) ;
    (b) facultatif : une ligne qui dit que la cause s'écrit dans l'onglet Budget. Rejoue
    `tests/unit-web/ux-comprendre-les-champs.test.ts` (ses attentes l. 151-156 sous CH-214). *(Orchestrateur, moment A, D-271.)*
  - **CH-218** — libellés de l'historique (il n'existe pas de `src/core/journal/journal-labels.ts` ; fichiers réels) :
    `src/renderer/features/projects/history-text.ts` (`describeItemEvent`, aides `label` et `value` l. 170 et 174 ; branche `updated` de
    `describeProjectEvent`, l. 266-268) et `src/renderer/features/history/journal-labels.ts` (`fieldDef`, l. 44-49) : une clé de l'outil
    est nommée et sa valeur dite par la définition de `budgetToolFields` (« Cause du dépassement », « Dépassement vu : Oui ») ; rien
    d'autre. **Annonces P-6 écrites** le 2026-11-24 aux journaux de BAO-2 et de GANTT-LIENS, qui tiennent des passages dans
    `describeItemEvent` et `describeProjectEvent`. BAO-16 n'est pas annoncé (écart corrigé) : son seul passage sur ce fichier, BAO-16-R5,
    est le réexport de `PROPOSAL_SOURCE_LABELS` (l. 57), fait et intégré, et le registre ne lui donne pas ce fichier. Rejoue
    `tests/unit-web/bao2-historique.test.ts`, `tests/unit/gantt-liens-historique-portefeuille.test.ts`,
    `tests/unit-web/code-journal-libelles.test.ts` et `tests/unit-web/w4-1-journal-detail-libelles.test.ts`. *(Orchestrateur, moment A, D-271.)*
- CH-217 et CH-219 sont au lot D-271 de METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS ; aucun n'est touché par cette relance. Numéros vérifiés
  libres au registre et dans toutes les branches (`git grep` du 2026-11-24 ; CH-181 à CH-210 sont pris par COORD-FUITES-D268 et inscrits au
  registre par `57842cd9`). *(Orchestrateur, moment A, D-271.)*

### 7. Essais attendus (rouges d'abord, sortie gardée)

- **Unitaires** (nouveau `tests/unit/bao8-depassement-outil.test.ts`, valeurs écrites à la main ; `tests/unit/bao8-cout-final.test.ts`
  recalé) : cause obligatoire (« dépassement à expliquer (500 €) », `paid_overrun`, aucun « vu » qui vaille) et facultative (« dépassement
  de 500 € », `paid_overrun_optional`, « vu » qui vaut) ; méthode qui ne dit rien : facultative ; alerte présente même sans champ de cause
  (question 15) ; somme gardée écrite au geste ; retour à la hausse (vu pour 500 €, puis 800 € : alerte de 800 €, « revenue ») et rien à
  la baisse (500 € puis 300 €) ; geste nouveau qui remet la somme ; « vu » sans effet pour une cause obligatoire ; geste de l'outil sans
  somme : alerte gardée ; ancienne cause lue en repli et montrée, mais sans somme gardée l'alerte facultative reste présente (D-271, réponse 8 : cause
  écrite pour 500 €, payé 6 800 € → « dépassement de 800 € » ; même sans hausse, alerte présente) jusqu'à un geste de l'outil (« vu » ou
  cause confirmée), qui garde la somme, puis retour à la hausse ; ancien coût lu en
  repli, l'outil l'emporte ; clé orpheline (champ absent, mauvais type, type qui ne suit plus commandé et payé) : méthode acceptée, clé
  ignorée (ni lue, ni affichée, ni exportée) ; clé de l'outil déclarée comme champ d'un type budgétaire : refusée ;
  `overrunCauseRequired` sans effet sur un type qui ne suit pas les deux ; `budgetToolFields` : quatre définitions pour un type
  budgétaire, aucune pour un autre, quatre aussi quand le bloc Finance ne passe plus le contrôle croisé ; ligne annulée : aucune alerte et
  « — » dans les cinq colonnes de l'export (**m1**) ; titre piégé ; table commune vérifiée mot pour mot sur `recommended.ts` (nouveau
  `tests/unit/bao8-mots-budget.test.ts`). *(Orchestrateur, moment A, D-271.)*
- **Unitaires, suite (relecture du moment A)** : `budgetToolFields` sans exception sur un bloc mal formé (bloc Finance absent, partie
  budget qui n'est pas un objet, `types` qui n'est pas un tableau, entrée sans `typeKey` texte : liste vide ou entrée ignorée) (**m1**) ;
  export : « Coût du dépassement » écrit en cellule nombre au format de la devise, origine dans sa colonne texte (**m7**) ; aide de
  l'exemple (`fields-help.tsx`) sans « Montant engagé », « Reste à engager » ni « pas encore payée » (**m2**, unit-web). *(Orchestrateur, moment A, D-271.)*
- **Intégration** (nouveau `tests/integration/bao8-depassement-outil-equipe.test.ts` ; `bao8-depassement-equipe`, `bao8-montants-ia`
  recalés) : écriture et relecture des quatre clés par `items.update` puis `items.get` et `items.list` sous le droit de la ligne ; un compte
  qui ne lit pas la ligne ne reçoit ni la cause, ni le coût, ni la marque, ni la somme (`items.get`, `items.list`, `finance.budget`,
  `finance.exportBudget`, historique) ; un compte sans écriture ne peut pas les poser (refus, rien de changé) ; aucun `access.denied` en
  trop au Journal ; aucune clé de l'outil ni sa valeur dans le contexte de l'IA, classes toutes cochées, l'ancien champ de coût toujours
  « montants » ; **m2** : un lecteur partiel lit « N lignes dont la valeur saisie est relevée au payé » égal à celui d'un projet qui ne
  contiendrait que ses lignes ; migration vers une version où le type reste budgétaire : les quatre clés gardées, rien dans `dataLoss` ;
  vers une version sans ce type budgétaire : clés dans `dataLoss` ; égalité budget ↔ portefeuille des messages, deux sortes comprises ;
  export du tableau de bord : libellé par `kind`. *(Orchestrateur, moment A, D-271.)*
- **Intégration, suite (relecture du moment A)** : copie d'une carte et copie d'un projet qui portent une ligne au dépassement traité :
  payé et commandé copiés, ni cause, ni coût de l'outil, ni marque, ni somme gardée, alerte présente sur la copie (**m5**) ; IA, classes
  cochées : une cause écrite dans l'ancien champ part avec « texte long », un ancien champ de coût orphelin encore `number` part en
  « montants », la cause de l'outil jamais ; classes décochées : rien des deux (**m6**) ; une méthode au bloc Finance mal formé entrée
  par le relais : les éléments du projet se lisent encore (**m1**). *(Orchestrateur, moment A, D-271.)*
- **unit-web** (`bao8-depassement-ecran` recalé ou nouveau `bao8-depassement-outil-ecran`) : états de la ligne, boutons montrés selon la
  sorte et le droit, boîte de dialogue, ancienne cause montrée avec « à confirmer dans l'outil » et boîte préremplie (réponse 8), aucun « Reste à engager » ni « Montant engagé » ; libellés de
  l'historique (CH-218) : jamais la clé technique ; Studio (CH-216) : case, lignes « lu en repli » et « (ignoré) », listes retirées. *(Orchestrateur, moment A, D-271.)*
- **e2e sur le produit construit** (nouveau `tests/e2e/bao8-depassement-outil.spec.ts`, ou `bao8-budget-complet` recalé) : cause écrite
  **dans la boîte de l'onglet Budget** (plus par le pont), alerte disparue de l'onglet et de l'encart du tableau de bord ; « vu » posé sur
  une cause facultative ; payé augmenté dans la fiche de la ligne : l'alerte revient avec la somme nouvelle ; export relu ; projet en
  équipe : un compte qui ne lit pas la ligne ne voit ni la ligne ni sa cause. *(Orchestrateur, moment A, D-271.)*
- **Inchangés et verts** : `tests/integration/acces-fuites-listes.test.ts`, `tests/integration/acces-fuites-balayage-complet.test.ts`,
  `tests/unit/aud-3-trous.test.ts` ; `tests/integration/baselines-cost.test.ts` **reste vert**
  sans changement (aligné par `c0e8e867` ; il retire déjà les deux anciennes clés, que l'exemple ne porte plus). *(Orchestrateur, moment A, D-271.)*
- **Mutations nommées (toutes à tuer, chacune dans une copie jetée)** : (1) alerte seulement si un champ de cause est désigné (règle de 4a) ;
  (2) « vu » accepté pour une cause obligatoire ; (3) somme gardée ignorée (l'alerte ne revient pas à la hausse) ; (4) retour aussi à la
  baisse ; (5) somme non remise par un geste nouveau ; (6) repli de l'ancienne cause retiré ; (7) clé orpheline refusée, ou lue ; (8)
  `readItem` sans `budgetToolFields` ; (9) `update` sans `budgetToolFields` ; (10) clés de l'outil admises sur un type non budgétaire ; (11)
  alerte reconnue par son texte, ou sans `kind` ; (12) ligne annulée exportée avec son dépassement (m1) ; (13) recalcul du lecteur partiel
  retiré dans une copie de `access/service.ts` (m2 : l'essai rougit ; la copie n'est jamais gardée) ; (14) libellé `paid_overrun_optional`
  absent de l'export du tableau de bord ; (15) alerte facultative absente du portefeuille ; (16) migration qui perd les clés ; (17)
  historique qui montre la clé technique ; (18) un mot ancien gardé dans `recommended.ts` ; (19) geste de l'outil sans somme gardée
  compté comme traité ; (20) coût saisi qui éteint l'alerte ; (21) `budgetToolFields` qui lève sur un bloc Finance mal formé (`types`
  qui n'est pas un tableau) ; (22) coût du dépassement écrit en texte dans le classeur. Mutations (19) à (22) ajoutées après la relecture
  du moment A (m10, m1, m7) ; (23) cause d'un ancien champ sans somme gardée comptée comme traitée (D-271, réponse 8). La mutation (7) de 4a (« montant calculé dans le
  message malgré un coût saisi ») est **inversée** par le choix du point 3 : l'essai de 4a qui l'attendait est recalé. *(Orchestrateur, moment A, D-271.)*

### 8. Règles de la session

- Aucune dépendance nouvelle ; le produit ne lit jamais une variable d'environnement d'essai ; ni tolérance ni retentative dans les
  essais ; onglets d'un projet dans les e2e seulement par `ongletProjet` / `ongletsProjet` ; un seul titulaire par contrat ; pas de
  seconde implémentation d'une aide partagée (CH-12) ; pas de `git stash` ; un seul vitest à la fois ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`. *(Orchestrateur, moment A, D-271.)*
- Jamais touchés : `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `docs/CONTRACTS.md`, `src/core/access/catalog.ts`,
  `src/backend/modules/access/service.ts`, `src/backend/modules/finance/service.ts`. *(Orchestrateur, moment A, D-271.)*
- Aucun rôle ni droit changé, aucun filtre d'accès nouveau, aucune table ni méthode d'API nouvelle. *(Orchestrateur, moment A, D-271.)*
- Aucune décision métier : les règles de D-269, D-270, D-271 et les choix de la coordination écrits ici s'appliquent tels quels ; un cas non
  écrit va en question au propriétaire dans le journal, sans être tranché. *(Orchestrateur, moment A, D-271.)*
- Fin : journal de la fiche (UC, fichiers, commandes et décomptes, limites, demandes), `npm run typecheck`, `npm run lint:boundaries`,
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8`. *(Orchestrateur, moment A, D-271.)*

### 9. Dépendances

- Après 4a (relue, fusionnée dans l'assemblage local `07d11c34`, contenue dans `16c6c1fab`). **Avant 4b** : mêmes fichiers (`budget-outlook.ts`, `budget-export.ts`), une seule session à la
  fois ; 4b part de l'assemblage qui contient cette relance. *(Orchestrateur, moment A, D-271.)*
- La seconde moitié du portefeuille (CH-169, CH-171, CH-172) reste après le **moment C** de COORD-FUITES-D268 ; son moment A dira, par
  `kind`, quelle sorte d'alerte donne la marque visible. *(Orchestrateur, moment A, D-271.)*
- Lot D-271 de METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS : mêmes mots, fichiers distincts, aucun ordre imposé (annonce P-6 au journal). *(Orchestrateur, moment A, D-271.)*
- Point ouvert, non attribué : aucun essai ne montre aujourd'hui comment une copie partielle (`itemFromCopy`, `items.ts` l. 90-109) porte
  les clés de l'outil ; elles y suivent le droit de la ligne comme les autres valeurs ; la session le constate par un rejeu des essais de
  copie (`tests/integration/copies-*.test.ts`) et écrit une demande s'il rougit. *(Orchestrateur, moment A, D-271.)*

### 10. Contrats (à inscrire par la coordination au § 8 de `docs/CONTRACTS.md`)

Tous facultatifs, ajoutés sans modifier une ligne existante (sauf les commentaires dits) ; aucune méthode d'API nouvelle ; aucun
changement de `Item` ni de `items.update`. *(Orchestrateur, moment A, D-271.)*

- `BudgetTypeConfig.overrunCauseRequired?: boolean` (« Cause du dépassement obligatoire » ; absente : facultative). *(Orchestrateur, moment A, D-271.)*
- `BudgetTypeConfig.overrunCauseField` et `overrunCostField` **gardés** ; leurs commentaires (`finance.ts` l. 40-43) deviennent « anciens,
  lus en repli (D-271) ». *(Orchestrateur, moment A, D-271.)*
- `BUDGET_LINE_TOOL_FIELDS` : constante des quatre clés de l'outil (`outil_depassement_cause`, `outil_depassement_cout`,
  `outil_depassement_vu`, `outil_depassement_traite`). *(Orchestrateur, moment A, D-271.)*
- `BudgetLine.paidOverrun` : champs ajoutés `required: boolean`, `seen: boolean`, `causeText: string | null` (sous le droit de la ligne),
  `causeSource: 'tool' | 'method' | null`, `costSource: 'tool' | 'method' | 'computed'`, `treatedFor: number | null`, `returned: boolean` ;
  `computed`, `cost`, `entered`, `explained` gardés (`entered` : coût saisi dans l'outil ou l'ancien champ ; `explained` : cause écrite,
  outil ou ancien champ) ; commentaire l. 135-139 réécrit (la cause est rendue avec la ligne, sous son droit). *(Orchestrateur, moment A, D-271.)*
- `BudgetAlert.kind` : valeur ajoutée `'paid_overrun_optional'` (commentaire l. 251 réécrit) ; `'paid_overrun'` = cause obligatoire. *(Orchestrateur, moment A, D-271.)*
- Commentaire de `toCommit` (l. 141) : « Reste à commander » (mot seulement). *(Orchestrateur, moment A, D-271.)*

### 11. Mots de l'outil (D-271, réponse 9)

Règle du propriétaire (D-271, réponse 9 : « Oui, partout (Recommandé) ») : dans l'outil, « engagé » devient « commandé » et « réalisé »
devient « payé » pour les montants du budget, partout (écran, exports, Studio). Inventaire fait sur la tête `63975b123` (`grep` de
`engag` et `réalis` dans `src/` hors des méthodes fournies, et dans `docs/guide/`) ; chaque numéro de ligne y a été vérifié. *(Orchestrateur, moment A, D-271.)*

**(a) Inventaire : textes montrés à l'utilisateur, pour un montant du budget** *(Orchestrateur, moment A, D-271.)*

| Fichier (titulaire) | Lignes | Texte d'aujourd'hui | Passage |
|---|---|---|---|
| `src/core/finance/budget.ts` (BAO-8) | 26 (`MEASURE_NAME`), et ce qui en dépend : 141, 157-167, 191-204, 210, 332 | « engagé », « réalisé » dans « Total engagé », « Écart prévu − engagé », « le total engagé (…) dépasse… », « engagé 1 200 € supérieur au prévu », « Montant engagé » par défaut, libellés de la comparaison des références | fichier de BAO-8 |
| `src/core/finance/budget.ts` (BAO-8) | 213 | « montant engagé ou réalisé sans montant prévu » | fichier de BAO-8 |
| `src/core/finance/budget-outlook.ts` (BAO-8) | 238-239, 244-245, 252-253, 259 | « prévu − engagé », « engagé − réalisé », « ligne engagée au-delà du prévu », « le réalisé dépasse l'engagé », « le prévu et l'engagé », « l'engagé et le réalisé » | fichier de BAO-8 |
| `src/core/finance/budget-export.ts` (BAO-8) | 251 | « Dépassement (engagé, réalisé) » | fichier de BAO-8 |
| `src/renderer/features/finance/BudgetTab.tsx` (BAO-8) | 254 | « Dépassement (engagé, réalisé) » | fichier de BAO-8 |
| `src/core/finance/config.ts` (partagé ; lignes d'E, clos) | 85-86, 99, 144 | rôles « Montant engagé », « Montant réalisé » des messages ; « le montant engagé (commandé) et le montant réalisé (payé) » ; « (prévu, engagé ou réalisé) » | exception accordée (point 6) |
| `docs/guide/06-risques-budget.md` (partagé) | 102-103, 111 | « montants prévu, engagé, réalisé » ; « le prévu, l'engagé et le réalisé » (section « Graphiques du budget », BAO-6, clos) | exception accordée (point 6) |
| `src/renderer/features/studio/ModulesEditor.tsx` (COORD) | 376-377 | rôles « Montant engagé », « Montant réalisé » | **CH-220** |
| `src/renderer/features/projects/fields-help.tsx` (COORD) | 168, 173, 212-213, 246-247 | « le total engagé (ou réalisé) » ; « « Commander » exige le montant engagé ; « Payer » exige le montant réalisé » ; badges de rôle « engagé », « réalisé » ; « Engagé : champ… », « Réalisé : champ… » | **CH-221** |
| `src/core/portfolio/indicators.ts` (F clos, COORD) | 306 (`MEASURE_FR`), 350, 555, 566 | mêmes messages que `budget.ts` ; « prévu … · engagé … · réalisé … » ; « Projets dont l'engagé ou le réalisé dépasse le prévu » | **CH-222** |
| `src/renderer/features/portfolio/IndicatorsPanel.tsx` (F clos, COORD ; accord de BAO-7) | 249, 255-256 | « Budget prévu …, engagé …, réalisé … » ; « Engagé … », « Réalisé … » | **CH-223** |
| `src/core/documents/portfolio-print.ts` (BAO-16) | 80 | colonnes « Budget engagé », « Budget réalisé » de l'export du portefeuille | **CH-224** |
| `src/core/reports/report-values.ts` (BAO-7) et `docs/guide/15-communications.md` (section de BAO-7) | 49 ; guide l. 289 | ligne d'écart du budget du point de suivi « prévu …, engagé …, réalisé … » ; « totaux prévu, engagé et réalisé du budget » | **CH-225** |
| `src/renderer/features/projects/BaselinesTab.tsx` (passage de PIL) | 77 | « Total engagé », « Total réalisé » (comparaison des références) | **CH-226** |
| `src/core/providers/data-classes.ts` et `docs/guide/12-connecteurs-assistants.md` (zone `providers`, IA-REF seul responsable actif, CH-127) | 59 ; guide l. 580 et 747 | classe « Montants » : « les montants prévu, engagé et réalisé des lignes budgétaires… » ; exemple « le reste à engager : prévu moins engagé » | **CH-227** |
| `docs/guide/04-projets-vues.md` (COORD) | 59 | « prévu, engagé, réalisé… » (aide « Comprendre les champs ») | **CH-228** |
| `src/core/procurement/budget-feed.ts` (BAO-10) | 56 ; 57 (ajoutée après la réponse 10) | « Engagé selon les pièces » (commandes liées à la ligne) ; « réalisé selon les pièces » (factures liées) | **CH-229** |
| `src/core/procurement/recommended.ts` (BAO-10 ; ajouté après la contre-relecture, R1) | 60 | description du champ « Ligne budgétaire » d'une pièce : « … que cette pièce engage ou réalise » | **CH-229** |
| `src/core/finance/earned-value.ts` (BAO-24 ; ajouté après la réponse 11) | 205, 210, 215, 220 ; 429-438 ; 467-471 | « réalisé annulé », « réalisé sans montant », « réalisé sans date d’une tâche comptée », « réalisé sans avancement » ; « réalisé compté au coût réel », « réalisé sans date, non compté », « réalisé daté après le …, non compté » ; « plus le réalisé des lignes budgétaires », « de réalisé d’éléments écartés », « un réalisé sans date n’est pas compté » | **CH-230** |

Tableau vérifié sur `63975b123` ; la l. 57 de `budget-feed.ts` et les lignes de `earned-value.ts`, ajoutées après les réponses 10 et
11, sont vérifiées sur `de434a3bc`, et la l. 60 de `recommended.ts` sur `31d3ccc8a` (seuls textes montrés de `src/core/procurement/**`
qui disent « engag » ou « réalis » : ces trois lignes et `config.ts` l. 157) (les commentaires de `earned-value.ts`, l. 9, 26-28, 40, 61, 63, 67, 92, 96, 98, 248, 258 et 423, ne
sont pas montrés : non exigés, et hors du passage). Les commentaires du code qui disent ces mots (`BudgetCockpitCard.tsx` l. 2, `BudgetChart.tsx` l. 2,
`BudgetOutlookSection.tsx` l. 41, `components/chart/model.ts` l. 86, `contexts/classes.ts` l. 7, `reports/service.ts` l. 480,
`reports/migrations.ts` l. 12, contrats `finance.ts` l. 50, 141, 269, `portfolio.ts` l. 90, `procurement.ts` l. 273) ne sont pas montrés :
non exigés ; la session peut aligner ceux de ses fichiers et du contrat dont BAO-8 est titulaire, aucun autre. Choix de la coordination :
« engagée » et « engagées » d'une ligne deviennent « commandée » et « commandées » (« ligne commandée au-delà du prévu »). *(Orchestrateur, moment A, D-271.)*

**(b) Noms techniques inchangés** : `committedField`, `actualField`, `committed`, `actual`, `toCommit`, les clés d'explication
(`variance_committed`, `variance_actual`…), les clés des champs des méthodes (`montant_engage`, `montant_realise`, `reste_a_engager`),
les attributs `data-*` et les clés des ventilations ne changent pas ; une réponse ou un fichier lu par un poste plus ancien garde son sens. *(Orchestrateur, moment A, D-271.)*

**(c) Non changés, et cas douteux** *(Orchestrateur, moment A, D-271.)*

- Non changés, parce qu'ils ne parlent pas d'un montant payé du budget : « Réalisé valorisé » (temps passés × taux, étape 3 :
  `budget-outlook.ts` l. 333 et 379, `budget-export.ts` l. 203, guide 06 l. 225) ; la « charge réalisée » et le « réalisé » des temps passés
  (BAO-4 : `src/renderer/features/timesheets/**`, `src/core/timesheets/**`, guide 06 l. 498-534) ; les points « engagés » d'un sprint
  (BAO-19 : `SprintsTab.tsx`, guide 04 l. 1121-1123) ; un changement « Réalisé, à revoir » d'une méthode ; les noms de colonnes d'un
  fichier importé (« Engagé », « Mandaté »), qui sont des données de la personne. *(Orchestrateur, moment A, D-271.)*
- Non changé non plus (contre-relecture, R1) : « un devis n’engage rien » (`src/core/procurement/config.ts` l. 157, message du contrôle de
  la configuration des achats, BAO-10) : sens général « n'oblige à rien », pas un montant du budget. *(Orchestrateur, moment A, D-271.)*
- **« Réalisé selon les pièces » : répondu (D-271, réponse 10 ; question 19)** — lecture de la coordination, dite au propriétaire (D-271) ; ce qui suit n'est pas une règle
  confirmée : le mot est « facturé selon les pièces », et la part payée reste visible à côté : facturé ne vaut jamais payé. *(Orchestrateur, moment A, D-271.)*
  - **Vérifié sur la tête `de434a3bc`** : le module des achats ne connaît pas le paiement d'une facture. `ProcurementPieceTypeConfig`
    (`src/core/contracts/api/procurement.ts` l. 63-80) n'a aucun champ de date de paiement (seulement `dateField`, `quoteField`,
    `orderField`…) ; le cycle des pièces (`src/core/procurement/recommended.ts` : en préparation, en cours, close, annulée) n'a aucun état
    « payée » ; `ProcurementFeedSource` ne porte que `itemId`, `ref`, `kind`, `amount` ; aucune branche non intégrée n'apporte
    `paymentDateField` ni `paidDate` (P-8, toutes les branches lues le 2026-11-24). *(Orchestrateur, moment A, D-271.)*
  - **Donc, aujourd'hui** (après la contre-relecture, R3) : l. 57 dit « facturé selon les pièces : 1 500 € (2 factures non annulées
    liées), dont payé : non connu » (CH-229). Le montant facturé est `actual` (l. 54), déjà calculé ; « dont payé : non connu » est un
    **choix de la coordination, en attendant l'étape 4 de BAO-10**. Rien n'est inventé : aucune facture n'est dite payée, aucune n'est dite
    non payée. *(Orchestrateur, moment A, D-271.)*
  - **Montant compté inchangé** (lecture de la coordination, dite au propriétaire (D-271)) : `actual` (l. 54) reste la somme des factures non annulées liées, `committed` et `sources` aussi ; seul le
    texte change. Sur la tête, cette explication n'est montrée nulle part (`procurementBudgetFeed` et `toBudgetExtra` ne sont appelés que
    par l'essai de BAO-10) : le branchement des pièces au budget, et donc ce qui compte dans le « payé » d'une ligne, reste celui de D-270,
    réponse 6 (une facture sans date de paiement reste dans le commandé), à l'étape 4 de BAO-10 et à la sous-étape 4c de BAO-8 (CH-179). *(Orchestrateur, moment A, D-271.)*
  - **Dépendance : la part payée en montant** (lecture de la coordination, dite au propriétaire (D-271) ; forme cible : « facturé selon les pièces : 1 500 € (2 factures non
    annulées liées), dont payé : 1 000 € ») attend l'**étape 4 de BAO-10**, qui apporte la date de paiement des factures (demande **BAO-8-D15** : `paymentDateField` sur le type de
    facture, `paidDate` dans `ProcurementFeedSource`). Ce n'est pas la sous-étape 4c de BAO-8 : la date est un champ des fichiers de
    BAO-10, et `budget-feed.ts` est son fichier ; 4c lit ensuite cette date pour le réel par année. Quand `paidDate` existe, BAO-10
    remplace « non connu » par la somme des factures liées qui ont une date de paiement, dans le même texte. *(Orchestrateur, moment A, D-271.)*
- **« Réalisé » de la valeur acquise : répondu (D-271, réponse 11 ; question 20)** — lecture de la coordination, dite au propriétaire (D-271) ; ce qui suit, et les cinq points
  ci-dessous, ne sont pas des règles confirmées : « payé » seulement pour ce qu'on paie : les lignes du budget (achats, prestations avec devis et facture). Le coût de la masse salariale (temps passés × taux) n'est jamais dit « payé » : il
  garde « réalisé valorisé ». Le mot suit donc la **sorte** de l'élément, vérifiée ligne par ligne sur `de434a3bc` dans
  `src/core/finance/earned-value.ts` (CH-230) : *(Orchestrateur, moment A, D-271.)*
  - l. 205, 210, 215, 220 (clé `actual` de `REASON_TEXT`) : cette sorte est le réalisé valorisé **d'une tâche** (type l. 40 et 92 ; la
    seule entrée est `exclude('actual', 'undated', [a])`, l. 310, sur un montant de `t.actuals`) → « réalisé valorisé annulé »,
    « réalisé valorisé sans montant », « réalisé valorisé sans date d’une tâche comptée », « réalisé valorisé sans avancement » (pluriels :
    « réalisés valorisés … »). Les clés `task` et `line` de ce tableau ne disent pas « réalisé » : inchangées. *(Orchestrateur, moment A, D-271.)*
  - l. 435-437 (textes d'un élément écarté) : le même texte sert aux trois sortes ; le mot suit `e.kind` : `line` → « payé » (« payé
    compté au coût réel : 300 », « payé sans date, non compté : 300 », « payé daté après le 31/03/2026, non compté : 300 ») ; `task` et
    `actual` → « réalisé valorisé » (« réalisé valorisé compté au coût réel : 500 »…). La forme courte de la l. 436 pour `actual`
    (« 90, non compté ») est inchangée. *(Orchestrateur, moment A, D-271.)*
  - l. 467 : « réalisé valorisé daté jusqu’au … inclus » (tâches) **inchangé** ; « plus le réalisé des lignes budgétaires datées jusqu’à
    cette date » → « plus le payé des lignes budgétaires datées jusqu’à cette date ». *(Orchestrateur, moment A, D-271.)*
  - l. 469 et l. 471 mêlent les deux sortes (`excludedSpent`, l. 357-358, additionne le réalisé daté des tâches et des lignes écartées ;
    un montant sans date peut être d'une tâche ou d'une ligne) : choix de la coordination, sans mot nouveau, « dont 500 de réalisé
    valorisé ou de payé d’éléments écartés de la valeur acquise (…) » et « ; un réalisé valorisé ou un payé sans date n’est pas
    compté. » *(Orchestrateur, moment A, D-271.)*
  - Non changés : « Coût réel » (mot d'usage de la valeur acquise, et somme des deux sortes), « l’argent dépensé » (l. 481), les noms
    techniques (`actual`, `actualCost`, `countedActual`, `uncountedActual`, `kind`) et le calcul. *(Orchestrateur, moment A, D-271.)*

**(d) Passages bornés nouveaux** (numéros vérifiés libres au registre et dans toutes les branches le 2026-11-24 ; chacun « les mots
seulement, rien d'autre ») *(Orchestrateur, moment A, D-271.)*

- **CH-220** — `src/renderer/features/studio/ModulesEditor.tsx` l. 376-377 : « Montant commandé », « Montant payé ». Zone COORD (Studio),
  aucun titulaire actif. *(Orchestrateur, moment A, D-271.)*
- **CH-221** — `src/renderer/features/projects/fields-help.tsx` l. 168, 173, 212-213, 246-247 : « total commandé (ou payé) », « « Commander »
  exige le montant commandé ; « Payer » exige le montant payé », badges « commandé », « payé », « Commandé : champ… », « Payé : champ… ».
  Zone COORD, aucun titulaire actif ; prolonge CH-216. *(Orchestrateur, moment A, D-271.)*
- **CH-222** — `src/core/portfolio/indicators.ts` l. 306, 350, 555, 566 : `MEASURE_FR` et les messages, **mot pour mot comme `budget.ts`**
  (égalité de `tests/integration/portfolio-bench.test.ts`) ; « prévu … · commandé … · payé … » ; « Projets dont le commandé ou le payé
  dépasse le prévu ». F clos, zone COORD ; prolonge CH-212. *(Orchestrateur, moment A, D-271.)*
- **CH-223** — `src/renderer/features/portfolio/IndicatorsPanel.tsx` l. 249 et 255-256 : « commandé », « payé » dans le libellé lu et les
  deux montants. F clos, zone COORD ; BAO-7 tient un accord sur ce fichier (colonne « Météo ») : **annonce P-6 écrite** au journal de
  BAO-7 le 2026-11-24. *(Orchestrateur, moment A, D-271.)*
- **CH-224** — `src/core/documents/portfolio-print.ts` l. 80 : colonnes « Budget commandé », « Budget payé ». Fichier de BAO-16 : **annonce
  P-6 écrite** au journal de BAO-16 le 2026-11-24. *(Orchestrateur, moment A, D-271.)*
- **CH-225** — `src/core/reports/report-values.ts` l. 49 (ligne d'écart du budget du point de suivi : « prévu …, commandé …, payé … ») et
  `docs/guide/15-communications.md` l. 289 (« totaux prévu, commandé et payé du budget »). Fichier et section de BAO-7 : **annonce P-6
  écrite** au journal de BAO-7 le 2026-11-24. Un point déjà gardé garde ses totaux (noms techniques inchangés) ; seule la phrase rendue
  change. *(Orchestrateur, moment A, D-271.)*
- **CH-226** — `src/renderer/features/projects/BaselinesTab.tsx` l. 77 : « Total commandé », « Total payé ». PIL tient un passage sur ce
  fichier (PIL-B) : **annonce P-6 écrite** à la fin de sa fiche le 2026-11-24. *(Orchestrateur, moment A, D-271.)*
- **CH-227** — `src/core/providers/data-classes.ts` l. 59 (description de la classe « Montants » : « les montants prévu, commandé et payé
  des lignes budgétaires… ») et `docs/guide/12-connecteurs-assistants.md` l. 580 (même phrase) et l. 747 (exemple : « le reste à commander :
  prévu moins commandé ») ; aucune règle de classe changée. Zone `providers` : **annonce P-6 écrite** au journal d'IA-REF le
  2026-11-24. Correction de la contre-relecture (R5) : IA-REF n'est pas seul ; AP est « actif » et tient `src/core/providers/**`
  (registre, ligne AP ; CH-127), et `data-classes.ts` est dans cette zone : **annonce P-6 écrite** aussi à la fin de la fiche d'AP
  (`docs/conception/propositions-2026-10-17/assistants-projet-admin.md`) le 2026-11-24 ; le guide 12 est hors de la zone d'AP (sa fiche,
  T16). *(Orchestrateur, moment A, D-271.)*
- **CH-228** — `docs/guide/04-projets-vues.md` l. 59 : « prévu, commandé, payé… ». Zone COORD, aucun titulaire actif de cette phrase. *(Orchestrateur, moment A, D-271.)*
- **CH-229** — `src/core/procurement/budget-feed.ts` l. 56 : « Commandé selon les pièces » ; l. 57 (D-271, réponse 10, recalée par la
  contre-relecture, R3) : « facturé selon les pièces : 1 500 € (2 factures non annulées liées), dont payé : non connu ». Le montant est
  `actual` (l. 54), déjà calculé, mis en forme comme dans `compute.ts` l. 125 (`${formatAmount(n)} ${currency}`). La devise n'est pas
  encore lue dans ce fichier : le passage la lit par l'aide existante `procurementCurrency(def, config)` (`src/core/procurement/compute.ts`
  l. 50 : devise du bloc, sinon celle du budget, sinon « € »), une fois, après la l. 19, sans calcul nouveau. Lignes touchées : l. 16
  (`formatAmount` ajouté à l'import de `../finance/format`), une ligne d'import de `procurementCurrency` depuis `./compute` (pas de
  boucle : `compute.ts` n'importe pas `budget-feed.ts`), la constante de la devise, l. 57. « dont payé : non connu » : choix de la
  coordination, en attendant l'étape 4 de BAO-10. Exemple rendu : « Commandé selon les pièces : 2 commandes non annulées liées ; facturé
  selon les pièces : 1 500 € (2 factures non annulées liées), dont payé : non connu ; champ lu : « Montant ». Montants saisis de la ligne
  inchangés. » Et `src/core/procurement/recommended.ts` l. 60 (contre-relecture, R1) : « Ligne du budget du projet que cette pièce
  commande ou facture. Ses montants saisis ne sont jamais remplacés. » (une facture n'est pas un payé, D-271, réponse 10). Rien d'autre :
  ni `committed`, ni `actual`, ni `sources`, ni `toBudgetExtra`, ni le contrat. Fichiers de BAO-10 : **annonces P-6 écrites** au journal
  de BAO-10 le 2026-11-24 (réponse 9, réponse 10, puis contre-relecture). *(Orchestrateur, moment A, D-271.)*
- **CH-230** (D-271, réponse 11 ; numéro vérifié libre au registre et dans toutes les branches le 2026-11-24) —
  `src/core/finance/earned-value.ts`, les mots seulement, rien d'autre : l. 205, 210, 215, 220 (clé `actual` de `REASON_TEXT` :
  « réalisé valorisé annulé », « réalisé valorisé sans montant », « réalisé valorisé sans date d’une tâche comptée », « réalisé valorisé
  sans avancement », et « réalisés valorisés … » au pluriel) ; l. 429-438 (une constante du mot selon `e.kind` — `line` : « payé » ;
  `task` et `actual` : « réalisé valorisé » — et les trois textes l. 435-437 qui l'emploient) ; l. 467-471 (« plus le payé des lignes
  budgétaires datées jusqu’à cette date », « de réalisé valorisé ou de payé d’éléments écartés », « un réalisé valorisé ou un payé sans
  date n’est pas compté »). Ni calcul, ni clé, ni type, ni commentaire. Fichier de BAO-24 (actif ; registre : `BAO24.boite-a-outils`) ;
  aucune branche non intégrée ne touche ce fichier (P-8, 2026-11-24) ; la valeur acquise n'est encore montrée nulle part (étape 2 de
  BAO-24 non faite) : **annonce P-6 écrite** au journal de BAO-24 le 2026-11-24. *(Orchestrateur, moment A, D-271.)*
- Fichiers de BAO-8 : `budget.ts` reçoit, pour cette partie, `MEASURE_NAME` (l. 26) et le message l. 213, en plus des alertes ; les
  autres fichiers de BAO-8 cités (`budget-outlook.ts`, `budget-export.ts`, `BudgetTab.tsx`) sont attribués en entier. *(Orchestrateur, moment A, D-271.)*

**(e) Attentes d'essais existants** (CH-214 étendu : chantiers clos et zone COORD seulement ; liste écrite au journal avant de les
modifier) *(Orchestrateur, moment A, D-271.)*

- Connues sur `63975b123` : `tests/unit/finance.test.ts` l. 75, 121, 129, 130, 134, 135, 141 (E, clos) ; `tests/integration/finance.test.ts`
  l. 52, 53, 64 et 92 (E) ; `tests/e2e/finance.spec.ts` l. 100 et 113 et `tests/e2e/risks.spec.ts` l. 184 (« Dépassement (engagé) »,
  « le total engagé ») ; `tests/integration/imports-saved-mappings.test.ts` l. 120 et 146 (H, clos) ;
  `tests/unit-web/ux-portefeuille-priorites.test.ts` l. 212-213 et `tests/unit-web/ux-comprendre-les-champs.test.ts` l. 215-216 (U,
  clos). *(Orchestrateur, moment A, D-271.)*
- Ajoutés sur `de434a3bc` (oubliés de l'inventaire de `63975b123`, mêmes textes de `budget.ts`) : `tests/e2e/finance.spec.ts` l. 96
  (« Total prévu − total engagé »), 98 et 159 (« B-1 « Serveurs » : engagé ») ; `tests/e2e/risks.spec.ts` l. 196 (même texte) ;
  `tests/e2e/budget-import.spec.ts` l. 134 (même texte ; essai de P4a, clos). *(Orchestrateur, moment A, D-271.)*
- **COORD-FUITES-D268, clos par la coordination à cet envoi** (2026-11-24) : ses essais passent en zone COORD, donc sous CH-214, et ne
  sont plus une demande au coordinateur — `tests/integration/coord-d268-relance2-budget.test.ts` l. 125 (« le total engagé »),
  `tests/integration/coord-d268-relance4-budget.test.ts` l. 134 et 146 et `tests/integration/coord-d268-relance5-budget.test.ts`
  l. 214, 230 et 245 (ligne d'écart du point de suivi « prévu …, engagé …, réalisé … », CH-225 ; la l. 245 était oubliée de
  l'inventaire). *(Orchestrateur, moment A, D-271.)*
- Essais de chantiers **actifs** qui citent ces mots : **demande au coordinateur, sans les modifier** —
  `tests/unit/bao-7-depuis.test.ts` l. 94 (BAO-7) ;
  `tests/unit/bao10-raccord-budget.test.ts` l. 51 et 58 (BAO-10 : l. 56 et, depuis la réponse 10, l. 57) ;
  `tests/unit/bao24-valeur-acquise.test.ts` l. 309, 316, 321, 329, 400, 402, 410 et 419 (BAO-24, depuis la réponse 11 : CH-230). *(Orchestrateur, moment A, D-271.)*
- Non touchés : les essais dont « Engagé » ou « réalisé » est une **donnée d'entrée** (libellés de champs d'un essai, colonnes d'un fichier
  importé, texte donné à masquer ou à l'IA : `bao-16-graphique`, `texte-invisibles`, `imports-*`, `ia-anon-*`, `ia-ref-*`,
  `tests/fixtures/budget/exports.ts`), et ceux des temps passés et des sprints. Les essais `bao8-*` sont recalés par la session. *(Orchestrateur, moment A, D-271.)*

**(f) Essais attendus et mutations** *(Orchestrateur, moment A, D-271.)*

- **Balayage du rendu** (nouveau `tests/unit/bao8-mots-outil.test.ts`, et sa part unit-web) : sur des budgets calculés pour couvrir chaque
  texte (méthode sans libellés de champs, donc libellés par défaut ; dépassements de ligne et de total ; seuil ; enveloppe ; montant sans
  prévu ; restes et leurs explications ; comparaison de références ; type qui ne suit pas un montant), aucun texte rendu — `summary`,
  explications, alertes, document d'export du budget, export du tableau de bord, portefeuille et son export, ligne d'écart du point de
  suivi, onglet Budget, Studio, aide « Comprendre les champs », comparaison des références — ne contient « engagé », « engagée »,
  « engagés », « engagées », « Reste à engager », « réalisé » ou « réalisés » **pour un montant du budget** ; seules exceptions, écrites
  dans l'essai avec leur raison : « réalisé valorisé » et « réalisés valorisés » (coût de la masse salariale, temps passés × taux, jamais
  dit « payé » : D-271, réponse 11). *(Orchestrateur, moment A, D-271.)*
- **Valeur acquise (D-271, réponse 11)** : même essai, sur `computeEarnedValue` (fonction pure de BAO-24, lue seulement) avec une tâche
  annulée au réalisé valorisé daté, une ligne annulée au payé daté, un réalisé valorisé sans date d'une tâche comptée et une ligne sans
  date : le texte de la tâche dit « réalisé valorisé compté au coût réel », celui de la ligne dit « payé compté au coût réel » (et
  « payé sans date, non compté »), celui du réalisé sans date dit « réalisé valorisé sans date d’une tâche comptée » ; le coût réel dit
  « plus le payé des lignes budgétaires » ; aucun texte d'une tâche ne dit « payé », aucun texte d'une ligne ne dit « réalisé » ; les
  montants (`actualCost`, `countedActual`, `uncountedActual`) sont ceux d'avant. *(Orchestrateur, moment A, D-271.)*
- **Raccord des pièces (D-271, réponse 10)** : même essai, sur `procurementBudgetFeed` (fonction pure de BAO-10, lue seulement) avec une
  ligne liée à 2 commandes et 2 factures de 1 000 € et 500 € : l'explication contient « Commandé selon les pièces : 2 commandes non
  annulées liées » et « facturé selon les pièces : 1 500 € (2 factures non annulées liées), dont payé : non connu » ; avec une devise
  « EUR » dans le budget de la méthode, « 1 500 EUR » ; elle ne contient ni « réalisé selon », ni « payé selon », ni « payé : » suivi d'un
  montant ; `actual` égale 1 500 (montant compté inchangé). Et la description du champ « Ligne budgétaire » de la méthode d'exemple des
  achats dit « commande ou facture », sans « engage » ni « réalise ». *(Orchestrateur, moment A, D-271.)*
- **Balayage des sources** : même essai, sur les fichiers du tableau (a), lignes de texte montré seulement (commentaires écartés, comme
  `e-methode-mots`) ; un mot gardé hors des exceptions fait rougir. *(Orchestrateur, moment A, D-271.)*
- Égalité budget ↔ portefeuille des messages gardée (`portfolio-bench`, et l'égalité stricte de `bao8-depassement-equipe`). *(Orchestrateur, moment A, D-271.)*
- **Mutations** : (24) `MEASURE_NAME` gardé « engagé » ; (25) `MEASURE_FR` du portefeuille non changé (l'égalité rougit) ; (26) un rôle du
  Studio non changé ; (27) colonne « Budget engagé » gardée dans l'export du portefeuille ; (28) ligne d'écart du point de suivi non
  changée ; (29) « Réalisé valorisé » changé à tort en « Payé valorisé » (l'exception de l'essai rougit) ; (30) un nom technique changé
  (`committed` renommé : les essais de contrat rougissent) ; (31) l. 57 de `budget-feed.ts` dit « payé selon les pièces », ou perd « dont
  payé : non connu », ou montre `committed` au lieu de `actual`, ou garde « € » quand la méthode dit « EUR » (l'essai du raccord rougit) ; (32) le mot d'un élément écarté de la valeur acquise inversé (`task` → « payé ») ;
  (33) « plus le réalisé des lignes budgétaires » gardé ; (34) « réalisé valorisé » d'une tâche changé en « payé » dans le coût réel
  (l. 467). *(Orchestrateur, moment A, D-271.)*

**Taille et ordre** : cette partie touche dix fichiers hors de BAO-8 et une vingtaine d'attentes d'essais. Proposition de la
coordination : la faire dans la **seconde moitié de la même session**, après les points 1 à 10 livrés, vérifiés et journalisés ; si la
session ne peut pas la finir, elle s'arrête après le point 10 et le dit au journal, et la partie 11 est relancée seule (même niveau). *(Orchestrateur, moment A, D-271.)*
Les réponses 10 et 11 ajoutent une ligne de `budget-feed.ts` (CH-229) et un fichier, `earned-value.ts` (CH-230), avec huit attentes d'un
essai de BAO-24 (demande au coordinateur) ; la proposition ne change pas. *(Orchestrateur, moment A, D-271.)*

## Étape 4a, relance 2 (relecture de la relance 1 et D-271 réponses 12 et 13, moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Rien n'est construit ici. *(Orchestrateur, moment A, D-271.)*
Arbre lu : branche locale `moment-a-bao8-r2`, tête `0b6ecec9a`, qui contient la relance 1 de 4a livrée par la session (commits
`9d9d89043` à `5330d127f`, journal ci-dessus), le lot D-271 de la bibliothèque, l'alignement par la coordination des essais de BAO-7,
BAO-10 et BAO-24 (demande BAO-8-D21, `5d3664a78`), l'essai `fin-b1-cout-references` (demande BAO-8-D22, `0b6ecec9a`) et la ligne D-271
de `docs/DECISIONS.md` avec les réponses 12 et 13 (`561a5f5cf`). **Le constat vaut sur `0b6ecec9a`** : chaque numéro de ligne cité
ci-dessous y a été vérifié. *(Orchestrateur, moment A, D-271.)*

- **Niveau du modèle** : **niveau 1, Opus 5.5, effort moyen** (consigne de la coordination). Raison : bornes de deux nombres, un cas
  d'essai, une marque « dépassement disparu » écrite par l'outil avec la modification de la ligne, une lecture tolérante, des libellés ; aucun rôle ni
  droit changé, aucune table ni méthode d'API nouvelle. Le point sensible (historique sous le droit de la ligne) est déjà tenu par le
  filtre existant ; cette relance l'essaie, elle ne le change pas. *(Orchestrateur, moment A, D-271.)*
- **UC** : UC-18 (dépassement, cause, « vu », nouveau dépassement) ; UC-37 en raccord (historique et Journal gardent chaque valeur) ;
  UC-21 en raccord (portefeuille, même aide) ; UC-14 en raccord (migration : clé de la marque gardée) ; UC-08 en raccord (lecture d'une
  ligne venue par le relais). Aucun UC clos. *(Orchestrateur, moment A, D-271.)*

### Sources

- **D-271, réponses 12 et 13** (`docs/DECISIONS.md`, ligne D-271, 2026-11-25 ; questions et réponses mot pour mot) : (12) à « Budget : sur
  une ligne, un dépassement de 500 € a été marqué « vu ». Ensuite la commande est relevée, et le dépassement disparaît (payé ≤ commandé).
  Plus tard, un nouveau dépassement de 300 € apparaît sur la même ligne. Que doit faire l'alerte ? » : « j'ai pas compris l'histoire de
  cause effacé rien ne doit être effacer il doit toujours rester une trace. Car même si on accepte ce dépassement il faut garder la
  justification s'il y en a une » ; (13) à « Compris : rien n'est jamais effacé. […] Faut-il une alerte ? » : « alors que cela
  disparaisse de la ligne c'est possible mais que cela ne disparaisse pas de l'historique et pourquoi pas un avoir un espace qui montre
  tous les dépassement avec leur justification par exemple. Et si il y a un novueau dépassement il faut une alerte oui ». *(Orchestrateur, moment A, D-271.)*
- **Lecture de la coordination, dite au propriétaire (D-271)**, pas une règle confirmée : rien n'est jamais effacé de l'historique
  (cause, coût, marque « vu ») ; la ligne peut ne plus les montrer quand le dépassement a disparu ; un nouveau dépassement, après la
  disparition du précédent, donne une alerte ; l'espace qui montre tous les dépassements avec leur justification est une proposition du
  propriétaire (« pourquoi pas »), à confirmer avant d'être construite (question 21 de cette fiche ; répondue ensuite : D-271, réponse 14, étape 4d). *(Orchestrateur, moment A, D-271.)*
- **Règles confirmées de D-271** (inchangées) : alerte toujours ; cause, coût et « vu » sont des données de l'outil sous le droit de la
  ligne (règle des fuites, D-267) ; la méthode dit seulement si la cause est obligatoire ; un geste vaut pour le dépassement calculé du
  moment : l'alerte revient s'il grandit, **rien ne revient s'il baisse** ; rien n'est jamais bloqué. *(Orchestrateur, moment A, D-271.)*
- **Relecture de la relance 1 (niveau 3)**, transmise par la coordination : **m1** (coût et somme gardée sans minimum côté serveur),
  **m2** (cas d'essai manquant : une mutation de `paidOverrunTreated` survit), **m3** (point de coordination : postes d'équipe restés
  sur une version d'avant la relance 1) ; **demande BAO-8-D20** (avis du relecteur : pas une régression ; durcissement prudent à la
  lecture). Les demandes BAO-8-D21 et BAO-8-D22 sont faites par la coordination (`5d3664a78`, `0b6ecec9a`). *(Orchestrateur, moment A, D-271.)*
- **D-271, réponses 14 et 15** (2026-11-25, `7f7beac78`, questions 21 et 22 de cette fiche ; mot pour mot dans D-271) : (14) « Oui, tout
  de suite » (option décrite : « Elle passe avant le budget complet (4b) et la répartition par année (4c). ») : section « Étape 4d »
  ci-dessous ; (15) « Alerte pour 300 € (Recommandé) » (option décrite : « L'outil écrit la marque « dépassement disparu », visible dans
  l'historique, et le nouveau dépassement donne une alerte […]. En équipe, tous les postes doivent avoir la même version. ») : point 3
  réécrit. *(Orchestrateur, moment A, D-271.)*

### Constat sur le code livré (vérifié sur `0b6ecec9a`)

**m1 — bornes.** *(Orchestrateur, moment A, D-271.)*

- Les quatre définitions de l'outil (`src/core/finance/budget-outlook.ts` l. 85-90) n'ont aucune borne : coût l. 87 et somme gardée l. 89
  sont des `number` sans `min`. La seule règle des bornes est `normalizeFieldValue` (`src/core/domain/fields.ts` l. 47-48 : `min`, `max`
  d'une définition). `update` (`src/backend/modules/core/items.ts` l. 318-319) contrôle avec ces définitions : `items.update` avec
  `outil_depassement_cout: -5` et `outil_depassement_traite: -1` est accepté (constat de la relecture) ; le budget rend alors `cost: -5`
  et, pour une somme gardée négative, `returned: true` (l. 150 : `computed > treatedFor`). *(Orchestrateur, moment A, D-271.)*
- **Conséquence à ne pas manquer** : `readItem` (`items.ts` l. 151-158) contrôle chaque ligne relue avec **les mêmes** définitions (l. 156) ;
  un `min` ajouté à ces définitions ferait refuser à la lecture une ligne qui porte déjà `-5` (`WORKSPACE_INVALID`, l. 157), et avec
  elle toute la liste du projet (`list`, l. 145-148 : un seul `readItem` qui lève fait tomber la liste). Une telle valeur peut exister :
  écrite avant la correction, ou servie par le point dans une copie (état initial, réalignement) écrite par un poste plus ancien. *(Orchestrateur, moment A, D-271.)*
- Une opération reçue est rejouée par le même `update` (`src/backend/modules/sync/service.ts` l. 3096-3100) ; le point embarque le même
  backend et rejoue chaque opération avec la même validation (`src/backend/sync-server/authority.ts` l. 1-6). *(Orchestrateur, moment A, D-271.)*

**m2 — `paidOverrunTreated`.** *(Orchestrateur, moment A, D-271.)*

- `paidOverrunTreated` (`budget-outlook.ts` l. 155-157) : `treatedFor !== null && (causeSource === 'tool' || seen) && computed <= treatedFor`.
  La mutation `(causeSource !== null || seen)` survit aux essais : aucun cas n'a à la fois une cause de l'ancien champ (`causeSource`
  `'method'`), une somme gardée, et `seen` faux. Ce cas existe : « vu » posé pour 500 € quand la cause était facultative, puis une version
  de la méthode rend la cause obligatoire ; `seen` devient faux (l. 136 : `!required && …`), la cause de l'ancien champ ne doit pas
  compter (réponse 8) et l'alerte « dépassement à expliquer » doit rester. *(Orchestrateur, moment A, D-271.)*

**Réponse 13 — un dépassement disparu, puis un nouveau.** *(Orchestrateur, moment A, D-271.)*

- `linePaidOverrun` (`budget-outlook.ts` l. 128-153) rend `null` dès que payé ≤ commandé (l. 129) ; rien n'est écrit à la lecture. Le
  geste reste donc tenu pour valable tant que le dépassement calculé ne dépasse pas la somme gardée (l. 138, l. 150 et l. 155-157), même
  s'il a disparu entre-temps. Exemple du propriétaire : « vu » pour 500 € (payé 6 500 €, commandé 6 000 €) ; commande relevée à 7 000 €
  (plus de dépassement) ; payé 7 300 € → dépassement 300 € ≤ 500 € : **aucune alerte** aujourd'hui, contraire à la réponse 13. *(Orchestrateur, moment A, D-271.)*

**Réponse 12 — ce que l'historique garde (lu dans le code).** *(Orchestrateur, moment A, D-271.)*

- `items.update` inscrit chaque changement d'une clé, avec **l'ancienne et la nouvelle valeur** : `diffRecords(current.fields, values,
  'fields.')` (`items.ts` l. 326-331 ; `src/core/domain/diff.ts` l. 5-18 : `{ field, before, after }`), puis `record` (l. 347-355). Une
  clé vidée (`null` dans le correctif, `fields.ts` l. 95) donne `before: valeur, after: null`. La cause ancienne reste donc lisible dans
  l'historique après une cause nouvelle ; une marque « vu » retirée laisse « Dépassement vu : Oui → (vide) » ; un coût vidé laisse sa
  valeur. *(Orchestrateur, moment A, D-271.)*
- L'historique est en **ajout seul** : déclencheurs `events_no_update` et `events_no_delete` (`src/backend/modules/core/migrations.ts`
  l. 149-151) ; le seul retrait (`src/backend/modules/sync/station.ts` l. 171-178) vise l'historique propre au poste d'origine dans une
  copie, pas les événements des éléments. Aucun `DELETE FROM items` dans `src/backend` (suppression douce seulement). La migration de
  version garde l'ancienne valeur dans son événement (`src/backend/modules/core/project-migration.ts` l. 268-293) et demande de confirmer
  une perte (l. 246-247) ; le retour arrière s'inscrit aussi. **Aucun chemin trouvé où une cause, un « vu » ou un coût disparaît sans
  trace.** *(Orchestrateur, moment A, D-271.)*
- Rendu : `describeItemEvent` (`src/renderer/features/projects/history-text.ts` l. 167-193) écrit « Cause du dépassement : « A » →
  « B » » (texte entier, `displayValue`, `fields.ts` l. 121-140). **Écart trouvé** : le libellé vient des définitions de la **version
  actuelle** de la méthode (`history-text.ts` l. 172 ; `src/renderer/features/history/journal-labels.ts` l. 49 ; `describeProjectEvent`
  l. 269) ; après une migration vers une version où le type n'est plus budgétaire, l'événement ancien montre la clé technique
  (`fields.outil_depassement_cause`) au lieu de « Cause du dépassement » (contraire à la règle de CH-218 : jamais la clé technique). La
  valeur reste lisible. *(Orchestrateur, moment A, D-271.)*
- Droits : `filterHistoryEvents` (`src/backend/modules/access/service.ts` l. 2809-2855) ne rend un événement d'un élément que si le compte
  lit cet élément (`elementEvents`, l. 3024), mêmes règles que le Journal (`backup.auditQuery`, `src/backend/modules/backup/audit.ts`) ;
  le point s'en sert pour `GET /v1/history`. Les valeurs de l'outil gardées dans l'historique suivent donc le droit de la ligne. **Aucune
  fuite trouvée à la lecture du code** ; un essai le prouve (point 9). *(Orchestrateur, moment A, D-271.)*

**Demande BAO-8-D20 — bloc Finance mal formé.** *(Orchestrateur, moment A, D-271.)*

- `budgetToolFields` (`budget-outlook.ts` l. 101-110) rend une liste vide quand `budget.types` n'est pas un tableau ; `readItem` (l. 156)
  refuse alors une ligne qui porte une clé de l'outil (« Champ inconnu »), et la liste du projet tombe. Un bloc de module invalide n'entre
  que par le relais ou le rejeu (`src/backend/modules/core/methods.ts` l. 776-779, `lenient`, et l. 799). `update` refuse aussi une clé
  de l'outil sur cette ligne : c'est voulu, et cette relance n'y touche pas. *(Orchestrateur, moment A, D-271.)*

**m3 — postes d'équipe de versions mêlées.** *(Orchestrateur, moment A, D-271.)*

- Avant la relance 1 (`9d9d89043^`), `readItem` (l. 153) et `update` (l. 315) contrôlaient avec les seuls champs du type : une clé de
  l'outil y est un « Champ inconnu ». Deux effets sur un poste resté à cette version : (a) une ligne qui porte une clé de l'outil et qui
  arrive dans une copie servie par le point (état initial ou réalignement, `src/backend/modules/sync/realign.ts` l. 1-4) est refusée à
  la lecture (`WORKSPACE_INVALID`), et la liste du projet avec elle ; (b) l'opération reçue (`items.update` rejoué) est refusée et comptée
  « reçue non appliquée » (`sync/service.ts` l. 3108-3150). Un point resté à cette version refuse l'opération à l'envoi (même backend).
  *(Orchestrateur, moment A, D-271.)*
- `src/core/sync/protocol.ts` ne négocie que le **nom du protocole** (`SYNC_PROTOCOL_V2` et l'en-tête `x-pos-protocol`, l. 316-333) ;
  aucune négociation de version du logiciel ni des données. Précédent du guide : « Équipe aux versions mêlées » (`docs/guide/04-projets-vues.md`
  l. 1111 : « mettez à jour le point d'abord, puis tous les postes »). Il n'existe **pas de notes de mise à jour** dans le dépôt (ni
  `CHANGELOG`, ni notes de version : vérifié par `grep` dans `docs/` et à la racine). *(Orchestrateur, moment A, D-271.)*

### 1. m1 : coût et somme gardée jamais négatifs (correction)

- **Écriture** : `min: 0` sur les définitions du coût (`budget-outlook.ts` l. 87) et de la somme gardée (l. 89). `items.update` refuse alors `-5` (`VALIDATION`, « « Coût du dépassement » doit être ≥ 0. ») ; rien n'est
  changé, `rev` inchangé ; 0 reste admis. *(Orchestrateur, moment A, D-271.)*
- **Lecture (proposition de la coordination)** : la borne ne s'applique pas à la lecture. `readItem` contrôle avec les mêmes définitions
  **sans** `min` (aide de lecture du point 5) : une ligne qui porte déjà une valeur négative se relit, la liste du projet ne tombe pas.
  Le calcul tient une valeur négative de ces deux clés pour **absente** : coût négatif → coût calculé (ou ancien champ) ; somme gardée
  négative → geste sans somme, non traité (même règle que la réponse 8 : l'alerte reste, une fois, jusqu'à un geste).
  Raison : ne jamais rendre un projet illisible pour une valeur fausse d'une donnée de l'outil (même principe que le point 1 de la
  relance 1). *(Orchestrateur, moment A, D-271.)*
- La boîte (`BudgetOverrunDialog.tsx`) peut aussi borner sa saisie du coût à 0 ; le serveur reste l'autorité (un refus est dit dans la
  boîte, comme aujourd'hui). *(Orchestrateur, moment A, D-271.)*
- Limite dite (point 6) : une opération reçue d'un poste resté à la relance 1 et qui porte une valeur négative est refusée au rejeu
  (« reçue non appliquée ») ; la relance 1 n'est pas sortie dans une version distribuée (aucune étiquette de version dans le dépôt, version
  `0.9.0` dans `package.json`), le cas ne vient que d'un poste d'essai. *(Orchestrateur, moment A, D-271.)*

### 2. m2 : cas d'essai manquant

- Ajouter à `tests/unit/bao8-depassement-outil.test.ts` le cas : ligne d'une ancienne méthode, cause écrite dans l'**ancien champ**
  (`causeSource: 'method'`), « vu » posé par l'outil pour 500 € (somme gardée 500, aucune marque « dépassement disparu »), cause facultative ; puis une
  version de la méthode rend la cause **obligatoire** (`overrunCauseRequired: true`) → `seen` faux, alerte `paid_overrun`, « dépassement à
  expliquer (500 €) », **présente**. La mutation `(paid.causeSource !== null || paid.seen)` (l. 156) doit rougir ; le code ne change
  pas pour ce point. *(Orchestrateur, moment A, D-271.)*

### 3. Réponses 13 et 15 : un nouveau dépassement, après la disparition du précédent, donne une alerte

Réécrit le 2026-11-25 après la réponse 15 du propriétaire (question 22 : « Alerte pour 300 € (Recommandé) », option décrite : « L'outil
écrit la marque « dépassement disparu », visible dans l'historique, et le nouveau dépassement donne une alerte, comme votre réponse « s'il
y a un nouveau dépassement il faut une alerte ». En équipe, tous les postes doivent avoir la même version. »). La règle « commandé au
geste » écrite d'abord (cinquième clé `outil_depassement_commande`) est **retirée** : elle ne voyait pas l'avoir de la réponse 15 et
donnait une alerte en trop quand commande et payé montaient dans la même modification. *(Orchestrateur, moment A, D-271.)*

- **Règle** (réponse 15) : l'outil écrit lui-même une **marque « dépassement disparu »** sur la ligne quand une modification du payé ou du
  commandé de la ligne fait disparaître le dépassement (payé ≤ commandé, vide compté 0, ou payé vide) alors qu'un geste (cause de l'outil ou « vu », avec sa
  somme gardée) y est posé. Un geste suivi de cette marque **ne vaut plus** : tout dépassement présent ensuite est **nouveau** et donne
  une alerte, de la sorte que dit la méthode, pour le dépassement calculé. Le geste suivant (cause ou « vu ») retire la marque. *(Orchestrateur, moment A, D-271.)*
- **La marque suffit ; la cinquième clé « commandé au geste » n'est plus utile** : les deux exemples passent par une modification du
  payé ou du commandé de la ligne (champs de la ligne ; les montants des pièces liées sont montrés à côté, jamais comptés, contrat
  `BudgetLine.linked`). Règle la plus simple qui couvre les deux : une clé booléenne, posée à l'écriture, lue à la lecture. *(Orchestrateur, moment A, D-271.)*
- **Correction de la relecture (m1) et réponse 16** : la modification des montants n'est **pas** le seul chemin qui retire un dépassement
  de la ligne : l'**annulation** (ligne hors des totaux et des alertes, `src/core/finance/budget.ts` l. 119 et 127), la **suppression**
  (ligne absente de `finance.budget`) et la **migration** le retirent aussi. Réponse 16 du propriétaire (ligne annulée puis rétablie sans
  changer les montants) : « Non, déjà vu (Recommandé) » (option décrite : « C'est le même dépassement de 500 €, déjà vu et justifié : pas
  de nouvelle alerte. L'historique garde l'annulation et le retour, et l'espace des dépassements les montre. »). **Règle** : un dépassement
  n'est « nouveau » que **par la marque** ; l'annulation, la suppression et leur retour ne posent pas de marque et ne redonnent pas
  d'alerte : le geste d'avant vaut encore (rien ne change au calcul de la relance 1). *(Orchestrateur, moment A, D-271.)*
- **Les deux exemples** : (13) « vu » pour 500 € (payé 6 500 €, commandé 6 000 €) ; la commande est relevée à 7 000 € → cette modification
  pose la marque ; payé 7 300 € → alerte « LB-3 « Licences » : payé 7 300 € au-delà du commandé 7 000 € — dépassement de 300 € » ; (15)
  même « vu » ; un avoir fait redescendre le payé à 5 900 € → la marque est posée ; le payé remonte à 6 300 € → alerte « … — dépassement
  de 300 € ». *(Orchestrateur, moment A, D-271.)*
- **Les règles confirmées restent** : commande relevée **en partie** (6 200 €, payé 6 500 €) : le dépassement ne disparaît pas, aucune
  marque, 300 € ≤ 500 € : rien ne revient (il baisse) ; payé qui monte (6 800 €) : l'alerte revient pour 800 € (« revenue : traitée pour
  500 € »), comme aujourd'hui ; commande et payé relevés dans la **même** modification (6 500 € et 7 000 €) : le dépassement ne disparaît
  pas, aucune marque, 500 € ≤ 500 € : pas d'alerte (l'alerte en trop de la règle retirée n'existe plus). *(Orchestrateur, moment A, D-271.)*
- **Clé de l'outil** : `outil_depassement_disparu` (« Dépassement disparu », `boolean`), ajoutée à `BUDGET_LINE_TOOL_FIELDS` (clé `gone`) et
  à la liste unique des définitions (`budget-outlook.ts` l. 85-90) ; elle suit donc tout ce qui lit cette liste : clés réservées
  (`config.ts` l. 98), lecture et écriture (CH-211, CH-231), migration (CH-215), historique (CH-218, CH-232), essais qui parcourent la
  constante (dont l'essai de l'IA, `bao8-montants-ia` l. 64). *(Orchestrateur, moment A, D-271.)*
- **Où l'outil écrit la marque** : dans le **seul chemin d'écriture des champs d'une ligne**, `update` de `src/backend/modules/core/items.ts`
  (l. 302-357), après le calcul des formules (l. 321) et avant les contrôles et le relevé des changements (l. 322-331) : une aide pure de BAO-8,
  `paidOverrunGoneMark` (`budget-outlook.ts`, configuration lue par `resolveFinanceConfig`, même calcul que
  `linePaidOverrun`), rend `{ outil_depassement_disparu: true }` ou rien, ajouté aux valeurs écrites. Donc : **dans la même opération** que
  la modification (même transaction `this.s.tx`, même écriture l. 338-346, même événement d'historique l. 347-355 : « Dépassement
  disparu : (vide) → Oui » à côté du payé ou du commandé changé) ; **sous le droit de celui qui modifie la ligne** (la marque fait partie
  des valeurs que `authorizeServiceWrite` contrôle, l. 332-337 : sans droit d'écrire la ligne, rien n'est écrit, ni la modification ni la
  marque) ; **jamais en tâche de fond**, jamais à la lecture. Constat du chemin : `transition` n'écrit pas les champs (l. 399-411 :
  seulement `state`) ; l'import passe par `items.update` (`src/backend/modules/imports/service.ts` l. 956 et l. 1576) ; `create` ne porte
  pas de geste (une copie ne porte pas les données de l'outil). *(Orchestrateur, moment A, D-271.)*
- **Conditions exactes** (aide `paidOverrunGoneMark(def, typeKey, before, values, patch)`) : type budgétaire d'une configuration valide
  qui suit le commandé et le payé ; le correctif ne contient pas lui-même la clé de la marque (une valeur envoyée l'emporte) ; **le
  correctif change le payé ou le commandé** (valeur du champ après le correctif et les formules différente de celle d'avant : choix
  prudent retenu par la coordination, relecture m5 ; un correctif qui ne change aucun des deux — titre seul, par exemple — n'écrit rien de
  nouveau) ; après le correctif, un geste est posé et la marque n'y est pas ; aucun dépassement. Sinon, rien. *(Orchestrateur, moment A, D-271.)*
- **Geste lu sur les valeurs brutes** (relecture m6 ; `budget-outlook.ts` l. 135-136 : `seen` y vaut faux quand la cause est
  obligatoire) : pour la marque, un geste est posé si la somme gardée est un nombre et que la cause de l'outil est écrite ou que
  `outil_depassement_vu` est à vrai, **sans regarder `required`**. Exemple : « vu » pour 500 € sous une cause facultative ; une version de
  la méthode rend la cause obligatoire ; la commande est relevée (plus de dépassement) → la marque est posée ; une version suivante rend
  la cause de nouveau facultative ; le payé dépasse de 300 € → alerte (sans la lecture brute, le « vu » d'avant vaudrait encore). *(Orchestrateur, moment A, D-271.)*
- **Geste qui ne vaut plus** (marque posée, `lapsed`) : ses valeurs (cause, coût, « vu », somme) **restent sur la ligne** et dans
  l'historique ; elles ne sont plus montrées comme celles du dépassement présent (lecture de la coordination, dite au propriétaire : « que
  cela disparaisse de la ligne c'est possible ») : ni cause ni « vu » pour lui, coût calculé (ou ancien champ), `returned` faux ; la ligne
  dit « Dépassement de 300 € — nouveau : le précédent, traité pour 500 €, a disparu ; sa cause reste dans l'historique de la ligne » (texte
  proposé ; « à expliquer (300 €) » pour une cause obligatoire). Export : mêmes colonnes, « — » pour la cause et « Dépassement vu ».
  Marque posée et aucun dépassement : rien n'est montré (comme aujourd'hui). *(Orchestrateur, moment A, D-271.)*
- **Geste fait sur un dépassement nouveau** : la boîte s'ouvre vide (la cause précédente reste dans l'historique) ; le geste écrit la marque
  à vide et remet à vide les valeurs de l'outil qu'il n'écrit pas — cause et coût pour « vu », « vu » pour la cause — parce qu'elles
  appartenaient au dépassement disparu ; l'historique garde l'ancienne et la nouvelle valeur (réponse 12). Proposition de la coordination. *(Orchestrateur, moment A, D-271.)*
- **Rien n'est effacé de l'historique** (réponse 12) : la pose de la marque et son retrait par le geste suivant sont deux changements
  inscrits, avec l'ancienne et la nouvelle valeur ; l'espace des dépassements (étape 4d) les relit. *(Orchestrateur, moment A, D-271.)*
- **Relais et rejeu** : (a) une opération reçue (`items.update` rejoué, `sync/service.ts` l. 3096-3100) et l'opération rejouée par le point
  (même backend, `sync-server/authority.ts` l. 1-6) recalculent la marque sur leur propre état : elle **n'est pas** dans les paramètres de
  l'opération ; à version égale et état égal, même résultat (même règle que les formules, recalculées par `applyFormulas` à chaque
  rejeu) ; (b) le réalignement sur la révision locale (`realign`) passe par le même `update` ; (c) le relais du fichier du projet et une
  copie servie par le point portent la marque telle qu'écrite ; `readItem` la relit (définition booléenne dans `budgetToolReadFields`,
  point 5) ; (d) la migration de version ne pose pas la marque (limite ci-dessous). Rien de plus n'est à construire pour le relais ou le
  rejeu. Limite (relecture m10) : au rejeu sur un poste qui a une écriture locale non retenue par le point, la marque peut différer de
  celle du point jusqu'au réalignement (même classe que les formules). *(Orchestrateur, moment A, D-271.)*
- **En équipe : tous les postes, et le point, à la même version** (option de la réponse 15). Un poste resté à une version plus ancienne
  n'écrit pas la marque quand il rejoue une opération (sa ligne diffère alors de celle du point : une alerte peut manquer chez lui
  jusqu'au réalignement) et ne relit plus une copie qui porte la clé (m3, point 6). Phrase du guide au point 6. *(Orchestrateur, moment A, D-271.)*
- **Limites dites** : (a) une migration de version qui change le champ du commandé ou du payé et fait ainsi disparaître le dépassement
  ne pose pas la marque (cas très rare ; la migration ne passe pas par `update`) ; (b) données d'avant cette relance : une ligne dont le
  dépassement a disparu puis reparu avant cette relance n'a pas de marque ; son ancien geste vaut encore tant que le dépassement ne le
  dépasse pas (seuls des postes d'essai sont concernés : la relance 1 n'est pas sortie dans une version distribuée) ; (c) **annulation**
  et **suppression** : elles retirent le dépassement de la ligne sans poser de marque ; après le retour (état rétabli, restauration), c'est
  le même dépassement, déjà traité (réponse 16) ; si les montants changent pendant l'annulation, c'est la modification des montants qui
  pose la marque, selon les conditions ci-dessus. *(Orchestrateur, moment A, D-271.)*
- **Code** (fichiers de BAO-8, `budget-outlook.ts`) : `linePaidOverrun` lit la marque et rend `lapsed` (point 10) ; `paidOverrunTreated`
  exige `!lapsed` ; `paidOverrunGesture` écrit la marque à vide à chaque geste, et les valeurs remises à vide quand `lapsed` ; nouvelle
  aide `paidOverrunGoneMark` ; `paidOverrunLabel` (`budget-export.ts` l. 84-93) dit l'état ; l'onglet (`BudgetTab.tsx`) et la boîte
  suivent. Le portefeuille suit sans changement de son code (`indicators.ts` l. 439-440 appelle `linePaidOverrun` et
  `paidOverrunAlertKind`). Passage nouveau **CH-233** pour `items.ts` (`update`). *(Orchestrateur, moment A, D-271.)*

### 4. Réponse 12 : rien n'est effacé de l'historique

- **Vérifié à la lecture du code** (constat ci-dessus) : aucune cause, aucun coût, aucune marque « vu » ne disparaît sans trace ; chaque
  changement par `items.update`, par la migration et par son retour arrière est inscrit avec l'ancienne et la nouvelle valeur ;
  l'historique est en ajout seul. **Aucune correction du stockage n'est nécessaire.** *(Orchestrateur, moment A, D-271.)*
- La ligne peut ne plus montrer ces valeurs quand le dépassement a disparu (point 3), et les montre de nouveau seulement par l'historique
  de la ligne ; le Journal les montre aussi (même événement). Lecture de la coordination, dite au propriétaire. *(Orchestrateur, moment A, D-271.)*
- **Correction (écart trouvé)** : libellés de l'historique et du Journal par la liste unique des définitions de l'outil, **même quand la
  version actuelle ne fait plus du type un type budgétaire** : une aide pure `budgetToolFieldDef(key)` (`budget-outlook.ts`, depuis la
  liste l. 85-90, aucune seconde liste) sert de repli à `history-text.ts` (l. 172 et l. 269) et à `journal-labels.ts` (l. 49) ; « Cause
  du dépassement : « A » → « B » » au lieu de `fields.outil_depassement_cause`. Passage **CH-232**. *(Orchestrateur, moment A, D-271.)*
- **Aucune fuite** : l'historique de ces valeurs suit le droit de la ligne (règle des fuites, D-267) par le filtre existant
  (`filterHistoryEvents`, Journal) ; rien n'y change ; essai au point 9. *(Orchestrateur, moment A, D-271.)*

### 5. Demande BAO-8-D20 : lecture tolérante d'une ligne sous un bloc Finance mal formé

- **À la lecture seulement** : nouvelle aide pure `budgetToolReadFields(def, typeKey)` (`budget-outlook.ts`) : (a) pour un type budgétaire,
  les définitions de `budgetToolFields` **sans** `min` (point 1) ; (b) si le bloc Finance de la méthode est présent mais **mal formé**
  (partie budget qui n'est pas un objet, `types` qui n'est pas un tableau, ou une entrée de `types` qui n'est pas un objet à `typeKey`
  texte) et que le type n'y est pas lisible : les définitions de l'outil sans `min`, pour que des clés de l'outil **bien typées** se relisent ;
  (c) sinon, liste vide. Ne lève jamais. *(Orchestrateur, moment A, D-271.)*
- Précisions (relecture m7) : la sorte (b) **garde le filtre** de `budgetToolFields` — une clé que le type déclare déjà n'est pas redonnée
  (`budget-outlook.ts` l. 107-108), parce que dans `applyFieldPatch` la dernière définition d'une clé l'emporte (`fields.ts` l. 84 : `Map`
  des définitions) ; et elle vaut pour **tout type** du projet (on ne sait plus lesquels sont budgétaires), **en lecture seule**. *(Orchestrateur, moment A, D-271.)*
- `readItem` (`items.ts` l. 156) emploie `budgetToolReadFields` au lieu de `budgetToolFields` ; **rien d'autre** : `update` (l. 318) garde
  `budgetToolFields` (avec `min`), donc sur cette ligne une clé de l'outil reste refusée à l'écriture ; les autres champs s'écrivent comme
  avant (le correctif ne contrôle que les clés envoyées, `fields.ts` l. 83-98). Une clé **mal typée** (texte dans le coût) reste refusée à
  la lecture. Passage **CH-231**. *(Orchestrateur, moment A, D-271.)*
- Sous ce bloc mal formé, le budget ne lit aucune ligne (`budgetToolFields` vide, configuration refusée) : les valeurs tolérées ne sont
  ni calculées ni montrées ; elles restent dans les données et l'historique. *(Orchestrateur, moment A, D-271.)*
- **Essai par le relais** : une méthode au bloc Finance mal formé et une ligne qui porte des clés de l'outil bien typées entrent par le
  relais du fichier du projet (`projectfile.*`, D-139 Q-RELAIS, seul chemin qui laisse entrer un bloc invalide avec le rejeu) ;
  `items.list` et `items.get` les relisent ; `items.update` d'une clé de l'outil sur cette ligne est refusé, celui d'un autre champ
  passe ; une clé mal typée est refusée. Cet essai remplace l'essai d'intégration de m1 de la relance 1, qui n'avait pas pu être joué
  (garde `IMMUTABLE`, journal de la relance 1). *(Orchestrateur, moment A, D-271.)*

### 6. m3 : postes d'équipe de versions mêlées (limite dite, rien à construire)

- **Vérifié** (constat ci-dessus) : un poste ou un point resté à une version d'avant la relance 1 refuse une ligne qui porte une clé de
  l'outil (à la lecture d'une copie servie : `WORKSPACE_INVALID`, et la liste du projet avec elle ; au rejeu : « reçue non appliquée ») ;
  `src/core/sync/protocol.ts` ne négocie aucune version du logiciel. **Aucune négociation de version n'est construite.** *(Orchestrateur, moment A, D-271.)*
- **Guide** (`docs/guide/06-risques-budget.md`, paragraphe « Dépassement du payé au-delà du commandé », exception de BAO-8) : une phrase
  sur le modèle du guide 04 l. 1111 : « **En équipe**, mettez à jour le point d'abord, puis tous les postes, avant d'écrire une cause, un
  coût ou un « vu » : un poste resté à une version plus ancienne ne relit plus une ligne qui porte ces données (ni la liste du projet), et
  ne peut pas appliquer l'opération reçue (« reçue non appliquée ici ») ; il n'écrit pas non plus la marque « dépassement disparu », et
  une alerte peut y manquer. » *(Orchestrateur, moment A, D-271.)*
- **Notes de mise à jour** : il n'en existe pas dans le dépôt ; rien à écrire. *(Orchestrateur, moment A, D-271.)*

### 7. Reprises du journal de la session (relance 1)

- Limite « ligne sous un bloc Finance mal formé illisible » et essai d'intégration de m1 non joué : repris au point 5. *(Orchestrateur, moment A, D-271.)*
- Mutations survivantes : la session en a dit trois, toutes tuées ensuite (7b, 11a, 31c) ; la relecture en a trouvé une quatrième (m2) :
  point 2. *(Orchestrateur, moment A, D-271.)*
- IA, cas « classes décochées » rejoué seulement au niveau de la liste blanche : règle inchangée, couverte par les essais de la zone
  `providers` ; pas repris. La clé de la marque n'entre jamais dans le contexte de l'IA (seuls les champs déclarés par le type y entrent) ;
  l'essai `bao8-montants-ia` parcourt `BUDGET_LINE_TOOL_FIELDS` et la couvre ; à constater au journal. *(Orchestrateur, moment A, D-271.)*
- Lecteur partiel sans page de projet (« La vue partielle n'est pas encore disponible sur ce poste ») : limite d'UC-08, hors BAO-8 ; pas
  reprise. *(Orchestrateur, moment A, D-271.)*
- Choix de la session « boutons montrés aussi pour un aperçu `partial` » : non relevé par la relecture ; gardé. *(Orchestrateur, moment A, D-271.)*
- Les essais de la relance 1 qui écrivent un geste **à la main** restent valables (la marque n'exige rien d'un geste) ; ceux qui
  font ensuite disparaître le dépassement par une modification de la ligne attendent maintenant la marque « dépassement disparu » : la
  session les recale (fichiers de BAO-8). *(Orchestrateur, moment A, D-271.)*

### 8. Découpage, fichiers et passages

- Une seule session, **niveau 1, Opus 5.5, effort moyen**. *(Orchestrateur, moment A, D-271.)*
- **Fichiers attribués (seuls modifiables)** : `src/core/finance/budget-outlook.ts` ; `src/core/finance/budget-export.ts` ;
  `src/renderer/features/finance/BudgetTab.tsx` ; `src/renderer/features/finance/BudgetOverrun*.tsx` ; essais `bao8-*` (unit, unit-web,
  intégration, e2e) ; `tests/fixtures/bao8/**` ; cette fiche. *(Orchestrateur, moment A, D-271.)*
- **Contrat** `src/core/contracts/api/finance.ts` : BAO-8 seul titulaire ; ajouts du point 10, rien d'autre. *(Orchestrateur, moment A, D-271.)*
- **Fichier partagé** `docs/guide/06-risques-budget.md` : même exception que la relance 1, paragraphe « Dépassement du payé au-delà du
  commandé » (l. 150-176) seulement : nouveau dépassement après disparition (point 3), « rien n'est effacé de l'historique » (point 4),
  équipe aux versions mêlées (point 6), coût jamais négatif (point 1), marque « dépassement disparu » et nouveau
  dépassement après un avoir (point 3, réponse 15). *(Orchestrateur, moment A, D-271.)*
- **Passages bornés nouveaux** (numéros vérifiés libres au registre et dans toutes les branches le 2026-11-25 ; chacun « rien d'autre ») : *(Orchestrateur, moment A, D-271.)*
  - **CH-231** — `src/backend/modules/core/items.ts` l. 156 (`readItem`) : `budgetToolReadFields` au lieu de `budgetToolFields`, et son
    import l. 25 ; `update` (l. 318) inchangé. Zone COORD ; prolonge CH-211. **Annonce P-6** au journal de BAO-2 (titulaire du contrat
    `Item`, CH-137, passages sur ce fichier). *(Orchestrateur, moment A, D-271.)*
  - **CH-232** — `src/renderer/features/projects/history-text.ts` l. 172 et l. 269, et `src/renderer/features/history/journal-labels.ts`
    l. 49 : repli des libellés et des valeurs sur `budgetToolFieldDef` ; prolonge CH-218. **Annonces P-6** aux journaux de BAO-2 et de
    GANTT-LIENS (passages dans `describeItemEvent` et `describeProjectEvent`). Rejoue `bao2-historique`, `gantt-liens-historique-portefeuille`,
    `code-journal-libelles`, `w4-1-journal-detail-libelles`. *(Orchestrateur, moment A, D-271.)*
  - **CH-233** — `src/backend/modules/core/items.ts`, `update` seulement, après le calcul des formules (l. 321 sur `0b6ecec9a`, l. 322
    sur `36d74a03b` ; la session relit les lignes) : les valeurs écrites
    reçoivent la marque rendue par `paidOverrunGoneMark` (point 3 ; valeurs d'avant `current.fields`, seulement si le correctif change le
    payé ou le commandé, m5), dans la même transaction, la même écriture et le même événement ;
    rien d'autre (ni `create`, ni `transition`, ni le contrat `Item`, ni la méthode `items.update`, ni le contrôle des droits). Zone COORD ;
    prolonge CH-211 et CH-231. **Annonce P-6** au journal de BAO-2. Rejoue les essais de `items.update`, de l'import
    (`imports-*` qui écrivent des lignes du budget) et de la synchronisation des éléments (`sync-*` des éléments, `copies-*`). *(Orchestrateur, moment A, D-271.)*
- **Sans passage, sans changement de leur code** : `src/core/finance/config.ts` (clés réservées lues dans la constante), `src/core/domain/migration.ts`
  et `project-migration.ts` (CH-215 : définitions de `budgetToolFields`, la clé de la marque y entre), `src/core/portfolio/indicators.ts`
  (CH-212 : même aide), `src/core/sync/**`, `src/backend/modules/sync/**` (rejeu par le même `update`). Un rejeu de leurs essais le constate (point 9). *(Orchestrateur, moment A, D-271.)*

### 9. Essais attendus (rouges d'abord, sortie gardée) et mutations

- **Unitaires** (`tests/unit/bao8-depassement-outil.test.ts`, valeurs écrites à la main) : définitions du coût et de la somme gardée à
  `min: 0`, aide de lecture sans `min` (m1) ; valeur négative lue comme absente (coût calculé ; somme négative : geste non traité) ; le cas
  de m2 (point 2) ; `paidOverrunGoneMark` : commande relevée (exemple 13) et avoir (exemple 15) → marque ; commande relevée en partie,
  payé qui monte, commande et payé relevés ensemble → pas de marque ; pas de geste, ou marque déjà posée, ou clé envoyée dans le
  correctif, ou type non budgétaire, ou correctif qui ne change ni le payé ni le commandé (m5) → rien ; geste lu brut : l'exemple de m6
  (« vu », cause rendue obligatoire, commande relevée, cause rendue facultative, nouveau dépassement → alerte) ; réponse 16 : ligne
  traitée, annulée puis rétablie sans changer les montants → ni marque ni alerte ; lecture : marque posée → `lapsed`, alerte de 300 € dans les deux exemples, ni cause ni « vu »
  montrés, texte « nouveau : le précédent, traité pour 500 €, a disparu » ; payé qui monte (800 €, « revenue ») et rien à la baisse
  inchangés ; le geste écrit la marque à vide, et remet à vide les valeurs qu'il n'écrit pas quand `lapsed` ; export : « — » pour la cause
  et « Dépassement vu » d'un geste qui ne vaut plus ; `budgetToolReadFields` (bloc mal formé, sortes (a), (b), (c), sans exception) ;
  `budgetToolFieldDef` pour les cinq clés. *(Orchestrateur, moment A, D-271.)*
- **Intégration** (`tests/integration/bao8-depassement-outil-equipe.test.ts`) : `items.update` avec `-5` (coût) ou `-1` (somme gardée)
  refusé, `rev` et budget inchangés ; ligne écrite en base avec `-5` (écriture directe dans l'essai) : `items.list` la relit, le budget rend
  le coût calculé ; **marque** : « vu » par l'API, puis `items.update` du commandé (7 000 €) → la ligne porte `outil_depassement_disparu`,
  dans le **même** événement d'historique que le commandé (un seul `updated`, `rev` + 1) ; titre seul modifié : aucune marque (m5) ;
  réponse 16 par l'API (`items.transition` vers « Annulée », puis retour ; et `items.delete`, puis `items.restore`) : ni marque ni alerte ; puis payé 7 300 € → alerte de 300 € au budget et
  au portefeuille (égalité des messages) ; même parcours par un avoir (payé 5 900 €, puis 6 300 €) ; un compte qui ne peut pas modifier la
  ligne : refus, ni modification ni marque ; une ligne modifiée par l'import (`imports.*`) reçoit la marque de même ; une opération reçue
  rejouée (`replayed`) pose la même marque que l'écriture d'origine ; **historique** : cause « A », puis cause « B », coût vidé, « vu »
  retiré par l'API, marque posée puis retirée par un geste : l'historique de la ligne (`history.list({ entityId })`) garde « A » → « B »,
  le coût → « (vide) », « Oui » → « (vide) », « Dépassement disparu : (vide) → Oui » puis « Oui → (vide) », libellés par `describeItemEvent` ;
  un compte qui ne lit pas la ligne n'en reçoit aucun événement (`history.list` du projet et de l'élément, Journal `backup.auditQuery`) ;
  migration : clés gardées quand le type reste budgétaire, dans `dataLoss` sinon, et libellés gardés dans l'historique après une migration
  qui retire le type du budget (CH-232) ; **relais** (point 5, marque comprise). *(Orchestrateur, moment A, D-271.)*
- **unit-web** (`tests/unit-web/bao8-depassement-outil-ecran.test.ts`) : état « nouveau : le précédent… » sur la ligne, boîte vide pour
  un dépassement nouveau ; libellés de l'historique (CH-232), dont « Dépassement disparu » : jamais la clé technique. *(Orchestrateur, moment A, D-271.)*
- **e2e sur le produit construit** (`tests/e2e/bao8-depassement-outil.spec.ts`) : parcours de l'exemple 15 dans l'onglet Budget (« vu »
  pour 500 €, avoir saisi dans la fiche de la ligne, payé remonté → alerte de 300 €), puis l'historique de la ligne montre le « vu », la
  somme d'avant et « Dépassement disparu ». *(Orchestrateur, moment A, D-271.)*
- **Rejoués sans changement** : `sm06-changement-version`, `migration-traits`, `portfolio-bench`, `portfolio` (unit et intégration),
  `bao-16-*` du tableau de bord, `bao8-classeur-egalite`, `acces-fuites-listes`, `acces-fuites-balayage-complet`, `aud-3-trous`, et les
  quatre essais de l'historique de CH-232. *(Orchestrateur, moment A, D-271.)*
- **Mutations nommées** (suite de la relance 1 ; chacune dans une copie jetée, toutes à tuer) : (35) `min` retiré du coût ; (36) `min` retiré
  de la somme gardée ; (37) `min` appliqué aussi à la lecture (la ligne à `-5` rend la liste illisible) ; (38) `(paid.causeSource !== null
  || paid.seen)` dans `paidOverrunTreated` (m2) ; (39) marque ignorée à la lecture (pas d'alerte de 300 €) ; (40) marque non posée par un avoir
  (exemple 15) ; (41) marque posée sans disparition (commande relevée en partie : l'alerte revient à tort) ; (42) cause ou « vu » d'un geste
  qui ne vaut plus montrés sur la ligne ou dans l'export ; (43) geste sur un dépassement nouveau qui garde l'ancienne cause ; (44) `readItem`
  sans la tolérance du bloc mal formé ; (45) tolérance étendue à `update` ; (46) tolérance d'une clé mal typée ; (47) repli des libellés de
  l'historique retiré ; (48) marque non retirée par le geste suivant ; (49) marque écrite dans un second événement ou une
  seconde écriture (l'essai du même événement rougit) ; (50) marque posée malgré une valeur envoyée dans le
  correctif ; (50a) marque posée par un correctif qui ne change ni le payé ni le commandé (m5) ; (50b) geste lu par `seen` au lieu des
  valeurs brutes (m6) ; (50c) annulation ou suppression comptées comme une disparition (réponse 16). *(Orchestrateur, moment A, D-271.)*

### 10. Contrats (à inscrire par la coordination au § 8 de `docs/CONTRACTS.md`)

Ajouts seulement, sans modifier une ligne existante ; aucune méthode d'API nouvelle ; ni `Item` ni `items.update` changés. *(Orchestrateur, moment A, D-271.)*

- `BUDGET_LINE_TOOL_FIELDS.gone = 'outil_depassement_disparu'` (marque « dépassement disparu », écrite par l'outil, point 3). *(Orchestrateur, moment A, D-271.)*
- `BudgetLine.paidOverrun` : `lapsed: boolean` (marque posée : le dépassement traité par le dernier geste a disparu depuis ; ses
  valeurs restent sur la ligne mais ne valent plus). Commentaire du bloc (l. 148-155) complété. *(Orchestrateur, moment A, D-271.)*
- Aides exportées par `src/core/finance` (noyau, pas le contrat) : `budgetToolReadFields`, `budgetToolFieldDef`, `paidOverrunGoneMark`. *(Orchestrateur, moment A, D-271.)*

### 11. Règles de la session et dépendances

- Mêmes règles que la relance 1 (point 8 de sa section), dont : jamais touchés `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, le
  registre, `docs/CONTRACTS.md`, `src/core/access/catalog.ts`, `src/backend/modules/access/service.ts`, `src/backend/modules/finance/service.ts`,
  `src/core/sync/**` ; aucun rôle ni droit changé, aucun filtre nouveau ; aucune décision métier : un cas non écrit va en question au
  propriétaire dans le journal. *(Orchestrateur, moment A, D-271.)*
- **Non construit dans cette relance** : l'espace des dépassements (D-271, réponse 14) : étape 4d, section suivante, après cette
  relance. *(Orchestrateur, moment A, D-271.)*
- **Dépendances** : après la relance 1 intégrée (`0b6ecec9a`) ; **avant 4d, puis 4b et 4c** (mêmes fichiers, une seule session à la
  fois) ; la seconde
  moitié du portefeuille (CH-169, CH-171, CH-172) reste à son moment A, COORD-FUITES-D268 étant clos. *(Orchestrateur, moment A, D-271.)*
- Fin : journal de la fiche (UC, fichiers, commandes et décomptes, limites, demandes), `npm run typecheck`, `npm run lint:boundaries`,
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8`. *(Orchestrateur, moment A, D-271.)*

## Étape 4a, relance 3 (relecture de la relance 2 et D-271 réponse 17, moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Rien n'est construit ici. Arbre lu : branche `moment-a-bao8-r3`, tête
`b11ceae01` : relance 2 de 4a livrée par la session et intégrée (`b9d9cde23..2f24dca5a`, journal ci-dessus) ; ligne D-271 avec la
réponse 17. **Le constat vaut sur `b11ceae01`** : chaque numéro de ligne cité y a été vérifié. *(Orchestrateur, moment A, D-271.)*

- **Courte, faite par la session de l'étape 4d, juste avant elle** : une seule session, **niveau 3** (à cause de 4d) ; la relance 3 en est
  la partie préalable : la session la fait, l'envoie (journal, essais verts, commits), puis fait 4d. *(Orchestrateur, moment A, D-271.)*
- **UC** : UC-18 (dépassement déjà vu après une erreur de saisie corrigée), UC-37 en raccord (historique). Aucun UC clos. *(Orchestrateur, moment A, D-271.)*

### Sources

- **D-271, réponse 17** (mot pour mot dans D-271) : à « Erreur de saisie sur la ligne « Licences » : commandé 6 000 €, payé 6 500 €,
  dépassement de 500 € déjà marqué « vu ». Quelqu'un tape par erreur commandé 7 000 € (le dépassement disparaît), puis corrige à 6 000 €.
  Le dépassement de 500 € revient avec exactement les mêmes montants qu'au moment du « vu ». Faut-il le revoir ? » : « Non si montants
  identiques (Recommandé) » (option décrite : « L'outil reconnaît le retour exact aux montants du « vu » (commandé 6 000, payé 6 500) :
  déjà vu. Tout autre montant, par exemple après un avoir puis 300 € de dépassement, donne une alerte. L'historique garde tout. »). *(Orchestrateur, moment A, D-271.)*
- **Relecture de niveau 3 du code de la relance 2** (transmise par la coordination) : le code livré est juste ; trois essais manquent (m1
  à m3 ci-dessous). *(Orchestrateur, moment A, D-271.)*
- **D-271, réponse 18** (mot pour mot dans D-271) : « Oui, alerte de 100 € » (option décrite : « Seul le retour aux montants exacts du
  « vu » (6 000 / 6 500) est reconnu ; ici l'alerte de 100 € demande un nouveau « vu ». ») : avoir partiel à 6 400 €, erreur 7 000 € puis
  corrigée à 6 000 € → alerte de 100 € ; c'est la règle du point 1. Relecture de niveau 3 de la relance 3 et de 4d : « conforme avec
  réserves », R1 à R8 faites ci-dessous. *(Orchestrateur, moment A, D-271.)*

### Constat sur le code livré (vérifié sur `b11ceae01`)

- `linePaidOverrun` (`src/core/finance/budget-outlook.ts` l. 180-207) : `lapsed` = marque posée (l. 184) ; sous la marque, cause de
  l'outil, cause de l'ancien champ, coût de l'outil et « vu » sont ignorés (l. 185-190) ; `paidOverrunTreated` exige `!lapsed`
  (l. 213-215). Dans l'exemple de la réponse 17, la correction (commandé 7 000 € → 6 000 €) ne pose pas de marque (il y a de nouveau un
  dépassement), mais la marque posée par l'erreur (6 000 € → 7 000 €) reste : `lapsed` vrai, **alerte de 500 €**, contraire à la réponse 17. *(Orchestrateur, moment A, D-271.)*
- `paidOverrunGoneMark` (l. 226-243) lit le geste sur les valeurs **après** le correctif (l. 238) ; `paidOverrunGesture` (l. 280-288)
  écrit la cause ou le « vu », la somme gardée et la marque à vide ; aucune clé ne garde le commandé du moment du geste. Le payé du moment
  du geste se déduit du commandé et de la somme gardée (somme gardée = payé − commandé, arrondie au centime). *(Orchestrateur, moment A, D-271.)*
- `items.ts` : la marque est ajoutée aux valeurs l. 324, avant `authorizeServiceWrite` (l. 335) ; l'essai des droits
  (`tests/integration/bao8-depassement-outil-equipe.test.ts` l. 387-395) est refusé par la porte de l'API (`FORBIDDEN` à l'appel), pas
  par le contrôle du service : il ne prouve pas l. 335 (relecture, m1). *(Orchestrateur, moment A, D-271.)*

### 1. Réponse 17 : retour exact aux montants du geste (proposition de la coordination)

- **Sixième clé de l'outil** : `outil_depassement_commande` (« Commandé au geste », `number`, `min: 0`), écrite **par le geste** avec la
  somme gardée : le commandé compté du moment (vide compté 0). Ajoutée à `BUDGET_LINE_TOOL_FIELDS` (clé `committed`) et à la liste unique
  des définitions (l. 90-96) ; elle suit tout ce qui lit cette liste (clés réservées, lecture et écriture CH-211, CH-231, migration
  CH-215, historique CH-218 et CH-232, essais qui parcourent la constante). Le payé du geste n'est pas gardé : il vaut commandé au geste +
  somme gardée. *(Orchestrateur, moment A, D-271.)*
- **Règle — choix de la coordination, pour tenir ensemble les réponses 6, 15 et 17** (remplace, le 2026-11-25, la règle lue à la lecture
  écrite d'abord, qui faisait revenir l'alerte quand le dépassement baissait après un retour exact, contraire à « rien ne revient s'il
  baisse ») : quand une modification du payé ou du commandé ramène la ligne **exactement** aux montants du geste — commandé compté =
  commandé au geste **et** dépassement calculé = somme gardée, au centime (`roundAmount`) — l'outil **retire la marque** « dépassement
  disparu ». Le geste vaut alors de nouveau **pleinement** et la règle ordinaire s'applique : rien ne revient s'il baisse, l'alerte
  revient s'il grandit. Tout autre montant sous la marque : `lapsed` vrai, alerte, comme la relance 2 (avoir puis 300 € : réponse 15).
  *Correction de la coordination (demande BAO-8-D23) : l'exemple de la question 18 portait une erreur de calcul (6 000 / 6 400 laisse
  400 € de dépassement, pas 100 €) ; lire 6 100 € au lieu de 6 400 € dans cet exemple ; la règle ne dépend pas du chiffre.* *(Orchestrateur, D-271.)*
  **Seul** le retour aux montants exacts **du geste** est reconnu (D-271, réponse 18) : avoir partiel à 6 400 € (100 €, pas d'alerte, il
  baisse), puis erreur 7 000 € (marque) corrigée à 6 000 € : la ligne revient à 6 000 / 6 400, qui ne sont pas les montants du geste
  (6 000 / 6 500) → marque gardée, **alerte de 100 €**, à marquer « vu » de nouveau. *(Orchestrateur, moment A, D-271.)*
- **Dépassement nouveau sous la marque, puis retour exact** (relecture R1, cas non écrit d'abord ; choix de la coordination) : « vu » pour
  500 € à 6 000 / 6 500 ; avoir à 5 900 € → marque ; payé 6 300 € → dépassement **nouveau** de 300 €, alerte, non traité ; payé 6 500 € →
  retour exact aux montants du geste : la marque est retirée, le « vu » de 500 € vaut de nouveau, **plus d'alerte**. Le retrait ne
  regarde que le **dernier** geste gardé sur la ligne : si le dépassement de 300 € avait reçu un geste (nouveau « vu » pour 300 €), ce
  geste a remplacé les valeurs de l'outil (l'ancien reste dans l'historique) et le payé de 6 500 € est une hausse au-delà de 300 € :
  alerte de 500 €, « revenue : traitée pour 300 € ». *(Orchestrateur, moment A, D-271.)*
- **Où et comment** : même chemin que la pose (CH-233) : `items.update`, après le calcul des formules, **dans la même opération** que la
  modification (même transaction, même écriture, même événement d'historique), **sous le droit de celui qui modifie la ligne** ; jamais à
  la lecture ni en tâche de fond. Mêmes conditions que la pose : le correctif n'envoie pas lui-même la clé de la marque ; il change le payé
  ou le commandé (m5) ; le geste est lu sur les valeurs brutes après le correctif (m6), avec un commandé au geste gardé. La clé est
  **retirée** des valeurs (pas écrite à `null`) : aujourd'hui `items.ts` l. 324 fusionne le résultat de l'aide (`{ ...computed, ...marque }`),
  ce qui garderait un `null` ; l'aide rend donc les valeurs à écrire (marque ajoutée ou retirée) et `items.ts` les prend telles quelles
  (CH-233 étendu, même ligne). *(Orchestrateur, moment A, D-271.)*
- **Rien n'est effacé** (réponse 12) : la pose (« Dépassement disparu : (vide) → Oui ») et le retrait (« Oui → (vide) ») restent dans
  l'historique de la ligne et le Journal, chacun dans l'événement de la modification qui l'a causé. La lecture « à dire au propriétaire »
  écrite d'abord (une baisse après un retour exact donnait une alerte) **n'a plus lieu**. *(Orchestrateur, moment A, D-271.)*
- **Écran et export** : après un retour exact, la ligne est un dépassement traité ordinaire (« Dépassement vu », « Dépassement
  expliqué ») ; **aucune info-bulle** de plus (plus rien sur la ligne ne le distingue : la disparition et le retour se lisent dans
  l'historique et dans l'espace des dépassements de 4d). La donnée `exactReturn` proposée d'abord n'est plus utile. *(Orchestrateur, moment A, D-271.)*
- **Lignes d'avant cette relance** (geste sans commandé gardé) : **choix prudent de la coordination** : aucun retour exact n'est reconnu,
  la marque n'est pas retirée (`lapsed` reste vrai) : alerte, une fois, jusqu'à un geste qui garde le commandé ; rien n'est deviné. Seuls des postes
  d'essai sont concernés (les relances 1 et 2 ne sont pas sorties dans une version distribuée). *(Orchestrateur, moment A, D-271.)*
- **Espace des dépassements (étape 4d)** : un retour exact ne crée **pas** de dépassement nouveau : un seul dépassement, avec l'étape
  « disparu du 10/04/2026 au 12/04/2026, revenu aux montants du geste », lue dans l'historique par la pose puis le retrait de la marque
  (relecture R6 : ni « erreur corrigée », la cause du retour n'étant pas connue, ni « du « vu » », le geste pouvant être une cause). Section
  4d recalée (reconstruction, essai, mutation (68)). *(Orchestrateur, moment A, D-271.)*
- **Code** : fichiers de BAO-8 : `budget-outlook.ts` (définition ; `paidOverrunGesture` qui écrit le commandé au geste, remis à jour à
  chaque geste ; `paidOverrunGoneMark` qui rend les valeurs à écrire, marque posée ou retirée ; `linePaidOverrun` inchangé, sauf
  `committedCounted` qu'il rend désormais : `lapsed` reste « marque posée ») ; guide 06 (exception de BAO-8) : une phrase « Si les montants reviennent exactement à ceux du « vu » ou de la cause
  (erreur de saisie corrigée), c'est le même dépassement, déjà vu : la marque « dépassement disparu » est retirée, pas d'alerte, et
  l'historique garde la disparition et le retour ; tout autre montant donne une alerte. » ; hors de BAO-8 : `items.ts` l. 324 (CH-233
  étendu : valeurs rendues par l'aide prises telles quelles), annonce P-6 complétée à BAO-2. *(Orchestrateur, moment A, D-271.)*

### 2. Essais manquants de la relance 2 (relecture de niveau 3 ; le code livré est juste)

- **m1 — contrôle du service** : un cas d'intégration par un **appelant interne**, sans la porte de l'API : par exemple un import
  (`imports.execute`) fait par un compte qui lit la ligne mais ne l'écrit pas, dont le fichier relève le commandé au-delà du payé ;
  attendu : ni modification, ni marque, `rev` inchangé. La session vérifie que ce cas **tue** la mutation « sauter
  `authorizeServiceWrite` (`items.ts` l. 335) quand la marque est posée » ; `imports.execute` appelle `items.update` directement
  (`src/backend/modules/imports/service.ts` l. 956) ; si un contrôle de l'import refuse avant (`update` alors jamais atteint), la session
  prend un autre appelant interne qui atteint `update` et le dit au journal. Correction de la relecture (R4) : la l. 1486 de ce fichier
  n'est pas un contrôle de `execute` mais la décision à blanc de l'**annulation d'un lot** (`revertRefusal`, l. 1475-1489), faite sur des
  valeurs (`{ ...current.fields, ...before.fields }`) qui portent **encore** la marque : sans effet sur les droits (aucun droit par champ),
  à savoir pour lire ses essais. *(Orchestrateur, moment A, D-271.)*
- **m2 — geste et montant dans le même correctif** (unitaire, `paidOverrunGoneMark`) : `{ vu: vrai, traité: 500, payé: 5 900 }` sur une
  ligne au commandé 6 000 € → la marque se pose tout de suite ; inverse : `{ vu: vide, payé: 5 900 }` sur une ligne traitée (geste retiré
  et avoir ensemble) → pas de marque. Les deux tuent la mutation « geste lu sur les valeurs d'avant » (`budget-outlook.ts` l. 238). *(Orchestrateur, moment A, D-271.)*
- **m3 — cause d'un ancien champ sous la marque** (unitaire) : ancienne méthode, cause écrite dans l'ancien champ, « vu » pour 500 €,
  marque posée, nouveau dépassement de 300 € → `causeText: null`, `causeSource: null`, « — » dans la colonne « Cause du dépassement » de
  l'export ; tue la mutation qui retire `lapsed ? null :` (l. 188). *(Orchestrateur, moment A, D-271.)*

### 3. Essais de la réponse 17 et mutations

- **Unitaires** (`tests/unit/bao8-depassement-outil.test.ts`) : exemple de la réponse 17 (« vu » pour 500 € à 6 000 / 6 500 ; commandé
  7 000 € : marque posée ; commandé 6 000 € : marque **retirée** par l'aide, pas d'alerte ; puis payé 6 400 € : pas d'alerte (il baisse) ;
  puis payé 6 800 € : alerte de 800 €, « revenue : traitée pour 500 € ») ; retour à 6 000 € avec un payé de 6 501 € : marque gardée,
  alerte ; correctif sans changement du payé ni du commandé : rien ; clé envoyée dans le correctif : elle l'emporte ; avoir puis 300 €
  (réponse 15) : alerte inchangée ; geste sans commandé
  gardé sous la marque, montants exacts : alerte (choix prudent) ; le geste écrit le commandé compté (vide → 0) ; égalité budget ↔
  portefeuille du retour exact ; **réponse 18** : avoir à 6 400 €, erreur 7 000 €, corrigée à 6 000 € → marque gardée, alerte de 100 € ;
  **R1** : avoir 5 900 € (marque), payé 6 300 € (alerte de 300 €), payé 6 500 € (marque retirée, plus d'alerte) ; **R2** (cas inverse) :
  sous la marque, commandé 6 200 € et payé 6 700 € (dépassement 500 € = somme gardée, mais commandé ≠ 6 000 €) → marque gardée,
  alerte ; le retrait ne touche aucune autre clé de l'outil (cause, « vu », coût, somme, commandé au geste inchangés). *(Orchestrateur, moment A, D-271.)*
- **Intégration** (`tests/integration/bao8-depassement-outil-equipe.test.ts`) : parcours de la réponse 17 par l'API (`items.update`
  7 000 €, puis 6 000 €, puis payé 6 400 €, puis 6 800 €) : marque posée puis retirée, chacune dans l'événement de sa modification
  (« (vide) → Oui », puis « Oui → (vide) ») et sans écriture de plus ; pas d'alerte au budget ni au portefeuille avant 6 800 € ; alerte de
  800 € ensuite ; la clé est absente des champs après le retrait (pas `null`) ; **R3** : marque posée, puis commandé remis à 6 000 € par
  un **appelant interne** pour un compte qui lit la ligne sans l'écrire (même technique que m1) : ni modification, ni retrait, `rev`
  inchangé ; **R4** : import qui relève le commandé à 7 000 € (marque posée, dans l'événement de l'import), puis annulation du lot
  (`imports.revert`, qui passe par `items.update`, l. 1575-1583) : commandé remis à 6 000 €, marque retirée, pas d'alerte ; plus les cas
  m1 du point 2. *(Orchestrateur, moment A, D-271.)*
- **Mutations nommées** (suite) : (63) retour exact ignoré (alerte de 500 €) ; (64) retour reconnu sur le seul commandé (payé 6 501 € sans
  alerte) ; (65) retour reconnu pour un geste sans commandé gardé ; (66) commandé au geste non écrit, ou non remis à jour, par
  `paidOverrunGesture` ; (67) retrait qui remet aussi à vide d'autres clés de l'outil (cause, « vu », coût, somme ou commandé au geste)
  — elle remplace l'ancienne (67), qui doublait (63) (relecture R8) ; (69) retrait écrit dans un second
  événement ou une seconde écriture, ou à la lecture ; (70) retrait par un correctif qui ne change ni le payé ni le commandé ; (71) marque
  écrite à `null` au lieu d'être retirée ; (72) retour reconnu sur la seule somme gardée (commandé 6 200 €, payé 6 700 € sans alerte,
  R2) ; (73) retrait refusé quand un dépassement nouveau, non traité, est passé sous la marque (cas R1 : alerte gardée à 6 500 €) ; plus
  celles de m1 à m3 (point 2). *(Orchestrateur, moment A, D-271.)*

### 4. Contrats (à inscrire par la coordination au § 8 de `docs/CONTRACTS.md`)

- Déjà inscrits au § 8 de `docs/CONTRACTS.md` (l. 456, relance 2) : `BUDGET_LINE_TOOL_FIELDS.gone`, `BudgetLine.paidOverrun.lapsed`. *(Orchestrateur, moment A, D-271.)*
- Ajoutés par la relance 3 : `BUDGET_LINE_TOOL_FIELDS.committed = 'outil_depassement_commande'` (commandé compté au moment du geste) ;
  `BudgetLine.paidOverrun.committedCounted: number` (commandé compté du moment, vide = 0, pour le geste), champ **obligatoire** de la
  réponse comme `lapsed` (postes et point à la même version). Commentaire du bloc complété ;
  `exactReturn`, proposé d'abord, n'est pas ajouté (la marque est retirée à l'écriture). Aucune méthode d'API
  nouvelle. *(Orchestrateur, moment A, D-271.)*

### 5. Fichiers, passages, règles, dépendances

- **Fichiers** : ceux de BAO-8 (`budget-outlook.ts`, essais `bao8-*`) ; contrat `finance.ts` (BAO-8 seul titulaire) ; guide 06
  (exception de BAO-8, paragraphe du dépassement) ; `items.ts` l. 324 par CH-233 étendu. *(Orchestrateur, moment A, D-271.)*
- **Aucun passage nouveau** : **CH-233 est étendu** à la même ligne de `items.ts` (l. 324 : les valeurs à écrire sont celles que rend
  l'aide, marque posée ou retirée ; rien d'autre ; **annonce P-6 complétée** au journal de BAO-2) ; la lecture (CH-231), la migration,
  l'historique et le Journal lisent la liste unique des définitions et prennent la sixième clé sans changement de leur code. Le numéro
  CH-234 n'est pas pris. *(Orchestrateur, moment A, D-271.)*
- **Choix de la session gardé** : « sa trace reste dans l'historique de la ligne » au lieu de « sa cause reste… » (journal de la
  relance 2) ; la coordination l'accepte. *(Orchestrateur, moment A, D-271.)*
- Mêmes règles que les relances 1 et 2 ; aucun rôle ni droit changé ; aucune décision métier (un cas non écrit va en question au
  propriétaire dans le journal). *(Orchestrateur, moment A, D-271.)*
- **Dépendances** : après la relance 2 intégrée (`b11ceae01`) ; **même session que 4d, juste avant elle** ; avant 4b et 4c. *(Orchestrateur, moment A, D-271.)*
- Fin de la partie relance 3 : journal de la fiche, `npm run typecheck`, `npm run lint:boundaries`,
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8`, envoi ; puis 4d. *(Orchestrateur, moment A, D-271.)*

## Étape 4d — espace des dépassements (D-271, réponse 14, moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Rien n'est construit ici. Arbre lu : branche `moment-a-bao8-r2`, tête
`7f7beac78` (relance 1 de 4a intégrée ; relance 2 écrite, pas construite ; ligne D-271 avec les réponses 14 et 15). **Le constat vaut sur
`7f7beac78`** : chaque numéro de ligne cité y a été vérifié. *(Orchestrateur, moment A, D-271.)*

- **La session fait d'abord la relance 3 de 4a** (section précédente, « partie préalable », ajoutée le 2026-11-25) : elle la fait,
  l'envoie (journal, essais verts, commits), **puis** fait 4d, dans la même session. *(Orchestrateur, moment A, D-271.)*
- **Niveau du modèle** : **niveau 3, effort élevé** (consigne de la coordination). Raison : lecture de l'historique des lignes sous les
  droits de chaque compte (historique, ligne, lecteur partiel), reconstruction des dépassements passés, même contenu dans un fichier
  exporté ; une fuite y dirait l'existence ou la cause d'une ligne non lue. *(Orchestrateur, moment A, D-271.)*
- **UC** : UC-18 (dépassements et justifications), UC-37 (historique relu), UC-08 (lecture selon les droits), UC-17 en lecture (export
  du budget). Aucun UC clos. *(Orchestrateur, moment A, D-271.)*
- **Ordre** : **après la relance 2 de 4a** (la marque « dépassement disparu » et la lecture des clés de l'outil), **après la relance 3**
  (retour exact aux montants du geste, faite juste avant par la même session) et **avant 4b et 4c**
  (mêmes fichiers d'écran et d'export : `BudgetTab.tsx`, `budget-export.ts`, une seule session à la fois). *(Orchestrateur, moment A, D-271.)*

### Sources

- **D-271, réponse 14** (question 21 de cette fiche, mot pour mot dans D-271) : « Oui, tout de suite » (option décrite : « Elle passe
  avant le budget complet (4b) et la répartition par année (4c). »). La question décrivait : « dans l'onglet Budget, une section
  « Dépassements » qui liste chaque dépassement passé ou présent des lignes que le compte lit, avec ses dates, sa cause, son coût, le
  « vu » et qui l'a fait, et le même contenu dans l'export du budget. […] Rien n'est stocké en plus : tout est relu dans l'historique. » *(Orchestrateur, moment A, D-271.)*
- **D-271, réponses 12, 13 et 15** : rien n'est effacé de l'historique ; un nouveau dépassement après la disparition du précédent donne une
  alerte ; marque « dépassement disparu » écrite par l'outil (relance 2, point 3). **Règle des fuites (D-267)** : ne rien révéler. *(Orchestrateur, moment A, D-271.)*

### Constat (vérifié sur `7f7beac78`)

- **Données** : l'événement `created` d'un élément porte ses valeurs de départ (`data.fields`, `src/backend/modules/core/items.ts`
  l. 286-293 sur `7f7beac78` ; la session relit les lignes sur sa base, décalées par CH-233) ; chaque `updated` porte l'ancienne et la nouvelle valeur de chaque champ changé (l. 326-331, 347-355 sur `7f7beac78`), clés de l'outil
  comprises ; `migrated` et `migration_reverted` de même (`project-migration.ts` l. 268-293). `HistoryEvent` porte `at`, `actorName`,
  `action`, `changes`, `data` (`src/core/contracts/entities.ts` l. 816-829). Toute l'histoire d'un dépassement (apparition, gestes,
  disparition, nouveau) se relit donc dans l'historique de la ligne ; rien n'est à stocker en plus. *(Orchestrateur, moment A, D-271.)*
- **Lecture** : `history.list` (`src/core/contracts/api/core.ts` l. 584-600 : `projectId`, `entityId`, `kinds`, `limit` jusqu'à 1 000,
  `beforeSeq`) ; droit « Lire l'historique » (`src/core/access/catalog.ts` l. 289 : projet, sinon élément) ; filtre par événement
  (`src/backend/modules/access/service.ts` l. 2809-2855) : un événement n'est rendu que si le compte lit l'élément ; sans lecture de tout
  le projet, il passe par `reduceObjectEvents`, mais `item:created`, `item:updated`, `item:transitioned`, `item:migrated` (et
  `deleted`, `restored`, `migration_reverted`) sont dans `OBJECT_CONTENT_EVENTS` (l. 423-424) et sont rendus **tels quels** (l. 3145) :
  les valeurs d'une ligne lue restent entières (relecture m2). Le droit de lire le budget et celui de lire l'historique sont distincts : un compte
  peut lire les lignes sans lire leur historique. *(Orchestrateur, moment A, D-271.)*
- **Précédents à suivre** : l'écran demande le droit **avant** l'appel, sans refus inscrit (`callIfAllowed`, `decisionFor`,
  `src/renderer/components/permissions.ts` l. 70-85 ; `src/renderer/features/reminders/activity-data.ts` l. 110-117) ; l'export du tableau
  de bord lit l'historique par l'API, sous les droits du compte, seulement si la section est demandée après que le bouton a vérifié le
  droit (`src/backend/modules/documents/bao16-dashboard.ts` l. 53 ; `src/renderer/components/print/DashboardExportButton.tsx` l. 21-31). *(Orchestrateur, moment A, D-271.)*
- **Budget d'un lecteur partiel** : `finance.budget` rend les seules lignes que le compte lit (D12) ; l'export du budget lit par l'API,
  sous les droits du compte (`src/backend/modules/finance/budget-export.ts` l. 1-11, 42-43). *(Orchestrateur, moment A, D-271.)*

### Résultats attendus

- **Section « Dépassements »** de l'onglet Budget, sous les alertes : pour chaque ligne du budget **que le compte lit** (les lignes de
  `finance.budget`, jamais une autre), chaque dépassement **passé ou présent** : date d'apparition ; payé et commandé à l'apparition ;
  dépassement le plus haut ; chaque geste (cause écrite, « vu », coût saisi) avec sa date, **qui l'a fait** (`actorName` de l'événement)
  et la somme gardée ; date de disparition (marque) et sa raison (« commande relevée », « payé baissé ») ou « présent » ; les étapes sans marque
  (« ligne annulée du … au … », réponse 16) sous le même dépassement ; un
  dépassement **présent** dit aussi son état d'aujourd'hui (« à expliquer », « de N € », « expliqué », « vu », « revenue »), par la même
  aide que la ligne (`paidOverrunLabel`). Toutes les causes successives restent listées (réponse 12 : rien n'est effacé). Ordre : par
  référence de ligne, puis par date. Aucun total sur des lignes non lues. *(Orchestrateur, moment A, D-271.)*
- Exemple de la réponse 14 : « LB-3 « Licences » — dépassement apparu le 01/03/2026 (payé 6 500 €, commandé 6 000 €), « vu » pour 500 €
  le 03/03/2026 par le compte A, disparu le 10/04/2026 (commande relevée) ; dépassement apparu le 02/05/2026 (payé 7 300 €, commandé
  7 000 €), cause « Frais de port » le 05/05/2026 par le compte B, présent : expliqué ». *(Orchestrateur, moment A, D-271.)*
- **Choix de la coordination, règle des fuites (D-267)** : un compte qui lit le budget mais **pas l'historique** de la ligne ne voit que
  **l'état présent** (le dépassement d'aujourd'hui, sa cause et son « vu », données de la ligne qu'il lit), sans dates, sans gestes passés,
  avec la phrase « L'historique des dépassements n'est pas montré : votre compte ne lit pas l'historique de ce projet. » ; un droit
  d'historique **sous condition** (aperçu `partial`) est traité de même (aucun appel qui pourrait être refusé) ; **rien d'une ligne qu'il
  ne lit pas, ni son existence** (ni ligne, ni nombre, ni phrase qui la suppose). *(Orchestrateur, moment A, D-271.)*
- **Section repliée, lue à la demande** (relecture m9) : repliée, elle montre l'état présent (depuis `finance.budget`) et un bouton
  « Afficher les dépassements passés » ; **aucun appel** `history.list` tant qu'elle est fermée (charge : un appel par ligne). *(Orchestrateur, moment A, D-271.)*
- **Lecture** (à l'ouverture seulement) : l'écran lit le droit par `decisionFor('history.list', projectId)` ; seulement à `yes`, il lit, pour chaque ligne du budget,
  `history.list({ projectId, entityId, kinds: ['item'], limit: 1000 })`, page après page par `beforeSeq` ; aucun appel sinon, donc aucun
  refus inscrit. Rien n'est écrit ; aucune méthode d'API nouvelle ; aucun filtre d'accès nouveau : les événements sont ceux que le filtre
  existant rend au compte. *(Orchestrateur, moment A, D-271.)*
- **Reconstruction** : une aide pure de BAO-8, `budgetOverrunEpisodes(def, cfgs, line, events)` (fichier nouveau
  `src/core/finance/budget-overruns.ts`), rejoue les événements d'une ligne dans l'ordre (`seq`) à partir des valeurs de `created` : un
  dépassement **apparaît** quand payé > commandé (vide compté 0) d'une ligne non annulée ; il ne prend fin, et un dépassement suivant n'est
  **nouveau**, que **par la marque** « dépassement disparu » (relance 2, point 3 ; réponse 16) ; une annulation, une suppression ou une
  disparition sans marque (donnée d'avant la relance 2, migration) s'affichent comme une **étape du même dépassement** (« ligne annulée
  du 12/04/2026 au 13/04/2026 », « supprimée du … au … », « sans dépassement du … au … ») ; une marque suivie d'un **retour exact**
  aux montants du geste (relance 3, réponses 17 et 18 : la marque est alors retirée par l'outil) ne crée pas non plus de dépassement
  nouveau : étape « disparu du … au …, revenu aux montants du geste » du même dépassement, lue par la pose puis le retrait de la marque
  (R6 : sans « erreur corrigée ») ; **retrait par l'outil ou par un geste** (R1) : un événement qui retire la marque **sans changer de clé de
  geste** (somme gardée, cause, « vu », commandé au geste) et qui change le payé ou le commandé est un retrait par l'outil (retour exact) ;
  un événement qui écrit une clé de geste est un geste (nouveau traitement) ; **dépassement nouveau sous la marque puis retour exact**
  (cas R1 de la relance 3) : le dépassement nouveau (300 €, non traité) **se clôt** au retrait, raison « revenu aux montants du geste
  précédent », et le dépassement d'avant **reprend** (étape « disparu du … au …, revenu aux montants du geste ») ; un dépassement nouveau commence au premier état sous la marque dont les
  montants ne sont pas ceux du geste, comme `linePaidOverrun` le dit (`lapsed`) ; les gestes sont les changements des clés de
  l'outil pendant le dépassement ; mêmes règles que `linePaidOverrun` (aucun second calcul du dépassement : l'aide de la relance 1 est
  appelée sur les valeurs reconstruites). Les champs du commandé et du payé sont ceux de la version **actuelle** de la méthode. *(Orchestrateur, moment A, D-271.)*
- **Export du budget** (PDF et Excel) : même contenu, un tableau « Dépassements » après les lignes : une ligne par geste (et une ligne pour
  un dépassement sans geste), colonnes « Réf. », « Objet », « Apparu le », « Payé à l'apparition », « Commandé à l'apparition »,
  « Dépassement le plus haut », « Geste », « Cause », « Coût du dépassement », « Somme gardée », « Geste par », « Geste le », « Disparu
  le », « Raison » ; pour une étape « disparu puis revenu aux montants du geste », « Disparu le » porte la date de la pose de la marque et
  « Raison » « revenu aux montants du geste le JJ/MM/AAAA » (date du retrait), le dépassement restant le même ; pour un dépassement
  nouveau clos par ce retour, « Disparu le » porte la date du retrait et « Raison » « revenu aux montants du geste précédent » (R6) ;
  montants en **cellules nombre** au format de la devise (D-267, réponse 2), dates comme la colonne « Date » existante ;
  pour un compte sans historique, l'état présent seulement et la même phrase. Paramètre facultatif nouveau de `finance.exportBudget` :
  `overrunHistory?: boolean`, demandé par le bouton seulement si l'aperçu de `history.list` est `yes` (précédent de l'export du tableau
  de bord) ; le serveur lit alors l'historique par l'API, sous les droits du compte ; absent : état présent seulement. *(Orchestrateur, moment A, D-271.)*
- **Guide** (`docs/guide/06-risques-budget.md`, sous « Budget », sous-section nouvelle « Dépassements », exception de BAO-8) : ce que la
  section montre, ce qu'un compte sans historique voit, le même contenu à l'export ; une ligne supprimée (ou dont le type n'est plus
  budgétaire) sort de l'espace, ses dépassements restent dans l'historique et le Journal, et une ligne restaurée y revient (m4). *(Orchestrateur, moment A, D-271.)*

### Fichiers et passages

- **Fichiers attribués (seuls modifiables)** : `src/core/finance/budget-overrun*.ts` (nouveau, ajouté à la liste de la fiche) ;
  `src/core/finance/budget-export.ts` ; `src/backend/modules/finance/budget-export.ts` ; `src/renderer/features/finance/BudgetTab.tsx` ;
  `src/renderer/features/finance/BudgetOverrun*.tsx` (section nouvelle) ; `src/renderer/features/finance/BudgetExport*.tsx` (bouton :
  aperçu du droit et paramètre) ; essais `bao8-*` ; `tests/fixtures/bao8/**` ; cette fiche. *(Orchestrateur, moment A, D-271.)*
- **Fichiers partagés (ajouts annoncés au journal)** : `src/core/finance/index.ts` (une ligne `export * from './budget-overruns'`) ;
  `src/renderer/features/finance/finance.css` (classes nouvelles préfixées `finance-overrun-`, comme la relance 1 l'accorde, ici aussi
  pour la section) ; `docs/guide/06-risques-budget.md` (sous-section nouvelle sous « Budget »). *(Orchestrateur, moment A, D-271.)*
- **Contrat** `src/core/contracts/api/finance.ts` : BAO-8 seul titulaire ; ajout du paramètre facultatif `overrunHistory` de
  `finance.exportBudget` (l. 455-461 sur `36d74a03b` ; la session relit les lignes), rien d'autre. *(Orchestrateur, moment A, D-271.)*
- **Aucun passage nouveau** : aucun fichier d'un autre titulaire n'est touché ; ni `src/core/access/**`, ni
  `src/backend/modules/access/service.ts`, ni `src/backend/modules/core/history.ts`, ni `src/backend/modules/finance/service.ts` (lus
  seulement) ; le droit « Lire l'historique » et son filtre restent tels quels. Le numéro CH-234 n'est pas pris. *(Orchestrateur, moment A, D-271.)*

### Essais attendus (rouges d'abord, sortie gardée)

- **Unitaires** (nouveau `tests/unit/bao8-espace-depassements.test.ts`, événements écrits à la main) : apparition, gestes, disparition par
  commande relevée (exemple 13), par avoir (exemple 15), par la marque seule ; annulation puis retour sans marque : étape « ligne annulée
  du … au … » du même dépassement, aucun dépassement nouveau (réponse 16) ; suppression puis restauration de même ; retour exact aux
  montants du geste après une marque (réponse 17) : un seul dépassement, étape « revenu aux montants du geste » ; réponse 18 (6 000 / 6 400
  après l'erreur) : dépassement nouveau de 100 € ; cas R1 (5 900, puis 6 300, puis 6 500) : le dépassement de 300 € se clôt « revenu aux
  montants du geste précédent », le premier reprend ; un retrait par l'outil n'est jamais lu comme un geste ; dépassement nouveau après
  une marque (autres montants) ; hausse dans
  un même dépassement (« revenue ») ; causes successives toutes gardées ; geste attribué à l'auteur de **son** événement ; ligne sans
  événement `created` lisible (copie) : départ « non connu » ; égalité avec `linePaidOverrun` sur l'état présent ; document d'export :
  tableau, cellules nombre, « — » où rien n'est connu. *(Orchestrateur, moment A, D-271.)*
- **Droits** (nouveau `tests/integration/bao8-espace-depassements-droits.test.ts`, projet en équipe) : (1) **compte qui ne lit pas la
  ligne** : ni la ligne, ni ses gestes, ni un nombre ou une phrase qui la suppose, à l'écran (données de la section) comme à l'export
  (document égal à celui d'un projet sans cette ligne) ; (2) **compte qui lit le budget sans l'historique** : état présent seulement,
  la phrase, **aucun appel** `history.list` (aucun refus inscrit au Journal : nombre d'`access_denial` inchangé) ; export avec
  `overrunHistory: true` demandé quand même : refus, ou historique vide et état présent seulement (`history.list({ entityId })` rend
  parfois une liste vide sans trace, `access/service.ts` l. 1292 ; relecture m3) ; **jamais un geste passé** ; (3) **lecteur partiel** (lit une partie des lignes et l'historique du
  projet) : seuls ses dépassements, égaux à ceux d'un projet qui ne contiendrait que ses lignes ; aucun événement d'une autre ligne
  employé ; (4) droit d'historique sous condition (`partial`) : comme (2) ; (5) un compte qui lit tout : l'exemple de la réponse 14
  complet. *(Orchestrateur, moment A, D-271.)*
- **unit-web** (nouveau `tests/unit-web/bao8-espace-depassements-ecran.test.ts`) : section, ordre, textes, phrase du compte sans
  historique, aucun appel quand l'aperçu n'est pas `yes`, **aucun appel tant que la section est fermée** (m9). *(Orchestrateur, moment A, D-271.)*
- **e2e sur le produit construit** (nouveau `tests/e2e/bao8-espace-depassements.spec.ts`) : parcours de l'exemple de la réponse 14 dans
  l'onglet Budget (« vu », commande relevée, nouveau dépassement, cause), la section le montre, l'export Excel le relit ; un second compte
  sans historique voit l'état présent seulement. *(Orchestrateur, moment A, D-271.)*
- **Rejoués sans changement** : `bao8-export` (unit et intégration ; colonnes existantes inchangées), `bao8-classeur-egalite`,
  `acces-fuites-listes`, `acces-fuites-balayage-complet`, `coord-d268-relance2-budget`, les essais `bao-16-*` du tableau de bord
  (activité). *(Orchestrateur, moment A, D-271.)*
- **Mutations nommées** (suite des relances de 4a ; toutes à tuer) : (51) une ligne hors de `finance.budget` dans la section ; (52)
  `history.list` appelé sans aperçu `yes` (un refus s'inscrit) ; (53) `partial` traité comme `yes` ; (54) gestes passés montrés à un compte
  sans historique ; (55) disparition par avoir non vue (marque seule lue) ; (56) geste attribué à l'auteur du dernier événement ; (57)
  causes anciennes d'un même dépassement retirées ; (58) montants de l'export en texte ; (59) export avec la section d'un compte sans
  historique ; (60) nombre de dépassements compté sur toutes les lignes du projet ; (61) annulation ou disparition sans marque comptée
  comme un dépassement nouveau (réponse 16) ; (62) historique lu alors que la section est fermée (m9) ; (68) retour exact aux montants
  du geste compté comme un dépassement nouveau (réponse 17 ; les numéros (63) à (67) et (69) à (73) sont ceux de la relance 3) ; (74)
  retrait par l'outil lu comme un geste (R1) ; (75) dépassement nouveau non clos au retour exact (cas R1 : deux dépassements présents). *(Orchestrateur, moment A, D-271.)*

### Règles, dépendances, contrats

- Mêmes règles que les relances de 4a (point 8 de la relance 1) : aucun rôle ni droit changé, aucun filtre d'accès nouveau, aucune table
  nouvelle, rien d'écrit par la section ; jamais touchés : `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, le registre,
  `docs/CONTRACTS.md`, `src/core/access/**`, `src/backend/modules/access/service.ts`, `src/backend/modules/finance/service.ts` ; aucune
  décision métier (un cas non écrit va en question au propriétaire). *(Orchestrateur, moment A, D-271.)*
- **Limites dites** : les champs du commandé et du payé sont lus dans la version actuelle de la méthode (une migration qui change ces
  champs rend les dépassements d'avant moins sûrs ; dit sur la section) ; les événements d'une ligne lue sont rendus tels quels même à un
  lecteur par objet (`OBJECT_CONTENT_EVENTS`, constat ci-dessus) : rien n'est à deviner ; une ligne **supprimée**, ou dont le type n'est
  plus budgétaire, n'est pas rendue par `finance.budget` : ses dépassements passés ne sont plus dans l'espace (ils restent dans
  l'historique de la ligne et le Journal) ; une ligne restaurée y revient (relecture m4) ; la section relit l'historique à chaque ouverture de l'onglet (aucune mise en cache). *(Orchestrateur, moment A, D-271.)*
- **Dépendances** : après la relance 2 de 4a intégrée, et après la relance 3, faite juste avant par la même session ; **avant 4b et 4c** (mêmes fichiers d'écran et d'export, une seule session à la
  fois) ; écrit aussi dans les dépendances de 4b et 4c. *(Orchestrateur, moment A, D-271.)*
- **Contrats** (à inscrire par la coordination au § 8 de `docs/CONTRACTS.md`) : `finance.exportBudget` reçoit `overrunHistory?: boolean`
  (facultatif ; absent : état présent seulement) ; type du noyau `BudgetOverrunEpisode` (dans `budget-overruns.ts`, pas dans le contrat
  d'API). *(Orchestrateur, moment A, D-271.)*
- Fin : journal de la fiche (UC, fichiers, commandes et décomptes, limites, demandes), `npm run typecheck`, `npm run lint:boundaries`,
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8`. *(Orchestrateur, moment A, D-271.)*

## Étape 4d, relance 1 (relecture de 4d et D-271 réponses 19 et 20, moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Rien n'est construit ici. Arbre lu : branche `moment-a-bao8-4d-r1`,
tête `24cff6225` : livraison de la session (relance 3 de 4a puis 4d, `512088418..f418d177a`, journal et demandes BAO-8-D23 à D25
ci-dessus), correction D23 de la coordination, ligne D-271 avec les réponses 19 et 20. **Le constat vaut sur `24cff6225`** : chaque
numéro de ligne cité y a été vérifié. *(Orchestrateur, moment A, D-271.)*

- **Niveau du modèle** : **niveau 3, effort élevé** (lecture de l'historique sous les droits, ligne par ligne : réponse 20). *(Orchestrateur, moment A, D-271.)*
- **UC** : UC-18, UC-37, UC-08 (lecture selon les droits), UC-17 en lecture. Aucun UC clos. *(Orchestrateur, moment A, D-271.)*

### Sources

- **Relecture de niveau 3 de la livraison** (transmise par la coordination) : « non conforme » pour un bloquant (B1), réserves m1 à m5 ;
  sondes jouées par le relecteur : aucune fuite (export forcé par des comptes sans historique ou sous condition : refus, aucun fichier ;
  `history.list({ entityId })` sans `projectId` d'une ligne non lue : liste vide sans trace) ; 11 mutations rejouées tuées, une
  survivante (m1). *(Orchestrateur, moment A, D-271.)*
- **D-271, réponse 19** (mot pour mot dans D-271) : à la confirmation de l'erreur de calcul de la question 18 : « Oui, seul le chiffre
  (Recommandé) » : la règle reste ; à 6 000 / 6 400, l'alerte est de 400 €. *(Orchestrateur, moment A, D-271.)*
- **D-271, réponse 20** (mot pour mot dans D-271) : à « un compte dont le rôle donne la lecture des seules « lignes budgétaires », avec le
  droit de lire leur historique […]. Faut-il lui montrer les dépassements passés des lignes qu'il lit ? » : « Oui, ceux des lignes lues
  (Recommandé) » (option décrite : « Il voit les dépassements passés des seules lignes dont il lit l'historique, rien des autres. Cela
  demande une lecture ligne par ligne, relue au niveau 3 pour les droits. »). *(Orchestrateur, moment A, D-271.)*
- **Demandes de la session** : BAO-8-D24 (libellé du droit d'export) et BAO-8-D25 (a) à (d) (cas non écrits). *(Orchestrateur, moment A, D-271.)*

### Constat (vérifié sur `24cff6225`)

- **B1** : `src/renderer/features/finance/finance.css` l. 35-37 porte trois règles nouvelles (`.finance-overrun-list`, `.finance-overrun-past`,
  `.finance-overrun-actions` : six déclarations). `tests/unit-web/ui-sombre-clair-identique.test.ts` (UI-SOMBRE, clos) compare chaque
  feuille de `src/renderer` à la base `990da057` (l. 91-95, l. 117) et rougit pour toute déclaration **ajoutée** à une feuille qui
  existait à la base : 1 échec, vu par la vérification complète de la coordination et par le relecteur dans un arbre où la base est
  lisible. Le journal de la session le disait « sans rapport » (clone superficiel) : inexact. **Vérifié dans le code de l'essai** : une
  feuille **née après la base** est ignorée (`if (old === null) return; // feuille née après la base`, l. 117). Une feuille nouvelle reste
  soumise à `tests/unit-web/ui-sombre-couleurs.test.ts` (couleurs par variables seulement) : les trois règles n'emploient que
  `var(--text-2)` et des longueurs. Précédent d'une feuille importée par un composant : `src/renderer/features/access/MembersPage.tsx`
  l. 21 (`import './access.css'`). *(Orchestrateur, moment A, D-271.)*
- **m1** : l'essai (4) de `tests/integration/bao8-espace-depassements-droits.test.ts` (l. 321-338) ne joue que l'écran ; l'export
  (`src/backend/modules/finance/budget-export.ts` l. 57) lit l'historique par `readOverrunHistory` (`src/core/finance/budget-overruns.ts`
  l. 310-327), qui passe `projectId` ; la mutation « `history.list` appelé sans `projectId` » survit. *(Orchestrateur, moment A, D-271.)*
- **m2 (et D25 a)** : un retrait de la marque sans geste ni changement de montant (`budget-overruns.ts` l. 228-240) est rendu
  « marque retirée » sans auteur ni date propre. **m3** : un geste écrit alors qu'aucun dépassement n'est ouvert (l. 244-255 : `cur`
  vide) est perdu de l'espace, alors que la ligne dit ensuite « traitée pour 10 € ». **m4** : section ouverte, tout l'historique est relu
  à chaque budget relu (`src/renderer/features/finance/BudgetOverrunSection.tsx` l. 137-141 : dépendance `summary`). *(Orchestrateur, moment A, D-271.)*
- **Lecture ligne par ligne (réponse 20)** : l'aperçu des droits n'existe que pour un projet (`decisionFor(method, projectId)`,
  `src/renderer/components/permissions.ts` l. 59-67) ; aucun aperçu par élément. Pour `history.list({ entityId })` d'un élément que le
  compte **ne lit pas** de façon prouvée, l'appel passe et rend une liste vide, **sans trace** (`src/backend/modules/access/service.ts`
  l. 1287-1292 : seulement sous `elementRule && … && !proven()`) ; **correction de la relecture (B1)** : pour une ligne **lue** dont le
  compte ne lit pas l'historique, ce passage ne vaut pas : refus ordinaire, **une trace** (`recordDenial`, puis `FORBIDDEN`,
  l. 1315-1316) ; sondes du relecteur : compte qui lit « Licences » avec l'historique des seuls frais, lecteur par élément avec une autre
  ligne lue, compte sans historique : `FORBIDDEN` et une trace par ligne. Le filtre par événement ne rend que les événements des
  éléments lus (l. 2809-2855), tels quels (`OBJECT_CONTENT_EVENTS`, l. 423-424). Avec `projectId`, la cible est le projet : un compte
  « sous condition » est refusé, avec une trace. *(Orchestrateur, moment A, D-271.)*
- **Décision à blanc par élément, cherchée (choix 1 de la coordination) : il n'en existe pas d'exposée.** `access.myPermissions` et
  `access.effective` ne prennent qu'un projet (`src/core/contracts/api/access.ts` l. 509-511), et leurs raisons sont du texte
  (`AccessGrantReason.scopeText`, l. 146-154) ; `decisionFor` du renderer est par projet ; l'onglet d'historique d'un élément passe par
  `callIfAllowed('history.list', { entityId }, projectId)`, à l'échelle du projet (`src/renderer/features/projects/ItemEditor.tsx`
  l. 138) ; la décision à blanc du serveur (`checkServiceWrite`, `src/backend/workspace/session.ts` l. 428) ne vaut que pour les
  écritures d'une opération de service. On prend donc le **choix 2** (point 6). *(Orchestrateur, moment A, D-271.)*
- **D24** : `src/core/access/catalog.ts` l. 477, `'finance.exportBudget': r('Exporter le budget (exige aussi « Lire le budget »)', …)` ;
  le libellé entre dans les messages de refus (`neutralReadMessage`, `access/service.ts` l. 237-238) ; un seul essai le cite :
  `tests/integration/coord-d268-refus-projet.test.ts` l. 64 (COORD-FUITES-D268, clos : zone COORD). *(Orchestrateur, moment A, D-271.)*

### 1. B1 (bloquant) : les règles de la section dans une feuille nouvelle

- Retirer de `finance.css` les trois règles des l. 35-37 (retrait des trois règles ajoutées par 4d, rien d'autre) et les mettre, telles quelles, dans une
  feuille **nouvelle** `src/renderer/features/finance/budget-overruns.css`, importée par `BudgetOverrunSection.tsx` (`import
  './budget-overruns.css';`). Rien d'autre dans `finance.css`. L'essai `ui-sombre-clair-identique` n'est **pas** touché (UI-SOMBRE). *(Orchestrateur, moment A, D-271.)*
- Feuille attribuée à BAO-8 (liste de la fiche et registre, `BAO8.boite-a-outils`) ; elle n'emploie que des variables de couleur
  (`ui-sombre-couleurs`). *(Orchestrateur, moment A, D-271.)*
- Essais : `npx vitest run tests/unit-web/ui-sombre-clair-identique.test.ts tests/unit-web/ui-sombre-couleurs.test.ts` **dans un arbre où
  la base `990da057` est lisible** (clone non superficiel, ou `git fetch` de cet objet) : rouge avant (1 échec, `finance.css`), vert
  après ; sortie gardée ; l'écran de la section garde ses classes (essai d'écran). Si l'objet de base n'est pas lisible sur la machine de
  la session, elle le dit au journal et la coordination rejoue. *(Orchestrateur, moment A, D-271.)*

### 2. m1 : l'export par un compte à historique sous condition, recalé par la réponse 20

- **Écart avec la consigne écrite, levé ici** : la relecture demandait un export forcé refusé pour un compte « sous condition », qui tue
  la mutation « `history.list` appelé sans `projectId` ». La réponse 20 change le comportement voulu : ce compte voit les dépassements
  passés des lignes dont il lit l'historique, **à l'écran comme à l'export** (même contenu, étape 4d) ; la lecture se fait donc ligne par
  ligne **sans** `projectId` (point 6). L'essai de m1 est écrit pour ce comportement final. *(Orchestrateur, moment A, D-271.)*
- **Essai** (`bao8-espace-depassements-droits`) : export avec `overrunHistory: true` par (a) un compte à historique sous condition : le
  fichier contient le passé des **seules lignes à historique lu** ; les autres lignes lues sont à l'état présent avec la phrase de ligne,
  **aucun geste passé d'elles** (relecture R2) ; au plus un refus inscrit par ligne lue sans historique et par minute ; la première lecture en inscrit exactement un (point 6, limite) ;
  l'export **ne casse pas** ; (b) un compte sans historique : des refus tracés, au plus un par ligne et par minute (légitimes : il a
  demandé ce qu'il ne lit pas), fichier écrit à
  l'état présent seulement ; **jamais un geste passé**. *(Orchestrateur, moment A, D-271.)*
- **Mutations à tuer** : (76) l'export lit `history.list` **avec** `projectId` (le compte sous condition est refusé en entier) ; (77)
  l'export lit l'historique d'une ligne absente de `finance.budget`. *(Orchestrateur, moment A, D-271.)*

### 3. m2 et D25 (a) : marque retirée à la main, avec son auteur

- Un retrait de la marque **sans geste et sans changement du payé ni du commandé** (correctif `outil_depassement_disparu: null` seul,
  possible par l'API seulement) reste lu comme aujourd'hui (le dépassement d'avant reprend, comme `linePaidOverrun`, D25 (a) acceptée) ;
  l'espace l'affiche **comme un geste** : « Marque « dépassement disparu » retirée » avec la date et l'auteur (`actorName`) de son
  événement, dans la liste des gestes du dépassement qui reprend ; l'étape garde « disparu du … au … ». Export : une ligne de geste
  « Marque retirée ». **Choix de la coordination** (D25 (a) et ces textes, non décidés par le propriétaire). *(Orchestrateur, moment A, D-271.)*
- Essai unitaire (`bao8-espace-depassements`) et mutation (78) : retrait à la main montré sans auteur. *(Orchestrateur, moment A, D-271.)*

### 4. m3 : geste écrit hors dépassement (proposition de la coordination)

- Un geste écrit alors qu'aucun dépassement n'est ouvert (ligne à 6 000 / 5 000, cause écrite avec une somme gardée de 10 €, puis payé
  6 400 €) est **rattaché au dépassement qui suit**, avec la mention « écrit le … avant le dépassement » ; s'il n'en suit aucun, il est
  listé à part, sous la ligne, « geste sans dépassement » (texte, choix de la coordination). Rien n'est perdu (réponse 12). *(Orchestrateur, moment A, D-271.)*
- Essai unitaire de l'exemple (la ligne dit « revenue : traitée pour 10 € » ; l'espace montre le geste de 10 € sous le dépassement de
  400 €) et mutation (79) : geste hors dépassement perdu. *(Orchestrateur, moment A, D-271.)*

### 5. m4 : relectures bornées de l'historique

- L'historique est relu **à l'ouverture** de la section, puis **seulement pour la ligne qui change** : un avis de changement d'un élément
  (`ChangeNotice` d'une ligne du budget) relit l'historique de cette seule ligne ; un budget relu sans changement de ligne ne relit rien ;
  un bouton « Actualiser » (texte, choix de la coordination) relit tout. `BudgetOverrunSection.tsx` : la requête de l'historique ne
  dépend plus de `summary` (l. 137-141). *(Orchestrateur, moment A, D-271.)*
- **L'historique gardé par l'écran est lié au compte et à l'aperçu** (relecture R1) : tout avis `access_*` **sauf `access_denial`**, ou
  `workspace`, tout changement de compte sur le poste (relecture R-B : chaque refus inscrit émet lui-même un avis `access_denial`,
  `recordDenial` → `record`, `src/backend/workspace/session.ts` l. 467 ; un refus ne change aucun droit, et le vider ferait relire la
  section sans fin ; changement de compte et changements de rôles restent couverts), et toute ligne sortie de `finance.budget` le **vident** (et le dépassement de cette ligne n'est plus montré) ; il
  est relu ensuite sous le compte et l'aperçu nouveaux. Essai d'écran : Marie (historique lu) ouvre la section ; le poste passe à Paul
  (sans historique) : Paul ne voit **rien** de ce que Marie avait lu (ni geste, ni date, ni auteur) ; mutation (87) : historique gardé
  après un changement de compte. *(Orchestrateur, moment A, D-271.)*
- Essai d'écran du **nombre d'appels** : ouverture → un appel (une page) par ligne lue ; budget relu sans changement → zéro ; une ligne
  modifiée → les seuls appels de cette ligne ; « Actualiser » → un par ligne ; fermer puis rouvrir → un par ligne ; compte avec une
  ligne refusée (lue sans historique) : ouverture → un appel par ligne, **pas deux** (l'avis `access_denial` du refus ne relance pas la
  lecture) ; mutation (80) : relecture de tout à chaque budget relu ; mutation (88) : avis `access_denial` qui vide l'historique (la
  ligne refusée est relue). *(Orchestrateur, moment A, D-271.)*

### 6. Réponse 20 (D25 d) : dépassements passés des lignes dont le compte lit l'historique

- **Mode de lecture, ligne par ligne** (écran et export, une seule aide, `readOverrunHistory`) : pour chaque ligne rendue par
  `finance.budget` (donc lue par le compte), `history.list({ entityId, kinds: ['item'], limit: 1000 })` **sans `projectId`**, page après
  page par `beforeSeq`. *(Orchestrateur, moment A, D-271.)*
- **Aperçu et refus (choix 2 de la coordination, relecture B1 ; aucun contrôle d'accès changé : une règle de fonctionnement des refus
  n'est pas une fuite, D-267)** : l'aperçu n'existe que pour le projet. Écran : aperçu `no` → aucun appel, état présent et la phrase ;
  aperçu `yes` **ou `partial`** → lecture ligne par ligne. Ce que rend le filtre réel : les événements des lignes dont le compte lit
  l'historique (lecteur par type : les lignes de ce type ; lecteur par élément : ces éléments) ; pour une ligne lue dont il ne lit pas
  l'historique, un **refus** (`FORBIDDEN`, une trace au Journal). L'aide (`readOverrunHistory`, écran et serveur) **attrape ce refus ligne
  par ligne** (seulement `FORBIDDEN` ; toute autre erreur remonte) et montre la ligne à l'état présent avec « Historique de cette ligne
  non lu par votre compte. » (texte, choix de la coordination ; son propre droit, rien d'une autre ligne) ; **l'export ne casse jamais**
  pour ce refus (les lignes refusées à l'état présent). **Limite dite franchement** : **au plus un refus inscrit par ligne lue sans historique et par minute ; la première lecture en inscrit exactement un** (un refus identique — même compte, même méthode, même ligne — n'est pas réinscrit
  pendant 60 secondes : `DENIAL_REPEAT_MS`, `src/backend/modules/access/service.ts` l. 183 ; `recordDenial` l. 1400-1404) ; aucun appel
  sous `no`, aucun appel avec `projectId`. *(Orchestrateur, moment A, D-271.)*
- **Écart voulu avec la règle de l'écran** : `src/renderer/components/permissions.ts` (l. 8-10 et l. 90) demande de s'abstenir plutôt que
  d'inscrire un refus quand le droit est partiel ; cette lecture s'en écarte en connaissance de cause : la réponse 20 du propriétaire
  demande le passé des lignes dont le compte lit l'historique, aucune décision à blanc par élément n'existe pour s'en abstenir ligne
  par ligne, et les refus inscrits sont légitimes et ne viennent que d'une demande de l'utilisateur (ouvrir la section, « Actualiser »,
  exporter) ; le bruit au Journal est renvoyé au sujet « équipe et droits » (D-259). *(Orchestrateur, moment A, D-271.)*
- **Export** : le bouton demande `overrunHistory` sous un aperçu `yes` ou `partial` ; le serveur lit de même, ligne par ligne, par l'API,
  sous les droits du compte. Un compte sans historique qui force la demande reçoit des refus tracés, au plus un par ligne et par minute
  (légitimes), et un fichier à l'état présent ; jamais un geste passé (essai (b) du point 2). *(Orchestrateur, moment A, D-271.)*
- **Charge** : un appel (souvent une page) par ligne lue, à l'ouverture seulement (point 5), et à l'export ; et, par minute, au plus
  autant de refus inscrits que de lignes lues sans historique (limite ci-dessus). *(Orchestrateur, moment A, D-271.)*
- **Essais de droits** (`bao8-espace-depassements-droits`, projet en équipe) : (i) **lecteur par type** (lignes budgétaires et leur
  historique, sans les frais) : dépassements passés de ses lignes, rien des frais ; (ii) **lecteur par élément** (une ligne et son
  historique) : celle-là seule ; (iii) **ligne non lue** : ni ligne, ni geste, ni nombre, aucun appel pour elle ; (iv) **compte sans
  historique** : aperçu `no`, aucun appel, état présent ; (v) **ligne lue sans historique** : état présent et la phrase de la ligne ;
  nombre d'`access_denial` compté par l'essai : **+1** par ligne lue sans historique à la première lecture, **+0** à une relecture
  immédiate (écran puis export, dans la même minute) ; les autres
  lignes lues normalement ; aucun geste passé de la ligne refusée ; (vi) **export forcé** par (i), (ii) et (iv) : (i) et (ii) comme
  l'écran (l'export ne casse pas), (iv) refus tracés, au plus un par ligne et par minute, et fichier à l'état présent, jamais un geste passé ;
  (vii) compte qui lit tout : résultat égal à la lecture avec `projectId` (aucun événement de moins). *(Orchestrateur, moment A, D-271.)*
- **Mutations** : (81) aperçu `partial` traité comme `no` (rien de passé pour le lecteur par type) ; (82) refus d'une ligne non
  attrapé (la lecture ou l'export s'arrête à la première ligne sans historique) ; (82b) appel avec `projectId` sous `partial` (toutes les
  lignes refusées) ; (86) toute erreur attrapée comme un refus (une autre erreur cachée) ; (83) événements d'une ligne dont le compte ne lit pas l'historique montrés (filtre contourné dans une copie
  jetée du lecteur) ; (84) phrase de ligne qui nomme une autre ligne. *(Orchestrateur, moment A, D-271.)*
- La mutation (53) de 4d (« `partial` traité comme `yes` ») et l'essai (4) de 4d (aucun appel sous `partial`) sont **remplacés** par ce
  point (réponse 20). *(Orchestrateur, moment A, D-271.)*

### 7. D24 : libellé du droit d'export (passage CH-234)

- `src/core/access/catalog.ts` l. 477 : libellé « Exporter le budget (exige aussi « Lire le budget » ; avec l'historique des
  dépassements, « Lire l'historique » des lignes) » (« des lignes » plutôt que « du projet » : lecture ligne par ligne, réponse 20 ;
  choix de la coordination), **texte seulement** : ni méthode, ni groupe, ni règle, ni droit changés. Passage
  **CH-234** (numéro vérifié libre au registre et dans les branches le 2026-11-26), zone COORD, file de `catalog.ts` (UC08, SD, AP,
  actifs) : **annonces P-6 écrites** à leurs fiches. *(Orchestrateur, moment A, D-271.)*
- Essai qui cite ce libellé : `tests/integration/coord-d268-refus-projet.test.ts` l. 64 (COORD-FUITES-D268, clos, zone COORD), aligné
  sous CH-234 ; les messages de refus qui reprennent le libellé suivent (même essai). *(Orchestrateur, moment A, D-271.)*
- **Qui écrit** (relecture R3) : la session de cette relance écrit `catalog.ts` l. 477 et l'attente de `coord-d268-refus-projet.test.ts`
  l. 64, sous CH-234 ; ces deux fichiers sont ajoutés à ses fichiers pour ce passage seulement. *(Orchestrateur, moment A, D-271.)*

### 8. D25 (b) et (c)

- **(b) acceptée, choix de la coordination** (D25 (b), non décidé par le propriétaire) : un coût saisi seul (« Coût saisi »), une somme gardée changée seule (« Somme gardée ») et une cause ou un « vu »
  remis à vide (« Geste retiré ») sont listés comme gestes, avec date et auteur (réponse 12 : rien n'est effacé). *(Orchestrateur, moment A, D-271.)*
- **(c) choix de la coordination** : l'export demandé **sans** `overrunHistory` par un compte qui lit l'historique — aperçu `yes` **ou
  `partial`** (relecture R5) ; appel direct de l'API — écrit, dans ce seul cas, « L'historique des dépassements n'est pas dans ce fichier. » au lieu de « votre compte ne lit pas
  l'historique de ce projet » ; le serveur le sait par l'aperçu de ses propres droits (`access.myPermissions`, lu par l'API, toujours
  permis, sans trace) ; essai et mutation (85) : phrase de compte sans historique écrite pour un compte qui le lit. *(Orchestrateur, moment A, D-271.)*

### 9. Journal de la session (m5) et demande D23 (réponse 19)

- Les deux phrases inexactes du journal de 4d sont corrigées par une note de la coordination sous elles : le rouge de
  `ui-sombre-clair-identique` venait de la livraison (B1), pas du clone ; `finance.ts` a reçu aussi, à la relance 3,
  `BUDGET_LINE_TOOL_FIELDS.committed` et `paidOverrun.committedCounted`. *(Orchestrateur, moment A, D-271.)*
- Demande D23 : note de la réponse 19 (seul le chiffre de la question 18 était faux). *(Orchestrateur, moment A, D-271.)*

### 10. Fichiers, passages, contrats, règles, dépendances

- **Fichiers de BAO-8** : `src/core/finance/budget-overruns.ts`, `src/core/finance/budget-export.ts`,
  `src/backend/modules/finance/budget-export.ts`, `src/renderer/features/finance/BudgetOverrunSection.tsx`, `BudgetExport*.tsx`,
  `src/renderer/features/finance/budget-overruns.css` (nouvelle), essais `bao8-*` ; `finance.css` (part partagée : retrait des trois
  règles ajoutées par 4d seulement) ; guide 06 (sous-section « Dépassements » : lecteur par type ou par élément, réponse 20). *(Orchestrateur, moment A, D-271.)*
- **Passage nouveau** : CH-234 (point 7). **Contrats** : aucun ajout (`overrunHistory` est déjà au contrat ; à inscrire au § 8 par la
  coordination avec `BudgetOverrunEpisode`, type du noyau). *(Orchestrateur, moment A, D-271.)*
- Mêmes règles que 4d ; aucun rôle ni droit changé, aucun filtre d'accès nouveau ; jamais touchés : `.github/`, `docs/DECISIONS.md`,
  `docs/STATUS.md`, le registre, `docs/CONTRACTS.md`, `src/backend/modules/access/service.ts`, `src/backend/modules/finance/service.ts`,
  l'essai `ui-sombre-clair-identique`. *(Orchestrateur, moment A, D-271.)*
- **Dépendances** : après 4d intégrée (`24cff6225`) ; **avant 4b et 4c** (mêmes fichiers d'écran et d'export). *(Orchestrateur, moment A, D-271.)*
- Fin : journal (UC, fichiers, commandes et décomptes, limites, demandes), `npm run typecheck`, `npm run lint:boundaries`,
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-8`, et le rejeu de `ui-sombre-clair-identique` sur une base lisible. *(Orchestrateur, moment A, D-271.)*

## Sous-étape 4c-1, relance 1, puis 4c-2 (relecture de 4c-1 et D-271 réponses 22 à 24, moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A). Arbre lu : `integ-d272`, tête après `d1116af0` (4b, 4c-1 et la seconde moitié du
portefeuille intégrées et vérifiées, `292eea0e`) ; numéros de ligne vérifiés sur cette tête. Relecture de 4c-1 (niveau 1) : « conforme
avec réserves », aucun bloquant, 8 mutations tuées. *(Orchestrateur, moment A, D-273.)*

- **Niveau 1, Opus 5.5, effort moyen** (dates et sommes par année sur des champs de la ligne ; aucun taux ; le branchement de 4c-2 suit
  le droit de lecture des lignes, déjà en place). **UC** : UC-18. Branche `claude/bao-8-annees`, depuis la tête de `claude/orch-sauvegarde`
  qui contient cette section. **D'abord la relance 1 de 4c-1 (points 1 à 5), poussée ; puis 4c-2 (point 6).** *(Orchestrateur, moment A, D-273.)*
- **Contrat** : les commentaires de `plannedUnallocated` et de `BudgetOutlookGroup.kind` sont **recalés par la coordination** sur les
  réponses 23 et 24 (`src/core/contracts/api/finance.ts`, aucun type changé, § 8 de `docs/CONTRACTS.md`) ; la session ne modifie pas ce
  fichier (un besoin nouveau va en demande). *(Orchestrateur, moment A, D-273.)*

1. **Réponse 22 et m1 — écriture des montants de la répartition** (`budget-years.ts` l. 60, `AMOUNT`). Réponse du propriétaire : « Oui,
   accepter « € » (Recommandé) » : « 2026 : 8 000 € » est lu 8 000 € pour 2026 (le signe, avec ou sans espace avant, est ignoré ; un
   seul signe, en fin de montant). Constat de la relecture (m1) : « 8.000 » et « 8,000 » sont lus **8 €** sans aucun signal. **Choix
   de la coordination** (prudent : jamais une valeur fausse en silence, réversible) : la partie décimale a **une ou deux** chiffres au
   plus ; « 8.000 » et « 8,000 » deviennent « répartition illisible » (tout le prévu en « Non réparti », signal montré à 4c-2).
   *(Orchestrateur, moment A, D-273.)*
2. **Réponse 23 — ligne sans date de début.** Réponse : « Lire la répartition (Recommandé) » (« 2026 : 6 000 ; 2027 : 4 000 », prévu
   10 000 € → 2026 : 6 000 €, 2027 : 4 000 € ; les années viennent de la répartition elle-même). **Attendu** : sur une ligne sans date
   de début, une répartition aux montants lisibles est lue, sans contrôle d'appartenance des années (il n'y en a pas à vérifier) ;
   « Non réparti » = prévu − répartition, jamais négatif ; une répartition supérieure au prévu : `over_planned` ; le payé et le
   commandé non couverts par une pièce datée vont en « année non connue » (`null`), comme pour une ligne sur plusieurs années ; sans
   répartition lisible, la ligne reste « Sans année », inchangée. La « Fin de la ligne » sans date de début reste non retenue
   (proposition de la session, non contredite). *(Orchestrateur, moment A, D-273.)*
3. **Réponse 24 et m2 (a) — ligne d'une seule année partiellement répartie.** Réponse : « 2026 : 4 000 € et Non réparti : 6 000 € »
   (la répartition est lue telle quelle, le reste va en « Non réparti », comme pour une ligne sur plusieurs années). **Attendu**
   (`plannedByYear`, l. 104-109) : dès qu'une répartition est lisible, `plannedUnallocated` = prévu − répartition, jamais négatif,
   quelle que soit la durée de la ligne ; une ligne d'une seule année **sans** répartition garde `plannedUnallocated: null` (tout son
   prévu dans son année, à 4c-2). Rien du prévu ne disparaît : prévu = somme de `plannedByYear` + « Non réparti » (+ l'écart dit
   pour `over_planned`), essai d'égalité sur tous les cas. *(Orchestrateur, moment A, D-273.)*
4. **m2 (c) — montants négatifs.** Un prévu saisi négatif sans répartition donne aujourd'hui un « Non réparti » négatif (l. 104-105) :
   **borné à 0** comme le dit le contrat (« jamais négatif ») ; une pièce de montant négatif (un avoir) garde son signe dans le payé
   ou le commandé de son année (un avoir réduit le payé de son année ; aucune somme n'est inventée) : règle écrite au guide par 4c-2.
   m2 (b) est réglé par le point 2. *(Orchestrateur, moment A, D-273.)*
5. **m3 — texte de la question 24 et de la question 25** (fiche, l. 1941 et suivantes) : dire que les règles de lecture décident aussi
   de ce qui part à l'IA par la classe « montants » (CH-178 : une liste illisible n'envoie rien). Rien d'autre à changer à CH-178.
   *(Orchestrateur, moment A, D-273.)*
6. **4c-2 — branchement à l'écran et à l'export**, tel qu'écrit dans « Sous-étape 4c (reprise D-271, moment A, ORCH) », partie 4c-2
   (fichiers, essais d'intégration en équipe, e2e, balayage des mots), recalé : rangées « Non réparti » (lignes d'une seule année à
   répartition lisible comprises), « année non connue » (lignes sans date à répartition lisible comprises), « Sans année » (ligne sans
   date et sans répartition lisible) ; signal « répartition illisible » et écart `over_planned` montrés sur la ligne ; la phrase de
   `budget-outlook.ts` « une dépense sur deux ans se saisit en deux lignes » réécrite ; guide 06, section « Par année et par nature » :
   règles des points 1 à 4 et limite « aucune pièce datée n'arrive encore au budget (4c-3, après l'étape 4 de BAO-10) ». 4b est
   intégrée : les fichiers communs (`budget-outlook.ts`, `budget-export.ts`, guide 06) se modifient sur cette tête. *(Orchestrateur, moment A, D-273.)*

- **Fichiers** : relance 1 : `src/core/finance/budget-years.ts`, `tests/unit/bao8-annees*.test.ts`, `tests/unit-web/bao8-annees*.test.ts`,
  cette fiche ; 4c-2 : ceux de la partie 4c-2 (`src/core/finance/budget.ts`, `budget-outlook.ts`, `budget-export.ts`,
  `src/renderer/features/finance/BudgetOutlook*.tsx`, `BudgetTab.tsx`, guide 06 section « Par année et par nature », essais
  `tests/**/bao8-annees*`, e2e `tests/e2e/bao8-annees*.spec.ts`). Ni `finance.ts`, ni `access/service.ts`, ni les fichiers de la
  relance des réserves de 4b et du portefeuille (section suivante, autre session, en même temps). *(Orchestrateur, moment A, D-273.)*
- **Mutations** (lettre c, suite) : (c10) « € » refusé ; (c11) « 8.000 » lu 8 ; (c12) répartition d'une ligne sans date dite illisible ;
  (c13) reste d'une ligne d'une seule année partiellement répartie perdu (`null`) ; (c14) « Non réparti » négatif pour un prévu négatif ;
  (c15) à 4c-2 : rangée d'une ligne non lue comptée pour un lecteur partiel. Chacune tuée, sortie au journal. *(Orchestrateur, moment A, D-273.)*
- **Règles** : celles de « Règles de la session (étape 4, toutes sous-étapes) » ; un seul vitest à la fois ; ni tolérance ni
  retentative ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ; inventaires
  de la méthode d'exemple rejoués. **Dépendances** : aucune ; 4c-3 après l'étape 4 de BAO-10. *(Orchestrateur, moment A, D-273.)*

- **Recalage après la relecture indépendante de cette consigne (moment A, niveau 3, « prête avec corrections », 2026-11-27)** — ces
  points **complètent et, en cas d'écart, remplacent** les points 1 à 6 ci-dessus. Les choix ci-dessous sont des **choix de la
  coordination**, techniques et réversibles, signalés au propriétaire (consigne du propriétaire du 2026-11-26 : ne plus lui poser les
  cas rares ; trancher prudemment et le dire). *(Orchestrateur, moment A, D-273.)*
  - **Les neuf cas de la répartition** (R1.1) : plusieurs années — sans répartition : `null` de répartition, tout le prévu en « Non
    réparti » ; illisible : tout en « Non réparti », signal ; lisible : réparti, reste en « Non réparti ». Une seule année — sans
    répartition : `plannedUnallocated: null`, prévu dans son année ; illisible : `null`, prévu dans son année, signal ; lisible :
    réponse 24. Sans date — sans répartition : « Sans année », inchangé ; illisible : `null`, « Sans année », signal ; lisible : réponse
    23. Le commentaire de `plannedSplitIssue` au contrat (« tout le prévu « Non réparti » ») est recalé par la coordination dans le même
    sens. *(Orchestrateur, moment A, D-273.)*
  - **Signe « € »** (R1.2) : seul « € » est accepté (même si la devise du budget est autre), en fin de montant, avec ou sans espace
    (ordinaire, insécable, fine) ; illisibles : « € 8 000 », « 8 000 €€ », « 2026 : € », « 8 000 EUR », « −8 000 € », « 8 000,505 »,
    « 0.125 » ; l'attente de `tests/unit/bao8-annees.test.ts` l. 103 (« 8000 € » illisible) est **inversée** par la réponse 22, à dire
    au journal ; mutation (c10b) : signe accepté ailleurs qu'en fin. « 8.000 » reste illisible (choix de la coordination, signalé). *(Orchestrateur, moment A, D-273.)*
  - **Ligne sans date** (R1.3) : toute année à quatre chiffres de 1900 à 2199 est admise, hors de cette plage la répartition est
    illisible ; la distinction « Sans année » / « année non connue » se fait à 4c-2 par la présence d'une répartition lisible
    (`realByYear` rend déjà `null` dans les deux cas) ; attentes à inverser : `bao8-annees.test.ts` l. 108-110 et l. 158-160 (réponse
    23), dites au journal. *(Orchestrateur, moment A, D-273.)*
  - **Égalité du prévu** (R1.4) : lisible et non dépassée : prévu = somme des années + « Non réparti » ; `over_planned` : prévu = somme
    des années − écart, « Non réparti » 0 ; sans répartition (une année) : prévu dans son année ; prévu négatif : voir ci-dessous. Essai
    d'égalité sur ces cas, énumérés. *(Orchestrateur, moment A, D-273.)*
  - **Montants négatifs** (R1.5) : un prévu saisi négatif compte 0 dans « Non réparti » et dans les rangées par année, et la ligne
    garde son prévu négatif dans ses totaux et dans la rangée qui porte son commandé et son payé non datés (le total du projet ne
    change pas) ; un payé ou un commandé **saisi** négatif sans pièce : rangée de son année (ou « année non connue ») au montant
    négatif, jamais `datedOverLine` sans pièce datée ; avoir : comportement d'aujourd'hui gardé par un essai et une mutation, **rien
    au guide avant 4c-3** (aucune pièce datée n'arrive encore au budget). *(Orchestrateur, moment A, D-273.)*
  - **Point 5** (R1.6) : les questions 24 et 25 sont aux l. 1969-1988 de cette fiche. *(Orchestrateur, moment A, D-273.)*
  - **B1.1 — rangées « Par année » de 4c-2 (choix de la coordination)** : le compte de la ligne, son coût final estimé, son reste à
    commander, son reste à payer et son écart restent **entiers** dans la rangée qui porte son commandé et son payé non datés (son
    année si elle n'en a qu'une ; « année non connue » si elle en a plusieurs, ou si elle est sans date avec une répartition lisible ;
    « Sans année » sinon) ; les rangées d'année et « Non réparti » nées de la seule répartition ne portent **que du prévu** ; pour
    chaque colonne, total des rangées = total du projet, par un essai d'égalité. *(Orchestrateur, moment A, D-273.)*
  - **B1.2 — essais existants de 4c-2** : la session peut prolonger (jamais affaiblir) les attentes des essais `bao8-prevision*`,
    `bao8-export*` et `bao8-budget-complet` rougies par le branchement, avec leur liste au journal **avant** modification ; jamais les
    fichiers d'essai de la section suivante (autre session) ; `tests/integration/coord-d268-relance2-budget.test.ts` (zone COORD) est
    rejoué et, s'il rougit, va en demande. *(Orchestrateur, moment A, D-273.)*
  - **c15** (R1.7) : lecteur partiel d'un projet dont la ligne non lue est seule à porter une année, un « Non réparti » et une « année
    non connue » : réponse et classeur égaux à ceux du même projet sans cette ligne, aucun refus inscrit. *(Orchestrateur, moment A, D-273.)*

## Réserves de 4b et de la seconde moitié du portefeuille, et marque à l'export du portefeuille (D-271 réponse 25, moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A). Arbre lu : `integ-d272`, tête après `d1116af0` ; numéros de ligne vérifiés sur cette tête.
Relectures de niveau 3 : 4b « conforme avec réserves » (aucune fuite ; sonde de la relecture verte pour un lecteur partiel sans le droit
des taux) ; seconde moitié du portefeuille « conforme avec réserves » (aucune fuite). *(Orchestrateur, moment A, D-273.)*

- **Niveau 3, Fable 5.2** (essais de non-fuite du droit des taux, filtre d'un lecteur partiel, export : cas d). **UC** : UC-18, UC-21.
  Branche `claude/bao-8-portefeuille`, depuis la tête de `claude/orch-sauvegarde` qui contient cette section. *(Orchestrateur, moment A, D-273.)*

1. **4b, m1 — essai de non-fuite d'un lecteur partiel** (`tests/integration/bao8-ressources.test.ts` l. 514, liste `WITHOUT`) : ajouter
   un lecteur partiel sans le droit des taux (lit « Matériel » et « Serveurs »), enveloppe 8 000 €, trois lectures (sans taux,
   7 680 €, 8 840 €) ; le même sans `resources.project` ; un compte avec `resources.setRate` mais sans `resources.project` ; et un compte
   avec les deux droits qui ne lit aucune ligne du budget : réponses et classeurs égaux, aucun refus inscrit. *(Orchestrateur, moment A, D-273.)*
2. **4b, m2** (`tests/unit-web/bao8-espace-depassements-ecran.test.ts` l. 454-458) : affirmer explicitement l'un des deux états (pas
   d'assertion sous `if`). **4b, m3** (`tests/unit-web/bao8-ressources-ecran.test.ts` l. 83) : retirer « avec son rôle d'alerte » du
   titre. *(Orchestrateur, moment A, D-273.)*
3. **4b, m4 et D27 (a) — commentaires périmés** de `src/backend/modules/access/service.ts` l. 2173-2174 et l. 2193 (« avec le prévu
   des lignes lues ») : **texte seul**, réécrit sur « la somme des coûts finaux estimés des lignes lues et le coût prévu des
   ressources » ; **passage borné accordé** (commentaires seulement ; aucune ligne de code, aucun droit). *(Orchestrateur, moment A, D-273.)*
4. **Portefeuille, m1** (`src/core/portfolio/indicators.ts` l. 365) : tester `kind === 'paid_overrun_optional'` au lieu de « toute
   sorte autre que l'obligatoire » ; **m2** (`IndicatorsPanel.tsx` l. 250 et 261) : une constante locale au lieu de quatre appels ;
   le libellé lu en minuscules, lecture de la session, **ratifié** ; **m4** (`tests/integration/bao8-portefeuille-marque.test.ts`) :
   ligne annulée en dépassement non vu (sorte `null`), lecteur de tout le projet par portée « projet » (`access/service.ts` l. 2376),
   lecteur partiel qui lit une ligne à cause obligatoire, export sans mot de la marque avant le point 5 puis avec. Passages CH-180 et
   CH-169 (déjà accordés). *(Orchestrateur, moment A, D-273.)*
5. **Réponse 25 — marque à l'export du portefeuille.** Question : « … L'export du portefeuille (Excel ou PDF) dit seulement
   « Dépassement : Oui / Non » … Faut-il ajouter la marque à l'export ? » ; réponse : « Oui, une colonne de plus (Recommandé) »
   (option décrite : « Une colonne « Dépassement du payé », avec les mêmes mots que l'écran : Alpha « Dépassement du commandé ». La
   colonne « Dépassement » reste. Travail confié au chantier des exports. »). **Attendu** : dans `src/core/documents/portfolio-print.ts`,
   table « Détails par projet », une colonne **« Dépassement du payé »** juste après « Dépassement » (l. 58 et l. 76) : `paidOverrunAlertLabel`
   de la sorte (mêmes mots que l'écran, CH-12), « Aucun » quand la sorte est `null`, la valeur d'absence habituelle quand l'indicateur
   du budget n'est pas disponible ; un lecteur partiel lit « Aucun » (sorte remise à `null`, CH-171) ; PDF et `.xlsx` (mêmes tables).
   **Passage** : CH-224 élargi (`portfolio-print.ts`, ces deux endroits seulement ; titulaire BAO-16) ; l'essai `tests/unit/bao-16-portefeuille-document.test.ts`
   aligné sur la colonne nouvelle (attente prolongée, jamais affaiblie) ; annonce P-6 au journal de `BAO-16-EXPORTS-IMPRESSION.md`,
   écrite par la coordination. Le chantier des exports (BAO-16, titulaire du fichier, sans session en cours) reçoit la colonne par ce
   passage borné, comme pour CH-224 : il n'écrit rien lui-même. Guide 07 : une phrase. *(Orchestrateur, moment A, D-273.)*

- **Fichiers** : les essais cités, `src/backend/modules/access/service.ts` (commentaires l. 2173-2174 et 2193 seulement),
  `src/core/portfolio/indicators.ts` (l. 365), `src/renderer/features/portfolio/IndicatorsPanel.tsx` (l. 250-261), `src/core/documents/portfolio-print.ts`
  (deux endroits), `tests/unit/bao-16-portefeuille-document.test.ts`, `tests/integration/bao8-portefeuille-marque.test.ts`, guide 07,
  cette fiche (journal). Aucun fichier de la section précédente (autre session, en même temps). *(Orchestrateur, moment A, D-273.)*
- **Mutations** (lettre p, suite) : (p7) lecteur partiel sans le droit des taux qui reçoit l'alerte ; (p8) troisième sorte rendue
  comme facultative ; (p9) colonne de l'export avec le texte de la sorte au lieu du libellé ; (p10) sorte non remise à `null` dans
  l'export d'un lecteur partiel ; (p11) ligne annulée comptée. Chacune tuée, sortie au journal. *(Orchestrateur, moment A, D-273.)*
- **Règles** : celles de « Règles de la session (étape 4, toutes sous-étapes) » ; règle des fuites (D-267) stricte ; aucun rôle ni
  droit changé ; un seul vitest à la fois ; ni tolérance ni retentative ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  <fichiers>` après `node scripts/build.mjs`. *(Orchestrateur, moment A, D-273.)*

- **Recalage après la relecture indépendante de cette consigne (moment A, niveau 3, « prête avec corrections », 2026-11-27)** — ces
  points complètent et, en cas d'écart, remplacent les points 1 à 5 ci-dessus. *(Orchestrateur, moment A, D-273.)*
  - **B2.1 — point 5** : les endroits de `portfolio-print.ts` sont `detailRow` (l. 58), la liste des colonnes de « Détails par projet »
    (**l. 80**) et la ligne d'import de `paidOverrunAlertLabel` depuis `../finance/budget-export` ; rien d'autre (registre CH-224 et
    annonce P-6 à BAO-16 recalés). *(Orchestrateur, moment A, D-273.)*
  - **Valeur sans marque (choix de la coordination, signalé)** : « — » quand la sorte est `null` **ou absente**, pour tous les comptes
    (le document n'affirme jamais « aucun » dépassement) ; `cell(r.budget, …)` donne « Sans objet (…) » quand l'indicateur du budget
    n'est pas disponible. Rejouer **sans modification** `tests/integration/bao-16-portefeuille.test.ts`,
    `tests/integration/coord-d268-relance3-portefeuille.test.ts` (l. 188-200, export d'un lecteur partiel) et les e2e
    `bao-16-portefeuille.spec.ts` et `bao8-portefeuille-marque.spec.ts` ; si l'un rougit à cause de la colonne, attente prolongée,
    dite au journal. p10 passe par `documents.exportPortfolio` sous le compte du lecteur partiel, classeur relu. *(Orchestrateur, moment A, D-273.)*
  - **R2.1 — point 1, quatrième compte** : le compte qui a les deux droits sans lire aucune ligne du budget reçoit un coût des
    ressources montré : attendre un budget complet égal à celui d'un projet sans ligne, jamais 19 060 € ni 8 840 € ; l'enveloppe de
    8 000 € demande un essai voisin (par exemple `world4b(8000)`), pas la liste `WITHOUT` de l'essai à 18 000 € ; le motif des
    nombres interdits s'étend à 7 680, 8 840 et 840. *(Orchestrateur, moment A, D-273.)*
  - **R2.2** : l'assertion sous `if` de m2 est l. 450-453. **R2.4** : le passage de m2 sur `IndicatorsPanel.tsx` est l. 246-263
    (fonction `render`). **R2.3** : p8 est une mutation **équivalente** (aucune entrée publique ne fabrique une troisième sorte) : la
    dire au journal, sans essai artificiel. *(Orchestrateur, moment A, D-273.)*
  - **R2.6** : annonce P-6 de CH-237 écrite au journal de SEC par la coordination. *(Orchestrateur, moment A, D-273.)*

### 2026-11-27 — annonces P-6 de la coordination (D-274)

(1) BAO-4 (D4 puis étape 3) ajoute au guide 06 dans « Personnes » et « Temps passés » seulement ; BAO-22 étape 3 dans « Analyses du projet » seulement ; BAO-26 dans « Lisser la charge » : aucune phrase de « Budget » n'est touchée ; la coordination fusionne à la main si les lignes se décalent. (2) BAO-7 étape 3 (colonne « Météo » du portefeuille) ajoute une cellule dans un fichier nouveau `PortfolioWeather.tsx` et un appel dans `IndicatorsPanel.tsx` (CH-259), à côté des passages CH-169 et CH-223 de BAO-8, après l'intégration des réserves du portefeuille. *(Orchestrateur, moment A, D-274.)*

## Sous-étape 4c-3 — réel daté des pièces, lancement (moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A), relue au niveau 3 ; **lancée le 2026-11-27** (préalables tenus dans `c3ccf8624` : 4c-2, BAO-10 étape 4, réserves du portefeuille, C2 ; la session recale les numéros de ligne au début). Arbre lu :
`claude/orch-sauvegarde`, tête `b379be875` ; numéros de ligne **à recaler au lancement** sur la tête qui contient 4c-2, les réserves du
portefeuille et l'étape 4 de BAO-10. *(Orchestrateur, moment A, D-274.)*

- **Niveau 3, Fable 5.2** (filtre d'accès, règle des fuites D-267 sur les pièces d'achat). **UC** : UC-18, UC-08. Branche
  `claude/bao-8-annees`. **CH-179 recalé et attribué à BAO-8** (« accepté » au lancement). *(Orchestrateur, moment A, D-274.)*

**Constat vérifié** *(Orchestrateur, moment A, D-274.)*
- Recette unique `projectBudget` (`src/core/finance/project-budget.ts` l. 13-15), appelée par `finance/service.ts` l. 51-55 et par
  `budgetOfReadLines` (`access/service.ts` l. 2177-2198, l. 2190) ; les lignes de CH-179 (service l. 50-53, accès l. 1769-1773) sont
  périmées. *(Orchestrateur, moment A, D-274.)*
- `budgetOfReadLines` garde la réponse telle quelle si toutes les lignes sont lues (l. 2181) et recalcule sur les seules lignes lues
  sinon (l. 2180) : brancher sans le changer ferait fuir une facture non lue liée à une ligne lue. *(Orchestrateur, moment A, D-274.)*
- `computeBudget` réduit les sources à `itemId` (`budget.ts` l. 122) ; rien ne montre `linked`. *(Orchestrateur, moment A, D-274.)*

**Contrat** : `paid`, `paidUnknownCount`, `explanation` (commit C1) ; `gap: { committed, paid }` (commit C2, écrit par la coordination
avant le lancement ; `null` = égalité ou non connu). Vous ne modifiez pas `finance.ts`. *(Orchestrateur, moment A, D-274.)*

**Attendu** (D-269 réponse 11 ; D-270 réponses 1, 3, 4, 6, 13, 14 ; D-271 réponses 9 et 10 ; question 75) *(Orchestrateur, moment A, D-274.)*
1. **Filtre d'abord (CH-179 b)**, dans `budgetOfReadLines` : lecture des lignes **et** des pièces de `linked.sources` (`itemReader` sur
   leur réunion) ; réponse gardée seulement si toutes sont lues **et** si `procurement.summary` est permis au compte pour le projet
   (décision à blanc `decideFor`, sans trace, comme `resources.project` l. 2238) ; sinon recalcul par `projectBudget` sur les lignes lues
   et les pièces lues (aucune pièce sans `procurement.summary`) ; aucun refus inscrit ; aucun droit ni rôle changé. Un compte qui ne lit
   pas une pièce n'en apprend rien : montant, date, identifiant, décompte, écart. *(Orchestrateur, moment A, D-274.)*
2. **Branchement (CH-179 a)** : `projectBudget` passe `toBudgetExtra(procurementBudgetFeed(def, resolveProcurementConfig(def), items))`
   à `computeBudget`, sur la même liste `items` ; signature inchangée ; sans bloc ou sans pièce liée : réponse égale (`toEqual`) à celle
   d'aujourd'hui. *(Orchestrateur, moment A, D-274.)*
3. **`computeBudget`** garde les sources entières, `paid`, `paidUnknownCount`, `explanation`, et calcule `gap` ; aucun total, aucune
   alerte du projet, aucun dépassement ne change ; les rangées « Par année » reçoivent les pièces datées (commande à l'année de sa date,
   facture au payé de l'année de sa date de paiement, facture sans date de paiement dans aucun payé par année et rien au commandé par
   année ; reste du montant saisi selon B1.1 de 4c-2). *(Orchestrateur, moment A, D-274.)*
4. **Écran et export** : sous une ligne qui a des pièces, l'explication du module des achats telle quelle ; s'il y a un écart, « Écart
   avec les pièces : commandé saisi 6 000 €, commandes liées 5 000 € » (et la même forme pour le payé) ; mêmes mots à l'export.
   **Question 75, réponse du propriétaire** (D-274, réponse 5, mot pour mot) : « Écart sur la ligne seulement (Recommandé) » : signal
   d'écart **sur la ligne seulement**, sans alerte du projet, rien au tableau de bord ; aucune sorte d'alerte nouvelle (C2 n'en ajoute
   aucune). La phrase « Le réel par année des pièces d'achat viendra… » est retirée. *(Orchestrateur, moment A, D-274.)*
5. **Guide 06 (R12)** : ajouts seuls dans « Par année et par nature » (limite retirée, règle de l'avoir R1.5 de 4c-2) et une phrase dans
   « Marchés et achats ». *(Orchestrateur, moment A, D-274.)*

**Ordre des commits (R4)** — chacun vert, poussé seul : (1) essais rouges de non-fuite (un extra écrit à la main passé au filtre) ;
(2) **filtre** (`budgetOfReadLines`) ; (3) **branchement** (`project-budget.ts`) ; (4) `budget.ts` (sources, `paid`, `gap`) ; (5) écran,
export, guide. Jamais un commit où les pièces arrivent au budget sans le filtre. *(Orchestrateur, moment A, D-274.)*

**Fichiers et passages** : vos fichiers `budget.ts`, `BudgetTab.tsx` (et `BudgetOutlook*.tsx` si besoin), `budget-export.ts`, guide 06,
`tests/**/bao8-pieces*`, `tests/e2e/bao8-pieces*.spec.ts`, cette fiche ; **CH-179 (a)** `project-budget.ts` : corps de `projectBudget`
et ses imports, une phrase d'en-tête ; **CH-179 (b)** `access/service.ts` : `budgetOfReadLines` seule (zones UC08 et SEC ; annonces
P-6 par la coordination) ; jamais `src/core/procurement/**`, les contrats, `finance/service.ts`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord (R5)** *(Orchestrateur, moment A, D-274.)*
- Unitaires : sans bloc, `projectBudget` égal à l'appel sans `extra` ; exemple R3 (commande 6 000 € du 2026-03-10 ; facture 2 000 €
  payée le 2027-01-10 ; facture 1 000 € non payée ; ligne 2026-2027, commandé 6 000 et payé 3 000 saisis) → 2026 : commandé 6 000 € ;
  2027 : payé 2 000 € ; année non connue : payé 1 000 € ; totaux inchangés ; `paid` 2 000 ; `gap` `{ committed: null, paid: 1000 }` ;
  avec une facture d'un type sans date de paiement : `gap.paid` `null`. *(Orchestrateur, moment A, D-274.)*
- **Intégration en équipe** `tests/integration/bao8-pieces-droits.test.ts`, écrite au commit (1) : compte qui lit toutes les lignes mais
  pas la facture de 2 000 € → réponse et classeur égaux à ceux du même projet sans cette facture ; lecteur partiel qui lit la ligne et une
  facture → elle seule ; lignes et pièces lues sans `procurement.summary` → aucune pièce ; lecteur complet → toutes ; aucun refus inscrit ;
  `finance.exportBudget` sous chaque compte, classeur relu ; motif des valeurs interdites 2000, 2 000, 2027-01-10. *(Orchestrateur, moment A, D-274.)*
- Unit-web (phrase, écart, aucune alerte nouvelle) ; e2e (facture payée saisie dans « Marchés et achats », relue dans l'onglet Budget,
  rangée 2027). Rejoués sans modification : `coord-d268-relance2-budget.test.ts` (COORD ; rougi : demande), `bao10-raccord-budget.test.ts`,
  `bao8-annees*`, `bao8-export*`, `bao8-portefeuille-*`, `bao8-mots-outil.test.ts`. *(Orchestrateur, moment A, D-274.)*

**Mutations (lettre c, suite)** : (c16) retour anticipé l. 2181 sans contrôle des pièces ; (c17) pièces lues retirées d'un lecteur
partiel ; (c18) `procurement.summary` ignoré ; (c19) facture sans date de paiement au payé de son année ; (c20) `gap` dans un total ;
(c21) explication non recalculée (décompte de la facture non lue). Chacune tuée. *(Orchestrateur, moment A, D-274.)*

**Règles** : celles de l'étape 4, sauf l'interdiction de `access/service.ts`, levée pour `budgetOfReadLines` seule ; règle des fuites
stricte. **Dépendances** : 4c-2, étape 4 de BAO-10 et réserves du portefeuille intégrées ; réponse à la question 75 reçue (D-274, réponse 5) ; commit C2 (écrit, `12422bad1`) ;
pas en même temps que BAO-24 2b. *(Orchestrateur, moment A, D-274.)*

## Sous-étape 4c-3 — relecture et intégration (moment C, ORCH, D-274)

- Relecture indépendante (niveau 3 tenu par Opus 5.5, réponse 8) : « conforme avec réserves », aucune fuite ; journal vrai sur tout ce qui
  a été rejoué (28 et 173 essais, mutations c16 à c21 tuées).
- **BAO-8-D28 accordée** et appliquée par la coordination à l'intégration : `filterModuleView` (`access/service.ts`) ne rend plus
  `finance.budget` tel quel à qui lit tout l'espace ; la réponse passe par `budgetOfReadLines`. Paul, qui lit tous les éléments sans
  « Lire les marchés et achats », ne voit plus ni « dont payé 2 000 € » ni l'écart. Essai ajouté dans
  `tests/integration/bao8-pieces-droits.test.ts` (compte `toutSansAchats`) : rouge sans la ligne, vert avec.
- Mineur m1 (chemin « tout gardé » couvert seulement par c16) : couvert directement par le même essai. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

### 2026-11-30 — annonce P-6 de la coordination (CH-253, BAO-24 étape 2b)

- BAO-24 2b ajoute à `src/renderer/features/finance/BudgetTab.tsx` un import et une ligne `<EarnedValueSection … />` juste après
  `<BudgetOutlookResources summary={s} />` (l. 186), et une sous-section « Valeur acquise » au guide 06 (ajouts seuls). Rien d'autre de
  BAO-8 ne change ; un essai de BAO-8 qui rougirait fait l'objet d'une demande, jamais d'une modification par BAO-24. *(Orchestrateur, moment A, D-274.)*

## BAO-8, mineurs des années (4c-1 et 4c-2), lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « à corriger, deux bloquants » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*
- **Session commune** : Arbre lu : `claude/orch-sauvegarde`, tête relevée sur `82b70b1ad` (même code que `196f18099` ; lecture seule). Numéros de ligne relevés sur cette tête. 2b-D4 (aide d'essai commune des mots de BAO-8) est hors de cette reprise : elle touche `tests/unit-web/bao24-*`, tenu par BAO-24 relance 2 ; elle vient après. Sans objet vérifié : aucune branche non intégrée ne porte BAO-8, BAO-15 ni BAO-4 (`git branch -r --no-merged HEAD`). *(Orchestrateur, moment A, D-274.)*  **En tête (niveau).** **Une seule session** (décision de la coordination, D-274), au **niveau 2, Sonnet 5.5, effort moyen**, sur la branche `claude/budget-essais-reprise`, avec **trois commits dans l'ordre BAO-8, BAO-15, BAO-4 S1** et le journal dans chaque fiche. Aucune ne touche un droit, un filtre d'accès ni une donnée personnelle : les trois ne font que des essais, et BAO-8 une retouche possible de calcul pur. Si une session doit toucher `src/backend/modules/access/**`, `src/core/access/**` ou `budgetOfReadLines`, elle s'arrête : c'est le niveau 3 et le passage CH-277 (session EQUIPE-DROITS 1b en cours). **Seulement des essais** : BAO-15 et BAO-4 S1. BAO-8 : des essais et, peut-être, une retouche de `budget-outlook.ts` (voir la question 1). **Chevauchements** : aucun avec BAO-24 relance 2 (`src/core/finance/earned-value.ts`, `tests/*/bao24-*`, guide 06) ni avec EQUIPE-DROITS 1b (CH-277). **Interdit à cette session : le guide 06** (BAO-24 y écrit) ; tout texte de guide est demandé à la coordination. **Ordre** : BAO-8, puis BAO-15, puis BAO-4 S1, un commit chacun (fichiers disjoints). *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

- **Niveau 2 : Sonnet 5.5, effort moyen.** Raison : calcul pur sur des champs de la ligne, déjà essayé ; aucun taux, aucun droit. Branche `claude/budget-essais-reprise` (commun aux trois reprises ; premier commit), partie de `5be6bcb56` ou plus récente (`claude/orch-sauvegarde`). **UC** : UC-18, UC-17. *(Orchestrateur, moment A, D-274.)*

**Constat vérifié sur la tête** *(Orchestrateur, moment A, D-274.)*
- La seule liste des mineurs est celle de `docs/STATUS.md` l. 132 : « rangée « Non réparti » à 0, prévu négatif, séparateur des milliers, colonne de l'année à l'export ». Le texte de la relecture n'est dans aucune fiche : la session part de ces quatre mots et du code ci-dessous, et **dit au journal** ce qu'elle a compris de chacun. *(Orchestrateur, moment A, D-274.)*
- Les essais d'aujourd'hui figent déjà : « Non réparti » à 0 pour une répartition dépassée et pour un prévu négatif (`tests/unit/bao8-annees-budget.test.ts` l. 123-141) ; prévu négatif borné à 0 sans répartition (`tests/unit/bao8-annees.test.ts` l. 209) ; espaces des milliers et virgule (même fichier l. 98, 131) ; années de l'export en nombres (`bao8-annees-budget.test.ts` l. 232-237) ; année des lignes à l'export (`bao8-export.test.ts` l. 389-393). Ce qui manque est donc la **sonde** de chaque cas limite, non la règle. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Rangée « Non réparti » à 0** (`src/core/finance/budget-outlook.ts` l. 466-470 : la rangée naît dès que `plannedUnallocated != null`, même à 0, avec 0 ligne et trois sommes nulles). Essai qui **fige l'état d'aujourd'hui** sur l'écran et l'export (même liste `byYear`, l. 488-491) : prévu entièrement réparti → rangée présente, 0 ligne, 0, 0, 0 ; somme des rangées égale au total. **Aucun changement de comportement** (décision de la coordination, question 1).
2. **Prévu négatif avec répartition** (`src/core/finance/budget-years.ts` l. 112-128 : `gap = cents(planned) − répartition`, donc un prévu de −500 € et « 2026 : 100 » donne `over_planned` de 600 €). Sonder les quatre cas (négatif sans répartition ; négatif avec répartition lisible ; zéro ; répartition à 0), écrire à la main l'attendu, le figer par un essai. Si le résultat paraît faux, **ne pas corriger** : le dire au journal (décision de la coordination, question 2 : garder, figer, le dire).
3. **Séparateur des milliers** (`budget-years.ts` l. 68 `AMOUNT`, l. 78-94 `readPlannedSplit`). Tableau d'essai « écrit → lu ou illisible » : « 8 000 », « 8 000 » avec U+00A0 et U+202F (lisibles), avec U+2009 (illisible), « 1 000 000 », « 8000 € », « 8 000,5 », « 1 0000 », « 10 00 », « 8.000 », « 8,000 », « 1,000.50 », « 2026 : 1 000 ; 2027 : 500 » (le séparateur « ; » et l'espace ne se mêlent pas). Chaque ligne a sa valeur écrite à la main. Rien de lu « en silence » à une autre valeur.
4. **Colonne de l'année à l'export** (`src/core/finance/budget-export.ts` l. 274-281 : clé d'année écrite en nombre ; l. 309 et 316 : colonnes « Date » et « Année » des lignes, `numeric(l.year)`). Essai du classeur typé : année d'une ligne datée = nombre ; ligne sans date = « — », typée `null` : déjà figé (`tests/unit/bao8-export.test.ts` l. 389-393 ; `tests/integration/bao8-export.test.ts` l. 133-134), « déjà couvert » au journal, sans copie ; ligne sur deux ans : l'année est celle de sa date ; cohérence avec la rangée « Par année » de la même ligne. Le PDF et le classeur sortent du même document (un seul).
5. Chaque point : **« déjà couvert » (nommer l'essai), « corrigé » ou « à décider »**, au journal. Aucune règle nouvelle, aucun texte de guide, aucun contrat. Sens des mineurs « séparateur des milliers » et « colonne de l'année » : la coordination n'a pas d'autre texte que `docs/STATUS.md` l. 132 ; la session procède par les sondes et dit au journal ce qu'elle a compris.

**Fichiers** (seuls modifiables) : `tests/unit/bao8-annees.test.ts`, `tests/unit/bao8-annees-budget.test.ts`, `tests/e2e/bao8-annees.spec.ts` et `tests/e2e/bao8-export-budget.spec.ts` (seulement si le parcours manque), `src/core/finance/budget-years.ts`, `src/core/finance/budget-outlook.ts`, `src/core/finance/budget-export.ts` (**seulement** pour corriger une erreur de calcul prouvée par un essai rouge, jamais pour une règle), `docs/chantiers/BAO-8-BUDGET-COMPLET.md` (journal). **Jamais** : `src/core/contracts/api/finance.ts`, `access/**`, `src/renderer/features/finance/BudgetTab.tsx` (CH-253, BAO-24 2b), guide 06, `.github/`. Les essais existants ne sont jamais affaiblis, seulement prolongés. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : Marc saisit « 2026 : 8 000 ; 2027 : 1 000 € » sur une ligne de 10 000 € qui court de 2026 à 2027 : lu, « Non réparti » 1 000 € ; Paul saisit un prévu de −500 € avec « 2026 : 100 » ; Claire exporte une ligne sans date et une ligne de 2026 ; Nadia saisit « 8.000 » : illisible, signal dit. Pour un cas qui passe déjà, l'essai est écrit puis **rendu rouge par la mutation** (un essai qui n'a jamais été rouge n'est pas accepté). **Mutations** (chacune tuée, sortie au journal) : (a1) rangée « Non réparti » retirée quand la somme est 0 : l'essai du point 1 rougit ; (a2) prévu négatif borné à 0 avant la différence : point 2 ; (a3) `AMOUNT` qui lit « 8.000 » comme 8 € : point 3 ; (a4) année de la rangée exportée en texte : point 4 ; (a5) espace insécable retiré de la classe : point 3. **Rejeu** : `npx vitest run tests/unit/bao8-*.test.ts tests/integration/bao8-*.test.ts tests/unit-web/bao8-*.test.ts` ; `npm run typecheck` ; `npm run lint:boundaries` ; puis `node scripts/build.mjs` et `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-annees.spec.ts tests/e2e/bao8-export-budget.spec.ts tests/e2e/bao8-budget-complet.spec.ts`. *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire (inscrits au registre par la coordination)

Aucun passage nouveau n'est nécessaire si la session reste dans ses fichiers (tous sont ceux de BAO-8, BAO-15 et BAO-4). Passages **conditionnels**, numéroté **CH-281** s'il y en a (aucun passage hors des essais des trois chantiers, sauf ceux-ci) :

- **CH-281** (conditionnel) : `docs/guide/06-risques-budget.md`, une phrase sur la limite « arrondi par jour » (BAO-4 S1). La question 1 étant close sans masquage, aucune phrase sur la rangée « Non réparti » à 0 sauf demande de la coordination. À écrire après BAO-24 relance 2 et 2b, qui y ajoutent des lignes (ajouts seuls). Aucune ligne à inscrire avant.
- **CH-281** (conditionnel, sans objet tant que la question 1 ne change rien) : `src/core/contracts/api/finance.ts`, commentaire de `plannedSplitIssue` et de `plannedUnallocated` (« Non réparti » à 0 : présent ou absent), uniquement si le comportement change. Les lignes exactes sont à relever au moment par la coordination (contrat tenu par elle).

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

1. **BAO-8, rangée « Non réparti » à 0** : ne rien changer à l'écran ni à l'export ; figer le comportement par un essai ; limite écrite au journal. Pas de question au propriétaire.
2. **BAO-8, prévu négatif avec répartition** : garder, figer par un essai, le dire au journal.
3. **BAO-8, sens des mineurs « séparateur des milliers » et « colonne de l'année »** : la coordination n'a pas d'autre texte que `docs/STATUS.md` l. 132 ; la session procède par les sondes et dit au journal ce qu'elle a compris.
4. **BAO-4 S1, m3** : close, déjà décidé (BAO-24 l. 448-450 et 2a-D4 : écart accepté, figé par un essai, aucun changement de calcul).
5. **Regroupement** accepté : une seule session (niveau 2, Sonnet 5.5, effort moyen), branche `claude/budget-essais-reprise`, trois commits dans l'ordre BAO-8, BAO-15, BAO-4 S1, journal dans chaque fiche.
6. Aucun passage hors des essais des trois chantiers, sauf ceux que la consigne nommait déjà : numérotés CH-281 s'il y en a.
7. **Passages** : aucun accordé à cette session ; la phrase du guide sur l'arrondi par jour est déjà écrite (2a-D4) ; tout besoin hors des essais des trois chantiers est une demande à la coordination. *(Orchestrateur, moment A, D-274.)*

### 2026-12-01 — mineurs des années (4c-1 et 4c-2) : essais faits, aucun changement de produit (session commune budget)

Branche `claude/budget-essais-reprise`, premier des trois commits. **UC** : UC-18, UC-17. Fichiers : `tests/unit/bao8-annees.test.ts`, `tests/unit/bao8-annees-budget.test.ts`, ce journal. Aucun fichier de `src/` modifié (les mutations ci-dessous sont retirées). Aucun essai e2e ajouté : les trois parcours existants passent.

- **Ce que la session a compris des quatre mots de `docs/STATUS.md` l. 132** (décision 3 : pas d'autre texte) : « rangée Non réparti à 0 » = la rangée existe même à 0 ; « prévu négatif » = que devient une répartition sur un prévu négatif ; « séparateur des milliers » = quelles écritures de « 8 000 » sont lues, lesquelles refusées ; « colonne de l'année à l'export » = l'année de la ligne (date) et celle de la rangée, en nombre ou « — ». Hypothèse, à corriger par la coordination si le relecteur visait autre chose.
- **Point 1, « Non réparti » à 0 : figé (« corrigé » sans objet).** Essais `rangée « Non réparti » à 0` (écran, puis export : rangée présente, 0 ligne, trois sommes nulles ; somme des rangées = total 10 000 €). **Limite dite** : la rangée « Non réparti » à 0 est affichée et exportée (décision 1, rien masqué).
- **Point 2, prévu négatif avec répartition : figé, à garder (décision 2).** −500 € avec « 2026 : 100 » donne `over_planned`, écart 600 € ; 0 € avec « 2026 : 100 » : 100 € ; répartition « 2026 : 0 » : 0 € → rien, 10 000 € → tout en « Non réparti », −500 € → écart 500 € ; prévu vide compte 0. **Constat** : le résultat « répartition supérieure au prévu de 600 € » pour un prévu négatif est discutable (un prévu négatif n'a rien à répartir) mais il est conforme à la règle écrite (différence sur le prévu signé, « Non réparti » borné à 0). Non corrigé.
- **Point 3, séparateur des milliers : « déjà couvert » en partie** (`bao8-annees.test.ts` « écriture française », « signe mal placé », « 8.000 et 8,000 »). Ajouté le tableau complet, valeur écrite à la main. Lus : « 8 000 », avec U+00A0, avec U+202F, « 1 000 000 », « 8000 € », « 8 000,5 », « 8 000,50 € ». Illisibles : U+2009 entre chiffres, « 1 0000 », « 10 00 », « 8.000 », « 8,000 », « 1,000.50 », deux espaces, « 8 000 000 0 », « € » avant. « ; » sépare les années, l'espace seul non (« 2026 : 1 000 2027 : 500 » et « 1;000 » illisibles). Rien n'est lu en silence à une autre valeur.
- **Point 4, colonne de l'année : « déjà couvert »** pour l'année d'une ligne datée en nombre et « — » typé `null` (`tests/unit/bao8-export.test.ts` l. 389-393, `tests/integration/bao8-export.test.ts` l. 133-134), sans copie ; ajouté : ligne sur deux ans (colonne « Année » = année de sa date, 2026, en nombre ; elle est portée par « Année non connue », son prévu étant dans 2026 et 2027), ligne du 31/12 (année de la date, fuseau UTC−3 forcé), ligne sans date → rangée « Sans année » en texte. **Constat** : pour une ligne sur deux ans, l'année de la colonne « Année » (2026) n'est pas celle de la rangée qui la porte (« Année non connue ») : voulu par la règle B1.1, figé.
- **Mutations, toutes constatées rouges puis retirées** (`git checkout` du fichier) : a1 rangée retirée à 0 : 5 essais rouges, dont les deux nouveaux du point 1 ; a2 prévu borné avant la différence : 2 rouges (point 2) ; a3 décimales à 3 chiffres (« 8.000 » lu 8 €) : 8 rouges, dont « 8.000 » et « 8,000 » du tableau ; a4 année de rangée en texte : 3 rouges, dont le nouvel essai d'export ; a5 U+00A0 retiré de la classe : 1 rouge (le tableau).
- **Rejeu** : `npx vitest run tests/unit/bao8-*.test.ts tests/integration/bao8-*.test.ts tests/unit-web/bao8-*.test.ts` : 31 fichiers, 576 essais verts ; `npm run typecheck` et `npm run lint:boundaries` conformes ; `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-annees.spec.ts tests/e2e/bao8-export-budget.spec.ts tests/e2e/bao8-budget-complet.spec.ts` : 3 verts.
- **Reste / demandes** : aucune. Rien à décider ; le guide 06 n'est pas touché.

- 2026-12-01 — **Essais des mineurs des années, moment C et intégration** (session commune avec BAO-15 et BAO-4) : relecture indépendante (niveau 1, Opus 5.5) « conforme avec réserves », aucun bloquant ; aucun fichier du produit changé. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

### 2026-12-01 — annonce P-6 d'EQUIPE-DROITS, étape 2 (ORCH, intégration, 2-D7)

- Intégrée le 2026-12-01 : une seule aide « lit chaque élément » (`ServiceWriteTarget.everyItem`, `docs/CONTRACTS.md` § 8) ; l'export du budget (`budget-export.ts`) décide à blanc avant chaque `history.list` (plus aucun refus inscrit par ligne) ; la marque de dépassement du portefeuille est montrée à un lecteur partiel, calculée sur ses seules lignes, avec « Lignes que vous lisez » et `partialRead` (attentes de `bao8-espace-depassements-droits` recalées à l'intégration). Rien à faire de votre côté ; toute reprise de ces lignes passe par la coordination. *(Orchestrateur, intégration, D-274.)*
