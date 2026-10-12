# Correction QA — Recette reproductible

- **Branche** : `codex/corrections-qa`
- **UC** : UC-30, UC-31 ; transversal
- **État** : actif
- **Mission** : QA-004, reproduire et corriger les tests historiques rouges de l’audit, sans affaiblir leurs assertions ni modifier le produit. Helpers communs : demande préalable à COORD.

## Fichiers attribués (seuls modifiables)

- `tests/integration/sync-flux.test.ts`
- `tests/integration/sync-magasin-espace.test.ts`
- `tests/integration/sync-realign.test.ts`
- `tests/integration/sync-sec-autorite.test.ts`
- `tests/integration/workspace-chemin-long.test.ts`
- `tests/integration/extensions-writes.test.ts`
- `tests/e2e/access-code.spec.ts`
- `tests/e2e/access-consequences-reach.spec.ts`
- `tests/e2e/access.spec.ts`
- `tests/e2e/connectors-mail.spec.ts`
- `tests/e2e/copie-partielle.spec.ts`
- `tests/e2e/extensions-host.spec.ts`
- `tests/e2e/meetings.spec.ts`
- `tests/e2e/opening-progress.spec.ts`
- `tests/e2e/recordings-micro.spec.ts`
- `tests/e2e/sync.spec.ts`
- `tests/e2e/ux-droits-sans-trace.spec.ts`
- `docs/chantiers/CORR-QA.md`

## Journal

2026-10-12 — Revue indépendante : aucun chevauchement avec DATA/IDENTITE/AUDIO/FORMATS. Contrats produit et helpers partagés maintenus par COORD. Les jeux d’essai des autres lots ne sont jamais modifiés. Aucun test Windows n’est déclaré exécuté depuis Linux.
