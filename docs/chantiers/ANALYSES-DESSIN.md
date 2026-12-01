# ANALYSES-DESSIN — Ishikawa et matrice de décision « au choix : tableau ou dessin », choix gardé par personne

> **Décisions du propriétaire (mot pour mot)**
> - 2026-11-20, D-264, question 1 : « les deux laisser le choix a l'utilisateur celons ces préférences » ; ligne « À faire » :
>   « BAO-22 (dessin au choix : chantier à part ; onglet « Analyses » selon la méthode) » (fiche BAO-22 l. 369-390).
> - 2026-11-27, dessin de la matrice (question 6 de BAO-22, l. 404-408) : « les deux on laisse le choix a l'utilisateur ».
>   Effet : la matrice se dessine **en barres des scores ou en grille colorée**, au choix de la personne, gardé comme le choix
>   « Tableau / Dessin ». Aucune question ouverte. *(Orchestrateur, moment A, D-274.)*

> **Recalage (coordination, 2026-11-27)** : depuis `b379be875`, aucun fichier cité n'a bougé, sauf le guide 06 (section « ## Analyses du projet » à la l. 838) et `src/core/diagrams/whiteboard-svg.ts` (relance 2 du tableau blanc, non touché ici). *(Orchestrateur, moment A, D-274.)*

Légende : **[V]** vérifié sur `b379be875` ; **[P]** proposition ; **[O]** point ouvert ; **[H]** hypothèse.

- **Préalables** (R-AD2) *(Orchestrateur, moment A, D-274.)* :
  1. chantier **inscrit au registre par la coordination** (tableau des chantiers, état « prévu » ; entrées CH-257 et CH-258) ;
  2. `node scripts/controle/check-overlaps.mjs --chantier ANALYSES-DESSIN` → « aucun chevauchement trouvé » ;
  3. BAO-22 R-1 et sa relance 1 intégrées [V, D-266] ; SCHEMAS T0 à T4 intégré [V, D-260] ;
  4. aucune session BAO-22 (étape 3) ouverte en même temps ; aucun autre titulaire du contrat `ui.*` pendant AD-1.
  TABLEAU-BLANC TB-3 : sans effet (aucun fichier commun ; le code compile avant et après TB-3).
- **Branche** : `claude/analyses-dessin`, depuis la tête de `claude/orch-sauvegarde` au lancement (choix de la coordination : même base que les autres sessions D-274).
- **UC** : ceux de BAO-22 (UC-17, UC-18, UC-19) ; aucun UC ne décrit ces dessins ; aucun UC clos.
- **État** : prévu ; aucune question ouverte. **Lancement** : après l'intégration de BAO-22 étape 3 (session en cours, titulaire de `src/renderer/features/analyses/**`), préalable 4 ci-dessus. *(Orchestrateur, moment A, D-274.)*
- **Niveau** : **niveau 1, Opus 5.5, effort moyen** — confirmé par la coordination (grille D-274 : ni droit, ni donnée personnelle, ni impression ; le contrat `ui.*` reçoit un format fermé de plus, sous un seul titulaire). *(Orchestrateur, moment A, D-274.)*
  - Raison : le dessin passe par l'écrivain SVG durci, dans une `<img>`, et la préférence est un document d'interface fermé.
    Ni droit, ni donnée personnelle nouvelle, ni impression.
  - Signalé par la relecture (R-AD7) : AD-1 change un contrat partagé (`ui.*`), et AD-2 dessine des textes qui peuvent venir
    d'un autre poste, répliqués avec l'analyse.
- **Mission** : sur une Ishikawa et une matrice de décision, choisir « Tableau » ou « Dessin » ; pour la matrice dessinée,
  choisir « Barres des scores » ou « Grille colorée ». Les deux choix sont **gardés par personne**, en préférence
  d'affichage, jamais dans les données de l'analyse. Le dessin est **une vue calculée** des mêmes données : aucune seconde
  source, rien de rangé. Le tableau reste la vue par défaut et reste toujours atteignable.
  **Hors mission** : PDF, SVG ou PNG exportés du dessin ; sorte nouvelle dans `src/core/diagrams/model.ts` ; réemploi du
  tableau blanc ; modification de `components/chart/**` (CH-136).

