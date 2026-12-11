# Livraison word-langue — paragraphes Word dont la langue est notée : modifiables, langue gardée (mandat D-288, correction)

- Branche `claude/project-thread-fz3eci` (branche désignée par la session du fil, COMMUN § 6), base
  `63b46342` (`claude/mandat-autonomie-cp`, « COMMUN § 6 : préparation complète… »). Fil du projet ouvert par la coordination (D-292),
  à la demande du propriétaire (2026-12-10, réponse à la question 2 de doc-f : « lance une tranche de correction »).
- Origine : constat de la tranche doc-f (`livraisons/doc-f.md`, branche `claude/project-thread-83cc0d`) : l'éditeur natif verrouillait
  tout run qui porte `w:lang` ; Word l'écrit dès qu'un texte n'est pas dans la langue par défaut du document.
- **Statut : livré sur la branche, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé par la
  coordination. Aucun passage au registre n'a été fait (coordination seule).

## Ce que le chef de projet peut faire

Claire ouvre dans Project OS un document Word écrit en anglais (ou dans toute langue autre que celle par défaut du document) : titre,
intertitres, champs, paragraphes, valeurs reliées et tableaux se modifient comme ceux d'un document en français. À l'enregistrement, chaque
passage garde sa langue : Word continue de le vérifier dans la bonne langue. Seul un paragraphe qui mélange deux langues reste verrouillé,
avec le motif « plusieurs langues dans le paragraphe », et il est gardé tel quel.

## Règle (une seule implémentation)

`src/core/documents/wordml.ts` (lecture, `readNativeParagraph`, `readNativeTable`, `applyNativeEdits`) et
`src/core/documents/wordml-build.ts` (écriture, `nativeBlockXml`, `nativeSegmentsXml`, `nativeCellParagraphXml`), règle « sans perte ou
verrouillé » inchangée :
- **langue du texte** : la même sur tous les runs qui portent du texte (ceux des valeurs reliées compris), ou aucune ; elle est réécrite
  à la fin des propriétés de chaque run (ordre du schéma : après taille, surlignage, soulignement). Un run vide ne compte pas (la
  réécriture ne le garde pas, sa langue ne porte sur aucun caractère). Deux `w:lang` égaux à l'ordre des attributs près sont une seule
  langue (comparaison sur les attributs triés, valeurs décodées) ; la première lue est réécrite ;
- **langue de la marque de paragraphe** (`w:pPr/w:rPr/w:lang`, seule propriété admise dans la marque) : gardée à part, réécrite à sa
  place (après l'espacement) ; elle peut différer de celle du texte ;
- **langue propre au contrôle d'une valeur reliée** (`w:sdtPr/w:rPr/w:lang`) : gardée à part, telle quelle (Word ne la tient pas
  toujours à jour quand le texte change de langue) ;
- **ligne vide** (aucun run de texte) : le texte saisi prend la langue de la marque, comme dans Word ;
- **tableau** : chaque cellule garde la sienne ; une ligne ajoutée prend celles de la ligne qu'elle copie (la dernière ; l'en-tête s'il
  n'y a aucune ligne de données) ;
