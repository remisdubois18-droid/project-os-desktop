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

Tout est fait sur la tête `cf5921e` (Linux, conteneur sans écran réel). Les numéros de commit « V2-n » suivent l’ordre de la liste : V2-1 = élément 1, V2-2 = élément 2, V2-3 = élément 3, V2-4 = élément 4.

| Élément | Reproduit ? | Essai | Commits | Mutation |
|---|---|---|---|---|
| 1. `maxLength` 200 sur cinq champs de nom | Oui (lignes citées, valeur 200 ; noyau à 120) | `tests/unit-web/v2-1-noms-bornes.test.ts` (5 essais, lit les lignes des champs) | `107149d` (rouge : 5 échecs, la ligne du champ trouvée avec 200), `290cbaf` (correctif : 120 sur les cinq ; `RuleSentence.tsx:115`, valeur d’une condition, laissé à 200 comme demandé) | correctif retiré : 5 rouges |
| 2. Liste « Document attendu : » / « Réunion attendue : » sans essai | Oui (trou d’essai) | e2e `tests/e2e/sm09-frise-etapes.spec.ts`, cas « V2-1 — retrait d’une étape qui porte des documents… » (méthode prête « Étapes contrôlées » 2.0.0 ajoutée puis copiée ; étape « Lancement » : 2 documents, 1 réunion) ; l’aide `ouvrirBrouillon` reçoit une option `pret` | `3d75513` (essai seul : aucun correctif à faire) | listes et condition de longueur retirées de `DraftEditor.tsx`, build refait : rouge (« Document attendu : Lettre de mission » absent) ; source restaurée |
| 3. D1 « Clé » → « nom court » | Oui : 36 lignes de texte dans mes fichiers (import, éditeur, visionneuse des statuts, bibliothèque, `LibraryPage`, refus du noyau et du serveur) | `tests/unit/v2-1-nom-court.test.ts` (balayage des textes hors commentaires ; seule exception : « Signer avec la clé de ce poste », clé de chiffrement) | `git log --grep "V2-3"` : rouge puis correctif | correctif absent = rouge (même code que le rouge commité) |
| 4. D2 « état » → « statut » | Oui : 61 lignes (éditeur de statuts, visionneuse, simulation, `core/studio/simulation.ts`, validation, packs, jalons) | `tests/unit/v2-1-statut.test.ts` (exceptions écrites : colonne « État » des versions du catalogue, « État inconnu » de la bibliothèque) | `git log --grep "V2-4"` : rouge puis correctif | correctif absent = rouge |
| 5. D3 « formulaire(s) » | **Non reproduit** dans mes fichiers : `LibraryPage.tsx:484` dit `plural(p.counts.forms, 'formulaire', 'formulaires')` (corrigé par AUD-8, `dad64d1`). Balayage `[lettre](s)`, `(nt)`, `(es)`, `(x)` sur tous mes fichiers : aucun pluriel entre parenthèses dans un texte. Les autres écrans nommés par D3 sont hors de mon domaine : voir Demandes | — | — | — |

Essais existants mis aux nouveaux textes (rendus exacts gardés, rien affaibli) : `packs.test.ts` (4 lignes), `sm18-collisions`, `stu-starter` (2), `sm13-ecrans-v2`, `method-validation-linked`, `sm24-controles` (titre et 2 phrases), `stu-jalons` (4 lignes) ; e2e `sm13-methode-v2`, `studio`, `workflow-models`, `stu-jalons`, `fin-b1-objets-lies`.

## Passe de lecture (même défaut ailleurs dans mon domaine)

- Bornes `maxLength` comparées au contrat : titre d’élément de départ 200 (contrat 200), auteur de pack 200 (contrat 200), descriptions 2 000 / 5 000, messages 500 : conformes. Rien d’autre trouvé.
- Apostrophes droites et mots interdits (« Phase », « dérogation », « workflow », « objet », « opérande ») dans les textes affichés : rien.
- Le balayage « clé » et « état » a trouvé en plus des lignes hors de la liste nommée (noyau, serveur, packs, jalons) : corrigées avec le même essai, car c’est le même défaut.

## Documents à reprendre par ORCH (non touchés)

