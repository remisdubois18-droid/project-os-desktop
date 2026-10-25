# P4B — Documents dans un dossier partagé de l’entreprise

- **Branche** : `claude/p4b-dossier-partage` (depuis `claude/scr-integration`)
- **UC** : UC-25, UC-27
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 13)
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
