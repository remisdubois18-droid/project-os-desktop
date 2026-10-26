# P4C — Dossier partagé de l'entreprise : poste neuf (jonction d'équipe, restauration, accueil)

- **Branche** : `claude/p4c-dossier-poste-neuf` (depuis `claude/scr-integration`)
- **UC** : UC-02, UC-27, UC-42
- **État** : lancé le 2026-10-26 par ORCH (vague 18)
- **Source** : décision D-33 du propriétaire (2026-10-26, `docs/DECISIONS.md`) ; point ouvert O1 de `docs/chantiers/P4B-dossier-partage.md`
- **Estimation** [H] : 4-6 h d'agent.

## Mission

**Décision du propriétaire (D-33)** : le dossier des documents se règle **à l'accueil et à la jonction d'équipe**, pour qu'aucun poste ne reste dans l'impasse. Aujourd'hui (P4B) l'espace ne s'ouvre pas sans ses fichiers de documents tant que le dossier partagé n'est pas réglé, et le réglage (`documents.setFolder`, paramètre `folderPath`) se fait espace ouvert : un poste qui n'a reçu que la base (`sync.join`) ou une sauvegarde restaurée sur un nouveau poste (refusée sans réglage) est bloqué. À faire :

1. **Jonction d'équipe** (`src/renderer/features/team-setup/JoinWizard.tsx`, `sync.join`) : si l'état reçu dit que les documents de l'espace sont rangés dans un dossier partagé de l'entreprise (la note des documents non inclus écrite par `backupBeforeMigrate`/l'instantané, constante `EXCLUDED_DOCUMENTS_META` ; ou tout signe équivalent que tu établis dans le code, pas par supposition), l'assistant demande le dossier partagé de ce poste (choix du dossier par `shell.chooseDirectory`, contrôle par la même logique que `documents.checkFolder`) **avant** d'ouvrir l'espace rejoint, et le réglage est écrit dans les réglages du poste sous l'identifiant de l'espace rejoint. Refus clair en français si le dossier est inaccessible ; possibilité de continuer sans (espace ouvert en mode « documents manquants » seulement si c'est déjà le comportement prévu par P4B, sinon dis-le).
2. **Restauration d'une sauvegarde sur un poste neuf** (`src/renderer/features/backup/RestoreBackupDialog.tsx`, `backup.restore`) : même demande de dossier quand la sauvegarde contient la note « documents non inclus » ; la restauration ne se contente plus de refuser sans réglage.
3. **Accueil** (ouverture d'un espace existant dont les documents sont dans un dossier partagé non réglé sur ce poste) : même invite plutôt qu'une impasse. Établis où se trouve cet écran dans le code (`src/renderer/` hors des `features` ci-dessus : accueil, ouverture d'espace) ; si ce point exige de toucher des fichiers non attribués, écris la demande et fais le reste.
4. Essais : intégration (jonction avec dossier choisi, restauration avec dossier choisi, refus d'un dossier inaccessible) et **un e2e** du parcours le plus simple que tu pourras automatiser (par exemple restauration sur un espace vide avec dossier partagé) sur le modèle de `tests/e2e/documents-dossier-partage.spec.ts` ; ce qui n'est pas automatisable est dit exactement. Mets à jour la ligne de limites de `docs/guide/08-documents-modeles.md` (O1 résolu) et le journal de `docs/CONTRACTS.md` si un contrat change (ajout facultatif seulement).

**Hors mission (ne pas faire)** : O2 restauration en copie, O3 réalignement avec dossier réglé (décisions non prises) ; aucun changement de la règle d'écriture du dossier partagé ni de P4B hors ce qui précède.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/team-setup/JoinWizard.tsx` (uniquement l'étape du dossier des documents ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/backup/RestoreBackupDialog.tsx` (uniquement l'étape du dossier des documents ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/backup/index.ts` (uniquement le gestionnaire `backup.restore`, paramètre facultatif du dossier ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/sync/service.ts` (uniquement `sync.join`, paramètre facultatif du dossier ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/core/contracts/api/backup.ts`, `src/core/contracts/api/sync.ts` (uniquement l'ajout facultatif du paramètre `documentsFolderPath` à `backup.restore` et à `sync.join` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/documents/folder.ts` (uniquement une aide d'écriture du réglage hors espace ouvert ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/integration/documents-dossier-poste-neuf.test.ts` (uniquement ce fichier nouveau, pour le dossier du poste neuf ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/e2e/documents-dossier-poste-neuf.spec.ts` (uniquement ce fichier nouveau, pour le dossier du poste neuf ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/guide/08-documents-modeles.md` (uniquement la limite O1 ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/P4C-dossier-poste-neuf.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A). Décision D-33 du propriétaire. Base `claude/scr-integration` (assemblage vérifié V6, tête fonctionnelle `9ba37885`).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés (`tests/integration/documents-*.test.ts`, `backup*.test.ts`, `sync-join*`, `team-setup*`, `tests/unit/access*.test.ts`, `capture-declarations`, `recovery-fields-inventory`, `migrations-frozen`). Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>`.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie ; un paramètre de chemin local porte un nom reconnu par `LOCAL_PATH_PARAM` (se terminer par `Path`), jamais capturé ni répliqué.
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts.
- Le journal de cette fiche reçoit une ligne par étape.
