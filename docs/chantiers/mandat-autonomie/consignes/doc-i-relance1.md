# Relance 1 de la tranche doc-i (moment C, CH-365)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-doc-i` (tête `bb2e35a72`).
Verdict : **prête avec corrections**, aucun point bloquant de fond. Sur l'essentiel, la relecture est sûre : lecture seule, aucun
programme tiers, contrat en ajout seul, verrou des révisions juste (tableaux compris), PDF natif avec en-tête et pied relu par un
lecteur indépendant (Poppler), échappement par `cssString`, bornes XML existantes réemployées. Mais trois parcours neufs ont un coût
quadratique sur un DOCX hostile, dans le processus principal d'Electron (gel de toute l'application) : à corriger avant l'intégration.

**D-305 (2026-12-10)** a tranché Q2 : LibreOffice est accepté pour les fichiers reçus ; ce que Project OS produit reste sans programme
tiers. Ta tranche y est conforme.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/doc-i.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, rejoue M1 à M6, puis tout le § 5 de ta consigne, `npm run lint:boundaries` (conforme attendu) et tout
`tests/unit/` (la reprise a changé `wordml.ts`, `service.ts`, `print-html.ts` après ton dernier passage complet).

**Extensions d'attribution (CH-365)** :
- `src/renderer/features/documents/DocumentView.tsx` : une section de la version montrée (R5) ;
- `src/core/formats/documents.ts` : la phrase « commentaires et révisions : montrés verrouillés… » (l. 37 et ses sœurs) ; puis
  `docs/formats/MATRICE.md` régénérée par `npm run formats:matrice` (R6) ;
- `tests/integration/mandat-doc-g-edition.test.ts` l. 191-200 seulement (R7).

## R1. Coûts linéaires sur un DOCX hostile (C1, C2, C3)

- **C1, passages des commentaires** (`wordml.ts:1474-1479`) : `append` parcourt toutes les plages ouvertes à chaque `w:t`,
  `w:delText`, `w:tab` et fin de paragraphe ; N plages jamais fermées et M runs → N × M (N = M = 100 000 : plusieurs minutes) et
  jusqu'à ~1 Go de chaînes. Un seul tampon de texte du corps et, par plage, un rang de début et de fin ; passage = tranche bornée à
  `NATIVE_REVIEW_LIMITS.passage` à la fin.
- **C2, texte d'une révision** (`wordml.ts:1438-1453`, `1488-1490`) : `plainText` concatène tout avant la coupe ; pour `format`, la
  cible est le paragraphe ou le tableau entier (2 000 `w:pPrChange` → 2 000 copies). Arrête `plainText` dès
  `NATIVE_REVIEW_LIMITS.text + 1` caractères.
- **C3, champs d'en-tête** (`wordml.ts:1591-1592`, `1609`) : `hidden()` parcourt la pile à chaque nœud et `fields.slice(0, -1)` la copie
  à chaque `separate` → O(K²). Un compteur de champs « cachants » tenu à jour à `begin`, `separate`, `end`, et une borne de profondeur
  de champs (au-delà : partie refusée avec motif, comme le reste).
- Un essai hostile par parcours, à temps borné (par exemple 100 000 plages ouvertes lues en moins d'une seconde sur ce poste ; dis la
  marge choisie), et une mutation qui rétablit le parcours quadratique : rouge.

## R2. En-tête coupé en silence au PDF (C4)

`runningContent` passe chaque morceau par `cssString` (`print-html.ts:87`), qui coupe à 200 points de code avant l'échappement
(`timeline-print.ts:146-148`) ; la lecture garde 300 caractères par ligne et `PRINT_RUNNING_LIMITS.chars` vaut 1 000. Un morceau de
250 caractères : 250 à l'écran, 200 au PDF, sans « … » ni refus. Aligne les bornes (200 par morceau à la lecture, avec « … »), ou refus
dit au-delà de 200 à l'impression ; garde `cssString` (règle unique, CH-12, pas de seconde fonction d'échappement). Essai à 250 caractères.

## R3. Bornes et motifs (mineurs retenus)

- m1 : `author`, `date` et `id` des commentaires et révisions repris tels quels (`wordml.ts:1490`, `1528-1529`) : coupe à 200 caractères
  avec « … ».
- m3 : une référence numérique invalide (`&#x110000;`) dans `comments.xml` ou un en-tête lève une `RangeError`, relancée par
  `readNative` (`service.ts:4202`) : erreur interne. Traite toute erreur de `nativeWordExtras` comme motif (« non lisible en blocs »,
  partie nommée) ; essai.
- m5 : le motif d'une partie illisible nomme la partie (commentaires, en-tête, pied).
- m2 : en-tête qui porte une révision, ou document à passages verrouillés : l'écran dit « Imprimés sur chaque page par l'export PDF »
  (`NativeReviewNotes.tsx:83-89`) puis l'export refuse. L'écran dit le refus à venir dans ces deux cas.
