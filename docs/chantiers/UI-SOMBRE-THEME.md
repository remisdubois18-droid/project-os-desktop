# UI-SOMBRE — Thème sombre

- **Branche** : `claude/ui-sombre`
- **UC** : transversal (R-50, R-51 ; Q1)
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 2, Sonnet 5.5, effort moyen
- **Mission** : Ajouter un thème sombre complet : choix « Clair », « Sombre », « Comme le système », gardé par poste ; couleurs par variables CSS seulement (plus aucune couleur codée en dur dans les feuilles de style de l'interface) ; contrastes conformes (niveau AA) vérifiés écran par écran avec l'instrument existant (`tests/e2e/helpers/sm29-releves.ts`) ; captures du guide inchangées en thème clair. Ne change aucun comportement.

## Résultats attendus

Trois choix de thème, contrastes vérifiés sur tous les écrans principaux, guide (réglages de l'interface).

## Fichiers attribués (seuls modifiables)

- `src/renderer/styles.css`
- `src/renderer/shell/theme*.ts`
- `src/renderer/shell/theme*.tsx`
- `tests/unit-web/ui-sombre-*.test.ts`
- `tests/e2e/ui-sombre-*.spec.ts`
- `docs/chantiers/UI-SOMBRE-THEME.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/renderer/features/**/*.css sauf src/renderer/features/backup/** (valeurs de couleur remplacées par des variables, rien d’autre)
- src/renderer/components/viewer/viewer.css, src/renderer/shell/menu/*.css, src/renderer/shell/welcome-actions.css (couleurs)
- src/renderer/main.tsx (branchement du thème seulement)
- docs/guide/01-installer-demarrer.md (paragraphe « Thème »)

## Règles de la session (communes aux chantiers de D-253)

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

## Précisions du moment A pour UI-SOMBRE

- **Exclus** : `src/renderer/features/backup/**` (chantier SAV en cours) ; la sauvegarde sera reprise à l'intégration.
- **Ajoutés** : `src/renderer/components/viewer/viewer.css`, `src/renderer/shell/menu/*.css`, `src/renderer/shell/welcome-actions.css`,
  et le branchement du thème dans `src/renderer/main.tsx` (passage borné).
- **Le choix** se fait dans le panneau existant de personnalisation de l'interface ; il est gardé par les préférences
  d'interface existantes (`ui.*`) : si un contrat doit changer, demande.
- Ce chantier est **intégré en dernier** : les autres auront ajouté leurs styles en variables ; refais ton relevé de contrastes après eux.

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

- **Branchement du panneau** (acceptée par l'orchestrateur, relance 1 ; reste à faire à l'intégration) : `ThemeChoicePanel`
  (`src/renderer/shell/theme-panel.tsx`) n'est monté nulle part. Montage attendu dans `src/renderer/shell/menu/MenuCustomizer.tsx` :
  `import { ThemeChoicePanel } from '../theme-panel';` et `<ThemeChoicePanel />` **dans la fenêtre « Personnaliser le menu » (titre posé ligne 135),
  en première position, juste avant la section « Partir d’un modèle »** (`<section aria-labelledby="menu-templates-h">`). Le panneau rend un
  `<fieldset>` de légende **« Thème »** avec trois boutons radio **« Clair »**, **« Sombre »**, **« Comme le système »**. Le paragraphe du guide
  (`01-installer-demarrer.md`, « Thème : clair, sombre ou comme le système ») décrit exactement cela : si le montage est ailleurs ou libellé
  autrement, corriger le guide. Sans ce montage, le thème n'est choisissable que par le stockage local (`projectos.ui.theme` = `clair` | `sombre` | `systeme`).
- **Fond de la fenêtre native** (`src/main/main.ts:279`, `backgroundColor: '#f5f6f8'`, fichier d'un autre) : la promesse « sans flash » n'est pas tenue.
  Demande : choisir le fond de la fenêtre selon le choix du poste (par ex. lire le thème enregistré, ou `nativeTheme.shouldUseDarkColors` pour
  « Comme le système », et donner un fond sombre `#11151c` — valeur de `--bg` sombre — au démarrage) ; tant que ce n'est pas fait, un bref instant clair
  peut précéder le thème sombre. Limite écrite dans le guide.
- **Intégration en dernier** : les feuilles ajoutées depuis par les autres chantiers, et `features/backup/**` (exclu), doivent n'utiliser que les
  variables (`tests/unit-web/ui-sombre-couleurs.test.ts` le vérifie, hors `features/backup/**`) ; relever à nouveau les contrastes
  (`tests/e2e/ui-sombre-contrastes.spec.ts`) après leur intégration.
- Pages publiques (`public.html`, `public.tsx`, fond noir de diapositive posé en style) : non traitées, hors fichiers attribués.

## Questions au propriétaire

- Thème par défaut sans choix enregistré : « Clair » (comportement d'avant) retenu par prudence ; « Comme le système » serait l'alternative. À confirmer.
- Le choix est gardé **par poste** dans le stockage local de l'application (`projectos.ui.theme`), pas dans `ui.*` : aucun contrat touché. S'il doit
  suivre le compte, il faudra une préférence `ui.*` (contrat, `sync/recovery-fields.ts`) : à décider.

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 : session UI-SOMBRE (R-50, R-51 ; Q1 — transversal, aucun UC propre). Mise en œuvre, **à intégrer et vérifier sur le produit assemblé**.
  - **Fichiers créés (attribués)** : `src/renderer/shell/theme.ts` (choix, résolution, stockage par poste, application `data-theme`/`color-scheme`,
    suivi du système), `src/renderer/shell/theme-panel.tsx` (réglage « Thème », non monté : voir Demandes),
    `tests/unit-web/ui-sombre-theme.test.ts`, `ui-sombre-couleurs.test.ts`, `ui-sombre-panneau.test.ts`, `tests/e2e/ui-sombre-contrastes.spec.ts`.
  - **Fichiers modifiés (attribués)** : `src/renderer/styles.css` (jetons ajoutés au bloc clair ; bloc `:root[data-theme='dark']` ; couleurs locales
    remplacées par des variables), cette fiche.
  - **Ajouts aux fichiers partagés (annoncés)** : `src/renderer/main.tsx` — 3 lignes nouvelles (import et appel de `installTheme()`), aucune ligne
    existante modifiée ; `docs/guide/01-installer-demarrer.md` — paragraphe « Thème : clair, sombre ou comme le système » (7 lignes ajoutées, avant « Chercher partout ») ;
    couleurs remplacées par des variables (rien d'autre) dans `components/viewer/viewer.css` et dans `features/**/*.css` : communications, connectors, documents
    (documents, reuse), extensions, finance, imports, meetings, mounts, portfolio, projects/views (automation, board-models, calendar-week, kanban-labels,
    kanban-rules, kanban-select, timeline-days), recordings, reminders, risks, search, sharing, studio, workdays. `shell/menu/*.css` et
    `shell/welcome-actions.css` : aucune couleur codée en dur, rien changé ; `features/backup/**` : non touché (exclu).
  - **Repris de l'existant** : instrument de contraste `tests/e2e/helpers/sm29-releves.ts` (`releveContraste`), lancement `tests/e2e/app.ts`, classes
    `form-section`/`checkbox` du panneau. Aucune dépendance ajoutée.
  - **Décisions de conception (hypothèses, à confirmer)** : défaut « Clair » ; stockage local par poste (`projectos.ui.theme`) ; les pages de document
    (`--paper`, `--paper-text`) restent claires en thème sombre ; barre latérale déjà sombre, légèrement assombrie en thème sombre.
  - **Écarts au thème clair (à connaître, captures du guide)** : (1) les trois bordures rouges `#f1b8b2/#f1b8b1/#f3b8b2` sont fusionnées en une
    (`--danger-border`, 1/255 d'écart sur un canal) ; (2) deux fonds de barres de frise, au contraste insuffisant avec leur texte blanc (3,96 et 2,6),
    sont assombris : « à faire » `#5b7fc7`→`#4a6fb5`, « annulé » `#9aa3b0`→`#6b7686` ; (3) `risks.css` : `white` du `color-mix` devient `var(--surface)` (identique en clair).
    Hors ces points, les valeurs claires sont celles d'avant. **Les captures du guide n'ont pas été regénérées ni comparées** : à vérifier à l'intégration.
  - **Commandes et résultats** :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier UI-SOMBRE` : avant (verdict « aucun chevauchement trouvé ») ; fin : voir ci-dessous.
    - Essais rouges d'abord : `npx vitest run tests/unit-web/ui-sombre-theme.test.ts tests/unit-web/ui-sombre-couleurs.test.ts` avant mise en œuvre : 99 échoués, 57 réussis.
    - Vert : mêmes fichiers + `ui-sombre-panneau.test.ts` : 236 réussis, 0 échoué, 0 ignoré. Fichiers existants qui lisent des feuilles de style (6) avec les nôtres : 8 fichiers, 274 essais réussis.
    - Mutations tuées (4) : couleur en dur remise dans `finance.css` (1 échec) ; jeton `--row-hover` retiré du sombre (1 échec) ; `--muted` sombre rendu illisible (3 échecs) ;
      « Comme le système » qui ignore le système (1 échec) ; fichiers restaurés, retour à 235 réussis.
    - `npm run typecheck` : réussi. `npm run lint:boundaries` : conforme.
    - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/ui-sombre-contrastes.spec.ts --trace off` : 1 réussi, 0 échoué.
      Relevé : accueil (clair et sombre) 0 texte sous AA sur 31 ; 9 rubriques du menu (Mon travail, Projets, Réunions, Enregistrements, Modèles de documents, Méthodes,
      Sauvegarde et restauration, Toutes les rubriques, Aide) dans chaque thème : 0 sous AA (94 à 283 textes relevés par écran) ; « Comme le système » suit le système en direct ;
      « Sombre » ignore le système ; le choix est gardé à la réouverture du poste.
  - **Limites** : le contraste est relevé sur l'espace vide (écrans principaux, pas toutes les fenêtres ni tous les états : cartes, étiquettes, frises, fenêtres
    modales avec données non relevées en e2e ; les jetons de ces éléments sont couverts par les essais de valeurs) ; l'instrument ne mesure que le texte (pas les
    contours ni les icônes : contour de contrôle ≥ 3 vérifié sur les valeurs de jetons seulement) ; aucun contrôle visuel humain du thème sombre ; le panneau n'est pas monté
    (Demandes) donc le choix n'est pas atteignable par l'interface ; le guide décrit le réglage tel qu'il sera une fois monté ; pages publiques et `features/backup/**` non traitées ;
    Windows/macOS non essayés.
  - **Décisions ouvertes** : voir Questions au propriétaire (défaut, portée du choix) et Demandes au coordinateur (montage du panneau, relevé final après intégration).

### Relance 1 (2026-11-18) — suite de la relecture adverse « à corriger »

**Ce qui remplace le journal ci-dessus** : la section « Écarts au thème clair » de la première session est **caduque** — en clair, chaque valeur calculée est désormais celle de la base `990da057` (essai ci-dessous). Les deux fonds de frise sont revenus à `#5b7fc7` et `#9aa3b0` : leur texte blanc reste insuffisant en clair (3,96 et 2,6), **constat d'avant le chantier**, à trancher par le propriétaire (question ci-dessous) ; le sombre est conforme.

**Constats**
- **I1 — fait.** `--accent` n'est plus défini en clair (`styles.css:29`, commentaire) ; il l'est seulement en sombre (`styles.css:123`). Les quatre règles gardent leur repli d'origine, rétabli : `communications.css:9` (`var(--accent, currentColor)`, jamais modifié), `search.css` `.search-option.active` (`#1d4ed8`), `board-models.css` `.board-copy-progress > span` (`#2457c5`), `viewer.css` et `kanban-select.css` (`#2563eb`). `.portfolio-dot` : nouveau jeton `--swatch-border-soft` (0,2 en clair, `styles.css:51`), le jeton `--swatch-border` (0,25) restant pour les autres. Autres écarts que l'essai a révélés et qui sont corrigés : bordures rouges fusionnées → trois jetons exacts `--danger-border` `#f1b8b2`, `--danger-border-banner` `#f1b8b1` (`.banner-error`), `--danger-border-flag` `#f3b8b2` (`finance.css:18`, `portfolio.css:20`) ; frise `--timeline-todo`/`--timeline-cancelled` d'origine (`styles.css:53-54`).
- **I1 — essai** : `tests/unit-web/ui-sombre-clair-identique.test.ts` compare, déclaration par déclaration (couleurs, bordures, fonds, jetons résolus comme le navigateur, `var(--x, repli)` compris), les valeurs calculées du clair de **toutes** les feuilles de `src/renderer` (hors `features/backup/**`) à celles lues par `git show 990da057:…`. Rouge d'abord : 6 échecs sur 57, exactement les écarts ci-dessus (les quatre signalés, `.banner-error`, les deux barres de frise, `.finance-flag-danger`, `.portfolio-flag-danger`). `ui-sombre-couleurs.test.ts` : les replis `var(--x, valeur)` ne comptent plus comme couleur en dur ; `--accent` est déclaré « sombre seulement » (absent du clair, chaque emploi avec repli) ; l'exigence blanc sur frise ≥ 4,5 ne porte plus que sur le sombre (clair conservé tel qu'avant).
- **I2 — fait.** Tous les replis supprimés sont rétablis à l'identique (32 règles, ex. `viewer.css` : `var(--surface-2, #eee)` et `var(--surface-2, #f3f4f6)`). `documents.css:43` `.documents-preview` garde `color: var(--paper-text)` : **le sombre en a besoin** (la page reste blanche, le texte hérité serait clair) ; en clair elle vaut `--text` (`#1c2330`), donc rien ne change ; c'est la seule déclaration ajoutée admise par l'essai.
- **I3 — fait.** Aucune phrase « sans flash » n'existait dans le texte de la fiche ni du guide (elle ne figurait que dans la consigne de lancement) ; le commentaire de `theme.ts` (« avant le premier rendu ») est reformulé et la limite écrite : fiche (Demandes), guide (« Limite connue ») et `theme.ts`. Demande au coordinateur ajoutée : fond de la fenêtre native selon le choix du poste (`src/main/main.ts:279`).
- **I4 — fait côté fiche et guide.** Demande acceptée, montage laissé à l'orchestrateur ; emplacement et libellés exacts écrits dans « Demandes » (fenêtre « Personnaliser le menu », première position avant « Partir d’un modèle », fieldset « Thème », boutons « Clair », « Sombre », « Comme le système ») ; le paragraphe du guide (`01-installer-demarrer.md`) est réécrit pour correspondre mot pour mot.
- **Mineur — essais de `theme.ts`** : `ui-sombre-theme.test.ts` ajoute 7 essais directs (`installTheme` sans choix, avec choix, valeur inconnue ; `setThemeChoice` : application, stockage, abonnés ; « Comme le système » au démarrage et à chaque changement du système, « Sombre » indifférent ; sans stockage). Ils passent aussi sur l'ancien code (comportement déjà correct) ; seul l'essai suivant était rouge.
- **Mineur — événement `storage`** : `theme.ts:105` ; une seconde fenêtre qui change le choix (ou vide le stockage, clé nulle) est suivie ; une autre clé est ignorée. Rouge d'abord avec l'ancien `theme.ts` : 1 échec, 12 réussis (13) ; vert ensuite.
- **Mineur — « 236 puis 235 »** : vérifié en rejouant le commit `e950b0d` : 235 = `ui-sombre-theme` + `ui-sombre-couleurs` ; 236 = ces deux fichiers + `ui-sombre-panneau` (1 essai). Le « retour à 235 » du journal avait été relevé sur deux fichiers, pas trois : aucun essai perdu.

**Commandes exécutées (décomptes recopiés des sorties)**
- `node scripts/controle/check-overlaps.mjs --statique --chantier UI-SOMBRE` : début « aucun chevauchement trouvé » ; fin (après le journal) : « Verdict : aucun chevauchement trouvé ».
- `npm ci --ignore-scripts` (environnement vierge) : 375 paquets.
- Rouge : `npx vitest run tests/unit-web/ui-sombre-clair-identique.test.ts` : 6 échoués, 51 réussis, 0 ignoré (57). `npx vitest run tests/unit-web/ui-sombre-theme.test.ts` (ancien `theme.ts`) : 1 échoué, 12 réussis (13).
- Vert : les quatre fichiers `ui-sombre-*` (theme, couleurs, panneau, clair-identique) : **301 réussis, 0 échoué, 0 ignoré** (4 fichiers).
- Mutations tuées (4) sur les essais de valeurs du clair et de couleurs : `--accent` remis dans le clair (4 échecs) ; repli `#2457c5` retiré de `board-models.css` (2) ; `--swatch-border-soft` clair à 0,25 (1) ; `--timeline-todo` clair modifié (1) ; fichiers restaurés, retour à 287 réussis sur ces deux fichiers.
- Dix fichiers existants qui lisent des feuilles de style (toasts, T8, petite fenêtre, charte, extensions, D3, sm10, D2a) : **9 fichiers réussis, 1 échoué ; 125 réussis, 4 échoués, 0 ignoré (129)**. **Les 4 échecs sont dans `tests/unit/d2a-etiquettes-couleurs.test.ts`** (« palette des étiquettes : contrastes lus dans kanban-labels.css ») : il lit des valeurs hexadécimales littérales dans `kanban-labels.css` que la première session a remplacées par des variables. Régression de ce chantier, **non corrigée** : le fichier d'essai n'est pas attribué (voir Demandes) et rétablir des couleurs en dur contredirait la mission.
- `npm run typecheck` : réussi (sans erreur). `npm run lint:boundaries` : « Frontières d’architecture : conformes ».
- `node scripts/build.mjs` : « Build terminé ». `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/ui-sombre-contrastes.spec.ts --trace off` : **1 réussi**, 0 échoué ; relevé : 0 texte sous le seuil sur chacun des écrans relevés, dans les deux thèmes (accueil et 9 rubriques). Les relevés finaux et l'e2e complet restent à faire à l'intégration, en dernier.

**Demandes au coordinateur (nouvelles)**
- `tests/unit/d2a-etiquettes-couleurs.test.ts` (non attribué) : lire les valeurs des étiquettes dans le bloc `:root` de `styles.css` (jetons `--label-<couleur>-bg|fg|border`) au lieu de `kanban-labels.css` ; le sombre est déjà couvert par `ui-sombre-couleurs.test.ts`. À régler avant d'intégrer ce chantier.
- Fond de la fenêtre native et montage du panneau : voir les deux premières demandes ci-dessus.

**Question au propriétaire (nouvelle)** : en thème clair, le texte blanc des barres de frise « à faire » et « annulé » est sous le seuil AA (3,96 et 2,6) depuis avant le chantier ; conservé à l'identique (règle « clair inchangé »). Les assombrir change les captures du guide : à décider.

**Limites** : l'essai de comparaison lit la base par `git show 990da057` (historique git requis ; il échoue explicitement si la base est absente d'un clone superficiel) ; il compare les valeurs lues dans les feuilles, pas un rendu navigateur ; aucune capture du guide regénérée ni comparée ; aucun contrôle visuel humain du sombre ; le panneau n'est toujours pas atteignable par l'interface tant qu'il n'est pas monté.
