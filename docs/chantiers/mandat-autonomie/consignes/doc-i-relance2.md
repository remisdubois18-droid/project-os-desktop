# Relance 2 de la tranche doc-i (relecture de conformité, CH-365)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `77200eccf`). Verdict : **à reprendre (court)**.
R1-C1, R1-C3 et R3 à R7 sont faits ; fichiers de code dans l'attribution ; `cssString` gardée ; aucun programme tiers. Un point reste
bloquant : un parcours de R1 garde un coût non borné.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md`, `consignes/doc-i.md` et `consignes/doc-i-relance1.md`.
Commence par fusionner `origin/claude/mandat-autonomie-cp` (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce que
chaque point touche, M1 à M8, tes essais hostiles, tout le § 5 de ta consigne, `npm run lint:boundaries` et tout `tests/unit/`.

**Sur l'assemblage**, la coordination a déjà posé dans le guide 08 les phrases venues de suites-libelles (« Clore le circuit »,
sections à rédiger comptées à part, exception du PV de mise en production, copie prête reprise selon la version de la méthode) et la
ligne de `docs/CONTRACTS.md` § 8. Ne les écris pas dans ta branche.

## R1. Bloquant : texte d'une révision encore non borné (B1)

`plainText` (`wordml.ts:1441-1457`) teste la borne **entre** deux éléments seulement : (a) un `w:t` est décodé en entier
(`innerText` → `decodeXml`) ; (b) `elements(x)` filtre **tous** les enfants de chaque nœud visité avant la première sortie. Pour une
mise en forme, la cible est le grand-parent (l. 1495) : 2 000 `w:pPrChange` côte à côte relisent la même cible 2 000 fois.
- Chemin (a) : `<w:pPr>` + 2 000 × `<w:pPrChange/>`, puis un `w:t` de 20 Mo → environ 44 s (environ 1 h si le texte est fait de
  `&amp;`), sous toutes les bornes existantes.
- Chemin (b) : même `w:pPr`, puis 1 990 000 `<w:r/>` dans le paragraphe → environ 213 s.
- À faire : parcours de `x.children` sans `elements()`, sortie dès la borne ; ne décoder qu'un préfixe borné du texte brut ; et
  texte mémorisé par cible (une cible lue une fois, quel que soit le nombre de révisions qui la visent). Deux essais hostiles
  (chemins a et b) à temps borné, et une mutation qui rétablit le parcours complet : rouge.

## R2. Bornes d'impression justes (A1, A2)

- A1 : `runningContent` compte avant de remplacer une tabulation par 4 espaces (`print-html.ts:92-97`) ; `cssString` coupe ensuite
  en silence (« Projet » + tabulation + 300 caractères : le « … » est perdu). Compte après l'expansion (ou compte une tabulation
  comme 4 à la lecture) ; le calcul des lignes repliées (l. 102) aussi. Essai avec tabulations.
- A2 : le « … » des lignes en trop (`wordml.ts:1674-1679`) n'est pas compté dans les 200 : un 5ᵉ morceau de 199 caractères fait
  refuser le PDF alors que l'écran annonce l'impression. Réserve la place du repère. Essai.

## R3. Écran et règles uniques

- Sur la page du document, la phrase « « Exporter en PDF… » dans cet éditeur » est fausse (pas d'éditeur sur la page ; ce bouton
  est celui de LibreOffice) : dis le bon bouton ou retire la phrase.
- `pdfRefusal` (`NativeReviewNotes.tsx:55-60`) recopie la règle de refus de `nativeExport` (`service.ts:4373-4387`), et la borne 200
  existe en trois copies : une seule fonction pure (dans `src/core/documents/`, fichier attribué) employée par le service et par
  l'écran, et une seule constante (CH-12).
- Défaut antérieur, dans un fichier attribué : un élément XML nommé `constructor`, `toString` ou `__proto__` fait échouer
  `readNative` (`wordml.ts:1421`) : `Object.hasOwn`. Essai.
- Essai C1 : budget de 1 s pour environ 0,5 s mesurées : passe à 3 à 5 s (la mutation M7 doit rester rouge).
- m1 (auteur, date, identifiant coupés à 200) : un essai.
- `DOCX_EDIT.proofs` (`src/core/formats/documents.ts:37`, extension CH-365) : cite aussi la preuve de doc-i, puis régénère la matrice
  par son script.

## R4. Guide 08 et note

- Le second paragraphe posé dans « Formats pris en charge » (l. 638-640) est accepté s'il est exact ; dis-le dans la note. Ton
  paragraphe (l. 311) dit aussi la section « Commentaires et révisions » de la page du document (R5 de la relance 1).
- Note : l. 113 (`bb2e35a72` est la reprise elle-même ; le passage complet porte sur le code de `2da27d98e`) ; l. 248 (temps mesuré
  vrai) ; « jamais la coupe muette » (vrai seulement après R2) ; marges d'impression réelles ; ce qui a été joué sur quelle tête ;
  ligne du § 8 proposée, complétée des bornes de cette relance.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
