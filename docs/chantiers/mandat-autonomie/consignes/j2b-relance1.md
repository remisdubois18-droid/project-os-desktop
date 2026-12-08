# Relance 1 de la tranche j2b (moment C de la vague 4)

**Relecture.** Une relecture indépendante de la coordination a été faite en lecture seule sur
`e200cc06ae1aa3419107fb92c441323abfc31ded`. Verdict : « prête avec corrections ».

**Assemblage vérifié.** La coordination a fusionné ta branche avec doc-g et j3b, sans conflit. Sur cet assemblage,
tout est vert :
- typecheck ;
- essais de la tranche et voisins : 1 212 tests ;
- e2e : 15 sur 15.

**Règles.** Tu restes sur ta branche `claude/mandat-j2b`, avec les mêmes fichiers attribués et les mêmes règles
(`consignes/COMMUN.md`).

## À corriger (bloquant)

**B1. Un bloc verrouillé qui porte le marqueur fausse le nombre vers le bas.** Il faut alors ne rien dire.

- **Où.** `src/core/documents/sources.ts`, environ l. 130 (`if (b.kind === 'locked') continue;`) et l. 138
  (`sectionsToWriteOf`).
- **Cause.** Un paragraphe porteur d'un style, d'un alignement, d'un retrait ou d'une liste est rendu en bloc
  `locked` par `readNativeParagraph`, alors que `readNative` rend `editable: true`.
- **Exemple joué par la relecture.** Trois marqueurs « [Valeur absente : À rédiger — …] » :
  - le premier dans un paragraphe simple ;
  - le deuxième dans un paragraphe centré (`w:jc`) ;
  - le troisième dans un paragraphe stylé (`w:pStyle`).

  Le résultat est `sectionsToWrite = 1`, et l'écran dit « 1 section à rédiger » au lieu de 3. C'est le cas courant
  d'un modèle Word importé (ancien libellé « À rédiger dans le document »).
- **Correction.** `sectionsToWriteOf` rend `null` (rien n'est dit) dans deux cas :
  - un bloc `locked` dont le `preview` contient « [Valeur absente : À rédiger » ou l'ancien libellé ;
  - un `preview` tronqué : coupé à la borne, ou qui finit par « … ».
- **À reprendre aussi :**
  - l'essai qui fige l'ancien choix (`tests/unit/mandat-j2b-preuve.test.ts`, environ l. 141) ;
  - la phrase du guide 05 (environ l. 170) ;
  - la limite écrite dans ta note.
- **Mutation.** Ajoute une mutation : « bloc verrouillé ignoré » doit faire rougir l'essai.

## À corriger aussi (défauts de la tranche, non bloquants)

1. **Le nombre ne doit pas retarder l'information essentielle.**
   - « Documents à fournir » (`ExpectedDocuments.tsx`, l. 124-151 et 166) : la ligne reste sur « vérification de la
     pièce en cours… » tant que toutes les lectures `readNative` ne sont pas finies.
   - Encart « Visas » (`VisaPanel.tsx`, l. 30-46 et 73) : il reste vide tant que toutes les versions ne sont pas lues.

   Lis le nombre dans une requête séparée. L'état de la preuve et les circuits s'affichent d'abord ; le nombre arrive
   ensuite, ou n'est jamais dit s'il échoue. Garde les signatures exportées d'`ExpectedDocuments.tsx` inchangées
   (`expectedDocumentRows`, `whereToProvide`, `evidenceWords` ; j3b les importe).
2. **Marqueur entouré d'espaces.** L'expression de `sources.ts`, environ l. 119, n'enlève pas les espaces, alors que
   `MISSING_MARKER_RE` le fait. Un marqueur entouré d'espaces doit compter comme une section. Ajoute un essai.
3. **Essai de panne qui prouve vraiment la panne.**
   - Aujourd'hui, l'essai d'intégration rend lui-même `null` (`() => null`).
   - Remplace-le, en unit-web ou en intégration, par le vrai chargeur sur une version altérée sur le disque :
     `readNative` refuse, rien n'est dit, et l'état de la preuve est inchangé.
   - Couvre `VisaPanel.load` par un essai unit-web, et non par l'e2e seul.

## Décidé par la coordination (aucune action de ta part, sauf la note)

- **Lectures de l'encart « Visas ».** La lecture de `readNative` pour la version courante d'un DOCX dont la fiche est
  ouverte est conforme. Rien ne change.
- **Nombre nul.** Un nombre nul n'est jamais dit ; c'est ton choix n° 3. Il reste écrit comme choix à confirmer.
- **Aperçu de migration côté noyau** (`project-migration.ts`, qui ne dit pas un changement de `reserves`). La
  coordination fait ce passage à l'intégration ; ne touche pas ce fichier.
- **PPTX et XLSX après doc-g.** Après doc-g, `readNative` d'un `.pptx` ou d'un `.xlsx` rend `blocks: []`. Ton filtre
  `.docx` reste la garde. Écris dans ta note qu'un 0 ne serait jamais dit pour ces formats.

## Fin

1. Rejoue :
   - tes essais et les voisins de ta consigne ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e.
2. Mets ta note à jour : section « Relance 1 », avec les commandes, les résultats chiffrés et les commits.
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut, et ce qui reste ouvert.
