# P4C — Dossier partagé de l'entreprise : poste neuf (jonction d'équipe, restauration, accueil)

- **Branche** : `claude/p4c-dossier-poste-neuf` (depuis `claude/scr-integration`)
- **UC** : UC-02, UC-27, UC-42
- **État** : points 1, 2 et 4 livrés et poussés le 2026-10-26 ; point 3 (accueil, espace déjà présent) **non fait** : demande au coordinateur ci-dessous. Lancé par ORCH (vague 18)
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
- `src/backend/modules/sync/index.ts` (uniquement le gestionnaire `sync.join` ; hors liste d'origine, ratifié par ORCH le 2026-10-26 : `sync.join` n'existe pas dans `service.ts`)
- `src/backend/modules/sync/station.ts` (uniquement `restoreWithoutStationData`, dernier paramètre facultatif ; ratifié par ORCH le 2026-10-26)
- `src/backend/workspace/station-folder.ts` (uniquement ce fichier nouveau : aides de contrôle et d'écriture du réglage du dossier des documents d'un poste ; ratifié par ORCH le 2026-10-26)
- `tests/integration/documents-dossier-poste-neuf.test.ts` (uniquement ce fichier nouveau, pour le dossier du poste neuf ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/e2e/documents-dossier-poste-neuf.spec.ts` (uniquement ce fichier nouveau, pour le dossier du poste neuf ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/guide/08-documents-modeles.md` (uniquement la limite O1 ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/P4C-dossier-poste-neuf.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A). Décision D-33 du propriétaire. Base `claude/scr-integration` (assemblage vérifié V6, tête fonctionnelle `9ba37885`).

2026-10-26 — P4C, lecture : signal « documents dans un dossier partagé » établi dans le code. Il n'est pas portable par l'espace ouvert (rien dans la base de l'espace) : l'instantané d'une sauvegarde note `workspace_meta.documents_hors_sauvegarde` (`archive.ts` l. 376-386, constante `EXCLUDED_DOCUMENTS_META`), la restauration le lit (`excludedDocuments`, l. 274) et refuse sans réglage du poste (l. 769, `details.setting = 'Dossier des documents'`) ; le réglage est `settings.json` `documentsFolders[idEspace]` (`settings.ts`), lu à l'ouverture par `manager.ts` l. 264. `sync.join` restaure l'état du point par `backup.restore` (`restoreWithoutStationData`) : même signal, même refus.
2026-10-26 — P4C, essai d'intégration écrit d'abord (`tests/integration/documents-dossier-poste-neuf.test.ts`, 5 essais) : **rouge 5/5** (« Paramètres invalides » : paramètre absent des contrats) ; l'impasse P4B (refus sans dossier) est constatée par les mêmes essais.
2026-10-26 — P4C, contrats : `documentsFolderPath` facultatif ajouté à `backup.restore` et `sync.join`. Backend : `station-folder.ts` (contrôle, écriture du réglage, lecture de la note dans l'espace restauré), gestionnaire `backup.restore` (contrôle avant restauration, réglage après sa réussite et seulement si la sauvegarde range ses documents dans un dossier partagé), `sync.join` (contrôle avant tout téléchargement, transmis à la restauration). Même essai : **vert 5/5**.
2026-10-26 — P4C, écrans : `RestoreBackupDialog.tsx` et `JoinWizard.tsx` demandent le dossier partagé (champ + « Parcourir… ») quand le service refuse en nommant le réglage, au lieu d'afficher l'impasse ; pas de « continuer sans » : P4B ne prévoit pas l'ouverture sans le dossier, la restauration et la jonction sont refusées sans lui. Restauration en copie : refus de P4B conservé (O2).
2026-10-26 — P4C, e2e `tests/e2e/documents-dossier-poste-neuf.spec.ts` (restauration sur un poste neuf à l'accueil) : `node scripts/build.mjs` puis `node scripts/run-e2e.mjs` : **1/1 vert, deux passes**. Documentation : guide 08 (limite O1) et journal de `CONTRACTS.md`.
2026-10-26 — P4C, vérifications : `npm run typecheck` et `lint:boundaries` conformes, `lint:overlaps` aucun chevauchement ; essais ciblés verts (documents-dossier-poste-neuf, documents-dossier-partage, documents-access, documents-portees, documents-empreintes, backup-dossier-documents, backup, backup-restore-*, backup-interruptions, sync-join-reduit, sync-station-*, team-setup-messages, capture-declarations, migrations-frozen, access*, recovery-fields-ecrans). Incident : un import inséré en tête de `sync/index.ts` décalait la numérotation des imports du texte transformé et faisait échouer `migrations-frozen` (0013, 0016) ; import déplacé en dernier, vert. Relecture adversariale du diff faite.

## Demandes au coordinateur

- **Point 3 (accueil, espace déjà présent sur ce poste, dossier non réglé) : non fait, fichiers non attribués.** Établi dans le code : l'ouverture se fait par `workspace.open` (`src/renderer/shell/Welcome.tsx` l. 79-95) ; sans réglage, `manager.ts` l. 264-268 exige les fichiers de documents dans l'espace et échoue en `WORKSPACE_INVALID` (`details.integrity = 'missing_file'`, chemin sous `files/documents/`). Il faut (a) un paramètre facultatif `documentsFolderPath` à `workspace.open` (contrat du noyau, non attribué) avec le même contrôle et écriture que dans `backup.restore` (`checkNewStationFolder` / `storeStationFolder`, déjà livrés dans `src/backend/workspace/station-folder.ts`), le réglage étant écrit après lecture de l'identifiant d'espace du manifeste et avant l'ouverture ; (b) l'invite dans `Welcome.tsx` quand l'erreur est `missing_file` sous `files/documents/`, sur le modèle de `RestoreBackupDialog.tsx`. Hypothèse à confirmer : ce signal (fichier de document absent) ne distingue pas « dossier partagé non réglé » de « fichiers perdus » ; la note `documents_hors_sauvegarde` n'existe que dans un espace restauré.
- **Fichiers modifiés hors liste attribuée (minimaux, à ratifier ou reprendre)** : `src/backend/modules/sync/index.ts` (gestionnaire `sync.join` : contrôle du dossier avant téléchargement, paramètre passé ; la fiche attribue `sync/service.ts`, où `sync.join` n'existe pas) ; `src/backend/modules/sync/station.ts` (`restoreWithoutStationData` : dernier paramètre facultatif transmis à `backup.restore`) ; **fichier nouveau** `src/backend/workspace/station-folder.ts` (aides `checkNewStationFolder`, `storeStationFolder`, `rangesDocumentsInSharedFolder` ; placé hors des modules car la frontière interdit à `backup` et `sync` d'importer `documents`, donc `folder.ts` n'a pas été modifié). À inscrire au registre (CTRL-5) : ligne `UC42.dossier-poste-neuf`.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés (`tests/integration/documents-*.test.ts`, `backup*.test.ts`, `sync-join*`, `team-setup*`, `tests/unit/access*.test.ts`, `capture-declarations`, `recovery-fields-inventory`, `migrations-frozen`). Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>`.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie ; un paramètre de chemin local porte un nom reconnu par `LOCAL_PATH_PARAM` (se terminer par `Path`), jamais capturé ni répliqué.
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts.
- Le journal de cette fiche reçoit une ligne par étape.
