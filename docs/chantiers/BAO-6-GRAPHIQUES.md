# BAO-6 — Graphiques avec ECharts

- **Branche** : `claude/bao-6-graphiques`
- **UC** : UC-18 (onglet « Budget »), UC-15 (encart « Budget » du tableau de bord), UC-21 (avancement du portefeuille)
- **État** : prévu — moment A du 2026-11-18 (D-256) ; passe à « actif » au lancement de la session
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

(aucune pour l'instant)

## Questions au propriétaire

(aucune)

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
