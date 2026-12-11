# Livraison doc-f — relevé de préservation partie par partie, original gardé d'un ancien format, DOCX « façon Word » (mandat D-288, vague 9)

- Branche `claude/project-thread-83cc0d` (branche désignée par la session du fil, COMMUN § 6), base
  `6a8f3df1860e73a21479901aa3460b4e06a32912` (`claude/mandat-autonomie-cp`). Passage au registre : CH-372. Fil du projet ouvert par la
  coordination (D-292).
- Décisions appliquées : D-288, D-305 (LibreOffice accepté pour les fichiers reçus ; le relevé n'en dépend pas), R-41 (versions
  immuables : rien n'est réécrit, l'original est publié en lecture seule, jamais remplacé). Données fictives (Claire, Marie Martin).
- **Statut : livré sur la branche après la relance 1, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé par la
  coordination. Deux méthodes neuves attendent leurs passages d'accès (ci-dessous) ; sans eux, elles relèvent de la règle par défaut
  (refusées à tout compte non administrateur en mode équipe ; aucun effet hors équipe).

## Ce que le chef de projet peut faire

Sur la ligne d'une version 2 ou suivante d'un `.docx`, `.xlsx` ou `.pptx`, Claire clique **Ce qui a changé depuis la version N-1** et voit,
famille par famille (texte, styles et thème, en-têtes et pieds, commentaires, médias, propriétés, structure), si c'est identique,
modifié, ajouté ou retiré, avec les parties nommées, sans aucun contenu. Quand elle ajoute un `.doc`, `.xls` ou `.ppt`, le fichier
d'origine est gardé avec la version et **Exporter l'original (.doc)…** le réécrit à l'octet.

## Lignes couvertes et preuves

| Ligne | Ce qui est couvert | Preuve |
|---|---|---|
| S14-b | relevé par partie (7 familles, 4 états, « absente des deux versions »), noms en casse ASCII (OPC), « / » initial ignoré ; aucun contenu rendu ; lecture seule ; première version, autre format, version altérée, paquet hostile : motif | unitaire `mandat-doc-f-releve` (16) ; intégration `mandat-doc-f` (6 cas relevé) ; e2e étapes 2 et 3 |
| S14-b, paquet hostile | non-ZIP, sans `[Content_Types].xml`, nom en double, trop de parties, bombe (taille déclarée > 64 Mio, refus avant décompression, < 500 ms), fichier > 16 Mio (refus sur la taille **enregistrée**, sans relire ni hacher), CRC faux, échéance dépassée ; borne : 5 000 parties et 60 Mio décompressés relevés en moins de 5 s | unitaire ; intégration (bombe < 1,5 s, version de 17 Mio) ; e2e étape 3 (fenêtre qui répond) |
| L2.3-m | `.doc` **réel écrit par LibreOffice** (depuis le DOCX « façon Word »), importé par conversion : original gardé avec la V1 et avec une V2 importée ensuite ; montré sur la ligne ; exporté à l'octet (empreinte égale) ; pannes : extension différente, destination dans l'espace, remplacement non confirmé, original altéré (`WORKSPACE_INVALID`), version sans original (`NOT_FOUND`) — rien n'est écrit | intégration (3 cas, LibreOffice réel) ; e2e étape 1 |
| T-DOCX (partie fictive) | `writeWordLikeDocx` : parties et espaces de noms qu'écrit Word (`mc:Ignorable`, `w14:paraId`, `rsid`, styles, numérotation, réglages, réglages web, polices, thème, notes, en-tête, pied, commentaires, image liée, tableau stylé, `docProps`, `customXml`) ; lu par l'éditeur natif ; une V2 enregistrée dans Project OS ne change **que** `word/document.xml` (styles, en-têtes, commentaires, médias, propriétés, structure identiques à l'octet) ; commentaire et en-tête relus | intégration ; e2e |
| Accès limité | compte sans droit (Max) et compte qui ne lit que les projets (Lou) : ni relevé, ni original, ni fiche ; rien n'est écrit | intégration (espace d'équipe simulé, D-291 Q25) |

