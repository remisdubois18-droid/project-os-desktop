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

- **1 (phrase sans écran)** — reproduit (lecture : la phrase citait `sync.join`, « par l’API et les tests seulement » ; l’écran existant est l’assistant « Rejoindre une équipe », section « Mise en place de l’équipe » ou accueil sans espace ouvert, `TeamSetupPage.tsx`, `JoinWizard.tsx`). Essai rouge `tests/integration/v2-7-point-reinstalle.test.ts` (point réinstallé à la même adresse, nouvelle identité : refus VALIDATION, phrase avec « Rejoindre une équipe » et « Mise en place de l’équipe », sans `sync.join`, « saisies non envoyées restent dans cet espace », saisie toujours lisible). Rouge constaté sur la phrase. Correctif : constante `OTHER_POINT_MESSAGE` (`service.ts`). Le `JoinWizard` ouvre l’espace rejoint dans un dossier nouveau ; l’espace actuel reste intact : la phrase le dit. Vert ; commits « V2-7 : refus d’un point réinstallé, essai rouge » puis correctif.
- **2 (garde après l’inscription)** — reproduit (la garde lisait `r.pointId` après `POST /v1/register`). Même essai : `jetons-des-comptes.json` du nouveau point, `nodes` égal à `[]` après le refus (rouge avant correctif). Correctif : identité lue sans jeton (`identityAt`) avant l’inscription ; la garde d’après reste pour un point qui ne répondrait pas à l’identité, et sa phrase dit le jeton à ressaisir. Mutation constatée : garde d’avant neutralisée, essai rouge (`nodes` non vide).
- **4 (note « Limites »)** — reproduit : l’autorité sert un état réduit et un tirage restreint à la portée du compte (`authority.ts`, `readableProjectsOf`, `reducedArchive`, `served_scope`), donc « copie complète » est faux pour un compte limité. Essai rouge `tests/unit-web/v2-7-limites-portee.test.ts` (commit « note Limites, essai rouge »), correctif de la phrase dans `SyncPage.tsx`, vert ; mutation (correctif retiré) : rouge constaté.

## Documents à reprendre par ORCH

(aucun pour l’instant)

## Demandes

(aucune pour l’instant)

## Restitution

(à la fin)
