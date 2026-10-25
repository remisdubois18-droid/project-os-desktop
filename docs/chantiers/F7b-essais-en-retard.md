# F7b — Essais et attentes en retard après le lot du plan v1 (vitest, e2e) et droits de la sauvegarde programmée

- **Branche** : `claude/f7b-essais-en-retard` (depuis `claude/scr-integration`)
- **UC** : UC-36, UC-42, UC-31, UC-23, UC-03
- **État** : lancé le 2026-10-25 par ORCH (vague 16)
- **Source** : `docs/revue/VERIFICATION_V5A_2026-10-25.md` et `docs/revue/VERIFICATION_V5B_2026-10-25.md` (échecs nouveaux n° 1, 2, 3, 5 de V5a ; n° 2 à 5 de V5b) ; demande 1 de `docs/chantiers/F7a-droits-sauvegarde-essais.md`
- **Estimation** [H] : 2-3 h d'agent.

## Mission

Aucun changement de comportement du produit : les essais suivants sont en retard sur des fonctions voulues (le diagnostic est écrit dans les deux rapports de vérification ; **relis le code avant de modifier**, ne te fie pas au rapport seul).

1. `tests/integration/copies-titulaire.test.ts:120` et `:136` — `projects.list` est accordée à tout compte actif (RC-16 ; `src/core/access/decision.ts`, indicateur `anyAccount` du catalogue). Adapte les deux essais sur le modèle de ce que `docs/chantiers/P1a-fix-essais-acces.md` et `F6-retards-tests-libelles.md` ont fait pour d'autres essais, **en gardant ce que l'essai protège** (les copies partielles restent réservées au titulaire du jeton : l'assertion de refus se déplace sur ce qui reste interdit, avec une sonde avant/après).
2. `tests/integration/sync-dossier-recuperation.test.ts:888` (20 bis) — ajoute la recette de `communications.update` (COM-1b) à la table de recettes, sur le modèle des autres méthodes `update`.
3. `tests/unit/recovery-fields-ecrans.test.ts:132` — ajoute `checklist.rename` (P3b) à l'attendu des méthodes de forme `whole`.
4. e2e `tests/e2e/team-setup.spec.ts:118` (assertion `:440`) — Bob (« Observateur ») réussit désormais `projects.create` (RC-16, il en devient propriétaire). Déplace le refus attendu sur une écriture qui reste interdite (écrire dans le projet d'un autre) et vérifie que Bob a bien ce qu'un propriétaire a (sa création) ; sonde avant/après.
5. e2e `tests/e2e/tranche1.spec.ts:166` (`:180`), `tests/e2e/ux-six-familles.spec.ts:52` (`:82`), `tests/e2e/ux-mon-travail-liste.spec.ts:156` (`:190`) — l'onglet « Communications » (COM-1a, groupe `suivi`) ajoute un 9ᵉ onglet et une famille « Suivi » : ajoute-les aux attentes, à leur place réelle dans l'ordre.
6. **Droits de la sauvegarde programmée (décision (a) de ORCH, recommandée par F7a)** : dans `src/core/access/catalog.ts`, déclarer `backup.scheduleGet`, `backup.freshness`, `backup.scheduleSet`, `backup.scheduleClear`, `backup.scheduleRunNow` avec le helper `a(...)` du groupe `backup`, **comme `backup.create`** (administrateur seulement : aucun élargissement), avec des libellés lisibles en français ; adapte `tests/unit/access.test.ts` uniquement pour les compteurs et listes qui changent. `tests/integration/backup-schedule-run.test.ts` (« seul l'administrateur règle et lance ») doit rester vert **sans modification**.

## Fichiers attribués (seuls modifiables)

- `tests/integration/copies-titulaire.test.ts` (uniquement l'adaptation à RC-16 ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/integration/sync-dossier-recuperation.test.ts` (uniquement la recette de `communications.update` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/recovery-fields-ecrans.test.ts` (uniquement l'attendu de `checklist.rename` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/e2e/team-setup.spec.ts` (uniquement l'adaptation à RC-16 ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/e2e/tranche1.spec.ts` (uniquement la liste des onglets ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/e2e/ux-six-familles.spec.ts` (uniquement la famille « Suivi » ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/e2e/ux-mon-travail-liste.spec.ts` (uniquement la famille « Suivi » ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement les cinq lignes `backup.schedule*` et `backup.freshness` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/access.test.ts` (uniquement les compteurs et listes qui changent avec ces cinq lignes ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/F7b-essais-en-retard.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). Base `claude/scr-integration` après fusion de F7a (essai de portées, guide Communications) et des rapports V5a/V5b. F7d (contrat `documents.setFolder`/`checkFolder`, sauvegarde avant migration) et F7c (e2e du dossier partagé) tournent en parallèle sur d'autres fichiers.
2026-10-25 — F7b (1/6) `copies-titulaire.test.ts` : échec reproduit (2 rouges), adapté RC-16 (`projects.list` accordée à Yan mais liste vide ; `projects.get` reste refusé) ; 8/8 verts.
2026-10-25 — F7b (2/6) `sync-dossier-recuperation.test.ts` (20 bis) : recette `communications.update` ajoutée ; vert.
2026-10-25 — F7b (3/6) `recovery-fields-ecrans.test.ts` : `checklist.rename` ajouté aux méthodes `whole` ; vert.
2026-10-25 — F7b (4/6) `team-setup.spec.ts` : Bob crée et écrit dans son projet ; refus déplacé sur `access.createAccount` (aperçu « denied » avant/après, nombre de projets inchangé) ; vert.
2026-10-25 — F7b (5/6) e2e `tranche1`, `ux-six-familles`, `ux-mon-travail-liste` : onglet « Communications » (dernier) et famille « Suivi » (dernière, repli après les six familles) ; verts.
2026-10-25 — F7b (6/6) `catalog.ts` : cinq règles `backup.schedule*`/`backup.freshness` en `a(...)` (administrateur seul) ; `access.test.ts` inchangé (aucun compteur ne bouge) ; `backup-schedule-run.test.ts` vert sans modification.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>`.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Ne jamais affaiblir une assertion de sécurité : si un refus attendu n'a plus lieu par décision voulue, déplace l'assertion sur une écriture qui reste interdite et prouve-le par une sonde avant/après.
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
