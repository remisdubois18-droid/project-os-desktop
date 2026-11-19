# BAO-6 — Graphiques avec ECharts

- **Branche** : `claude/bao-6-graphiques`
- **UC** : UC-18 (onglet « Budget »), UC-15 (encart « Budget » du tableau de bord), UC-21 (avancement du portefeuille)
- **État** : actif — session lancée le 2026-11-18 (moment A, D-256) ; livré sur la branche, à intégrer et vérifier par l'orchestrateur
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Réponse du propriétaire du 2026-11-18 (D-255) : graphiques « ECharts ». Adopter Apache ECharts : licence
  évaluée et écrite dans `docs/DEPENDENCIES.md`, fichier `NOTICE` livré dans l'avis des composants tiers, inscription dans
  la liste `SHIPPED`. Écrire **une seule enveloppe commune** de graphique, qui charge ECharts **à la demande** (morceau
  séparé, jamais au démarrage). Poser les premiers graphiques sur **trois écrans** : barres prévu / engagé / réalisé par
  catégorie dans l'onglet « Budget » ; petit graphique des mêmes totaux (et de l'enveloppe) dans l'encart « Budget » du
  tableau de bord ; avancement par projet dans le portefeuille. Chaque graphique a **un tableau équivalent** et **un texte
  lisible par un lecteur d'écran**, en français, écrits par le produit (pas la description générée par ECharts).
  Impression et thème sombre respectés. Essais unitaires et e2e ; guide. Les tableaux existants restent : un graphique
  s'ajoute, il ne remplace rien. Aucune donnée nouvelle, aucun calcul nouveau : les graphiques lisent ce que
  `finance.budget` et `portfolio.overview` rendent déjà.

## Résultats attendus

- ECharts 6.1.0 adopté : `devDependencies` (version exacte), `SHIPPED`, portée d'import limitée à un seul fichier,
  `npm run licenses` vert, `dist/THIRD_PARTY_NOTICES.txt` contenant la licence Apache-2.0, le `NOTICE` d'ECharts et le
  texte BSD-3-Clause de d3 (`licenses/LICENSE-d3` du paquet) ; revue écrite dans `docs/DEPENDENCIES.md`.
- Enveloppe commune `Chart` : chargement à la demande, rendu SVG, français (`langFR`), couleurs lues dans les variables de
  `styles.css` (thème clair et sombre, suivi du changement de thème sans recharger), description accessible écrite par le
  produit, tableau équivalent, règles d'impression.
- Trois graphiques en place (Budget, encart Budget du tableau de bord, avancement du portefeuille), prouvés par e2e
  (affichage, tableau équivalent, thème sombre, impression émulée) ; essais unitaires de la logique pure.
- Poids mesuré avant et après par `node scripts/build.mjs` (paquet principal inchangé ou presque, morceau ECharts à part),
  écrit au journal et dans `docs/DEPENDENCIES.md`.
- Guide : ch. 6 (budget et tableau de bord) et ch. 7 (portefeuille), un paragraphe chacun.

## Fichiers attribués (seuls modifiables)

- `src/renderer/components/chart/**` (enveloppe, chargeur, lecture des couleurs, tableau équivalent, description, feuille de style)
- `src/renderer/features/finance/BudgetChart.tsx`
- `src/renderer/features/finance/BudgetCockpitChart.tsx`
- `src/renderer/features/portfolio/ProgressChart.tsx`
- `tests/unit/bao-6-*.test.ts`
- `tests/unit-web/bao-6-*.test.ts`
- `tests/e2e/bao-6-*.spec.ts`
- `docs/chantiers/BAO-6-GRAPHIQUES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/DEPENDENCIES.md` : une ligne ECharts dans le tableau des composants distribués et un paragraphe de revue
  (date, version, licences de `echarts`, `zrender`, `tslib`, conditions du § 4 d'Apache-2.0, poids mesuré, alternatives
  écartées par D-255) ; aucune ligne existante modifiée.
- `src/renderer/styles.css` : jetons de couleur des graphiques (`--chart-…`) ajoutés **dans les deux blocs** (clair `:root`
  et sombre `:root[data-theme='dark']`), rien d'autre ; aucune couleur codée en dur hors de ces blocs.
- `docs/guide/06-risques-budget.md` : un paragraphe « Graphiques du budget » (onglet et tableau de bord).
- `docs/guide/07-portefeuille.md` : un paragraphe « Graphique d'avancement » dans la section « Indicateurs ».

## Passages bornés

- `package.json` (zone COORD) → **une seule ligne** : `"echarts": "6.1.0"` dans `devDependencies` (version exacte, jamais
  dans `dependencies` : garde `tests/unit/paquet-sans-dependance-execution.test.ts`).
- `package-lock.json` (zone COORD) → seulement ce que `npm install --save-dev --save-exact echarts@6.1.0` écrit (entrées
  `echarts`, `zrender`, `tslib`, marquées `dev`). Rien d'autre. En cas de conflit avec un autre chantier BAO, l'orchestrateur
  régénère le fichier.
- `scripts/licences-lib.mjs` (zone COORD) → (1) ajouter `'echarts'` à la fin du tableau `SHIPPED` (l. 13), rien d'autre dans
  cette ligne ; (2) seulement si l'essai rouge montre que `licenses/LICENSE-d3` manque dans l'avis livré : un ajout borné dans
  `licenseTexts` (l. 172-177) qui lit aussi les fichiers d'un sous-dossier `licenses/` du paquet, avec son essai dans
  `tests/unit/bao-6-*.test.ts` ; aucune autre ligne.
- `scripts/dependency-scopes.mjs` (zone COORD) → une entrée nouvelle dans `SCOPED_EXTERNAL`, sur le modèle de `pdfjs-dist` :
  paquet `echarts`, spécificateurs exacts employés (`echarts/core`, `echarts/charts`, `echarts/components`,
  `echarts/renderers`, et le chemin réel du français dans le paquet installé), permis **dans un seul fichier**
  `renderer/components/chart/echarts-setup.ts` ; plus une ligne dans le commentaire d'en-tête de la liste. La garde
  `tests/unit/licences-lib.test.ts:100-104` exige que ce paquet soit aussi dans `SHIPPED`.
