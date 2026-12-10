# Livraison doc-i — DOCX reçu : commentaires et révisions lus ; PDF avec en-têtes et pieds de page (mandat D-288, vague 8)

- Branche `claude/mandat-doc-i`, base `5e40bbc290206923873307c606a75af15d54bc79` (consignes de la vague 8, CH-362 à CH-368). Session
  ouverte par la coordination selon D-292 (une tranche = une conversation). Passage au registre : CH-365.
- Décisions appliquées : D-288 ; D-14 révisée par D-288 et D-289 Q1 (« modifications ciblées », le reste en lecture) ; **D-305**
  (2026-12-10) a tranché Q2 : LibreOffice est accepté pour les fichiers reçus, ce que Project OS produit reste sans programme tiers. Ni
  l'aperçu fidèle ni la projection des fichiers reçus ne sont touchés ; le PDF natif reste produit sans programme tiers. Il porte
  l'en-tête et le pied d'un livrable produit par Project OS, et désormais aussi ceux d'un DOCX **reçu** dont aucun passage n'est verrouillé
  (un fichier annoté reste refusé au PDF natif : ses passages annotés sont verrouillés). Données fictives (Claire, Marie Martin, Paul Durand), fichiers fabriqués par
  `tests/fixtures/documents/docx-builder.ts`.
- **Statut : livré sur la branche après la relance 3, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit
  assemblé par la coordination. L'essai `mandat-doc-g-edition` est ajusté par la tranche (relance 1, R7, extension d'attribution).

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
- (Relance 1, R5 : la **page** du document liste aussi, section « Commentaires et révisions (version N) », lue à son ouverture.)
- Aucun fichier écrit par Word réel, aucun poste Windows (Q12).

## Changements visibles (justifiés, testés)

- Éditeur natif d'un document Word : bloc **Commentaires et révisions du fichier** (en lecture comme en saisie), avec la phrase « Project
  OS ne les accepte, ne les refuse ni ne les retire… » ; chaque révision est nommée (« Insertion », « Suppression », « Déplacement
  (origine) », « Déplacement (destination) », « Mise en forme modifiée ») : aucune couleur seule. Ligne **En-tête : « … ». Pied de page :
  « … »** avec « [n° de page] », « [nombre de pages] ».
