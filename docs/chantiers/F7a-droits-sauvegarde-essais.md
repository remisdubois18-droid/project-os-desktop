# F7a — Droits de la sauvegarde programmée, essai de portées en retard, guide Communications

- **Branche** : `claude/f7a-droits-sauvegarde-essais` (depuis `claude/scr-integration`, tête `96bab4d7`)
- **UC** : UC-03, UC-36, UC-42, UC-23
- **État** : PARTIEL — point (2) fait ; point (1) suspendu sur décision du propriétaire (voir « Demandes au coordinateur ») ; point (3) fait
- **Source** : demandes au coordinateur de `docs/chantiers/P8b-sauvegarde-branchement.md` (n° 1) et de `docs/chantiers/COM-1b-communications-suite.md` (n° 1 et 2)
- **Estimation** [H] : 1 h d'agent.

## Mission

Trois corrections, sans autre changement de comportement. (1) **Droits de la sauvegarde programmée** : dans `src/core/access/catalog.ts`, déclarer `backup.scheduleGet` et `backup.freshness` en **lecture** du groupe `backup`, et `backup.scheduleSet`, `backup.scheduleClear`, `backup.scheduleRunNow` en **écriture** du groupe `backup`, avec des libellés lisibles en français (même style que `backup.create`, `backup.listAutomatic`). Aujourd'hui ces cinq méthodes tombent sous la règle par défaut (écriture, administrateur en équipe) : rien ne casse, mais l'écran des droits ne les montre pas. Adapter ensuite les essais d'accès qui comptent les entrées du catalogue ou le plafond des méthodes « toujours permises » (`tests/unit/access.test.ts`), sans affaiblir aucune assertion de sécurité. (2) **Essai de portées en retard** : `tests/integration/sync-portees-coordination.test.ts` échoue sur la tête (« attend les seules portées de `imports` sans `import_mappings` », table ajoutée par P4a, portée `project` sur `project_id`, voulue par RC-13). Le mettre à jour en gardant ce qu'il protège (toutes les tables couvertes, capture inchangée). (3) **Guide** : dans `docs/guide/15-communications.md`, mentionner la liste des 16 modèles standard (nommés comme dans le code, ne rien inventer) et la synchronisation des modèles communs entre postes (COM-1b) ; rappeler que Outlook, Teams et Word réels ne sont pas vérifiés.

## Fichiers attribués (seuls modifiables)

- `src/core/access/catalog.ts` (uniquement les cinq lignes `backup.scheduleGet`, `backup.freshness`, `backup.scheduleSet`, `backup.scheduleClear`, `backup.scheduleRunNow` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/access.test.ts` (uniquement les compteurs et listes qui changent avec ces cinq lignes ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/integration/sync-portees-coordination.test.ts` (uniquement la portée attendue de `import_mappings` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/guide/15-communications.md`
- `docs/chantiers/F7a-droits-sauvegarde-essais.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). Sur la tête `96bab4d7`, `tests/integration/sync-portees-coordination.test.ts` est en échec (import_mappings en trop dans la portée reçue) : confirmé par ORCH avant lancement.
2026-10-25 — Session F7a : `npm ci` ; échec de `sync-portees-coordination.test.ts` reproduit (import_mappings reçu en plus).
2026-10-25 — Essai de portées : `import_mappings: byProject` ajouté à la portée attendue de `imports` ; l'essai passe.
2026-10-25 — Catalogue : cinq lignes `backup.schedule*`/`freshness` essayées (r/w, groupe `backup`) ; `tests/integration/backup-schedule-run.test.ts:305` échoue (contributeur devenu autorisé sur `scheduleGet`). Changement annulé, rien poussé du catalogue.
2026-10-25 — Guide `15-communications.md` : 16 modèles listés (titres du code), synchronisation par projet, collage Outlook/Teams/Word non vérifié.

## Demandes au coordinateur

1. **Décision requise (point 1 de la mission)** — Déclarer `backup.scheduleGet`/`backup.freshness` en lecture et `backup.scheduleSet`/`scheduleClear`/`scheduleRunNow` en écriture ouvre ces méthodes à un compte « contributeur » en équipe. `tests/integration/backup-schedule-run.test.ts` (l. 304-306, « seul l'administrateur règle et lance ») exige aujourd'hui `FORBIDDEN` pour ce compte sur `scheduleGet`, `scheduleRunNow`, `scheduleClear`, `freshness`. Le fichier n'est pas attribué et la fiche interdit d'affaiblir une assertion de sécurité. Choix : (a) garder l'accès réservé à l'administrateur et déclarer les cinq méthodes en `a(...)` (visibles à l'écran des droits, aucun élargissement ; `catalog.ts` seul) ; (b) accepter l'élargissement et attribuer `backup-schedule-run.test.ts` pour adapter l'essai. Recommandation : (a).
2. (Info) Les « modèles communs » du point 3 n'existent pas dans le code : la synchronisation COM-1b est par projet ; le guide le dit.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : le typecheck du dépôt, le lint, les essais ciblés que tu ajoutes ou touches (`tests/unit/access*.test.ts`, `tests/integration/acces*`, `tests/integration/sync-portees-coordination.test.ts`, `tests/integration/backup*.test.ts`) et les essais des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