## Résultats attendus (étapes, chacune livrable seule)

**AD-1 — préférence d'affichage (sans dessin).**
- Portée nouvelle `analyses`. Document strict :
  `{ format: 'project-os/ui-analyses', version: 1, views: { ishikawa?: 'table' | 'drawing', decision_matrix?: 'table' | 'drawing' }, matrixDrawing?: 'bars' | 'grid' }`.
  Clé inconnue refusée. Valeurs par défaut : `table` ; `bars` si « Dessin » est choisi sans précision.
- Choix **par sorte d'analyse, pour la personne** [P, réversible].
- Lecture et écriture par `callIfAllowed`. L'écriture suit `writesTo`, comme `use-project-marks.ts` (l. 27, l. 66) :
  `ui.setPreferences` pour l'espace, `ui.setStationPreferences` pour le poste. Sur un poste « station », `ui.setPreferences`
  répond `FORBIDDEN` (`src/backend/modules/ui/service.ts` l. 137-147).
- Sans compte choisi (`accountKey` ou `writesTo` nul), la bascule vaut pour la session seulement, et l'écran le dit.
- Un échec d'écriture est dit, et la vue reste choisie pour la session (R-AD1). *(Orchestrateur, moment A, D-274.)*
- Écran : boutons à bascule au clavier (`aria-pressed`) ; pour la matrice dessinée, une seconde bascule
  « Barres / Grille ».

**AD-2 — Ishikawa dessinée.**
- Aide pure `src/core/analyses/ishikawa-drawing.ts` : `IshikawaData` (`analyses/model.ts` l. 181-185) devient un **modèle
  `mindmap` existant**.
  - L'effet est la racine, à droite ; les familles sont posées en alternance au-dessus et au-dessous ; les causes sont les
    enfants de leur famille.
  - Positions bornées par `DIAGRAM_LIMITS` ; au plus 613 nœuds (`ISHIKAWA_FAMILIES_MAX` l. 44, `ISHIKAWA_CAUSES_MAX` l. 45).
- **Nettoyage du dessin (B-AD2)** : chaque texte passe par une aide pure `drawingLabel` de `src/core/analyses/`, **même règle**
  que `cleanLabel` (`features/diagrams/model-ops.ts` l. 18-26) :
  - contrôles, sauts de ligne et séparateurs Unicode en espaces ; espaces réunies ; texte rogné ;
  - au plus `DIAGRAM_LIMITS.labelChars`, coupé entre deux signes ;
  - en plus, « … » quand le texte est raccourci ; l'écran dit alors « texte complet dans le tableau ».
  Jamais en silence ; les données ne changent pas. Un **essai de parité** compare `drawingLabel` à `cleanLabel` sur le même
  jeu : contrôles, `\r\n`, `U+2028`, espaces, 299 à 302 signes, caractère hors du plan de base à la borne. Seul écart admis
  et nommé : le « … » final. Le noyau n'importe rien de l'écran.
- Le dessin garde la **copie validée** : `const checked = checkDiagram(m); if (checked.kind !== 'mindmap') throw …;` puis
  `diagramSvg(checked)` et `diagramOutline(checked)`. Ce motif compile après TB-3 (vérifié par la relecture) et avant TB-3,
  où le type est déjà étroit (R-AD4). *(Orchestrateur, moment A, D-274.)*
- Écran : `<img alt="…">` dont la source est `data:image/svg+xml` construite depuis le SVG du noyau (`img-src 'self' data:`,
  `src/renderer/index.html` l. 7 ; même chemin que `png-export.ts` l. 32-40). Aucun `innerHTML`, aucun React Flow. Le plan
  textuel est affiché sous l'image.
