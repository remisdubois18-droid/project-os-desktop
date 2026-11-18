# BAO-3 — Gantt complet avec SVAR React Gantt

- **Branche** : `claude/bao-3-gantt`
- **UC** : UC-16 (une vue de plus sur les mêmes éléments), UC-20 (jalons montrés sur le Gantt, en lecture) ; les lignes de base sont écartées au moment A (hors mission)
- **État** : prévu — moment A du 2026-11-18 (D-256) ; passe à « actif » au lancement de la session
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

(aucune pour l'instant)

## Questions au propriétaire

1. **Où voir le Gantt ?** Proposition retenue pour avancer : une bascule « Frise | Gantt » dans chaque Planning, la frise
   restant affichée par défaut. Autre choix possible : un onglet « Gantt » séparé dans « Travail », ce qui demande de toucher
   la navigation du projet (zone COORD) et les e2e de navigation.
2. **Calendrier du calcul des marges.** Proposition : les jours de travail de l'équipe du projet. Autre choix : les jours de la
   personne responsable de chaque tâche, ce qui demande une lecture serveur nouvelle, car l'écran ne calcule jamais les jours
   d'une personne.
3. **Liens typés et recalcul.** La mission couvre les liens fin → début, sans décalage et sans recalcul automatique (le lien du
   noyau n'a pas de type). Faut-il ouvrir plus tard une suite pour les quatre types de lien avec décalage et le décalage
   automatique des successeurs ? Cette suite changerait le contrat des liens.

## Journal

2026-11-18 — fiche écrite au moment A (D-256).