- PDF natif (**Exporter en PDF…**, **PDF sans LibreOffice…**) : en-tête en haut et pied en bas de chaque page. Marges, seulement s'ils
  existent (sinon 14 mm comme avant) : `max(22 mm, 8 mm + 3,6 mm × lignes repliées)` en haut, `max(20 mm, …)` en bas ; une ligne courte
  donne 22 et 20 mm, le pire cas (5 lignes de 200 caractères) 44 mm. Un document sans en-tête ni pied sort **à l'octet comme avant** (essai).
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
  author, date, text, block}`, `NativeRunningPiece` (`text` | `page` | `pages`), `NativeRunningText {part, lines, revised?}` (`revised` :
  relance 1, m2) ; constante `NATIVE_REVIEW_LIMITS = { items: 2000, text: 2000, passage: 300, name: 200 }` (`name` : relance 1, m1) ; commentaire de `documents.readNative` complété. Aucune méthode,
  aucun droit, aucun paramètre nouveaux.
- `src/core/documents/print-html.ts` (noyau, hors contrat) : `PrintDocument.running?`, `PrintRunningPiece`, `PrintRunningLine`,
  `PRINT_RUNNING_LIMITS` ; `nativePrintDocument(…, running?)`.
- **Aucune migration.** `recovery-fields` non touché (lecture seule, non captée).

## Fichiers modifiés

Code : `src/core/documents/wordml.ts`, `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/service.ts` (`readNative`,
`nativeExport`, et une méthode privée neuve `nativeWordExtras` placée juste après `readNative`, qui ne sert qu'à elles ; trois lignes
d'import), `src/core/documents/print-html.ts`, `src/renderer/features/documents/NativeEditor.tsx` (import et une ligne de rendu),
`src/renderer/features/documents/NativeReviewNotes.tsx` (nouveau). Aucune feuille de style (classes existantes et styles en ligne).
Relance 1 (extensions d'attribution CH-365) : `src/renderer/features/documents/DocumentView.tsx` (un import et une ligne : section
« Commentaires et révisions » de la version montrée, R5) ; `src/core/formats/documents.ts` (phrase de la case « Modifier » du document
Word et son commentaire, R6).

Matrice (R6) : `docs/formats/MATRICE.md` régénérée par `npm run formats:matrice` (trois lignes : 25, 140, 156) ; la case « Modifier »
du document Word dit maintenant « commentaires et révisions : montrés verrouillés avec leur motif, ni acceptés ni refusés dans Project
OS ; listés en lecture seule (auteur, date, texte, passage visé) ; en-tête et pied de page imprimés par l’export PDF de Project OS ». La
sous-chaîne lue par `mandat-doc-e` (unitaire, e2e) est gardée, toujours vraie. `src/core/formats/inventory.ts` : inchangé.

Documentation : `docs/guide/08-documents-modeles.md` — deux paragraphes sont à la tranche : « Document Word reçu annoté, en-tête et
pied de page » (section « Modifier dans Project OS ») et la phrase sœur de « Formats pris en charge » (commentaires et révisions listés
en lecture seule) ; cette note.

Essais nouveaux : `tests/unit/mandat-doc-i-lecture.test.ts`, `tests/unit/mandat-doc-i-impression.test.ts`,
`tests/integration/mandat-doc-i.test.ts`, `tests/unit-web/mandat-doc-i-revue.test.ts`, `tests/e2e/mandat-doc-i.spec.ts` ; fixture
`tests/fixtures/documents/docx-builder.ts` (ajouts seulement, en fin de fichier). Relance 1 : `tests/unit/mandat-doc-i-couts.test.ts`
(nouveau) ; essai existant ajusté : `tests/integration/mandat-doc-g-edition.test.ts` l. 191-200 seulement (R7, valeurs de la consigne).

## Vérifications exécutées (Linux)

`git fetch --unshallow origin` fait ; `git cat-file -e 990da057^{commit}` réussit.

| Commande | Résultat |
|---|---|
| Essais rouges sur la base `5e40bbc` (worktree jetable, essais et fixture nouveaux seuls) | `mandat-doc-i-lecture` : 10 en échec sur 10 (`readDocxReview` absente) ; `mandat-doc-i-impression` : 4 en échec sur 5 (le cas « rien ne sort de la feuille » passe trivialement sans en-tête) ; unit-web : échec au chargement (`NativeReviewNotes` absent) ; intégration : 3 en échec sur 6 (les 3 autres — V2 qui garde les révisions, DOCX sans annotation, PDF refusé pour une révision — passent déjà sur la base : gardes de non-régression) |
| `npx vitest run` des 4 fichiers `mandat-doc-i*` (après la reprise) | **31 réussis** sur 31 (unitaires 17, unit-web 6, intégration 8, dont impression réelle par Electron et relecture `pdftotext` de chaque page) |
| Voisins unitaires : `tests/unit/` `mandat-doc-*`, `documents*`, `formats*`, plus `*timeline*` et `*print*` après la reprise (47 fichiers) | **881 réussis, 1 ignoré** |
| Voisins intégration : `mandat-doc-*`, `documents*`, `formats*`, `mandat-j2b*` (48 fichiers, après la reprise) | **518 réussis, 1 ignoré, 1 en échec** : `mandat-doc-g-edition` « réponse de readNative identique » (clé `header` ajoutée pour `note.docx`, attendu ; passage 1) |
| Voisins unit-web : `mandat-doc-*`, `documents*`, `b1-visionneuse-*`, `mandat-v4-suites`, `mandat-j2b-ecrans`, `ui-sombre-*` (16 fichiers) | **521 réussis** |
| `tests/unit/` entier (code de `2da27d98e`, joué avant la reprise `bb2e35a72` ; rejoué aux relances 1 et 2, voir plus bas) | **790 fichiers réussis, 2 ignorés ; 11 650 essais réussis, 49 ignorés** |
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
- `5ac37bb803f0dd63b9bdc86b67f3e8e7b4253aed` — note (brouillon).
- `1816f5c2d931a652cfcc4b1ff7f68452a60bc5a0` — note : résultats de `tests/unit/` entier.
- `bb2e35a7289c1e335dda1eed0445c2f4b4ba38a9` — reprise après relecture indépendante.
- Relance 1 :
  - `030ae30ee4d80e018554c665c449d6f0016e64fb` — fusion de `origin/claude/mandat-autonomie-cp` (sans conflit) ;
  - `21ff12565178cffd13e6ab2f6a3f640f3995ced2` — R1 et R2 (mêmes fonctions : un commit ; m1 et m4 inclus) ;
  - `4c898642e8a5885e87af0a8550be531424df47e9` — R3 (m2, m3, m5, m6) ;
  - `088bdb81f6a6e092bb267fe171fc394cabcda940` — R5 ;
  - `f4c4bbc7e5a74c6b9c5c6f8e42c7a2ee657a6375` — R7 ;
  - `10f115772b27a1a2067862a1b1083f9784ca36e7` — R6 ;
  - `7e03a7d57004fef630491f9e7a59a51e0e36d14c` — R1, essai C2 renforcé ;
  - `12e5829a041bce4ce08ee458368ed8e79a9ea495` puis le commit final — R4 (cette note).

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
3. Bornes : 2 000 commentaires et 2 000 révisions listés (au-delà : « Et N autres… »), textes à 2 000 caractères, passage à 300,
   auteur, date et identifiant à 200 (relance 1, m1) ; en-tête ou pied (relance 1, R2) : **5 lignes de 200 caractères**, à la lecture
   (au-delà : « … », compris dans les 200 ; lignes en trop dites par « … », sa place réservée depuis la relance 2) comme à l'impression
   (au-delà : refus dit) ; une tabulation compte pour quatre caractères, à la lecture comme à l'impression (relance 2 : avant, une ligne
   à tabulation pouvait encore être coupée en silence par `cssString`) ; champs imbriqués sur plus de 32 niveaux : partie refusée avec
   motif. Marges d'impression réelles : `max(22 mm, 8 mm + 3,6 mm × lignes repliées)` en haut et `max(20 mm, …)` en bas, une ligne
   repliée comptant pour environ 100 caractères en 8 points ; une ligne courte donne 22 mm et 20 mm ; le pire cas (5 lignes de 200
   caractères, 10 lignes repliées) donne 44 mm, mesuré au PDF réel sans chevauchement du corps.
4. Tout bloc qui porte une révision est verrouillé, y compris un tableau dont une seule ligne est marquée.
5. Texte d'une révision et passage d'un commentaire rognés de leurs espaces de bord (lisibilité).

## Passages demandés à la coordination

1. ~~`tests/integration/mandat-doc-g-edition.test.ts`~~ : **fait par la tranche** à la relance 1 (R7, extension d'attribution), aux
   valeurs de la consigne ; `mandat-j2b*` rejoués.
2. **`docs/CONTRACTS.md` § 8** : la coordination a déjà posé une ligne à l'assemblage (consigne de la relance 2) ; ligne proposée,
   complétée des relances 1 et 2 (`revised?` de `NativeRunningText`, borne `name` de `NATIVE_REVIEW_LIMITS`, refus des champs trop
   imbriqués, tabulation comptée pour quatre, place du repère « … » réservée, refus du PDF natif par la règle unique
   `nativePdfObstacle` de `print-html.ts`, partagée par le service et l'écran) :

```
| 2026-12-10 | `src/core/contracts/api/documents.ts` (`NativeDocument.comments?`, `revisions?`, `reviewOmitted?`, `header?`, `footer?` ; types `NativeComment`, `NativeRevision`, `NativeRunningPiece`, `NativeRunningText` (dont `revised?`) ; constante `NATIVE_REVIEW_LIMITS` ; commentaire de `documents.readNative`) (chantier MANDAT-AUTONOMIE, vague 8, tranche doc-i, CH-365 ; S14-a partie DOCX, L2.3-k ; D-288, D-289 Q1, D-305 ; écrit par la coordination à l'intégration) | **Document Word annoté ; en-tête et pied imprimés.** `documents.readNative` rend en plus, pour un `.docx` et seulement s'ils existent, les commentaires (identifiant, auteur, date, texte, passage visé, bloc) et les révisions suivies du corps (sorte, auteur, date, texte, bloc ; auteur, date et identifiant coupés à 200 caractères pour les deux, texte à 2 000, passage à 300, « … » au-delà, bornes `NATIVE_REVIEW_LIMITS` ; `reviewOmitted` au-delà de 2 000) et l'en-tête et le pied « par défaut » de la dernière section (texte, numéro de page, nombre de pages ; `revised` s'ils portent une révision, rendus alors même sans texte imprimable ; 5 lignes de 200 caractères au plus, une tabulation comptant pour quatre, « … » au-delà, sa place réservée) ; lecture seule, rien n'est écrit ; tout bloc qui porte une révision, tableau compris, est verrouillé (motif « révisions (suivi des modifications) ») ; relations, commentaires, en-tête ou pied illisibles (champs imbriqués sur plus de 32 niveaux compris) : `editable: false` avec un motif qui nomme la partie. `documents.exportNative` (`pdf`) imprime l'en-tête et le pied sur chaque page ; en-tête ou pied illisible, ou qui porte une révision : `UNSUPPORTED`, rien d'imprimé ; refus du PDF natif par une règle commune au service et à l'écran (`nativePdfObstacle`, `print-html.ts`). | Additif ; aucune méthode, aucun paramètre, aucun droit, aucune migration ; réponse d'un `.docx` sans annotation ni en-tête inchangée (essai) ; `tests/integration/mandat-doc-g-edition.test.ts` ajusté (clé `header` de `note.docx`) |
```

3. ~~`DocumentView.tsx`~~ : **fait** à la relance 1 (R5, extension d'attribution).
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
- **Hors tranche, signalé à la relance 4** (la coordination l'inscrit comme suite) : `lockedPreview` (doc-a, `wordml.ts`) décode tout le
  texte d'un bloc verrouillé ; sur un en-tête ou un corps fait de 100 Mo d'entités, il gèle environ 12 s. La règle transverse serait une
  borne du nombre de références de caractères par partie dans `parsePart` (`package.ts`). Non fait ici.
- Garde des mutations M15 et M16 (en-tête et passage décodés en entier) : par le temps seulement, avec une marge de 1,3 à 1,5 fois le
  budget d'1 s ; `readRunningText` n'expose pas de compte de travail. M13 et M14 sont gardées par le compte de travail
  (`DocxReview.work`).
- L'impression réelle de l'essai d'intégration se fait par Electron **hors** de l'application (même appel `printToPDF`, mêmes options
  que `print-host.ts`) ; l'impression par l'hôte de l'application est prouvée par l'e2e.
- Suite v4-suites C non traitée (facultative).
- Écarts d'affichage mineurs relevés par la relecture (non retenus, voir plus haut) : textes de champs et `w:customXml` dans un
  commentaire, mise en forme modifiée dans un passage supprimé (sans texte), « bloc N » après ajout de paragraphes en saisie.
- Aperçu d'un tableau verrouillé : les textes des cellules sont accolés (« ActionÉchéanceRecetteMars ») — comportement préexistant de
  `lockedPreview`, non modifié (changerait le texte visible d'autres projets) ; constaté à l'écran.
- À la largeur d'écran de l'e2e, le titre d'un document au long nom se coupe lettre par lettre dans l'en-tête de la page
  (`DocumentView.tsx`, préexistant, hors tranche) ; constaté sur une capture.

## Relance 1 (moment C, CH-365, verdict « prête avec corrections »)

Consigne : `docs/chantiers/mandat-autonomie/consignes/doc-i-relance1.md` (`a072a5b71`). Fusion de `origin/claude/mandat-autonomie-cp`
d'abord (sans conflit).

| Point | Fait | Preuve |
|---|---|---|
| R1 C1 | passages des commentaires : un tampon du texte du corps, rangs de début et de fin par plage ; passage découpé à la fin, pour les seuls commentaires listés | `mandat-doc-i-couts` C1 : 100 000 plages ouvertes, 100 000 runs ; budget 1 s à la relance 1, porté à 4 s à la relance 2 ; `readDocxReview` seul : 0,14 à 0,19 s mesurées (vite-node), 0,4 à 0,6 s sous vitest en charge |
| R1 C2 | `plainText` arrêté à `NATIVE_REVIEW_LIMITS.text + 1` caractères ou `× 10` éléments | C2 : 200 révisions imbriquées autour de 100 000 runs à la relance 1 (1 000 000 depuis la relance 2), budget 1 s |
| R1 C3 | champs d'en-tête : compteur `hiding` tenu à `begin`, `separate`, `end` ; profondeur bornée à 32, refus nommé au-delà ; numéros de page comptés dans la borne de ligne | C3 : 100 000 champs imbriqués → refus en < 1 s ; 100 000 champs à la suite → ligne bornée |
| R2 | lecture : 200 caractères par ligne, « … » compris ; 5 lignes, « … » si d'autres suivent ; impression : refus dit au-delà de 200 caractères par morceau ou par ligne, plus de coupe muette ; `cssString` gardé (règle unique) | `mandat-doc-i-couts` R2 (ligne de 250 caractères) |
| R3 m1 | auteur, date, identifiant coupés à 200 avec « … » | code (`NATIVE_REVIEW_LIMITS.name`) |
| R3 m3, m5 | toute erreur de lecture d'une partie (dont `&#x110000;`) devient un motif qui nomme la partie (relations, commentaires, en-tête, pied), à la lecture et à l'export | intégration (commentaires et en-tête à référence invalide ; motif nommé de la panne) |
| R3 m2 | `NativeRunningText.revised` (ajout) ; l'écran dit d'avance le refus de l'export PDF (passage verrouillé, en-tête ou pied révisé) | intégration (`revised: true`), unit-web (`pdfRefusal`) |
| R3 m4 | `pre-wrap` ; 5 lignes ; marges calculées sur les lignes repliées | PDF réel du pire cas (5 × 200 en en-tête et pied) regardé : rien ne chevauche le corps |
| R3 m6 | la liste est une `section` étiquetée | unit-web |
| R5 | page du document : section « Commentaires et révisions (version N) », `.docx` intacte seulement, lecture par `documents.readNative` à l'ouverture | unit-web (fermée, liste, vide, refus) ; e2e (liste sur la page, refus du fichier abîmé ; capture `doc-i-04-page-document`) |
| R6 | phrase de la case « Modifier » du document Word ; `MATRICE.md` régénérée | `mandat-doc-e` (unitaire, intégration, e2e), `formats*` verts |
| R7 | essai doc-g ajusté aux valeurs données | `mandat-doc-g-edition`, `mandat-j2b*` verts |
| R4 | cette note | — |

