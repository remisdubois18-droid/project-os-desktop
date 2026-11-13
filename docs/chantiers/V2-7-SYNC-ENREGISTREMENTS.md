# V2-7 — Synchronisation et enregistrements (vague 2 de l’audit avant diffusion, D-216)

Branche : `claude/v2-7-sync-enregistrements`, créée depuis `claude/orchestration-base` (intégration g46, non close), tête `cf5921e`.

## Étape 0 — Liste reçue et fichiers attribués

Fichiers corrigeables : `src/backend/modules/sync/**`, `src/backend/sync-server/**`, `src/core/sync/**`, `src/renderer/features/sync/**`, `src/renderer/features/connectors/SyncPanel.tsx`, `src/backend/modules/recordings/**`, `src/core/recordings/**`, `src/renderer/features/recordings/**`, leurs essais, et les essais d’autres domaines cités au point 3 (assertions seulement).

1. Refus d’inscription AUD-7.11 : la phrase doit mener à un écran qui existe ; saisies non envoyées gardées et situées.
2. Garde après `POST /v1/register` : lire l’identité avant ; aucun nœud inscrit sur l’autre point.
3. Essais relâchés (`s?`, `(?:s|\(s\))?`) à resserrer, avec mutation par fichier.
4. Note « Limites » de `SyncPage.tsx` : « copie complète » fausse pour un compte limité ?
5. Demande D-B d’AUD-7 : vérifier seulement sa description.
6. Demande D-A d’AUD-7 : laissée à V2-3 si `ConnectionAccess.tsx` n’est pas déjà corrigé.

## Journal

(un élément par ligne : reproduit ou non, essai, commits, mutation)

## Documents à reprendre par ORCH

(aucun pour l’instant)

## Demandes

(aucune pour l’instant)

## Restitution

(à la fin)
