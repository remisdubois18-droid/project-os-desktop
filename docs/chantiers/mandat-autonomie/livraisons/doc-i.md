# Livraison doc-i — DOCX reçu : commentaires et révisions lus ; PDF avec en-têtes et pieds de page (mandat D-288, vague 8)

- Branche `claude/mandat-doc-i`, base `5e40bbc290206923873307c606a75af15d54bc79` (consignes de la vague 8, CH-362 à CH-368). Session
  ouverte par la coordination selon D-292 (une tranche = une conversation). Passage au registre : CH-365.
- Décisions appliquées : D-288 ; D-14 révisée par D-288 et D-289 Q1 (« modifications ciblées », le reste en lecture). **Q2 reste
  ouverte** : ni l'aperçu fidèle ni la projection des fichiers reçus ne sont touchés ; le PDF visé est celui d'un livrable **produit par
  Project OS** (éditeur natif), sans programme tiers. Données fictives (Claire, Marie Martin, Paul Durand), fichiers fabriqués par
  `tests/fixtures/documents/docx-builder.ts`.
- **Statut : livré sur la branche, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé par la
  coordination. Un essai existant devient faux par construction (`mandat-doc-g-edition`, voir « Passages demandés »).

## Ce que le chef de projet peut faire

Claire ajoute un DOCX annoté par un partenaire et l'ouvre par **Lire / Modifier dans Project OS** : sans Word, elle voit la liste des
commentaires (auteur, date, passage visé, texte) et des révisions non acceptées (insertion, suppression, déplacement, mise en forme ;
auteur, date, texte) ; les passages annotés restent verrouillés et le disent, et Project OS ne les accepte ni ne les refuse. Pour un
livrable rédigé dans Project OS dont le modèle a un en-tête et un pied de page (nom du projet, référence, version, numéro de page),
**Exporter en PDF…** les imprime sur chaque page, sans LibreOffice.

## Lignes couvertes et preuves