- `src/renderer/features/finance/BudgetTab.tsx` (UC18.budget, chantier E clos, COORD) → un import et le montage de
  `<BudgetChart summary={s} />` entre la section des totaux et celle des lignes ; aucune ligne existante modifiée.
- `src/renderer/features/finance/BudgetCockpitCard.tsx` (même zone) → un import et le montage de
  `<BudgetCockpitChart summary={s} />` sous la liste `cockpit-figures` ; aucune ligne existante modifiée.
- `src/renderer/features/portfolio/IndicatorsPanel.tsx` (UC21.indicateurs, chantier F clos, COORD) → un import et le
  montage de `<ProgressChart rows={shown} />` dans `IndicatorsPanel`, après la barre de recherche et de filtres, pour que le
  graphique suive la même sélection que la synthèse ; aucune ligne existante modifiée.

## Règles de la session (communes aux chantiers de D-256)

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

## Précisions du moment A pour BAO-6

**Ordre de travail.** (1) Licence et adoption d'abord (revue écrite, `SHIPPED`, portée, avis livré vérifié), (2) enveloppe
et ses essais, (3) Budget, (4) portefeuille, (5) encart du tableau de bord, (6) guide. Si le temps manque, l'encart du
tableau de bord passe en dernier ; il est écrit au journal comme non fait, jamais à moitié monté.

**Évaluation déjà faite, à ne pas refaire** (`docs/conception/BRIQUES_LIBRES_2026-11-18.md`) :
- § 2.1 (l. 85-103) : ECharts 6.1.0 + `zrender` (BSD-3-Clause) + `tslib` (0BSD) ; +172 Kio en import découpé (barres,
  grille, info-bulle, accessibilité, rendu SVG) ; aucune requête réseau, aucune faille, aucune violation axe à l'essai ;
  français intégré (`langFR`) ; description accessible générée **mal formulée** (« C'est une carte Avec le type de
  Histogramme… ») : **à remplacer** par un texte du produit. L'argument « SVG donc imprimable » a été retiré : rien n'est
  prouvé sur l'impression, c'est à toi de le montrer.
- § 4, point 6 (l. 224-230) : Apache-2.0 § 4 — copie de la licence, avis de droits d'auteur gardés, mention de
  modification (aucune modification prévue : ne jamais corriger un fichier du paquet), **reprise du `NOTICE`** (présent
  dans le paquet 6.1.0) et **texte BSD-3-Clause de d3** (`licenses/LICENSE-d3`) : les deux à livrer.

**Avis livré : piège vérifié dans le code.** `noticesText` (`scripts/licences-lib.mjs:180-191`) lit les fichiers du paquet
par `licenseTexts` (l. 172-177), qui ne prend que les fichiers **à la racine** dont le nom commence par `licen[cs]e`,
`copying` ou `notice`. Le `LICENSE` et le `NOTICE` d'ECharts seront donc repris ; **`licenses/LICENSE-d3` ne le sera pas**
(sous-dossier). Écris d'abord un essai rouge sur l'avis produit (`noticesText` sur le paquet installé : « Apache ECharts »,
texte Apache-2.0, texte BSD de d3), puis le passage borné décrit plus haut.

**Pointeur périmé.** La règle 4 de `docs/DEPENDENCIES.md` (l. 182-183) parle de la liste `SHIPPED` de
`scripts/check-licenses.mjs` ; la liste est en réalité dans `scripts/licences-lib.mjs:13` (importée par
`check-licenses.mjs:8`). Ne corrige pas la ligne existante : signale-le en Demande.

**Déclaration du paquet.** Toutes les bibliothèques livrées sont en `devDependencies` et regroupées dans `dist/` par la
construction (D-226, `tests/unit/paquet-sans-dependance-execution.test.ts`). `bundle-net.mjs` refuse tout paquet regroupé
hors de la fermeture de `SHIPPED` ou importé hors de sa portée (`scripts/dependency-scopes.mjs`) : l'essai de portée se
calque sur `tests/unit/b1-portee-pdfjs.test.ts` (import permis dans `echarts-setup.ts`, refusé ailleurs, y compris
`import 'echarts'` entier, qui ferait entrer toute la bibliothèque).

**Chargement à la demande.** Aucun `import()` dynamique n'existe encore dans `src/renderer` (vérifié) : tu poses le premier.
`echarts-setup.ts` est le **seul** fichier qui importe ECharts (`echarts/core` + `BarChart`, `GridComponent`,
`TooltipComponent`, `LegendComponent`, `AriaComponent`, `SVGRenderer`, enregistrement du français) ; l'enveloppe le charge
par `import('./echarts-setup')` au premier graphique affiché. Vite en fait un morceau séparé (`vite.config.mts`, base
`./`). À prouver : le morceau existe dans `dist/renderer/assets`, l'application installée le charge depuis `file:` (e2e), le
paquet principal ne contient pas ECharts (mesure de `index.js` avant et après, écrite au journal). Pendant le chargement et
en cas d'échec : le tableau équivalent reste affiché, avec un message simple (« Le graphique n'a pas pu s'afficher ; les
données sont dans le tableau. »), jamais un écran vide.

**Enveloppe commune (règle CH-12 : une seule).** Un composant `Chart` dans `src/renderer/components/chart/` reçoit un
modèle simple et neutre (titre, unité, catégories, séries avec libellés, valeurs `number | null`), **pas** une option
ECharts brute : les écrans ne connaissent pas ECharts. Il fabrique l'option (fonction pure, essayée en unitaire), la
description en français et le tableau équivalent à partir du **même** modèle (un seul calcul, trois rendus).
- **Accessibilité** : conteneur du graphique `role="img"` avec un `aria-label` court écrit par le produit et
  `aria-describedby` vers une phrase de synthèse (ex. « Budget par catégorie : 3 catégories. Matériel : prévu 12 000 €,
  engagé 13 500 €, dépassement. ») ; option `aria` d'ECharts réglée pour ne pas ajouter sa propre description. Tableau
  équivalent en vrai `<table>` (`<caption>`, `<th scope>`), dans un repli « Voir les données du graphique » ouvert à
  l'impression. Motifs (`aria.decal`) ou libellés pour ne pas dépendre de la couleur seule [H : à essayer].