- Limite à dire : pas d'arête centrale au trait près ; liens directs de chaque famille vers l'effet.

**AD-3 — matrice dessinée, les deux formes au choix** [Décision du 2026-11-27].
- **Barres des scores** : enveloppe de BAO-6 (`components/chart/Chart.tsx`), depuis `weightedScores`
  (`src/core/domain/weighted-score.ts` l. 89 ; score en pour cent, l. 9 et l. 63-64). Le sens du critère est déjà compté par
  l'aide.
  - **CH-12** : le modèle de graphique a la même forme que `scoreChartModel` (`features/portfolio/priorities/model.ts`
    l. 44-56, BAO-17) : `unit: { kind: 'percent' }`, `horizontal: true`, `missing` qui reprend le texte du tableau pour une
    option sans score. Aucune seconde règle de mise en forme (R-AD5). *(Orchestrateur, moment A, D-274.)*
  - Une option incomplète montre le texte du tableau, jamais 0. La phrase « Ce score
  aide à comparer ; il ne décide pas. » est visible.
- **Grille colorée** : options en lignes, critères en colonnes. Teinte par la **valeur de la note dans le sens du critère** :
  `(note − min) / (max − min)`, inversée pour « plus haut = moins bien », règle de `weighted-score.ts` l. 8, lue depuis l'aide
  et jamais recalculée à part. La **note reste écrite** dans la case, avec le sens dans l'en-tête de colonne. Note absente :
  case neutre « — ». Jetons `--analysis-…` clair et sombre ; contraste du texte vérifié. Composant `MatrixGrid.tsx`.

## Fichiers attribués (tous nouveaux)

- `src/core/analyses/ishikawa-drawing.ts`, `drawing-label.ts`, `view-preference.ts`.
- `src/renderer/features/analyses/AnalysisViewToggle.tsx`, `IshikawaDrawing.tsx`, `MatrixBars.tsx`, `MatrixGrid.tsx`,
  `analyses-dessin.css`.
- `tests/unit/analyses-dessin-*.test.ts`, `tests/unit-web/analyses-dessin-*.test.ts(x)`,
  `tests/integration/analyses-dessin-*.test.ts`, `tests/e2e/analyses-dessin-*.spec.ts`, `tests/fixtures/analyses-dessin/**`.
- `docs/chantiers/ANALYSES-DESSIN.md`.
- Fichiers nouveaux dans les dossiers de BAO-22 (actif) : attribution double, **CH-257** (même schéma que CH-141).
  *(Orchestrateur, moment A, D-274.)*

## Passages bornés (rien d'autre)

- `src/renderer/features/analyses/IshikawaContent.tsx` et `DecisionMatrixContent.tsx` (BAO-22) : appel de la bascule et de la
  vue dessinée, plus l'import. Annonce P-6 au journal de BAO-22.
- **Contrat `ui.*` (zone U, `ERGO.contrat-ui`, intégré) — B-AD1, entrée CH-258** *(Orchestrateur, moment A, D-274.)* :
  - `src/core/ui/layout.ts` : schéma strict `AnalysesViewSchema` et son type ; un membre de `UiDocumentSchema` (l. 84) ; la
    portée `analyses` dans `uiScopeSchema` (l. 19) ; un cas dans `documentFitsScope` (l. 91-98) ;
  - `src/core/contracts/api/ui.ts` : l. 13 (import du type) et l. 44-48 (un membre `{ scope: 'analyses'; data: AnalysesView; … }`
    de `UiPreferenceEntry`) ;
  - une ligne au journal § 8 de `docs/CONTRACTS.md` ; un seul titulaire le temps du passage.
