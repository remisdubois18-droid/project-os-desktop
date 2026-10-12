# Correction DATA — Intégrité et récupération

- **Branche** : `codex/corrections-donnees`
- **UC** : UC-02, UC-03, UC-16, UC-27
- **État** : actif, moment A du 12 octobre 2026
- **Mission** : corriger ARCH-001, ARCH-002, ARCH-003, ARCH-004 du registre d’audit indépendant, demande explicite du propriétaire après audit.

## Fichiers attribués (seuls modifiables)

- `src/backend/workspace/session.ts`
- `src/backend/workspace/manager.ts`
- `src/backend/workspace/lock.ts`
- `src/backend/workspace/integrity.ts`
- `src/backend/util/json.ts`
- `src/backend/modules/core/items.ts`
- `tests/unit/audit-data*.test.ts`
- `tests/integration/audit-data*.test.ts`
- `src/backend/modules/backup/archive.ts`
- `src/backend/modules/backup/index.ts`
- `src/backend/modules/backup/integrity.ts`
- `docs/chantiers/CORR-DATA.md`

## Contrats et limites

Réutiliser les services et protections existants. La coordination conserve les contrats publics `src/core/contracts/**`, `src/backend/modules/types.ts`, `src/backend/app/backend-app.ts`, main/preload et dépendances. Proposer toute évolution de port avant de modifier ses appelants. Aucun accès aux profils personnels, aucune publication ; les sources et preuves de l’audit initial restent immuables.

## Validation

Reproductions indépendantes du dossier d’audit, cas nominaux témoins et tests ciblés de non-régression ; typage puis campagne de l’assemblage par la coordination. Pas de suppression d’assertion ou de protection. Les essais Windows matériels restent distincts.

## Journal

2026-10-12 — Attribution proposée avant code. Sources antérieures : révision 6d2fb072 ; aucune autre branche applicative concurrente hors ascendance identifiée par la revue indépendante.

2026-10-12 — Lancement autorisé après revue indépendante : aucun chevauchement trouvé ; attribution statique vérifiée. Les corrections ne sont pas encore intégrées ni validées.

2026-10-12 — Diagnostic DATA en lecture seule de l’intégration : export JSON toujours borné à 500 lignes ;
24 tests intégrité/export passent. Le sondeur de heap comptait les déchets entre collectes (32,14 Mo brut contre
2,81 Mo vivant). COORD reprend `tests/integration/backup-export-stream.test.ts` pour mesurer le heap vivant
après collecte, avant/après le démarrage fourni en fonction ; seuil et assertions des 8 000 lignes conservés.
