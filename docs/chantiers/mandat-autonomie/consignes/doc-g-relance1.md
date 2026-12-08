# Relance 1 de la tranche doc-g (moment C de la vague 4)

**Relecture.** La coordination a fait une relecture indépendante, en lecture seule, sur
`7d3aaaee19d89e4eaa5c846952b14cb222411597`. Verdict : « prête avec corrections ».

Constats de la relecture :
- les contraintes dures sont tenues ;
- le chemin DOCX de `readNative` n'a pas changé dans le code ;
- aucune fusion n'entre en conflit, pas même avec `claude/chantier-sd-documents`.

Vérifications de la coordination sur l'assemblage de ta branche avec j2b et j3b, tout est vert :
- typecheck ;
- essais de la tranche et voisins : 1 212 ;
- e2e : 15 sur 15.

Tu restes sur ta branche `claude/mandat-doc-g`, avec les mêmes fichiers attribués et les mêmes règles
(`consignes/COMMUN.md`). Un seul passage nouveau t'est accordé ; il est décrit au point 7.

## À corriger (bloquant)

### B1. Saisie dans une cellule XLSX vide

Fichier : `src/core/spreadsheets/sheet-cells.ts`, environ l. 273-276, branche `kind === 'empty'` de `cellValues`.

**Zéros de tête perdus sans le dire.** Exemple : une cellule vide d'une colonne au format Texte (`numFmtId="49"`).
- Claire tape « 01234 » ou « 0612345678 ».
- La V2 contient `<v>3100</v>`.

Correction :
- une saisie avec zéro de tête (`/^-?0\d/`) reste du texte ;
- une cellule vide dont le format est Texte reçoit toujours du texte.

**Point décimal accepté.** « 12.5 » tapé dans une cellule vide est enregistré comme texte, alors que ta note (choix 6)
dit que le point décimal est refusé.
- Refuse-le comme pour une cellule numérique, avec le même motif.
- Ajoute des essais unitaires pour « 01234 », « 0612345678 », « 12.5 » et « 12,5 », et une mutation.

### B2. L'essai « réponse DOCX identique » ne compare que les clés

Fichier : `tests/integration/mandat-doc-g-edition.test.ts`, environ l. 194.

- Fige la réponse complète de `readNative` pour un DOCX du corpus : `blocks` complets, `fileName`, `version`,
  `refusal`, `editable`.
- Pour cela, fais un `toEqual` littéral obtenu sur la base, ou compare au résultat de
  `nativeApiBlocks(readNativeBody(...))` calculé directement.
- Ajoute la mutation « une valeur d'un bloc DOCX change » : l'essai doit rougir. j2b lit cette réponse.

## À corriger aussi (défauts de la tranche, non bloquants)

1. **Fichier haché deux fois à chaque `readNative`, DOCX compris** (`service.ts`, environ l. 4167). Lis l'extension
   sur la ligne de version (`file_name`), sans relire ni hacher le fichier.
2. **Classeur au système de dates 1904** (`sheet-cells.ts`, environ l. 270). La date est contrôlée avec `false` et
   écrite avec `ctx.date1904`. Contrôle-la avec `ctx.date1904`, pour qu'aucune date ne devienne un numéro de série
   négatif. Ajoute un essai.
3. **Matrice, réserve R1.**
   - Ajoute à la limite PPTX « un diaporama (.ppsx) », qui est refusé.
   - Ajoute aux pannes un cas `.potx`, un cas `.xltx` et un cas `.ppsx`.
   - Régénère `MATRICE.md` par `npm run formats:matrice`.
4. **Motif contradictoire** (`nativeFormatRefusal`, `service.ts`, environ l. 118-121, atteint par `nativeSource`).
   - Pour un `.pptx` ou un `.xlsx` envoyé à un chemin réservé au DOCX (export PDF par l'API, source non DOCX), ne
     dis pas « Utilisez « Ouvrir pour modifier » ».
   - Donne un motif juste : par exemple, l'export PDF dans Project OS ne vaut que pour un DOCX.
5. **Accord** (`SheetCellEditor.tsx`, environ l. 100). Aujourd'hui l'écran dit « 1 cellule verrouillée (gardées telles
   quelles) ». Accorde le texte par `plural()`.
6. **Titre du bandeau des pertes** (`NativeEditor.tsx`, environ l. 254, et guide 08). Il dit « ni modifié ni gardé »,
   alors que la liste dit « gardés à l'identique ». Remplace-le, par exemple par « Ce qui ne se modifie pas ici ou
   n'est pas gardé ».
7. **Copies de fonctions utilitaires (CH-12).** `colOf`, `parseRange` et la numérotation des lignes de
   `sheet-cells.ts`, ainsi que `letters` de `SheetCellEditor.tsx`, recopient l'existant.
   - **Passage nominatif accordé** sur `src/core/connectors/xlsx-sheet.ts` (TECH.xlsx-ecriture, CF clos) : ajoute
     `export` à `parseRange` et à la fonction de colonne d'une référence. Rien d'autre : ni changement de
     comportement, ni renommage.
   - Réutilise ensuite ces fonctions, et la fonction des lettres de colonne si elle existe déjà ailleurs.
   - Rejoue les essais de `xlsx-sheet` (`tests/**/*xlsx-sheet*`, CF), qui restent verts sans retouche.
   - La coordination inscrit ce passage au registre à l'intégration.
8. **Bornes de la grille** (`sheet-cells.ts`, environ l. 184). Les lignes vides mises en forme comptent dans la
   borne des lignes, alors que les cellules vides ne comptent plus dans celle des colonnes. Applique la même règle aux
   deux : une ligne vide mise en forme au-delà de la borne ne doit pas verrouiller la feuille. Ajoute un essai.
9. **Formats de nombre.** La grille montre la valeur brute : « 0,4 » pour une cellule qui affiche « 40 % ». Claire
   pourrait taper « 45 ».
   - Choix prudent : verrouille, avec un motif, les cellules dont le format est un pourcentage ou une fraction.
   - Pour les autres formats numériques, ajoute au bandeau des pertes : « les valeurs sont montrées sans leur format
     d'affichage (monnaie, séparateurs) ».
   - Écris ce choix dans ta note.
10. **Bouton masqué après génération** (`DocumentView.tsx`, environ l. 283). Limite l'exclusion `native?.auto` au
    `.docx`, pour que « Modifier dans Project OS » reste offert juste après la génération d'un livrable `.pptx` ou
    `.xlsx`.
11. **Libellés approximatifs.**
    - Une feuille graphique ne doit pas être dite « feuille illisible ». Dis par exemple « feuille de graphique, non
      modifiable ici ».
    - Un paragraphe ou une cellule trop long ne doit pas recevoir « Un bloc dépasse 20 000 caractères ». Dis
      « paragraphe » ou « cellule ».
12. **Seconde garde `blocked` de l'écriture réelle.** Couvre-la par un essai, en appel direct si besoin. Sinon,
    écris-le comme limite.

Écris dans ta note, comme limite et sans code : la relecture « à blanc » de toutes les feuilles à chaque enregistrement
garde la transaction ouverte (environ 1 s par feuille de 2 000 × 30).

## Fin

1. Rejoue :
   - tes essais et les voisins de ta consigne, plus ceux de `xlsx-sheet` ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e et `tests/e2e/mandat-doc-e.spec.ts`.
2. Ajoute à ta note une section « Relance 1 » : commandes, résultats chiffrés, commits, mutations ajoutées.
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut, et ce qui reste ouvert.
