# P8b — Sauvegarde programmée : branchement et parcours

- **Branche** : `claude/p8b-sauvegarde-branchement` (depuis `claude/scr-integration`)
- **UC** : UC-03
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 13)
- **Source** : `CADRAGE_P8-SAUVEGARDE.md` + `REVUE_P8-SAUVEGARDE.md` ; plan v1 (optionnel) ; « lance tout » = oui [C]
- **Estimation** [H] : 6-10 h d'agent.

## Mission

Rendre la sauvegarde programmée utilisable, pour l'application de bureau. (1) Contrat additif `backup.scheduleGet/Set/Clear/RunNow` et `backup.freshness` ; journal des contrats. (2) Gestionnaires dans `backup/index.ts` (après `backup.listAutomatic`, loin des lignes `audit*`) : mot de passe écrit au coffre par `ctx.secrets` seulement au réglage, refus si le coffre est en clair ; passage = `createArchive` avec `publishOnReservedName`, par le garde d'opération unique ; état écrit selon la « règle d'écriture » de `schedule.ts` ; rotation `pruneScheduledFiles` seulement si N choisi ; en équipe, seul un compte autorisé exécute, sinon état visible. (3) Minuteur de 5 min sur le gabarit de `hosting/backup-schedule.ts`, premier passage 2 min après ouverture, rattrapage unique. (4) Carte « Sauvegarde programmée » dans `BackupPage.tsx` (dossier, rythme, N, mot de passe, état, échec lisible, coffre verrouillé, avertissement dossier synchronisé). (5) Bandeau « dernière sauvegarde réussie > 7 jours » par `modulePanels` dans `features/backup/index.tsx`. Preuves : essais d'intégration à horloge injectée (3 échéances manquées → 1 sauvegarde ; archive relisible avec le mot de passe ; mot de passe absent de `programmation.json`, du journal et des réponses ; dossier retiré → échec puis réussite au retour ; rotation N = 2 n'efface ni manuelle ni étrangère ; coffre verrouillé ; compte non administrateur en équipe) + 1 parcours bureau joué (réglage → passage forcé → bandeau). Hors mission : « à la fermeture » (SAV-7), grille (SAV-8), SAV-1b, SAV-10, écran d'accueil (D-2). Une relecture, suite complète une fois.

Décisions par défaut retenues (non bloquantes) : droits `backup.schedule*` = règle par défaut (administrateur en équipe) ; programmation refusée si le coffre est « en clair sous risque accepté » (avec marche à suivre) ; pas de « à la fermeture » (SAV-7) en v1 ; rythme par défaut vendredi 12:00. **Ne touche pas `backup/archive.ts`** (P4B le modifiera) ni `catalog.ts`, `features/registry.ts`, `main.ts`, `backup/audit.ts`, `backup/integrity.ts`. Les 9 fichiers de P8a sont déjà intégrés.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/backup.ts`
- `src/backend/modules/backup/schedule.ts` (uniquement le branchement et les essais de la sauvegarde programmée (reprise de SAV par P8a puis P8b) ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `src/backend/modules/backup/schedule-store.ts` (uniquement le branchement et les essais de la sauvegarde programmée (reprise de SAV par P8a puis P8b) ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `src/renderer/features/backup/BackupPage.tsx`
- `src/renderer/features/backup/index.tsx`
- `src/renderer/features/backup/backup.css`
- `tests/integration/backup-schedule-run*.test.ts` (uniquement le branchement et les essais de la sauvegarde programmée (reprise de SAV par P8a puis P8b) ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `tests/e2e/sauvegarde-programmee.spec.ts` (uniquement le branchement et les essais de la sauvegarde programmée (reprise de SAV par P8a puis P8b) ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `src/backend/modules/backup/index.ts` (uniquement les gestionnaires `backup.schedule*` et `backup.freshness`, après `backup.listAutomatic`, hors lignes `audit*` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/journal/action-labels.ts` (uniquement les libellés ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/DECISIONS.md` (uniquement la ligne D-30 (rotation O-8/O-9/O-11) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P8b-sauvegarde-branchement.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; mission corrigée par la contre-revue indépendante lorsqu'elle existe). Passages accordés (P-6) sur les fichiers de chantiers à l'arrêt ; P1a, P3a, P8a sont intégrées dans `claude/scr-integration` ; COM-1a est en cours et partage `catalog.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : modifications en ajout seulement, la coordination résout les conflits d'ajout.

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
