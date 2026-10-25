# P4B — Documents dans un dossier partagé de l’entreprise

- **Branche** : `claude/p4b-dossier-partage` (depuis `claude/scr-integration`)
- **UC** : UC-25, UC-27
- **État** : tranche livrée et poussée le 2026-10-25, en attente de la revue de la coordination (moment C) — lancé par ORCH (vague 13). Voir « Journal », « Limites » et « Demandes au coordinateur ».
- **Source** : `CADRAGE_P4B-DOSSIER.md` + `REVUE_P4B-DOSSIER.md` ; RC-7, RC-18
- **Estimation** [H] : 6-10 h d'agent.

## Mission

**P4B-DOSSIER (UC-25/27, RC-18)** — Réglage par poste « Dossier des documents », documents seuls (`files/documents/**`, modèles inclus ; réunions, imports, enregistrements inchangés ; aucune synchronisation de fichiers). 1) Réglage hors espace (clé = id d'espace, `settings.ts`) ; `documents.getFolder/setFolder/checkFolder` ; dossier choisi par `shell.chooseDirectory`, refusé dans l'espace ; copie vérifiée (empreinte) des documents existants, jamais d'écrasement. 2) `abs()` : `files/documents/…` sous le dossier réglé, sinon comportement actuel. 3) Contrôle à l'ouverture et avant écriture (existence, inscriptible, délai maximal) : si injoignable, l'espace s'ouvre, documents « dossier injoignable », écriture refusée, jamais repliée en local. 4) `integrity.ts` et `backup/archive.ts` : fichiers de documents du dossier réglé écartés de `requiredFiles` ; sauvegarde avec message (« N documents non inclus ») ; restauration sans réglage : refus avec message nommant le réglage. 5) `shell.openPath`, `showItemInFolder`, `relativeFile` étendus au dossier réglé ; la cible d'accès reste le projet du document. 6) Guide 08 : pas de coédition, dossier sauvegardé par l'entreprise, droits du partage, pas de verrou entre postes, UNC non vérifié. **Preuve** : essais d'intégration (génération, version, relecture ; dossier injoignable ; deux postes ; sauvegarde puis restauration ailleurs ; ouverture sans fichier local), essai d'accès (lecteur d'un autre projet refusé), e2e `documents.spec.ts`, `tsc`, lint. Une relecture, pas de suite complète.

Décisions par défaut retenues (non bloquantes) : documents seuls (pas les pièces jointes de réunion : tranche suivante si besoin) ; les documents du dossier partagé ne sont pas inclus à la sauvegarde, avec message (le dossier est sauvegardé par l'entreprise) ; réglage hors espace (`settings.ts`, clé = identifiant d'espace). Écrire en limites : pas de coédition, pas de verrou entre postes, UNC non vérifié, une copie locale inutilisée peut subsister après réalignement (essai deux postes). **P8a est intégrée** (sauvegarde programmée) : `backup/archive.ts` ne se modifie que pour `requiredFiles` et le message ; P8b ne le touche pas. Zone documents de SD : passage accordé (SD à l'arrêt).

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/documents/folder.ts` (uniquement les fichiers nouveaux du réglage « Dossier des documents » ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `src/renderer/features/documents/FolderSettings.tsx` (uniquement les fichiers nouveaux du réglage « Dossier des documents » ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `tests/integration/documents-dossier-partage.test.ts` (uniquement les fichiers nouveaux du réglage « Dossier des documents » ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `tests/integration/backup-dossier-documents.test.ts`
- `src/backend/modules/documents/migrations.ts` (uniquement si une table est nécessaire (sinon réglage hors espace) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/contracts/api/documents.ts` (uniquement les méthodes additives `documents.getFolder/setFolder/checkFolder` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/documents/service.ts` (uniquement `abs()` et le garde d'écriture ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/documents/index.ts` (uniquement si nécessaire ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/main/shell-handlers.ts` (uniquement `openPath` et `showItemInFolder` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/service.ts` (uniquement `relativeFile` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/targets.ts` (uniquement si nécessaire ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/workspace/integrity.ts` (uniquement le contrôle des fichiers de documents du dossier réglé ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/backup/archive.ts` (uniquement `requiredFiles` et le message de sauvegarde/restauration ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/app/settings.ts` (uniquement le réglage « Dossier des documents » ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/workspace/manager.ts` (uniquement l'appel de contrôle, ligne minimale ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/integration/documents-access.test.ts` (uniquement des cas ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/integration/audit-data-integrity.test.ts` (uniquement adaptation ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/guide/08-documents-modeles.md` (uniquement limites et réglage ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement les entrées `documents.getFolder/setFolder/checkFolder` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les entrées de ces méthodes ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/migrations-frozen.test.ts` (uniquement si une migration est ajoutée ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P4B-dossier-partage.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; mission corrigée par la contre-revue indépendante lorsqu'elle existe). Passages accordés (P-6) sur les fichiers de chantiers à l'arrêt ; P1a, P3a, P8a sont intégrées dans `claude/scr-integration` ; COM-1a est en cours et partage `catalog.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : modifications en ajout seulement, la coordination résout les conflits d'ajout.

2026-10-25 — P4B : réglage hors espace (`settings.ts` `documentsFolders`, clé = id d'espace), `documents.getFolder/setFolder/checkFolder`, `folder.ts` (contrôle borné, copie vérifiée sans écrasement, garde d'écriture), `abs()`/`absWrite()` du service, `integrity.ts` (`skipDocuments`) et `manager.ts`, `archive.ts` (exclusion, note dans l'instantané, message, refus à la restauration sans réglage), `shell.openPath`/`showItemInFolder`, `relativeFile`, écran `FolderSettings`, guide 08 et `CONTRACTS.md`.
2026-10-25 — Vérifié : `tsc` (node et web) sans erreur ; `lint:boundaries` conforme ; `documents-dossier-partage` (11 essais), `backup-dossier-documents` (5), `documents-access` (+1 : lecteur d'un autre projet refusé, rouge sans la correction de `relativeFile`), `audit-data-integrity` (+1), `main-shell` verts ; e2e `documents.spec.ts` 3/3 après `node scripts/build.mjs` ; lot ciblé (73 fichiers, 828 essais) : 9 rouges, tous déjà rouges sur la base. Relecture adversariale du diff faite (corrigé : candidat relatif de `checkFolder`).

## Limites (écrites aussi au guide 08)

- Pas de coédition ni de verrou entre postes ; le dossier est sauvegardé par l'entreprise ; droits = ceux du partage ; chemins UNC, casse et chemins longs Windows **non vérifiés** ; un partage coupé peut bloquer une écriture synchrone (le délai maximal ne borne que les contrôles asynchrones : écran, ouverture).
- Une copie locale inutilisée subsiste après le réglage (aucune suppression) ; elle est incluse dans les sauvegardes. Un document écrit pendant la copie d'un changement de dossier peut manquer dans le nouveau (`missing` le signale).
- État par document : le contrat `WorkingCopyStatus` n'a pas d'état « dossier injoignable » (non modifié) : l'écran du réglage et les messages d'erreur le disent, la liste montre « manquant ».
- Les pièces jointes de réunion, imports et enregistrements restent dans l'espace (D1 : documents seuls).
- Écran du réglage : typecheck seulement, **pas d'essai e2e** de l'écran lui-même.

## Points ouverts (décisions à prendre par le propriétaire ou la coordination)

- **O1 — poste sans fichier local** : l'espace ne s'ouvre pas sans ses fichiers de documents tant que le dossier n'est pas réglé, et le réglage se fait espace ouvert (écran) : un poste qui a seulement reçu la base (ou une sauvegarde restaurée sur un nouveau poste, refusée sans réglage — consigne de la mission) est dans l'impasse. Pistes : réglage à l'accueil ou à la jonction (`sync.join`) ; option de restauration qui prend un dossier. Les essais simulent le réglage en l'écrivant dans les réglages du poste.
- **O2 — restauration en copie** refusée (nouvel identifiant d'espace : le réglage du poste ne la suit pas).
- **O3 — réalignement (`sync/**`)** : non modifié ; l'essai deux postes prouve que des copies locales déjà servies ne gênent pas le réglage (`alreadyThere`) mais aucun essai sur un vrai réalignement avec dossier réglé.

## Demandes au coordinateur

- **Fichiers modifiés hors liste attribuée** (minimaux, nécessaires au câblage ; à ratifier ou reprendre) : `src/backend/app/backend-app.ts` (+1 ligne : `documentsFolderOf` passé au gestionnaire d'espaces), `src/backend/modules/backup/index.ts` (+1 ligne : réglage du poste passé à `restoreArchive` ; P8b touche ce fichier, un conflit d'ajout est possible), `src/main/main.ts` (+2 lignes : dossier des documents passé aux gestionnaires du shell), `src/renderer/features/documents/index.tsx` (+2 lignes : section « Dossier des documents »). Sans eux, ni l'ouverture sans fichier local, ni la restauration, ni l'ouverture d'un document du dossier ne fonctionnent dans l'application assemblée.
- Inscrire au registre la ligne `UC25.dossier-partage` (CTRL-5) et, si besoin, la fonction d'ouverture de fichiers de `shell-handlers.ts`.
- `tests/unit/main-shell.test.ts` (non attribué) : le cas du 4ᵉ paramètre de `canShowItemInFolder` est couvert dans `tests/integration/documents-dossier-partage.test.ts`.
- Essais rouges **déjà rouges sur la base** (vérifié par `git stash`) : `tests/unit/access.test.ts` (66 méthodes toujours permises pour un plafond de 65), `tests/integration/access.test.ts` (4), `tests/integration/documents-one.test.ts` (4). Non corrigés ici.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