- **Valeurs absentes** : une valeur `null` ou un indicateur « sans objet » n'est **jamais** dessiné comme 0 (règle de
  l'écran du portefeuille, en-tête de `IndicatorsPanel.tsx:1-8`, et essai `tests/unit-web/ux-portefeuille-priorites.test.ts:122-136`) :
  absente du graphique, « Sans objet » ou « — » dans le tableau, et dite dans la description.
- **Nombres et dates** : réutilise `formatAmount` (`src/core/finance/format.ts:9`), `plural` (`src/renderer/components/text.ts`),
  `formatDateFr` (`src/core/domain/dates.ts`) ; aucun nouveau formateur. Montants toujours suivis de la devise.
- **Couleurs et thème** : aucune couleur codée en dur dans le code ni dans `chart.css` (garde
  `tests/unit-web/ui-sombre-couleurs.test.ts`, qui lit toutes les feuilles `src/renderer/**/*.css` et exige que le bloc
  sombre redéfinisse chaque jeton du bloc clair). L'enveloppe lit les jetons par `getComputedStyle(document.documentElement)`
  et redessine au changement de thème par `subscribeTheme` (`src/renderer/shell/theme.ts:84-87`) ; ne réécris pas la
  gestion du thème. Contrastes des textes et axes du graphique : à faire passer dans `tests/e2e/ui-sombre-contrastes.spec.ts`
  par **ton propre** e2e `bao-6-*` (instrument `tests/e2e/helpers/sm29-releves.ts`), sans modifier l'essai d'UI-SOMBRE.
- **Impression** : aucune règle `@media print` n'existe encore dans `src/renderer` (vérifié). Dans `chart.css` : info-bulle
  masquée, repli du tableau ouvert, graphique en largeur fixe. Prouve-le par un e2e avec `page.emulateMedia({ media: 'print' })`.
  L'export PDF des écrans n'existe pas (seuls la frise et le Kanban s'impriment, par `documents.*` et `printToPDF`) : ne
  l'ajoute pas.
- **Sécurité** : les libellés viennent des données de l'utilisateur (catégories, noms de projets). Aucun `formatter`
  d'info-bulle qui rend du HTML construit à la main ; garde l'échappement par défaut d'ECharts ou un rendu texte. Essai avec
  un libellé `<img src=x onerror=alert(1)>` : texte affiché tel quel, aucun élément créé. La politique de contenu
  (`src/renderer/index.html:7`) permet les styles en ligne et `data:` pour les images ; rien à y changer.
- **Essais unitaires** : la logique pure (modèle → option, description, lignes du tableau) se teste sous Node. Pour un rendu
  réel sans navigateur, ECharts a un mode serveur (`init(null, null, { renderer: 'svg', ssr: true, width, height })` puis
  `renderToSVGString()`) [H : à vérifier sur 6.1.0]. Les essais `tests/unit-web` existants rendent par
  `react-dom/server` (`renderToStaticMarkup`) : l'enveloppe doit y produire le tableau équivalent et la description sans
  appeler ECharts (le dessin se fait dans un effet).

**Écrans de départ (données existantes, aucun appel nouveau).**
1. **Onglet « Budget »** (UC-18, `BudgetTab.tsx`) : barres groupées prévu / engagé / réalisé par catégorie, à partir de
   `summary.byCategory[].totals` (`src/core/contracts/api/finance.ts:104-110`) et des seules mesures `available`
   (`finance.ts:130`) ; sans catégorie, par état (`byState`). Enveloppe (`summary.envelope`, l. 134) en repère si sa valeur
   n'est pas nulle. Une ligne exclue des totaux reste exclue (les totaux du serveur font foi ; ne recalcule rien).
2. **Encart « Budget » du tableau de bord** (UC-15, `BudgetCockpitCard.tsx`) : une petite barre par mesure disponible
   (`summary.totals`) et l'enveloppe ; mêmes chiffres que la liste `cockpit-figures`, qui reste.
3. **Portefeuille** (UC-21, `IndicatorsPanel.tsx`) : barres horizontales de l'avancement (`row.progress`, ratio 0 à 1,
   `src/core/contracts/api/portfolio.ts:45-52`) pour les projets **affichés** (`shown`, l. 294 : même recherche et mêmes
   filtres que la synthèse). Projet « sans objet » ou `ratio` nul : absent des barres, nommé dans le tableau. **Pas de
   montants dans ce graphique** : les projets peuvent avoir des devises différentes (`PortfolioBudget.currency`, l. 85-95) ;
   ne jamais additionner ni comparer sur un même axe des montants de devises différentes. Un clic sur une barre peut ouvrir
   le projet (`useOpenProject`, `./shared`) ; le même lien existe déjà dans la synthèse, le clavier passe par le tableau.

**Hors de ta zone.** `src/renderer/features/finance/WorkloadTab.tsx` et `src/renderer/features/portfolio/WorkloadPanel.tsx`
(charge : chantier RES-PERS2) ; la frise `src/renderer/features/projects/views/TimelineView.tsx` (UI-FRISE et BAO-3) ;
les barres d'avancement faites à la main de `CockpitView.tsx:282-297` (encart « Avancement », `role="progressbar"`) et de
`BoardSpreadSection.tsx:43` restent telles quelles dans cette tranche (une reprise éventuelle sera une tranche suivante).

