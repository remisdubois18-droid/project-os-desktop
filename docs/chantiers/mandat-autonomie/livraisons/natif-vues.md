# Livraison — tranche natif-vues (D-288, vague 11, CH-389) : une seule vue de comparaison dans l'éditeur natif

Branche `claude/project-thread-gr6pwg` (désignée par la session), base `b5ab4550c8292f3a16dad4af14beec9e7d36fe79` (tête de
`claude/mandat-autonomie-cp`). Origine : passage demandé par doc-h2 (`livraisons/doc-h2.md`). Dette technique.
Statut : **livré** sous Linux, sur l'application construite. Windows et Word réel non essayés (Q12). Non vérifié sur le produit
assemblé (intégration par la coordination).

## Ce que le chef de projet peut faire

Rien de neuf : Claire compare deux versions d'un livrable Word, dans l'éditeur (« Comparer avec la version N-1 ») comme sur la page du
document (« deux versions quelconques »), et voit désormais **exactement la même vue** dans les deux cas. Les quelques écarts entre les
deux anciennes copies sont réglés dans le même sens partout (liste ci-dessous).

## Lignes couvertes et preuves

| Geste de la consigne | Preuve |
|---|---|
| 1. Une seule vue : `NativeCompare.tsx` porte `NativeReadView` (version entière), `NativeBlockView` (bloc seul), `LockedBlock`, `isMarker`, `NativeVersionsCompare` et ses lignes de tableau ; `NativeEditor.tsx` et `NativeMergePanel.tsx` n'en gardent aucune copie | unit-web `mandat-natif-vues.test.ts` (sources lues : aucune définition restante, aucun `COMPARE_LABEL` ni `compareNativeVersions` dans les deux écrans ; `NativeMergePanel` réexporte le même composant, `toBe`) |
| Rendu des deux écrans : « (à compléter) », bloc verrouillé, ligne de tableau modifiée, résumé, version illisible des deux côtés | unit-web, rendu réel du composant appelé comme l'éditeur (`testId="native-compare"`) et comme la page (par défaut) ; écran de fusion rendu sans `renderBlock` (vue partagée par défaut) |
| Écrans réels, textes visibles et noms accessibles des e2e | e2e rejoués **sans retouche** : `mandat-doc-h-fusion` (3), `mandat-doc-h2-fusion` (1), `documents-natif-pv` (2), `mandat-word-langue` (1), `mandat-doc-b3-livrables` (4), plus `mandat-doc-i` (1), `mandat-x-e` (2), `mandat-suites-libelles` (3) qui lisent `native-read` et le passage verrouillé |
| 2. `draftEdit`, cas `locked` : `start === null` lève une erreur (« Passage verrouillé sans rang dans la version de départ : jamais recopié ni remplacé par un autre passage. ») au lieu de garder le rang 0 ; avec un rang, `keep` à ce rang | unit-web (fusion sans rang, hors fusion sans rang de départ, avec rang) |
| Suite de la relecture : la demande de fusion (`nativeMergeEdits`, qui appelle `draftEdit` ou `savedMergeEdit`) est construite **dans** l'exécution gardée (`run`) : une erreur est dite à l'écran (bandeau d'erreur), rien n'est écrit, au lieu d'un rejet de promesse muet | unit-web (ordre dans `save`) ; e2e de fusion verts |

Panne : version illisible en blocs (avant **ou** après) → refus dit, aucune comparaison (unit-web) ; version arrivée pendant la fusion
(e2e doc-h et doc-h2 rejoués). Accès limité : sans objet (aucune donnée ni droit nouveaux).

Non couvert : aucun cas réel ne produit aujourd'hui un passage verrouillé sans rang (un brouillon n'en crée pas ; la règle de fusion
garde toujours celui de la version arrivée) ; le refus n'est donc essayé qu'en unitaire.

## Changements visibles (choix de la session, à confirmer)

