# Correction IDENTITE — Identité et droits des copies

- **Branche** : `codex/corrections-identite`
- **UC** : UC-36, UC-42
- **État** : actif, moment A du 12 octobre 2026
- **Mission** : corriger SEC-001, UX-004 du registre d’audit indépendant, demande explicite du propriétaire après audit.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/access/**`
- `src/core/access/**`
- `src/backend/app/vault.ts`
- `src/renderer/features/access/**`
- `src/renderer/features/my-work/**`
- `src/renderer/components/permissions.ts`
- `tests/unit/audit-identity*.test.ts`
- `tests/integration/audit-identity*.test.ts`
- `tests/unit-web/audit-identity*.test.ts`
- `tests/e2e/audit-identity*.spec.ts`
- `docs/chantiers/CORR-IDENTITE.md`

## Contrats et limites

Réutiliser les services et protections existants. La coordination conserve les contrats publics `src/core/contracts/**`, `src/backend/modules/types.ts`, `src/backend/app/backend-app.ts`, main/preload et dépendances. Proposer toute évolution de port avant de modifier ses appelants. Aucun accès aux profils personnels, aucune publication ; les sources et preuves de l’audit initial restent immuables.

## Validation

Reproductions indépendantes du dossier d’audit, cas nominaux témoins et tests ciblés de non-régression ; typage puis campagne de l’assemblage par la coordination. Pas de suppression d’assertion ou de protection. Les essais Windows matériels restent distincts.

## Journal

2026-10-12 — Attribution proposée avant code. Sources antérieures : révision 6d2fb072 ; aucune autre branche applicative concurrente hors ascendance identifiée par la revue indépendante.

2026-10-12 — Lancement autorisé après revue indépendante : aucun chevauchement trouvé ; attribution statique vérifiée. Les corrections ne sont pas encore intégrées ni validées.