**Ce que BAO-6 ne touche pas.** Aucune méthode nouvelle : rien dans `src/core/access/catalog.ts`, ni dans
`src/backend/modules/sync/recovery-fields.ts`, ni dans les inventaires `tests/integration/recovery-fields-inventory.test.ts`,
`tests/integration/f3b-garde-inventaire.test.ts`, `tests/integration/connectors-portees.test.ts` ; aucune migration
(`tests/unit/migrations-frozen.test.ts` inchangé) ; aucun contrat modifié. Si l'un de ces essais devient rouge, c'est un
signe de débordement : arrête et écris une Demande.

**Essais d'autres zones à surveiller** (à relancer ; s'ils deviennent rouges à cause du graphique, Demande, l'orchestrateur
les adapte) : `tests/e2e/finance.spec.ts`, `tests/e2e/cockpit.spec.ts`, `tests/e2e/dashboard.spec.ts`,
`tests/e2e/portfolio.spec.ts`, `tests/e2e/baselines-cost.spec.ts`, `tests/e2e/fin-b1-cout-references.spec.ts`,
`tests/e2e/ui-sombre-contrastes.spec.ts`, `tests/unit-web/ux-portefeuille-priorites.test.ts`,
`tests/unit-web/aud-3-filtres-accents.test.ts`, `tests/unit-web/g46-filtres-ligatures.test.ts`,
`tests/unit/licences-lib.test.ts`, `tests/unit/bundle-net.test.ts`. Piège : le tableau équivalent répète des libellés
(catégories, noms de projets) ; un `getByText` ou `getByRole` sans portée dans un essai existant peut trouver deux
éléments (mode strict de Playwright). Donne au tableau et au graphique leurs propres attributs (`data-chart="…"`) et
n'emploie pas les attributs `data-finance`, `data-synthese` ni `data-portfolio` existants. Les captures du guide
`docs/guide/images/e03-budget.webp`, `15-cockpit-risques-budget.webp`, `f02-portefeuille.webp`,
`ui-d-05-portefeuille-priorites.webp` vieilliront : ne les refais pas, signale-les en Demande.

**Recoupements de la vague D-256.** Seul BAO-3 (SVAR React Gantt) ajoute aussi une dépendance (BAO-20 et BAO-23 sont des
études sans code) : mêmes passages bornés sur `package.json`, `package-lock.json`, `SHIPPED`, `SCOPED_EXTERNAL` et
`docs/DEPENDENCIES.md`. Conflit **certain** avec l'autre chantier qui ajoute une bibliothèque (même ligne `SHIPPED` l. 13 de `licences-lib.mjs`,
même fin de `SCOPED_EXTERNAL` l. 26 de `dependency-scopes.mjs`, verrou) : fais ton ajout normalement ; l'orchestrateur
fusionne ces lignes à la main et régénère le verrou à l'intégration. Tes ajouts sont des lignes à toi ; ne retouche jamais celles d'un autre. UI-FRISE et RES-PERS2
peuvent aussi ajouter des jetons dans `styles.css` et des paragraphes aux ch. 6 et 7 du guide : ajouts seulement, à des
endroits distincts.

## Demandes au coordinateur

