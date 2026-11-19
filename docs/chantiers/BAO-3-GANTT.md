# BAO-3 — Gantt complet avec SVAR React Gantt

- **Branche** : `claude/bao-3-gantt`
- **UC** : UC-16 (une vue de plus sur les mêmes éléments), UC-20 (jalons montrés sur le Gantt, en lecture) ; les lignes de base sont écartées au moment A (hors mission)
- **État** : actif — session lancée le 2026-11-18 (moment A, D-256) ; relance 1 le 2026-11-19 (marges au calendrier de la personne en charge,
  I1, I2, I4, mineurs) ; livré sur la branche, à intégrer et vérifier par l'orchestrateur
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Réponse du propriétaire du 2026-11-18 (D-255) : Gantt « SVAR React Gantt ». Ajouter une **vue Gantt complète**,
  à côté de la frise (`TimelineView.tsx`), sans la modifier :
  - barres des tâches et jalons ;
  - dépendances (liens `depends_on` existants) ;
  - déplacer une barre et l'allonger : la vue écrit les dates par les méthodes existantes (`items.update`, liens), et on peut annuler ;
  - chemin critique et marges, calculés sur le poste en jours de travail, par une aide nouvelle du noyau.

  Avant toute adoption, la licence de SVAR est vérifiée sur le paquet réel et écrite. Seule l'édition gratuite est permise
  (jamais l'édition PRO). La vue est accessible au clavier et au lecteur d'écran, en français, et suit le thème sombre.
  Preuves attendues : essais unitaires du calcul, e2e de la vue, guide.

## Résultats attendus

- Licence de `@svar-ui/react-gantt` lue **sur le paquet installé** (texte, empreinte SHA-256, licences de toutes les dépendances
  transitives) et écrite dans `docs/DEPENDENCIES.md` **avant** le commit qui ajoute le paquet ; `npm run licenses` passe.
- Une bascule « Frise | Gantt » dans chaque vue Planning de la méthode. La frise reste la vue par défaut et ne change pas.
- La vue Gantt montre les barres (période lue par `planningSpan`), les jalons, les flèches des dépendances et les jours non
  travaillés de l'équipe. Une barre se déplace ou s'allonge à la souris **et au clavier**. L'écriture passe par `items.update`
  et un message propose « Annuler ». Un lien fin → début se crée ou se retire par `links.create` / `links.delete`, avec
  « Annuler » aussi.
- Une aide nouvelle du noyau calcule le chemin critique et les marges (totale et libre) en jours de travail. Elle est pure et
  testée (rouges d'abord, au moins trois mutations tuées). La vue l'affiche : barres critiques marquées autrement que par la
  seule couleur, marge lisible en texte.
- Aucune requête hors du poste : zéro appel vers `cdn.svar.dev` ou un autre hôte, prouvé par e2e. Libellés en français, thème
  clair et thème sombre, contrôle au clavier, annonces au lecteur d'écran.
- Essais : unitaires (calcul, adaptateur des dates, garde de licence et de l'édition PRO), e2e de la vue sur le produit
  construit ; une section « Le Gantt » au guide, chapitre 4.

## Fichiers attribués (seuls modifiables)

- `src/core/domain/critical-path.ts`
- `src/renderer/features/projects/gantt/**`
- `tests/unit/bao3-*.test.ts`
- `tests/unit-web/bao3-*.test.ts`
- `tests/unit-web/bao3-*.test.tsx`
- `tests/e2e/bao3-*.spec.ts`
- `tests/fixtures/bao3/**`
- `docs/chantiers/BAO-3-GANTT.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/guide/04-projets-vues.md` : une section nouvelle « Le Gantt », placée sous « Les vues ». Aucune phrase existante
  sur la frise n'est modifiée.
- `docs/DEPENDENCIES.md` : une ligne au tableau « Autres composants » et un paragraphe de revue de SVAR React Gantt (version
  exacte, licence lue, empreinte, licences transitives, édition PRO exclue, polices, requêtes réseau). BAO-6 y ajoute aussi
  ses lignes (BAO-20 et BAO-23 sont des études sans code).

## Passages bornés

- `src/renderer/features/projects/ProjectPage.tsx` (zone COORD) : seulement la branche `case 'timeline'` de `renderView`
  (l. 58-59). Elle rend le composant de bascule de `projects/gantt/`, qui rend `TimelineView` **telle quelle** quand
  « Frise » est choisi. Seule autre ligne permise : l'import correspondant (l. 38).
- `package.json` (zone COORD) : une seule ligne ajoutée dans `devDependencies`, `"@svar-ui/react-gantt": "<version exacte>"`,
  sans `^` ni `~`. Rien dans `dependencies` (règle de D-226, essai `paquet-sans-dependance-execution`).
- `package-lock.json` (zone COORD) : seulement ce que `npm install --save-dev --save-exact` écrit pour ce paquet. Conflit
  attendu avec BAO-6 (seul autre chantier qui ajoute une bibliothèque) : l'orchestrateur régénère le fichier à l'intégration.
  Conflit **certain** avec l'autre chantier qui ajoute une bibliothèque (même ligne `SHIPPED` l. 13 de `licences-lib.mjs`,
  même fin de `SCOPED_EXTERNAL` l. 26 de `dependency-scopes.mjs`, verrou) : fais ton ajout normalement ; l'orchestrateur
  fusionne ces lignes à la main et régénère le verrou à l'intégration.
- `scripts/dependency-scopes.mjs` (zone COORD) : une entrée nouvelle dans `SCOPED_EXTERNAL` pour `@svar-ui/react-gantt` (et
  sa feuille de style si elle est importée), permise seulement sous `renderer/features/projects/gantt/`, plus une ligne de
  commentaire au-dessus.
- `scripts/licences-lib.mjs` (zone COORD) : ajouter `'@svar-ui/react-gantt'` dans le tableau `SHIPPED` (l. 13), rien d'autre.
  L'essai `tests/unit/licences-lib.test.ts` (l. 100-104) exige que toute portée de `SCOPED_EXTERNAL` y figure.
- `src/renderer/components/icons.tsx` (zone COORD), seulement si une icône manque : des lignes d'export nommées nouvelles. Les
  icônes de SVAR chargées par CDN ne sont pas employées.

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

## Précisions du moment A pour BAO-3

**Licence et paquet (à faire en premier, avant tout code de vue)**

- Lis `docs/conception/BRIQUES_LIBRES_2026-11-18.md` § 2.2 (l. 105-121), § 3 (l. 191-193), § 4 points 5 et 7, et l'annexe 5
  (`license.txt` de `@svar-ui/react-gantt@2.8.3`, MIT, XB Software). L'évaluation date du 2026-11-18. **Reconfirme sur le
  paquet réellement installé** : texte de `license.txt` et son empreinte, champ `license` de chacun des paquets `@svar-ui/*`
  et des autres transitifs (28 relevés), pair React (le produit est en React 19.3).
- Épingle une version exacte. La 2.8.3 a été publiée le 2026-11-17, la veille de l'évaluation. Si tu choisis une autre version,
  dis pourquoi au journal.
- **Édition gratuite seulement.** Les types publics exposent `criticalPath`, `schedule` et `baselines`, qui sont des fonctions
  PRO. Le code ne s'en sert jamais : le calcul vient du noyau. Écris deux gardes dans `tests/unit/bao3-*.test.ts` :
  - aucun paquet PRO ni commercial de SVAR dans `package-lock.json` ;
  - aucune de ces trois propriétés dans les sources de `projects/gantt/`.
- `npm run licenses` (fermeture de `SHIPPED`) et le contrôle après regroupement (`scripts/bundle-net.mjs`, appelé par
  `node scripts/build.mjs`) doivent passer. `dist/THIRD_PARTY_NOTICES.txt` reprend le texte MIT tout seul : vérifie-le.

**Hors ligne, polices, thème**

- La CSS de SVAR charge Open Sans (et des icônes) sur `cdn.svar.dev`, même avec `fonts={false}` [V, BAO-0]. La politique de
  contenu (`src/renderer/index.html` l. 7 : `font-src 'self' data:`) bloque la requête, mais la tentative existe quand même.
  - N'importe pas cette feuille telle quelle. Emploie la variante sans police, ou une feuille propre dans `projects/gantt/`.
  - Garde les polices du produit (`styles.css` l. 86). Si une police est embarquée, sa licence (OFL-1.1, hypothèse) va dans
    les avis de licence : demande-le au coordinateur.
  - Essai : aucune chaîne `cdn.svar.dev` dans `dist/`. L'e2e relève toute requête qui ne vise pas le poste.
- Thème : uniquement les jetons de `src/renderer/styles.css` (`:root` et `:root[data-theme='dark']`, l. 93-95 ;
  `shell/theme.ts` pose `data-theme`). Les variables de SVAR sont redéfinies dans `projects/gantt/gantt.css`. N'emploie pas les
  thèmes « Willow » codés en dur de SVAR. Aucune ligne de `styles.css` n'est modifiée.

**Français et accessibilité**

- SVAR n'a pas de traduction française du Gantt (seulement `en` et `cn` ; `fr` existe pour le cœur) [V]. Écris tous les
  libellés dans `projects/gantt/gantt-messages.ts`. Les dates s'affichent avec `formatDateFr` (`core/domain/dates.ts`).
- L'essai de BAO-0 a relevé une violation « critical » `aria-valid-attr-value` et un en-tête vide [V]. Corrige-les. Le dépôt n'a
  pas axe-core : ne l'ajoute pas. Prouve les attributs par e2e, ou par `tests/unit-web/bao3-*`.
- Au clavier, chaque barre se déplace et s'allonge d'un jour de travail par touche. Propose des raccourcis du même genre
  qu'Alt + flèches dans le Kanban (`UC16.ordre-cartes`) et dis-les dans le guide. Chaque changement est annoncé dans une zone
  `aria-live`, et le bouton « Annuler » doit être atteignable au clavier.
- Ajoute une liste lisible au lecteur d'écran, qui donne pour chaque ligne : début, fin, durée en jours de travail, marge,
  « critique » et prédécesseurs. Le dessin seul ne suffit pas.

**Données et écritures : réutilise l'existant (règle CH-12)**

- Période d'un élément : `planningSpan` (`src/core/domain/workday-spans.ts` l. 67-74), la même règle que la frise
  (`TimelineView.tsx` l. 55-63). Ne crée pas une seconde règle.
  - **Piège** : `planningSpan` remplace un rôle absent par l'autre (`start` ← `due`/`date`) et remet dans l'ordre deux dates
    inversées. Pour écrire, lis les clés réelles des rôles avec `findType` / `roleDate` (`core/domain/method-model.ts` l. 6
    et 35). Pour l'échéance, emploie `dueKeyOf` (`core/domain/automation-dates.ts` l. 168).
  - Un type sans rôle `start` ne peut pas être allongé : dis-le à l'écran. Un élément qui n'a qu'une date (rôle `date`, ou
    type du trait `milestone`, `core/contracts/method.ts` l. 287) est un **jalon**.
- Jalons de phase : `plannedEnd` de `phases.overview` (`entities.ts` l. 454-455). Lecture sans trace par `callIfAllowed`
  (`components/permissions.ts` l. 80), comme `ProjectPage.tsx` l. 106-112. Ces jalons sont **en lecture** dans le Gantt : leurs
  dates se changent dans l'onglet Phases (UC-20, `PhasesTab.tsx`).
- Dépendances : liens `depends_on` (`DEPENDENCY_KIND`, `src/core/portfolio/dependencies.ts` l. 15). `fromId` dépend de
  `toId` (`entities.ts` l. 650-658). Lis-les par `links.list` (`kind: 'depends_on'`). Écris-les par `links.create` /
  `links.delete` : le serveur refuse déjà les cycles (`backend/modules/core/links.ts` l. 135). Le lien n'a **pas de type** :
  le Gantt ne crée que des liens fin → début et désactive les trois autres types de SVAR (`s2s`, `e2e`, `s2e`). Une dépendance
  vers un autre projet est montrée comme une mention et n'entre pas dans le calcul.
- Écriture des dates : `items.update` avec `rev` (`core/contracts/api/core.ts` l. 484-491). L'historique du projet l'inscrit
  déjà. Pour « Annuler », suis le modèle de `automation-undo.ts` (l. 86-93) : relire par `items.get`, comparer à la valeur
  écrite, et réécrire l'ancienne avec le `rev` frais ; sinon, dire pourquoi on ne peut pas annuler. Aucune méthode nouvelle,
  aucun contrat modifié.
- Droits : `decisionFor` / `callIfAllowed` (`components/permissions.ts` l. 59-92), `projectWritable` (`core/domain/
  project-writable.ts` l. 13) et `isCopy` (`projects/copy-text.ts`). Dans une copie, un projet en lecture ou sans le droit
  `items.update`, le Gantt est en lecture seule, avec une phrase qui le dit. Il ne fait aucun appel pour vérifier un droit.
- Jours de travail de l'équipe : `usePlanDays` / `loadPlanDays` (`projects/views/use-plan-days.ts`). Importe-les sans les
  modifier. L'écran ne calcule jamais les jours d'une personne : les hachures viennent seulement de `planning.workdays`.
- Filtre commun des vues : `useViewFilter` (`projects/views/use-shared-filter.ts`), comme la frise (l. 46). Importe-le, ne
  le modifie pas.
- **Piège des dates** : SVAR travaille avec des objets `Date`. Convertis par `dayNumber` / `fromDayNumber`
  (`core/domain/dates.ts`) en jour local, jamais par `toISOString` (décalage UTC). La fin d'une barre SVAR est peut-être
  exclusive, alors que la frise compte la fin incluse (hypothèse à vérifier sur le paquet) : un essai de l'adaptateur le fixe.

**Calcul du chemin critique et des marges (`src/core/domain/critical-path.ts`, nouveau)**

- Fonction pure : aucune base, aucune horloge, aucune exception. Les problèmes sont rendus comme des données.
  - Entrée : tâches (id, début, fin, jalon), liens fin → début, `WorkCalendar`.
  - Sortie, pour chaque tâche : début et fin au plus tôt, début et fin au plus tard, marge totale, marge libre (en jours de
    travail), « critique ».
  - Sortie aussi : liste des écartés (sans dates, cycle, lien vers un autre projet) et retards sur une dépendance (marge
    négative).
- Réutilise `countWorkdays`, `addWorkdays`, `isWorkday` (`core/domain/workdays.ts` l. 236-285) et `workdayGap`
  (`workday-spans.ts` l. 210-219). Pas de nouvelle façon de compter les jours. Le calcul **ne déplace aucune date** : même
  principe que `step-durations.ts` l. 1-4. Aucun recalcul automatique des successeurs.
- Calendrier : celui de l'**équipe** du projet (`calendarFor(null, …)`, `core/domain/workcal-resolve.ts` l. 142, comme
  `use-plan-days.ts`). Si le calendrier n'est pas lu, aucune marge n'est affichée et une phrase le dit (jamais de repli sur
  les jours du calendrier). Voir la question 2.
