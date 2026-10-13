# XLSB — Export XLSB officiel local, fidélité et pertes

- **Branche** : `codex/resolution-xlsb`
- **UC** : UC-23 à UC-28
- **État** : intégré localement ; qualification composée Linux sur 1fb695ab et revue C indépendante favorable le 13 octobre 2026 ; sous-ensemble partiel, FORMATS relançable
- **Responsable fonctionnel** : FORMATS, sous-lot délégué borné ; COORD conserve l’intégration et les interfaces communes
- **Base** : d5d20c1a, corrections intégrées
- **Autorisation** : arbitrages explicites du propriétaire, 13 octobre 2026 ; preuve externe AUTORISATIONS.json. Aucun coût supplémentaire ni affaiblissement du sandbox autorisé.

## Fichiers attribués après revue A/B

- `scripts/sheetjs/**`
- `src/backend/modules/documents/xlsb.ts`
- `src/core/formats/conversions.ts`
- `tests/unit/documents-xlsb.test.ts`
- `tests/integration/documents-xlsb.test.ts`
- `tests/e2e/documents-xlsb.spec.ts`

## Interfaces et exclusions

COORD garde contrats publics, catalogue, runner partagé, packaging, contrôle licences, registre et intégration. Aucun autre chantier ne les modifie. Aucun nouveau modèle Notes, export ONE ni éditeur. Le moteur Rust existant doit être repris. Les domaines SheetJS autorisés ne constituent pas une preuve de téléchargement réussi. win32 reste désactivé tant que la qualification réelle est incomplète. ODB/MPP restent partiels.

## Résultats attendus

Provenance/version/licences/empreintes exactes ; fichiers fictifs redistribuables ; tests réels nominal/erreurs/pertes/permissions/révocation selon lot ; aucune case couverte sans preuve. Revue indépendante A/B/C et régressions sur assemblage nécessaires.

## Actualisation P-10 par COORD — P-6, 13 octobre 2026

COORD reprend uniquement l’état documentaire de cette fiche et les lignes correspondantes du registre/README : intégration locale qualifiée sur 1fb695ab, revue indépendante composée favorable. Aucun changement de code, de responsable ni de couverture. FORMATS reste relançable, FONC-002 partielle ; WIN-X4 reste actif et non qualifié.