1. **Pointeur périmé** (`docs/DEPENDENCIES.md`, règle 4 des « Règles d'adoption ») : la liste `SHIPPED` n'est pas dans
   `scripts/check-licenses.mjs` mais dans `scripts/licences-lib.mjs:13` (importée par `check-licenses.mjs:8`). Ligne
   existante non corrigée par BAO-6.
2. **Captures du guide vieillies** (non refaites) : `docs/guide/images/e03-budget.webp`,
   `15-cockpit-risques-budget.webp`, `f02-portefeuille.webp`, `ui-d-05-portefeuille-priorites.webp` ne montrent pas les
   graphiques.
3. **Fusion avec BAO-3** (attendue) : même ligne `SHIPPED` (`'echarts'` ajouté en fin), même fin de `SCOPED_EXTERNAL`
   (entrée `echarts` + une ligne de commentaire d'en-tête), verrou à régénérer. Mes ajouts au verrou : `echarts` 6.1.0,
   `zrender` 6.1.0 et **deux copies de `tslib` 2.3.0** (`echarts/node_modules/tslib`, `zrender/node_modules/tslib`, car la
   racine a déjà `tslib` 2.9.1), toutes `dev`.
4. **Passage borné de `licenseTexts`** (`scripts/licences-lib.mjs`, l. 172-181) : au-delà de la lecture de
   `licenses/LICENSE-d3`, l'essai rouge a montré un **plantage** (`EISDIR`) : le dossier `licenses/` porte le préfixe
   cherché et était lu comme un fichier ; la construction aurait échoué dès l'ajout d'echarts à `SHIPPED`. Correction :
   fichiers seulement, puis les licences du sous-dossier `licenses/`. Vérifié : parmi les paquets livrés, seul echarts a un
   tel sous-dossier (aucun autre avis ne change). Lignes modifiées : `SHIPPED` (l. 13), la lecture du dossier et la liste
   choisie dans `licenseTexts`, plus deux lignes de commentaire ; la ligne d'import de `node:fs` n'est pas touchée.
5. **Contrôle après regroupement** (`scripts/bundle-net.mjs`, hors zone) : pour une bibliothèque à portée, il juge le
   **nom du paquet** et le fichier importateur, pas le spécificateur ; un `import 'echarts'` entier écrit dans
   `echarts-setup.ts` y passerait. `check-boundaries.mjs` le refuse dans les sources (essai `bao-6-echarts-adoption`),
   donc pas de trou aujourd'hui ; à durcir si l'orchestrateur le juge utile (même remarque valable pour `pdfjs-dist`).
6. **Registre** : UC-18 et UC-21 partagés sans découpage par responsable (contrôle statique « à examiner ») ; fonction
   proposée pour BAO-6 : « graphiques (enveloppe commune `renderer/components/chart/`) ».
7. **Jetons ajoutés à `styles.css`** (fin de la liste des jetons de frise, dans les deux blocs) : `--chart-planned`,
   `--chart-committed`, `--chart-actual`, `--chart-envelope`, `--chart-progress`, `--chart-text`, `--chart-axis`,
   `--chart-grid`, `--chart-surface`, `--chart-border`, `--chart-decal`. UI-FRISE ajoute aussi des jetons : emplacements
   distincts, à fusionner.

## Questions au propriétaire

(aucune)

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 — **session BAO-6** (branche `claude/bao-6-graphiques`, partie de `claude/scr-integration` à `558fa07`).
  Contrôle des chevauchements (statique, `--chantier BAO-6`) avant le premier changement : 0 bloquant, 2 « à examiner »
  (UC-18, UC-21 partagés sans découpage au registre, déjà connus de D-256).

  **UC couverts** : UC-18 (graphique de l'onglet « Budget »), UC-15 (petit graphique de l'encart « Budget » du tableau de
  bord), UC-21 (avancement du portefeuille). Aucune donnée ni calcul nouveau : `finance.budget` et `portfolio.overview`
  tels quels. Aucune méthode, migration, contrat ni inventaire touché.

  **Adoption d'ECharts 6.1.0 [résultat vérifié]** : `npm install --save-dev --save-exact echarts@6.1.0` (une ligne
  `devDependencies`) ; licences lues à la version installée (echarts Apache-2.0 + `NOTICE` + d3 BSD-3-Clause dans
  `licenses/LICENSE-d3` ; zrender 6.1.0 BSD-3-Clause ; tslib 2.3.0 0BSD) et écrites dans `docs/DEPENDENCIES.md` (ligne du
  tableau + paragraphe « Revue BAO-6 ») ; `'echarts'` en fin de `SHIPPED` ; portée dans `SCOPED_EXTERNAL` (`echarts/core`,
  `/charts`, `/components`, `/renderers`, `/lib/i18n/langFR.js`, seul fichier `renderer/components/chart/echarts-setup.ts`) ;
  `npm run licenses` vert ; `dist/THIRD_PARTY_NOTICES.txt` contient la licence Apache-2.0 et le `NOTICE` d'echarts, le texte
  BSD de d3 (« Mike Bostock »), zrender et tslib (44 431 → 60 526 octets). `npm audit` : aucune alerte sur ces paquets.

  **Essai rouge d'abord** (`tests/unit/bao-6-echarts-adoption.test.ts`, avant le passage borné) : le fichier entier tombait
  sur `Error: EISDIR: illegal operation on a directory, read` à `scripts/licences-lib.mjs:176` (le dossier `licenses/` lu
  comme un fichier) — voir Demande 4 ; puis vert après le passage borné.

  **Enveloppe commune** (`src/renderer/components/chart/`) : `model.ts` (modèle neutre ; description en français et lignes
  du tableau équivalent tirées du même modèle ; `formatAmount` et `plural` réemployés, aucun formateur nouveau),
  `option.ts` (option ECharts, fonction pure : valeur absente `'-'` jamais 0, `aria.label.enabled: false`, motifs `decal`
  par série, animation coupée, info-bulle par défaut sans `formatter` HTML, axe englobant le repère de l'enveloppe),
  `colors.ts` (jetons `--chart-…` lus par `getComputedStyle`), `loader.ts` (premier `import()` dynamique de l'interface,
  promesse partagée, échec oublié pour réessayer), `echarts-setup.ts` (seul import d'ECharts ; barres, grille, info-bulle,
  légende, accessibilité, **repère `MarkLineComponent` en plus de la liste de la fiche** pour l'enveloppe, rendu SVG,
  français), `Chart.tsx` (`role="img"`, `aria-label` court, `aria-describedby` vers la phrase du produit, tableau
  `<table>`/`<caption>`/`<th scope>` dans « Voir les données du graphique », message « Le graphique n’a pas pu s’afficher ;
  les données sont dans le tableau. » et tableau ouvert en cas d'échec ; redessin par `subscribeTheme`, `ResizeObserver` et
  passage à l'impression), `chart.css` (aucune couleur ; à l'impression : info-bulle masquée, repli ouvert par
  `::details-content`, graphique à 17 cm), `echarts-lang.d.ts` (déclaration du module du français). Palette des séries
  validée (outil de validation de palette : bande de clarté, chroma, daltonismes, contraste 3:1) en clair et en sombre.

  **Écrans** (montage : un import + une ligne par fichier, aucune ligne existante modifiée) : `BudgetChart` (barres
  groupées par catégorie, sinon par état ; mesures disponibles seulement ; enveloppe en repère si non nulle ; « dépassement »
  noté) monté entre les alertes et les lignes de `BudgetTab.tsx` ; `BudgetCockpitChart` (une barre par mesure + enveloppe)
  sous `cockpit-figures` de `BudgetCockpitCard.tsx` ; `ProgressChart` (barres horizontales de la part terminée des projets
  `shown`, sans montant ; « Sans objet » / « Aucun objet de travail » sans barre et nommés au tableau ; clic → projet)
  monté après la barre de recherche de `IndicatorsPanel.tsx`. Attributs propres `data-chart="budget"`,
  `"budget-tableau-de-bord"`, `"avancement"` ; aucun `data-finance`, `data-synthese` ni `data-portfolio` réemployé.

  **Fichiers** — nouveaux (attribués) : `src/renderer/components/chart/{Chart.tsx, chart.css, colors.ts, echarts-lang.d.ts,
  echarts-setup.ts, loader.ts, model.ts, option.ts}`, `src/renderer/features/finance/BudgetChart.tsx`,
  `src/renderer/features/finance/BudgetCockpitChart.tsx`, `src/renderer/features/portfolio/ProgressChart.tsx`,
  `tests/unit/bao-6-echarts-adoption.test.ts`, `tests/unit-web/bao-6-graphiques.test.ts`,
  `tests/unit-web/bao-6-echarts-rendu.test.ts`, `tests/e2e/bao-6-graphiques.spec.ts`, cette fiche. Partagés (ajouts
  seulement) : `docs/DEPENDENCIES.md`, `src/renderer/styles.css` (Demande 7), `docs/guide/06-risques-budget.md`
  (« Graphiques du budget »), `docs/guide/07-portefeuille.md` (« Graphique d'avancement », section « Indicateurs »).
  Passages bornés : `package.json` (1 ligne), `package-lock.json` (écrit par npm), `scripts/licences-lib.mjs` (Demande 4),
  `scripts/dependency-scopes.mjs` (1 entrée + 2 lignes de commentaire), `BudgetTab.tsx`, `BudgetCockpitCard.tsx`,
  `IndicatorsPanel.tsx` (import + montage).

  **Poids [résultat vérifié, `node scripts/build.mjs`]** : `index.js` 3 700 120 → 3 710 984 octets (+10 864 ; gzip
  961 901 → 965 768) ; aucune trace d'ECharts ni de zrender dans `index.js` (seul le nom du morceau) ; morceau séparé
  `echarts-setup-*.js` 537 035 octets (gzip 179 390) ; CSS 128 072 → 129 319 octets ; regroupés : 27 → 31 paquets
  (echarts, zrender, deux copies de tslib).

  **Vérifications exécutées** :
  - `npx vitest run tests/unit/bao-6-echarts-adoption.test.ts tests/unit-web/bao-6-graphiques.test.ts tests/unit-web/bao-6-echarts-rendu.test.ts` :
    3 fichiers, **64 réussis**, 0 échec, 0 ignoré (rendu SVG réel par le mode serveur d'ECharts 6.1.0 : SVG produit, aucune
    description générée par ECharts, libellé `<img src=x onerror=alert(1)>` échappé, valeurs absentes non dessinées, motifs).
  - Essais voisins (vitest) : `licences-lib`, `bundle-net`, `paquet-sans-dependance-execution`, `migrations-frozen`,
    `b1-portee-pdfjs`, `ui-sombre-couleurs`, `ux-portefeuille-priorites`, `aud-3-filtres-accents`, `g46-filtres-ligatures`
    (+ BAO-6) : 12 fichiers, 518 réussis, 1 ignoré (préexistant), 0 échec. Essais lisant le guide : 15 fichiers, 204 réussis.
    `tests/unit-web` complet : **313 fichiers, 3 270 réussis**, 0 échec. `tests/unit` complet : 824 fichiers, **10 071 réussis**, 14 échecs, 1 échec attendu, 72 ignorés. Les 14 échecs ne viennent pas de BAO-6 : `one-wasm-component` (11), `one-wasm-parity` (2), `formats-pieces` (1) tombent sur `build/one/win32-x64/manifest.json` absent (composant ONE facultatif non préparé dans cette session) — **mêmes 13 échecs rejoués sur la base `558fa07` sans les changements de BAO-6** ; `formats-matrix` (1) en découle (cases ONE non prouvées, échec connu de la matrice).
  - `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conformes ; `npm run licenses` : vert.
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-6-graphiques.spec.ts` :
    **1 réussi** — ECharts absent au démarrage, chargé une fois depuis `file://…/renderer/assets/echarts-setup-*.js` au
    premier graphique ; dessin SVG ; `role="img"`, nom court, description du produit ; tableau replié puis ouvert ; tableaux
    existants présents ; ordre alertes → graphique → lignes ; impression émulée (tableau visible, résumé masqué, info-bulle
    masquée, largeur 642 px = 17 cm) ; thème sombre sans recharger (couleur du texte SVG relue, morceau non rechargé) ;
    contrastes AA (`sm29-releves.ts`) sur l'onglet Budget (sombre), le tableau de bord (sombre et clair) et le portefeuille
    (clair) : 0 sous le seuil ; contraste du texte SVG (non lu par l'instrument, qui lit `color`) : clair 7,64, sombre 9,93 ;
    axe : 3,79 et 5,33 ; nom de projet hostile affiché en texte, aucun `img` créé (survol compris) ; recherche suivie ;
    clic sur une barre → projet ouvert ; aucune erreur de page.
  - E2e voisins : `finance`, `cockpit`, `dashboard`, `portfolio`, `baselines-cost`, `fin-b1-cout-references`,
    `ui-sombre-contrastes` : **8 réussis**, 0 échec, 0 ignoré.
  - **Mutations tuées (6)** : valeur absente dessinée 0 (`option.ts`) → 4 échecs ; description d'ECharts réactivée → 1 ;
    sous-dossier `licenses/` non lu (`licences-lib.mjs`) → 2 ; remarque « dépassement » retirée de la description → 2 ;
    abonnement au thème retiré (`Chart.tsx`) → e2e rouge (`#4a5465` au lieu de `#c3cad6`) ; règle d'impression du repli
    retirée (`chart.css`) → e2e rouge (tableau invisible). Chaque fichier rétabli, construction refaite.
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-6` en fin de session : 0 bloquant, mêmes 2 « à examiner » (UC-18, UC-21), verdict « aucun chevauchement trouvé ».

  **Limites** : Linux seulement, Windows non vérifié ; impression prouvée par émulation du média (`emulateMedia`), pas par
  un PDF imprimé (l'export PDF des écrans n'existe pas, non ajouté) ; l'échec de chargement du morceau n'est essayé qu'en
  rendu statique (`ChartView`, état « failed »), pas provoqué dans l'application ; l'état « chargement » n'affiche pas de
  message (le tableau est déjà là) ; libellés d'axe longs tronqués à 160 px (nom complet au tableau et dans la
  description) ; le graphique du tableau de bord affiche aussi les mesures nulles (« 0 € ») comme la liste ; le portefeuille
  avec beaucoup de projets donne un graphique haut (30 px par projet, sans pagination) ; le clic sur une barre n'a pas
  d'équivalent clavier dans le graphique (le lien de la synthèse le donne) ; « motifs » `decal` vérifiés présents (SVG
  `<pattern>`), lisibilité jugée par personne ; un nouveau thème ou une montée d'ECharts repassent par la revue.
  **Décisions ouvertes** : aucune question nouvelle au propriétaire ; Demandes 1 à 7 au coordinateur.

### Relance 1 (2026-11-19)

Partie de `claude/bao-6-graphiques` à `2a5b556`, suite à une relecture adverse indépendante (« conforme », corrections non
bloquantes). Contrôle des chevauchements (statique, `--chantier BAO-6`) au début : verdict « aucun chevauchement trouvé ».
Chaque correction a son essai, rouge d'abord (sorties gardées pendant la session), puis vert.

- **I1 — erreurs rattrapées [résultat vérifié]** : nouvelle fonction `startChart` (`src/renderer/components/chart/Chart.tsx:118`)
  qui crée, dessine et branche le clic dans un `try/catch` ; le geste du clic, le redessin au changement de thème
  (abonné de `subscribeTheme`) et le redessin au changement de données sont rattrapés aussi ; en cas d'erreur, l'instance est
  libérée et `failed` met l'état « failed » (`Chart.tsx:199-206`) : message « Le graphique n’a pas pu s’afficher ; les données
  sont dans le tableau. » et tableau ouvert. Une erreur de dessin dans l'abonné au thème n'interrompt plus les autres abonnés
  de `shell/theme.ts` (non modifié). Essai : `tests/unit-web/bao-6-graphiques.test.ts:179` (7 cas : création, premier dessin,
  branchement du clic, geste du clic, thème avec un second abonné réellement servi par `setThemeChoice`, redessin des données,
  cas normal). Rouge : `TypeError: startChart is not a function` (7 échecs).
- **I2 — montant négatif [résultat vérifié]** : `option.ts:48`, `min: (e) => Math.min(0, e.min)` pour les montants (0 gardé
  pour les pour cent). Essais : `bao-6-graphiques.test.ts:107` (rouge : `option.yAxis.min is not a function`) et rendu SVG réel
  `bao-6-echarts-rendu.test.ts:63` (axe gradué sous 0, « −… EUR » ; rouge avant correction).
- **I3 — e2e renforcé [résultat vérifié]** (`tests/e2e/bao-6-graphiques.spec.ts`) : la catégorie « Logiciel » de la méthode
  d'essai porte le libellé hostile `<img src=x onerror=alert(1)>` (l. 27-29) ; au survol du budget, l'info-bulle est visible et
  dit ce qui est affiché (« Matériel », « Montant prévu 10 000 € », « Montant engagé 12 500 € », puis la catégorie hostile
  **en clair** avec « Montant prévu 3 000 € »), aucun `img` créé, le libellé hostile aussi dans le texte SVG et dans le tableau
  existant (l. 177-192) ; sous `emulateMedia('print')`, compte d'info-bulles ≥ 1 exigé avant de les juger cachées (l. 200) ;
  au portefeuille, survol de la barre du projet hostile : info-bulle visible contenant le nom en clair et « 100 % », aucun
  `img` (l. 280-287). Ces vérifications nouvelles sont passées du premier coup (renforcement de preuve, pas de défaut trouvé).
- **I4 — honnêteté [fait]** : `docs/DEPENDENCIES.md:185-188` (revue BAO-6, § 4 c) reformulé : les avis de droits d'auteur
  sont portés par `THIRD_PARTY_NOTICES.txt` ; les en-têtes **ne sont pas** conservés dans le morceau minifié (relevé : 0
  occurrence de « Licensed to the Apache Software Foundation » dans `dist/renderer/assets/echarts-setup-*.js`). Guide ch. 6
  (`06-risques-budget.md:55-56`) et ch. 7 (`07-portefeuille.md:33-35`) : « Pas encore intégré ni vérifié sur le produit
  assemblé ; essayé sous Linux par le chantier (e2e `bao-6-graphiques.spec.ts`) ; Windows non vérifié. » (mes paragraphes
  seulement). [Point ouvert pour la revue des licences : juger si l'avis seul suffit pour la forme objet au regard du § 4 c.]
- **Mineur — formatter fonction [résultat vérifié]** : `option.ts:73` (libellé du repère). Essais
  `bao-6-graphiques.test.ts:98-102` (rouge : `expected 'string' to be 'function'`) et `bao-6-echarts-rendu.test.ts:60`
  (libellé `{a} {b}` affiché tel quel dans le SVG ; rouge avant correction).
- **Mineur — `aria-hidden` [fait]** : `Chart.tsx:82`, `aria-hidden="true"` sur le `<p class="sr-only">` cible
  d'`aria-describedby`. Essai `bao-6-graphiques.test.ts:152` ; ici le code a été changé avant l'essai (l'essai existant est
  devenu rouge, puis mis à jour) : pas d'essai rouge d'abord au sens strict pour ce point.
- **Mineur — tableau imprimé non coupé [résultat vérifié]** : `chart.css:19`, sous `@media print`,
  `.chart-data .table-wrap { max-height: none; overflow: visible; }`. E2e l. 202-203 : rouge avant correction
  (`["634.14px", "auto"]` reçu au lieu de `["none", "visible"]`), vert après.
- **Mineur — `LICENSE` lien symbolique [résultat vérifié]** : `scripts/licences-lib.mjs:176-177` (lien suivi s'il mène à un
  fichier, jamais à un dossier) ; essai `tests/unit/bao-6-echarts-adoption.test.ts:77` (rouge : texte absent de l'avis).
  **Ligne d'import touchée** (`licences-lib.mjs:3`, ajout de `statSync`), au-delà du passage borné de la fiche : à fusionner
  par l'orchestrateur avec la Demande 4 ; `SHIPPED` et `SCOPED_EXTERNAL` non touchés (fusion BAO-3 laissée à l'orchestrateur).

**Mutations tuées (relance)** : rattrapage du redessin retiré (`Chart.tsx`) → 2 échecs ; `try/catch` de création retiré → 3
échecs ; `min: 0` (avant correction) → 1 échec unitaire + 1 rendu ; formatter chaîne (avant correction) → 2 échecs ; règle
d'impression `.table-wrap` absente (avant correction) → e2e rouge. Chaque fichier rétabli.

**Commandes exécutées (décomptes recopiés de la sortie)** :
- `npx vitest run tests/unit/bao-6-echarts-adoption.test.ts` (rouge) : `Tests 1 failed | 16 passed (17)`.
- `npx vitest run tests/unit-web/bao-6-graphiques.test.ts tests/unit-web/bao-6-echarts-rendu.test.ts` (rouge) :
  `Test Files 2 failed (2)`, `Tests 11 failed | 47 passed (58)`.
- `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-6-graphiques.spec.ts`
  (rouge) : `1 failed` (`.table-wrap` à l'impression).
- Les trois fichiers BAO-6 (vitest, vert) : `Test Files 3 passed (3)`, `Tests 75 passed (75)`.
- Voisins (vitest : BAO-6 ×3, `licences-lib`, `bundle-net`, `paquet-sans-dependance-execution`, `migrations-frozen`,
  `b1-portee-pdfjs`, `ui-sombre-couleurs`, `ux-portefeuille-priorites`, `aud-3-filtres-accents`, `g46-filtres-ligatures`) :
  `Test Files 12 passed (12)`, `Tests 529 passed | 1 skipped (530)`.
- Essais lisant le guide ou `DEPENDENCIES.md` (16 fichiers) : `Test Files 16 passed (16)`, `Tests 210 passed (210)`.
- `npm run typecheck` : 0 erreur (après correction d'un `getComputedStyle` hors page dans l'e2e) ; `npm run lint:boundaries` :
  « Frontières d’architecture : conformes. » ; `npm run licenses` : code de sortie 0.
- `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-6-graphiques.spec.ts
  tests/e2e/finance.spec.ts tests/e2e/cockpit.spec.ts tests/e2e/dashboard.spec.ts tests/e2e/portfolio.spec.ts
  tests/e2e/baselines-cost.spec.ts tests/e2e/fin-b1-cout-references.spec.ts tests/e2e/ui-sombre-contrastes.spec.ts` :
  `9 passed` (relevés : clair texte SVG 7.64, axe 3.79 ; sombre 9.93, 5.33).
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-6` en fin : 2 « à examiner » (UC-18, UC-21, déjà
  connus), verdict « aucun chevauchement trouvé ».

**Limites** : `tests/unit` et `tests/unit-web` complets non relancés dans cette relance (seuls les fichiers touchés et voisins) ;
l'échec de dessin est prouvé par une fabrique simulée (essai unitaire), pas provoqué dans l'application construite ;
Linux seulement, Windows non vérifié ; pas encore intégré ni vérifié sur le produit assemblé.

### Relance 1, complément d'une seconde session (2026-11-19)

**Fait constaté** : deux sessions ont reçu la même relance 1 en parallèle, toutes deux parties de `2a5b556`. La seconde a
écrit ses propres corrections I1 à I4 et mineurs, puis trouvé au moment de pousser la relance ci-dessus (`370c744`) déjà
sur la branche. Pour ne pas fusionner deux implémentations des mêmes corrections (conflits dans chaque fichier, code en
double), **la version de `370c744` est gardée telle quelle** ; le travail de la seconde session reste sur une branche
locale de son conteneur (`bao-6-relance-1-session-parallele`, non poussée, perdue avec le conteneur). Seul ce qui manquait
à `370c744` est reporté ici.

- **I3, impression de l'info-bulle — trou dans la preuve [résultat vérifié]** : le compte ≥ 1 exigé sous
  `emulateMedia('print')` ne suffit pas. Au moment d'émuler l'impression, la souris est partie sur le résumé (clic qui
  referme le repli) et ECharts a **déjà** caché l'info-bulle : la règle `@media print` de `chart.css` n'était pas essayée.
  Mutation « `.chart-tooltip { display: none !important; }` retirée de `@media print` » sur `370c744` :
  `1 passed (4.8s)` (survivante). Correction (`tests/e2e/bao-6-graphiques.spec.ts:196-200`) : nouveau survol du
  graphique et info-bulle exigée visible juste avant l'impression, puis `budgetTip` exigée cachée (l. 206). Même mutation
  ensuite : `1 failed` (`toBeHidden`, `Expected: hidden`, `Received: visible`, l. 205). Règle rétablie, construction
  refaite, vert.
- Aucun autre fichier changé par ce complément (code produit, docs et autres essais : ceux de `370c744`).

**Commandes exécutées (décomptes recopiés de la sortie)** :
- `node scripts/build.mjs` (mutation) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-6-graphiques.spec.ts` :
  avant correction de l'essai `1 passed` ; après `1 failed`.
- `node scripts/build.mjs` (règle rétablie) puis `run-e2e.mjs` sur BAO-6 + `finance`, `cockpit`, `dashboard`, `portfolio`,
  `baselines-cost`, `fin-b1-cout-references`, `ui-sombre-contrastes` : une première série `1 failed`, `8 passed (34.0s)` —
  échec de `fin-b1-cout-references.spec.ts:77` (« strict mode violation » : deux boutons « Annuler » dans la boîte de
  dialogue), fichier hors BAO-6, sans graphique dans ce geste ; relancé seul trois fois : `1 passed` ×3 ; série complète
  relancée : `9 passed (35.5s)`. **Instabilité de cet essai voisin signalée, non corrigée (hors zone).**
- `npx vitest run tests/unit-web` (complet, non relancé par `370c744`) : `Test Files  313 passed (313)`,
  `Tests  3280 passed (3280)`.
- `npm run typecheck` : sortie 0 ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-6` en fin :
  « À examiner par la revue (2) », verdict « aucun chevauchement trouvé ».

**Point ouvert** pour le coordinateur : instabilité de `tests/e2e/fin-b1-cout-references.spec.ts:77` (un échec sur six
passages dans cette session, série d'avant la remise à niveau comprise).