| Ligne | Ce qui est couvert | Preuve |
|---|---|---|
| S14-a (partie DOCX, lecture) | commentaires (auteur, date, texte sur plusieurs paragraphes, passage visé sur plusieurs runs, commentaire posé sur un point, bloc) ; révisions (insertion, suppression, ligne de tableau insérée, mise en forme modifiée, marque de paragraphe) ; bornes ; DOCX sans annotation : rien | unitaire `mandat-doc-i-lecture` ; intégration `mandat-doc-i` (readNative) ; unit-web `mandat-doc-i-revue` ; e2e étape 1 |
| S14-a, règle « rien n'est perdu » | la lecture n'écrit rien (empreinte, nombre de versions) ; une V2 enregistrée dans Project OS garde révisions et commentaires à l'octet ; tout bloc qui porte une révision est verrouillé (motif « révisions ») | intégration ; e2e étape 1 |
| L2.3-k (limite de doc-a) | PDF natif d'un livrable généré : en-tête et pied répétés sur chaque page, numéro de page et nombre de pages ; vérifié par `pdftotext` page par page | unitaire `mandat-doc-i-impression` ; intégration (impression réelle par Electron hors de l'application, puis `pdfinfo`/`pdftotext`) ; e2e étape 4 (impression par l'application construite, puis `pdftotext`) |
| UC-22, UC-26 | lecture d'un document reçu, export d'un livrable | ci-dessus |

Non couvert, avec motif :
- **Suite de v4-suites C** (section rédigée puis enregistrée qui redevient « (valeur reliée) ») : facultative, **non traitée** (temps
  donné aux deux étapes obligatoires) ; reste ouverte.
- En-têtes « première page » et « pages paires », en-têtes de sections intermédiaires : non lus (seul l'en-tête « par défaut » de la
  dernière section). Image ou logo d'en-tête : non imprimé (texte seulement). Écrit dans le guide.
- Révisions dans les en-têtes, pieds, notes et dans `comments.xml` : non listées (corps seulement) ; ces parties ne sont jamais réécrites
  par l'enregistrement natif, rien n'y est donc accepté ni rejeté. Réponses à un commentaire (`commentsExtended.xml`) : listées comme des
  commentaires à part, sans le lien de réponse.
- La **page** du document (`DocumentView.tsx`, hors des fichiers attribués) ne montre pas la liste elle-même : elle apparaît dans
  l'éditeur natif, ouvert depuis la page par **Lire / Modifier dans Project OS** (et **Lire la version N dans Project OS**).
- Aucun fichier écrit par Word réel, aucun poste Windows (Q12).

## Changements visibles (justifiés, testés)

- Éditeur natif d'un document Word : bloc **Commentaires et révisions du fichier** (en lecture comme en saisie), avec la phrase « Project
  OS ne les accepte, ne les refuse ni ne les retire… » ; chaque révision est nommée (« Insertion », « Suppression », « Déplacement
  (origine) », « Déplacement (destination) », « Mise en forme modifiée ») : aucune couleur seule. Ligne **En-tête : « … ». Pied de page :
  « … »** avec « [n° de page] », « [nombre de pages] ».
- PDF natif (**Exporter en PDF…**, **PDF sans LibreOffice…**) : en-tête en haut et pied en bas de chaque page (marges portées à 22 mm et
  20 mm seulement s'ils existent). Un document sans en-tête ni pied sort **à l'octet comme avant** (essai).
- Motif de verrouillage : un bloc qui porte une révision dit maintenant « révisions (suivi des modifications) » au lieu d'un motif de
  mise en forme quand la révision est une marque de paragraphe ou une mise en forme modifiée ; **un tableau dont une ligne ou une cellule
  porte une révision devient verrouillé** (avant : `w:trPr` était ignoré, le tableau était modifiable et la révision de ligne pouvait être
  recopiée sur une ligne ajoutée ou perdue avec une ligne retirée). Changement voulu par la règle « jamais acceptée ni rejetée en silence ».
- **Projets existants** : `documents.readNative` d'un document Word **ajoute** `header` / `footer` quand le fichier en porte (par exemple
  `note.docx` du corpus : `header` = « Référence {{reference}} ») et `comments` / `revisions` quand il en porte ; aucun autre champ ne
  change ; rien n'est réécrit. Une partie des commentaires, de l'en-tête ou du pied illisible rend la version « non lisible en blocs »
  avec le motif (avant : la partie n'était pas lue du tout) — cas d'un fichier abîmé, essai de panne.

## Règles (une seule implémentation chacune)

- **Révision** : un seul repère, `revisionKind` (`wordml.ts`), sert au verrouillage (`hasRevision`, appelé par `readNativeBody`) et à la
  liste (`readDocxReview`). Motif repris de `NATIVE_REASONS['w:ins']`.
- **Texte d'un commentaire** : `paragraphsOf` + `paragraphTextWithControls`, les règles existantes de `wordml.ts`.
- **Relations du paquet** : `relationshipsOf`, `relatedPart` (`pptx.ts`, lus seulement), `entryByPartName`, `parsePart` (`package.ts`).
- **Paquet lu** : celui de `nativeSource` (empreinte, borne `NATIVE_LIMITS.fileBytes`, type principal) ; aucune seconde lecture.
- **Impression** : `printHtml` seul ; le corps reste construit par `nativePrintDocument`, à qui l'en-tête et le pied sont passés.

## Contrat et migration

- `src/core/contracts/api/documents.ts`, **ajout seul** : `NativeDocument.comments?: NativeComment[]`, `revisions?: NativeRevision[]`,
  `reviewOmitted?: { comments: number; revisions: number }`, `header?: NativeRunningText`, `footer?: NativeRunningText` ; types
  `NativeComment {id, author, date, text, passage, block}`, `NativeRevision {kind: 'insertion'|'deletion'|'moveFrom'|'moveTo'|'format',
  author, date, text, block}`, `NativeRunningPiece` (`text` | `page` | `pages`), `NativeRunningText {part, lines}` ; constante
  `NATIVE_REVIEW_LIMITS = { items: 2000, text: 2000, passage: 300 }` ; commentaire de `documents.readNative` complété. Aucune méthode,
  aucun droit, aucun paramètre nouveaux.
- `src/core/documents/print-html.ts` (noyau, hors contrat) : `PrintDocument.running?`, `PrintRunningPiece`, `PrintRunningLine`,
  `PRINT_RUNNING_LIMITS` ; `nativePrintDocument(…, running?)`.
- **Aucune migration.** `recovery-fields` non touché (lecture seule, non captée).

## Fichiers modifiés

Code : `src/core/documents/wordml.ts`, `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/service.ts` (`readNative`,
`nativeExport`, et une méthode privée neuve `nativeWordExtras` placée juste après `readNative`, qui ne sert qu'à elles ; trois lignes
d'import), `src/core/documents/print-html.ts`, `src/renderer/features/documents/NativeEditor.tsx` (import et une ligne de rendu),
`src/renderer/features/documents/NativeReviewNotes.tsx` (nouveau). Aucune feuille de style (classes existantes et styles en ligne).

Non modifiés (consigne : « si la matrice change ») : `src/core/formats/inventory.ts`, `docs/formats/MATRICE.md` — la matrice ne décrit
pas ce niveau de détail.

Documentation : `docs/guide/08-documents-modeles.md` (un paragraphe), cette note.

Essais nouveaux : `tests/unit/mandat-doc-i-lecture.test.ts`, `tests/unit/mandat-doc-i-impression.test.ts`,
`tests/integration/mandat-doc-i.test.ts`, `tests/unit-web/mandat-doc-i-revue.test.ts`, `tests/e2e/mandat-doc-i.spec.ts` ; fixture
`tests/fixtures/documents/docx-builder.ts` (ajouts seulement, en fin de fichier). Aucun essai existant modifié.

## Vérifications exécutées (Linux)

`git fetch --unshallow origin` fait ; `git cat-file -e 990da057^{commit}` réussit.

| Commande | Résultat |
|---|---|
| Essais rouges sur la base `5e40bbc` (worktree jetable, essais et fixture nouveaux seuls) | `mandat-doc-i-lecture` : 10 en échec sur 10 (`readDocxReview` absente) ; `mandat-doc-i-impression` : 4 en échec sur 5 (le cas « rien ne sort de la feuille » passe trivialement sans en-tête) ; unit-web : échec au chargement (`NativeReviewNotes` absent) ; intégration : 3 en échec sur 6 (les 3 autres — V2 qui garde les révisions, DOCX sans annotation, PDF refusé pour une révision — passent déjà sur la base : gardes de non-régression) |
| `npx vitest run` des 4 fichiers `mandat-doc-i*` (après la reprise) | **31 réussis** sur 31 (unitaires 17, unit-web 6, intégration 8, dont impression réelle par Electron et relecture `pdftotext` de chaque page) |
| Voisins unitaires : `tests/unit/` `mandat-doc-*`, `documents*`, `formats*`, plus `*timeline*` et `*print*` après la reprise (47 fichiers) | **881 réussis, 1 ignoré** |
| Voisins intégration : `mandat-doc-*`, `documents*`, `formats*`, `mandat-j2b*` (48 fichiers, après la reprise) | **518 réussis, 1 ignoré, 1 en échec** : `mandat-doc-g-edition` « réponse de readNative identique » (clé `header` ajoutée pour `note.docx`, attendu ; passage 1) |
| Voisins unit-web : `mandat-doc-*`, `documents*`, `b1-visionneuse-*`, `mandat-v4-suites`, `mandat-j2b-ecrans`, `ui-sombre-*` (16 fichiers) | **521 réussis** |
| `tests/unit/` entier (avant la reprise) | **790 fichiers réussis, 2 ignorés ; 11 650 essais réussis, 49 ignorés** |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | sortie identique à celle de la base (3 liens de `04-projets-vues.md`, préexistants, hors tranche ; avec `test-results/` local, des images d'autres guides dites « non produites », absentes aussi sur la base) ; rien sur le guide 08 |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-doc-i.spec.ts documents-natif-pv mandat-doc-c mandat-doc-g-fichiers-recus mandat-doc-h-fusion --trace off` | **8 réussis** sur 8, avant et après la reprise |

Parcours e2e (geste réel, application construite) : « Ajouter un document… » du DOCX annoté, **Modifier dans Project OS** → 2
commentaires et 3 révisions listés (auteur, passage, texte), phrase de lecture seule, passages verrouillés « (révisions (suivi des
modifications)) » et « (commentaire de relecture) » en lecture et en saisie ; fichier intact, une seule version. **Panne (refus)** :
**Exporter en PDF…** de ce document → refus nommé (« passage que Project OS n’imprime pas fidèlement (commentaire de relecture) »), aucun
fichier écrit. **Panne (donnée abîmée)** : DOCX dont `comments.xml` est mal formé → « Ce fichier ne peut pas être lu en blocs : … »,
**Ouvrir dans l’éditeur du poste** proposé, fichier intact. **Livrable** généré depuis un modèle à en-tête et pied → ligne « En-tête :
« Portail agents — Réf. N-3 » » ; **Exporter en PDF…** → PDF, chaque page porte l'en-tête et « Version 1 — Page i sur N » (`pdftotext`).
Accès limité : sans objet (aucun droit nouveau ; `readNative` et `exportNative` gardent leurs droits, prouvés par doc-a).

## Mutations (une à la fois, essai rouge constaté, fichier restauré et comparé)

| Mutation | Essais rougis |
|---|---|
| M1 — révision ignorée (`w:ins` retiré de `REVISION_KINDS`) | 4 (unitaire et intégration) |
| M2 — bloc à révision non verrouillé (`hasRevision` neutralisé) | 3 |
| M3 — pied absent du PDF (service : `footer` non transmis) | 1 (intégration) |
| M4 — pied absent de l'impression (`@bottom-center` non écrit) | 2 (unitaire, intégration) |
| M5 — échappement CSS retiré (avant la reprise, sur l'échappement propre à la tranche ; depuis, la règle réutilisée est `cssString` de `timeline-print.ts`, hors tranche, non mutée) | 2 (unitaire) |
| M6 — champ PAGE non reconnu | 2 |

## Commits

- `4313711cebfb7b4e8ba21534ade615708170d5cb` — étape 1 : commentaires et révisions lus.
- `2da27d98eec52adb3f3a8d56775c02450de393ec` — étape 2 : PDF natif avec en-tête et pied.
- Reprise après relecture indépendante et note : voir l'historique de la branche (commits « Doc-I : reprise… » et « note »).

## Reprise après relecture indépendante

Relecture par un agent en lecture seule, avec le code et la consigne, sans mes conclusions (aucun constat bloquant). Retenus et corrigés :
1. Zone de texte écrite deux fois par Word (`mc:Choice` et `mc:Fallback`) : révisions et passages comptés deux fois → `mc:Fallback`
   n'est plus parcouru (liste et en-tête) ; essai ajouté.
2. Révision dans l'en-tête ou le pied : le PDF aurait imprimé l'état accepté sans le dire → **PDF natif refusé** avec motif
   (« porte une révision non acceptée ») ; essai d'intégration ajouté.
4. (en partie) cellule insérée ou supprimée (`w:cellIns`, `w:cellDel`) : texte de la cellule au lieu de « sans texte » ; saut de ligne
   d'en-tête (`w:br`) lu comme une espace ; essais ajoutés.
5. « Insertion de auteur inconnu » → « Insertion d’un auteur inconnu » ; essai corrigé.
7. Phrase « Imprimés sur chaque page par « Exporter en PDF… » » : sur la page du document ce bouton est celui de LibreOffice → l'écran
   et le guide nomment l'export PDF de Project OS (« Exporter en PDF… » dans l'éditeur, « PDF sans LibreOffice… » sur la ligne d'une
   version) ; le guide dit qu'un fichier annoté n'est pas concerné (passages verrouillés).
8. Échappement CSS en double : la règle existante `cssString` (`timeline-print.ts`, exportée) est réutilisée (CH-12) ; essais ajustés.

Non retenus, avec la raison :
- 3 (une partie des commentaires illisible rend tout le document non modifiable) : gardé, choix prudent n° 2 ci-dessous (rien n'est
  caché), à confirmer ; le contrat le dit.
- 4 (reste) : textes de commentaires qui ignorent `w:fldSimple`, `w:customXml` ; `rPrChange` dans un `w:del` sans texte ; cellules d'un
  tableau d'en-tête sur des lignes distinctes ; repères `w:moveFromRangeStart` entre paragraphes verrouillés avec le motif générique
  « contenu non pris en charge » : écarts d'affichage mineurs, aucune perte ; écrits ici comme limites.
- 6 (« bloc N » ne suit plus la numérotation après ajout ou retrait de paragraphes en saisie) : le numéro est celui de la version lue ;
  limite écrite.
- 9 (« inchangé à l'octet » prouvé par construction) : la sortie sans en-tête est aussi couverte par les essais existants de
  `printHtml` (inchangés et verts) ; cas manquants restants (`w:titlePg`, révisions imbriquées) : limites.
- 10 (méthode privée neuve `nativeWordExtras`) : déjà écrite dans « Fichiers modifiés ».

## Choix de la session, à confirmer

1. En-tête et pied : seul l'en-tête « par défaut » de la **dernière** section est lu et imprimé, **centré**, en texte (tabulations en
   espaces) ; « première page », « pages paires », images : non repris. Réversible.
2. Une partie des commentaires, de l'en-tête ou du pied **illisible** rend la version non lisible en blocs (motif dit) plutôt que de
   l'ignorer : prudent (rien n'est caché), au prix d'un refus de l'éditeur pour un fichier abîmé.
3. Bornes : 2 000 commentaires et 2 000 révisions listés (au-delà : « Et N autres… »), textes à 2 000 caractères, passage à 300 ;
   en-tête ou pied : 10 lignes de 300 caractères à la lecture, 1 000 à l'impression.
4. Tout bloc qui porte une révision est verrouillé, y compris un tableau dont une seule ligne est marquée.
5. Texte d'une révision et passage d'un commentaire rognés de leurs espaces de bord (lisibilité).

## Passages demandés à la coordination

1. **`tests/integration/mandat-doc-g-edition.test.ts`**, essai « document Word : réponse de readNative identique… » (l. 191-200) :
   l. 194, ajouter `'header'` en fin de la liste des clés attendues ; l. 197, `const { documentId: _d, versionId: _v, header, ...rest } = doc;`
   puis ajouter `expect(header).toEqual({ part: 'word/header1.xml', lines: [[{ kind: 'text', text: 'Référence {{reference}}' }]] });`.
   Raison : `note.docx` porte un en-tête, désormais rendu (consigne doc-i § 2) ; le reste de la réponse est inchangé (preuve :
   `tests/integration/mandat-doc-i.test.ts`, essai « document Word existant du corpus »).
2. **`docs/CONTRACTS.md` § 8**, ligne proposée : « | 2026-12-10 | `src/core/contracts/api/documents.ts` (ajout : `NativeDocument.comments?`,
   `revisions?`, `reviewOmitted?`, `header?`, `footer?` ; `NativeComment`, `NativeRevision`, `NativeRunningPiece`, `NativeRunningText`,
   `NATIVE_REVIEW_LIMITS`) (chantier MANDAT-AUTONOMIE, vague 8, tranche doc-i ; S14-a, L2.3-k ; D-288) | **Document Word reçu annoté.**
   `documents.readNative` rend, s'ils existent, les commentaires (auteur, date, texte, passage visé, bloc), les révisions suivies du corps
   (sorte, auteur, date, texte, bloc ; bloc verrouillé) et l'en-tête et le pied par défaut (texte, numéro de page, nombre de pages) ;
   lecture seule ; partie reliée illisible : `editable: false` avec le motif. Le PDF natif (`documents.exportNative`, `pdf`) imprime
   l'en-tête et le pied sur chaque page. | Additif. Aucune méthode, aucun droit, aucune migration |  ».
3. **`src/renderer/features/documents/DocumentView.tsx`** (facultatif, si la coordination veut la liste sur la page même) : aucun
   changement fait ; la liste est dans l'éditeur ouvert depuis la page.
4. **Croisement avec la branche non intégrée `claude/chantier-sd-documents`** (CTRL-5, cherché) : elle ne contient aucune lecture des
   commentaires, des révisions ni des en-têtes (`commentRangeStart`, `headerReference`, `@top-center` absents) ; elle ne touche ni
   `wordml.ts` ni `print-html.ts`. Recouvrement de fichiers seulement : `service.ts` (mes ajouts : `readNative`, `nativeWordExtras` juste
   après, `nativeExport`, trois imports après celui de `./xlsx`) et `documents.ts` (mes ajouts juste après `NativeDocument`). À reprendre
   à la main à l'intégration de SD.

## Phrases du guide pour la coordination

Aucune : le seul guide touché est le guide 08 (attribué).

## Questions pour le propriétaire (choix prudent retenu en attendant)

- Faut-il, à terme, accepter ou refuser une révision **dans Project OS** ? Choix retenu : non (D-289 Q1, « le reste en lecture ») ;
  l'éditeur du poste reste le lieu pour les traiter.
- Faut-il imprimer aussi les en-têtes « première page » et les logos ? Choix retenu : non (texte de l'en-tête par défaut seulement).

## Limites

- **Q12** : aucun poste Windows, aucun fichier écrit par Word réel ; DOCX fabriqués « façon Word ». Police d'impression du poste
  (Segoe UI sous Windows, Liberation Sans ici) : rendu non comparé à Word.
- L'impression réelle de l'essai d'intégration se fait par Electron **hors** de l'application (même appel `printToPDF`, mêmes options
  que `print-host.ts`) ; l'impression par l'hôte de l'application est prouvée par l'e2e.
- Suite v4-suites C non traitée (facultative).
- Écarts d'affichage mineurs relevés par la relecture (non retenus, voir plus haut) : textes de champs et `w:customXml` dans un
  commentaire, mise en forme modifiée dans un passage supprimé (sans texte), « bloc N » après ajout de paragraphes en saisie.
- Aperçu d'un tableau verrouillé : les textes des cellules sont accolés (« ActionÉchéanceRecetteMars ») — comportement préexistant de
  `lockedPreview`, non modifié (changerait le texte visible d'autres projets) ; constaté à l'écran.
- À la largeur d'écran de l'e2e, le titre d'un document au long nom se coupe lettre par lettre dans l'en-tête de la page
  (`DocumentView.tsx`, préexistant, hors tranche) ; constaté sur une capture.
