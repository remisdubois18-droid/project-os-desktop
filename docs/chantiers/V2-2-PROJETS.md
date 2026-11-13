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
| 1 | Non reproduit comme défaut : le correctif `isText` (AUD-13) existe ; c’est l’**essai** qui manquait. | `aud-2-noms-invisibles` « AUD-13 : … textes du contenu » : 7 textes (nom d’étiquette, titre, type et case de modèle de carte, titre de carte, titre et case de liste d’une carte) × 7 chaînes invisibles, `VALIDATION` attendu | `8faefc0` (livré avec la fiche d’étape 0, par erreur de regroupement) | `!isBlankText(v)` retiré de `isText` : rouge (« nom d’étiquette ») ; remis |
| 2 | Non reproduit comme défaut : essai manquant. | `aud-2-mots` : singulier « (elle reste dans l’historique) » ajouté au cas à 1 valeur ; nouveau cas à 2 valeurs (constructible : deuxième élément avec description) « elles restent » | `0a5ecec` | branche d’accord inversée : les deux essais rouges ; remise |
| 3 | Reproduit : `handlers.ts:251` apostrophe droite. | `sync-references-portees` ligne 351 mise au texte exact avec ’ (`toMatchObject`, message exact) : rouge | essai rouge `dd5f3a6`, correctif `8661499` | texte d’origine rétabli : rouge (constaté sur la tête sans correctif) |
| 4 / 7 | **Pas corrigé : Demande 1.** Les colonnes laissent passer les doublons **exacts** par un choix ratifié (« choix 6 i », `d1b-colonnes-api` : « les doublons sont permis »). La règle existante qui plie casse et accents est celle des **étiquettes** (`validateLabelName`, D2A) : objet voisin, mais refuser « doublon » après « Doublon » tout en acceptant « Doublon » deux fois serait incohérent. | — | — | — |
| 5 | Reproduit pour les dates atteignables par l’API (`workcal.setTeam`) : « hors 2000-01-01 à 2999-12-31 : 1999-12-31 » et « L’ancre du rythme doit être un lundi : 2026-05-05 » (dates ISO). `Rythme donné deux fois : weekdays ou weeks` n’est **pas atteignable** par l’API (le service construit l’entrée lui-même) : laissé. « invalide : <saisie> » laissé (la saisie n’est pas une date). | `aud-2-mots` « AUD-10 (suite) » : rouge | `workdays.ts` : `formatDateFr` (essai rouge `35b4235`, correctif `dbd9aa1`), « hors 2000 à 2999 » | rouge avant correctif (constaté), vert après ; cal-* 755 essais verts |
| 6 | Reproduit : « conforme(s) », « élément(s) pour N attendu(s) » (`phases.ts`). | `tests/unit/v2-2-controles-passage.test.ts` ; `sm08-integration`, `sm08-confidentialite` et `sm14-confidentialite` mis au **texte exact** (`toEqual` gardés ; singulier et pluriel essayés) | (essai rouge `af3db05`, correctif `1845447`) `phases.ts` : accord (« 1 sur 1 conforme », « 2 sur 3 conformes », « 1 élément pour 1 attendu », « 2 éléments pour 2 attendus ») ; `isItemCheckDetail` reconnaît nouvelles **et** anciennes formes (décisions de jalon déjà enregistrées) ; référence du moteur régénérée (18 fichiers, **seules les phrases `detail` changent**, ligne `ECARTS.md` par fichier) | correctif retiré : 6 échecs ; remis |

**Passe de lecture** (domaine, mêmes méthodes) : « (s) » en chaîne de texte, apostrophes droites dans les textes visibles, « Phase »/« dérogation » à l’écran : aucun autre cas (restes : commentaires de code et descriptions techniques de migrations, non visibles).

## Demandes (hors de mes fichiers, ou décision métier)

1. **Colonnes de même nom à la casse ou aux accents près** (éléments 4 et 7) : décision propriétaire (le « choix 6 i » ratifié permet les doublons ; les étiquettes, elles, les refusent). Correctif prêt à écrire si le propriétaire tranche : `validateColumnLabel` comparée par `foldText` dans `board.createColumn`/`updateColumn` (et cas des postes qui créent la même colonne en même temps, déjà prévu « permis » pour le rejeu).
2. **Documents à reprendre par ORCH** (je n’y touche pas) : `docs/chantiers/COLLAB-S3-REFERENCES.md:16` cite encore « l'a en entier » avec l’apostrophe droite ; la fiche `docs/chantiers/AUD-2-PROJETS.md` (Demandes 2, 4, 6, 7 traitées ici) ; les décisions de jalon enregistrées avant ce lot gardent leur ancien texte « (s) » (reconnu, non réécrit : aucune migration).
3. `src/renderer/features/projects/copy-text.ts:15` : le commentaire cite « élément(s) » (la fonction, elle, accorde bien) : sans effet à l’écran.

## Limites

- Rien n’a été vu par une personne, rien essayé sous Windows ; tout est exécuté sous Linux (conteneur).

## Vérification finale (Linux, conteneur ; `npm run typecheck` à 0)

- **`npx vitest run`** : 1 469 fichiers (6 en échec, 1 460 réussis, 3 ignorés) ; 15 742 tests : **19 échecs**, 15 575 réussis, 147 ignorés, 1 échec attendu. Les 19 échecs sont tous des échecs connus du conteneur : `documents-one` (4), `formats-pieces` (1 d’intégration, 1 unitaire), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun autre.
- **`node scripts/build.mjs`** : terminé.
- **e2e** : aucun fichier `tests/e2e/*.spec.ts` ne cite un texte changé (recherche des formes exactes). Fumée seulement : `sm09-frise-etapes` et `phase-roles` : 12 réussis. Pas d’e2e complet.
- Rien n’a été vu par une personne ; rien essayé sous Windows.
