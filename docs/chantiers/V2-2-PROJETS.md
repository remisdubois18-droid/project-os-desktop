# V2-2 : vague 2 de l’audit avant diffusion, domaine « projets » (D-216)

- **Branche** : `claude/v2-2-projets`, depuis la tête extraite `claude/orchestration-base` (intégration g46, non close) ; poussée sur elle seule.
- **Fichiers attribués** : `src/backend/modules/core/**` sauf `methods.ts` ; `src/core/domain/**` hors `method-validation.ts`, `method-reader.ts`, `text.ts` ; `planning`, `workcal`, `boards`, `boardmodels`, `cardfiles`, `checklists`, `labels`, `rules`, `automations` ; `src/renderer/features/projects/**` ; `workdays`, `trash` ; leurs essais. Passages accordés : l’assertion de `tests/integration/sync-references-portees.test.ts` qui cite `handlers.ts` (élément 3), l’essai `sm02` et sa référence si elle fige un texte de contrôle de passage (élément 6). Jamais un fichier de méthode fournie.
- **Interdits** : fonction neuve, remaniement, contrat, migration, grille des droits, SD, CF, méthodes figées, fichiers des autres lots V2, V2-7.

## Liste reçue

1. (mineur) Essai manquant : contenu d’un modèle de tableau, `isText` (`board-model.ts`).
2. (mineur) Essai manquant : accord « elle reste / elles restent » (`project-migration.ts`).
3. Demande 2 d’AUD-2 : apostrophe droite de `handlers.ts:251`, texte épinglé par `sync-references-portees.test.ts`.
4. Demande 4 d’AUD-2 : noms de colonnes en double à la casse près.
5. Demande 6 d’AUD-2 : messages techniques de `workdays.ts`.
6. Demande 7 d’AUD-2 : « (s) » des contrôles de passage d’étape (`phases.ts`).
7. Règle pour l’élément 4 : corriger seulement si une règle existante compare déjà ces noms sans casse ni accents.

## Journal

| N° | Reproduit ? | Essai | Commit | Mutation |
|---|---|---|---|---|