Non couvert, avec motif :
- **Corpus réel** (fichiers écrits par Word, Excel, PowerPoint) : Q12, hors de cette tranche. Les `.doc` essayés sont écrits par LibreOffice.
- `.xls` et `.ppt` : même chemin de code que `.doc` (`LEGACY_FORMATS`, `withImportableSource`), non essayés séparément.
- T-PDF : non touché.
- **Constat pour la coordination (éditeur natif, hors tranche)** : sur un DOCX « façon Word », sont verrouillés (gardés à l'octet, motif
  dit, jamais perdus) le titre à style de paragraphe, le tableau à `w:tblLook` (« ligne d'en-tête particulière »), le paragraphe à appel de
  note (`w:rStyle`), et **tout run qui porte `w:lang`** (« mise en forme de caractères »). Word écrit `w:lang` dès qu'un texte n'est pas
  dans la langue par défaut : un vrai document Word pourrait donc être presque entièrement verrouillé dans l'éditeur natif. Le DOCX fictif
  n'écrit `w:lang` que sur demande (`wordP(…, lang)`). Règle de `wordml.ts` (Doc-A/Doc-I), non modifiée ici ; à qualifier par le corpus
  réel (Q12).

## Changements visibles (justifiés, testés)

- Ligne d'une version (`DocumentView.tsx`) : bouton **Ce qui a changé depuis la version N-1** (version ≥ 2, `.docx`/`.xlsx`/`.pptx`,
  fichier intact) ; fenêtre « Version N : ce qui a changé depuis la version N-1 » (tableau famille / état, parties non identiques
  nommées, « et N autres parties » au-delà de 100, motif si relevé impossible, fichier d'origine gardé s'il y en a un).
- Ligne d'une version importée d'un ancien format : « Fichier d'origine gardé : « cadrage.doc » (12,0 Ko) » et bouton **Exporter
  l'original (.doc)…** (nom proposé « <titre> vN original.doc »).
- **Projets existants** : `documents.get` ajoute `original` aux seules versions importées par conversion **après** cette tranche ; aucune
  autre réponse ne change. Les versions d'avant n'ont pas d'original (le guide le dit). L'import d'un ancien format écrit deux fichiers de
  plus par version (`originals/<version>/original.<ext>` et `originals/<version>.json`) ; un import qui échoue n'en laisse aucun (seuls
  des dossiers vides peuvent rester).

## Règles (une seule implémentation chacune)

- **Relevé** : `packageDiff`, `partCategory`, `categorySummary` (`src/core/documents/package-diff.ts`, pur) ; l'écran et le service s'en
  servent.
- **Lecture bornée du paquet** : `packageDigests` (`package.ts`), sur `ZipReader` (décompression déjà bornée à la taille déclarée, CRC
  contrôlé) ; aucun XML analysé.
- **Version relue** : `versionFile` (empreinte contrôlée), après la borne de taille enregistrée.
- **Copie de l'original** : `copyToNewFile` et `publishVersionFile` (mêmes que l'import) ; **export** : `prepareExportTarget`,
  `checkFileName`, `identicalVersionCopy`, `writeExportFile` (mêmes que `exportVersionCopy`).

## Contrat et migration

