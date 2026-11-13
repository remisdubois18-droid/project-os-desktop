# V2-1-STUDIO — Vague 2 de l’audit avant diffusion, domaine « Studio de méthodes » (D-216)

- **Branche** : `claude/v2-1-studio`, depuis la tête `cf5921e` (`claude/orchestration-base`, intégration g46). Poussée sur cette branche seule.
- **Méthode** : par élément, essai rouge commité d’abord, correctif minimal, essai vert, mutation constatée, `npm run typecheck` à 0, commit « V2-n : <élément> », push aussitôt.

## Liste reçue

1. Champs de nom du Studio à `maxLength` 200 alors que le noyau rogne à 120 (`StepDeliverables.tsx` 99, 197, 212 ; `StepMeetings.tsx` 89 ; `RuleSentence.tsx` 130).
2. La liste de la fenêtre « Retirer l’étape » (« Document attendu : », « Réunion attendue : ») n’a aucun essai de rendu.
3. D1 d’AUD-1 : « Clé » ou « nom court » (import, éditeur, visionneuse des statuts, bibliothèque).
4. D2 d’AUD-1 : « état » ou « statut » (éditeur de statuts, visionneuse, simulation).
5. D3 d’AUD-1 : « (s) » dans `LibraryPage.tsx:484` et autres écrans hors Studio.
6. Trancheurs : D1 → `docs/ergonomie/GLOSSAIRE_METHODES.md` (« nom court ») ; D2 → SM-27 (« Statut ») ; D3 → seulement mes fichiers.

## Fichiers attribués

`src/renderer/features/studio/**`, `src/core/studio/**`, `src/core/domain/method-validation.ts`, `src/core/domain/method-reader.ts`, `src/backend/modules/core/methods.ts`, `src/backend/modules/studio/**`, `src/backend/modules/packs/**`, `src/core/packs/**`, `src/renderer/features/packs/**`, et leurs essais.

## Journal
