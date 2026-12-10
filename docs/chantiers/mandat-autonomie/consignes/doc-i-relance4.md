# Relance 4 de la tranche doc-i (relecture de conformité, CH-365)

Consigne de la coordination, après la relecture de conformité de ta relance 3 (tête `f1d0b72dc`). Verdict : **conforme avec
réserves**. B1' est levé (remesuré : 9 à 380 ms au lieu de 6 à 30 s) ; R2 à R5 faits pour l'essentiel. Choix de la coordination :
appliquer à l'en-tête et au passage d'un commentaire la même règle que B1' (relance courte).

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de tes consignes doc-i. Commence par fusionner
`origin/claude/mandat-autonomie-cp` (fusion, jamais de réécriture). Un commit par point au moins. Rejoue tes essais doc-i (unit,
unit-web, intégration), M12 à M14, `npm run lint:boundaries` et tout `tests/unit/`.

## R1. En-tête et passage d'un commentaire décodés en entier (N1)

- `readRunningText` (`wordml.ts:1737`) : `text(innerText(c))` décode tout le `w:t` avant la coupe à 200, puis `runningTextWeight`
  parcourt tout le texte. Un en-tête de 100 Mo de `&#9;` (moins de 0,1 Mo compressé) : 11,9 s, lu deux fois (lecture et export).
- `readDocxReview` (`wordml.ts:1567`) : `append(innerText(e))` décode tout `w:t` lu pendant qu'une plage est ouverte, alors que le
  passage n'en garde que 1 200 caractères : 12,4 s.
- Décode un préfixe borné avec l'outil de `plainText` (`decodePrefix` et budget brut) : 201 caractères pour un `w:t` d'en-tête,
  1 200 pour un `w:t` d'une plage ouverte ; « … » gardé quand le budget brut est épuisé ; sortie identique sinon. Commentaire « Fonction
  pure, bornée » (l. 1673) vrai pour le coût aussi. Deux essais hostiles à temps borné et une mutation rouge (correctif essayé par la
  relecture sur une copie : 0 à 4 ms).
- Hors tranche (ne le fais pas) : `lockedPreview` (doc-a, `wordml.ts:1184-1196`) gèle 11,9 s sur le même fichier ; la borne du nombre
  de références de caractères par partie dans `parsePart` (`package.ts:324-338`) serait la règle transverse. Écris-le dans tes limites ;
  la coordination l'inscrit comme suite.

## R2. Textes justes (N2, N3, N4)

- N2 : la mémoire par cible est une économie, pas une borne, depuis R1 de la relance 3 (chaque lecture est bornée ; sans mémoire,
  2 000 révisions sur une même cible : 1,0 s). Corrige `wordml.ts:1513-1514`, la note (l. 335, l. 373) et le titre de l'essai
  (`couts.test.ts:94`) ; garde la mémoire et son essai.
- N3 : le libellé « texte supprimé en révision » (`NativeReviewNotes.tsx:32`, `documents.ts:813`) donne une fausse cause pour une marque
  de paragraphe insérée, une mise en forme modifiée sur un paragraphe vide ou une image insérée : un libellé juste pour tous ces cas
  (par exemple « porte une révision suivie sans texte lisible »), le refus de l'export inchangé.
- N4 : ligne du § 8 de la note : coupe à 200 caractères pour l'auteur, la date et l'identifiant (commentaires et révisions), texte coupé
  à 2 000, passage à 300 ; règle commune `nativePdfObstacle`.

## R3. Marge des mutations (remarque)

M13 et M14 n'échouent que par le temps (marge de 1,6 à 1,9). Si c'est simple, garde-les aussi par un compte de travail (nombre
d'enfants ou de caractères bruts examinés, exposé à l'essai seulement) ; sinon écris la limite.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
