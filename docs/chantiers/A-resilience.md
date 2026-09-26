# Chantier A — Résilience de l'espace : sauvegarde, export, restauration, journal d'audit

- **Branche** : `claude/chantier-a-resilience` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-03 (complet), UC-37 (écran d'audit, intégrité) ; parcours transversal 4 « Résilience »
- **Dépend de** (lecture seule) : format d'espace (`src/backend/workspace/layout.ts`), session et services du noyau,
  crochet `beforeMigrate`, API `shell.*`, `workspace.*`, `history.list`

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/backup.ts` (contrat du module, méthodes `backup.*` ; ajouter aussi les méthodes du journal
  sous le préfixe `backup.` ou demander un contrat `audit`)
- `src/core/backup/**` (logique pure : format d'archive, manifeste, vérifications)
- `src/backend/modules/backup/**`
- `src/renderer/features/backup/**`, `src/renderer/features/history/**`
- `tests/unit/backup*.test.ts`, `tests/integration/backup*.test.ts`, `tests/integration/audit*.test.ts`,
  `tests/e2e/resilience.spec.ts`
- `docs/chantiers/A-resilience.md`
- `package.json` / `package-lock.json` uniquement pour ajouter une bibliothèque d'archive après revue de licence

## Résultats attendus

1. **Sauvegarde** (`backup.create`) : archive unique (extension proposée `.posbackup`) contenant un instantané cohérent
   de la base (`VACUUM INTO`), l'arborescence `files/`, un manifeste (`project-os/backup` v1 : identifiant et nom de
   l'espace, date, version du logiciel, migrations appliquées, empreinte SHA-256 de chaque fichier). Verrou exclu.
2. **Inspection** (`backup.inspect`) : lecture et contrôle d'une archive sans rien modifier (format, empreintes,
   compatibilité des migrations, résumé : projets, objets, date).
3. **Restauration** (`backup.restore`) : dans un dossier vide ou inexistant, jamais par-dessus un espace ; contrôle
   complet **avant** toute écriture définitive (extraction temporaire, empreintes, `quick_check`, migrations connues) ;
   en cas d'échec, rien ne subsiste et l'espace courant n'est pas touché. Ouverture ensuite par `workspace.open`.
4. **Export lisible** (`backup.exportData`) : export JSON documenté de toutes les données (méthodes, projets, objets,
   liens, propositions, historique) pour « quitter l'outil avec ses données » (D-02).
5. **Sauvegarde automatique avant migration** via `beforeMigrate` (emplacement à documenter, exclu des sauvegardes) ;
   un échec de sauvegarde annule l'ouverture.
6. **Écran « Sauvegarde et restauration »** (section d'espace) : sauvegarder (dialogue d'enregistrement), vérifier,
   restaurer dans un nouveau dossier, exporter, liste des sauvegardes automatiques.
7. **Écran « Journal »** (section d'espace, UC-37) : tous les événements de l'espace, filtres (projet, type d'élément,
   auteur, période, texte), pagination, détail avant/après, export CSV. Lecture seule.

## Critères de validation

- Intégration : sauvegarde → restauration avec une **nouvelle installation** (nouveau dossier de réglages) → données
  identiques via l'API (projets, objets avec champs/état/révision/provenance, liens, propositions, méthodes y compris
  brouillons, nombre et dernier numéro d'événements) et fichiers identiques.
- Archives invalides refusées avec un message explicite, sans laisser de dossier et sans altérer l'espace ouvert :
  archive tronquée, octet modifié, format inconnu, migration inconnue (version plus récente).
- `beforeMigrate` : sauvegarde créée avant une nouvelle migration de module ; échec → ouverture annulée.
- e2e `resilience.spec.ts` : données créées → sauvegarde depuis l'écran (dialogue simulé via
  `electronApp.evaluate`) → fermeture → restauration dans un nouveau dossier → ouverture → données visibles dans les
  vues ; journal filtré par projet et par auteur.
- `npm run verify` vert.

## Demandes au coordinateur

(vide)

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — **Étape 1 : backend** (session chantier A). Base constatée verte (`npm run verify` : 39 tests, 3 e2e).
  Fait : format `project-os/backup` v1 (`src/core/backup/format.ts`), CSV (`src/core/backup/csv.ts`), codec ZIP sans
  dépendance (`node:zlib`), `backup.create/inspect/restore/exportData/listAutomatic`, sauvegarde automatique
  `beforeMigrate` (sous `files/backup/auto/`), journal `backup.auditQuery/auditFacets/auditExportCsv/auditIntegrity`.
  Vérifié : `npm run check` → 8 fichiers, 60 tests verts (dont `backup.test.ts`, `audit.test.ts`,
  `backup-format.test.ts`). Reste : écrans Sauvegarde et Journal, e2e `resilience.spec.ts`, compte rendu.
- 2026-09-26 — **Étape 2 : écrans et e2e**. Fait : section « Sauvegarde et restauration » (sauvegarder, vérifier,
  restaurer dans un nouveau dossier, exporter, sauvegardes automatiques), dialogue `RestoreBackupDialog` exporté,
  section « Journal » (filtres projet/type/auteur/période/texte, pagination, détail avant/après, export CSV, intégrité),
  e2e `tests/e2e/resilience.spec.ts`. Vérifié : `npm run verify` → 60 tests, 4 e2e verts ; `npm run licenses` OK.
  Reste : fusion de la coordination, compte rendu final.