Les deux copies différaient ; la vue unique retient une règle par contexte :

1. **Bloc seul** (comparaison et fusion, dans l'éditeur comme sur la page) : titre et intertitre en **gras, sans balise de titre**
   (le plan des titres de l'écran reste le sien, choix de doc-h2) ; paragraphe vide dit « (paragraphe vide) ». Avant, dans l'éditeur,
   ils étaient en `h3`/`h4` et le paragraphe vide n'apparaissait pas. La lecture d'une **version entière** garde `h3`/`h4` et omet la
   ligne vide, comme avant.
2. **Passage verrouillé** sur la page du document (comparaison et fusion de deux versions) : même bandeau que l'éditeur (« Passage
   verrouillé (motif) : gardé tel quel. Pour le modifier, ouvrez le document dans l'éditeur du poste. « aperçu » ») au lieu d'un badge
   suivi de « motif : aperçu ».
3. **Résumé** de la page : « 1 identique (non montré) » au singulier (la page écrivait toujours « non montrés »).
4. **Enveloppe `native-read`** : elle n'est plus imbriquée dans la comparaison ni dans l'écran de fusion de l'éditeur (chaque bloc y
   passait par `NativeReadView` à un bloc) ; elle n'entoure plus que la lecture d'une version entière et la version arrivée. Effet de
   bord utile : `editor.getByTestId('native-read')` ne trouve plus plusieurs éléments quand une comparaison ou une fusion est ouverte.
5. **Repère du passage verrouillé** sur la page du document : `data-locked="true"` (paragraphe) devient `data-native-locked="true"`
   (bandeau `role="note"`), celui de l'éditeur. Aucun essai ne lisait `data-locked`.
6. **Paragraphe vide décidé sur son texte** (`NativeCompare.tsx`, `blockView`, cas `text`) : un paragraphe dont le texte est vide est
   omis (version entière) ou dit « (paragraphe vide) » (bloc seul) ; un paragraphe qui a un texte est rendu par ses passages. La page
   du document décidait sur les passages (`spans`) : un paragraphe à texte mais sans passages y était dit « (paragraphe vide) », il
   est maintenant un paragraphe sans contenu affiché, comme dans l'éditeur.
7. **Refus** dans l'éditeur : nomme la version réellement illisible (avant : toujours la plus ancienne). Deux versions sans aucun bloc :
   « Aucune différence entre les deux versions. » dans l'éditeur aussi.

## Contrat et migration

Aucun changement du noyau, du contrat, de la partie locale ni de migration.

## Fichiers modifiés

- `src/renderer/features/documents/NativeCompare.tsx` (nouveau, vue partagée).
- `src/renderer/features/documents/NativeEditor.tsx` (copies retirées, `draftEdit` durci, en-tête).
- `src/renderer/features/documents/NativeMergePanel.tsx` (copies retirées, réexport pour `DocumentView.tsx`, `renderBlock` facultatif
  avec la vue partagée par défaut, demande de fusion construite dans `run`).
- `tests/unit-web/mandat-natif-vues.test.ts` (nouveau, 12 essais).
- Cette note.

## Commandes et résultats

- Préparation COMMUN § 6 complète (historique, `npm ci`, Electron, Access après réessais, Rust 1.90.0, lecteur ONE natif et wasm,
  bubblewrap, build) : réussie ; `990da057` présent.
- Essais rouges sur la base (copie de l'essai pointée sur les composants de la base) : **8 rouges**, 2 verts (réexport et `keep`
  avec rang, déjà justes).
- `npx vitest run tests/unit-web/mandat-natif-vues.test.ts` : 12/12 ; avec `mandat-doc-h2-ecran`, `mandat-v4-suites`,
  `mandat-doc-i-revue` : 30/30.
- `npx vitest run tests/unit-web/` : 541 fichiers, **5 443 essais verts** (après les corrections).
- `npx vitest run tests/unit/` : 806 fichiers (2 sautés), **11 856 verts**, 49 sautés (sur le premier commit ; seule l'interface a
  changé ensuite).
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` (mode statique, arbre de
  travail de la branche) : aucun chevauchement.
- Relance 1 : `node scripts/controle/check-overlaps.mjs --chantier MANDAT-AUTONOMIE --base b5ab4550c --branche
  MANDAT-AUTONOMIE=claude/project-thread-gr6pwg` (branche poussée, tête `57125aff8`) : **3 HORS_ATTRIBUTION**, tous dus à
  l'inscription (fichiers nouveaux de la tranche, pas encore listés au registre) :
  `docs/chantiers/mandat-autonomie/livraisons/natif-vues.md`, `src/renderer/features/documents/NativeCompare.tsx`,
  `tests/unit-web/mandat-natif-vues.test.ts`. Aucun chevauchement avec une autre tranche. La coordination les inscrit.
- `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <spec> --trace off`, un par un, après les corrections :
  `mandat-doc-h-fusion` 3, `mandat-doc-h2-fusion` 1, `documents-natif-pv` 2, `mandat-word-langue` 1, `mandat-doc-b3-livrables` 4 ;
  avant les corrections, en plus : `mandat-doc-i` 1, `mandat-x-e` 2, `mandat-suites-libelles` 3. Tous verts.

## Mutations (une à la fois, essai `mandat-natif-vues`, puis restauration)

| Mutation | Résultat |
|---|---|
| M1 `draftEdit` : rang 0 gardé sans rang | 3 rouges |
| M2 marqueur montré brut au lieu de « (à compléter) » | 3 rouges |
| M3 « (non montrés) » toujours au pluriel | 2 rouges |
| M4 refus seulement pour la version « avant » | 2 rouges |
| M5 titre d'un bloc seul en `h3` | 1 rouge |
| M6 paragraphe vide omis aussi pour un bloc seul | 1 rouge |
| M7 passage verrouillé sans le bandeau commun | 3 rouges |
| M8 demande de fusion construite hors de `run` | 1 rouge |

## Relecture indépendante

Agent en lecture seule, avec le diff et la consigne : aucun bloquant. Retenu : écarts visibles écrits ci-dessus ; erreur de la demande
de fusion rendue visible (M8) ; paragraphe dont le texte est vide décidé sur son texte (et non sur ses passages) ; essai de l'écran de
fusion rendu sans `renderBlock`. Non retenu : retirer `renderBlock` (il faut toucher `DocumentView.tsx`, passage ci-dessous).

## Commits

- `75bf9300a8bf181324e53fdde78a3a280bdd3c73` — vue partagée, durcissement, essais.
- `2c5c5f1c1b9e85d0838d1f3f4f55ea1bdc66d211` — suites de la relecture.
- Commit de cette note : voir la tête de la branche.

## Passages demandés à la coordination

- `src/renderer/features/documents/DocumentView.tsx` : importer `NativeBlockView` et `NativeVersionsCompare` depuis `./NativeCompare`
  (et `NativeMergePanel` seul depuis `./NativeMergePanel`), et retirer `renderBlock={(b) => <NativeBlockView block={b} />}` (valeur par
  défaut). Ensuite : retirer de `NativeMergePanel.tsx` la ligne `export { NativeBlockView, NativeVersionsCompare } from './NativeCompare'`
  et la propriété `renderBlock`, et faire importer `NativeBlockView` par `tests/unit-web/mandat-doc-h2-ecran.test.ts` depuis
  `NativeCompare`. Facultatif (aucun comportement en dépend).

## Phrases du guide pour la coordination

Aucune.

## Questions pour le propriétaire

Aucune (les écarts visibles ci-dessus sont des réglages d'affichage, réversibles).

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué.
- Les règles de rendu unifiées ne sont essayées qu'en rendu statique et par les e2e existants ; aucun e2e nouveau (consigne : e2e
  voisins rejoués).
