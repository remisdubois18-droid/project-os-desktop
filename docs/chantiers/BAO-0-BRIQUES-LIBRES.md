# BAO-0 — Évaluation des briques libres

- **Branche** : `claude/bao-0-briques`
- **UC** : UC-15, UC-16, UC-21 (graphiques, Gantt, schémas, notes, sondages, sous-tâches, import .mpp)
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Évaluer, **sans rien intégrer au produit**, les composants libres qui pourraient faire gagner du temps sur les chantiers BAO-3 (Gantt), BAO-6 (graphiques), BAO-23 (schémas : tableau blanc, organigramme des tâches, carte mentale, BPMN), BAO-20 (notes et wiki : éditeur riche), BAO-25 (sondages), BAO-2 (affichage en arbre). Candidats de départ, à compléter : Apache ECharts, Chart.js, Recharts ; Frappe Gantt, SVAR React Gantt, gantt-task-react ; Excalidraw, React Flow (xyflow), Mind Elixir, bpmn-js ; Tiptap, Lexical, BlockNote ; SurveyJS (formulaire) ; TanStack Table. Pour chacun : licence exacte (fichier du dépôt **et** du paquet publié, dépendances transitives), compatibilité avec une licence propriétaire, projet entretenu (dernière version, activité), poids ajouté, sécurité (alertes connues), fonctionnement sans Internet, traduction française, accessibilité ; un petit essai dans un dossier jetable **hors du produit** (une page React minimale) ; recommandation par chantier, points juridiques à faire relire.

## Résultats attendus

`docs/conception/BRIQUES_LIBRES_2026-11-18.md` : un tableau par chantier (candidat, licence, verdict « adoptable », « à faire relire » ou « écarté », raison), la recommandation, le gain estimé en jours, les points au propriétaire. Aucun fichier du produit modifié.

## Fichiers attribués (seuls modifiables)

- `docs/conception/BRIQUES_LIBRES_2026-11-18.md`
- `docs/chantiers/BAO-0-BRIQUES-LIBRES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- aucun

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

## Précisions du moment A pour BAO-0

- **MPXJ est retiré de ce chantier** : son évaluation appartient à IMP-MPP (BAO-1 de la revue).
- Pars des évaluations déjà écrites : `docs/analyse-2026-10-05-inventaire-bibliotheques.md` (vers la l. 95) et
  `DEPENDENCIES.md` (vers les l. 185-197) ; ne refais pas ce qui y est déjà établi, dis ce qui a changé.
- L'essai jetable se fait **hors du dépôt** (dossier temporaire de ta machine), jamais dans `src/` ni `tests/`.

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
