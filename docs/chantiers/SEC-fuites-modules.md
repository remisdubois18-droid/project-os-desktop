# Chantier SEC — fuites restantes des modules

Créée le 2026-10-20 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-sec-fuites-modules`).
C'est l'état de reprise si la session s'arrête.

## Origine

Points restés ouverts après les chantiers `fuites-historique-listes` (`e7c7ed4d`) et `fuites-preparation-divergences`
(registre, section « Chantiers lancés le 2026-10-17 ») : `extensions.activity` et `extensions.panels` ; limite et position dans
`portfolio.targets` ; oracle d'existence d'`imports.preview` ; totaux de module et textes libres saisis, pour ces modules.
Ce sont des **constats à confirmer** (hypothèses), pas des défauts prouvés : chacun est d'abord sondé à la tête.

## Zone (attribution C-3)

- Fichiers : `src/backend/modules/{extensions,portfolio,imports}/**`, `src/core/extensions/**`, essais nouveaux et témoins de ces modules.
- Exclus : `src/backend/modules/access/service.ts` (`sd-T3a`, puis `uc08-FRR`), `src/backend/modules/documents/**` (`sd-T2c`),
  `src/backend/modules/core/**` (`uc08-E2`), `recordings/**` et `meetings/**` (UC08), `sync/**` (SD). Un correctif qui en aurait
  besoin est décrit ici pour la coordination, sans toucher ces fichiers.

## État

- 2026-10-20 : chantier inscrit au registre ; session à lancer.
- 2026-10-20 : session lancée ; quatre sondes de confirmation en cours (Opus 5.5 high, essais sondes `tests/integration/sec-sonde-*.test.ts`, non poussés) : `extensions.activity`/`panels`, `portfolio.targets`, `imports.preview`, totaux et textes libres. Résultats des sondes à reporter ici.

## Livraisons à intégrer

(à remplir par la session : tranche, commit, fichiers, ligne proposée pour le journal des contrats, ligne proposée pour STATUS,
commandes de vérification et résultats)
