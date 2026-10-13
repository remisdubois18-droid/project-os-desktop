# WIN-X4 — Qualification Windows réelle sans activation prématurée

- **Branche** : `codex/resolution-windows-x4`
- **UC** : UC-38
- **État** : prévu ; moment A du 13 octobre 2026
- **Responsable fonctionnel** : N, sous-lot de qualification ; COORD conserve l’intégration et les interfaces communes
- **Base** : d5d20c1a, corrections intégrées
- **Autorisation** : arbitrages explicites du propriétaire, 13 octobre 2026 ; preuve externe AUTORISATIONS.json. Aucun coût supplémentaire ni affaiblissement du sandbox autorisé.

## Fichiers proposés, non attribués avant revue A

- `scripts/windows/qualify-extensions.ps1`
- `tests/fixtures/extensions/windows-qualification/**`
- `tests/integration/windows-extension-qualification.test.ts`
- `.github/workflows/qualification-extensions-windows.yml`

## Interfaces et exclusions

COORD garde contrats publics, catalogue, runner partagé, packaging, contrôle licences, registre et intégration. Aucun autre chantier ne les modifie. Aucun nouveau modèle Notes, export ONE ni éditeur. Le moteur Rust existant doit être repris. Les domaines SheetJS autorisés ne constituent pas une preuve de téléchargement réussi. win32 reste désactivé tant que la qualification réelle est incomplète. ODB/MPP restent partiels.

## Résultats attendus

Provenance/version/licences/empreintes exactes ; fichiers fictifs redistribuables ; tests réels nominal/erreurs/pertes/permissions/révocation selon lot ; aucune case couverte sans preuve. Revue indépendante A/B/C et régressions sur assemblage nécessaires.
