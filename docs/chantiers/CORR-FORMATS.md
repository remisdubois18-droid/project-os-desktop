# Correction FORMATS — Fidélité et couverture

- **Branche** : `codex/corrections-formats`
- **UC** : UC-06, UC-16, UC-23, UC-24, UC-25, UC-26, UC-27, UC-28, UC-40
- **État** : actif
- **Mission** : FONC-001/002/003 et QA-004 limitée aux tests formats-matrix, formats-conversion et formats-libreoffice. Ne jamais déclarer un format couvert sans essai réel ; dépendances et contrats à COORD, parseurs existants réutilisés.

## Fichiers attribués (seuls modifiables)

- `src/core/documents/**`
- `src/core/formats/**`
- `src/backend/modules/documents/**`
- `src/renderer/features/documents/**`
- `src/core/presentations/**`
- `src/core/spreadsheets/**`
- `src/core/imports/mpx.ts`
- `src/core/imports/formats-extra.ts`
- `src/core/imports/ics.ts`
- `src/backend/modules/imports/service.ts`
- `src/renderer/features/imports/**`
- `tests/unit/formats*.test.ts`
- `tests/integration/formats*.test.ts`
- `tests/unit/audit-formats*.test.ts`
- `tests/integration/audit-formats*.test.ts`
- `tests/e2e/audit-formats*.spec.ts`
- `tests/fixtures/formats/**`
- `docs/formats/**`
- `docs/chantiers/CORR-FORMATS.md`

## Journal

2026-10-12 — Revue indépendante de découpage favorable. Aucun autre lot ne modifie ces chemins ; COORD en retire ses propres corrections. Audit original immuable ; commits locaux sans publication. Échantillons fictifs et licences documentées seulement.

2026-10-12 — Extension ICS : service et écran de l’import transférés de R. Réutiliser parseIcs en lecture seule ; contrat imports.ts tenu par COORD. Revue indépendante favorable avant code.