Au passage : poser une clé `key` sur la section R5, seul enfant à clé parmi des voisins sans clé dans `DocumentView`, la faisait
apparaître cinq fois dans le DOM (constaté à l'e2e). L'état « ouverte » est donc rattaché à la version, sans clé. Cause non élucidée,
écrite ici.

**Mutations rejouées (tête `7e03a7d57`)**, une à la fois, fichier restauré et comparé :

| Mutation | Essais rougis |
|---|---|
| M1 — révision ignorée | 6 |
| M2 — bloc à révision non verrouillé | 3 |
| M3 — pied absent du PDF (service) | 1 |
| M4 — pied absent de l'impression | 2 |
| M5 — (R2) borne par morceau retirée à l'impression (l'ancienne M5, échappement propre, n'existe plus : `cssString` est la règle de `timeline-print.ts`) | 1 |
| M6 — champ PAGE non reconnu | 2 |
| M7 — (C1) parcours quadratique rétabli (boucle sur les plages ouvertes à chaque texte) | essai C1 non terminé, interrompu à 120 s pour un budget d'1 s : rouge |
| M8 — (C2) texte de révision non coupé | 1 (9,1 s contre 1 s) ; avec l'essai C2 d'origine (un seul texte d'un million de caractères), la mutation survivait : essai renforcé à 100 000 runs |
| M9 — (C3) profondeur des champs non bornée | 1 |

**Vérifications de la relance** (code de la tête `7e03a7d57` ; les commits qui suivent ne touchent que cette note) :

| Commande | Résultat |
|---|---|
| `tests/unit/` entier | **791 fichiers réussis, 2 ignorés ; 11 657 essais réussis, 49 ignorés** |
| intégration voisine (`mandat-doc-*`, `documents*`, `formats*`, `mandat-j2b*`, 48 fichiers) | **520 réussis, 1 ignoré**, aucun échec (`mandat-doc-g-edition` ajusté) |
| unit-web voisine (16 fichiers, dont `ui-sombre-*`) | **523 réussis** |
| `mandat-doc-e`, `formats*` (unitaires et intégration, 47 fichiers, après R6) | 818 réussis, 2 ignorés |
| `npm run formats:matrice` | 17 réussis, 1 ignoré ; matrice régénérée |
| e2e : `mandat-doc-i`, `documents-natif-pv`, `mandat-doc-c`, `mandat-doc-g-fichiers-recus`, `mandat-doc-h-fusion`, `mandat-doc-e` (application construite) | **9 réussis** sur 9 |
| `npm run typecheck` ; `lint:boundaries` ; `lint:overlaps` | sans erreur ; « conformes » ; « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | mêmes 3 liens préexistants de `04-projets-vues.md` que la base, rien sur le guide 08 |


## Relance 2 (relecture de conformité, CH-365, verdict « à reprendre (court) »)

Consigne : `docs/chantiers/mandat-autonomie/consignes/doc-i-relance2.md` (`c2b323dbd`). Fusion de `origin/claude/mandat-autonomie-cp`
d'abord (sans conflit). Les phrases de suites-libelles du guide 08 et la ligne du § 8 posées par la coordination ne sont pas écrites ici.

| Point | Fait | Preuve |
|---|---|---|
| R1 (bloquant B1) | `plainText` parcourt `x.children` sans filtrage préalable et s'arrête dès la borne ; seul un préfixe borné d'un texte brut est décodé (`decodePrefix`) ; texte mémorisé par cible ; le texte des passages de commentaires n'est retenu que pendant qu'une plage est ouverte | `mandat-doc-i-couts` B1 a (2 000 `w:pPrChange` + 20 Mo de texte) et b (2 000 `w:pPrChange` + 1 990 000 runs vides), budget 2 s ; `readDocxReview` seul, mesuré par vite-node : chemin a 6 ms (et 6 ms si le texte est fait de `&amp;`), chemin b 0,45 s ; C1 0,19 s |
| R2 A1 | une tabulation compte pour quatre, à la lecture et à l'impression (règle unique `runningTextWeight`, `wordml.ts`) ; plus de « … » perdu par `cssString` | essai « Projet », tabulation, 300 caractères |
| R2 A2 | place du « … » des lignes en trop réservée dans les 200 | essai : 5ᵉ morceau de 199 caractères, l'impression ne refuse pas |
| R2, une constante | `PRINT_RUNNING_LIMITS` est `RUNNING_LIMITS` (`wordml.ts`). La troisième copie de 200, celle de `cssString` (`timeline-print.ts`, hors attribution), reste : voir le passage demandé ci-dessous | code |
| R3, page | phrase juste selon l'endroit : dans l'éditeur, « Exporter en PDF… » ou « PDF sans LibreOffice… » sur la ligne d'une version ; sur la page, « PDF sans LibreOffice… » sur la ligne de la version | unit-web |
| R3, règle unique | `nativePdfObstacle` (`print-html.ts`), employée par `nativeExport` et par l'écran (`pdfRefusal`) | unit-web (aucune seconde copie dans l'écran), intégration |
| R3, `Object.hasOwn` | tables `NATIVE_REASONS` et `REVISION_KINDS` | essai `constructor`, `toString`, `__proto__` |
| R3, C1 | budget porté à 4 s | essai C1 |
| R3, m1 | essai : auteur, date, identifiant coupés à 200 | essai |
| R3, preuves | `DOCX_EDIT.proofs` cite `tests/integration/mandat-doc-i.test.ts` (marque `formats:docx:edit` sur deux essais) ; `MATRICE.md` régénérée | `formats-matrix` vert (la preuve est exécutée) |
| R4 | guide 08 : la section de la page, les bornes, le refus dit d'avance. Le second paragraphe posé dans « Formats pris en charge » (« listés en lecture seule (auteur, date, texte) et les passages qui en portent sont montrés verrouillés avec leur motif ; ni acceptés ni refusés ») est exact et gardé. Note : têtes jouées, temps mesurés, bornes et marges réelles, ligne du § 8 | — |

**Mutations (code de la tête `e1707e6ca`)**, une à la fois, fichier restauré et comparé :

| Mutation | Résultat |
|---|---|
| M1 — révision ignorée | 7 essais rouges |
| M2 — bloc à révision non verrouillé | 3 rouges |
| M3 — pied absent du PDF (service) | 1 rouge |
| M4 — pied absent de l'impression | 2 rouges |
| M5 — borne par morceau retirée à l'impression | 1 rouge |
| M6 — champ PAGE non reconnu | 2 rouges |
| M7 — (C1) parcours quadratique rétabli | non terminé, arrêté à 120 s : rouge |
| M8 — (C2) texte de révision non coupé | 1 rouge |
| M9 — (C3) profondeur des champs non bornée | 1 rouge |
| M10 — (B1) parcours complet, décodage entier, sans mémoire (comportement d'avant la relance 2) | 2 rouges (chemins a et b) |
| M11 — (B1) parcours complet et décodage entier, mémoire gardée | rouge sur C2 porté à 1 000 000 de runs (17,6 s contre 1 s). Avec l'essai C2 à 100 000 runs, la mutation survivait : essai renforcé |
| M12 — (B1) mémoire retirée, parcours borné gardé | survivait à la relance 2 ; la relance 3 en a fait une borne et un essai (A1) la fait rougir. **Depuis la relance 3, la mémoire est une économie, pas une borne** (relance 4, N2) : chaque lecture est bornée par `plainText` ; sans la mémoire, 2 000 révisions sur une même cible prennent environ 1,0 s (mesure de la relecture) |

**Vérifications de la relance 2** (code de la tête `e1707e6ca` ; `b898fea82` et le commit final ne touchent que cette note) :

| Commande | Résultat |
|---|---|
| `tests/unit/` entier | **791 fichiers réussis, 2 ignorés ; 11 663 essais réussis, 49 ignorés** |
| intégration voisine (`mandat-doc-*`, `documents*`, `formats*`, `mandat-j2b*`, 48 fichiers) | **520 réussis, 1 ignoré** |
| unit-web voisine (16 fichiers, dont `ui-sombre-*`) | **524 réussis** |
| `formats-matrix`, `mandat-doc-e` (unitaire et intégration) après la preuve doc-i | 42 réussis, 1 ignoré |
| `npm run formats:matrice` | 17 réussis, 1 ignoré ; matrice régénérée |
| e2e : `mandat-doc-i`, `documents-natif-pv`, `mandat-doc-c`, `mandat-doc-g-fichiers-recus`, `mandat-doc-h-fusion`, `mandat-doc-e` (application reconstruite) | **9 réussis** sur 9 |
| `npm run typecheck` ; `lint:boundaries` ; `lint:overlaps` | sans erreur ; « conformes » ; « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | mêmes 3 liens préexistants de `04-projets-vues.md` que la base, rien sur le guide 08 |

Commits de la relance 2 :
- `d914821402d716d83a50b6620f00139d08c93d26` — fusion ;
- `e9e9f94c0adcb3e15d8f6b1083e1d77b0e57e4b8` — R1 (avec `Object.hasOwn`, essai m1 et budget C1) ;
- `94b350aa8ade396a14c837eb187b8f9bcf27d200` — R2 ;
- `d705b72bba51784bba3f7f586fef0c8ea41890ab` — R3, règle unique et bouton ;
- `0209283d1a5166032cda3a1dc099273532f72a17` — R3, preuve de la matrice ;
- `62b7f26579918074004c3cb36aab9ba0fae7ad0c` — R4, guide 08 ;
- `e1707e6ca44f5cbb38ecbc05ee90ebf5799f2be2` — R1, essai C2 renforcé ;
- `b898fea821e28cc3ad053e989b9e631c6dc569f2` puis le commit final — R4, note.

**Copie de la borne 200 dans `cssString`** (`src/core/documents/timeline-print.ts`, l. 145-151, hors attribution). La relance 2 en
demandait le passage ; la relance 3 le retire. Elle reste parce que `cssString` est une règle d'échappement générale, employée aussi par
l'impression du planning, avec sa propre borne de sûreté. `RUNNING_LIMITS.chars` est la borne métier des en-têtes et pieds. Les deux
valent aujourd'hui 200 ; l'essai A1 vérifie que rien n'est coupé en silence entre elles.

## Relance 3 (relecture de conformité, CH-365, verdict « à reprendre (court) »)

Consigne : `docs/chantiers/mandat-autonomie/consignes/doc-i-relance3.md` (`d3107fb08`). Fusion de `origin/claude/mandat-autonomie-cp`
d'abord (sans conflit).

| Point | Fait | Preuve |
|---|---|---|
| R1 (bloquant B1') | `take` compte chaque enfant d'un `w:t` dans le budget de nœuds ; chaque caractère brut examiné est imputé à un budget de `max × 10` par appel (`decodePrefix(raw, want, look)`) ; une entité plus longue que le préfixe n'est plus « avalée » sans compte ; commentaire faux sur la longueur des entités corrigé | `mandat-doc-i-couts` B1′ : 250 `w:ins` autour d'un `w:t` de 1 990 000 enfants (0,32 s, essai entier analyse comprise), et de 1 000 entités de 20 100 zéros (0,03 s) ; budget 2 s ; mutations M13 (enfants non comptés : 3,8 s) et M14 (caractères bruts non comptés : 3,2 s) rouges |
| R2 (A1) | mémoire par cible gardée, avec un compteur de lectures `DocxReview.textReads` (interne au noyau, hors contrat). Écrit « borne » à la relance 3 ; corrigé à la relance 4 : c'est une **économie**, puisque chaque lecture est bornée | essai A1 : 2 000 `w:pPrChange` visant un même paragraphe → une seule lecture ; M12 rouge (2 000 lectures au lieu d'une) |
| R3 (A2) | budget de C2 porté à 4 s ; en-tête et titre de C1 au budget réel (4 s) | essais |
| R4 | une partie qui porte une révision est rendue même sans texte imprimable (`lines` vide, `revised`) ; l'écran dit « aucun texte imprimable : texte supprimé en révision non acceptée » et annonce le refus par la règle unique `nativePdfObstacle` | intégration (en-tête fait de texte supprimé, export refusé, rien d'imprimé) ; unit-web (refus annoncé, jamais « Imprimés ») |
| R5 | note : statut, marges réelles, deux paragraphes du guide 08 à la tranche, ligne du § 8 avec la borne `name`, copie de la borne dans `cssString` expliquée, M12 corrigée | — |

**Mutations (code de la tête `96407972a`)**, une à la fois, fichier restauré et comparé : M1 (7 rouges), M2 (3), M3 (1), M4 (2), M5 (1),
M6 (2), M7 (non terminée, arrêtée à 120 s), M8 (1), M9 (1), M10 parcours complet sans mémoire (4), M11 parcours complet avec mémoire
(1, sur C2), M12 mémoire retirée (1, essai A1), M13 enfants d'un `w:t` non comptés (1), M14 caractères bruts non comptés (1). Toutes
rouges.

**Vérifications de la relance 3** (code de la tête `96407972a` ; les commits suivants ne touchent que cette note) :

| Commande | Résultat |
|---|---|
| `tests/unit/` entier | **791 fichiers réussis, 2 ignorés ; 11 666 essais réussis, 49 ignorés** |
| intégration voisine (`mandat-doc-*`, `documents*`, `formats*`, `mandat-j2b*`, 48 fichiers) | **521 réussis, 1 ignoré** |
| unit-web voisine (16 fichiers, dont `ui-sombre-*`) | **525 réussis** |
| e2e : `mandat-doc-i`, `documents-natif-pv`, `mandat-doc-c`, `mandat-doc-g-fichiers-recus`, `mandat-doc-h-fusion`, `mandat-doc-e` (application reconstruite) | **9 réussis** sur 9 |
| `npm run typecheck` ; `lint:boundaries` ; `lint:overlaps` | sans erreur ; « conformes » ; « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | mêmes 3 liens préexistants de `04-projets-vues.md` que la base, rien sur le guide 08 |

Commits de la relance 3 :
- `da1c5bdb49588e3e19d4489c2c52b8f29b97c6b4` — fusion ;
- `825be2fe5180ac1b3c19add6f4c7022f7dc00dc8` — R1 à R3 (mêmes fonctions, même fichier d'essai : un commit) ;
- `96407972a4e4d6f51addb697300a6a1d48b9d41f` — R4 ;
- `4e17bb33e02b148239483eff449e9be8902e7999` puis le commit final — R5, note.

## Relance 4 (relecture de conformité, CH-365, verdict « conforme avec réserves »)

Consigne : `docs/chantiers/mandat-autonomie/consignes/doc-i-relance4.md` (`00af1f893`). Fusion de `origin/claude/mandat-autonomie-cp`
d'abord (sans conflit).

| Point | Fait | Preuve |
|---|---|---|
| R1 (N1) | `boundedElementText` (même règle que `plainText` : enfants et caractères bruts comptés, `want × 10` chacun) : un `w:t` d'en-tête n'est décodé que sur 201 caractères au plus, un `w:t` de plage de commentaire ouverte sur 1 200 ; « … » quand le texte est coupé ; sortie identique sinon. Le commentaire « bornée » de `readRunningText` vaut aussi pour le coût | `mandat-doc-i-couts` N1 : en-tête et passage sur un `w:t` de 20 Mo d'entités `&#9;` (16 ms pour l'en-tête ; `readDocxReview` sous 1 s, l'analyse et `lockedPreview` hors mesure) ; mutations M15 (en-tête décodé en entier : 1,5 s) et M16 (passage décodé en entier : 1,3 s) rouges, budget 1 s |
| R2 (N2) | la mémoire par cible est une **économie**, pas une borne : commentaire de `wordml.ts`, titre de l'essai A1 et note corrigés ; mémoire et essai gardés | essai A1, M12 rouge |
| R2 (N3) | libellé « aucun texte imprimable : la partie porte une révision suivie sans texte lisible » (texte supprimé, marque de paragraphe, mise en forme, image…) ; refus de l'export inchangé ; commentaire du contrat aligné | unit-web |
| R2 (N4) | ligne du § 8 de la note : auteur, date et identifiant coupés à 200 (commentaires et révisions), texte à 2 000, passage à 300 ; règle commune `nativePdfObstacle` | — |
| R3 | `DocxReview.work` (travail fait : nœuds parcourus et caractères bruts examinés, pour les essais) ; les essais B1′ vérifient le travail avant le temps | M13 rouge par le travail (497 532 625 contre 10 005 000 au plus) ; M14 rouge par le travail (5 003 031 625) |
| Hors tranche | `lockedPreview` (doc-a) et une borne des références de caractères par partie dans `parsePart` : écrits dans les limites | — |

**Vérifications de la relance 4** (code de la tête `5eafdab43` ; les commits suivants ne touchent que cette note) :

| Commande | Résultat |
|---|---|
| essais doc-i (unitaires `lecture`, `impression`, `couts` ; unit-web `revue` ; intégration `mandat-doc-i`) | **53 réussis** |
| intégration voisine rejouée : `mandat-doc-i`, `mandat-doc-g-edition`, `documents-natif` | 28 réussis |
| M12 à M16 | toutes rouges (M12 par le compte de lectures ; M13 et M14 par le travail ; M15 et M16 par le temps) |
| `tests/unit/` entier | **791 fichiers réussis, 2 ignorés ; 11 668 essais réussis, 49 ignorés** |
| `npm run typecheck` ; `npm run lint:boundaries` | sans erreur ; « conformes » |

Commits de la relance 4 :
- `a49a9dbfa9c02ca38d571f0d0c235f583971d502` — fusion ;
- `193ee54f582ace8888a476af8db9a4b0587a1618` — R2 (N3) ;
- `5eafdab43e438490381b8201cd2cc952e67d9110` — R1 et R3, avec le commentaire de N2 (même fichier) ;
- `c8a99a4db4bb677872baf8796855ff32bf2fbb3b` puis le commit final — note (N2, N4, limites, cette section).
