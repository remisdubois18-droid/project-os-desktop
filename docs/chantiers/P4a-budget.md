# P4a — Budget par fichier : correspondances enregistrées et parcours de bout en bout

- **Branche** : `claude/p4a-budget` (depuis `claude/scr-integration`)
- **UC** : UC-06, UC-18
- **État** : réalisé, en attente d'intégration — lancé le 2026-10-25 par ORCH (vague 13)
- **Source** : `CADRAGE_P4-BUDGET.md` + `REVUE_P4-BUDGET.md` ; RC-13
- **Estimation** [H] : 3-5 h d'agent.

## Mission

**P4a-BUDGET** (session neuve, périmètre étroit). Rendre l'import réutilisable et prouver le parcours budget (RC-13, plan v1 point 4). (1) Correspondances **enregistrées par nom de colonne** : table `import_mappings` (migration additive `imports.0002`) par projet et type d'objet : nom, noms d'en-têtes normalisés → cible, `valueMappings`, feuille, encodage, séparateur. Méthodes additives `imports.mappings.list/save/delete` (déclarées dans le catalogue, `recovery-fields`, journal, `tableScopes`). Assistant, étape « Correspondances » : « Enregistrer sous… / Appliquer… » ; l'application convertit les noms en `settings.mapping` par index ; en-tête manquant ou nouveau = signalé, jamais deviné. `buildPlan`, `service.ts`, `mapping.ts` inchangés. (2) **Essai de bout en bout** sur le produit assemblé avec un fichier fabriqué aux colonnes génériques (n° d'engagement, libellé, budget voté, engagé, mandaté ; CSV `;` Windows-1252, cellule vide, montants « 1 234,56 € ») sur une méthode d'essai `withRecommendedFinance` : import avec correspondance enregistrée → écran Budget (totaux, écart, alerte préventive) → second export modifié, correspondance réappliquée → mises à jour (rapprochement par libellé) → annulation du lot. Aucun nom de logiciel, aucune règle Exempleville. Limites à écrire : pas de somme de plusieurs lignes, rapprochement par titre. XLSX : essai si le budget le permet. Preuves : commandes et sorties des essais unitaire, intégration, e2e, typecheck, lint:boundaries. Pas de suite complète.

Décision de coordination (non bloquante) : table dédiée `import_mappings` (recommandée) plutôt que noms d'en-têtes dans les paramètres du lot. Le fichier d'essai mappe « libellé » → titre (le n° d'engagement reste hors `ref`) et contient une cellule vide ; XLSX seulement si le budget le permet. P1a est intégrée : les fichiers partagés (`catalog.ts`, `recovery-fields.ts`, `action-labels.ts`, `migrations-frozen.test.ts`) ne se modifient qu'en ajout.

## Fichiers attribués (seuls modifiables)

- `src/core/imports/saved-mappings.ts`
- `src/backend/modules/imports/mappings.ts`
- `src/renderer/features/imports/SavedMappingBar.tsx`
- `tests/unit/imports-saved-mappings.test.ts`
- `tests/integration/imports-saved-mappings.test.ts`
- `tests/e2e/budget-import.spec.ts`
- `tests/fixtures/budget/**`
- `src/core/contracts/api/imports.ts` (uniquement les méthodes additives `imports.mappings.*` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/imports/migrations.ts` (uniquement la migration `imports.0002` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/imports/index.ts` (uniquement les gestionnaires et `tableScopes` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/renderer/features/imports/ImportWizard.tsx` (uniquement la barre de correspondances ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/renderer/features/imports/imports.css` (uniquement les styles de la barre ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement les 3 lignes `imports.mappings.*` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement 3 entrées ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/journal/action-labels.ts` (uniquement les libellés ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/migrations-frozen.test.ts` (uniquement l'empreinte `imports.0002` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/service.ts` (uniquement la liste des méthodes `imports.*` si nécessaire ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/guide/10-import.md` (uniquement un paragraphe ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P4a-budget.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; mission corrigée par la contre-revue indépendante lorsqu'elle existe). Passages accordés (P-6) sur les fichiers de chantiers à l'arrêt ; P1a, P3a, P8a sont intégrées dans `claude/scr-integration` ; COM-1a est en cours et partage `catalog.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : modifications en ajout seulement, la coordination résout les conflits d'ajout.

2026-10-25 — Réalisé : `imports.0002_saved_mappings`, `imports.mappings.list/save/delete`, barre « Enregistrer sous… / Appliquer… », essais unitaire (9), intégration (7, dont XLSX) et e2e (1) verts ; typecheck et `lint:boundaries` conformes. `access/service.ts` non modifié (inutile). Échec connu `tests/unit/access.test.ts` (66 > 65) identique avant mon changement, non corrigé.

## Demandes au coordinateur

(aucune)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