- Éléments annulés (catégorie d'état) : hors du calcul. Éléments terminés : gardés avec leurs dates. C'est une proposition :
  dis-la à l'écran et au guide.
- Essais `tests/unit/bao3-chemin-critique.test.ts` : chaîne simple ; branches parallèles ; jalon ; week-end et jour fermé
  au milieu ; demi-journée ; tâche isolée ; dépendance violée (marge négative) ; cycle venu des données ; calendrier absent.
  Valeurs attendues **écrites à la main**, jamais recalculées par la fonction essayée.

**Frise et chantier UI-FRISE**

- UI-FRISE (même vague) change deux couleurs de la frise. Ne touche à aucun de ces fichiers :
  - `TimelineView.tsx`, `TimelineControls.tsx`, `TimelinePrintDialog.tsx` ;
  - `timeline-*.ts`, `timeline-*.css` ;
  - `view-display-memory.ts` ;
  - `core/domain/timeline-scale.ts`, `core/documents/timeline-print.ts`.
  Le choix « Frise | Gantt » est gardé en session par un petit état propre à `projects/gantt/`.
- La frise reste la vue par défaut. Les e2e qui ouvrent « Planning » (par exemple `plan-pdf-frise`, `cal-planning-*`,
  `phases`) doivent rester verts sans changement. Rejoue au moins `plan-pdf-frise.spec.ts` et `cal-planning-comptes.spec.ts`.
- `features/projects` ne peut importer qu'à l'intérieur de `features/projects` (`scripts/check-boundaries.mjs` l. 122-126).
  C'est pourquoi la vue vit sous `projects/gantt/` et non sous `features/gantt/`.

**Inventaires et listes figées**

- Aucune méthode nouvelle, aucune table, aucune migration. Donc **rien à ajouter** dans :
  - `src/backend/modules/sync/recovery-fields.ts` ;
  - `tests/integration/recovery-fields-inventory.test.ts` et `tests/integration/f3b-garde-inventaire.test.ts` ;
  - `tests/unit/migrations-frozen.test.ts` ;
  - `tests/integration/connectors-portees.test.ts` ;
  - `src/core/access/catalog.ts` (aucun bloc BAO-3, aucun groupe).

  Si un besoin de méthode apparaît, arrête-toi et écris une demande.
- Essais d'autres zones qui figent une liste touchée par tes passages, à rejouer :
  - `tests/unit/licences-lib.test.ts` (cohérence `SCOPED_EXTERNAL` / `SHIPPED`) ;
  - `tests/unit/paquet-sans-dependance-execution.test.ts` ;
  - `tests/unit/bundle-net.test.ts` ;
  - `tests/unit/b1-portee-pdfjs.test.ts` (même mécanisme de portée).

  S'il en devient un rouge pour une raison légitime, écris une demande : c'est l'orchestrateur qui l'adapte.
- Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-3`.

## Demandes au coordinateur

1. **Avis de licence incomplet pour 7 `nom@version` livrés** (`scripts/licences-lib.mjs`, `noticesText`, zone COORD). **Traitée à la relance 1**
   par le passage borné accordé (liste fermée `SVAR_WITHOUT_LICENSE`, voir le journal). Compte exact : 10 noms `@svar-ui/*` installés (12
   `nom@version`) n'ont aucun fichier de licence ; 7 `nom@version` d'entre eux sont livrés (regroupés). Ces paquets `@svar-ui/*`
   sont MIT d'après leur `package.json` mais **n'embarquent aucun fichier de licence** : `core-locales@2.6.2`, `grid-locales@2.7.6`,
   `lib-dom@0.14.2` et `@0.12.2`, `lib-react@1.3.0` et `@1.3.1`, `lib-state@1.10.1`. `dist/THIRD_PARTY_NOTICES.txt` écrit pour eux
   « (aucun fichier de licence dans le paquet) » ; la MIT demande de joindre l'avis. Proposition : pour ces seuls paquets, reprendre le
   texte MIT de XB Software d'un paquet frère (`@svar-ui/react-gantt/license.txt`, SHA-256 `fea7a9fb…99d6`), sous une liste fermée
   (nom et version) ; ou une décision différente du coordinateur. Rien n'a été changé dans `licences-lib.mjs` hors de la ligne `SHIPPED`.
2. **Conflits attendus à l'intégration** (annoncés par la fiche) : ligne `SHIPPED` de `scripts/licences-lib.mjs`, fin de `SCOPED_EXTERNAL`
   de `scripts/dependency-scopes.mjs`, `package.json` (une ligne en `devDependencies`) et `package-lock.json` (31 entrées `@svar-ui/*` et
   `date-fns` écrites par `npm install --save-dev --save-exact @svar-ui/react-gantt@2.8.3`) : à fusionner et à régénérer avec BAO-6.
3. **Cartes de sources** : `dist/renderer/assets/GanttView-*.js.map` contient la chaîne `cdn.svar.dev` (texte source de
   `@svar-ui/react-core` et `react-editor`, jamais exécuté). Le code construit (`.js`, `.css`, `.html`) n'en contient aucune, et les cartes
   sont exclues du paquet livré (`electron-builder.yml` : `'!dist/**/*.map'`) ; l'e2e le vérifie. Si le coordinateur veut zéro occurrence
   même dans `dist/*.map`, il faut un réglage de `vite.config.mts` (zone COORD), par exemple des cartes sans `sourcesContent`.
4. **Premier morceau d'interface chargé à la demande** : `PlanningSwitch` charge la vue Gantt par `lazy(() => import('./GanttView'))`,
   d'où un fichier `dist/renderer/assets/GanttView-*.js` (291 Kio, 92 Kio compressés) et `GanttView-*.css` (52 Kio, 8 Kio compressés) à
   côté de `index-*.js`. Le paquet principal ne porte pas SVAR. Chargement vérifié depuis `file:` par l'e2e (politique de contenu inchangée).

## Questions au propriétaire

1. **Où voir le Gantt ?** — **Réponse du propriétaire (2026-11-18, D-256, mot pour mot) : « Bascule dans Planning »** (conforme à ce qui est
   livré). Proposition retenue pour avancer : une bascule « Frise | Gantt » dans chaque Planning, la frise
   restant affichée par défaut. Autre choix possible : un onglet « Gantt » séparé dans « Travail », ce qui demande de toucher
   la navigation du projet (zone COORD) et les e2e de navigation.
2. **Calendrier du calcul des marges.** — **Réponse du propriétaire (2026-11-18, D-256, mot pour mot) : « Ceux de la personne en charge il
   faut que sa reste le plus près de la réalité ».** Réalisé à la relance 1 **sans lecture serveur nouvelle** : la lecture existante
   `loadDueDays` (CH-12) rend les jours de chaque personne. (Proposition d'origine : les jours de l'équipe du projet.)
3. **Liens typés et recalcul.** — **Réponse du propriétaire (2026-11-18, D-256, mot pour mot) : « Oui, à prévoir »** : un chantier
   suivant, **hors de la relance 1** (rien de fait ici). La mission couvre les liens fin → début, sans décalage et sans recalcul automatique (le lien du
   noyau n'a pas de type). Faut-il ouvrir plus tard une suite pour les quatre types de lien avec décalage et le décalage
   automatique des successeurs ? Cette suite changerait le contrat des liens.
4. **Règles du calcul (propositions écrites à l'écran et au guide, à confirmer)** : éléments annulés hors du calcul ; éléments terminés
   gardés avec leurs dates ; « au plus tôt » = dates prévues (rien n'est repoussé) ; critique = marge totale nulle ou négative ; la fin du
   projet est la fin prévue la plus tardive des éléments calculés ; un jalon dure 0 jour, à la fin de sa journée ; le filtre d'affichage ne
   change pas le calcul (tous les éléments datés du Planning y entrent).
5. **Geste à la souris** : glisser une barre la décale d'un nombre de jours du **calendrier** (une case = un jour), alors que le clavier
   décale d'un jour de **travail**. Faut-il aligner la souris sur les jours de travail (sauter les week-ends à la dépose) ? — **Relance 1 :
   la dépose s'aligne sur les jours de travail de la personne en charge** (consigne de l'orchestrateur, suite à la réponse 2).

## Journal

2026-11-18 — fiche écrite au moment A (D-256).

2026-11-18 — session BAO-3 (moment A). Fichiers, preuves, limites ci-dessous ; l'orchestrateur intègre et vérifie sur le produit assemblé.

**UC couverts (partiellement, sur la branche)** : UC-16 (vue Gantt, une vue de plus sur les mêmes éléments, filtre commun) ; UC-20 en
lecture (jalons d'étape `plannedEnd` montrés, jamais modifiés). Lignes de base : hors mission.

**Licence (avant le paquet)** : `@svar-ui/react-gantt@2.8.3` installé d'abord à part, puis dans le dépôt ; `license.txt` lu (MIT, XB Software,
SHA-256 `fea7a9fb3122f697765242e0e61c9313024b10c82f5cc1ea8d67e7f63de899d6`) ; 31 copies installées, toutes MIT [corrigé à la relance 1 :
30 copies `@svar-ui/*` (25 noms dont `react-gantt` lui-même, 27 `nom@version` : `lib-dom` et `lib-react` en deux versions, `lib-dom@0.12.2` en
trois copies et `lib-react@1.3.1` en deux) et `date-fns` 3.6.0 ; « 24 paquets » comptait les dépendances sans `react-gantt`] ; pair React `>=18` satisfait par 19.3. Revue écrite et commitée dans `docs/DEPENDENCIES.md`
(commit `4ded5d9`) **avant** le commit du paquet (`41b7526`). Version 2.8.3 gardée (dernière au registre, celle de l'évaluation). Faits
nouveaux relevés sur le paquet : `"productTrial": true` dans son `package.json` ; les composants de thème de `@svar-ui/react-core`
posent un lien vers `cdn.svar.dev/fonts/wxi/wx-icons.css` ; l'éditeur de `@svar-ui/react-editor` charge CodeMirror et TinyMCE sur des
serveurs extérieurs : rien de cela n'est employé ni présent dans le code construit.

**Fichiers attribués créés** : `src/core/domain/critical-path.ts` ; `src/renderer/features/projects/gantt/` (`GanttView.tsx`,
`PlanningSwitch.tsx`, `planning-mode.ts`, `gantt-dates.ts`, `gantt-model.ts`, `gantt-write.ts`, `gantt-messages.ts`, `gantt.css`,
`gantt-switch.css`) ; `tests/unit/bao3-chemin-critique.test.ts`, `bao3-adaptateur-gantt.test.ts`, `bao3-ecriture-gantt.test.ts`,
`bao3-garde-licence.test.ts` ; `tests/unit-web/bao3-bascule-gantt.test.ts` (`.test.ts` : la configuration n'inclut pas `.test.tsx`) ;
`tests/e2e/bao3-gantt.spec.ts` ; cette fiche.
**Fichiers partagés (ajouts seulement)** : `docs/DEPENDENCIES.md` (une ligne au tableau « Autres composants », un paragraphe de revue) ;
`docs/guide/04-projets-vues.md` (section « Le Gantt » à la fin de « Les vues », aucune phrase sur la frise modifiée).
**Passages bornés** : `ProjectPage.tsx` (l. 38 : import `PlanningSwitch` à la place de `TimelineView` ; l. 59 : `case 'timeline'` rend
`PlanningSwitch`) ; `package.json` (une ligne `"@svar-ui/react-gantt": "2.8.3"` en `devDependencies`) ; `package-lock.json` (écrit par
npm) ; `scripts/licences-lib.mjs` (`SHIPPED`) ; `scripts/dependency-scopes.mjs` (une entrée et son commentaire). `icons.tsx` non touché.
Aucun fichier de la frise ni d'UI-FRISE touché ; aucune méthode, table, migration ni contrat nouveau.

**Choix de réalisation** : fin exclusive de SVAR vérifiée dans `@svar-ui/gantt-store` (`inclusiveEnd` ne change que l'affichage de la
grille) ; l'adaptateur ajoute un jour. Seule `@svar-ui/react-gantt/style.css` est importée (sans `@font-face` ni adresse) ; variables
`--wx-*` redéfinies sur les jetons du produit ; grille de SVAR masquée (`columns={false}`) : les en-têtes vides et attributs ARIA relevés
par BAO-0 n'apparaissent plus (e2e). Gestes de SVAR interceptés (`api.intercept` rend `false`) : la vue écrit par `items.update` /
`links.create` / `links.delete`, puis les données relues redessinent ; éditeur, ajout, suppression et réordonnancement de SVAR refusés ;
liens autres que fin → début refusés avec une phrase. Bascule flottante à droite du bouton « Filtrer » (aucune ligne de plus : essai t8 à
1280×813). Calendrier des marges : `loadTeamCalendar` (équipe du projet). Libellés SM-27 : « jalon d'étape », onglet « Étapes et jalons ».

**Vérifications exécutées et résultats**
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-3` : au début et à la fin, « aucun chevauchement trouvé » (une note
  préexistante « UC-16 dans plusieurs fiches »).
- Calcul, rouges d'abord : `npx vitest run tests/unit/bao3-chemin-critique.test.ts` sur une ébauche → 12 échecs sur 12 ; puis 12 sur 12.
  Mutations tuées (6) : `critical: totalFloat <= 0` → `< 0` (10 échecs) ; `Math.min` → `Math.max` au passage arrière (7) ; marge libre sans
  successeur → 0 (2) ; rang avant le premier début `1 - k` → `-k` (1) ; retard `gap < 0` → `<= 0` (2) ; boucle sur soi ignorée (1).
- Adaptateur, écritures, garde (essais écrits après le code ; leur pouvoir est prouvé par mutations, 8 tuées) : fin SVAR `+ 1` retiré (2
  échecs) ; `getTime() - 1` retiré (2) ; sens du lien inversé (2) ; contrôle « début non écrit » retiré (1) ; comparaison avant annulation
  retirée (1) ; `rev` frais remplacé (1) ; `criticalPath={null}` ajouté à la vue (1) ; `all.css` importée (1).
- Un seul vitest à la fois : essais BAO-3 et listes figées (`licences-lib`, `paquet-sans-dependance-execution`, `bundle-net`,
  `b1-portee-pdfjs`) : 9 fichiers, 78 réussis. Essais voisins (Planning, guide, mots, frontières) : 33 fichiers, 602 réussis, 1 ignoré
  (préexistant). `tests/unit` + `tests/unit-web` en entier : 819 fichiers réussis ; **5 fichiers rouges (15 essais)**, dont
  `e-methode-mots` (mes libellés « phase », **corrigé**, 96 sur 96 ensuite) et 14 essais du lecteur ONE WebAssembly
  (`one-wasm-component`, `one-wasm-parity`, `formats-pieces`, `formats-matrix`) **rouges à l'identique sur `claude/scr-integration`**
  (arbre de travail séparé, même commande) : composant facultatif non préparé ici, sans lien avec BAO-3. 72 ignorés (préexistants).
- `npm run typecheck` : propre. `npm run lint:boundaries` : conformes. `npm run licenses` : code 0, `@svar-ui/*` et `date-fns` contrôlés.
- `node scripts/build.mjs` : réussi (47 paquets regroupés) ; contrôle après regroupement sans écart.
- e2e (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …` après construction) : `bao3-gantt.spec.ts` 2 sur 2 (bascule, barres,
  flèches, hachures, liste des marges comptées à la main, Alt + flèches et Alt + Maj + flèches, glisser à la souris, liens par le
  formulaire et le bouton « × », « Annuler » au clavier, retards, attributs ARIA, aucun texte anglais, thème sombre, choix gardé, aucune
  requête hors du poste avec preuve que l'écoute voit le morceau chargé ; produit construit sans `cdn.svar.dev` hors `.map`, avis MIT de
  SVAR présent). Rejoués sans changement : `plan-pdf-frise`, `cal-planning-comptes`, `cal-planning-references`, `phases`,
  `t8-planning-echelle-couloirs` (4), `t8-comptes-limites` (2), `tl1-tableau-libre-dates` (4), `tl3-comptes-limites`,
  `tl3-filtres-complets` (4), `tl3c-export-vues` (6) : tous verts. Un rouge rencontré en cours (`t8 … tient à 1280×813`, la bascule
  ajoutait une ligne) a été corrigé par la bascule flottante, puis rejoué vert.
- Poids : vue Gantt chargée à la demande, +92 Kio de JS et +8 Kio de CSS compressés.

**Limites** : la lecture seule (copie partielle, projet non modifiable, compte sans `items.update`) est écrite dans le code et les phrases
mais **non prouvée par e2e** ; les barres du dessin de SVAR sont focalisables sans nom accessible (la liste est le chemin clavier et
lecteur d'écran) ; pas d'axe-core (non ajouté, consigne) ; pas de zoom ni d'échelle au choix (un jour par case de 32 px) ; un lien vers
un élément du projet hors de la vue est écarté du calcul et non dessiné ; une dépendance vers un autre projet est une mention ; la souris
décale en jours du calendrier (question 5) ; aucun essai sous Windows.

**Décisions ouvertes** : questions 1 à 5 ci-dessus ; demandes 1 à 4 au coordinateur.

2026-11-19 — **Relance 1** (réponses du propriétaire du 2026-11-18, D-256, reportées aux questions 1, 2, 3 et 5). Partie de `claude/bao-3-gantt`.

**Réponses du propriétaire (mot pour mot)** : emplacement : « Bascule dans Planning » (conforme) ; calendrier des marges : « Ceux de la
personne en charge il faut que sa reste le plus près de la réalité » ; liens riches (décalage, recalcul) : « Oui, à prévoir » (un chantier
suivant, **pas** dans cette relance : rien de fait).

**1. Marges au calendrier de la personne en charge (fait)** — aucune méthode serveur nouvelle (CH-12), aucun contrat modifié.
- Noyau `src/core/domain/critical-path.ts` : `CriticalPathTask.calendar?` (l. 36, repli sur `input.calendar`) ; `calOf` (l. 248) ; passage
  arrière **en dates** (l. 278 et suivantes : fin au plus tard = dernier jour de travail de la tâche au plus tard à la fin du projet et avant le
  début au plus tard de chaque successeur, le jour même pour un jalon ; début au plus tard = durée − 1 jours de travail de la tâche en arrière) ;
  marges par `workdayGap` sur le calendrier de la tâche (`gap`, l. 295) ; retard compté sur le calendrier du prédécesseur (l. 300). Les rangs
  sur un seul calendrier (R0) ont disparu. Calendrier de l'équipe absent : `no_calendar`, comme avant.
- Modèle `gantt-model.ts` : `assignee: assigneeOf(def, item)` (`core/reminders/compute.ts`) sur les lignes (l. 105) et les tâches du calcul (l. 142).
- Jours de chaque ligne : `gantt-row-days.ts` (nouveau ; nommé ainsi parce que la garde PRO interdit le mot `calendars` dans les sources de la vue)
  `rowDaysOf(responsable, loadDueDays…, équipe)` : responsable vide → équipe ; nom sans ligne → jours de base (`calendarFor` via `dueDaysFrom`) ;
  jours de la personne illisibles (droit `workcal.people` absent, lecture en échec) → équipe **avec la mention « jours de l'équipe : jours de X
  non lus »** ; équipe non lue → aucun calendrier, aucune marge. Origine dite sur chaque ligne (colonne « Jours comptés », `GanttView.tsx` l. 376).
- Vue `GanttView.tsx` : requête `loadDueDays(me, aujourd'hui, projet)` à côté de `loadTeamCalendar` (l. 63 ; gardé pour les hachures et le
  repli ; résultat enveloppé dans un objet, sinon React prend la fonction rendue pour une fonction de mise à jour : défaut vu par l'e2e, corrigé) ;
  calcul avec le calendrier de chaque ligne (l. 83-92) ; Alt + flèches d'un jour de travail de la personne (l. 154) ; **dépose à la souris
  alignée** sur ses jours (`dropShift`, `gantt-dates.ts` l. 76 ; vue l. 198-200).
- Guide `docs/guide/04-projets-vues.md`, « Le Gantt » : marges aux jours de la personne en charge, colonne « Jours comptés », repli et mention,
  chaîne et retard, dépose alignée, appuis enchaînés, échec qui garde « Annuler », dépendances vers un autre projet dans les deux sens. Le guide ne
  parlait pas de « lecture serveur nouvelle » (c'était la question 2 de cette fiche, réécrite).

**2. I1 (fait)** — `gantt-write.ts` : `writeDates` et `undoChange` transmettent l'`Item` rendu par `items.update` (`onSaved`, l. 46-58) ;
`GanttView.tsx` le garde (`saved`, l. 103) et part du plus récent des deux `rev` (`currentItem`, l. 108) ; un refus ou un échec passe par
`say` (l. 99) et **garde l'annulation précédente**. E2e : le second Alt + → est envoyé dans le même tour que l'annonce du premier (observateur de
la zone `aria-live`), donc avant la relecture de la liste ; puis un échec (lien vers soi) laisse « Annuler », qui défait le second geste seulement.

**3. I2 (fait)** — règles extraites dans `gantt-rights.ts` (nouveau ; `ganttRights`, `isReadonly`, `readOnlySentence`) et employées par la vue
(l. 72 et 74). Essai `tests/unit-web/bao3-lecture-seule.test.ts` : copie et projet non modifiable sans aucune lecture de droit, droit absent ou
« selon l'élément » (`partial`) → aucune écriture de date, phrases exactes. E2e : **projet clos** (`projects.close`) → phrase « Ce projet n'est
pas modifiable… », ni formulaire de lien, ni raccourcis, Alt + → refusé par la phrase, aucune date écrite. Copie et compte d'équipe sans droit :
prouvés par l'essai `unit-web`, pas par e2e (limite).

**4. I4 licences (fait, passage borné accordé)** — `scripts/licences-lib.mjs` : liste fermée `SVAR_WITHOUT_LICENSE` (l. 184, 7 `nom@version`)
et `svarBorrowedText` (l. 195) ; `noticesText` l'emploie seulement quand le paquet n'a aucun fichier (l. 215). `dist/THIRD_PARTY_NOTICES.txt`
porte pour ces sept le texte MIT de XB Software lu dans `@svar-ui/react-gantt/license.txt`, avec la mention de la reprise ; plus aucune
« (aucun fichier de licence dans le paquet) » dans l'avis construit (compté : 0 ; 7 reprises). Compte exact (corrigé dans
`docs/DEPENDENCIES.md`, paragraphe de revue, et dans la demande 1) : 30 copies `@svar-ui/*` installées (25 noms, 27 `nom@version`) ; 15 noms
avec `license.txt` ; 10 noms (12 `nom@version`) sans fichier ; 7 `nom@version` sans fichier livrés. L'écart 7/10 venait de là. Le « 31 copies »
du journal est juste (30 + `date-fns`), mais « 24 paquets » excluait `react-gantt` : corrigé dans l'entrée du 2026-11-18. Essais :
`tests/unit/bao3-avis-licence.test.ts` (empreinte, liste exacte, texte pour chacun, paquet hors liste ou autre version inchangé, présence réelle
dans la fermeture) ; e2e « produit construit » (chaque bloc `@svar-ui/*` de l'avis a un texte MIT ; reprises = exactement les sept).

**5. Mineurs (faits)**
- Politique de contenu : l'e2e relève aussi `securitypolicyviolation` (`bao3-gantt.spec.ts` l. 37-39, vérifié vide l. 221). Limite : aucun
  témoin positif (provoquer une violation ajouterait une requête hors du poste à l'essai).
- `PlanningSwitch.tsx` l. 19 : enfant `PlanningSwitchFor` à clé projet + vue, état remis à zéro au changement de Planning (essai `unit-web`).
- `gantt-model.ts` l. 126 : la dépendance sortante vers un autre projet était calculée mais pas montrée ; section « Dépendances vers un autre
  projet » sous la liste (`GanttView.tsx` l. 495, phrases `externalPred` / `externalSucc`), essai du modèle mis à jour.
- `GanttView.tsx` l. 192 : `init` lit `live.current.ctx.method.definition` (plus de `def` figé à la première exécution).
- Icônes `wxi-*` : `gantt.css` l. 111-121, toute icône de SVAR masquée sauf le bouton qui retire un lien choisi sur le dessin, qui porte « × »
  et le nom « Retirer le lien » (texte de remplacement CSS). E2e : aucune icône `wxi-*` affichée vide ; le bouton se trouve par son rôle et son nom.
  `icons.tsx` non touché (SVAR ne prend pas de composant d'icône à cet endroit).

**Fichiers** : attribués — `src/core/domain/critical-path.ts` ; `src/renderer/features/projects/gantt/` (`GanttView.tsx`, `PlanningSwitch.tsx`,
`gantt-dates.ts`, `gantt-messages.ts`, `gantt-model.ts`, `gantt-write.ts`, `gantt.css`, nouveaux `gantt-row-days.ts` et `gantt-rights.ts`) ;
`tests/unit/bao3-adaptateur-gantt.test.ts`, nouveaux `bao3-marges-personne.test.ts`, `bao3-relance1.test.ts`, `bao3-avis-licence.test.ts` ;
`tests/unit-web/bao3-bascule-gantt.test.ts`, nouveau `bao3-lecture-seule.test.ts` ; `tests/e2e/bao3-gantt.spec.ts` ; cette fiche. Partagés (mes
propres lignes seulement) : `docs/guide/04-projets-vues.md` (section « Le Gantt ») ; `docs/DEPENDENCIES.md` (mon paragraphe de revue SVAR, phrase
des fichiers de licence). Passage borné : `scripts/licences-lib.mjs` (I4). Rien d'autre ; ni `.github/`, ni `package.json`, ni verrou.

**Commandes exécutées (décomptes recopiés des sorties)**
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-3`, au début et à la fin : « Verdict : aucun chevauchement trouvé » (une
  note préexistante « UC-16 figure dans les fiches de PIL, UI-FRISE, BAO-23, RES-PERS2, BAO-3 »).
- `npm ci` (conteneur neuf) : « added 406 packages ».
- Rouges d'abord : `npx vitest run tests/unit/bao3-marges-personne.test.ts` sur le noyau d'avant et une aide `rowDaysOf` vide → « Tests 12 failed |
  3 passed (15) » ; après le remaniement : avec `bao3-chemin-critique.test.ts`, « Tests 27 passed (27) » (les 12 cas d'origine inchangés).
- Mutations tuées (une à la fois, fichier restauré après) : retard compté sur l'équipe → 1 échec ; calendrier de la tâche ignoré → 7 ;
  jalon successeur traité comme une tâche → 2 ; début au plus tard avec la durée au lieu de durée − 1 → 6 ; mention de repli supprimée → 1 ;
  dépose sans alignement → 1 ; avis sans texte repris → 2 ; droit « selon l'élément » accepté → 1 ; `rev` rendu non transmis → 1. Sur le produit
  construit : la vue ignore l'élément rendu → e2e rouge (« Cet élément a été modifié entre-temps. ») ; un échec efface « Annuler » → e2e rouge.
  Une première version de l'e2e I1 (second appui après l'annonce) **ne tuait pas** la mutation : remplacée par l'envoi dans le même tour.
- `npx vitest run tests/unit/bao3-*.test.ts tests/unit-web/bao3-*.test.ts` : en cours de route « Tests 54 passed (54) », puis les nouveaux
  fichiers : `bao3-relance1` 5 sur 5, `bao3-lecture-seule` 4 sur 4, `bao3-avis-licence` 4 sur 4 (avec `licences-lib.test.ts` : 22 sur 22).
- `npx vitest run tests/unit tests/unit-web` (un seul vitest) : « Test Files 4 failed | 824 passed | 2 skipped (830) », « Tests 14 failed | 10065
  passed | 1 expected fail | 72 skipped (10152) ». Les 4 fichiers rouges sont ceux du lecteur ONE WebAssembly (`one-wasm-component`,
  `one-wasm-parity`, `formats-pieces`, `formats-matrix`), rouges à l'identique sur `claude/scr-integration` au lancement : sans lien avec BAO-3.
- Essais BAO-3 et listes figées (`licences-lib`, `paquet-sans-dependance-execution`, `bundle-net`, `b1-portee-pdfjs`), après la fiche :
  « Test Files 13 passed (13) », « Tests 106 passed (106) ».
- `npm run typecheck` : propre. `npm run lint:boundaries` : « Frontières d'architecture : conformes. » `npm run licenses` : code 0.
- `node scripts/build.mjs` : « Build terminé : dist/ (47 paquets regroupés…) ».
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao3-gantt.spec.ts tests/e2e/plan-pdf-frise.spec.ts
  tests/e2e/cal-planning-comptes.spec.ts tests/e2e/t8-planning-echelle-couloirs.spec.ts tests/e2e/phases.spec.ts` : « 10 passed (29.1s) »
  (`bao3-gantt` 3 sur 3, dont le nouvel essai « marges et gestes aux jours de la personne en charge (vendredi chômé), deux Alt + → enchaînés, projet
  clos en lecture seule »).

**Limites** : repli « jours de X non lus » prouvé par essai unitaire seulement (l'e2e est hors équipe, où tout compte lit les jours des
personnes) ; lecture seule d'une copie et d'un compte sans droit prouvée par `unit-web`, pas par e2e ; aucun témoin positif de l'écoute
`securitypolicyviolation` ; les hachures restent celles de l'équipe (l'écran ne hachure pas par personne) ; la lecture des jours des personnes
se fait en plus de celle de l'équipe (deux lectures de `workcal`) ; aucun essai sous Windows. Liens riches : hors relance (réponse 3).

**Décisions ouvertes** : question 4 (règles du calcul, propositions) ; demandes 2 à 4 au coordinateur (la demande 1 est traitée) ; chantier
suivant des liens typés avec décalage et recalcul (réponse 3, à inscrire par l'orchestrateur). Fusion avec BAO-6 (`echarts` dans `SHIPPED` et
`SCOPED_EXTERNAL`) : à la main par l'orchestrateur ; `SVAR_WITHOUT_LICENSE` est un ajout à côté de `SHIPPED`, sans toucher sa ligne.
