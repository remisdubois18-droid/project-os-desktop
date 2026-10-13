# ONE-DOCS — Documents ONE, original conservé et aperçu texte avec pertes

- **Branche** : `codex/resolution-one-docs`
- **UC** : UC-23 à UC-28
- **État** : actif ; moment A du 13 octobre 2026
- **Responsable fonctionnel** : FORMATS, sous-lot délégué borné ; COORD conserve l’intégration et les interfaces communes
- **Base** : d5d20c1a, corrections intégrées
- **Autorisation** : arbitrages explicites du propriétaire, 13 octobre 2026 ; preuve externe AUTORISATIONS.json. Aucun coût supplémentaire ni affaiblissement du sandbox autorisé.

## Fichiers attribués après revue A/B

- `src/backend/modules/documents/one.ts`
- `src/backend/modules/documents/service.ts`
- `src/backend/modules/documents/index.ts`
- `src/renderer/features/documents/PreviewFileAction.tsx`
- `tests/unit/documents-one.test.ts`
- `tests/integration/documents-one.test.ts`
- `tests/e2e/documents-one.spec.ts`
- `docs/formats/LECTEUR_ONE.md`
- `docs/chantiers/CORR-ONE-DOCS.md`

## Interfaces et exclusions

COORD garde contrats publics, catalogue, runner partagé, packaging, contrôle licences, registre et intégration. Aucun autre chantier ne les modifie. Aucun nouveau modèle Notes, export ONE ni éditeur. Le moteur Rust existant doit être repris. Les domaines SheetJS autorisés ne constituent pas une preuve de téléchargement réussi. win32 reste désactivé tant que la qualification réelle est incomplète. ODB/MPP restent partiels.

## Résultats attendus

Provenance/version/licences/empreintes exactes ; fichiers fictifs redistribuables ; tests réels nominal/erreurs/pertes/permissions/révocation selon lot ; aucune case couverte sans preuve. Revue indépendante A/B/C et régressions sur assemblage nécessaires.