- m4 : `white-space: pre` (`print-html.ts:102-103`) : `pre-wrap`, et une borne de lignes qui tient dans la marge (5 lignes, ou dis la
  mesure faite au PDF réel).
- m6 : `aria-label` sur un `div` sans rôle (`NativeReviewNotes.tsx:55`) : `section` étiquetée ou `role="region"`.

## R4. Note (C5)

- l. 5-6 : Q2 tranchée par D-305 ; dis que le PDF natif d'un DOCX **reçu** sans passage verrouillé porte désormais son en-tête et son pied.
- l. 137 : hashes complets (`5ac37bb803f0dd63b9bdc86b67f3e8e7b4253aed`, `1816f5c2d931a652cfcc4b1ff7f68452a60bc5a0`,
  `bb2e35a7289c1e335dda1eed0445c2f4b4ba38a9`, puis ceux de la relance).
- l. 172-173 : bornes d'impression justes après R2.
- l. 86-87 : la matrice après R6.
- l. 106 : ce qui a été joué sur quelle tête.
- Ligne du § 8 à proposer à la coordination : reprends celle-ci, mise à jour de R1 à R7 :

```
| 2026-12-10 | `src/core/contracts/api/documents.ts` (`NativeDocument.comments?`, `revisions?`, `reviewOmitted?`, `header?`, `footer?` ; types `NativeComment`, `NativeRevision`, `NativeRunningPiece`, `NativeRunningText` ; constante `NATIVE_REVIEW_LIMITS` ; commentaire de `documents.readNative`) (chantier MANDAT-AUTONOMIE, vague 8, tranche doc-i, CH-365 ; S14-a partie DOCX, L2.3-k ; D-288, D-289 Q1, D-305 ; écrit par la coordination à l'intégration) | **Document Word annoté ; en-tête et pied imprimés.** `documents.readNative` rend en plus, pour un `.docx` et seulement s'ils existent, les commentaires (auteur, date, texte, passage visé, bloc), les révisions suivies du corps (sorte, auteur, date, texte, bloc ; `reviewOmitted` au-delà de 2 000) et l'en-tête et le pied « par défaut » de la dernière section (texte, numéro de page, nombre de pages) ; lecture seule, rien n'est écrit ; tout bloc qui porte une révision, tableau compris, est verrouillé (motif « révisions (suivi des modifications) ») ; relations, commentaires, en-tête ou pied illisibles : `editable: false` avec le motif. `documents.exportNative` (`pdf`) imprime l'en-tête et le pied sur chaque page ; en-tête ou pied illisible, ou qui porte une révision : `UNSUPPORTED`, rien d'imprimé. | Additif ; aucune méthode, aucun paramètre, aucun droit, aucune migration ; réponse d'un `.docx` sans annotation ni en-tête inchangée (essai) ; `tests/integration/mandat-doc-g-edition.test.ts` ajusté (clé `header` de `note.docx`) |
```

## R5. La page du document liste aussi (P3, consigne § 1)

Ta consigne dit « la page du document et l'éditeur natif listent ». La liste n'est que dans l'éditeur. Sur la page d'une version
`.docx` (`DocumentView.tsx`), ajoute une section « Commentaires et révisions » qui réemploie `NativeReviewNotes` et la même lecture
(`documents.readNative`), sans seconde lecture du XML. La lecture se fait quand la personne ouvre la section (ou au premier affichage
si la page la montre déjà dépliée), jamais pour une version qui n'est pas un `.docx`. Essai unit-web (liste, rien sans annotation,
lecture refusée dite) et un pas dans ton e2e.

## R6. Matrice des formats (P4)

`MATRICE.md:25`, `140`, `156` disent « commentaires et révisions : montrés verrouillés avec leur motif ». Ils sont maintenant
**listés** (auteur, date, texte), lecture seule. Corrige la phrase dans `src/core/formats/documents.ts` (l. 37 et ses sœurs), puis
régénère la matrice par `npm run formats:matrice` ; rejoue les essais qui lisent ces phrases (`grep -rl "montrés verrouillés" tests`).

## R7. Essai doc-g (P1)

`tests/integration/mandat-doc-g-edition.test.ts` l. 191-200 fige la liste des clés de `readNative` ; `note.docx` du corpus porte un
en-tête. Valeurs exactes :
- l. 194 : `expect(Object.keys(doc)).toEqual(['documentId', 'versionId', 'version', 'latestVersion', 'fileName', 'title', 'editable', 'refusal', 'blocks', 'header']);`
- l. 197 : `const { documentId: _d, versionId: _v, header, ...rest } = doc;`
- juste après : `expect(header).toEqual({ part: 'word/header1.xml', lines: [[{ kind: 'text', text: 'Référence {{reference}}' }]] });`
- titre ou commentaire de la l. 198 : « identique hors `header` (doc-i) ».
Rejoue `mandat-j2b*` (lecteurs de cette réponse).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