- `src/core/contracts/api/documents.ts`, **ajout seul** : `DocumentVersion.original?: VersionOriginal` ; types `VersionOriginal`,
  `PackagePartStatus`, `PACKAGE_CATEGORIES`/`PackageCategory`, `PackageCategoryChange`, `VersionChanges` ; constante
  `PACKAGE_DIFF_LIMITS = { fileBytes: 16 Mio, expandedBytes: 64 Mio, parts: 5000, names: 100, name: 200, millis: 4000 }` ; méthodes
  `documents.versionChanges` `{documentId, versionId}` → `VersionChanges` et `documents.exportOriginal` `{documentId, versionId,
  targetPath, overwrite?}` → `{path, version, fileName, sha256, size, replaced, identical: true}`.
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « 2026-12-10 | Module `documents` (MANDAT-AUTONOMIE, Doc-F, D-288) | Ajout
  `documents.versionChanges` (relevé de préservation par partie, lecture seule, bornée : `PACKAGE_DIFF_LIMITS`) et
  `documents.exportOriginal` (copie à l'identique du fichier d'origine gardé d'un ancien format converti) ; `DocumentVersion.original`
  facultatif ; types `VersionChanges`, `PackageCategoryChange`, `PackagePartStatus`, `PackageCategory`, `VersionOriginal` | Additif ;
  aucune migration (original rangé à côté de la version, manifeste JSON) ».
- **Aucune migration.** Original : fichier `files/documents/<doc>/originals/<version>/original.<ext>` (lecture seule) et manifeste
  `originals/<version>.json` (nom d'origine, taille, empreinte). Sauvegarde et changement de dossier des documents copient toute
  l'arborescence (vérifié à la lecture : `backup/archive.ts` parcourt `files/`, `folder.ts` liste tout le dossier).

## Fichiers modifiés

Code : `src/core/documents/package-diff.ts` (neuf), `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/package.ts`
(ajout en fin : `PackageDigestRefusal`, `packageDigests` ; import `createHash`), `src/backend/modules/documents/service.ts`,
`src/backend/modules/documents/index.ts`, `src/renderer/features/documents/DocumentView.tsx` (imports, une ligne « fichier d'origine »,
deux boutons), `src/renderer/features/documents/VersionPreservation.tsx` (neuf). Aucune feuille de style (classes existantes).

**Au-delà de la liste attribuée, à valider par la coordination (relevé par la relecture indépendante)** :
- `service.ts` : outre `importedContent` (scindé : `importedBody` garde le corps d'avant, inchangé), `importVersion` et la méthode de
  lecture `versionChanges`, la tranche touche `importFile` (paramètre `original?`, deux lignes), `toVersion` (une ligne :
  `originalField`) et ajoute `originalFile` (public, pour l'export) et les privées `originalPaths`, `stageOriginal`, `keepOriginal`,
  `keptOriginal`, `originalField`, l'interface `KeptOriginal`. Sans `importFile`, l'original de la V1 (critère 2) ne pouvait pas être gardé ;
  sans `toVersion`, la ligne de version ne pouvait pas le montrer.
- `index.ts` : outre le gestionnaire neuf (`exportOriginal`, `versionChanges`), les chaînes de `documents.importFile` et
  `documents.importVersion` passent `original: source` quand il y a conversion (une ligne chacune).
- `VersionPreservation.tsx` : fichier neuf de l'écran (comme `NativeReviewNotes.tsx` pour Doc-I).

Documentation : `docs/guide/08-documents-modeles.md` — un point « Le fichier d'origine est gardé » (section « Ajouter un document ») et
une section neuve « Ce qui a changé d'une version à l'autre (Word, Excel, PowerPoint) » ; cette note.

Essais nouveaux : `tests/unit/mandat-doc-f-releve.test.ts`, `tests/integration/mandat-doc-f.test.ts`, `tests/e2e/mandat-doc-f.spec.ts` ;
fixture `tests/fixtures/documents/docx-builder.ts` (ajouts en fin de fichier : `wordP`, `TINY_PNG`, `WordLikeOptions`,
`writeWordLikeDocx`).

CTRL-5 avec SD (`origin/claude/chantier-sd-documents`, en pause, D-282) : SD modifie aussi `service.ts`, `index.ts`, `DocumentView.tsx`
et le contrat `documents.ts` (mêmes fichiers) ; aucune des fonctions touchées ici (`importedContent`, `importFile`, `importVersion`,
`toVersion`, `versionFile`) n'apparaît dans ses blocs de diff (relevé par `git diff <merge-base> FETCH_HEAD`). Conflits textuels possibles
aux imports et dans la ligne de version de `DocumentView.tsx`.

## Vérifications exécutées (Linux)

Environnement : COMMUN § 6 complet (avec le complément ONE wasm et `bubblewrap` transmis par la coordination) ; `prepare-access` a
reçu un HTTP 429 au premier essai, réussi au second. `git fetch --unshallow origin` fait ; `git cat-file -e 990da057^{commit}` réussit.

| Commande | Résultat |
|---|---|
| Rouges sur la base `6a8f3df18` (worktree jetable, essais et fixture seuls) | unitaire : échec au chargement (`package-diff` absent) ; intégration : **8 en échec sur 8** (« Opération inconnue : documents.versionChanges », `original` absent) |
| `npx vitest run tests/unit/mandat-doc-f-releve.test.ts tests/integration/mandat-doc-f.test.ts` (après la reprise) | **25 réussis** sur 25 (unitaire 16, intégration 9, dont LibreOffice réel) |
| Voisins unitaires `tests/unit/` `documents*`, `mandat-doc-*`, `formats*` (43 fichiers, après la reprise) | **871 réussis, 1 ignoré** |
| Voisins intégration `documents*`, `mandat-doc-*`, `formats*` (48 fichiers, après la reprise) | **521 réussis, 1 ignoré** |
| Voisins unit-web `documents*`, `mandat-doc-*`, `formats*`, `b1-visionneuse*`, `ui-sombre*` (14 fichiers) | **502 réussis** |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | rien de propre à la tranche ; images « non produites » d'autres essais (dossier `test-results/` local partiel), comme notées par Doc-I |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-doc-f.spec.ts tests/e2e/mandat-doc-i.spec.ts documents-natif-pv mandat-doc-c --trace off` | **5 réussis** sur 5 (après la reprise ; `mandat-doc-f` seul : 1/1 avant) |
| `tests/unit/` entier (avant la garde D-228 ci-dessous) | **793 fichiers réussis, 3 en échec, 2 ignorés ; 11 709 essais réussis, 6 en échec, 49 ignorés**. Échecs : `equipe-droits-g0-contrat` (1) et `equipe-droits-s2b-totaux` (2), attendus jusqu'aux passages 1, 2 et 5 (deux méthodes neuves) ; `d228-exigence-composants` (3) : garde LibreOffice de `mandat-doc-f.test.ts`. Après passage à l'aide `exigerLibreOffice`, `d228` n'a plus qu'**un** échec (fichier à classer : passage 8) ; rejoué seul avec `mandat-doc-f` : 28 réussis, 1 en échec |

Parcours e2e (geste réel, application construite) : **Ajouter un document…** d'un `.doc` écrit par LibreOffice → ligne v1 « Fichier
d’origine gardé : « cadrage.doc » », note « Converti depuis… » ; **Exporter l’original (.doc)…** → fichier identique à l'octet ;
**Importer une version…** d'un second `.doc` (en-tête changé) → **Ce qui a changé depuis la version 1** : « En-têtes et pieds de page »
modifiée (`word/header1.xml : modifiée`), texte, styles, commentaires, médias identiques, aucun nom de personne montré. **Panne (paquet
hostile)** : DOCX dont la V2 se décompresse au-delà de 64 Mio → « Relevé impossible : version 2 : son contenu décompressé dépasse 64 Mio »
en moins de 5 s, fichiers intacts, aucune erreur de page. Captures : `doc-f-01-original-garde`, `doc-f-02-releve`, `doc-f-03-panne`.

## Mutations (une à la fois, essai rouge constaté, fichier restauré par `git checkout`)

Jouées sur le code de l'étape 1 et 2, avant la reprise (les lignes mutées sont inchangées par la reprise).

| Mutation | Essais rougis (unitaire + intégration) |
|---|---|
| M1 — empreinte ignorée (toute partie présente « identique ») | 5 |
| M2 — en-têtes et pieds non reconnus | 8 |
| M3 — parties retirées oubliées | 1 |
| M4 — borne de décompression retirée | 2 |
| M5 — échéance ignorée | 1 |
| M6 — original de la V1 non gardé (`importFile`) | 3 |
| M7 — extension de destination non contrôlée | 1 |
| M8 — empreinte de l'original non relue à l'export | 1 |
| M9 — nom de partie en double accepté | 1 |

## Relecture indépendante (agent en lecture seule, code et consigne, sans mes conclusions)

Retenu et corrigé (commit `3177b662…`) : borne de taille **avant** la relecture et le hachage des versions (gel possible sur un très gros
fichier) ; nom court sur le disque `original.<ext>` (chemin trop long sous Windows, nom portant `\`) ; `documents.get` ne peut plus
échouer à cause du champ `original` ; doublon `/word/…` et `word/…` détecté ; formes VML des commentaires Excel rangées en
« Commentaires » ; clé d'écran non tronquée ; essai « sans perte dite à tort » réel (passages verrouillés motivés, relevé qui ne montre
que le texte modifié) au lieu d'une assertion toujours vraie ; essai d'une version de plus de 16 Mio par le service ; essai de temps
élargi à 5 s ; phrase du guide sur les droits rendue exacte avant les passages.

Non retenu, avec la raison :
- Empreinte de l'original gardée sur le disque (manifeste) et non en base : sans migration (consigne), la base n'a pas de colonne pour
  elle ; quelqu'un qui écrit dans le dossier des documents peut aussi y poser un faux original. Limite écrite ; option : porter l'empreinte
  dans les données de l'événement `imported` (choix à confirmer).
- Original relu après la conversion quand le fichier est choisi **hors** des racines : même règle que l'import d'aujourd'hui (le fichier
  choisi ailleurs est lu comme avant, D234 point 17 (d)) ; un fichier modifié entre les deux lectures n'est pas détecté. Limite écrite.
- Original propre au poste : voir « Choix de la session ».
- Extension comparée par `extname` et non `identicalCopyExtension` : cette règle sert les copies d'une **version** (extensions connues) ;
  l'original peut avoir toute extension de `LEGACY_FORMATS`. Le message d'empreinte de `identicalVersionCopy` parle de « fichier de la
  version » : réutilisé tel quel (une seule règle de copie).
- Original copié avant les contrôles de l'import : coût d'une copie seulement sur un import refusé ; retiré aussitôt.

## Commits

- `696bc46466e0b753d7a274f726c5684be1a3d0d1` — étape 1 : relevé et original gardé (contrat, noyau, service, gestionnaire, essais).
- `b173fe1631ee2f46841818ba0210e57aa0ae8cf0` — étape 2 : ligne de version (écran) et e2e.
- `d83f896453f78fa36ebf47e7987ea1b9e02fe99d` — guide 08 ; essais typés.
- `3177b6620ebbb6357172b73e84b24a967fdab780` — reprise après relecture indépendante.
- Ce commit — note de livraison.

## Choix de la session, à confirmer

1. (**Confirmé par le propriétaire le 2026-12-10, Q-doc-f-1.**) **Original rangé à côté de la version** (fichier + manifeste JSON), sans migration ni opération rejouée : il **reste sur le poste
   d'import** (ni envoyé au point d'équipe, ni dans le fichier de projet F1A). Conforme à D-289 (V1 poste seul) ; en équipe, les autres
   postes voient la version convertie sans original. Réversible : une colonne ou une pièce rejouée plus tard.
2. Borne du relevé = 16 Mio par fichier (borne de l'éditeur natif), 64 Mio décompressés, 5 000 parties, 4 s : au-delà, relevé
   impossible (le document est accepté et intact, D-SD-5).
3. Comparaison des **octets** des parties (pas du XML canonique) : une partie réécrite autrement mais équivalente est dite « modifiée »
   (prudent : jamais « identique » à tort). Écrit dans le guide.
4. Un nom de partie est montré (`word/header1.xml`) : ce n'est pas un contenu du document ; le texte, lui, ne l'est jamais.

## Passages demandés à la coordination

Tant qu'ils ne sont pas faits, les deux méthodes relèvent de la règle par défaut (écriture, portée espace) : `tests/unit/equipe-droits-*`
(totaux), `tests/integration/f3b-garde-inventaire.test.ts` et `tests/integration/recovery-fields-inventory.test.ts` peuvent les compter
comme écritures non classées (non joués ici : hors voisins de la consigne). Un lecteur des documents n'obtient pas encore le relevé.

1. `src/core/access/catalog.ts`, après `'documents.exportNative'` :
   `'documents.versionChanges': r('Voir ce qui a changé d’une version à l’autre (relevé partie par partie)', 'documents', item('documentId')),`
   `'documents.exportOriginal': r('Exporter le fichier d’origine d’une version convertie (à l’identique)', 'documents', item('documentId')),`
2. `src/core/access/domains.ts` : `documents:view` + `documents.exportOriginal`, `documents.versionChanges` (mêmes ajouts dans la liste
   figée de `tests/unit/equipe-droits-g1a-compilation.test.ts`).
3. `src/core/access/profiles.ts` : aucune (deux lectures).
4. `src/backend/modules/sync/recovery-fields.ts` : aucune (aucune écriture).
5. `tests/unit/equipe-droits-s2b-totaux.test.ts` : totaux recalculés après le point 1 (+2 méthodes, +2 lectures, +2 rubrique documents).
6. Après le point 1, ajouter à `tests/integration/mandat-doc-f.test.ts` (« accès limité ») le cas positif : un lecteur du type `document`
   obtient le relevé et l'original. (Écrit ici pour ne pas figer un refus qui deviendra faux.)
7. `docs/CONTRACTS.md` § 8 : ligne proposée ci-dessus.
8. `tests/unit/d228-exigence-composants.test.ts`, liste `GARDES_NON_TEMOINS` (précédent : `cr-modele-rendu`, CH-328) :
   `'tests/integration/mandat-doc-f.test.ts': 'garde par l’aide ; vrai témoin LibreOffice (original d’un .doc converti gardé et exporté), absent du flux de recette Windows (fichier .github non modifié) : à reclasser en témoin avec le flux',`
   Essai figé rouge jusque-là : « fichiers à garde LibreOffice = témoins … exactement » (1 essai).

## Phrases du guide pour la coordination

Aucune (seul le guide 08 est touché, par la tranche).

## Questions pour le propriétaire

- Q-doc-f-1 : l'original d'un `.doc`/`.xls`/`.ppt` doit-il aussi partir vers les autres postes de l'équipe et dans le fichier de projet ?
  **Tranché par le propriétaire le 2026-12-10 : on laisse comme ça** — l'original reste sur le poste d'import (choix 1 confirmé).
- Q-doc-f-2 (constat) : un vrai document Word, dont les runs portent souvent `w:lang`, peut être presque entièrement verrouillé dans
  l'éditeur natif. **Tranché par le propriétaire le 2026-12-10 : une tranche de correction est lancée** (fil à part, par la coordination) ;
  aucun changement fait dans doc-f.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué ; les `.doc` sont écrits par LibreOffice ; `.xls`/`.ppt` non essayés à part.
- Original relu après conversion hors des racines (voir relecture). (Empreinte : ancrée en base depuis la relance 1.)
- `tests/unit/` entier : trois essais figés rouges tant que les passages 1, 2, 5 et 8 ne sont pas faits.
- L'e2e `mandat-doc-f.spec.ts` fabrique ses `.doc` avec `soffice` (Linux, chemin du conteneur) ; sans LibreOffice il échoue (pas de garde `hasSoffice()`, pour ne pas l'inscrire d'office au plan LibreOffice de la recette Windows, `scripts/windows/parcours-libreoffice-plan.mjs`). À classer par la coordination.
- Le relevé ne compare que deux versions **consécutives** (N et N-1) ; deux versions quelconques : V8-doc-h2.

## Relance 1 (moment C de la coordination, « prête avec corrections »), depuis `4f24ce18`

Corrections demandées et faites :

1. **Droits** (extension d'attribution donnée par la coordination, pour ces deux méthodes seulement) : `src/core/access/catalog.ts`
   (après `documents.exportNative` : `documents.versionChanges` et `documents.exportOriginal`, lectures sur `item('documentId')`),
   `src/core/access/domains.ts` (`documents:view`, ordre alphabétique), liste figée de `tests/unit/equipe-droits-g1a-compilation.test.ts`,
   classement de `mandat-doc-f.test.ts` dans `GARDES_NON_TEMOINS` de `tests/unit/d228-exigence-composants.test.ts`. La liste `default` de
   `equipe-droits-g0-contrat` est revenue vide d'elle-même (aucune méthode sans précision) : fichier non modifié.
   **Deltas pour `equipe-droits-s2b-totaux`** (non recalculé, à la coordination) : `read` 205 → **207** (+2) ; capacités +2 ; rubrique
   documents +2. Seul l'essai « nombre de capacités par place » y reste rouge (1 essai) ; « à confirmer » est vert.
   Les passages 1, 2 et 8 de la section « Passages demandés » sont donc faits ; restent 5 (totaux) et 7 (`CONTRACTS.md`).
2. **Accès** (`mandat-doc-f.test.ts`, cas neuf) : Léa, lectrice du seul document (portée `object`), obtient relevé et original (export
   écrit) ; Tom, lecteur d'un **autre** document du même projet, est refusé (`FORBIDDEN`, rien d'écrit) et lit bien le sien.
3. **Intégrité ancrée en base, sans migration** : l'ancre `{versionId, fileName, size, sha256}` est portée dans les données de
   l'événement `documents.imported` (V1) ou `documents.version_imported` (version importée), dans la même transaction ; l'historique est en
   ajout seul (déclencheur `events_no_delete`). `keptOriginal` lit l'ancre (`originalAnchor`), puis le fichier `original.<ext>` à la
   taille ancrée ; l'export compare les octets relus à l'empreinte ancrée. **Le manifeste JSON est supprimé** : plus rien sur le disque
   ne décide qu'un original existe. Essai neuf : fichier gardé remplacé par d'autres octets de même taille → export refusé
   (`WORKSPACE_INVALID`), rien d'écrit ; taille changée → plus montré ; original et manifeste posés à la main pour une version sans ancre →
   jamais montré, export `NOT_FOUND`.
4. **Codes d'erreur** : destination dans l'espace → `VALIDATION` ; fichier existant sans confirmation → `CONFLICT` (au lieu de
   `toBeTruthy`).
5. **e2e** : garde explicite `hasSoffice()` selon la convention D-228 (`annoterLibreOffice(exigerLibreOffice(…))`, un seul `return`),
   `test.skip(!hasSoffice(), motif)` : sans LibreOffice, le parcours est sauté avec son motif ; sous l'exigence de la recette Windows, il
   échoue. Le parcours entre donc dans `fichiersLibreOffice` (plan de la seconde passe Windows) ; `recette-windows-flux` et `d228` verts.
   Branche « sans LibreOffice » non jouée ici (LibreOffice présent dans le conteneur).
6. **Limites ajoutées** :
   - le répertoire central du ZIP est entièrement analysé par `ZipReader.open` **avant** le contrôle du plafond de 5 000 parties
     (au plus 65 535 entrées, nombre borné par le format sans ZIP64, et le fichier par 16 Mio) ;
   - l'échéance de 4 s n'est relevée qu'**entre** deux parties : le hachage d'une partie (64 Mio au plus au total) et la relecture des deux
     versions par `versionFile` (16 Mio chacune au plus) sont hors échéance, bornés par la taille.

Fichiers touchés par la relance : `src/backend/modules/documents/service.ts` (`keepOriginal`, `originalAnchor` neuve, `keptOriginal`,
`originalPaths`, `importFile` et `importVersion` : données de l'événement ; interface `OriginalAnchor`), `src/core/access/catalog.ts`,
`src/core/access/domains.ts`, `tests/unit/equipe-droits-g1a-compilation.test.ts`, `tests/unit/d228-exigence-composants.test.ts`,
`tests/integration/mandat-doc-f.test.ts`, `tests/e2e/mandat-doc-f.spec.ts`, cette note.

| Commande (relance 1) | Résultat |
|---|---|
| `mandat-doc-f` unitaire + intégration | **27 réussis** sur 27 (16 + 11) |
| Voisins intégration `documents*`, `mandat-doc-*`, `formats*` (48 fichiers) | **523 réussis, 1 ignoré** |
| Voisins unitaires `documents*`, `mandat-doc-*`, `formats*`, `equipe-droits-g0*`, `equipe-droits-g1a*`, `d228*` (48 fichiers) puis `d228` + `recette-windows-flux` après la garde e2e | 951 réussis, 1 en échec (`d228`, garde e2e, corrigée) ; puis **91 réussis** sur 91 |
| `equipe-droits-s2b-totaux` | 1 en échec attendu (`read` 207 au lieu de 205 : totaux à l'intégration) |
| Voisins unit-web (14 fichiers) | **502 réussis** |
| `npm run typecheck`, `lint:boundaries`, `lint:overlaps` | sans erreur ; conformes ; aucun chevauchement |
| e2e `mandat-doc-f`, `mandat-doc-i`, `documents-natif-pv`, `mandat-doc-c` (application reconstruite) | **5 réussis** sur 5 |

Mutations de la relance (une à la fois, restaurées) : M10 taille ancrée ignorée → 1 rouge ; M11 ancre non portée par l'événement de la
V1 → 4 ; M12 droit du relevé retiré du catalogue → 1 ; M8b empreinte non relue à l'export (rejouée) → 2 ; M6b original de la V1 non
gardé (rejouée) → 4.
