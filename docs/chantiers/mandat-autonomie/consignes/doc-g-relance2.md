# Relance 2 de la tranche doc-g (vérification complète de la vague 4)

**Contexte.** La coordination a lancé la vérification complète de l'assemblage des quatre tranches et de leurs relances 1.
Résultats :
- unitaires : 11 216 réussis ;
- unit-web : 4 972 réussis et **1 en échec**, causé par ta tranche.

## L'échec

**Essai** : `tests/unit-web/ui-sombre-clair-identique.test.ts`, cas `src/renderer/features/documents/documents.css`.

**Ce que vérifie la garde UI-SOMBRE.** En thème clair, toute valeur calculée d'une feuille qui existait au commit de
base `990da057` doit rester celle de la base. Aucune déclaration ne peut y être **ajoutée**. Une feuille **née après la
base** n'est pas comparée.

**Ce que fait ta tranche.** Elle ajoute 33 déclarations à `documents.css`, dans ces sélecteurs :
- `.native-losses ul` ;
- `.native-slide*` ;
- `.native-sheet*` ;
- `.native-cell-locked*` ;
- `.native-locked-text`.

**Pourquoi ta session ne l'a pas vu.** Ton clone est peu profond et ne contient pas `990da057`. L'essai échouait donc
d'abord sur « la base est lisible », et tu l'as pris pour une cause préexistante. Sur un historique complet, c'est un
vrai rouge.

## À faire

1. **Rends l'historique complet** avant de rejouer les essais :
   `git fetch --unshallow origin`. À défaut : `git fetch --depth=100000 origin`.
   Vérifie ensuite que `git cat-file -e 990da057^{commit}` réussit.
2. **Déplace toutes les règles que ta tranche a ajoutées** à `documents.css` dans une feuille nouvelle,
   `src/renderer/features/documents/native-office.css`. Ce passage t'est accordé ; la coordination l'inscrit dans la fiche.
   - Importe cette feuille depuis les composants qui s'en servent (`SlideTextEditor.tsx`, `SheetCellEditor.tsx`,
     `NativeEditor.tsx` pour `.native-losses`), comme `documents.css` est importé aujourd'hui.
   - Après le déplacement, `documents.css` doit être identique à la base de ta tranche (`d8e89efb9`).
   - Vérifie-le avec `git diff d8e89efb9 -- src/renderer/features/documents/documents.css` : la sortie doit être vide.
   - Ne change aucune valeur : seul l'emplacement change.
3. **Si une règle s'appuie sur une couleur**, emploie les jetons existants (`var(--…)`) avec un repli, comme les feuilles
   voisines, pour que le thème sombre reste lisible.
4. **Rejoue** :
   - `npx vitest run tests/unit-web/` en entier, avec l'historique complet : 0 échec attendu ;
   - tes essais ;
   - `npm run typecheck` et `npm run lint:boundaries` ;
   - ton e2e (le rendu doit être inchangé).
5. **Mets ta note à jour.**
   - Dans la section « Relance 2 », corrige toute mention d'un échec « préexistant » de `ui-sombre-clair-identique`.
   - Donne les commandes, les résultats chiffrés et les commits avec leur hash complet.
6. **Pousse** ta branche.
7. **Termine** par un message court : branche, hash complet de la tête, statut.
