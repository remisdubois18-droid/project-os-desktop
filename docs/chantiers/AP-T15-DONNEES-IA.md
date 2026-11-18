# AP-T15 — Réglage des données envoyées à l’IA

- **Branche** : `claude/ap-t15-donnees-ia`
- **UC** : UC-41
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles), signalé au propriétaire
- **Mission** : Tranche T15 du plan des assistants (`docs/conception/AP_PLAN_TRANCHES_2026-10-27.md`, ligne T15 ; fiche `docs/conception/propositions-2026-10-17/assistants-projet-admin.md`, essais l. 1095-1103) : l'administrateur choisit les classes de données qui peuvent partir vers un fournisseur d'IA (« textes longs », « personnes », « montants ») ; réglage **de l'espace** (Q-AP-2) ; l'envoi des assistants respecte ce choix (données retirées ou remplacées avant l'envoi, aperçu exact) ; écran `DataSettingsPanel`. La **réplication entre postes** dépend de la zone en pause (équipe complète) : construis le réglage pour l'espace, et écris en demande ce qu'il faudrait pour le répliquer, sans toucher `src/backend/modules/sync/**` ni `src/core/sync/**`.

## Résultats attendus

Classes de données réglables, respectées à chaque envoi, prouvées sur serveur simulé ; aperçu qui montre ce qui est retiré ; guide ch. 12.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/providers/DataSettingsPanel.tsx`
- `src/renderer/features/providers/ProvidersPage.tsx`
- `src/backend/modules/providers/data-classes*.ts`
- `src/core/providers/data-classes*.ts`
- `src/core/contracts/api/assistantSettings.ts`
- `src/backend/modules/providers/migrations.ts`
- `src/backend/modules/providers/index.ts`
- `src/backend/modules/providers/ask-service.ts`
- `src/backend/modules/providers/contexts/**`
- `src/core/providers/ask.ts`
- `src/core/providers/consent.ts`
- `src/renderer/features/providers/ProjectAssistantPanel.tsx`
- `tests/unit/ap-t15-*.test.ts`
- `tests/integration/ap-t15-*.test.ts`
- `tests/e2e/ap-t15-*.spec.ts`
- `docs/chantiers/AP-T15-DONNEES-IA.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/access/catalog.ts (entrées des méthodes nouvelles seulement)
- src/core/contracts/api/index.ts (inscription du contrat nouveau)
- docs/guide/12-connecteurs-assistants.md (paragraphe du réglage)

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

## Précisions du moment A pour AP-T15

- Fichiers réalignés sur le plan T15 approuvé (`AP_PLAN_TRANCHES_2026-10-27.md`, l. 129 et 149-153 ; fiche des assistants
  l. 1103-1118) : contrat **nouveau** `src/core/contracts/api/assistantSettings.ts` (et non `providers.ts`), migrations et
  inscription du module des fournisseurs, chemin d'envoi (`ask-service.ts`, `contexts/*`, `src/core/providers/ask.ts`,
  `consent.ts`), panneau du projet.
- **En équipe, sans réplication** (zone en pause) : un réglage absent sur ce poste vaut **le plus strict** (aucune des trois
  classes n'est envoyée) ; dis-le à l'écran et dans le guide.
- Point ouvert O-26 (e) de la fiche des assistants (l. 1581-1588) : lis-le ; s'il touche le catalogue des droits au-delà
  d'un ajout, demande.
- La session de domaine AP est sans activité : l'orchestrateur annonce ce passage à sa fiche.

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
