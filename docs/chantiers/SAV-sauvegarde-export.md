# Chantier SAV — Sauvegarde programmée et export

Créée le 2026-10-23 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-sav-sauvegarde-export`).
C'est l'état de reprise si la session s'arrête.

## Origine

Revue complète du propriétaire du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`) et plan de reprise validé le 2026-10-23
(`docs/revue/PLAN_REPRISE_2026-10-20.md`) : chantier (b) 5 du plan : sauvegarde programmée, export au choix chiffré ou en clair, avertissement OneDrive, réservations à l'administrateur (REV-DE-1 à 3). Zone proposée : `src/backend/modules/backup/**` sauf `audit.ts` (SEC le temps de la fuite du Journal), `src/renderer/features/backup/**`.

## État

Session lancée le 2026-10-23. Première étape : fiche de conception (périmètre, zone exacte, tranches, essais), relue
adversairement, avant tout code ; zone inscrite au registre par la coordination après la fiche.