- `src/backend/modules/ui/**` : aucun passage attendu [H, prouvé par l'essai d'intégration] ; sinon, une demande.
- `src/renderer/styles.css` : jetons `--analysis-…` dans les deux blocs, clair et sombre (ajout seul).
- **Fichier partagé** `docs/guide/06-risques-budget.md` : les sessions BAO-8 y ajoutent des sections sous « Budget » (fiche
  BAO-8 l. 96, l. 143). Ajout seul, sous « ## Analyses du projet » (l. 838 ; l. 778 à `b379be875`) : un paragraphe « Tableau ou dessin », annoncé au
  journal de la fiche ; l'orchestrateur fusionne (R-AD3). *(Orchestrateur, moment A, D-274.)*
- **Non touchés** : `src/core/diagrams/**`, `components/diagram/**`, `features/diagrams/**`, `print-html.ts`,
  `documents.ts`, `components/chart/**`, `weighted-score.ts`, `catalog.ts`, `recovery-fields.ts`, `package.json`.

## Règles

Celles des chantiers de D-259 (fiche BAO-22). En plus :
- le dessin lit seulement les données validées de l'analyse ; la préférence n'entre ni dans l'analyse ni dans sa réplication ;
- aucun SVG écrit à la main : seul le chemin du noyau écrit le SVG ;
- aucune règle Exempleville (les « 6 M » restent une proposition modifiable) ;
- e2e sur le produit assemblé, onglets par `ongletProjet`, projet sur une méthode `pret.*` (R-1).

## Essais (rouges d'abord ; au moins trois mutations par étape)

- `analyses-dessin-1-preference` (unité) : document admis ; format, portée ou clé inconnus refusés ; valeurs par défaut.
  Intégration : écriture et relecture par compte ; un autre compte ne voit pas la préférence.
- `analyses-dessin-2-ishikawa` (unité) : positions écrites à la main ; 613 nœuds admis ; effet vide lu « (sans titre) » ;
  `<script>` gardé en texte.
- `analyses-dessin-2-parite` (unit-web) : `drawingLabel` comparé à `cleanLabel` (B-AD2), jeu ci-dessus, écart « … » nommé.
- `analyses-dessin-3-matrice` (unité) : barres égales aux scores de `weightedScores` ; option incomplète en « — » ; grille
  inversée pour un critère « plus haut = moins bien » ; note écrite dans chaque case.
- unit-web : bascules au clavier, `aria-pressed`, tableau atteignable ; aucun `innerHTML`.
- e2e `analyses-dessin-parcours` : Ishikawa en dessin, matrice en barres puis en grille ; relance de l'application, choix
  retrouvés ; zéro requête hors du poste ; aucune violation de la politique de contenu.
- Intégration (R-AD1) : écriture sur un poste « station » par `ui.setStationPreferences`, relue après relance ; sans compte
  choisi, aucune écriture tentée (aucun refus inscrit au Journal).
- Mutations, trois par étape au moins, chacune tuée et sa sortie au journal (R-AD6) :
  - AD-1 : préférence d'un autre compte lue ; clé inconnue admise ; cible « station » ignorée ;
  - AD-2 : contrôle non remplacé ; « … » absent ; famille sur la mauvaise branche ;
  - AD-3 : option incomplète à 0 ; score non lu de `weightedScores` ; phrase d'aide retirée ; et pour la grille, sens du
    critère ignoré.
  *(Orchestrateur, moment A, D-274.)*

## Ordre avec TABLEAU-BLANC et le contrat des documents

- Ne touche ni `model.ts`, ni `svg-writer.ts`, ni le contrat des documents : lançable avant, pendant ou après TB-3 (TABLEAU-BLANC
  l. 509-512 tenue).
- [O] 1 : une sorte `ishikawa` ne viendrait qu'après TB-3, au tour suivant du contrat des documents.
- [O] 2 : une vraie arête de poisson, sur `svg-parts.ts` après TB-3, seulement si AD-2 ne suffit pas.

## Demandes au coordinateur

- **AD-D1** : inscrire le chantier et l'attribution double (CH-257). **AD-D2** : accorder le passage sur le contrat `ui.*`
  (CH-258), avec sa ligne au journal § 8. *(Orchestrateur, moment A, D-274.)*

