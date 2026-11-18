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

(aucune)

## Questions au propriétaire

(aucune)

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