- **éditeur riche** (texte à marques, plusieurs paragraphes produits) : chacun prend la langue du paragraphe d'origine ;
- **paragraphe ajouté** dans Project OS : aucune langue (celle du document) ;
- attributs (`w:val`, `w:eastAsia`, `w:bidi`) recopiés tels quels (sérialisation de l'élément lu ; le lecteur XML refuse `<` dans un
  attribut et l'écriture échappe `"` : aucune injection possible) ;
- **restent verrouillés** : plusieurs langues dans le texte (motif « plusieurs langues dans le paragraphe ») ; `w:lang` en double ou
  avec un contenu (« langue notée de façon particulière ») ; toute autre propriété (« mise en forme de caractères (police, couleur,
  style…) », motif d'où « langue » est retiré) ; marque de paragraphe portant autre chose que la langue.

## Lignes couvertes et preuves

| Ce qui est couvert | Preuve |
|---|---|
| Paragraphe, titre, intertitre, champ, paragraphe mis en forme, ligne vide, valeur reliée (avec et sans langue de contrôle, marqueur surligné), tableau (cellule modifiée, ligne ajoutée), run vide avec langue, même langue aux attributs dans un autre ordre, paragraphe ajouté ; réécriture sans changement identique à l’octet | unitaire `mandat-word-langue` (13) |
| Ce qui reste verrouillé : deux langues, passage sans langue, valeur reliée d'une autre langue, `w:lang` en double ou avec contenu, police, marque mise en forme ; tableau à deux langues ; attributs gardés | unitaire `mandat-word-langue` (4) |
| API réelle : DOCX en anglais importé, tout modifiable sauf le paragraphe à deux langues ; V2 avec langue sur chaque run, paragraphe à deux langues à l'octet, V1 intacte, V2 relue modifiable ; panne : réécrire ou retirer le passage verrouillé refusé (`VALIDATION`), rien d'écrit ; panne : version concurrente (`CONFLICT`), version arrivée intacte | intégration `mandat-word-langue` (4) |
| Geste réel (application construite) : **Ajouter un document…**, **Modifier dans Project OS**, saisie du titre, du responsable, d'un paragraphe, d'une cellule, **Enregistrer comme version 2** ; fichier relu : langue partout ; panne : version 3 arrivée pendant la saisie, rien d'écrit, brouillon gardé, **Enregistrer mon brouillon comme version 4** | e2e `mandat-word-langue` ; captures `word-langue-01-edition`, `word-langue-02-concurrente` |

Accès limité : non exposé par cette tranche (aucune méthode nouvelle ; `documents.readNative` et `documents.saveNativeVersion` gardent
leurs droits).

Non couvert, avec motif :
- **Fichier réellement enregistré par Word** (Q12) : le jeu d'essai est fabriqué (`tests/fixtures/documents/word-langue.ts`), avec
  marques de révision `w:rsid…`. Un vrai fichier porte souvent aussi `w:szCs`, des styles de titre, des polices (`w:rFonts`), une
  marque de paragraphe mise en forme : ces paragraphes restent verrouillés par d'autres règles, hors de cette tranche (voir « Questions »).
- Les marques de révision `w:rsid…` d'un paragraphe réécrit ne sont pas recopiées (règle d'avant, inchangée : elles ne portent aucun
  contenu).

## Changements visibles (justifiés, testés)

- Un paragraphe, un titre, un champ, une valeur reliée ou un tableau dont toute la langue est la même, auparavant « verrouillé (mise en
  forme de caractères (police, couleur, langue, style…)) », est désormais modifiable. **Projets existants** : des passages verrouillés
  deviennent modifiables dans les documents déjà importés ; un passage gardé (non modifié) reste copié à l'octet comme avant ; aucun
  document sans langue ne change (sortie identique, essais voisins verts).
- Motifs : « plusieurs langues dans le paragraphe » et « langue notée de façon particulière » (nouveaux) ; « mise en forme de caractères
  (police, couleur, style…) » (sans « langue »).

## Contrat et migration

Aucun changement de contrat (`src/core/contracts/**` intact : `NativeBlock` et `NativeEditBlock` inchangés ; la langue reste interne au
noyau). Aucune migration.

## Fichiers modifiés

Code : `src/core/documents/wordml.ts`, `src/core/documents/wordml-build.ts` (types internes `NativeLang`, `NativeSegment.controlLang`,
`NativeParsed.lang`, `langs` d'un tableau).

Essais nouveaux : `tests/unit/mandat-word-langue.test.ts`, `tests/integration/mandat-word-langue.test.ts`,
`tests/e2e/mandat-word-langue.spec.ts`, fixture `tests/fixtures/documents/word-langue.ts`.

**Au-delà des fichiers neufs, à valider par la coordination** : `tests/integration/documents-natif.test.ts` (essai « R2 », une ligne :
le paragraphe à langue seule y était attendu verrouillé ; il est attendu modifiable, avec un commentaire ; la vérification que la langue
reste dans la V2 est inchangée). Sans ce changement, l'essai décrivait l'ancienne règle que la tranche corrige.

CTRL-5 : doc-f ne modifie ni `wordml.ts` ni `wordml-build.ts` (relevé par
`git diff 6a8f3df1 origin/claude/project-thread-83cc0d --stat`) ; aucune branche `claude/*` non intégrée ne modifie ces deux fichiers depuis sa base commune avec la mienne (relevé le 2026-12-10). Aucune autre branche n’a été fusionnée ici.

## Vérifications exécutées (Linux)

Environnement : COMMUN § 6 complet (dont Rust 1.90.0, lecteur ONE natif et wasm, `bubblewrap`) ; `git fetch --unshallow origin` fait ;
`git cat-file -e 990da057^{commit}` réussit.

| Commande | Résultat |
|---|---|
| Rouges sur la base `63b46342` (worktree jetable, essais et fixture seuls) | **15 en échec sur 18** (unitaire 12/14, intégration 3/4 ; les 3 verts : police verrouillée, `w:lang` à contenu verrouillé, panne de refus déjà vraie avant) |
| `npx vitest run tests/unit/mandat-word-langue.test.ts tests/integration/mandat-word-langue.test.ts` | **19 réussis** sur 19 (unitaire 15, intégration 4) ; après les suites de la coordination : **21 sur 21** (unitaire 17) |
| Suites de la coordination : les 2 essais nouveaux joués sur `e9b4ce532` | **2 en échec** (run vide, ordre des attributs), 15 réussis |
| Voisins unitaires `documents*`, `mandat-doc-*`, `formats*` et apparentés (151 fichiers + le nouveau), après les suites | **152 fichiers, 2 503 réussis, 1 ignoré** |
| Voisins intégration `documents*`, `mandat-doc-*`, `formats*`, `mandat-j2b*`, `mandat-x-s*` (51 fichiers + le nouveau), après les suites | **51 fichiers réussis, 1 ignoré ; 537 essais réussis, 2 ignorés** |
| `tests/unit/` entier (premier commit) | **796 fichiers réussis, 2 ignorés ; 11 713 essais réussis, 49 ignorés** |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-word-langue.spec.ts tests/e2e/documents-natif-pv.spec.ts tests/e2e/mandat-doc-i.spec.ts tests/e2e/mandat-doc-h-fusion.spec.ts --trace off` | **7 réussis** sur 7 (après la reprise) ; après les suites, `mandat-word-langue` et `documents-natif-pv` : **3 sur 3** |

## Mutations (une à la fois, essai rouge constaté, fichier restauré par `git checkout`)

Rejouées toutes après les suites de la coordination (21 essais) : chacune rougit encore (M1 : 14, M3 : 6, M5 : 14, M12 : 2 ; autres
inchangées).

| Mutation | Essais rougis (unitaire + intégration, 19) |
|---|---|
| M1 — langue du texte non réécrite | 12 |
| M2 — langue de la marque non réécrite | 8 |
| M3 — plusieurs langues acceptées | 5 |
| M4 — langue des cellules ignorée | 2 |
| M5 — langue non transmise à la réécriture | 12 |
| M6 — langue placée avant la mise en forme | 1 |
| M7 — `w:lang` à contenu accepté | 1 |
| M8 — langue de la marque refusée (ancienne règle) | 9 |
| M9 — paragraphe nouveau reçoit la langue voisine | 1 |
| M10 — langue du contrôle ignorée | 2 |
| M11 — ligne vide : langue de la marque non reprise | 1 |
| M12 — langue du contrôle comptée avec celle du texte | 1 |
| M13 — run vide compté (suites) | 1 (sur 21) |
| M14 — attributs comparés sans tri (suites) | 1 (sur 21) |

## Relecture indépendante (agent en lecture seule, code et consigne, sans mes conclusions)

Aucun bloquant. Retenu et corrigé (second commit) :
- valeur reliée d'un PV généré puis passé en anglais dans Word (texte en anglais, propriétés du contrôle sans langue) : verrouillée à
  tort avec un motif faux → la langue du contrôle est gardée à part ;
- ligne vide dont seule la marque porte la langue : le texte saisi la prend désormais (comportement de Word), essai renommé ;
- jeu d'essai : marques `w:rsid…` ajoutées, contrôle « chaque run a sa langue » qui voit aussi `<w:r w:rsidRPr=…>`, limites écrites ;
- motif « police, couleur, langue, style » : « langue » retiré, motif propre à une langue mal notée ;
- note et ligne du guide (ci-dessous) ; ligne ajoutée d'un tableau sans données : prend la langue de l'en-tête, écrit ci-dessus.

Non retenu : propriétés autres que la langue dans `w:sdtPr/w:rPr` réécrites selon le genre du bloc : antérieur à cette tranche, signalé à
la coordination (« Questions »).

## Commits

- `365bf56f267903587465de3b76440caa903771d4` — règle, essais unitaires, intégration, e2e.
- `47756dbab0e709838efba236481f5492f905ed3c` — reprise après relecture indépendante.
- `e9b4ce53200d5b2c53207fcbb0eecbde3a20991e` — note de livraison.
- `01bc26f8e7ac1e119ad5e9339f71cb5cab4ac0e5` — suites de la relecture de la coordination : run vide sans effet, ordre des attributs,
  titre de l'essai R2 (« langue » retiré, `tests/integration/documents-natif.test.ts`).
- Ce commit — note mise à jour.

## Choix de la session, à confirmer

1. Un paragraphe ajouté dans Project OS ne porte aucune langue (celle du document), même au milieu d'un document en anglais : rien n'est
   deviné. Word, lui, reprend la langue du paragraphe précédent. Réversible.
2. Un paragraphe à deux langues reste verrouillé (plutôt que d'appliquer une langue à tout le texte modifié, ce qui en perdrait une).

## Passages demandés à la coordination

Aucun (hors validation de la ligne modifiée de `tests/integration/documents-natif.test.ts`, ci-dessus).

## Phrases du guide pour la coordination

Guide `docs/guide/08-documents-modeles.md`, paragraphe « Pour un document Word (.docx) écrit comme ceux de la bibliothèque… », phrase
« Un passage que Project OS ne sait pas réécrire sans perte (image, style, police, couleur, langue, signet, révision, commentaire, cellule
fusionnée…) est montré « verrouillé »… » : retirer « langue, » de la parenthèse, puis ajouter après cette phrase :
« La langue notée par Word (un texte en anglais, par exemple) n’empêche pas la modification : chaque passage la garde à l’enregistrement ;
seul un paragraphe qui mélange deux langues reste verrouillé. »

## Proposition de tranche suivante (pour la coordination)

**word-mise-en-forme** : sur un vrai document Word, d'autres marques fréquentes gardent des paragraphes verrouillés même quand leur
langue ne le fait plus : `w:szCs` à côté de `w:sz` (taille du texte « complexe »), `w:rFonts` (police), style de paragraphe (`w:pStyle`,
titres de Word), marque de paragraphe mise en forme comme son texte, `w:tblLook` d'un tableau, appel de note (`w:rStyle`). Même méthode
que cette tranche : propriété gardée telle quelle à la réécriture quand elle est la même sur tout le paragraphe, verrouillage sinon. À
qualifier d'abord sur des fichiers réellement enregistrés par Word (Q12), pour savoir lesquelles comptent.

## Questions pour le propriétaire

Aucune nouvelle. Point pour la coordination (non métier) : sur un vrai document Word, d'autres marques fréquentes (`w:szCs` à côté de la
taille, styles de titre, police) gardent encore des paragraphes verrouillés ; à qualifier sur le corpus réel (Q12) avant d'ouvrir une
autre tranche.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué ; jeu d'essai fabriqué.
- Les verrous dus aux autres propriétés (style, police, `w:szCs`, `w:tblLook`, appel de note) relevés par doc-f ne sont pas traités ici.
