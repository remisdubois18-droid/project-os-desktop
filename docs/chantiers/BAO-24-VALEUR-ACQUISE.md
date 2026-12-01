# BAO-24 — Valeur acquise (coût budgété, coût réel, CPI, SPI)

- **Branche** : `claude/bao-24-valeur-acquise` (étape 2a : `claude/bao-24-valeur-acquise-2a` ; relance 1 de 2a : `claude/bao-24-valeur-acquise-2a-r1`)
- **UC** : UC-18 (budget, ressources et charge : « les calculs et champs appliqués sont visibles et cohérents ») ; UC-15
  seulement comme raccord possible (aucun encart du tableau de bord dans cette mission)
- **État** : actif — étape 1 (calcul pur) livrée sur la branche le 2026-11-20 (vague D-262), à intégrer ; étape 2a et sa relance 1 intégrées (D-274) ; étape 2b (écran) livrée sur la branche `claude/bao-24-valeur-acquise-2b` le 2026-11-30, à intégrer ; étape 3 non commencée ; relance D-264 (réalisé daté des éléments écartés au coût réel) livrée sur la branche le 2026-11-20, à intégrer
- **Niveau du modèle** (décision de la coordination, moment A) : **niveau 1, Opus 5.5, effort moyen** ; les calculs du
  **coût des personnes** (taux de BAO-5, réalisé valorisé de BAO-4) relèvent du **niveau 3** si la session y touche. Raison :
  calcul pur et lecture d'un module ; le résultat ne rend que des agrégats, mais un total révèle le taux d'une personne
  seule sur un projet (coût ÷ charge, fiche BAO-5). Un détail par tâche (filtre dans le module d'accès, zone UC08) est
  hors mission.
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Météo et budget complet » parmi les
  outils primordiaux et « Maintenant aussi » pour les outils secondaires (dont la valeur acquise). Mission tirée de la ligne
  BAO-24 du relevé `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 53) : « Valeur acquise (coût budgété, coût réel,
  CPI, SPI) » ; constat : « aucune occurrence ; demande des montants datés (après BAO-4 et BAO-8) » ; taille : gros ; valeur ★.
  À construire, en trois étapes **livrables seules**, dans l'ordre :
  1. **Calcul pur (noyau).** À une date d'état donnée : valeur planifiée (coût budgété du travail prévu, VP), valeur acquise
     (coût budgété du travail fait, VA), coût réel (CR), écarts de coût et de délai, indices CPI = VA / CR et
     SPI = VA / VP, budget à l'achèvement, et les mêmes valeurs cumulées par période. Aucune base, aucune horloge.
  2. **Lecture et écran.** Une méthode de lecture `finance.earnedValue` et une section « Valeur acquise » dans l'onglet
     Budget : chiffres, règle de calcul écrite, tableau par période, graphique.
  3. **Courbe en S.** Seulement quand la forme « courbe » de l'étape 3 de BAO-19 (seul titulaire) est intégrée.

  Rien de propre à une organisation n'est codé. Les indices sont des constats, jamais une décision.
- **Préalables** : **BAO-8 étape 1 intégrée** (lignes budgétaires datées) pour commencer l'étape 1 (calcul pur). Pour
  l'étape 2 : **BAO-8 intégré et clos, étape 3 comprise** (même contrat `finance.ts`, mêmes gestionnaires
  `finance/index.ts`, même `BudgetTab.tsx`, même endroit du catalogue : jamais deux chantiers sur ces fichiers) ;
  **BAO-4 intégré** (temps passés datés, reste à faire, aide du réalisé valorisé) ; **BAO-5 intégré** (taux, aide
  `src/core/resources/cost.ts`) **avec la forme « coût par élément, terminés compris »** de `cost.ts`, que la coordination
  écrit dans la fiche BAO-5 (sans elle, la VA par tâche est impossible : demande). Pour l'étape 3 : la forme « courbe »
  (`shape: 'line'`) de l'**étape 3 de BAO-19**, seul titulaire de cet ajout au modèle de graphique commun.
  Sans BAO-5, le coût du travail des personnes n'est pas connu : la valeur acquise ne compterait que les lignes
  budgétaires, et l'écran le dirait.

## Résultats attendus

- Étape 1 : `src/core/finance/earned-value.ts`, fonction pure. Entrées neutres (tâches avec coût budgété réparti par période,
  avancement, coûts réels datés, lignes budgétaires datées, date d'état, périodes). Sorties : VP, VA, CR, écart de coût
  (VA − CR), écart de délai (VA − VP), CPI, SPI, budget à l'achèvement, **projection par la valeur acquise = budget à
  l'achèvement ÷ CPI** (question 3 ; CPI non calculable → projection non calculable), séries cumulées par période,
  éléments écartés avec leur raison (sans date, sans coût, sans avancement), et une explication écrite par chiffre. Un
  indice dont le diviseur est nul est « non calculable », jamais 0 ni l'infini. Preuve :
  `tests/unit/bao24-valeur-acquise.test.ts`, valeurs **écrites à la main** : au moins le cas chiffré des précisions
  (« Règles de calcul »), puis projet en avance, en retard, en dépassement, tâche terminée, tâche non commencée, date
  d'état avant le début, après la fin, sans coût réel, période vide ; rouges d'abord, au moins trois mutations tuées.
- Étape 2 : `finance.earnedValue` rend ces chiffres pour un projet à la date du jour (ou une date d'état donnée), pour un
  compte qui lit tout le projet. Un compte qui ne lit qu'une partie du projet reçoit « valeur acquise non calculée :
  lecture partielle du projet », **sans aucun appel refusé** (voir « Droits »). Preuve :
  `tests/integration/bao24-valeur-acquise.test.ts` (projet seul ; en équipe : compte limité à un type → aucune erreur,
  aucun chiffre, aucun `access.denied` au Journal ; compte sans droit de lire les taux → « coût des personnes non compté
  (droit) », aucun `access.denied`).
- Étape 2 : section « Valeur acquise » dans l'onglet Budget : quatre chiffres, deux indices avec une phrase simple (« moins de
  1 : plus cher que prévu »), la règle de calcul, un tableau par période et un graphique en barres cumulées (tons existants).
  Preuve : `tests/unit-web/bao24-*.test.tsx` et e2e `tests/e2e/bao24-valeur-acquise.spec.ts` sur le produit construit.
- Étape 2 : guide, sous-section « Valeur acquise » dans `docs/guide/06-risques-budget.md`.
- Étape 3 : la courbe en S (VP, VA, CR cumulés) remplace le graphique en barres ; le tableau reste. Preuve : `unit-web` et e2e.

## Fichiers attribués (seuls modifiables)

- `src/core/finance/earned-value.ts`
- `src/backend/modules/finance/earned-value.ts`
- `src/renderer/features/finance/EarnedValue*.tsx`
- `tests/unit/bao24-*.test.ts`
- `tests/integration/bao24-*.test.ts`
- `tests/unit-web/bao24-*.test.ts`
- `tests/unit-web/bao24-*.test.tsx`
- `tests/e2e/bao24-*.spec.ts`
- `tests/fixtures/bao24/**`
- `docs/chantiers/BAO-24-VALEUR-ACQUISE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/finance/index.ts` : une ligne `export * from './earned-value'`.
- `src/renderer/features/finance/finance.css` : des classes nouvelles préfixées `finance-ev-`.
- `docs/guide/06-risques-budget.md` : une sous-section nouvelle « Valeur acquise » sous « Budget », après celles de BAO-8.
  Aucune phrase existante modifiée.

## Passages bornés

- `src/core/contracts/api/finance.ts` (zone COORD, contrat du module) — ajouts seulement : un type `EarnedValueSummary`
  (agrégats et séries, **aucun identifiant ni titre d'élément**), une entrée `'finance.earnedValue'` dans `financeParams`
  (`projectId`, `asOf` facultatif au format `AAAA-MM-JJ`) et son résultat dans `FinanceResults`. Seulement après BAO-8
  intégré et clos (étape 3 comprise), seul autre chantier de la vague sur ce fichier (BAO-4 et BAO-5 n'y touchent pas).
- `src/backend/modules/finance/index.ts` (module du chantier E, clos ; passage accordé par la coordination) : une ligne de
  gestionnaire `'finance.earnedValue': (p) => earnedValue(ctx, p)` dans `createFinanceHandlers` et son import.
- `src/core/access/catalog.ts` (zone COORD, file de `catalog.ts` avec UC08, SD et AP, à son rang) : un bloc commenté
  `// --- BAO-24` … `// --- fin BAO-24` **juste après le bloc BAO-8** (lui-même après `'finance.setCapacity'`, l. 449) et
  **avant le bloc BAO-10** (ordre fixé par la coordination : BAO-8, BAO-24, BAO-10), avec une seule ligne
  `'finance.earnedValue': r('Lire la valeur acquise', 'finance', project())`. Aucun groupe nouveau.
- `scripts/check-boundaries.mjs` (zone COORD) : une entrée ajoutée à côté de celle de `finance/service.ts` (l. 46), sur le
  même modèle : `{ from: 'backend/modules/finance/earned-value.ts', to: 'backend/modules/workcal/read.ts', names:
  ['readCalendars'] }`, avec une ligne de commentaire. Seulement si le calcul a besoin des jours de travail (voir les
  précisions) ; sinon, aucun passage.
- `src/renderer/features/finance/BudgetTab.tsx` (fichier de BAO-8, **intégré et clos à ton lancement**, préalable ;
  passage accordé par la coordination, à inscrire au registre comme CH) : un import et une ligne qui rend
  `<EarnedValueSection … />` après la section « Prévision » de BAO-8. Rien d'autre.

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

## Précisions du moment A pour BAO-24

**Avant de commencer : lire ce qui a été intégré**

- Vérifie dans `claude/scr-integration` que BAO-8 (étape 1), BAO-4 et BAO-5 sont intégrés, et lis leurs fiches et leurs
  contrats : ce sont eux qui donnent les données datées. Noms exacts de leurs méthodes et fonctions : à relever au
  lancement, la fiche ne les devine pas. Si une donnée manque (par exemple le reste à faire n'est pas daté, ou le taux
  n'est pas lisible par une méthode), arrête cette partie et écris une demande.
- Le relevé dit « aucune occurrence » de la valeur acquise : vérifie-le encore dans toutes les branches avant d'écrire
  (`git grep -i -E 'valeur acquise|earned|\bCPI\b|\bSPI\b'` sur chaque branche ; vide le 2026-11-19).

**Sources des montants (proposition, questions 1 et 2)**

- **Coût budgété d'une tâche** : charge prévue × part × taux, tel que BAO-5 le calcule (aide pure `src/core/resources/cost.ts`,
  figée à l'intégration de BAO-5 étape 1), **par élément, terminés compris** (forme exigée de BAO-5, écrite dans sa fiche
  par la coordination). Ne le recalcule pas (règle CH-12) : importe-la. Si `cost.ts` ne rend que des totaux par personne
  et par projet : arrête l'étape 2 et écris une demande.
- **Réalisé valorisé** : l'aide de BAO-4 (étape 2, figée à son intégration ; fiche BAO-4 : « BAO-8 et BAO-24 l'importent »).
  Le taux d'une personne est une donnée personnelle (fiche BAO-5, niveau 3 proposé) : la réponse de BAO-24 n'en contient
  aucun, ni coût par personne ; seulement des totaux du projet.
- **Répartition dans le temps (VP)** : la charge se répartit déjà par période, en jours de travail, par `distributeLoad`
  (`src/core/finance/workload.ts` l. 161) avec `periodOf` et `periodsBetween` (l. 48 et l. 62) ; période d'un élément :
  `planningSpan` (`src/core/domain/workday-spans.ts` l. 67-74). Réutilise-les, n'écris pas une seconde répartition.
  - **Piège** : la charge de `finance.workload` ne compte pas les éléments terminés, sauf si la méthode le règle
    (`includeDone`, `contracts/api/finance.ts` l. 61-62 ; texte l. 545 de `workload.ts`). La VP doit compter **toutes** les
    tâches, terminées comprises. N'emploie donc pas la réponse de `finance.workload` comme source de la VP.
  - **Dates d'une tâche** : la même résolution que la charge, `cfg.startField ?? type.roles?.start` et
    `cfg.endField ?? type.roles?.due` (`computeWorkloadDetailed`, `workload.ts` l. 427-428), **pas** `planningSpan` (qui lit
    aussi le rôle `date` et donnerait une autre répartition que l'onglet Charge).
  - Jours de travail : ceux que le serveur lit (`readCalendars`, `src/backend/modules/workcal/read.ts`), comme
    `FinanceService.workDays` (`src/backend/modules/finance/service.ts` l. 67-75, méthode privée). Ton fichier
    `finance/earned-value.ts` ne peut les importer qu'avec le passage sur `scripts/check-boundaries.mjs`. Illisibles :
    répartition sur les jours du calendrier, et l'écran le dit (même règle que la charge).
- **Avancement d'une tâche (VA)** : proposition, avancement = temps passé ÷ (temps passé + reste à faire), lus dans BAO-4,
  quand le reste à faire est saisi ; sinon règle 0/100 : 100 % si l'état est de la catégorie « terminé »
  (`stateCategory`, `src/core/domain/method-model.ts` l. 21-23), 0 % sinon. Élément annulé : hors du calcul, et c'est dit.
- **Coût réel (CR)** : temps passés datés jusqu'à la date d'état × taux (BAO-4 × BAO-5), plus le réalisé des lignes
  budgétaires datées jusqu'à la date d'état (BAO-8 : champs `date`, `actual` de `BudgetLine`).
- **Lignes budgétaires (coûts directs)** : VP = leur prévu à leur date ; CR = leur réalisé à leur date ; VA = leur prévu
  quand la ligne est terminée (catégorie « terminé »), sinon 0. Une seule date par ligne : un paiement à une autre date que
  la commande n'est pas vu (limite à écrire ; BAO-10 donnera les factures datées).
- **Budget à l'achèvement** : somme des coûts budgétés des tâches et du prévu des lignes. Il ne remplace ni le prévu ni
  l'atterrissage de BAO-8.
- Date d'état : paramètre ; par défaut la date du jour lue par le serveur (`ctx.requireSession().now().slice(0, 10)` dans
  ton fichier qui reçoit `ctx` ; même source que `service.ts` l. 71). Dates en chaînes `AAAA-MM-JJ`, comparées comme du
  texte ; jamais `toISOString`.
- Période des séries : celle de la charge de la méthode (`week` ou `month`) ; sans configuration de charge, le mois.
- **Règles de calcul (fixées avant tout code)** :
  - VP à la date d'état = somme des coûts budgétés des périodes **finies avant** la date d'état, plus la période en cours
    **au prorata de ses jours de travail jusqu'à la date d'état incluse** (jours du calendrier si les jours de travail sont
    illisibles, dit à l'écran) ;
  - VA = Σ (avancement de la tâche × coût budgété total de la tâche) + Σ (prévu des lignes terminées) ;
  - CR = Σ réalisé valorisé daté jusqu'à la date d'état incluse + Σ réalisé des lignes datées jusqu'à cette date ;
  - CPI = VA ÷ CR ; SPI = VA ÷ VP ; diviseur nul → « non calculable » ; projection = budget à l'achèvement ÷ CPI ;
  - arrondis : montants par `roundAmount` (`src/core/finance/format.ts`) **avant** les indices ; indices calculés sur ces
    montants arrondis, puis arrondis à deux décimales, affichés « 0,92 ». Montants affichés par `formatAmount` avec la
    devise du budget.
- **Cas chiffré (à reprendre tel quel dans `bao24-valeur-acquise.test.ts`)** — période mois, jours du calendrier, date
  d'état 2026-03-31 :
  - tâche T1 : coût budgété 3 000, réparti 1 000 en janvier, février et mars ; avancement 100 % (terminée) ; réalisé
    valorisé 3 300 daté de janvier à mars ;
  - tâche T2 : coût budgété 2 000, réparti 1 000 en mars et avril ; avancement 25 % (temps passé 1, reste à faire 3) ;
    réalisé valorisé 600 daté de mars ;
  - ligne L : prévu 1 000, datée 2026-02-15, non terminée, réalisé 400 ;
  - résultat : VP = 3 000 + 1 000 + 1 000 = 5 000 ; VA = 3 000 + 0,25 × 2 000 + 0 = 3 500 ; CR = 3 300 + 600 + 400 = 4 300 ;
    écart de coût = −800 ; écart de délai = −1 500 ; CPI = 3 500 ÷ 4 300 = 0,81 ; SPI = 3 500 ÷ 5 000 = 0,70 ; budget à
    l'achèvement = 3 000 + 2 000 + 1 000 = 6 000 ; projection = 6 000 ÷ (3 500 ÷ 4 300) = 7 371,43 (calculée sur le CPI non arrondi,
    puis arrondie par `roundAmount` : à écrire tel quel dans l'essai) ;
  - même projet, date d'état 2026-03-16 (mi-mars, 16 jours sur 31) : la VP de mars de T1 et de T2 compte 16/31 de leurs
    1 000 (prorata) ; valeurs à écrire à la main dans l'essai.

**Droits : rien que ce que le compte lit, sans code d'accès**

- **Piège** : un appel imbriqué refusé inscrit un refus au Journal (`src/backend/modules/types.ts` l. 97-98 : les appels
  `ctx.app.call` passent par les mêmes contrôles). Or `items.list` sans `typeKeys`, ou avec plusieurs types, n'est permis
  qu'à un compte qui lit tout le projet ; un compte limité à un type est refusé (`src/core/access/targets.ts` l. 144 ne
  cible un type que pour une seule clé ; fiche A5B l. 17 ; `acces-fuites-balayage-complet.test.ts` l. 466).
- Donc le service lit **d'abord** `access.myPermissions` (aucune trace de refus, modèle
  `src/backend/modules/core/handlers.ts` l. 266-275) :
  - si `items.list` n'est pas « always » ou « granted » pour le projet : réponse « valeur acquise non calculée : lecture
    partielle du projet », **sans** aucun autre appel. Un calcul limité aux types lus serait une demande à UC08 (niveau 3) ;
  - si la lecture des taux de BAO-5 n'est pas « always » ou « granted » : « coût des personnes non compté (droit) »,
    aucun appel aux lectures de taux, aucun montant tiré des taux (seules les lignes budgétaires comptent, et c'est dit) ;
  - sinon : lectures sous contrôle d'accès par `ctx.app.call` (comme `documents/export-view.ts` l. 77-82) : `items.list`,
    `finance.budget` (lignes déjà filtrées), et les lectures de BAO-4 et BAO-5.
- La réponse n'est faite que d'agrégats : aucun identifiant, titre ou nom de personne. **Aucune ligne dans
  `src/backend/modules/access/service.ts`** (zone UC08). Ne lis pas `this.s.items.list` en direct pour la réponse : ce
  serait tout le projet.
- Exception permise : les jours de travail lus par `readCalendars` (ils ne sortent pas dans la réponse).
- À l'écran, la section est montrée seulement si `permissionFor('finance.earnedValue', projectId)` rend `'yes'`, puis lue par
  `callIfAllowed` (`src/renderer/components/permissions.ts` l. 70-84). Jamais un appel « pour voir » qui inscrirait un
  refus au Journal en équipe (défaut trouvé à D-257).
- Un détail par tâche (qui demanderait un filtre dans le module d'accès) est **hors mission** : demande si le besoin vient.

**Graphique**

- Le modèle neutre de BAO-6 (`src/renderer/components/chart/model.ts`) ne dessine que des barres. Ses tons suffisent :
  `planned` pour la VP, `progress` pour la VA, `actual` pour le CR. Étape 2 : barres groupées des valeurs cumulées par
  période, plus le tableau équivalent et la phrase lue (fournis par `Chart`). Ne modifie ni `components/chart/**` ni
  `styles.css`.
- Étape 3 : la courbe en S demande la forme « courbe ». L'**étape 3 de BAO-19** (agile, burndown ; fiche BAO-19 l. 3-5 et
  97-106) l'ajoute au modèle commun par passage borné (`shape?: 'bar' | 'line'` dans `ChartSeries`, `LineChart` dans
  `echarts-setup.ts`, branche dans `option.ts`) : BAO-19 en est le **seul titulaire** (décision de la coordination). Ne
  l'ajoute pas toi-même ; si elle n'est pas intégrée à ton lancement, livre les étapes 1 et 2 seules et écris une demande.

**Points de raccord (écrits, pas faits)**

- BAO-15 (changements) : un changement approuvé qui modifie un coût passe par une ligne budgétaire (raccord de BAO-8) :
  la valeur acquise le compte sans code de plus. Une « nouvelle référence de coût » datée (références, UC-19) est pour
  BAO-15.
- BAO-10 (achats) : les factures datées deviendront la source du coût réel des coûts directs ; le calcul prend déjà « des
  coûts réels datés » en entrée.
- Tableau de bord ou météo (BAO-7) : s'ils veulent CPI et SPI, ils appellent `finance.earnedValue` ; rien n'est ajouté à
  l'encart Budget ici.

**Inventaires et listes figées**

- Aucune table, aucune migration, aucune donnée gardée : **rien à ajouter** dans
  `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/unit/migrations-frozen.test.ts`, `tests/integration/connectors-portees.test.ts`, ni dans
  `src/backend/modules/backup/anonymize.ts`.
- `finance.earnedValue` est une lecture (`r`) : rien dans `tests/integration/f3b-garde-inventaire.test.ts`. Aucun montant
  nouveau n'est saisi : rien pour la classe « montants » des données envoyées à l'IA.
- Catalogue : un bloc commenté BAO-24, groupe `finance` existant. Rejoue `tests/unit/presets-sans-assistant.test.ts`,
  `tests/unit/access.test.ts`.
- Essais d'autres zones à rejouer, qui peuvent devenir rouges pour une raison légitime (à mettre en demande, l'orchestrateur
  les adapte) : `tests/unit/finance.test.ts`, `tests/integration/finance.test.ts`, les essais `bao8-*`, `bao4-*` et `bao5-*`,
  `tests/integration/acces-fuites-balayage-complet.test.ts` (une sonde pour la méthode nouvelle y serait une demande),
  `tests/unit-web/bao-6-graphiques.test.ts`, e2e `finance.spec.ts`, `bao8-budget-complet.spec.ts`.
- Fin : `node scripts/controle/check-overlaps.mjs --statique`.

## Relance D-264 (moment A du 2026-11-20)

Préparée par la coordination (procédure CTRL-5, moment A, `docs/chantiers/controle/PROCEDURE.md` ; P-7 : relance = lancement).
Arbre lu : `integ-g54`, produit assemblé de la vague D-262 (non poussé), où l'étape 1 (`src/core/finance/earned-value.ts`) est
présente. Rien n'est construit ici : la section dit la mission de la relance, la session l'exécute.

**Décisions citées (D-264, `docs/DECISIONS.md`, réponses du propriétaire du 2026-11-20, mot pour mot)**

- Question 4 (tâche terminée avec un reste saisi) : « 100 % si terminée (Recommandé) ».
- Question 5 (dépenses d'un élément écarté ; question reformulée avec une tâche annulée ayant coûté 500 €) : « si l'argent est
  déja depsné il faut le prendre en compte dans le calcul même si la tache est annulé car l'argent a déja été dépensé pour le
  projet ».
- Ligne « À faire » de D-264 : « BAO-24 (réalisé daté des éléments écartés compté dans le coût réel) ».

**UC** : UC-18 (calculs visibles et cohérents) ; aucun UC clos. **Niveau proposé : N1, Opus 5.5, effort moyen** — calcul pur
d'un fichier du noyau, sans base, sans droit ni donnée personnelle nouvelle (le coût des personnes, niveau 3, n'est pas touché :
l'étape 2 reste à venir).

**Ce qui change dans le produit (comportement attendu, vérifiable)**

1. **Coût réel (CR)** : le réalisé **daté jusqu'à la date d'état incluse** d'un élément écarté de la valeur acquise — tâche ou
   ligne annulée, tâche sans coût budgété, tâche sans date (aucune part par période), tâche sans avancement connu — **entre dans
   le CR**, comme celui des éléments comptés. Un réalisé daté après la date d'état reste hors du CR (règle inchangée).
2. **Ce qui ne change pas** : un élément écarté reste hors de la valeur planifiée (VP), de la valeur acquise (VA) et du budget à
   l'achèvement (BAC) ; « 100 % si terminée » est **confirmé** (déjà appliqué : `progressOf`, `earned-value.ts` l. 186-193 ; la
   question 4 est close, aucun code de plus).
3. **Effet sur les indices (à écrire dans l'explication)** : la VA ne bouge pas, le CR monte du réalisé dépensé sans valeur
   acquise en face, donc **CPI = VA ÷ CR baisse** (l'argent dépensé pour rien se voit) ; l'écart de coût (VA − CR) baisse
   d'autant ; la projection (BAC × CR ÷ VA) monte ; le SPI et la VP ne changent pas.
4. **Affichage « réalisé non compté »** : pour un réalisé **daté**, la mention disparaît et devient « réalisé compté au coût
   réel : X » dans la ligne de l'élément écarté (« 1 tâche annulée : hors de la valeur acquise ; réalisé compté au coût réel :
   500,00. ») ; elle **reste** seulement pour un réalisé **sans date** (« réalisé sans date, non compté : X ») et pour un réalisé
   daté après la date d'état (« réalisé daté après le …, non compté : X »). L'explication du CR dit « dont X de réalisé
   d'éléments écartés de la valeur acquise (annulés, sans coût, sans date, sans avancement) ».
5. Les séries par période comptent ce réalisé dans le réalisé de sa période et dans le cumul : le CR cumulé de la période de la
   date d'état reste égal au CR.

**Proposition appliquée en attendant (détail laissé ouvert par la réponse)** : un réalisé **sans date** (`date: null`) d'un
élément, écarté ou compté, ne peut être placé avant ou après la date d'état : il reste hors du CR, dit à part avec son montant.
Question 6 répondue (D-265, seconde réponse « du coup on oublie les dépense non pas de date », voir plus bas) : **règle
confirmée** — pas de refus à la saisie ; un réalisé sans date reste hors du CR, dit à part (« réalisé sans date, non compté : X »). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

**Fichiers attribués et passages bornés de la relance** (lignes vérifiées dans `integ-g54`)

- `src/core/finance/earned-value.ts` (fichier du chantier) :
  - en-tête l. 24-26 (« hors de **tous** les chiffres (VP, VA, CR, budget) ») : phrase corrigée (hors de VP, VA et BAC ; réalisé
    daté compté au CR) ;
  - boucle des tâches l. 255-294 : pour une tâche écartée (`exclude(...)` l. 258, 262, 271, 276), garder ses réalisés **datés**
    dans une liste à part (« réalisés d'éléments écartés ») au lieu de seulement les additionner dans `spentAmount` ; les réalisés
    sans date d'une tâche comptée (l. 281-285) inchangés ;
  - boucle des lignes l. 298-305 : ligne annulée (l. 302) : réalisé au CR si datée ≤ date d'état ; annulée sans date ou datée
    après : non comptée ; une ligne non annulée sans date (l. 304) reste « non compté » ; *(Orchestrateur, moment A, D-264, après relecture.)*
  - somme du CR l. 309-329 : ajout de cette liste (jours ≤ date d'état) ;
  - jours des séries l. 340-346 et réalisé par période l. 362-375 : la même liste comptée ;
  - type `EarnedValueExclusion` l. 87-95 : `actualAmount` est remplacé par deux montants, `countedActual` (au CR) et
    `uncountedActual` (sans date ou après la date d'état) — forme du noyau seulement, le contrat `finance.ts` attend l'étape 2 ;
  - textes l. 391-401 (« réalisé non compté ») et explication du CR l. 417-420 ; texte du CPI l. 423-429 (une phrase : « compte
    aussi l'argent dépensé sur des éléments écartés »).
  Rien d'autre (VP, VA, BAC, prorata, arrondis, `progressOf` inchangés).
- `tests/unit/bao24-valeur-acquise.test.ts` (fichier du chantier) : essai l. 268-297 (« annulée, sans date, sans coût, sans
  avancement ») à **réécrire** d'abord en rouge, et son titre l. 269 (« … : hors de tous les chiffres, réalisé écarté dit ») à
  **renommer** (par exemple « … : hors de VP, VA et BAC ; réalisé daté compté au coût réel ») *(Orchestrateur, moment A, D-264, après relecture.)* : `actualCost` attendu 3 720 au lieu de 3 300 (3 300 + 50 de la tâche annulée
  datée + 70 de la tâche sans date datée + 300 de la ligne annulée datée ; les 20 de la ligne sans date restent hors), et les
  montants `countedActual` / `uncountedActual` par raison. Rien d'autre à changer dans les essais existants.
- Fichiers partagés, guide, contrat, catalogue, `check-boundaries.mjs`, `BudgetTab.tsx` : **non touchés** par cette relance.

**Contrats partagés touchés** : aucun (le type est dans le fichier du noyau du chantier ; `src/core/contracts/api/finance.ts`
n'est pas ouvert). Titulaire du futur `EarnedValueSummary` : BAO-24 à l'étape 2, après BAO-8 clos (inchangé).

**Essais rouges d'abord (valeurs écrites à la main)**

- Unitaires, `tests/unit/bao24-valeur-acquise.test.ts` :
  1. cas de la question du propriétaire : cas chiffré de la fiche au 2026-03-31, plus une tâche T3 **annulée**, coût budgété
     1 000, réalisé 500 daté du 2026-02-10 : VP = 5 000 (inchangée) ; VA = 3 500 (inchangée) ; CR = 4 300 + 500 = **4 800** ;
     écart de coût = **−1 300** ; CPI = 3 500 ÷ 4 800 = **0,73** ; SPI = **0,70** ; BAC = **6 000** (T3 hors budget) ; projection =
     6 000 × 4 800 ÷ 3 500 = **8 228,57** ; texte de T3 : « réalisé compté au coût réel : 500,00 » ;
  2. même T3 avec un réalisé daté du 2026-04-05 (après la date d'état) : CR = 4 300, texte « daté après le 31/03/2026, non
     compté » ;
  3. réalisé sans date d'une tâche annulée : hors du CR, « réalisé sans date, non compté » ;
  4. ligne annulée datée (planned 300, actual 300, 2026-01-10) : CR + 300, VP et VA inchangées ;
  5. séries : réalisé de février + 500, cumul de mars = CR.
  Mutations à tuer (au moins trois) : réalisé écarté non compté ; réalisé écarté compté après la date d'état ; réalisé écarté
  compté dans la VP ou le BAC ; série sans ce réalisé.
- Intégration et e2e : **sans objet** pour cette relance (aucun service, aucun écran : l'étape 2 n'est pas livrée). L'étape 2
  reprendra le cas 1 dans `tests/integration/bao24-valeur-acquise.test.ts` et l'e2e `bao24-valeur-acquise.spec.ts`.
- Deux postes : sans objet (aucune donnée gardée).

**Export anonymisé et rejeu** : aucune donnée nouvelle, aucune table, aucune écriture : rien dans `anonymize.ts`,
`sav-anon-inventaire.test.ts`, `sync/service.ts` ni `recovery-fields.ts`.

**Chevauchements avec les autres relances de D-264**

- **BAO-4 (a)** : « tâche annulée retirée du prévu ; ses heures faites restent au réalisé » est la même règle côté temps : un
  annulé sort du prévu (ici VP et BAC) et son réalisé reste compté (ici au CR). Aucun fichier commun ; BAO-24 étape 2 lira le
  réalisé valorisé de BAO-4 (`src/core/timesheets/valued.ts`, importé, jamais recopié). BAO-4 autorise (D-264 : « Autorisé ») la saisie sur une
  tâche terminée ou annulée : ces temps arrivent au CR par la même règle (essai de l'étape 2). *(Orchestrateur, moment A, D-264, après relecture.)*
- Aucun autre recoupement (BAO-16, BAO-9, méthode hybride, BAO-22).

**Question 6 : répondue (D-265, 2026-11-20)**, en deux temps, mot pour mot :

1. première réponse (par bouton) : « Refuser la saisie sans date » (texte : « Toute dépense doit avoir une date. ») ;
2. question reposée par l'orchestrateur avec le constat de la coordination (« Vous avez répondu « Toute dépense doit avoir une date ».
   Mais aujourd'hui, aucune méthode fournie n'a de case « Date » sur ses lignes de budget : toutes les dépenses y sont donc sans
   date. Comment ajouter cette date ? » ; choix proposés : case dans les méthodes ; date fixe du logiciel ; seulement si la case
   existe) ; réponse écrite, qui **remplace** la première : « du coup on oublie les dépense non pas de date ».

**Lecture d'ORCH, à corriger par le propriétaire s'il l'entend autrement** : les deux lectures possibles (« on oublie la règle, les
dépenses n'ont pas de date » et « on laisse de côté les dépenses sans date ») donnent le même effet : **pas de refus à la saisie** ;
une dépense sans date reste **hors des calculs** de la valeur acquise, dite à part (« réalisé sans date, non compté : X »), comme la
règle déjà écrite dans cette relance. Rien de plus à coder dans BAO-24 ni ailleurs. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

**Abandonnés (D-265)** : la règle « saisie d'un réalisé sans date refusée », la **Demande R-2** (BAO-8 : règle pure, passage borné sur
`src/backend/modules/core/items.ts`, affichage à part avec invitation à dater), la **Demande R-3** (BAO-10 : pièces d'achat), le
**refus d'import ligne par ligne** et l'**invitation à dater** les données anciennes ; rien à recopier dans les fiches BAO-8 ni
BAO-10 (vérifié : aucune autre fiche ne cite ces demandes). Le constat reste utile à la coordination : aucune méthode fournie ni de
la bibliothèque ne règle `dateField` sur ses lignes de budget (`src/core/finance/config.ts` l. 24 et 83 ; recherche dans
`src/core/methods/` : aucune occurrence).

**Questions 4 et 5 : répondues (D-264)**, voir plus haut ; la proposition de la question 5 (« il sort de tous les chiffres »)
est remplacée par la règle de la relance.

## Étape 2a, lancement (moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A), relue au niveau 3 (« non prête » dans sa première forme, réécrite) ; **en attente** de
son préalable. Arbre lu : `claude/orch-sauvegarde`, tête `b379be875`. Demande du propriétaire du 2026-11-27 : la valeur acquise dans
l'onglet Budget. *(Orchestrateur, moment A, D-274.)*

- **Niveau 3, Fable 5.2** (coût des personnes : taux × charge, réalisé valorisé ; un total révèle le taux d'une personne seule). **UC** :
  UC-18. Branche `claude/bao-24-valeur-acquise`. **Partie serveur seulement** ; l'écran (2b) suit. *(Orchestrateur, moment A, D-274.)*
- **Préalable (B2)** : la source interne au serveur du réalisé valorisé par élément, `TIMESHEETS_VALUED_SERVICE`
  (`src/core/timesheets/valued.ts`), inscrite par BAO-4 dans la troisième partie de sa session « D4 + étape 3 », après accord de la
  coordination, **intégrée**. Aujourd'hui, seule la source des restes existe (`src/core/timesheets/workload.ts` l. 21-35 ; inscrite
  `src/backend/modules/timesheets/index.ts` l. 66-68) et `valueActuals` (`valued.ts` l. 101) n'a pas de détail par élément. **Aucun
  repli** : ni appel aux méthodes des temps passés (refus inscrits), ni « coût des personnes non compté » faute de source. *(Orchestrateur, moment A, D-274.)*
- **Préalable « BAO-8 intégré et clos » (l. 25-27), recalé (décision de la coordination)** : contrat écrit par la coordination (types
  du commit C1) ; `finance/index.ts` et le catalogue libres ; `BudgetTab.tsx` et le guide 06 seulement à 2b, après 4c-2. *(Orchestrateur, moment A, D-274.)*

**Constat vérifié** : calcul du noyau `computeEarnedValue` (`src/core/finance/earned-value.ts`, entrées l. 40-82, sorties l. 86-145) ;
mots de CH-230 intégrés ; coût par élément, terminés compris (`src/core/resources/cost.ts` l. 86, 109) ; aucune méthode
`finance.earnedValue` (gestionnaires `src/backend/modules/finance/index.ts` l. 14-57 ; catalogue l. 470-482). *(Orchestrateur, moment A, D-274.)*

**Contrat** : types `EarnedValueStatus`, `EarnedValuePeopleReason`, `EarnedValuePeriodSummary`, `EarnedValueExcludedSummary`,
`EarnedValueSummary` écrits par la coordination (commit C1). **Passage borné sur `src/core/contracts/api/finance.ts` (B1)**, posé avec
le gestionnaire, rien d'autre : *(Orchestrateur, moment A, D-274.)*
- dans `financeParams`, juste après `'finance.setCapacity': z.strictObject({ … }),` :
  ```ts
    /** BAO-24 : valeur acquise du projet à la date d'état (par défaut, la date du jour lue par le serveur). Lecture seule. */
    'finance.earnedValue': z.strictObject({ projectId: idSchema, asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.').optional() }),
  ```
- dans `FinanceResults`, après `'finance.setCapacity': ResourceCapacity[];` : `'finance.earnedValue': EarnedValueSummary;`
- ligne au § 8 de `docs/CONTRACTS.md` écrite par la coordination à votre moment C. *(Orchestrateur, moment A, D-274.)*

**Attendu** (fiche, résultats de l'étape 2, l. 46-55 ; D-264, D-265 ; D-271 réponse 11) *(Orchestrateur, moment A, D-274.)*
- `finance.earnedValue` lit **d'abord** `access.myPermissions` (aucune trace). États (R3) : `partial_read` si le compte ne lit pas tout le
  projet (« valeur acquise non calculée : lecture partielle du projet »), **aucun autre appel** ; `shown` avec `peopleReason: 'no_right'`
  si `resources.project` ou le droit des taux manque (« valeur acquise non calculée : votre compte ne lit pas le coût des personnes »),
  **aucun chiffre**, aucun appel aux lectures de taux ni à la source ; `not_configured` ; `unavailable` (lecture interne en échec) ;
  sinon `counted`, `no_rate` ou `no_load` avec les chiffres. `linesCounted` dit si les lignes du budget entrent. *(Orchestrateur, moment A, D-274.)*
- Lectures : `items.list` et `finance.budget` par `ctx.app.call` (sous les droits) ; coût budgété par élément (BAO-5) ; réalisé valorisé
  par **la source S1** (`ctx.requireSession().service(TIMESHEETS_VALUED_SERVICE, () => NO_VALUED_SOURCE)`, `until` = date d'état) ; jours
  de travail par `readCalendars` (passage `scripts/check-boundaries.mjs`, une entrée sur le modèle de la l. 46). Date d'état par défaut :
  `ctx.requireSession().now().slice(0, 10)`. Source absente (`null`) : `unavailable`, jamais un chiffre partiel. *(Orchestrateur, moment A, D-274.)*
- Mots (lecture de la coordination de la réponse 11) : coût réel = « réalisé valorisé » des tâches + « payé » des lignes du budget ;
  « projection par la valeur acquise », jamais à la place du « coût final estimé ». Une seule date par ligne (limite gardée) ; le payé
  daté des factures (4c-3) n'entre pas dans cette étape (point ouvert). *(Orchestrateur, moment A, D-274.)*

**Fichiers et passages** : `src/backend/modules/finance/earned-value.ts` (nouveau) ; `src/core/finance/earned-value.ts` (conversion vers
le contrat si besoin) ; passage contrat ci-dessus ; passage `src/backend/modules/finance/index.ts` (module E, clos) : une ligne
`'finance.earnedValue': (p) => earnedValue(ctx, p)` après `'finance.setCapacity'` (l. 55) et son import ; `src/core/access/catalog.ts` :
un bloc `// --- BAO-24` … `// --- fin BAO-24` entre la l. 478 (`// --- fin BAO-8`) et la l. 479 (bloc BAO-10), une ligne
`'finance.earnedValue': r('Lire la valeur acquise', 'finance', project())` ; `scripts/check-boundaries.mjs` (une entrée) ;
`tests/{unit,integration}/bao24-*`, `tests/fixtures/bao24/**`. Jamais `access/service.ts`, ni les fichiers de BAO-4. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : cas chiffré de la fiche par la méthode (VP 5 000, VA 3 500, CR 4 300, CPI 0,81, SPI 0,70, projection
7 371,43) ; cas T3 annulée (CR 4 800, CPI 0,73) ; en équipe : compte limité à un type → `partial_read`, aucun chiffre, **aucun
`access.denied`** ; compte sans le droit des taux → `no_right`, aucun chiffre, aucun `access.denied`, réponse égale quel que soit le taux
(deux taux, même réponse) ; source absente → `unavailable` ; rejoués : `presets-sans-assistant`, `access`, `capture-declarations`,
`acces-fuites-balayage-complet` (une sonde nouvelle : demande), `bao8-*`, `bao4-*`, `bao5-*`. *(Orchestrateur, moment A, D-274.)*

**Mutations** : (e1) `items.list` avant la lecture des droits ; (e2) chiffres rendus à `no_right` ; (e3) réalisé valorisé dit « payé » ;
(e4) date d'état ignorée ; (e5) source absente rendue comme coût 0. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

**Dépendances** : source S1 de BAO-4 intégrée ; commit C1 ; aucun fichier commun avec 4c-2, 4c-3, BAO-10 ni BAO-15. *(Orchestrateur, moment A, D-274.)*

### Étape 2a — recalage avant le lancement (moment A, ORCH, 2026-11-30)

- **Niveau 3 : Fable 5.2** (de retour ; la mention « Fable 5.2 » ci-dessus vaut). Branche `claude/bao-24-valeur-acquise`, partie de la tête
  de `claude/orch-sauvegarde` **après l'intégration de la relance 1 de S1-D1** (la coordination donne le numéro au lancement). *(Orchestrateur, moment A, D-274.)*
- **Préalables remplis** *(Orchestrateur, moment A, D-274.)* :
  - source S1 intégrée : `src/core/timesheets/valued.ts` l. 169-191 (`TIMESHEETS_VALUED_SERVICE = 'timesheets.valued'`, `ValuedByItem`,
    `NO_VALUED_SOURCE`, interface `TimesheetsValuedSource.forProject`), inscrite par `src/backend/modules/timesheets/index.ts` l. 71 ;
  - lecteur des taux de BAO-5 (S1-D1) : sans lui la source rend toujours `null` ; intégré avant ce lancement ;
  - contrat C1 : `EarnedValueStatus` l. 512, `EarnedValueSummary` l. 544 de `src/core/contracts/api/finance.ts`.
- **Numéros recalés sur la tête** *(Orchestrateur, moment A, D-274.)* : `finance.setCapacity` dans `financeParams` l. 588 et dans `FinanceResults` l. 634 ; gestionnaire
  `src/backend/modules/finance/index.ts` l. 55 ; catalogue `// --- fin BAO-8` l. 478 (bloc BAO-24 juste après) ; modèle de l'entrée de
  `scripts/check-boundaries.mjs` l. 46. La session relève chaque numéro au début et écrit au journal ceux qui ont encore bougé.
- **Place de la méthode dans la grille fine** (procédure G1a-D1) *(Orchestrateur, moment A, D-274.)* : `finance.earnedValue` reçoit sa place dans
  `src/core/access/domains.ts` — ligne `budget`, niveau Voir — et dans l'instantané de `tests/unit/equipe-droits-g1a-compilation.test.ts`
  (passage d'une ligne chacun, CH-275) ; la grille n'est pas branchée, rien ne change pour un compte.
- **Arrondi par jour de la source** (relecture S1, m3) *(Orchestrateur, moment A, D-274.)* : le réalisé valorisé d'un élément est **la somme des jours rendus par la
  source**, jamais recalculé ; un écart au centime avec un total arrondi ailleurs est accepté et dit au guide (2b).
- **Temps sans taux** *(Orchestrateur, moment A, D-274.)* : la quantité sans taux de la source (dont les temps d'une personne absorbée restés dans un projet clos, règle D4)
  alimente l'état `no_rate` tel que prévu ; jamais un montant à 0 à sa place.
- **Rien d'autre ne change** dans l'attendu, les essais et les mutations ci-dessus. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 3, Fable 5.2, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

**1. (bloquant) Aucune source pour l'avancement des tâches (temps passé et reste à faire).**
`computeEarnedValue` attend `spent` et `remaining` par tâche (`earned-value.ts` l. 58-60) ; sans eux, la règle 0/100 s'applique. La source S1 ne rend que des montants. `TIMESHEETS_REMAINING_SERVICE` ne rend que le reste des éléments ouverts (`workload.ts` l. 15-19). La consigne interdit tout « appel aux méthodes des temps passés ». Le cas chiffré (T2 à 25 %, VA 3 500) est donc impossible par la méthode : la VA sortirait à 3 000.
- Remplacer (l. 408) : « coût budgété par élément (BAO-5) ; »
- Par : « coût budgété par élément : `resources.project` par `ctx.app.call` (`cost.items` : `itemId`, `cost`, `done` ; annulés absents), appelé seulement après la décision des droits ; temps passé et reste à faire par élément : `timesheets.summary` par `ctx.app.call` (toujours permise au catalogue, `catalog.ts` l. 509, aucun refus inscrit ; seuls `itemId`, `actual`, `remaining` sont lus, jamais `byPerson`), appelé seulement après la décision des droits ; limite écrite : ce cumul est celui d'aujourd'hui, pas celui de la date d'état ; ».
- Corriger aussi (l. 380) : « ni appel aux méthodes des temps passés (refus inscrits) » devient « aucun appel à `timesheets.week` ni aux écritures des temps ; `timesheets.summary` seule, pour les quantités ».
- Si la coordination refuse `timesheets.summary`, il faut une demande à BAO-4 (quantité par élément dans S1) et 2a n'est pas lançable.

**2. (bloquant) Préalable G1a relance 1 absent, et « une ligne » de l'essai insuffisante.**
CH-275 dit « après la relance 1 de G1a » ; le recalage ne cite que S1-D1. À la tête, `equipe-droits-g1a-compilation.test.ts` l. 202-208 fige `catalogue: 675` et `classees: 396`, et `domains.ts` l. 121-122 les cite. Une méthode de plus les rend rouges. La relance 1 de G1a (R1) retire ces totaux et réécrit ces mêmes fichiers.
- Remplacer (l. 436-437) : « **après l'intégration de la relance 1 de S1-D1** »
- Par : « **après l'intégration de la relance 1 de S1-D1 et de la relance 1 de G1a** (CH-275 ; la session vérifie au début que l'essai des places ne fige plus les totaux, sinon elle s'arrête et écrit une demande) ».
- Ajouter à la puce « Place de la méthode » : « une ligne dans `domains.ts` (`'budget:view'`, l. 154) et la même dans l'instantané de l'essai (l. 99), ordre alphabétique : `finance.earnedValue` entre `finance.config` et `finance.exportBudget` ; rejouer `equipe-droits-g1a-*` ».

**3. (bloquant, niveau 3) Ordre des décisions de droit à écrire en entier.**
La consigne dit « lit d'abord `access.myPermissions` » sans dire que le droit des taux se lit sur l'espace, ni quoi faire si l'aperçu échoue, ni où se place `not_configured`. Or la source rend aussi `null` quand la charge n'est pas configurée (`service.ts` l. 319-320).
- Remplacer (l. 402) : « `finance.earnedValue` lit **d'abord** `access.myPermissions` (aucune trace). États (R3) : »
- Par : « `finance.earnedValue` décide dans cet ordre, **avant toute autre lecture** : (1) `access.myPermissions({ projectId })` : `items.list` ni `always` ni `granted` → `partial_read` ; (2) `resourcesReadable` de cette même réponse, puis `ratesReadable(access.myPermissions())` sans projet (aides de `src/core/finance/budget-outlook.ts` l. 642 et 649, importées, jamais recopiées : CH-12) → sinon `no_right` ; (3) aperçu illisible (appel qui lève) → `unavailable`, aucun autre appel ; (4) `finance.config` : budget ou charge non configurés → `not_configured`, **avant** la source S1 ; (5) lectures. Si `resources.project` rend `rateAccess: false` malgré l'aperçu → `no_right`, aucun chiffre. Toute lecture en échec → `unavailable`, phrase fixe : l'erreur n'est ni rendue ni journalisée (son texte peut porter un nom ou un taux, modèle `finance/index.ts` l. 22-25). États (R3) : ».

**4. Essais et mutations : ce que la correction 3 doit prouver.**
- Ajouter aux essais : « à `partial_read` et à `no_right`, ni `resources.project`, ni `timesheets.summary`, ni la source S1 ne sont appelés (espions) ; méthode sans charge configurée → `not_configured`, pas `unavailable` ; compte sans le droit des taux **et** méthode sans charge → `no_right` (le compte ne distingue pas) ; `resources.project` qui lève → `unavailable`, aucun texte d'erreur dans la réponse ; `partial_read` égale quel que soit le taux ; un compte qui a les taux sur l'espace mais pas `resources.project` sur le projet → `no_right`, s'il est constructible. »
- Ajouter aux mutations : « (e6) source S1 ou `resources.project` lus à `no_right` (chiffres cachés ensuite) ; (e7) `ratesReadable` lu avec le projet au lieu de l'espace ; (e8) `not_configured` décidé avant les droits. »
- La mutation (e1) est à garder ; (e2) seule ne tue pas (e6).

**5. `reads` de la source S1 non employé.**
La source compte tous les éléments vivants du projet, de tout type (`service.ts` l. 325-330), alors que 2a ne connaît que ceux d'`items.list`.
- Remplacer (l. 409) : « `until` = date d'état) »
- Par : « `until` = date d'état, `reads` = appartenance aux éléments rendus par `items.list`) ; le réalisé d'un élément rendu qui n'est pas une tâche de la charge entre au coût réel comme un élément écarté (D-264), et c'est dit ».

**6. Jours de travail.**
- Remplacer (l. 409-410) : « jours de travail par `readCalendars` »
- Par : « jours de travail par `readCalendars(db, { projectId })` (jours portés d'un projet tenu par un prêt, D-177 ; lecture qui lève → `null`, jours du calendrier, `calendarDays: true`), même règle que `FinanceService.workDays` (`finance/service.ts` l. 76-84) ».

**7. Registre, côté coordination, avant le lancement.**
- CH-252 (l. 1563) cite `src/backend/modules/access/catalog.ts`, fichier inexistant ; lire `src/core/access/catalog.ts`.
- CH-252 n'inscrit pas le passage `scripts/check-boundaries.mjs` (une entrée), que la consigne accorde.
- CH-252 est encore « à résoudre » ; le passer « accepté » au lancement.
- La section 2a ne cite pas CH-252 ; l'ajouter à « Fichiers et passages ».

**8. Textes périmés de la même fiche, à dire en une phrase dans le recalage.**
- Ajouter : « Cette section prime sur les l. 49-51 et l. 212-213 de la fiche (« coût des personnes non compté (droit) », seules les lignes comptées), remplacées par `no_right` sans aucun chiffre ; et sur « Aujourd'hui, seule la source des restes existe » (l. 378-380). »

**Décisions de la coordination** *(Orchestrateur, moment A, D-274.)*
- Correction 1 **accordée** : `timesheets.summary` (toujours permise, aucun refus inscrit) lue seulement après la décision des droits, pour
  les quantités par élément (`itemId`, `actual`, `remaining`), jamais `byPerson` ; limite écrite : avancement d'aujourd'hui.
- Corrections 2 à 8 retenues ; CH-252 corrigé et passé « accepté » par la coordination.
- **Date d'état par défaut** : jour UTC, convention de `finance/service.ts` l. 80 ; limite écrite (entre minuit et 1 h ou 2 h à Paris, les
  temps du jour n'entrent pas).
- **`no_rate` partiel** : quand une partie seulement des temps est sans taux, l'état reste `counted` et la réponse le dit (quantité sans
  taux, temps d'une autre unité) dans le champ d'explication du contrat s'il existe ; sinon limite écrite et demande pour 2b.

## Étape 2a, relance 1 (relecture du moment C et réponse 18, moment A, ORCH)

> **Décision du propriétaire (D-274, réponse 18, mot pour mot)** : à « Valeur acquise. La tâche « Recette » de Paul est prévue 4 jours
> (2 000 €). L'équipe y a déjà passé 5 jours, elle n'est pas finie, et personne n'a réestimé le reste à faire. Combien la compte-t-on comme
> faite ? » : « 80 %, pas finie (Recommandé) ». *(Orchestrateur, moment A, D-274.)*

- **Niveau 3 : Fable 5.2.** Branche `claude/bao-24-valeur-acquise-2a-r1`, créée depuis `origin/claude/bao-24-valeur-acquise-2a` (tête
  `53067ddf2`), puis fusion de `claude/orch-sauvegarde`. Relecture du moment C : « conforme avec réserves », aucune fuite ; R1 et R2 à
  corriger avant 2b. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Question n° 6 close (réponse 18)** : tant que la tâche n'est pas terminée et que son reste vient du calcul (`remainingSource` de
   `timesheets.summary` différent d'une réestimation à la main), son avancement est plafonné à prévu ÷ passé (4 ÷ 5 = 80 % dans
   l'exemple) ; un reste réestimé à la main, même à 0, est respecté tel quel ; une tâche terminée reste à 100 % (question 4). Le champ
   `remainingSource` est lu en plus de `itemId`, `actual`, `remaining` (jamais `byPerson`). Le calcul est dans le noyau
   (`src/core/finance/earned-value.ts`, l. 192-198 environ), essayé par unité ; le cas chiffré de la fiche reste juste. Essais : l'exemple
   (VA 1 600 €, SPI 0,80, CPI 0,64) ; même tâche avec reste réestimé à 0 → 100 % ; tâche terminée → 100 %. Mutations : plafond retiré ;
   plafond appliqué à un reste réestimé.
2. **R1** (`src/backend/modules/finance/earned-value.ts` l. 73 et 78-85) : à l'étape 1, lire dans le **même** aperçu les décisions de
   `finance.config`, `finance.budget`, `projects.get` et `resources.project` ; si l'une n'est ni `always` ni `granted` : `partial_read`
   (au plus prudent), aucun chiffre, aucun autre appel, **aucun refus inscrit**. Essai : le compte de la relecture (capacités une à une,
   sans `finance.config`) → `partial_read`, compteur `access.denied` inchangé. Mutation : lecture de `finance.config` remise avant ce
   contrôle.
3. Mineurs : nom de branche dans la fiche ; essai du repli « jours du calendrier » quand `readCalendars` lève, s'il se fait sans fichier
   de plus ; `wholeProjectReadable` laissée telle quelle (aide commune « décision entière » inscrite comme demande pour plus tard).
4. Rejouer `bao24-*`, `acces-fuites-balayage-complet`, `access`, `capture-declarations`, `presets-sans-assistant`,
   `equipe-droits-g1a-compilation`, `bao4-*` (lecture de `timesheets.summary`).

**Fichiers** : ceux de l'étape 2a (attribués à BAO-24, CH-252, CH-275). Rien d'autre. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 2, « prête avec corrections ») — elles priment sur le texte ci-dessus** *(Orchestrateur, moment A, D-274.)*
1. **Plafond calculable** : les champs `remainingSource` et `planned` (même unité que `actual`, aucune donnée de personne) sont lus en plus
   de `itemId`, `actual`, `remaining` (jamais `byPerson`). Deux champs facultatifs s'ajoutent à `EarnedValueTaskInput` : `planned` et
   `remainingSource`. Le plafond n'a lieu que si la tâche n'est pas terminée, `remainingSource === 'computed'`, `planned > 0` et
   `spent > planned` ; l'avancement est alors `planned ÷ spent`. Dans tous les autres cas (champ absent, `reestimated`, `none`, `done`,
   `cancelled`, `spent ≤ planned`), l'avancement reste celui d'aujourd'hui. À égalité (4 j passés sur 4 prévus, non terminée), le ratio
   vaut 100 % : règle lue littéralement, signalée à la coordination au journal.
2. **Phrase de la règle** : l'explication de la VA (`src/core/finance/earned-value.ts` l. 464) et le commentaire d'en-tête (l. 8-25) disent
   le plafond (« si la tâche n'est pas terminée et que son reste est seulement calculé, au plus prévu ÷ passé ») ; essai. L'essai de
   `note.progress` (`tests/integration/bao24-valeur-acquise.test.ts` l. 201) reste vert.
3. **Essais du plafond** : le cas chiffré ne change pas (aucune tâche au plafond). Unité : `spent < planned` inchangé (25 %), égalité,
   `planned` absent (pas de plafond). **Intégration, de bout en bout par l'API** : « Recette » 4 j prévus, 5 j saisis, non terminée → VA
   1 600 € pour cette tâche, SPI 0,80, CPI 0,64 ; après `timesheets.setRemaining` à 0 → 100 % ; terminée → 100 %. Mutations : plafond
   retiré ; plafond appliqué à `'reestimated'` ; plafond appliqué à une tâche terminée ; `<` à la place de `<=` à l'égalité ;
   `remainingSource` ou `planned` non transmis au noyau (intégration).
4. **R1, les quatre droits** : le contrôle s'ajoute à `wholeProjectReadable` (`src/core/finance/earned-value.ts` l. 532), avant
   `resourcesReadable`. Essais : un compte de capacités une à une auquel on retire tour à tour `finance.config`, `finance.budget`,
   `projects.get` → `partial_read`, aucun chiffre, appels limités à `['finance.earnedValue', 'access.myPermissions']`, compteur
   `access.denied` inchangé, réponse identique quels que soient les taux. Mutations : chacune des trois décisions retirée du contrôle ;
   `finance.config` lue avant ce contrôle. Phrase de l'état `unavailable` (l. 543) inchangée.
5. **Fichiers** : `src/core/finance/earned-value.ts`, `src/backend/modules/finance/earned-value.ts`, `tests/unit/bao24-valeur-acquise.test.ts`,
   `tests/integration/bao24-valeur-acquise.test.ts`, la fiche. Le contrat `timesheets.ts` n'est pas modifié (lecture seule).

## Étape 2a, relance 2 (réponse 19, moment A, ORCH)

> **Décision du propriétaire (D-274, réponse 19, mot pour mot)** : à « La « Recette » de Paul est prévue 4 jours ; il y a passé exactement
> 4 jours, elle n'est pas finie et personne n'a réestimé le reste. L'écran la compte faite à 100 %. Que faire ? » : « Jamais 100 % si pas
> finie (Recommandé) » — « Tant qu'elle n'est pas marquée terminée, une tâche au reste calculé à 0 compte au plus 90 %. Elle n'atteint
> 100 % qu'une fois terminée, ou si Paul réestime lui-même son reste. » *(Orchestrateur, moment A, D-274.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : un plafond de calcul dans le noyau, aucun droit. Branche
  `claude/bao-24-valeur-acquise-2a-r2`, partie de la tête de `claude/orch-sauvegarde` donnée au lancement. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. `progressOf` (`src/core/finance/earned-value.ts` l. 203-212) : pas terminée, `remainingSource === 'computed'`, `planned > 0` et
   `spent >= planned` (reste calculé à 0) → `Math.min(planned ÷ spent, 0,9)`, la borne étant **une constante nommée et exportée** du noyau
   (90 %, réponse 19). Tous les autres cas inchangés (terminée 100 % ; reste réestimé respecté, même à 0 ; `spent < planned` : ratio
   d'aujourd'hui).
2. Phrase de la règle (explication de la VA, en-tête du fichier) : « … si la tâche n'est pas terminée et que son reste est seulement
   calculé, au plus prévu ÷ passé, et jamais plus de 90 % ». Guide 06 (sous-section « Valeur acquise ») : l'exemple 4 j sur 4 → 90 %,
   5 j sur 4 → 80 %, réestimé à 0 → 100 %.
3. Essais rouges d'abord : unité (4 sur 4 → 0,9 ; 4,2 sur 4 → 0,9 ; 5 sur 4 → 0,8 ; réestimé 0 → 1 ; terminée → 1 ; 3 sur 4 avec reste 1
   → 0,75) ; intégration (« Recette » 4 j prévus, 4 j saisis, non terminée → VA 1 800 €) ; l'e2e `bao24-valeur-acquise.spec.ts` et sa copie
   d'écran recalés (VA 1 800 € pour le cas 4 j sur 4). Mutations : borne retirée ; `>` au lieu de `>=` ; borne appliquée à une tâche
   terminée ; borne appliquée à un reste réestimé.
4. Rejouer `bao24-*` (unité, intégration, unit-web, e2e).

**Fichiers** : `src/core/finance/earned-value.ts`, `tests/unit/bao24-valeur-acquise.test.ts`, `tests/integration/bao24-valeur-acquise.test.ts`,
`tests/unit-web/bao24-valeur-acquise-ecran.test.ts` (attentes seulement), `tests/e2e/bao24-valeur-acquise.spec.ts`,
`tests/fixtures/bao24/**`, guide 06 (sous-section « Valeur acquise »), cette fiche. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 2, « prête avec corrections ») — elles priment sur le texte ci-dessus** *(Orchestrateur, moment A, D-274.)*
1. Condition : `spent >= planned` (la condition ne lit pas `remaining`, qui vaut 0 avec une source calculée) → `Math.min(planned ÷ spent,
   UNFINISHED_PROGRESS_CAP)`, constante exportée `UNFINISHED_PROGRESS_CAP = 0.9`. Le cas `remainingSource: 'computed'` à reste non nul avec
   `spent >= planned` (entrée que `timesheets.summary` ne produit pas) plafonne aussi.
2. Essais existants qui changent : unité l. 513-517 (titre réécrit ; l. 514 → 1 800 ; l. 516, 4 passés, reste 1, `computed` → 1 800) et un
   cas ajouté `remainingSource: 'reestimated'`, spent 4, remaining 1 → 1 600 (réestimé intact) ; l'essai des cas sans plafond (unité
   l. 520-525 : `planned` absent ou ≤ 0, `remainingSource` absent ou `none`) est conservé tel quel ; e2e : commentaires l. 6-8 et 85, l. 90
   (1 800 €), l. 93-94 (CPI et SPI « 0,90 »), l. 97 (projection 2 222,22 €, format lu à l'exécution). Intégration et unit-web : seulement les
   ajouts ci-dessous.
3. Intégration : « Recette » 4 j saisis sur 4 prévus, non terminée → VA 1 800, SPI 0,90, CPI 0,90 ; `timesheets.setRemaining` à 0 → 100 % ;
   terminée → 100 %. L'essai de `note.progress` (l. 201) et les phrases (unité l. 537, intégration l. 337) restent verts.
4. Guide 06 (l. 413-419) : « l’avancement est plafonné à prévu ÷ passé. » devient « l’avancement est plafonné à prévu ÷ passé, et jamais
   plus de 90 %. » ; ajouter après « soit 1 600 € de valeur acquise. » : « Si elle a passé exactement 4 jours sur 4, elle compte 90 %, soit
   1 800 €. » ; ajouter « 90 % » aux attendus de `tests/unit-web/bao24-valeur-acquise-ecran.test.ts` l. 337-345.
5. Commentaires du noyau : en-tête l. 18-23 (« le dépasse » → « l'atteint ou le dépasse », et la borne de 90 %) ; champ `planned` (l. 65).
6. Journal de la relance : « 2a-R1-D3 et le point en attente (l. 617, 698) levés le 2026-11-30 par D-274 réponse 19 ».

## Étape 2b, lancement (moment A, ORCH)

- **Niveau 3, Fable 5.2**. Après l'intégration de 4c-2 **et** de 2a ; **jamais en même temps que 4c-3**. *(Orchestrateur, moment A, D-274.)*
- Section « Valeur acquise » de l'onglet Budget, montrée seulement si `permissionFor('finance.earnedValue', projectId)` rend `'yes'`,
  lue par `callIfAllowed` : quatre chiffres, CPI et SPI avec une phrase simple (« moins de 1 : plus cher que prévu »), règle de calcul,
  tableau par période, barres cumulées du modèle commun ; phrase de chaque état (`partial_read`, `no_right`, `unavailable`). Styles dans
  une feuille nouvelle `src/renderer/features/finance/earned-value.css` (classes `finance-ev-`), **pas** dans `finance.css` (leçon de 4d).
  *(Orchestrateur, moment A, D-274.)*
- Fichiers : `src/renderer/features/finance/EarnedValue*.tsx`, `earned-value.css` ; passage sur `BudgetTab.tsx` (BAO-8) : un import et une
  ligne `<EarnedValueSection … />` juste après `<BudgetOutlookResources summary={s} />` (l. 176 sur `b379be875`, à recaler après 4c-2),
  annonce P-6 à BAO-8 ; guide 06, sous-section « Valeur acquise », ajouts seuls (R12) ; `tests/unit-web/bao24-*`,
  `tests/e2e/bao24-valeur-acquise.spec.ts`. *(Orchestrateur, moment A, D-274.)*
- Essais : section absente sans le droit ; chaque état ; « 0,81 » ; e2e sur le produit construit ; essai d'affichage sombre et clair
  rejoué. Mutation : section rendue sans `permissionFor`. *(Orchestrateur, moment A, D-274.)*

### Étape 2b — recalage avant le lancement (moment A, ORCH, 2026-11-30)

- **Préalables remplis** : 4c-2 et 4c-3 intégrées ; 2a et sa relance 1 intégrées (`finance.earnedValue`, états `shown`, `partial_read`,
  `no_right`, `not_configured`, `unavailable` ; réponse 18 appliquée). Branche `claude/bao-24-valeur-acquise-2b`, partie de la tête de
  `claude/orch-sauvegarde` donnée au lancement. **Niveau 3 : Fable 5.2.** *(Orchestrateur, moment A, D-274.)*
- **Numéros recalés** : la ligne `<BudgetOutlookResources summary={s} />` est à `src/renderer/features/finance/BudgetTab.tsx` l. 186 ; la
  session relève les autres au début. *(Orchestrateur, moment A, D-274.)*
- **À montrer et à dire** (demandes 2a-D4 et 2a-R1-D5) : les notes `note.*` des explications sous la règle de calcul ; au guide 06,
  l'avancement (temps passé ÷ (passé + reste) ; plafond de la réponse 18 avec l'exemple du propriétaire : 4 j prévus, 5 j passés, pas
  finie → 80 % ; un reste réestimé à la main est respecté), l'avancement d'aujourd'hui pour une date d'état passée, le jour UTC de la date
  d'état par défaut, la projection nommée « projection par la valeur acquise » à côté du coût final estimé de BAO-8, le réalisé non compté
  des éléments écartés, les taux d'aujourd'hui. *(Orchestrateur, moment A, D-274.)*
- **`no_right` et `partial_read`** : la phrase de l'état, aucun chiffre ; un compte sans « Budget et charge » du projet reçoit `no_right`
  (2a-R1-D2). Aucune phrase ne laisse deviner un taux ni un montant. *(Orchestrateur, moment A, D-274.)*
- **Point en attente du propriétaire** (2a-R1-D3, à poser par la coordination avec une copie d'écran de 2b) : tâche non terminée dont le
  temps passé égale exactement le prévu (reste calculé à 0) : comptée 100 % aujourd'hui. Rien à construire en 2b. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 3, Fable 5.2, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

**C1 — `no_right` n'est pas un état du contrat.**
- Remplacer (l. 577-578) : « (`finance.earnedValue`, états `shown`, `partial_read`, `no_right`, `not_configured`, `unavailable` ; réponse 18 appliquée) »
- Par : « (`finance.earnedValue` ; `status` : `shown`, `partial_read`, `not_configured`, `unavailable` ; **`no_right` n'est pas un `status`** : c'est `status: 'shown'` avec `peopleReason: 'no_right'`, tous les montants `null`, listes vides — contrat `finance.ts` l. 512, 519, 541-543 ; noyau `earned-value.ts` l. 591-592 ; réponse 18 appliquée) »
- Remplacer (l. 565) : « phrase de chaque état (`partial_read`, `no_right`, `unavailable`) »
- Par : « phrase de chaque état, lue dans `message` de la réponse et jamais réécrite à l'écran : `partial_read`, `not_configured`, `unavailable`, et `shown` avec `peopleReason: 'no_right'` → la phrase seule (ni chiffre, ni « — » suivi d'une devise, ni tableau, ni graphique, ni notes) ; `no_rate` et `no_load` → chiffres **et** phrase. Les chiffres ne sont rendus que si `status === 'shown'` et `peopleReason !== 'no_right'` ; tout autre contenu → rien. »
- Raison : une section qui teste seulement `status === 'shown'` rendrait des cases vides à `no_right`.

**C2 — « sans Budget et charge » est faux tel qu'écrit.**
- Remplacer (l. 588-589) : « un compte sans « Budget et charge » du projet reçoit `no_right` (2a-R1-D2) »
- Par : « un compte qui a `finance.earnedValue` mais pas `resources.project` sur le projet, ou pas le droit des taux (`resources.setRate` sur l'espace), reçoit `no_right` (2a-R1-D2) ; un compte sans `finance.earnedValue` ne voit pas la section »
- Raison : « Budget et charge » est le groupe `finance` du catalogue (l. 84), qui contient aussi `finance.earnedValue` (l. 480) et `resources.project` (l. 541).

**C3 — Essais existants qui peuvent rougir, non listés.** Ajouter une puce à « Essais » :
- « Cinq essais de BAO-8 rendent `BudgetTab` avec un `useQuery` simulé : `bao8-annees-ecran` (l. 14), `bao8-depassement-ecran` (l. 16) et `bao8-pieces-ecran` (l. 22) rendent le `BudgetSummary` à **toute** requête ; `bao8-depassement-outil-ecran` (l. 20-22) et `bao8-espace-depassements-ecran` (l. 22-24) rendent `'yes'` à toute requête dont la source contient `permissionFor`, et le `BudgetSummary` aux autres. Ta section recevra donc un `BudgetSummary` à la place d'un `EarnedValueSummary` : elle ne rend rien et ne lève pas (règle de C1). Rejoue `tests/unit-web/bao8-*.test.ts`, `tests/unit-web/bao-6-graphiques.test.ts` (l. 431-433), `tests/unit/bao8-mots-outil.test.ts`, et les e2e `finance.spec.ts`, `bao8-ressources.spec.ts` (l. 160 : aucun montant dans `.finance` sans le droit des taux), `bao8-budget-complet.spec.ts`, `bao-6-graphiques.spec.ts` (nom du graphique différent de `budget`). Un rouge dans un fichier de BAO-8 : demande, jamais une modification. »
- La ligne ajoutée garde intact le motif de `bao8-ressources-ecran.test.ts` l. 71.

**C4 — Fuite par données gardées (niveau 3).** Ajouter à la puce « `no_right` et `partial_read` » :
- « `useQuery` garde les données précédentes quand une relecture échoue (`src/renderer/api/hooks.ts` l. 41-44) et pendant la relecture. La section ne rend aucun chiffre si `error` est posé, si `callIfAllowed` rend `null`, ou si le droit relu n'est plus `'yes'` ; elle relit à tout avis (défaut de `useQuery`, avis `access_*` et `workspace` compris). Essai : droit perdu ou relecture en échec après un affichage → plus aucun chiffre de la lecture précédente. »

**C5 — Mots de l'outil (D-271 réponses 9 à 11, CH-230) non rappelés.** Ajouter :
- « Mots : « payé » pour les lignes du budget, « réalisé valorisé » pour les tâches, « coût réel » pour le total ; jamais « réalisé » seul ni « engagé » (colonne `actual` du tableau par période : « Coût réel »). `tests/unit/bao8-mots-outil.test.ts` (l. 32-33) ne balaie pas `EarnedValue*.tsx` : ton essai `bao24-*` applique la même règle à tes fichiers et à la sous-section du guide. »

**C6 — CH-12 à dire.** Ajouter :
- « Aucune règle recopiée : `formatIndex` et `formatAmount` du noyau ; textes de `explanations` et `message` montrés tels quels (la phrase « moins de 1 : plus cher que prévu » est déjà dans l'explication `cpi`, `earned-value.ts` l. 494) ; `Chart` et `ChartModel` (`src/renderer/components/chart/model.ts`), tons `planned` (VP), `progress` (VA), `actual` (CR), sans toucher `components/chart/**` ni `styles.css` ; barres seulement, pas `shape: 'line'` (étape 3). Aucun calcul à l'écran : ni écart, ni indice, ni cumul refait. »

**C7 — Essais et mutations insuffisants pour l'attendu.**
- Remplacer (l. 572-573) : « essai d'affichage sombre et clair rejoué. Mutation : section rendue sans `permissionFor`. »
- Par : « `tests/unit-web/ui-sombre-couleurs.test.ts` (aucune couleur en dur dans la feuille nouvelle) et e2e `ui-sombre-contrastes.spec.ts` rejoués ; `ui-sombre-clair-identique` aussi, mais il saute une feuille née après la base (l. 119) et ne prouve rien pour elle. Essais en plus : aucun appel `finance.earnedValue` sans le droit (espion), `'partial'` traité comme un refus ; e2e en équipe : compte sans droit des taux → la phrase, aucun « € » dans la section, `access.denied` inchangé au Journal. Mutations (au moins celles-ci) : section rendue sans `permissionFor` ; `call` à la place de `callIfAllowed` ; `'partial'` admis ; chiffres rendus à `peopleReason: 'no_right'` ; chiffres gardés après une relecture en échec ; notes `note.*` non montrées. »

**C8 — Date d'état à l'écran non dite (choix de périmètre, à trancher par la coordination).** Texte proposé :
- « Date d'état : celle du jour, écrite dans la section d'après `asOf` ; aucun champ de choix en 2b. Le guide dit que la méthode accepte une date passée seulement si l'écran l'offre. »
- Sinon écrire que le champ est attendu : les phrases du guide sur « une date d'état passée » (l. 584) décriraient un geste inexistant.

**C9 — Au lancement (registre, P-6, P-7).**
- CH-253 passe d'« à résoudre » à « accepté » (registre l. 1564) et s'étend à `docs/guide/06-risques-budget.md` (sous-section nouvelle après « Coût des ressources au budget », l. 340-387).
- L'annonce P-6 à BAO-8 n'est pas encore écrite : aucune mention de CH-253 dans `docs/chantiers/BAO-8-BUDGET-COMPLET.md`.
- La ligne BAO-24 du registre (l. 451) s'arrête à D-266 : 2a, sa relance et le lancement de 2b n'y sont pas.

**Décisions de la coordination** *(Orchestrateur, moment A, D-274.)*
- C8 : date d'état = celle du jour, écrite dans la section d'après `asOf` ; aucun champ de choix en 2b ; le guide ne décrit que ce que
  l'écran offre.
- La section 2b, son recalage et ces corrections priment sur les textes plus anciens de la fiche (l. 50, 74, 199-200, 214).
- C9 fait par la coordination : CH-253 accepté et étendu au guide 06 ; annonce P-6 écrite à BAO-8 ; ligne BAO-24 du registre complétée.
- Copie d'écran de la section, prise par l'e2e sur le cas « 4 j passés sur 4 prévus », gardée au journal : la coordination s'en sert pour
  poser au propriétaire 2a-R1-D3 et les questions 1 à 3 de la fiche.

## Demandes au coordinateur

**Étape 2a (2026-11-30)**

- **2a-D1 — ligne proposée pour le § 8 de `docs/CONTRACTS.md`** (non écrite par la session) : « 2026-11-30 — `finance.ts` (BAO-24 étape 2a,
  CH-252, D-274) : méthode `finance.earnedValue` (`projectId`, `asOf` facultatif `AAAA-MM-JJ`) → `EarnedValueSummary` (types du commit
  C1, inchangés) ; lecture seule, agrégats seuls ; `explanations` porte aussi des notes de clé `note.progress`, `note.unrated`,
  `note.lines` ; hors `shown` et à `no_right` : `currency` vide, `periodKind` `month`, `calendarDays` faux (valeurs fixes). »
- **2a-D2 — sonde dans `tests/integration/acces-fuites-balayage-complet.test.ts`** (fichier d'un autre) : une sonde pour
  `finance.earnedValue` (compte limité à un type → `partial_read` sans chiffre ; compte sans les taux → `no_right` sans chiffre). L'essai
  passe aujourd'hui sans elle ; les mêmes cas sont prouvés dans `tests/integration/bao24-valeur-acquise.test.ts`.
- **2a-D3 — relecture de la place dans la grille fine** (procédure G1a-D1, CH-275) : `finance.earnedValue` est posée sur `'budget:view'`
  (`src/core/access/domains.ts` et instantané de `tests/unit/equipe-droits-g1a-compilation.test.ts`) ; EQUIPE-DROITS relit avant G1b.
- **2a-D4 — pour 2b (écran et guide)** : montrer les notes `note.*` de `explanations` sous la règle de calcul ; écrire au guide : avancement,
  charge et taux d'aujourd'hui ; date d'état par défaut en jour UTC ; réalisé valorisé = somme des jours de la source (écart au centime
  possible avec un total arrondi ailleurs) ; une ligne du budget n'a qu'une date.
- **2a-D5 — à BAO-4, si le besoin est confirmé** : la source S1 ne rend que les jours jusqu'à la date d'état ; le réalisé valorisé d'un
  élément écarté daté **après** la date d'état n'est donc pas dit « daté après le …, non compté » par la méthode (le calcul pur sait le
  dire). Il faudrait que la source rende à part le montant daté après `until`. Sans cela : limite écrite, aucun chiffre faux.

**Étape 2a, relance 1 (2026-11-30)**

- **2a-R1-D1 — lecture de la correction 4 à confirmer** : « le contrôle s'ajoute à `wholeProjectReadable` » est lu « en plus d'elle » : une
  aide voisine `earnedValueReadsDecided` (`src/core/finance/earned-value.ts`), appelée juste après elle et avant `resourcesReadable`.
  Raison : posé **dans** `wholeProjectReadable`, le contrôle rougit `tests/unit/bao24-contrat.test.ts` (l. 20-21 : seule `items.list`
  entière → vrai), fichier que la correction 5 ne nomme pas ; et l'attendu 3 dit « `wholeProjectReadable` laissée telle quelle ». Le
  comportement de la méthode est le même. Si la coordination veut le contrôle dans la fonction, il faut ouvrir ce fichier d'essai.
- **2a-R1-D2 — « les quatre droits »** : lus comme `items.list` (déjà contrôlé) plus `finance.config`, `finance.budget`, `projects.get`.
  `resources.project` manquant rend toujours `no_right` (par `resourcesReadable`, essai de l'étape 2a inchangé), pas `partial_read` comme
  le dit l'attendu 2 ; dans les deux cas : aucun chiffre, aucun autre appel, aucun refus inscrit. À confirmer.
- **2a-R1-D3 — égalité (correction 1)** : 4 j passés sur 4 prévus, non terminée, reste seulement calculé → 100 % (4 ÷ 4), règle lue
  littéralement ; une telle tâche compte donc toute sa valeur sans être terminée. Règle métier à confirmer par qui de droit.
- **2a-R1-D4 — aide commune « décision entière »** (pour plus tard, attendu 3) : `wholeProjectReadable`, `earnedValueReadsDecided`,
  `resourcesReadable` et `ratesReadable` répètent le même contrôle (`always` ou `granted` dans l'aperçu) ; une aide commune dans le noyau
  les remplacerait (`budget-outlook.ts` est à BAO-8).
- **2a-R1-D5 — pour 2b (écran et guide)** : dire le plafond au guide avec l'exemple du propriétaire (4 j prévus, 5 j passés → 80 %,
  1 600 € ; « si Paul réestime lui-même son reste à faire, c'est son chiffre qui compte ») ; la phrase est déjà dans l'explication de la VA.

**Étape 2b (2026-11-30)**

- **2b-D1 — chiffres gardés pendant une relecture (à confirmer)** : la correction C4 nomme trois cas sans chiffre (`error` posé, lecture
  abstenue, droit relu différent de `'yes'`) ; j'y ai ajouté « données d'un autre projet ». **Pendant** une relecture en cours, les chiffres de
  la lecture précédente restent à l'écran jusqu'à la réponse (lecture littérale de C4 ; les masquer ferait clignoter la section à chaque
  écriture de l'espace). Si la coordination veut les masquer dès qu'une relecture part, c'est une ligne dans `decide`.
- **2b-D2 — phrase d'une relecture en échec** : écrite à l'écran (`EARNED_VALUE_FAILED`, « Valeur acquise non lue : sa lecture a échoué.
  Rouvrez l’onglet Budget pour la relire. »), parce que la phrase `unavailable` du serveur dit « ni un droit manquant », ce que l'écran ne
  sait pas quand l'appel lui-même échoue. Elle n'est montrée que si la lecture précédente avait le droit ; sinon rien. À confirmer, ou à
  porter dans `EARNED_VALUE_TEXT` (noyau) si la coordination préfère une seule liste de phrases.
- **2b-D3 — copies d'écran gardées dans le dépôt** : `test-results/` est ignoré par git ; les deux copies utiles à la question du
  propriétaire sont donc copiées dans `tests/fixtures/bao24/captures/` (chemin attribué). À retirer après la question si la coordination
  ne veut pas d'images dans les fixtures.
- **2b-D4 — garde des mots de BAO-8** : `tests/unit/bao8-mots-outil.test.ts` (fichier de BAO-8) ne balaie toujours pas
  `EarnedValue*.tsx` ; la même règle est appliquée par `tests/unit-web/bao24-valeur-acquise-ecran.test.ts` (expression recopiée dans
  l'essai, faute d'export). Une aide d'essai commune éviterait les deux copies.
- **2b-D5 — contrastes du thème sombre** : `tests/e2e/ui-sombre-contrastes.spec.ts` est rejoué vert, mais je n'ai pas vérifié qu'il
  ouvre l'onglet Budget d'un projet qui a une valeur acquise ; la feuille nouvelle n'emploie que des variables (`--text-2`) et des
  classes existantes. Un écran de plus dans ce relevé serait une demande à son titulaire.
- **2b-D6 — dernière phrase de la sous-section du guide** (« Livré sur la branche du chantier… ») : à remplacer par la coordination à
  l'intégration (date de la vérification sur le produit assemblé).
- **Réponses de la coordination (2026-12-01, D-274)** : 2b-D3 accordée : les deux copies restent dans `tests/fixtures/bao24/captures/` ; celle du cas « 4 j sur 4 » sera remplacée par la copie recalée de la relance 2 ; aucune autre image dans les fixtures sans demande. 2b-D4 accordée pour plus tard : une aide d'essai commune (expression des mots de BAO-8 exportée) à la prochaine reprise de BAO-8 ; d'ici là, la copie dans `bao24-valeur-acquise-ecran` est une limite écrite (CH-12, essais seulement). 2b-D5 : limite écrite, aucune demande au titulaire du relevé sombre (la section n'emploie que des variables et des classes existantes). 2b-D6 : la coordination remplace la phrase du guide à l'intégration de la relance 2, avec la date de la vérification complète. 2a-D1 : ligne écrite au § 8 de `docs/CONTRACTS.md`. *(Orchestrateur, D-274.)*

- **2a-R3-D1 — copie d'écran du cas « 5 j sur 4 »** : `tests/fixtures/bao24/captures/bao24-02-valeur-acquise-5j-sur-4.png` montre
  encore l'ancienne phrase de règle (chiffres inchangés : 80 %, 1 600 €). La consigne de la relance 3 ne vise que `bao24-01` et 2b-D3
  interdit toute autre image sans demande : la remplacer aussi par la copie recalée (`test-results/screens/`, rejeu e2e) ? *(Session
  BAO-24 étape 2a relance 3.)*
- **2a-R3-D2 — tâche au reste calculé sans prévu (noyau seul)** : l'Attendu 1 borne toute entrée `computed` non terminée, prévu connu
  ou non ; l'essai « prévu absent, nul » passe donc de 100 % (2 000) à 90 % (1 800). Par le serveur, ce cas n'arrive pas (sans prévu
  ni réestimation, la source est `none`). À confirmer, ou préciser qu'un `computed` sans prévu garde la règle d'avant. *(Session
  BAO-24 étape 2a relance 3.)*

## Questions au propriétaire

> **D-274 (2026-11-30)** : question 6 répondue (D-274, réponse 18 : « 80 %, pas finie ») — appliquée à la relance 1 de l'étape 2a.

> **D-264 (2026-11-20)** : Questions 4 et 5 répondues (D-264) ; question 6 répondue (D-265) — voir la section « Relance D-264 (moment A du 2026-11-20) ».

1. **[Close : D-274, réponse 20, 2026-11-30]** **Comment mesurer l'avancement d'une tâche ?** Proposition appliquée en attendant : temps passé ÷ (temps passé + reste
   à faire) quand le reste à faire est saisi (BAO-4) ; sinon 0 % ou 100 % selon que la tâche est terminée. Autres choix :
   50 % dès qu'elle est commencée, ou un pourcentage saisi à la main.
2. **[Close : D-274, réponse 21, 2026-11-30]** **Les lignes budgétaires (achats) entrent-elles dans la valeur acquise ?** Proposition appliquée : oui, comme des coûts
   directs (prévu à leur date, réalisé à leur date, acquis quand la ligne est terminée). Autre choix : seulement le travail
   des personnes.
3. **[Close : D-274, réponse 22, 2026-11-30]** **Montrer une projection du coût final (budget ÷ CPI) ?** Proposition appliquée : oui, nommée « projection par la
   valeur acquise », avec sa formule, à côté de l'atterrissage de BAO-8 et sans le remplacer. Autre choix : ne pas la
   montrer, pour éviter deux montants de fin.
4. **Tâche terminée avec un reste à faire encore saisi : 100 % ou le ratio ?** (précision de la question 1, relevée à l'étape 1)
   Proposition appliquée : la catégorie « terminé » prime, avancement 100 %. Autre choix : le ratio temps passé ÷ (passé + reste),
   lu littéralement dans la règle de la fiche.
5. **Un élément écarté (annulé, sans date, sans coût, sans avancement) garde-t-il son réalisé dans le coût réel ?** Proposition
   appliquée : non, il sort de tous les chiffres (VP, VA, CR, budget) pour que CPI et SPI comparent les mêmes éléments ; son réalisé
   est rendu à part (« réalisé non compté : … »). Autre choix : compter tout le réalisé daté dans le CR, au risque d'un CPI faussé.

6. **[Close : D-274, réponse 18 et 19, 2026-11-30]** **Tâche qui a consommé tout son prévu sans être terminée : 100 % ou pas ?** (relevée à l'étape 2a, 2026-11-30) Exemple : la tâche
   « Recette » de Paul est prévue 4 jours. L'équipe y a déjà passé 5 jours, elle n'est pas terminée, et personne n'a réestimé le reste à
   faire. L'onglet « Temps » calcule alors un reste de 0 jour ; la valeur acquise lit ce reste et compte la tâche à 100 % (5 ÷ (5 + 0)),
   soit toute sa valeur (2 000 € sur 2 000 €), alors que Paul n'a pas fini. Appliqué en attendant : ce calcul (le reste à faire de l'onglet
   « Temps », tel quel — décision de la coordination, correction 1). Recommandation : garder ce calcul, parce que le dépassement se voit
   déjà dans le coût réel (CPI sous 1) et qu'il suffit à Paul de réestimer son reste pour corriger. Autre choix : tant que la tâche n'est
   pas terminée et que le reste n'a pas été réestimé à la main, ne compter que le prévu consommé au plus à 4 ÷ 5 = 80 %.

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
- 2026-11-20 — **étape 1 livrée (calcul pur)**, session BAO-24 étape 1, vague D-262 (aucun préalable pour cette étape).
  - **UC servis** : UC-18 (calculs et champs appliqués visibles et cohérents : chaque chiffre a son explication écrite). UC-15 : aucun.
  - **Vérification préalable** : `git grep -i -E 'valeur acquise|earned|\bCPI\b|\bSPI\b'` sur les 514 branches distantes
    (`src`, `tests`) : aucune occurrence hors du commentaire de `src/core/resources/cost.ts` (qui annonce BAO-24).
  - **Fichiers** : `src/core/finance/earned-value.ts` (nouveau) ; `tests/unit/bao24-valeur-acquise.test.ts` (nouveau) ;
    ajout partagé annoncé : `src/core/finance/index.ts`, une ligne `export * from './earned-value';` ; cette fiche.
    Aucun passage borné employé (contrat, catalogue, `check-boundaries.mjs`, `BudgetTab.tsx` : étape 2).
  - **Forme** : `computeEarnedValue(input)` ; entrées neutres : `asOf`, `periodKind` (`week` / `month`), `calendar`
    (`WorkCalendar` ou `null` = jours du calendrier), tâches (`cost`, `shares` déjà répartis par période — par `distributeLoad`
    chez l'appelant, aucune seconde répartition —, bornes `start` / `end` et calendrier facultatifs, `done`, `spent`,
    `remaining`, `actuals` datés, `cancelled`), lignes (`planned`, `actual`, `date`, `done`, `cancelled`). Sorties : VP, VA, CR,
    écarts, CPI, SPI (`null` = non calculable), budget à l'achèvement, projection, séries par période (prévu et cumul, réalisé et
    cumul jusqu'à la date d'état, VA cumulée à la période de la date d'état), éléments écartés par raison (nombre et réalisé non
    compté, aucun identifiant), une explication écrite par chiffre ; aide `formatIndex` (« 0,81 »). Types définis dans le fichier
    du noyau (le contrat `finance.ts` attend l'étape 2).
  - **Essais rouges d'abord** : `npx vitest run tests/unit/bao24-valeur-acquise.test.ts` avant le code : `Tests 23 failed (23)`.
  - **Verts** : même commande : `Tests 24 passed (24)` (cas chiffré de la fiche au 31/03 et au 16/03 écrits à la main : VP 4 032,26,
    CR 4 000, CPI 0,88, SPI 0,87, projection 6 857,14 ; en avance, en retard, dépassement, terminée, non commencée, avant le début,
    après la fin, sans coût réel, période vide, ligne datée après la date d'état, éléments écartés, jours de travail, semaines).
  - **Mutations tuées** (fichier restauré ensuite, `cmp` identique) : prorata de la période en cours retiré (6 rouges) ;
    projection sur le CPI arrondi (3) ; « terminé » ne prime plus (10) ; SPI à diviseur nul rendu 0 (2) ; réalisé d'une ligne
    compté après la date d'état, au total (1) et dans la série (1) — cette dernière survivait d'abord, essai ajouté ; bornes de la
    tâche ignorées (1).
  - **Contrôles** : `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
    `npx vitest run` sur `bao24-valeur-acquise`, `finance`, `bao8-prevision`, `onglets-projet-garde` et les essais `bao4-*` /
    `bao5-*` du dossier `tests/unit` : `Test Files 8 passed (8)`, `Tests 125 passed (125)` ;
    `node scripts/controle/check-overlaps.mjs --statique` : « Verdict : aucun chevauchement trouvé ». Aucun e2e (aucun écran).
  - **Limites** : la VA cumulée n'est connue qu'à la période de la date d'état (l'avancement passé n'est pas gardé : les périodes
    passées rendent `null`) ; sans bornes de tâche, la période en cours est comptée au prorata de ses jours (règle de la fiche) ; une
    ligne n'a qu'une date (paiement à une autre date non vu, BAO-10) ; une date d'état invalide lève une `RangeError` (l'étape 2
    validera le paramètre avant l'appel) ; si la date d'état est à plus de 1 000 périodes des données, les séries ne s'étendent
    pas jusqu'à elle ; une tâche à plusieurs personnes aux calendriers différents se passe en plusieurs entrées (une par part),
    comptées comme autant d'éléments dans les écartés.
  - **Demandes** : aucune. **Questions** : 4 et 5 ajoutées (propositions appliquées, réversibles).
  - Guide : non attribué à l'étape 1 (sous-section « Valeur acquise » à l'étape 2).
- 2026-11-20 — **Relance D-264 préparée** par la coordination (moment A, procédure CTRL-5) : section « Relance D-264 (moment A du 2026-11-20) » ajoutée ; rien n'est construit ; registre et README à mettre à jour au lancement (P-7).
- 2026-11-20 — **Relance D-264 livrée (calcul pur du noyau)**, session BAO-24 relance D-264/D-265, partie de `claude/scr-integration` (a992ee74).
  - **UC servis** : UC-18 (calculs visibles et cohérents) ; aucun UC clos. Étape 2 (écran) non commencée : elle attend BAO-8.
  - **Règle appliquée** (D-264, questions 4 et 5 ; D-265, question 6) : le réalisé **daté jusqu'à la date d'état incluse** d'un
    élément écarté (tâche annulée, sans coût, sans date, sans avancement ; ligne annulée) entre dans le CR et dans les séries
    (réalisé de sa période et cumul) ; l'élément reste hors de la VP, de la VA et du BAC. Un réalisé sans date (de tout élément)
    reste hors du CR, dit à part (« réalisé sans date, non compté : X »), aucun refus à la saisie ; un réalisé d'élément écarté daté
    après la date d'état : « réalisé daté après le JJ/MM/AAAA, non compté : X ». « 100 % si terminée » : déjà appliqué
    (`progressOf`), aucun code de plus.
  - **Fichiers** : `src/core/finance/earned-value.ts` (en-tête ; `EarnedValueExclusion.actualAmount` remplacé par
    `countedActual` et `uncountedActual` ; `exclude(...)` répartit le réalisé d'un élément écarté en compté / sans date / daté
    après ; liste `excludedActuals` ajoutée au CR, aux jours et au réalisé par période des séries ; textes des écartés,
    explication du CR « dont X de réalisé d'éléments écartés de la valeur acquise (annulés, sans coût, sans date, sans
    avancement) ; un réalisé sans date n'est pas compté », phrase du CPI « Le coût réel compte aussi l'argent dépensé sur des
    éléments écartés de la valeur acquise. » quand ce réalisé n'est pas nul ; aide `actualSum` retirée, devenue inutile) ;
    `tests/unit/bao24-valeur-acquise.test.ts` (essai des éléments écartés réécrit et renommé « … : hors de VP, VA et BAC ; réalisé
    daté compté au coût réel » : CR 3 720 et montants compté / non compté par raison ; essai du réalisé sans date d'une tâche
    comptée : `uncountedActual: 90` et son texte ; bloc « relance D-264 » : 6 essais) ; cette fiche. VP, VA, BAC, prorata,
    arrondis, `progressOf` inchangés. Aucun fichier partagé, contrat, guide, catalogue ni écran touché.
  - **Essais rouges d'abord** : `npx vitest run tests/unit/bao24-valeur-acquise.test.ts` avant le code : `Tests 8 failed | 22 passed (30)`
    (l'essai réécrit, celui du réalisé sans date d'une tâche comptée et les 6 nouveaux).
  - **Verts** : même commande : `Tests 30 passed (30)`. Valeurs écrites à la main : cas de la question (T3 annulée, coût 1 000,
    500 datés du 10/02, date d'état 31/03) : VP 5 000, VA 3 500, CR 4 800, écart de coût −1 300, CPI 0,73, SPI 0,70, BAC 6 000,
    projection 8 228,57, texte « 1 tâche annulée : hors de la valeur acquise ; réalisé compté au coût réel : 500. » ; même T3 datée
    du 05/04 : CR 4 300, « daté après le 31/03/2026, non compté » ; T3 sans date : CR 4 300, « réalisé sans date, non compté » ;
    ligne annulée datée du 10/01 : CR 4 600, VP, VA, BAC inchangées (et datée du 10/04 : CR 4 300, non compté 300) ; séries :
    février 2 000, cumul de mars 4 800 = CR, prévu inchangé ; réalisé écarté de décembre 2025 hors des périodes comptées : la
    série s'étend jusqu'à lui.
  - **Mutations tuées** (fichier restauré ensuite, `cmp` identique) : réalisé écarté non compté au CR (5 rouges) ; réalisé écarté
    compté après la date d'état (2) ; réalisé écarté compté dans la VP et le BAC (3) ; série sans ce réalisé (3) ; réalisé sans
    date compté au CR (3) ; série non étendue jusqu'au réalisé écarté (1).
  - **Contrôles** : `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
    `npx vitest run` sur `bao24-valeur-acquise`, `finance`, `bao8-prevision`, `onglets-projet-garde` et les essais `bao4-*` /
    `bao5-*` du dossier `tests/unit` : `Test Files 10 passed (10)`, `Tests 147 passed (147)` ;
    `node scripts/controle/check-overlaps.mjs --statique` : « Verdict : aucun chevauchement trouvé ». Aucun e2e ni essai
    d'intégration (aucun écran, aucun service : sans objet selon la relance). Gardes statiques `t4`/`t5`/`f1a`/`f3-ecrans` non
    lancées : aucun fichier nouveau qui lit ou écrit.
  - **Limites** : les montants des textes suivent `formatAmount` (« 500 », pas « 500,00 » comme l'exemple de la fiche) ; le
    réalisé d'une tâche **comptée** daté après la date d'état reste hors du CR sans être dit (règle de l'étape 1 inchangée) ; le
    contrat `src/core/contracts/api/finance.ts` n'est pas ouvert : `countedActual` / `uncountedActual` sont une forme du noyau,
    reprise à l'étape 2 ; les lignes « réalisé compté » dépendent de la date de la ligne (une seule date par ligne, limite de
    l'étape 1) ; aucune méthode fournie n'a de date sur ses lignes de budget (constat de D-265) : leur réalisé reste donc
    « sans date, non compté » tant qu'elles n'en ont pas.
  - **Demandes** : aucune. **Questions** : aucune nouvelle (4, 5 et 6 répondues).
  - Guide : non attribué à cette relance (sous-section « Valeur acquise » à l'étape 2).
- 2026-11-20 — **Relance 2 (constats de la relecture de `c148325a`)**, session BAO-24, depuis `claude/bao-24-valeur-acquise`. Aucune règle nouvelle ; l'étape 2 (écran) n'est pas commencée (attend BAO-8).
  - **m1** (essai) : réalisé d'une tâche annulée daté le 31/03 avec date d'état 31/03 compté (CR 4 800), et daté le 01/04 non compté (4 300). **m2** (essai) : réalisé daté d'une tâche « sans coût » (CR 4 500, 60 daté après non compté) et « sans avancement » (CR 4 450). Fichier : `tests/unit/bao24-valeur-acquise.test.ts`.
  - **Mutations tuées** (chacune rouge « 1 failed | 31 passed », source restaurée ensuite) : `>` → `>=` sur la date d'état ; `exclude('task','noCost', [])` ; `exclude('task','noProgress', [])`. Les numéros de ligne cités par la relecture ont bougé ; les sites sont ceux de `earned-value.ts`.
  - **m3** : texte d'un réalisé sans date d'une tâche comptée : « 1 réalisé d'une tâche comptée : réalisé sans date, non compté : 90. » (une phrase, plus de « hors de la valeur acquise » faux pour une tâche comptée) ; l'essai l'attend en égalité exacte. **m5** : l'explication du CR dit « sans dates de planning » (éléments) et « réalisé sans date ». **m6** : l'en-tête du fichier précise qu'un réalisé daté après la date d'état d'une tâche comptée n'est pas dit.
  - **Contrôles** : `npm run typecheck` sortie 0 ; `npm run lint:boundaries` conformes ; `npx vitest run` sur `bao24-valeur-acquise`, `finance`, `onglets-projet-garde` : 3 fichiers, 63 essais verts. Les essais m1/m2 n'ont pas été vus rouges avant le correctif : le code était déjà juste, la preuve de leur force est la mutation. `npm ci --ignore-scripts` lancé pour disposer de vitest (lockfile inchangé). Pas d'e2e.
  - **Demandes / questions** : aucune.
- 2026-11-20 — **Relance 3 : constats m1 à m6 de la contre-relecture de `2bd7ec32` traités** (calcul pur du noyau ; aucune règle de calcul changée : VP, VA, CR, BAC, indices, séries identiques). Étape 2 (écran) non commencée : elle attend BAO-8.
  - **Fichiers** : `src/core/finance/earned-value.ts` ; `tests/unit/bao24-valeur-acquise.test.ts` ; cette fiche. Aucun fichier partagé, contrat, guide ni écran touché.
  - **m1** (texte vide) : le libellé d'un réalisé d'une tâche comptée redit « sans date » (« réalisé sans date d'une tâche comptée »). Forme choisie quand il n'y a pas de montant à dire (0 €, ou +50 puis −50) : **la phrase reste, avec « montant net nul, non compté »** (on voit qu'un réalisé sans date existe, plutôt que de ne rien écrire). Avec un montant : « 1 réalisé sans date d'une tâche comptée : 90, non compté. » (la répétition « réalisé sans date, non compté » est retirée pour cette ligne ; la ligne d'un élément écarté garde « réalisé sans date, non compté : X »). Le décompte est celui des réalisés : +50 puis −50 donne « 2 réalisés … ».
  - **m2** : pluriel « réalisés sans date de tâches comptées » (le nombre compte des réalisés, pas des tâches). Essai ajouté (2 tâches, 90 + 10 = 100).
  - **m3** : un seul mot, « sans date », pour la tâche et pour l'explication du CR (« sans dates de planning » retiré). Essai ajouté.
  - **m4** : `veille` renommée `lendemain` (elle contient le 01/04).
  - **m5** : essai ajouté qui fige le comportement actuel : un montant négatif (avoir, correction) daté sur un élément écarté (tâche annulée, −50 le 20/01) entre dans le CR et le fait baisser, 3 300 → 3 250, aussi dans le cumul de la période en cours. Comportement figé, non jugé : c'est une règle métier à confirmer si le propriétaire l'entend autrement.
  - **m6** : commentaire d'en-tête recoupé (plus de ligne de 164 caractères) : « Il est dit à part pour un élément écarté, et pour une tâche comptée s'il est sans date ; un réalisé daté après la date d'état d'une tâche comptée n'est pas dit. »
  - **Essais rouges d'abord** : `npx vitest run tests/unit/bao24-valeur-acquise.test.ts` avant la correction : `Tests 3 failed | 33 passed (36)` (m1 : reçu « 1 réalisé d'une tâche comptée : . » ; m2 ; m3). m4 est un renommage ; m5 passe déjà (comportement existant) : sa preuve est la mutation A11.
  - **Verts** : même commande : `Test Files 1 passed`, `Tests 36 passed (36)`.
  - **Mutations tuées** (fichier restauré ensuite, `cmp` identique) : A11 `a.amount <= 0` au lieu de `=== 0` (2 rouges : m1 et m5) ; « montant net nul » retiré (1) ; « sans date » retiré du libellé (2) ; singulier gardé au pluriel (2) ; « sans dates de planning » remis (1).
  - **Contrôles** : `npm run typecheck` : aucune erreur ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ; `npx vitest run` sur `bao24-valeur-acquise` et `onglets-projet-garde` : `Test Files 2 passed (2)`, `Tests 45 passed (45)`. Les autres essais `finance`, `bao4-*`, `bao5-*` et `check-overlaps` non relancés (seuls des textes de ce fichier ont changé). Aucun e2e (aucun écran).
  - **Limites** : le comportement d'un montant négatif est figé tel quel (m5) ; le décompte d'un réalisé sans date d'une tâche comptée reste un nombre de réalisés, non de tâches ; `npm ci --ignore-scripts` lancé dans ce conteneur (aucune dépendance modifiée).
  - **Demandes** : aucune. **Questions** : aucune nouvelle.
- 2026-11-24 — **annonce P-6 (D-271, réponse 11, moment A, ORCH)** : passage borné **CH-230** de BAO-8 (sous-étape 4a, relance 1, partie
  « Mots de l'outil ») sur `src/core/finance/earned-value.ts`, les mots seulement. Règle du propriétaire : « payé » seulement pour ce qu'on
  paie (les lignes du budget) ; le coût de la masse salariale (temps passés × taux) n'est jamais dit « payé » et garde « réalisé
  valorisé ». Donc : l. 205, 210, 215, 220 (clé `actual`, réalisé valorisé d'une tâche) : « réalisé valorisé annulé », « réalisé valorisé
  sans montant », « réalisé valorisé sans date d’une tâche comptée », « réalisé valorisé sans avancement » ; l. 429-438 : le mot des
  trois textes d'un élément écarté suit `e.kind` (`line` : « payé » ; `task` et `actual` : « réalisé valorisé ») ; l. 467-471 : « plus le
  payé des lignes budgétaires datées jusqu’à cette date », « de réalisé valorisé ou de payé d’éléments écartés », « un réalisé valorisé
  ou un payé sans date n’est pas compté ». Ni calcul, ni clé, ni type, ni commentaire. Votre essai `tests/unit/bao24-valeur-acquise.test.ts`
  l. 309, 316, 321, 329, 400, 402, 410 et 419 rougira pour cette raison voulue : il n'est pas modifié par BAO-8 (demande au
  coordinateur). Détail : point 11 (c) et (d) de la section « Étape 4a, relance 1 » de la fiche BAO-8. *(Orchestrateur, moment A, D-271.)*
- 2026-11-24 — **précision sur l'annonce P-6 de CH-230 (D-271, contre-relecture du moment A, ORCH)** : la règle citée plus haut
  (« payé » pour les lignes, « réalisé valorisé » pour les tâches, mot de chaque élément écarté selon sa sorte) est une lecture de la
  coordination de la réponse 11, dite au propriétaire (D-271), pas une règle confirmée. Rien d'autre ne change. *(Orchestrateur, moment A, D-271.)*

2026-11-25 — **Annonce d'ORCH (P-6) : attentes d'un essai de ce chantier alignées par la coordination à l'intégration** (D-271, réponses 9 à 11 ; demande BAO-8-D21) : `tests/unit/bao24-valeur-acquise.test.ts` (l. 309, 316, 321, 329, 400, 402, 410, 419) ; « réalisé valorisé » pour une tâche et « réalisé valorisé ou payé » pour les sommes mêlées (passage CH-230 de BAO-8, lecture de la coordination de la réponse 11). Seules ces attentes changent (mots), aucun calcul ni aucun autre essai. *(Orchestrateur, D-271.)*

### 2026-11-27 — annonce de la coordination (P-6, D-274, budget)

- **Commit C1** : les types de la réponse de `finance.earnedValue` (`EarnedValueSummary` et voisins) sont posés au contrat de BAO-8 ; la
  méthode elle-même vient avec CH-252 au lancement de votre étape 2a. *(Orchestrateur, moment A, D-274.)*
- **Ordre** : 2a après la source S1 de BAO-4 (fiche BAO-4, « Source S1 du réalisé valorisé ») ; 2b après 4c-2 et 2a (CH-253). *(Orchestrateur, moment A, D-274.)*

### 2026-11-30 — étape 2a livrée sur la branche (partie serveur), session BAO-24 étape 2a, niveau 3

Branche `claude/bao-24-valeur-acquise-2a`, partie de `claude/orch-sauvegarde` `9bdc6df68`. **À intégrer et à vérifier sur le produit assemblé
par l'orchestrateur** ; l'écran (2b) n'est pas commencé.

- **UC servis** : UC-18 (calculs visibles et cohérents ; chaque chiffre garde son explication écrite). Aucun UC clos. UC-15 : aucun.
- **Vérifications du début** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-24` : « Verdict : aucun chevauchement
  trouvé ». Relance 1 de G1a présente : `tests/unit/equipe-droits-g1a-compilation.test.ts` ne fige plus `catalogue: 675` ni `classees: 396`
  (recherche vide ; les totaux sont calculés, l. 222-265). Numéros relevés : `finance.setCapacity` l. 588 (`financeParams`) et l. 634
  (`FinanceResults`) ; gestionnaire l. 55 ; `// --- fin BAO-8` l. 478 ; entrée modèle de `check-boundaries.mjs` l. 46 — inchangés.
  **Deux numéros ont bougé** : `'budget:view'` est l. 172 de `domains.ts` (la fiche dit l. 154) et l. 112 de l'instantané (la fiche dit l. 99).
- **Fichiers du chantier** : `src/backend/modules/finance/earned-value.ts` (nouveau, le service) ; `src/core/finance/earned-value.ts`
  (ajouts en fin de fichier, calcul inchangé : `wholeProjectReadable`, `EARNED_VALUE_TEXT`, `earnedValueHidden`, `earnedValueShown`,
  `earnedValueUnratedText`) ; `tests/integration/bao24-valeur-acquise.test.ts` (nouveau, 20 essais) ; `tests/unit/bao24-contrat.test.ts`
  (nouveau, 9 essais) ; cette fiche.
- **Passages bornés employés (CH-252, CH-275), rien d'autre dans ces fichiers** : `src/core/contracts/api/finance.ts` (l'entrée
  `'finance.earnedValue'` de `financeParams` et celle de `FinanceResults`, texte de la fiche) ; `src/backend/modules/finance/index.ts` (un
  import, une ligne de gestionnaire) ; `src/core/access/catalog.ts` (bloc `// --- BAO-24` … `// --- fin BAO-24`, une ligne, entre BAO-8 et
  BAO-10) ; `scripts/check-boundaries.mjs` (une entrée et son commentaire, après la l. 46) ; `src/core/access/domains.ts` (une méthode
  ajoutée à `'budget:view'`, ordre alphabétique) ; `tests/unit/equipe-droits-g1a-compilation.test.ts` (la même dans l'instantané).
  Non touchés : `access/service.ts`, fichiers de BAO-4 et de BAO-5, `BudgetTab.tsx`, guide, registre, STATUS, DECISIONS, `docs/CONTRACTS.md`, `.github/`.
- **Ce que fait la méthode** (ordre des corrections 3 et 5) : contrôle du seul paramètre `asOf` (date impossible : `VALIDATION`) ; (1)
  `access.myPermissions({ projectId })` → `partial_read` si `items.list` n'est ni `always` ni `granted` ; (2) `resourcesReadable` de cette
  réponse puis `ratesReadable(access.myPermissions())` sans projet → `no_right` ; (3) aperçu qui lève → `unavailable` ; (4) `finance.config`
  → `not_configured` si le budget ou la charge manque ; (5) `projects.get` (méthode), `items.list`, `finance.budget`, `resources.project`
  (`rateAccess: false` → `no_right`), `timesheets.summary` (seuls `itemId`, `actual`, `remaining`), source S1 (`until` = date d'état,
  `reads` = éléments d'`items.list` ; `null` → `unavailable`), `readCalendars(db, { projectId })` (échec → jours du calendrier). Calcul :
  `computeEarnedValue` ; répartition par `distributeLoad`, dates par `workloadDateKeys`, jours par `workloadDaysResolver`. Aides réemployées,
  aucune recopiée (CH-12). Aucun texte d'erreur rendu ni journalisé.
- **Essais rouges d'abord** (avant le code) : `npx vitest run tests/unit/bao24-contrat.test.ts` : `Tests 9 failed (9)`
  (« earnedValueUnratedText is not a function »…) ; `npx vitest run tests/integration/bao24-valeur-acquise.test.ts` : `Tests 20 failed (20)`
  (« PosError: Opération inconnue : finance.earnedValue. »).
- **Verts** : mêmes commandes : `Tests 9 passed (9)` et `Tests 20 passed (20)`. Valeurs écrites à la main, par la méthode, sur le vrai
  serveur : au 31/03/2026 VP 5 000, VA 3 500, CR 4 300, écarts −800 et −1 500, CPI 0,81, SPI 0,70, budget 6 000, projection 7 371,43 ; séries
  au mois ; au 16/03/2026 (jours de travail, fériés de métropole) VP 4 026,19, CR 4 000, CPI 0,88, SPI 0,87 ; T3 annulée : CR 4 800, CPI
  0,73, projection 8 228,57, « 1 tâche annulée : hors de la valeur acquise ; réalisé valorisé compté au coût réel : 500. » ; tâche sans
  charge avec du temps : écartée, réalisé compté ; temps sans taux en partie : `counted` et note ; aucun taux : `no_rate` ; rien : `no_load` ;
  sans charge configurée : `not_configured` ; source `null`, `resources.project` qui lève, aperçu qui lève : `unavailable`. En équipe :
  Administrateur et Responsable de l'espace : chiffres ; compte limité à un type : `partial_read`, appels = `finance.earnedValue` puis
  `access.myPermissions` seulement, aucun `access.denied`, même réponse avec d'autres taux ; observateur, contributeur, valideur :
  `no_right`, deux aperçus seulement, source S1 non lue, même réponse avec d'autres taux ; Responsable limité au projet (taux « accordés »
  dans l'aperçu du projet, « partiel » sur l'espace) : `no_right` ; taux sur l'espace sans `resources.project` : `no_right` (constructible) ;
  sans les taux et sans charge : `no_right` ; `rateAccess: false` malgré l'aperçu : `no_right` ; sans la capacité : `FORBIDDEN`.
- **Deux attentes corrigées après le premier vert partiel, et pourquoi** : (a) un temps ne se saisit pas sur un élément d'un type hors de la
  charge (« aucun temps ne s'y saisit ») : l'essai de l'élément écarté porte sur une tâche sans charge ; le cas « autre type » reste couvert
  par le même code, non constructible par l'API ; (b) la source S1 ne rend pas les jours après la date d'état : l'essai attend le coût réel
  sans ce réalisé et l'absence de la mention « daté après » (demande 2a-D5).
- **Mutations, une à la fois, chacune tuée, fichier remis (`git diff --quiet` vrai)** — `tests/integration/bao24-valeur-acquise.test.ts` :
  (e1) `items.list` avant les droits : `9 failed | 11 passed` ; (e2) chiffres rendus à `no_right` : `7 failed | 13 passed` ; (e3) réalisé
  valorisé d'une tâche annulée passé comme ligne, donc dit « payé » : `1 failed | 19 passed` ; (e4) date d'état ignorée : `18 failed | 2
  passed` ; (e5) source absente rendue comme coût 0 : `1 failed | 19 passed` ; (e6) `resources.project` et source S1 lus à `no_right`,
  chiffres cachés ensuite : `7 failed | 13 passed` (par les espions) ; (e7) `ratesReadable` lu avec le projet : `1 failed | 19 passed`
  (Responsable limité au projet) ; (e8) `not_configured` décidé avant les droits : `9 failed | 11 passed`.
- **Contrôles** : `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ;
  `npx vitest run tests/unit` (suite entière) : `1 failed | 1125 passed | 2 skipped` fichiers, `1 failed | 14663 passed | 49 skipped` essais —
  le seul rouge, `tests/unit-web/ui-sombre-clair-identique.test.ts` (« la base est lisible »), venait du clone superficiel (commit
  `990da057` absent) ; après `git fetch --deepen=2000 origin claude/orch-sauvegarde`, rejoué seul : `Tests 92 passed (92)`. Intégration
  rejouée : `acces-fuites-balayage*`, `bao8-*`, `bao4-*`, `bao5-*`, `bao24-*`, `finance`, `f3b-garde-inventaire`, `capture*` : `Test Files 32
  passed`, `Tests 391 passed | 1 expected fail` ; puis `equipe-droits-g1a*`, `f1a-fabrication`, `sav-anon-inventaire`,
  `acces-fuites-executions-assistant`, `coord-d268*`, `cal-charge-serveur`, `sync-capacites-equipe`, `recovery-fields-inventory` et quatre
  unitaires : `Test Files 31 passed`, `Tests 452 passed | 1 expected fail | 1 skipped`. `node scripts/build.mjs` : « Build terminé » ;
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/finance.spec.ts tests/e2e/bao8-budget-complet.spec.ts` : `3 passed` (aucun
  e2e propre : aucun écran à cette étape). Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-24` : « Verdict : aucun
  chevauchement trouvé ».
- **Cas tranchés au plus prudent (à corriger si la coordination l'entend autrement)** : budget **ou** charge non configuré → `not_configured`
  (lecture littérale de la correction 3 ; une méthode avec la charge mais sans budget n'a donc pas de valeur acquise) ; lignes du budget
  dont la méthode ne suit pas le prévu : hors du calcul, `linesCounted` faux, note écrite ; réponses sans chiffre : `currency` vide,
  `periodKind` `month`, `calendarDays` faux, valeurs fixes pour que rien ne dépende du projet ; `resources.project` sans coût alors que le
  droit est là : `unavailable` ; `no_rate` : aucune charge ni aucun temps n'a de taux appliqué (une partie seulement : `counted` et la
  note `note.unrated`, en quantités, jamais en montant) ; projet inconnu ou illisible après les droits : `unavailable`.
- **Limites** : avancement, charge et taux d'aujourd'hui, même pour une date d'état passée (note `note.progress`) ; date d'état par défaut
  en jour UTC (entre minuit et 1 h ou 2 h à Paris, les temps du jour n'entrent pas) ; réalisé valorisé = somme des jours de la source,
  écart au centime possible ; une tâche à plusieurs personnes est répartie avec les jours de la seule personne de son champ « personne »
  (le coût par part n'est pas rendu par `resources.project`, et n'est pas recalculé : CH-12), sinon ceux de l'équipe ; la liste des
  personnes n'est pas lue : des jours notés sous une autre écriture d'une personne fusionnée ne sont pas retrouvés (jours de l'équipe) ;
  une ligne du budget n'a qu'une date, et le payé daté des factures (4c-3) n'entre pas ; le réalisé daté après la date d'état n'est pas
  dit (2a-D5) ; le repli « jours du calendrier » quand `readCalendars` lève n'a pas d'essai (non constructible sans casser la base) ;
  aucune sonde ajoutée au balayage des fuites (2a-D2).
- **Demandes** : 2a-D1 à 2a-D5 (section « Demandes au coordinateur »). **Question** : n° 6 (tâche qui a consommé tout son prévu sans être
  terminée). Guide : non attribué à 2a (2b).

### 2026-11-30 — étape 2a, relance 1 livrée sur la branche (plafond de l'avancement, R1), session BAO-24 étape 2a relance 1, niveau 3

Branche `claude/bao-24-valeur-acquise-2a-r1`. **À intégrer et à vérifier sur le produit assemblé par l'orchestrateur** ; l'écran (2b) n'est
pas commencé.

- **Mise en place** : branche créée à la tête de `claude/orch-sauvegarde`, `b03a03dba` (qui contient déjà `53067ddf2`, l'étape 2a,
  fusionnée) — et non depuis `origin/claude/bao-24-valeur-acquise-2a` puis fusion, comme l'écrit la section de la relance : consigne de
  lancement suivie, même arbre. Clone superficiel, non approfondi (aucun essai rejoué n'en a eu besoin).
- **UC servis** : UC-18 (calculs visibles et cohérents : la règle du plafond est écrite dans l'explication de la valeur acquise). Aucun UC
  clos.
- **Début** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-24` : « Verdict : aucun chevauchement trouvé » (0 bloquant).
  Numéros relevés à la tête, avant mes changements : `progressOf` l. 192-199, phrase de la VA l. 464, `wholeProjectReadable` l. 532,
  phrase `unavailable` l. 543 de `src/core/finance/earned-value.ts` ; aperçu l. 63-66, `finance.config` l. 73, lectures l. 78-85 de
  `src/backend/modules/finance/earned-value.ts` — conformes à la consigne.
- **Fichiers modifiés (ceux de la correction 5, rien d'autre)** : `src/core/finance/earned-value.ts` ;
  `src/backend/modules/finance/earned-value.ts` ; `tests/unit/bao24-valeur-acquise.test.ts` ;
  `tests/integration/bao24-valeur-acquise.test.ts` ; cette fiche (journal, demandes, question 6 marquée répondue, nom des branches l. 3).
  Non touchés : `tests/unit/bao24-contrat.test.ts`, contrat `finance.ts`, contrat des temps (`timesheets.ts`, lu seulement),
  `access/service.ts`, fichiers de BAO-4, catalogue, `domains.ts`, registre, STATUS, DECISIONS, `docs/CONTRACTS.md`, `.github/`.
- **Plafond (D-274, réponse 18 ; correction 1)** — noyau, `progressOf` (l. 203-212) : terminée → 100 % ; sinon, si
  `remainingSource === 'computed'`, `planned > 0` et `spent > planned` → `planned ÷ spent` ; sinon l'avancement d'aujourd'hui, inchangé.
  Deux champs facultatifs à `EarnedValueTaskInput` : `planned`, `remainingSource`. Le service lit en plus `planned` et `remainingSource`
  des lignes de `timesheets.summary` (jamais `byPerson`) et les passe au noyau (l. 111, 134-135). Phrase de la VA (l. 476) : « … quand le
  reste est saisi — si la tâche n'est pas terminée et que son reste est seulement calculé, au plus prévu ÷ passé ; sinon 0 % » ;
  commentaire d'en-tête complété. Phrase `unavailable` inchangée.
- **R1 (correction 4)** : aide `earnedValueReadsDecided` (noyau, l. 561, voisine de `wholeProjectReadable`, laissée telle quelle) : dans le
  même aperçu `access.myPermissions({ projectId })`, `finance.config`, `finance.budget` et `projects.get` doivent être `always` ou
  `granted` ; sinon `partial_read`, aucun chiffre, aucun autre appel, aucun refus inscrit. Appelée l. 70 du service, après
  `wholeProjectReadable`, avant `resourcesReadable`. Lectures : demandes 2a-R1-D1 et 2a-R1-D2.
- **Essais rouges d'abord (avant le code)** : `npx vitest run tests/unit/bao24-valeur-acquise.test.ts` : `Tests 2 failed | 42 passed (44)`
  (« expected 2000 to be 1600 » ; phrase du plafond absente — les six autres essais du plafond décrivent des cas sans plafond, verts avant
  le code : leur force est prouvée par les mutations) ; `npx vitest run tests/integration/bao24-valeur-acquise.test.ts` :
  `Tests 4 failed | 21 passed (25)` (plafond par l'API : reçu `[2000, 2000, 2500, 1, 0.8]` ; les trois comptes de R1 : appels reçus
  `finance.earnedValue`, `access.myPermissions` ×2, `finance.config`… au lieu de deux) ; aide de R1 : `Tests 4 failed | 44 passed (48)`
  (« earnedValueReadsDecided is not a function »).
- **Verts** : unitaires `Tests 48 passed (48)` ; intégration `Tests 26 passed (26)` ; `tests/unit/bao24-contrat.test.ts` `9 passed`, non
  modifié. Valeurs écrites à la main. Unité : « Recette » 2 000 €, 5 j passés sur 4 prévus, reste calculé 0, au 30/04/2026 : VP 2 000, VA
  1 600, CR 2 500, SPI 0,80, CPI 0,64 ; reste réestimé à 0 → 2 000 ; réestimé à 5 → 1 000 (50 %, jamais ramené à 80 %) ; terminée → 2 000
  (source `done` ou `computed`) ; 1 j passé → 500 (25 %) ; égalité 4 sur 4 → 2 000 ; `planned` absent, nul ou 0, source absente, nulle ou
  `none` → pas de plafond ; cas chiffré de la fiche inchangé avec les deux champs. **Intégration, par l'API, sur le vrai serveur** : Paul
  500 €/j, charge 4 j, 5 j saisis en mars ; `timesheets.summary` rend `[4, 5, 0, 'computed']` ; `finance.earnedValue` au 30/04/2026 :
  `[VP, VA, CR, SPI, CPI]` = `[2000, 1600, 2500, 0.8, 0.64]` ; après `timesheets.setRemaining` à 0 : `[2000, 2000, 2500, 1, 0.8]` ;
  réestimation retirée (`null`) : de nouveau `[2000, 1600, 2500, 0.8, 0.64]` ; tâche terminée : `[2000, 2000, 2500, 1, 0.8]`. R1 : compte
  aux capacités une à une complet → les chiffres du cas, aucun refus ; sans `finance.config`, sans `finance.budget`, sans `projects.get`
  (tour à tour) → `partial_read`, aucun chiffre, appels = `['finance.earnedValue', 'access.myPermissions']`, source S1 non lue, compteur
  `access.denied` inchangé, même réponse avec d'autres taux.
- **Mineur, repli « jours du calendrier »** : essai ajouté sans fichier de plus (les lectures SQL des tables `workcal_` lèvent le temps
  de l'appel) : `shown`, `calendarDays` vrai, VP au 16/03/2026 = 4 072,14 (à la main : 3 000 × 71 ÷ 82 + 2 000 × 14 ÷ 59 + 1 000), phrase
  « jours du calendrier (jours de travail non lus) », aucun texte d'erreur. Vert dès l'écriture (le code était déjà juste) : sa preuve est
  la mutation c1.
- **Attentes changées** : **aucune**. Les essais de l'étape 2a sont inchangés (ajouts seuls dans les deux fichiers d'essai ; une ligne
  d'import ajoutée). Une première forme, écartée, posait le contrôle de R1 **dans** `wholeProjectReadable` : elle rougissait
  `tests/unit/bao24-contrat.test.ts` (`1 failed | 482 passed` au rejeu), fichier non nommé par la correction 5 ; la fonction a été remise
  telle quelle (diff nul sur elle) et le contrôle porté par l'aide voisine.
- **Mutations, une à la fois, chacune tuée, fichier remis (`git diff --quiet` vrai après chacune)** — plafond : (p1) plafond retiré :
  unité `1 failed | 43 passed`, intégration `1 failed | 24 passed` ; (p2) plafond appliqué à `'reestimated'` : `1 failed | 43 passed` et
  `1 failed | 24 passed` ; (p3) plafond appliqué à une tâche terminée (source `done`) : `1 failed | 43 passed` ; (p3b) plafond placé avant
  « terminée » : `1 failed | 43 passed` ; (p4) `>=` à la place de `>` (égalité) : `1 failed | 43 passed` ; (p5) phrase du plafond
  retirée : `1 failed | 43 passed` et `1 failed | 24 passed` ; (p6) `remainingSource` non transmis au noyau : intégration
  `1 failed | 24 passed` ; (p7) `planned` non transmis : `1 failed | 24 passed`. R1, sur la forme finale : (r1) `finance.config` retirée
  du contrôle : unité `1 failed | 47 passed`, intégration `1 failed | 25 passed` ; (r2) `finance.budget` : idem ; (r3) `projects.get` :
  idem ; (r4) `finance.config` lue avant le contrôle : `12 failed | 14 passed` ; (r5) contrôle non appelé par la méthode :
  `3 failed | 23 passed` ; (r6) décision `partial` acceptée : unité `3 failed | 45 passed`. Repli : (c1) la lecture qui lève remonte :
  `1 failed | 25 passed`. **Deux mutations équivalentes, non tuées, dites** : (c2) et (c3) « calendrier gardé malgré le repli » —
  `workloadDaysResolver(null)` rend déjà un calendrier nul, les deux écritures sont identiques.
- **Contrôles** : `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ; rejeu demandé
  (une seule exécution de vitest : `bao24-*`, `bao4-*`, `acces-fuites-balayage-complet`, `access`, `capture-declarations`,
  `presets-sans-assistant`, `equipe-droits-g1a-compilation`) : `Test Files 43 passed (43)`, `Tests 487 passed (487)` ; voisins (`bao8-*`,
  `bao5-*`, `finance`, `acces-fuites-balayage*`, `f3b-garde-inventaire`, `equipe-droits-g1a*`) : `Test Files 52 passed (52)`,
  `Tests 776 passed | 1 expected fail (777)` ; `node scripts/build.mjs` : « Build terminé » ;
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/finance.spec.ts tests/e2e/bao8-budget-complet.spec.ts` : `3 passed`
  (aucun e2e propre : aucun écran à cette étape). Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-24` :
  « Verdict : aucun chevauchement trouvé ». Non rejoués : la suite unitaire entière, `tests/unit-web`, les gardes statiques (aucun fichier
  nouveau, aucune lecture ni écriture nouvelle hors des deux champs lus de `timesheets.summary`).
- **Limites** : le plafond lit le prévu et le passé **d'aujourd'hui** (note `note.progress`, inchangée) ; quand ses conditions sont
  réunies, l'avancement vaut `planned ÷ spent` quel que soit le reste rendu (avec un reste calculé, ce reste vaut toujours 0 : aucun écart
  possible par `timesheets.summary`) ; la mutation (p4) n'est tuée que par une entrée du noyau que `timesheets.summary` ne produit pas (4 j
  passés, 4 prévus, reste 1 dit « calculé ») : avec des données cohérentes, `>` et `>=` rendent le même 100 % ; le prévu de
  `timesheets.summary` est la charge de l'élément, toutes personnes confondues, comme le passé ; les temps saisis dans une autre unité
  n'entrent pas dans le passé (donc pas dans le plafond) ; `resources.project` manquant reste `no_right` (2a-R1-D2) ; limites de l'étape
  2a inchangées par ailleurs.
- **Cas tranchés, à corriger si la coordination l'entend autrement** : 2a-R1-D1 (aide voisine plutôt que contrôle dans
  `wholeProjectReadable`), 2a-R1-D2 (trois lectures ajoutées), 2a-R1-D3 (égalité → 100 %, lecture littérale).
- **Demandes** : 2a-R1-D1 à 2a-R1-D5. **Questions au propriétaire** : aucune nouvelle (n° 6 répondue). Aucune ligne proposée pour
  `docs/CONTRACTS.md` : le contrat ne change pas (types et méthode identiques ; seul le texte d'une explication gagne une phrase).

### 2026-11-30 — étapes 2a et relance 1 : relectures et intégration (moment C, ORCH, D-274)

- Étape 2a : « conforme avec réserves », aucune fuite ; R1 et R2 corrigées par la relance 1. Relance 1 : « conforme avec réserves », aucun
  bloquant ; plafond de la réponse 18 (VA 1 600, SPI 0,80, CPI 0,64 de bout en bout), quatre droits lus dans le même aperçu sans refus
  inscrit ; toutes les mutations tuées ; 83 et 370 essais rejoués verts.
- **2a-R1-D1** (contrôle porté par une aide voisine) : accepté, comportement identique. **2a-R1-D2** (sans « Budget et charge » du projet :
  `no_right` et non `partial_read`) : gardé au plus prudent ; aucun chiffre, aucun autre appel, aucun refus ; la phrase dit vrai.
  **2a-R1-D3** (tâche non terminée dont le passé égale le prévu : 100 %, lecture littérale de la réponse 18) : gardé en attendant ; question
  au propriétaire avec l'écran (2b). **2a-R1-D4** (aide commune « décision entière ») et **2a-R1-D5** (guide de 2b) : à planifier.
  Intégrées dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

### 2026-11-30 — étape 2b livrée sur la branche (écran et guide), session BAO-24 étape 2b, niveau 3

Branche `claude/bao-24-valeur-acquise-2b`, partie de la tête de `claude/orch-sauvegarde` `6e86112b0`. **À intégrer et à vérifier sur le
produit assemblé par l'orchestrateur** ; rien n'est annoncé terminé.

- **UC servis** : UC-18 (calculs et champs appliqués visibles et cohérents : la section montre les chiffres, la règle écrite de chacun et
  les précisions du serveur). Aucun UC clos. UC-15 : aucun (rien au tableau de bord).
- **Début** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-24` : « Verdict : aucun chevauchement trouvé » (0 bloquant ;
  1 point « à examiner », `UC_PARTAGE` UC-18, déjà connu). Numéros relevés : `<BudgetOutlookResources summary={s} />` l. 186 de
  `BudgetTab.tsx` (conforme) ; contrat `EarnedValueStatus` l. 512, `EarnedValueSummary` l. 544 ; phrases `EARNED_VALUE_TEXT` du noyau ;
  `useQuery` l. 41-44 de `api/hooks.ts` (données gardées à l'échec). `git fetch --deepen=2000 origin claude/orch-sauvegarde` fait (essai
  `ui-sombre-clair-identique`).
- **Fichiers du chantier (nouveaux)** : `src/renderer/features/finance/EarnedValueSection.tsx` ;
  `src/renderer/features/finance/earned-value.css` (classes `finance-ev-` seulement, importée par la section ; rien dans `finance.css`) ;
  `tests/unit-web/bao24-valeur-acquise-ecran.test.ts` (34 essais) ; `tests/e2e/bao24-valeur-acquise.spec.ts` ;
  `tests/fixtures/bao24/captures/` (deux copies d'écran) ; cette fiche.
- **Passages employés (CH-253), rien d'autre dans ces fichiers** : `src/renderer/features/finance/BudgetTab.tsx` — un import (l. 31) et
  une ligne `<EarnedValueSection projectId={ctx.project.id} />` (l. 188), juste après `<BudgetOutlookResources summary={s} />` ; le motif
  de `bao8-ressources-ecran.test.ts` l. 71 reste intact. `docs/guide/06-risques-budget.md` — sous-section nouvelle « Valeur acquise »
  après « Coût des ressources au budget », avant « Charge et capacité » (71 lignes ajoutées, aucune phrase existante modifiée). Non
  touchés : tout autre fichier de BAO-8, `components/chart/**`, `styles.css`, `finance.css`, contrat, noyau, serveur, registre, STATUS,
  DECISIONS, `docs/CONTRACTS.md`, `.github/`. Aucune exécution GitHub, aucune recette Windows.
- **Ce que fait la section** : `loadEarnedValue` lit d'abord `permissionFor('finance.earnedValue', projectId)` ; à `'yes'` seulement, elle
  lit par `callIfAllowed('finance.earnedValue', { projectId }, projectId)` (aucune date d'état envoyée : celle du jour, décision C8). Une
  seule fonction (`decide`) dit quoi montrer : rien (pas de droit, `'partial'`, lecture abstenue, autre projet, forme inconnue) ; la phrase
  de `message`, seule, pour `partial_read`, `not_configured`, `unavailable` et `shown` + `peopleReason: 'no_right'` ; les chiffres seulement
  pour `shown` + `counted`, `no_rate` ou `no_load` (avec la phrase pour les deux derniers) ; une phrase fixe si une relecture échoue après
  un affichage. Chiffres : date d'état d'après `asOf` ; quatre montants (valeur planifiée, valeur acquise, coût réel, budget à
  l'achèvement) ; CPI et SPI avec l'explication du serveur (« moins de 1 : plus cher que prévu ») ; « Règle de calcul » (les explications
  du serveur, mot pour mot, dont les écarts et la « projection par la valeur acquise ») ; dessous, les notes `note.*` ; les éléments
  écartés (texte du serveur) ; tableau par période (colonne « Coût réel ») ; barres des cumuls par l'enveloppe commune (`Chart`, nom
  `valeur-acquise`, tons `planned`, `progress`, `actual`, aucune courbe). Relecture à tout avis (`useQuery` sans filtre).
- **CH-12, aides réemployées, aucune recopiée** : `formatIndex` (noyau), `formatDateFr`, `OutlookAmount` (BAO-8, importée, non modifiée),
  `Chart` / `ChartModel`, `permissionFor` / `callIfAllowed`, classes `finance-block`, `finance-kpis`, `finance-kpi`, `finance-how`,
  `finance-explain`, `table`. Aucun calcul à l'écran (essai de source : ni `computeEarnedValue`, ni `roundAmount`, ni `toFixed`, ni
  `Math.`, ni `reduce(`).
- **Essais rouges d'abord** : `npx vitest run tests/unit-web/bao24-valeur-acquise-ecran.test.ts` avant le code : `Test Files 1 failed (1)`,
  `Tests no tests` (« Error: Cannot find module '/src/renderer/features/finance/EarnedValueSection' » : la suite entière est rouge, aucun
  essai ne peut partir). Après le code, avant le guide : `Tests 2 failed | 32 passed (34)` (guide absent : « expected -1 to be greater
  than 28121 » ; et une attente écrite à la main fausse, voir plus bas).
- **Verts** : même commande : `Test Files 1 passed (1)`, `Tests 34 passed (34)`. Valeurs écrites à la main, rendues à partir du vrai calcul
  (`computeEarnedValue`, cas chiffré de la fiche au 31/03/2026) : « Valeur planifiée 5 000 € », « Valeur acquise 3 500 € », « Coût réel
  4 300 € », « Budget à l’achèvement 6 000 € », CPI « 0,81 », SPI « 0,70 », « Projection par la valeur acquise : 7 371,43 », « Écart de
  coût : −800 » ; tableau par mois (1 000 / 2 000 / 2 000 / 1 000 ; cumuls 1 000, 3 000, 5 000, 6 000 ; coût réel 1 100, 1 500, 1 700 ;
  cumuls 1 100, 2 600, 4 300 ; valeur acquise cumulée 3 500 à la période de la date d'état, « — » ailleurs) ; indice non calculable :
  « — » et la phrase du serveur, jamais 0. États sans chiffre : pour `partial_read`, `no_right`, `not_configured`, `unavailable`, le texte
  rendu est exactement « Valeur acquise » + la phrase (ni chiffre, ni « — », ni « € », ni tableau, ni graphique, ni note, ni date) ; une
  réponse `no_right` (ou d'un autre état) qui porterait des chiffres par erreur n'en montre aucun. Aucun appel sans le droit (espions :
  `'no'` et `'partial'` → zéro appel) ; relecture en échec après un affichage, droit perdu, autre projet, résumé du budget reçu à la
  place : aucun chiffre.
- **Attentes corrigées, et pourquoi** : (a) « Écart de coût : -800 » écrit avec un trait d'union ; le noyau écrit le signe moins
  typographique (« −800 », `formatAmount`) : attente corrigée, le texte du serveur n'est pas touché ; (b) les aiguilles du guide sont
  cherchées après mise à plat des retours à la ligne du fichier (une phrase de l'écran y est coupée sur deux lignes).
- **Mutations, une à la fois, chacune tuée, fichier remis (`cmp` identique après chacune)** — `EarnedValueSection.tsx`, essai
  `bao24-valeur-acquise-ecran` : (m1) section lue sans `permissionFor` : `3 failed | 31 passed` ; (m2) `call` à la place de
  `callIfAllowed` : `3 failed | 31 passed` ; (m3a) `'partial'` admis à la lecture : `1 failed | 33 passed` ; (m3b) `'partial'` admis à
  l'affichage : `1 failed | 33 passed` ; (m4) chiffres rendus à `peopleReason: 'no_right'` : `2 failed | 32 passed` ; (m5) chiffres gardés
  après une relecture en échec : `2 failed | 32 passed` ; (m6) notes `note.*` non montrées : `1 failed | 33 passed` ; en plus : (m7)
  données d'un autre projet admises : `1 failed` ; (m8) chiffres rendus hors de `status: 'shown'` : `1 failed` ; (m9) relecture limitée aux
  avis du projet : `1 failed` ; (m10) texte de l'erreur montré : `1 failed` ; (m11) date d'état envoyée par l'écran : `2 failed`.
- **e2e, produit construit** (`node scripts/build.mjs` : « Build terminé », puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao24-valeur-acquise.spec.ts --trace off`) : deux premiers passages
  rouges, causes dans l'essai et non dans le produit — une assertion trop large (« 500 € » est aussi une graduation du graphique), puis
  une attente fausse (au changement de compte, l'application quitte l'écran du projet : la section n'est plus montée) ; troisième
  passage : `1 passed (7.4s)`. Parcours : « Recette », Paul 500 €/j, 4 j prévus (2 000 €), semaine passée. **4 j passés sur 4 prévus**,
  non terminée, reste jamais réestimé : VP 2 000 €, VA 2 000 €, CR 2 000 €, budget 2 000 €, CPI « 1,00 », SPI « 1,00 », règle (« au plus
  prévu ÷ passé »), notes, « 1 ligne budgétaire sans date : hors de la valeur acquise. », tableau, graphique ; aucun nom de personne ni
  titre de tâche ; le coût final estimé de la prévision reste 1 000 €. **5 j passés** (exemple du propriétaire, réponse 18) : VA
  1 600 €, CR 2 500 €, CPI « 0,64 », SPI « 0,80 », sans recharger. En équipe : Noé (groupes `projects`, `items`, `finance` en lecture,
  sans les taux) → « Valeur acquise non calculée : votre compte ne lit pas le coût des personnes. », texte de la section exactement
  cette phrase sous son titre, aucun « € », aucun « — », aucun chiffre, ni tableau ni graphique ; au changement de compte sans
  rechargement, plus aucun chiffre du compte précédent à l'écran ; Lina (budget lu, sans `finance.earnedValue`) → la section n'existe
  pas ; `access.denied` au Journal depuis le changement de compte : `[]`.
- **Copie d'écran du cas « 4 j passés sur 4 prévus »** : `tests/fixtures/bao24/captures/bao24-01-valeur-acquise-4j-sur-4.png` (copie
  de `test-results/screens/bao24-01-valeur-acquise-4j-sur-4.png`, dossier ignoré par git) ; à côté, l'exemple du propriétaire :
  `tests/fixtures/bao24/captures/bao24-02-valeur-acquise-5j-sur-4.png`. Troisième copie, non gardée dans le dépôt :
  `test-results/screens/bao24-03-valeur-acquise-sans-les-taux.png`.
- **Contrôles** : `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
  `npx vitest run tests/unit tests/unit-web` (suite entière, une seule exécution) : `Test Files 1127 passed | 2 skipped (1129)`,
  `Tests 14712 passed | 49 skipped (14761)` — dont `bao8-*` (les cinq essais qui rendent `BudgetTab` avec un `useQuery` simulé : la section
  ne rend rien et ne lève pas), `bao-6-graphiques`, `bao8-mots-outil`, `ui-sombre-couleurs` (feuille nouvelle sans couleur en dur),
  `ui-sombre-clair-identique` (qui saute la feuille nouvelle, comme annoncé) ; `npx vitest run
  tests/integration/bao24-valeur-acquise.test.ts` : `Tests 26 passed (26)` ; e2e rejoués en un passage (`finance.spec.ts`,
  `bao8-ressources.spec.ts`, `bao8-budget-complet.spec.ts`, `bao-6-graphiques.spec.ts`, `ui-sombre-contrastes.spec.ts`,
  `bao24-valeur-acquise.spec.ts`) : `7 passed (40.0s)`. Aucun rouge dans un fichier de BAO-8. Fin :
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-24` : « Verdict : aucun chevauchement trouvé ».
- **Choix de présentation, à corriger si la coordination l'entend autrement** : les « quatre chiffres » sont VP, VA, CR et budget à
  l'achèvement ; les écarts et la projection sont lus dans la règle de calcul (montants sans devise, tels que le noyau les écrit), pas
  dans des cases ; un indice non calculable montre « — » et la phrase du serveur ; le tableau par période reprend les cumuls que le
  tableau du graphique donne aussi ; aucun indicateur de chargement (avant la première réponse, rien).
- **Limites** : les chiffres de la lecture précédente restent pendant une relecture en cours (2b-D1) ; la phrase d'échec est écrite à
  l'écran (2b-D2) et n'apparaît que si la lecture précédente avait le droit ; « droit perdu sans quitter l'écran » n'est pas
  constructible en e2e (le changement de compte quitte le projet) : prouvé en `unit-web` par `useQuery` simulé ; l'e2e dépend de la date
  du jour (tâche placée cinq semaines plus tôt ; une semaine à jour férié n'a pas été essayée) et ne montre pas « 0,81 » (cas daté de
  mars 2026 : prouvé en `unit-web` et en intégration) ; contrastes de la section non relevés à part (2b-D5) ; limites de l'étape 2a
  inchangées (avancement, charge et taux d'aujourd'hui ; jour UTC ; une date par ligne ; écart au centime) et dites au guide ; Windows
  non vérifié.
- **Demandes** : 2b-D1 à 2b-D6. **Questions au propriétaire** : aucune nouvelle ; 2a-R1-D3 (4 j sur 4 → 100 %) et les questions 1 à 3
  restent à poser par la coordination avec la copie d'écran ci-dessus. Aucune décision métier prise ici.

### 2026-11-30 — étape 2b : relecture et intégration (moment C, ORCH, D-274)

- Relecture (niveau 3, Fable 5.2) : « conforme avec réserves », aucun bloquant, aucune fuite ; 34 essais d'écran et 669 rejoués verts ;
  mutations M1 à M6 tuées. m1 corrigé à l'intégration (guide 06 : une ligne du budget « annulée ou sans date » est écartée). m2 à m5 :
  gardés tels quels. 2b-D1 (chiffres pendant une relecture en cours, même compte, même projet) et 2b-D2 (phrase d'échec à l'écran) :
  techniques, gardés au plus prudent ; 2b-D3 à 2b-D6 : à la coordination, plus tard. Copie d'écran du cas « 4 j passés sur 4 prévus » :
  `tests/fixtures/bao24/captures/bao24-01-valeur-acquise-4j-sur-4.png`. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

### 2026-12-01 — étape 2a, relance 2 livrée sur la branche (borne de 90 %, réponse 19), session BAO-24 étape 2a relance 2, niveau 1

Branche `claude/bao-24-valeur-acquise-2a-r2`, partie de la tête de `claude/orch-sauvegarde` `5412d8873`. Consigne : « Étape 2a,
relance 2 » et ses corrections de la relecture du moment A (elles priment). UC : UC-18.

- **Contrôle des chevauchements** (`node scripts/controle/check-overlaps.mjs --statique --chantier BAO-24`), au début et à la fin :
  0 bloquant nouveau, 0 bloquant connu ; un point « à examiner » déjà connu (UC-18 partagé sans découpage au registre) ; verdict
  « aucun chevauchement trouvé ».
- **Fait (résultat vérifié)** :
  - `src/core/finance/earned-value.ts` : constante exportée `UNFINISHED_PROGRESS_CAP = 0.9` ; `progressOf` : tâche non terminée,
    `remainingSource === 'computed'`, `planned > 0` et `spent >= planned` (au lieu de `>`) → `Math.min(planned ÷ spent, 0,9)` ; la
    condition ne lit pas le reste (correction 1). Tous les autres cas inchangés (terminée 100 % ; reste réestimé respecté, même à 0 ;
    `spent < planned` : ratio d'aujourd'hui). Explication de la VA : « … au plus prévu ÷ passé, et jamais plus de 90 % ; sinon 0 % » ;
    en-tête (« l'atteint ou le dépasse », borne de 90 %) et commentaire du champ `planned` (correction 5). Exporté par la ligne
    existante `export * from './earned-value'` de `src/core/finance/index.ts` (aucun changement de ce fichier).
  - `docs/guide/06-risques-budget.md`, sous-section « Valeur acquise », paragraphe « Avancement d'une tâche » seulement :
    « plafonné à prévu ÷ passé, et jamais plus de 90 %. » et, après « soit 1 600 € de valeur acquise. », « Si elle a passé exactement
    4 jours sur 4, elle compte 90 %, soit 1 800 €. » (correction 4 ; paragraphe remis en lignes de 120 caractères, aucun autre mot
    changé).
  - Copies d'écran recalées en rejouant l'e2e : `tests/fixtures/bao24/captures/bao24-01-valeur-acquise-4j-sur-4.png` (VA 1 800 €,
    CPI 0,90, SPI 0,90, projection 2 222,22, phrase de la règle) et `bao24-02-valeur-acquise-5j-sur-4.png` (même cas qu'avant ; recalée
    parce que la phrase de la règle visible a changé).
- **Attentes changées (ancienne → nouvelle)** :
  - unité, essai « à égalité » (ex-l. 513-517) : titre « pas de plafond, l'avancement reste celui d'aujourd'hui » → « jamais 100 %, au
    plus 90 % (D-274, réponse 19) → 1 800 » ; `spent 4, remaining 0` : 2 000 → 1 800 ; `spent 4, remaining 1`, `computed` : 1 600 → 1 800 ;
    ajouté : `spent 4, remaining 1`, `reestimated` → 1 600 (réestimé intact). L'essai des cas sans plafond (`planned` absent, nul ou 0 ;
    source absente, nulle ou `none`) est gardé tel quel ;
  - unité, essai de l'explication : attente ajoutée « au plus prévu ÷ passé, et jamais plus de 90 % » (l'ancienne attente reste) ;
  - e2e `tests/e2e/bao24-valeur-acquise.spec.ts`, cas 4 j sur 4 : VA `2 000 €` → `1 800 €` ; CPI `1,00` → `0,90` ; SPI `1,00` → `0,90` ;
    règle « au plus prévu ÷ passé » → « au plus prévu ÷ passé, et jamais plus de 90 % » ; projection `/… : 2\s000/` → `/… : 2\s222,22/`
    (format lu à l'exécution : `formatAmount`) ; commentaires d'en-tête et du cas recalés (2a-R1-D3 n'y est plus « en attente »).
  - VP, CR et budget à l'achèvement du cas 4 j sur 4 inchangés (2 000 €) ; cas 5 j sur 4 inchangé (1 600 €, 2 500 €, 0,64, 0,80).
- **Ajouts d'essais** : unité « borne de 90 % exportée du noyau, et cas de la réponse 19 un à un » (`UNFINISHED_PROGRESS_CAP` = 0,9 ;
  4 sur 4 → 0,9 ; 4,2 sur 4 → 0,9 ; 5 sur 4 → 0,8 ; réestimé à 0 → 1 ; terminée → 1, source `computed` ou `done` ; 3 sur 4 reste 1 →
  0,75) ; intégration « réponse 19 » de bout en bout par l'API (« Recette » 4 j saisis sur 4 prévus ; `timesheets.summary` rend
  `[4, 4, 0, 'computed']` ; VA 1 800, SPI 0,90, CPI 0,90, projection 2 222,22 ; `timesheets.setRemaining` à 0 → 100 % ; réestimation
  retirée → 90 % ; terminée → 100 %) — l'aide `recette()` reçoit les jours saisis en paramètre (5 jours par défaut, essai de la
  relance 1 inchangé) ; unit-web, essai du guide : « 90 % » et « 1 800 € » ajoutés aux attendus.
- **Rouge d'abord (sortie réelle, avant le changement du noyau)** :
  - `npx vitest run tests/unit/bao24-valeur-acquise.test.ts` : `Tests  3 failed | 46 passed (49)` — « à égalité … → 1 800 » :
    `expected 2000 to be 1800` ; « borne de 90 % exportée » : `expected undefined to be 0.9` ; « l'explication … dit le plafond » :
    `expected 'Valeur acquise : 1 600 — coût budgété…' to contain 'au plus prévu ÷ passé, et jamais plus…'` ;
  - `npx vitest run tests/integration/bao24-valeur-acquise.test.ts` : `Tests  1 failed | 26 passed (27)` —
    `expected [ 2000, 2000, 2000, 1, 1 ] to deeply equal [ 2000, 1800, 2000, 0.9, 0.9 ]` ;
  - `npx vitest run tests/unit-web/bao24-valeur-acquise-ecran.test.ts` : `Tests  1 failed | 33 passed (34)` —
    `AssertionError: 90 %: expected ' ### Valeur acquise …' to contain '90 %'` ;
  - e2e, noyau de la tête remis le temps de l'essai puis `node scripts/build.mjs` et
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao24-valeur-acquise.spec.ts` : `1 failed` —
    `Expected pattern: /^1\s800\s€$/`, `Received string: "2 000 €"`.
- **Vert (sortie réelle, un vitest à la fois)** : unité `Tests  49 passed (49)` ; intégration `Tests  27 passed (27)` ; unit-web
  `Tests  34 passed (34)` ; `tests/unit/bao24-contrat.test.ts` `Tests  9 passed (9)` ; `tests/unit/bao8-mots-outil.test.ts` (lit le
  noyau) `Tests  9 passed (9)` ; `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao24-valeur-acquise.spec.ts` : `1 passed (7.4s)` ;
  `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. ».
- **Mutations (une à la fois sur `src/core/finance/earned-value.ts`, unité rejouée, fichier remis à l'identique ensuite — `cmp` sans
  écart)** : (m1) borne retirée (`planned ÷ spent` seul) : `2 failed | 47 passed` ; (m2) `>` au lieu de `>=` : `2 failed | 47 passed` ;
  (m3) borne appliquée à une tâche terminée (règle « terminée → 1 » placée après le plafond) : `2 failed | 47 passed` (« tâche terminée :
  100 % » et « cas de la réponse 19 ») ; (m4) borne appliquée à un reste réestimé (`computed` ou `reestimated`) : `3 failed | 46 passed`.
  Toutes tuées.
- **Point levé** : 2a-R1-D3 et le point en attente (l. 634 et 715 de cette fiche à ce jour ; l. 617 et 698 dans la consigne) levés le
  2026-11-30 par D-274 réponse 19 : à égalité, une tâche non terminée au reste calculé compte 90 %, jamais 100 %.
- **Fichiers modifiés** : `src/core/finance/earned-value.ts`, `tests/unit/bao24-valeur-acquise.test.ts`,
  `tests/integration/bao24-valeur-acquise.test.ts`, `tests/unit-web/bao24-valeur-acquise-ecran.test.ts` (attentes seulement),
  `tests/e2e/bao24-valeur-acquise.spec.ts`, `tests/fixtures/bao24/captures/bao24-01-valeur-acquise-4j-sur-4.png`,
  `tests/fixtures/bao24/captures/bao24-02-valeur-acquise-5j-sur-4.png`, `docs/guide/06-risques-budget.md` (paragraphe « Avancement
  d'une tâche » de la sous-section « Valeur acquise »), cette fiche. Ni registre, ni STATUS, ni DECISIONS, ni `docs/CONTRACTS.md`, ni
  `.github/`.
- **Limites** : la borne vaut pour toute tâche au reste calculé dont le passé atteint le prévu ; une entrée `computed` à reste non nul
  avec passé ≥ prévu (que `timesheets.summary` ne produit pas) plafonne aussi, comme le veut la correction 1. Écran (`EarnedValueSection`)
  inchangé : il affiche l'explication du noyau. Les autres e2e et la suite entière ne sont pas rejoués ici ; Windows non vérifié ;
  intégration et vérification sur le produit assemblé : à l'orchestrateur.
- **Décisions encore ouvertes** : aucune nouvelle ; questions 1 à 3 de la fiche et demandes 2b-D3 à 2b-D6 inchangées.

- 2026-12-01 — **Relance 2 de l'étape 2a, moment C et intégration** : relecture indépendante (niveau 1, Opus 5.5) « conforme avec réserves », aucun bloquant (essais rejoués : unité 49/49, intégration 27/27, unit-web 34/34 ; mutations m1 à m5 tuées ; copies d'écran lues : 4 j sur 4 → 1 800 €, CPI et SPI 0,90). Intégrée dans `integ-d274c` (`eeb7e43f1`), sans conflit ; vérification complète g81 en cours. Réserves reprises par la relance 3 ci-dessous. *(Orchestrateur, intégration, D-274.)*

## Étape 2a, relance 3 (relecture du moment C de la relance 2, moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « conforme avec réserves » ; réserves 1 et 2 (commentaires l. 20-24 et 67-68 ; essai de monotonie borné au prévu) et mineurs repris ci-dessous. *(Orchestrateur, moment A, D-274.)*

> **Décision de la coordination (D-274, prolongement des réponses 18 et 19, dont la lettre ne vise que le reste calculé à 0 ; au plus prudent ; réversible ; signalée au propriétaire)** : une tâche **non
> terminée** dont le reste est **seulement calculé** compte **au plus 90 %**, que le temps passé ait atteint le prévu ou non ; quand le
> temps passé atteint ou dépasse le prévu, au plus le plus petit de prévu ÷ passé et 90 % (inchangé). Exemple : « Recette », prévue 4 j
> (2 000 €), non finie, reste jamais réestimé : 3,6 j passés → 90 % ; 3,9 j → 90 % (et non plus 97,5 %) ; 4 j → 90 % (1 800 €) ;
> 5 j → 80 % (1 600 €). Ainsi la valeur acquise ne baisse plus d'un jour à l'autre avant le prévu (relecture, R3). Un reste réestimé à
> la main, même à 0 : respecté (100 % à 0). Tâche terminée : 100 %. *(Orchestrateur, moment A, D-274.)*
> **Lecture de la coordination (réponse 20, « Temps passé ÷ total »)** : total = temps passé + reste à faire ; c'est la formule
> d'aujourd'hui, inchangée. *(Orchestrateur, moment A, D-274.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : calcul pur, aucun droit, aucune donnée de personne. Branche
  `claude/bao-24-valeur-acquise-2a-r3`, partie de `eeb7e43f1` ou plus récente (branche `claude/orch-sauvegarde`, qui contient la relance 2 intégrée).
  **UC** : UC-15, UC-18. *(Orchestrateur, moment A, D-274.)*
- Relecture du moment C de la relance 2 (niveau 1) : « conforme avec réserves », aucun bloquant ; R1 (les mots disent plus que le
  code), R2 (« 100 % » non écrit pour un reste réestimé à 0), R3 (baisse de 97,5 % à 90 %), R4 (réponse 20), R5 (cas sans prévu). *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. `progressOf` (`src/core/finance/earned-value.ts`, l. 213-225 sur la tête de la relance 2) : pour `remainingSource === 'computed'` et
   `done !== true`, le résultat est borné à `UNFINISHED_PROGRESS_CAP` ; le cas « passé ≥ prévu » garde `Math.min(prévu ÷ passé, cap)`.
   Les autres sources (`reestimated`, `done`, `cancelled`, `none`, absente) : inchangées.
2. Mots alignés sur le code (R1, R2) : commentaire d'en-tête (l. 20-24), du champ `planned` (l. 67-68), de `UNFINISHED_PROGRESS_CAP`
   (l. 207-210) et du plafond (l. 215-216) ; commentaire de `src/backend/modules/finance/earned-value.ts` l. 28-29 ; phrase de
   l'explication `earnedValue` (l. 490) ; guide 06 (l. 413-419) : « Tant que la tâche n'est pas terminée et que personne n'a réestimé
   son reste à faire, elle compte au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé. » avec les exemples
   3,9 j sur 4 → 90 %, 4 sur 4 → 90 % (1 800 €), 5 sur 4 → 80 % (1 600 €), et « réestimé à 0 : 100 % ».
3. **Limite écrite** dans la fiche (R5) : une source `none` n'a pas de reste (sans prévu ni réestimation) ; une entrée sans source
   (appel du noyau seul) garde la règle d'avant ; l'essai qui la fige est gardé.
4. Copie d'écran du cas « 4 j sur 4 » inchangée (90 %, 1 800 €) ; si l'écran change, la remplacer dans `tests/fixtures/bao24/captures/`.

**Fichiers** : `src/core/finance/earned-value.ts` (`progressOf`, commentaires, phrase l. 490 ; jamais `wholeProjectReadable`),
`src/backend/modules/finance/earned-value.ts` (commentaire l. 28-29 seulement), essais `tests/unit/bao24-*`,
`tests/integration/bao24-*`, `tests/unit-web/bao24-*`, `tests/e2e/bao24-valeur-acquise.spec.ts`, `tests/fixtures/bao24/**`, guide 06
(l. 413-419 seulement), cette fiche. Jamais `src/backend/modules/access/**`, ni les fichiers de CH-277 (EQUIPE-DROITS 1b, en cours :
`wholeProjectReadable` est à elle, après l'intégration de cette relance), ni `.github/`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : 3,6 j, 3,9 j et 3,99 j passés sur 4 prévus, reste calculé → 90 % (rouges aujourd'hui : 97,5 % et 99,75 %) ;
4 et 4,2 sur 4 → 90 % ; 5 sur 4 → 80 % ; 2 sur 4 → 50 % (sous la borne : inchangé) ; reste réestimé à 0 → 100 % ; terminée → 100 % ;
`done: null` → borné ; suite de jours 3,0 → 3,9 → 4,0 : avancement jamais en baisse jusqu'au prévu ; puis 4,5 → 88,9 % (baisse attendue après le prévu,
réponse 18). Écran
(unit-web) et e2e recalés si leurs chiffres changent (ancienne et nouvelle attente au journal). **Mutations** : (r1) borne seulement
quand passé ≥ prévu (règle de la relance 2) ; (r2) borne appliquée à un reste réestimé ; (r3) borne appliquée à une tâche terminée ;
(r4) borne à 0,95 ; (r5) borne appliquée à une entrée sans source ou de source `none`. Chacune tuée. **Rejeu** : `bao24-*`, `bao8-mots-outil`, `bao4-*`, `npm run typecheck`, `npm run lint:boundaries`,
e2e `bao24-valeur-acquise` par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` après `node scripts/build.mjs`. *(Orchestrateur, moment A, D-274.)*

### 2026-12-01 — étape 2a, relance 3 livrée sur la branche (borne de 90 % avant le prévu), session BAO-24 étape 2a relance 3, niveau 1

Branche `claude/bao-24-valeur-acquise-2a-r3`, partie de `591c07cdb` (`claude/orch-sauvegarde`). **UC** : UC-15, UC-18.

- **Code** : `progressOf` (`src/core/finance/earned-value.ts`) : tâche terminée → 100 % ; sinon avancement d'avant (`rawProgressOf`,
  extrait sans changement) ; source `computed` : si prévu > 0 et passé ≥ prévu, `Math.min(prévu ÷ passé, 90 %)` (inchangé), sinon
  `Math.min(avancement, 90 %)` (nouveau), `null` (état inconnu sans reste) gardé `null`. Sources `reestimated`, `done`, `cancelled`,
  `none` et absente : inchangées. `wholeProjectReadable` non touché.
- **Mots (R1, R2)** : commentaires d'en-tête, du champ `planned`, de `remainingSource`, de `UNFINISHED_PROGRESS_CAP` et du plafond
  (noyau) ; commentaire l. 28-30 de `src/backend/modules/finance/earned-value.ts` ; phrase `earnedValue` : « … tant que la tâche n'est
  pas terminée et que personne n'a réestimé son reste à faire, au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷
  passé ; un reste réestimé à la main, même à 0, est respecté (100 % à 0) … » ; guide 06 (paragraphe « Avancement d'une tâche »
  seulement) : phrase de la consigne, exemples 3,9 sur 4 → 90 %, 4 sur 4 → 90 % (1 800 €), 5 sur 4 → 80 % (1 600 €), « réestimé à 0 :
  100 % ».
- **Limite écrite (R5)** : une source `none` n'a pas de reste (sans prévu ni réestimation) : règle d'avant ; une entrée sans source
  (appel du noyau seul) garde la règle d'avant ; essais qui les figent gardés (« prévu absent… source absente ou « none » », et
  nouveau « entrée sans source ou de source « none » : 3,9 j, reste 0,1 → 97,5 % »). Un `computed` sans prévu est désormais borné à
  90 % (demande 2a-R3-D2).
- **Rouge d'abord** (`npx vitest run tests/unit/bao24-valeur-acquise.test.ts`, avant le code) : 6 échecs sur 56 — 3,9 j → 0,975 au
  lieu de 0,9 ; `done: null` → 0,975 ; suite de jours « 3,99 → 4 : 0,9 < 0,9975 » (baisse) ; montants 1 950 au lieu de 1 800 ;
  prévu absent → 2 000 au lieu de 1 800 ; phrase de l'explication absente. Guide (`tests/unit-web/bao24-valeur-acquise-ecran.test.ts`) :
  1 échec (phrase absente). **Vert** après le code : 56/56 et 34/34.
- **Essais changés (ancienne → nouvelle attente)** :
  - unit, « prévu absent, nul… » : `planned` absent, `null`, 0 avec source `computed`, 5 j, reste 0 → VA 2 000 → **1 800** ;
  - unit, « l'explication… dit le plafond » : « si la tâche n'est pas terminée et que son reste est seulement calculé, au plus prévu ÷
    passé » et « au plus prévu ÷ passé, et jamais plus de 90 % » → la nouvelle phrase entière (`EV_CAP_PHRASE`) ;
  - intégration (deux cas « Recette ») et e2e `bao24-valeur-acquise` : texte attendu « … au plus prévu ÷ passé, et jamais plus de 90 % »
    → « au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé » ; chiffres inchangés (1 600 / 1 800, 0,90) ;
  - unit-web, guide : trois mots ajoutés (phrase de la consigne, « 3,9 jours sur 4 », « réestimé à 0 : 100 % »).
- **Essais ajoutés** (bloc « relance 3 ») : 3,6 / 3,9 / 3,99 sur 4 → 90 % ; 4 et 4,2 → 90 % ; 5 → 80 % ; 2 → 50 % ; réestimé à 0 →
  100 %, réestimé à 0,1 après 3,9 → 97,5 % ; terminée → 100 % ; `done: null` → 90 % / 80 % ; sans source ou `none` → 97,5 % ; suite
  3,0 → 3,5 → 3,6 → 3,9 → 3,99 → 4,0 jamais en baisse, puis 4,5 → 88,9 % ; montants 1 800 / 1 800 / 1 600.
- **Mutations** (appliquées une à une sur le noyau, constatées rouges, retirées ; fichier comparé à la copie : identique) :
  (r1) borne seulement quand passé ≥ prévu → 5 échecs ; (r2) borne appliquée à `reestimated` → 4 ; (r3) tâche terminée au reste
  calculé bornée à 90 % → 3 ; (r4) borne à 0,95 → 8 ; (r5) borne appliquée à une entrée sans source ou `none` → 2. Toutes tuées.
- **Rejeu** : `npx vitest run` sur `bao24-*` (unit, intégration, unit-web), `bao8-mots-outil`, `bao4-*` (unit, intégration,
  unit-web) : 33 fichiers, 414 essais verts. `npm run typecheck` : vert. `npm run lint:boundaries` : « conformes ».
  `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao24-valeur-acquise.spec.ts` :
  1 passé (17 s).
- **Copie d'écran** : `bao24-01-valeur-acquise-4j-sur-4.png` remplacée (chiffres inchangés : VA 1 800 €, CPI 0,90, SPI 0,90 ; seule la
  phrase de règle change). `bao24-02` non remplacée (demande 2a-R3-D1).
- **Limites** : `node docs/guide/verifier-guide.mjs` signale deux liens de `04-projets-vues.md` et une référence de commit inconnue
  (clone partiel) : hors de mes fichiers, non traités. Windows non vérifié. Non intégré : à relire et intégrer par la coordination.
  *(Session BAO-24 étape 2a relance 3.)*

- 2026-12-01 — **Relance 3 de l'étape 2a, moment C et intégration** : relecture indépendante (niveau 1, Opus 5.5) « conforme avec réserves », aucun bloquant (117 puis 414 essais verts ; mutations r1 à r5 tuées). Intégrée dans `integ-d274c`. Demandes : **D1 accordée** (la copie `bao24-02` est remplacée par la copie recalée au prochain rejeu e2e, chiffres inchangés 1 600 €, 0,64, 0,80 ; seule la phrase change) ; **D2 : choix prudent gardé** (une tâche au reste calculé sans prévu, cas du noyau seul, impossible par le serveur, est aussi bornée à 90 % : limite écrite). Mineur m1 (« dépasse » contre « atteint ») : même résultat à l'égalité, gardé. *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — Annonce P-6 : à l'intégration de la relance 1 de 1b (EQUIPE-DROITS), la coordination a recalé une attente d'un de vos essais (« lire tout le projet » exige désormais `items.list` **et** `items.get` entiers ; le tableau de bord lit l'aperçu des droits pour sa mention « lecture partielle »). *(Orchestrateur, D-274.)*
