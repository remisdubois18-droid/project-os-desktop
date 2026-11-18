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

- **Branchement du panneau** (bloquant pour l'usage, pas pour le reste) : `ThemeChoicePanel` (`src/renderer/shell/theme-panel.tsx`) est prêt
  mais **n'est monté nulle part** : le panneau existant de personnalisation (`src/renderer/shell/menu/MenuCustomizer.tsx`) n'est ni attribué
  ni partagé avec ce chantier. Demande : ajouter `import { ThemeChoicePanel } from '../theme-panel';` et `<ThemeChoicePanel />` dans la fenêtre
  « Personnaliser le menu » (par ex. avant la section « Partir d’un modèle »). Sans cela, le thème n'est choisissable que par le stockage local
  (`projectos.ui.theme` = `clair` | `sombre` | `systeme`), ce que fait l'essai e2e.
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
