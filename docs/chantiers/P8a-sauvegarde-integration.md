# P8a — Sauvegarde programmée : intégrer les 9 fichiers livrés (sans branchement)

- **Branche** : `claude/p8a-sauvegarde-integration` (depuis `claude/scr-integration`)
- **UC** : UC-03, UC-02
- **État** : terminé, poussé — 2026-10-25 (vague 11)
- **Source** : `docs/revue/cadrages/CADRAGE_P8-SAUVEGARDE.md` et contre-revue `REVUE_P8-SAUVEGARDE.md` ; plan v1 « sauvegarde programmée (optionnelle) » ; le propriétaire a répondu « lance tout » le 2026-10-25 (lecture de la coordination [C] : oui à la sauvegarde programmée)
- **Estimation** [H] : 1-2 h d'agent.

## Mission

Reprendre de la branche SAV **les 9 fichiers livrés** par `git checkout origin/claude/chantier-sav-sauvegarde-export -- <fichiers>` (sans fusionner l'historique) : `backup/{schedule,schedule-store,synced-folder,archive}.ts`, les quatre essais `tests/integration/backup-schedule-{echeances,rotation,store}.test.ts` et `tests/unit/backup-dossier-synchronise.test.ts`, la fiche `docs/chantiers/SAV-sauvegarde-export.md` (son en-tête de pause remplacé par l'état « livré, non branché »). Rejouer ces quatre essais, plus `tests/integration/backup.test.ts`, puis typecheck et `lint:boundaries` ; corriger seulement ce qui ne compile pas. Mettre à jour le registre (ligne `UC03.sauvegarde-programmee` : « intégré, non branché ») et le tableau de bord. Aucun nouveau code, aucun branchement. Rapporter le nombre réel d'essais et les échecs éventuels. Pas de suite complète.

Tu n'édites pas le registre ni le tableau de bord (la coordination le fait) : rends les lignes proposées. P8b (branchement et parcours) viendra après ton intégration.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/backup/schedule.ts` (uniquement la reprise du fichier tel que livré par la branche SAV ; passage accordé à P8a le 2026-10-25 par ORCH, P-6, SAV étant à l'arrêt)
- `src/backend/modules/backup/schedule-store.ts` (uniquement la reprise du fichier tel que livré par la branche SAV ; passage accordé à P8a le 2026-10-25 par ORCH, P-6, SAV étant à l'arrêt)
- `src/backend/modules/backup/synced-folder.ts` (uniquement la reprise du fichier tel que livré par la branche SAV ; passage accordé à P8a le 2026-10-25 par ORCH, P-6, SAV étant à l'arrêt)
- `src/backend/modules/backup/archive.ts (version de la branche SAV ; P4B la modifiera ensuite)`
- `tests/integration/backup-schedule-echeances.test.ts` (uniquement la reprise du fichier tel que livré par la branche SAV ; passage accordé à P8a le 2026-10-25 par ORCH, P-6, SAV étant à l'arrêt)
- `tests/integration/backup-schedule-rotation.test.ts` (uniquement la reprise du fichier tel que livré par la branche SAV ; passage accordé à P8a le 2026-10-25 par ORCH, P-6, SAV étant à l'arrêt)
- `tests/integration/backup-schedule-store.test.ts` (uniquement la reprise du fichier tel que livré par la branche SAV ; passage accordé à P8a le 2026-10-25 par ORCH, P-6, SAV étant à l'arrêt)
- `tests/unit/backup-dossier-synchronise.test.ts` (uniquement la reprise du fichier tel que livré par la branche SAV ; passage accordé à P8a le 2026-10-25 par ORCH, P-6, SAV étant à l'arrêt)
- `docs/chantiers/SAV-sauvegarde-export.md (en-tête de pause remplacé par « livré, non branché »)`
- `docs/chantiers/P8a-sauvegarde-integration.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; mission corrigée par la contre-revue indépendante). Passages accordés (P-6) sur les fichiers de chantiers à l'arrêt ou sans branche poussée ; P1a (en cours) partage `catalog.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : sérialisation à l'intégration par la coordination.
2026-10-25 — P8a : 9 fichiers repris de la branche SAV (`git checkout`, sans historique). `archive.ts` : identique à `scr-integration` à la base commune ; seules différences = ajouts SAV (`publish`, `publishOnReservedName`, `renameWithRetrySync` exportée, 3 imports), rien perdu. En-tête de pause de la fiche SAV remplacé par « livré, non branché ». `npm ci`, typecheck et `lint:boundaries` : verts sans correction. Essais : les 4 fichiers programmés (25+60+16+14 = 115) + `backup.test.ts` (11) + 16 fichiers voisins : 293 essais, 21 fichiers, 0 échec (hors `backup-posenc-fuzz`, non rejoué). Non vérifié sous Windows.

## Demandes au coordinateur

Registre : ligne `UC03.sauvegarde-programmee` → « intégré, non branché » ; ajouter P8b comme suite. Tableau de bord : P8a terminé.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