- **AD-D3** *(session du chantier, 2026-11-27)* : `tests/unit-web/bao22-pareto-ecran.test.ts` (« Ishikawa en lecture : … aucun
  bouton ni champ ») et `tests/unit-web/bao22-matrice-ecran.test.ts` l. 44 (`not.toMatch(/<button|<input|<select/)`) restent
  verts parce que la bascule n'est montrée qu'**une fois la préférence lue** (rendu statique : pas encore lue). Dans le produit
  assemblé, la lecture seule porte désormais deux boutons d'**affichage** (« Tableau », « Dessin »), aucun d'édition.
  Proposition : que BAO-22 précise ces assertions en « aucun bouton d'édition » (par exemple en excluant `[data-vue]` et
  `[data-dessin]`). Fichiers de BAO-22 : non touchés ici. Même cas pour `tests/unit-web/bao22-droits.test.ts` l. 145 (« éditeur de la
  matrice sans droit d'écrire … aucun bouton »), qui a rougi pendant AD-3 tant que la bascule s'affichait sur une lecture simulée : la bascule
  n'apparaît désormais que sur une **réponse réelle** de `ui.getPreferences` (lecture toujours permise, catalogue `always`).
- **AD-D4** *(session du chantier, 2026-11-27)* : guide 06, paragraphe « Limites » de « Analyses du projet » : la phrase « l'Ishikawa et la
  matrice de décision se lisent en tableaux, sans dessin » n'est plus vraie. Ajout seul tenu ici (paragraphe « Tableau ou dessin » ajouté) ;
  proposition : la retirer ou la remplacer par « le dessin de l'Ishikawa relie chaque famille directement à l'effet » à la fusion (R-AD3).

## Questions au propriétaire

Aucune : le dessin de la matrice est répondu le 2026-11-27 (« les deux on laisse le choix a l'utilisateur »).
*(Orchestrateur, moment A, D-274.)*

## Journal

- 2026-11-27 — fiche créée par la coordination (moment A, D-274) depuis le brouillon relu au niveau 3 (version 3). *(Orchestrateur, moment A, D-274.)*
- 2026-11-27 — **lancement** : BAO-22 étape 3 intégrée dans `integ-d274a` (`49a000aa5`, relue « conforme avec réserves », vérification
  complète à suivre) ; aucune session BAO-22 ouverte ; CH-257 et CH-258 tenus ; branche `claude/analyses-dessin` depuis `claude/orch-sauvegarde`. *(Orchestrateur, moment A, D-274.)*
- 2026-11-27 — **session du chantier, démarrage** : machine vérifiée (`node_modules` présent, Electron dans
  `node_modules/electron/dist`, `build/one` et `build/access` présents, `/usr/bin/bwrap` présent) ; clone superficiel approfondi
  (`git fetch --deepen=2000 origin claude/orch-sauvegarde`), base `990da057` lisible (`git cat-file -t` → `commit`).
  `node scripts/controle/check-overlaps.mjs --statique --chantier ANALYSES-DESSIN` (début) → « **Verdict : aucun chevauchement
  trouvé** » (signes CH-257 et CH-258 seulement, connus).
- 2026-11-27 — **AD-1 fait** (préférence d'affichage, sans dessin) :
  - contrat `ui.*` (CH-258, ajouts seuls) : `src/core/ui/layout.ts` (`ANALYSIS_VIEWS`, `MATRIX_DRAWINGS`, schéma strict
    `AnalysesViewSchema` et type `AnalysesView`, membre de `UiDocumentSchema`, portée `analyses` dans `uiScopeSchema`, un cas
    dans `documentFitsScope`) ; `src/core/contracts/api/ui.ts` (import du type, membre `scope: 'analyses'` de
    `UiPreferenceEntry`). La ligne du § 8 de `docs/CONTRACTS.md` reste à la coordination (non touché ici).
  - aide pure `src/core/analyses/view-preference.ts` : valeurs par défaut (`table`, puis `bars`), lecture de l'entrée
    `analyses`, changements sans modification en place, cible d'écriture (`preferenceTarget` : `writesTo`, `null` sans compte).
  - écran `src/renderer/features/analyses/AnalysisViewToggle.tsx` (+ `analyses-dessin.css`) : hook `useAnalysisView` (lecture
    et écriture par `callIfAllowed`, file unique, relecture avant écriture, `ui.setStationPreferences` pour un poste
    « station »), choix de la session gardé **par compte**, avis « vaut pour cette session seulement » sans compte, avis
    d'échec ; boutons natifs à bascule (`aria-pressed`). Branché aux contenus à AD-2 et AD-3.
  - `src/backend/modules/ui/**` : **aucun passage** — hypothèse prouvée par l'essai d'intégration (le service est générique).
  - Essais : rouges d'abord — `tests/unit/analyses-dessin-1-preference.test.ts` et
    `tests/integration/analyses-dessin-1-preference.test.ts` → « Cannot find module …/view-preference » (1 suite en échec
    chacun). L'essai unit-web `tests/unit-web/analyses-dessin-1-bascule.test.ts` a été écrit **après** le composant : son
    pouvoir est montré par les mutations M1 et M3 ci-dessous (écart à la règle « rouge d'abord », dit ici).
    Verts : unité 7/7, intégration 5/5, unit-web 9/9 ; avec les essais voisins du contrat `ui.*` (`ui-documents`, `bao-16-*`,
    `aud-8-trous`, `v2-6-personnaliser-*`, `ui-preferences`, `t9-marques-api`, `bao-16-tableau-de-bord`,
    `access-ui-precisions`) : 16 fichiers, **249/249** ; puis `corr-ui-portee`, `t9-sans-effet`, `access` : **37/37**.
  - Mutations, chacune tuée : M1 préférence de session d'un autre compte lue (clé `''` partout) → 1 échec sur 9 ; M2 clé
    inconnue admise (`views: z.object`) → 2 échecs sur 7 ; M3 cible « station » ignorée → 1 échec sur 9 ; M4 compte absent
    ignoré dans `preferenceTarget` → 1 échec sur 7.
  - `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d'architecture : conformes. »
  - Limites : l'interaction réelle au clavier est vérifiée par l'e2e d'AD-3 (pas de DOM simulé dans le dépôt) ; la ligne du
    § 8 de `docs/CONTRACTS.md` est à écrire par la coordination.
- 2026-11-27 — **AD-2 fait** (Ishikawa dessinée) :
  - noyau : `src/core/analyses/drawing-label.ts` (`drawingLabel`, `drawingLabelShortened` : règle de `cleanLabel`, « … » si
    raccourci, au plus 300 unités, coupe entre deux signes) ; `src/core/analyses/ishikawa-drawing.ts` (`ishikawaModel` : effet
    racine à droite, familles en alternance au-dessus et au-dessous, causes enfants de leur famille ; `ishikawaDrawing` :
    `checkDiagram` → `if (checked.kind !== 'mindmap') throw` → `diagramSvg(checked)` et `diagramOutline(checked)`). Aucun
    fichier de `src/core/diagrams/**` touché ; aucune sorte nouvelle.
  - écran : `src/renderer/features/analyses/IshikawaDrawing.tsx` (`<img>` en `data:image/svg+xml` depuis le SVG du noyau, texte
    de remplacement, plan textuel sous l'image, avis « texte complet dans le tableau », limite dite) ; passage borné dans
    `IshikawaContent.tsx` (import, appel de `useAnalysisView`, de la bascule et du dessin).
  - **Proposition (cas non écrit, choix prudent)** : en **saisie**, « Dessin » garde le formulaire et ajoute le dessin dessous ;
    le dessin lit la saisie **nettoyée comme à l'enregistrement** (`cleanIshikawa`) puis **validée par le schéma strict de
    BAO-22** (`ishikawaSchema`) ; un contenu refusé n'est pas dessiné (phrase dite). En lecture, le dessin remplace le tableau,
    que la bascule rend à tout moment.
  - **Proposition** : la bascule n'apparaît qu'une fois la préférence lue (jamais un faux état « pressé ») ; avant, la vue
    choisie dans la session ou le tableau s'affiche. Effet sur deux essais de BAO-22 : voir AD-D3.
  - Essais : rouges d'abord — `tests/unit/analyses-dessin-2-ishikawa.test.ts` (« Cannot find module …/ishikawa-drawing ») et
    `tests/unit-web/analyses-dessin-2-parite.test.ts` (« Cannot find module …/drawing-label »). `tests/unit-web/
    analyses-dessin-2-ecran.test.ts` écrit avant le branchement : rouge sur deux points (« innerHTML » trouvé dans un commentaire
    — motif d'essai corrigé en `.innerHTML|dangerouslySetInnerHTML` ; et `bao22-pareto-ecran` cassé par la bascule en lecture,
    corrigé par la proposition ci-dessus). Verts : AD-1 et AD-2 avec tous les essais `bao22-*` (unité et unit-web) :
    14 fichiers, **141/141** ; voisins (`ui-petite-fenetre-css`, `ui-charte-contrastes`, `schemas-*`, `bao-6-graphiques`,
    `changements-config`, `bao3-garde-licence`) : 20 fichiers, **271/271**.
  - Mutations, chacune tuée : M5 contrôle non remplacé → 3 échecs sur 9 ; M6 « … » absent → 4 sur 9 ; M7 famille sur la mauvaise
    branche → 1 sur 9 ; M8 cause rattachée à l'effet → 2 sur 9 ; M9 saisie dessinée sans nettoyage ni schéma → 2 sur 7.
  - `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « conformes ».
  - Limites : pas d'arête centrale au trait près (dit sous le dessin) ; l'écrivain du noyau coupe aussi un libellé long sur deux
    lignes dans sa boîte (« … » de `wrapLabel`) : le plan textuel et le tableau gardent le texte (raccourci seulement au-delà de
    300 signes dans le plan).
- 2026-11-27 — **AD-3 fait** (matrice dessinée, les deux formes au choix) :
  - `src/renderer/features/analyses/MatrixBars.tsx` : `matrixBarsModel` (même forme que `scoreChartModel` : `unit: { kind: 'percent' }`,
    `horizontal: true`, `missing` = texte du tableau « — », remarque = rang proposé ou état « Incomplète : … ») ; valeurs = scores de
    `scoreDecisionMatrix` (aide `weightedScores`) ; enveloppe `Chart` de BAO-6 (non modifiée) ; phrase « Ce score aide à comparer ; il ne décide
    pas. » au-dessus des barres.
  - `src/renderer/features/analyses/MatrixGrid.tsx` : `matrixGridModel` (teinte = `detail[].value` de `weightedScores` avec
    `MATRIX_SCORE_OPTIONS`, cinq teintes ; note écrite ; sens et poids dans l'en-tête ; « — » neutre) ; `validatedMatrix` (`cleanMatrix` puis
    `decisionMatrixSchema`).
  - `src/renderer/styles.css` (ajout seul, CH-258) : `--analysis-cell-text`, `--analysis-cell-empty`, `--analysis-cell-1` à `-5`, dans `:root` et
    dans `:root[data-theme='dark']`. Contraste du texte : clair de 7,21 à 14,45 : 1, sombre de 6,35 à 12,64 : 1 (vérifié par l'essai).
  - Passage borné dans `DecisionMatrixContent.tsx` (import, bascule, grille, propriété `bars` de `MatrixResult`).
  - **Proposition (cas non écrit)** : en lecture, chaque dessin remplace le tableau qu'il montre (barres ↔ tableau du score ; grille ↔ tableau des
    notes) : l'autre tableau reste, aucune information n'est perdue ; en saisie, les listes de notes restent et la grille vient en plus.
  - Essai `tests/unit-web/analyses-dessin-3-matrice.test.ts` (essai d'unité des modèles **et** rendus ; placé en unit-web parce que les modèles vivent
    dans les fichiers d'écran attribués, aucun fichier pur de matrice n'étant attribué au noyau). **Écrit après le code** : son pouvoir est montré
    par les mutations ci-dessous (écart à « rouge d'abord », dit ici). Vert : 10/10.
  - Mutations, chacune tuée : M10 option incomplète à 0 → 3 échecs sur 10 ; M11 score non lu de `weightedScores` (notes comptées) → 3 sur 10 ;
    M12 phrase d'aide retirée → 1 sur 10 ; M13 grille, sens du critère ignoré → 2 sur 10 ; M14 note non écrite dans la case → 1 sur 10.
  - **Rouge rencontré et corrigé** : `tests/unit-web/bao22-droits.test.ts` (« éditeur de la matrice sans droit … aucun bouton ») rougissait (1 sur
    624) ; la bascule n'apparaît plus que sur une réponse réelle de `ui.getPreferences` (voir AD-D3).
- 2026-11-27 — **vérifications de fin** (sorties réelles) :
  - `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d'architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier ANALYSES-DESSIN` (fin) → « **Verdict : aucun chevauchement trouvé** », mêmes
    signes qu'au début (UC partagés, CH-257, CH-258).
  - vitest (un à la fois) : `analyses-dessin-*` (unité, unit-web, intégration), tous les `bao22-*` (unité, unit-web, intégration), `ui-sombre-*`,
    `ui-frise-contraste`, `ui-charte-contrastes`, `ui-petite-fenetre-css`, `bao-6-graphiques`, `ui-documents`, `ui-preferences`, `t9-marques-api` :
    **32 fichiers, 720/720** ; guide (`bao8-mots-outil`, `cal-mots-depart`, `bao26-nivellement`, `*guide*`) : **10 fichiers, 104/104**.
    `ui-sombre-clair-identique` joué avec la base `990da057` lisible : vert.
  - `node scripts/build.mjs` → « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/analyses-dessin-parcours.spec.ts`
    → **1 passed** (Ishikawa en dessin, image chargée, plan textuel, bascule au clavier Maj+Tab / Entrée / Tab / Espace ; matrice en barres puis en
    grille ; préférence `analyses` relue par `ui.getPreferences` ; contenu et révision des analyses inchangés ; relance : choix retrouvés ; zéro
    requête hors du poste, aucune violation de la politique de contenu, aucune erreur de console, avant et après relance).
    `… run-e2e.mjs tests/e2e/bao22-analyses.spec.ts tests/e2e/bao22-dossier.spec.ts` → **5 passed**.
  - Guide 06 : paragraphe « Tableau ou dessin » ajouté sous « ## Analyses du projet », avant « Droits : » (ajout seul, R-AD3 ; voir AD-D4).
  - Annonce P-6 écrite au journal de `docs/chantiers/BAO-22-ANALYSE.md`.
- **Limites** : e2e sombre (`ui-sombre-contrastes.spec.ts`) non joué sur ces vues (contraste vérifié par l'essai d'unité sur les jetons) ; pas de
  DOM simulé : l'interaction au clavier est prouvée par l'e2e seulement ; le dessin de l'Ishikawa empile les causes (pas d'arête de poisson, [O] 2) ;
  les e2e d'un poste « station » et d'un espace sans compte choisi ne sont pas joués (couverts par l'intégration et l'unit-web) ; la ligne du § 8 de
  `docs/CONTRACTS.md` reste à la coordination. **UC** : aucun UC clos (UC-17, UC-18, UC-19 inchangés). Rien n'est annoncé « terminé » : intégration
  et vérification complète restent à la coordination.
- 2026-12-01 — Ligne du § 8 de `docs/CONTRACTS.md` (contrat `ui.*`, préférence `analyses`, AD-1) écrite par la coordination. *(Orchestrateur, D-274.)*