*Repris le 2026-11-13 : `docs/guide/03-methodes-studio.md` (états, clés, nom court), `docs/guide/05-phases-jalons.md` (« Catégorie de statut », « statut « fait »), `docs/VERIFICATION_WINDOWS.md` (H14.8, H14.11), `docs/ergonomie/GLOSSAIRE_METHODES.md`. Les « clé interne » d’étape du guide (`03-methodes-studio.md`, paragraphe sur les étapes neuves) ne sont pas un écran de ce lot : laissées.*

- `docs/guide/03-methodes-studio.md` : lignes 262 (« ajoutez des états »), 277 (« d’état »), 282 (« ces états »), 288, 345 (« États retenus »), 349, 354 (« états inaccessibles »), 530 ; plus « Catégorie d’état » partout où le guide la cite.
- `docs/guide/05-phases-jalons.md`, `docs/VERIFICATION_WINDOWS.md` : citations éventuelles de « Libellé de l’état », « Ajouter l’état », « Tout état », « Catégorie d’état », « Nom court / Clé » (à relire).
- `docs/ergonomie/GLOSSAIRE_METHODES.md` : ajouter une ligne qui dit que « nom court » vaut aussi pour les refus du serveur, et que « état » ne reste que pour la colonne des versions.

## Demandes

- **D3 (suite)** : « (s) » dans les écrans hors de mon domaine (`ExtensionsPage.tsx`, `InstallDialog.tsx`, `CodePanel.tsx`, `BaselinesTab.tsx`, `RecordingsPage.tsx`, `AssistantsTab.tsx`, services de réunions et de documents) : non vérifiés ici, aux responsables des lots V2-2 à V2-6.
- **Autres écrans qui disent « clé »** : `providers-assistant-administration.spec.ts` cite « clés de méthode » (domaine de l’assistant) ; non touché.

## Résultats (exécutés)

- `npm run typecheck` : 0 erreur après chaque commit.
- `npx vitest run` complet (après l’élément 4, avant la fiche) : 1 462 fichiers réussis, 6 en échec, 3 ignorés ; 15 576 essais réussis, **19 en échec**, 147 ignorés, 1 échec attendu. Les 19 sont **tous des échecs connus du conteneur** : `documents-one` (4), `formats-pieces` (1 d’intégration, 1 unitaire), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun autre.
- `node scripts/build.mjs` : réussi. e2e (`node scripts/run-e2e.mjs`) de `studio`, `workflow-models`, `stu-jalons`, `fin-b1-objets-lies`, `sm13-methode-v2`, `sm09-frise-etapes`, `packs`, `stu-bibliotheque` : 21 réussis, 1 échec (`fin-b1-objets-lies`) **non reproduit** : relancé seul deux fois, vert deux fois ; cause du premier échec non établie (je n’ai pas gardé la trace) : je la tiens pour un aléa de charge, sans preuve.
- Non rejoués : `sm10`, `sm11`, `sm18`, `sm35`, `e-methode-*`, `studio-2` (leurs textes ne citent aucun mot changé d’après la recherche par phrases, mais je ne l’ai pas prouvé par une exécution).
- **Rien n’a été vu par une personne ni essayé sous Windows.**

## Restitution

- **Statut** : lot V2-1 rendu, pas « terminé » au sens de CLAUDE.md (pas d’essai humain ni sous Windows).
- **UC couverts** : UC-07 à UC-13 et UC-42 (textes et bornes des écrans du Studio et des packs). Aucun UC nouveau.
- **Fichiers modifiés (source)** : champs `StepDeliverables`, `StepMeetings`, `RuleSentence` ; textes de `DraftEditor`, `PackDialogs`, `LibraryDialog`, `WorkflowsEditor`, `MethodViewer`, `SimulationPanel`, `MilestoneEditor`, `packs/LibraryPage`, `packs/StudioInsert` ; `core/studio/{pack-import,starter-items,simulation,condition-analysis,condition-builder,milestone-editing,workflow-models}`, `core/packs/{format,insert,elements}`, `core/domain/method-validation`, `backend/modules/{studio/packs,packs/service,core/methods}`. Aucun contrat, migration ni méthode fournie touchés.
- **Décisions encore ouvertes** : aucune neuve ; les mots suivent le glossaire (« nom court ») et SM-27 (« Statut »), choix que le propriétaire n’a pas relus.
