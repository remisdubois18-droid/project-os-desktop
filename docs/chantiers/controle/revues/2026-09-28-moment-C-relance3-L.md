# Revue indépendante — chantier L (Formats), relance 3

- Date : 2026-09-28. Relecteur indépendant (moment C ciblé, `docs/chantiers/controle/PROCEDURE.md`), en lecture seule
  sur le dépôt principal : aucun fichier du dépôt modifié, aucun commit, aucun push.
- Branche relue : `origin/claude/chantier-l-formats`.
  - Code relu à la tête `78c72b5` (relance 3). Diff propre à L : `d64ffdc..78c72b5` (14 fichiers).
  - **Tête finale revue : `702f4e2`** (compte rendu de L, arrivé pendant la revue). `git diff --name-only 78c72b5 702f4e2`
    ne contient que `docs/chantiers/L-formats.md` (compte rendu, `702f4e2`) et deux fichiers de la coordination issus
    de la fusion `e95eb5f` de `2295ec4` (`REGISTRE_RESPONSABILITES.md`, `LIVRAISONS.md`, identiques à `2295ec4`).
    Aucun fichier de code ni de test ne change.
  - Les deux fusions de la coordination faites par L (`e52fd7b` ← `55974b3`, `e95eb5f` ← `2295ec4`) sont
    automatiques : l'arbre de chaque commit de fusion est identique à `git merge-tree --write-tree` de ses parents
    (`7af3133`, `0cf1130`). Aucune adaptation cachée dans une fusion.
- Coordination : `origin/claude/cool-curie-c6snmd` = `2295ec4` pendant toute la revue ; elle est ancêtre de `702f4e2`.
- Méthode :
  - worktrees temporaires (tête de L ; copie pour les mutations ; tête R2 `7c0d97e` pour comparaison), supprimés à la
    fin (`git worktree remove --force`) ;
  - lecture du diff et du code ;
  - essais par l'API (`documents.inspectFile`, `documents.importTemplate`, `documents.exportTemplateFile`), fichier
    temporaire rendu à part : `essais-2026-09-28-relance3-L.test.ts.txt` (13 essais) ;
  - mutations : chaque correction de la relance 3 annulée, 11 fichiers de tests ciblés rejoués (186 tests) ;
  - fichiers réels de LibreOffice 24.2 (`share/basic`, `share/template`) comme référence.

## Verdict

**À corriger avant intégration.** Aucun bloquant, **aucun chevauchement**. Toutes les demandes de
LIV-20260928-1145-L sont faites et prouvées par des tests qui échouent sans la correction, sauf deux mineurs sans test
(rendu ODT en UTF-16, phrase de l'écran). Mais la correction de R2-L-1 a **ouvert une régression de détection
(R3-L-1)** : les parties exemptées le sont désormais aussi quand elles sont **lisibles**, quel que soit le format.

- **R2-L-1 : corrigé, démontré.** Sous-document ODF et glossaire DOCX illisibles : refus explicite, sans copie, par
  import privé comme par bibliothèque générique ; conservation explicite possible. Les 190 fichiers Basic réels de
  LibreOffice restent acceptés.
- **R3-L-1 (nouveau, à corriger)** : `canCarryMetadata` filtre aussi la **détection** (`identifyingOf`) et le
  **retrait** (`anonymizedCopy`). Une partie lisible nommée `Basic/…`, `Dialogs/…`, `Scripts/…`,
  `Configurations2/…` (casse ignorée) ou `META-INF/manifest.xml` n'est plus lue : dans un DOCX, ou dans un
  sous-document ODF nommé ainsi, un auteur y reste dans la copie, sans remarque. La tête R2 (`7c0d97e`, essai) le
  détectait et le retirait, comme l'assemblage (`2295ec4`, lu).
  - Portée pratique faible : Word et LibreOffice n'écrivent jamais ces noms pour ces parties ; il faut un fichier
    fabriqué ou atypique.
  - La règle publiée dans L-5 (« qui n'en portent jamais ») est inexacte hors des bibliothèques ODF.
  - Correction courte (deux filtres rétablis, exemption restreinte), voir plus bas.
- **Mineurs de R2** : R2-L-2, R2-L-3 (copie et rendu DOCX), R2-L-4 (remarque), R2-L-5, R2-L-6, R2-L-7 corrigés et
  protégés par un test. Restent sans test : le rendu ODT en UTF-16 (R3-L-4) et la phrase de l'écran (R3-L-5).
- **`CONNECTORS_FORMATS` : branché** ; `npm run formats:matrice` reproduit exactement `docs/formats/MATRICE.md`.
- **Export d'un modèle : destination dans l'espace refusée** (racine, sous-dossier, dossier à créer, lien symbolique),
  sans fichier ni temporaire créé ; `src/backend/util/paths.ts` non modifié (réutilisation du contrôle commun).
- **Chevauchements : aucun.** 35 fichiers modifiés par rapport à la coordination, tous attribués à L.
- **`npm run check` et `npm run verify` : verts** (voir « Commandes et résultats »).

## Bloquant

Aucun.

## À corriger

### R3-L-1 — Parties exemptées aussi lisibles : métadonnées ni détectées ni retirées (régression de la relance 3)

**Où** (`src/backend/modules/documents/package.ts`, couche commune au DOCX et à l'ODT).
- `:171` : `NO_METADATA_PARTS = /^(Basic|Dialogs|Scripts|Configurations2)\/|^META-INF\/manifest\.xml$/i`, appliqué à
  tout paquet, quel que soit son format, et sans tenir compte de la casse.
- `:173` : `canCarryMetadata` en découle.
- `:195` : `metadata` d'une partie illisible (demande R2-L-1, correct).
- **`:202` (`identifyingOf`) et `:226` (`anonymizedCopy`)** : nouveaux en relance 3. Le même filtre retire ces parties
  de la **détection** et du **retrait**, même quand elles sont lisibles. Avant, toute partie `.xml` était lue : tête R2 `7c0d97e`
  (essai) ; assemblage `2295ec4` (lu : `identifyingOf` et `anonymizedCopy` filtrent sur `/\.xml$/`).
- Le compte rendu de L l'écrit : ces parties « ne sont plus lues par le retrait » (`L-formats.md:406`). La demande
  R2-L-1 portait seulement sur la valeur `metadata` des parties **illisibles**.

**Preuve [démontré, essais B1 et B2 par l'API ; même essai sur les deux têtes].** Import par
`documents.importTemplate`, retrait par défaut (confirmation du contenu actif donnée pour l'ODT).

| Paquet et partie (lisible) | Tête R2 `7c0d97e` | Tête `702f4e2` (code de `78c72b5`) |
|---|---|---|
| DOCX dont les propriétés du paquet (`dc:creator` = « Camille Martin ») sont à `Basic/core.xml`, relation `core-properties` et type de contenu déclarés (OPC cohérent) | `identifying` = « Auteur : Camille Martin » ; retiré de la copie | `identifying` = `[]` ; import accepté, **aucune notice** ; **nom conservé dans la copie** |
| idem sous `Dialogs/`, `Scripts/`, `Configurations2/`, `basic/` (minuscules), et `meta-inf/manifest.xml` | détecté, retiré | non détecté, **conservé** |
| ODT avec un objet incorporé `./Scripts` : `Scripts/content.xml` (annotation `dc:creator`) et `Scripts/meta.xml` (auteur initial, auteur, imprimé par, propriété) | 5 métadonnées détectées et retirées | `identifying` = `[]` ; contenu actif « Macros (Scripts/content.xml, Scripts/meta.xml) » et « Objet incorporé » ; import confirmé : accepté, **aucune notice, nom conservé** |
| idem, objet `./basic` ou `./Configurations2` | détecté, retiré | non détecté, conservé (seul « Objet incorporé » est signalé) |

- Les mêmes parties **illisibles** ont `metadata: false` et ne bloquent pas, sur les deux têtes : ce n'est pas nouveau
  pour elles.
- L'écran d'import dit alors « Aucune métadonnée identifiante détectée. » (`TemplatesPage.tsx:165`, lu).
- [probable] Word lit les propriétés du paquet là où la relation `core-properties` les désigne : dans l'OPC, le nom
  `docProps/core.xml` n'est qu'un usage. Même sans cela, le nom reste dans le fichier partagé.
- [hypothèse, Writer absent] LibreOffice charge un objet incorporé depuis le dossier nommé par `xlink:href`, quel que
  soit ce nom.
- Casse [démontré, essai B3] : `SCRIPTS/x.xml` illisible reçoit `metadata: false`. Or la détection des macros ne
  retient que `Basic/`, `Scripts/`, `Dialogs/` avec la casse exacte (`active-content.ts:196`), comme LibreOffice
  (stockage sensible à la casse, [hypothèse]). Les deux règles de L se contredisent.

**Portée.**
- Faible en pratique : Word et LibreOffice n'écrivent jamais ces noms pour ces parties. Il faut un fichier fabriqué,
  ou produit par un outil atypique. C'est le même niveau de probabilité que R2-L-1.
- Mais c'est une **régression** par rapport à la relance 2 et à l'assemblage. La règle publiée (L-5 : « toute partie
  `.xml` sauf `Basic/**`, …, qui n'en portent jamais ») est inexacte pour un DOCX et pour les sous-documents ODF.
- Même effet [lu, même `anonymizedCopy`] pour la bibliothèque générique et pour `documents.exportTemplateFile` avec
  anonymisation (création d'une extension).

**Correction suggérée (courte).**
1. `identifyingOf` et `anonymizedCopy` : relire **toute** partie `.xml` lisible, comme en relance 2.
   - [démontré] Appliquée seule (mutations M12 et M13, puis les deux ensemble), elle laisse verts les 11 fichiers et
     186 tests ciblés, puis 13 fichiers et 199 tests (tests d'extensions et essais compris).
   - Elle referme B1 et B2 (auteur détecté et retiré).
   - Elle ne produit aucun faux constat sur les 190 bibliothèques Basic réelles de LibreOffice (`identifying` limité
     aux 4 métadonnées de `meta.xml`, 0 partie illisible).
2. Garder l'exemption **seulement pour la valeur `metadata` d'une partie illisible**, et la restreindre :
   - au paquet ODF (adaptateur ODT ; aucune exemption pour un DOCX) ;
   - avec la casse exacte ;
   - sans exempter les flux fixes d'un sous-document (`<dossier>/content.xml`, `styles.xml`, `meta.xml`,
     `settings.xml`), qui ne sont jamais des fichiers de bibliothèque.
3. Tests : DOCX `Basic/core.xml` lisible → retiré ; ODT, objet `./Scripts` → retiré ; `SCRIPTS/x.xml` illisible →
   bloquant (ou règle de casse documentée).
4. Corriger le texte de L-5, le commentaire de `package.ts:166-170` et, si utile, celui de `UnreadablePart`
   (`src/core/contracts/api/documents.ts:112-116`).

[proposition] Si la coordination préfère intégrer tout de suite : inscrire R3-L-1 comme écart (détection affaiblie pour
des noms de parties atypiques) et ne pas écrire « retrait des métadonnées garanti ».

## Mineurs

- **R3-L-2 — [démontré, préexistant] Parties XML sans extension `.xml` : ni lues, ni signalées.**
  - Essai B4 : DOCX dont les propriétés du paquet sont à `docProps/core.dat` (type de contenu
    `core-properties+xml` déclaré par `Override`, relation cohérente). Résultat : `identifying` = `[]`, import accepté,
    nom conservé. Illisible : ni `unreadable`, ni contenu actif.
  - Essai B6 : `manifest.rdf` illisible dans un ODT (métadonnées RDF lues par LibreOffice, [hypothèse]) : rien n'est
    signalé.
  - [lu] Même filtre `/\.xml$/` sur la tête R2 et sur l'assemblage : pas une régression.
  - [probable] Word lit une partie d'après son type de contenu, pas d'après son extension.
  - Suggestion : pour l'OOXML, repérer les parties XML par `[Content_Types].xml` (`Default` ou `Override` en `xml` ou
    `+xml`) ; pour l'ODF, par le type déclaré au manifeste (`text/xml`, `application/rdf+xml`). À défaut, noter la
    limite dans la matrice.
- **R3-L-3 — [démontré ; préexistant, lu] Métadonnées reconnues par leur préfixe, pas par leur espace de noms**
  (`src/core/documents/library.ts:108-123`, `:137` ; la relance 3 n'y touche pas).
  - Essai B5, DOCX : `<dcx:creator xmlns:dcx="http://purl.org/dc/elements/1.1/">` dans `docProps/core.xml` n'est pas
    détecté ; l'auteur reste dans la copie.
  - Essai B5, ODT : `meta.xml` avec le préfixe `m:` pour l'espace `meta`. Seul `dc:creator` est retiré. La notice
    annonce « Métadonnées identifiantes retirées de cette copie : Auteur : Dominique Durand », mais « Camille Martin »
    (`m:initial-creator`) reste dans `meta.xml`.
  - Word et LibreOffice écrivent les préfixes usuels ; risque limité aux autres producteurs.
  - La détection du contenu actif résout déjà les espaces de noms (`walkResolved`, `active-content.ts`) ; même
    principe applicable ici.
- **R3-L-4 — [démontré] R2-L-3 : rendu ODT en UTF-16 sans test.** Mutation M4b (`odt.ts:66`, `encodeLike` remplacé
  par un réencodage UTF-8) : 186 tests verts. Le rendu DOCX (M4) et la copie anonymisée (M3) sont, eux, protégés.
- **R3-L-5 — [démontré] R2-L-4 : phrase de l'écran sans test.** Mutation M6 (`blocking` forcé à `false`,
  `TemplatesPage.tsx:53`) : tous les tests verts. La remarque du service est protégée (M5 : un test échoue). L'e2e
  `documents.spec.ts:314-328` couvre seulement les phrases « Seront retirées » et « Seront conservées ».
  - [lu] La logique de l'écran est juste : avec une partie bloquante et le retrait demandé, « Retrait des métadonnées
    impossible… l'import avec retrait sera refusé » ; sans métadonnée lue, « Métadonnées non vérifiables ».

## Demandes de la relance 3 : suites

| Demande | Suite | Preuve |
|---|---|---|
| R2-L-1 `metadata: true` pour toute partie lue, sauf exemptions | **fait** pour les parties illisibles ; régression de la détection pour les parties lisibles exemptées (R3-L-1) | essais A1, A2 ; mutation M1 (règle de R2) : 3 tests échouent (sous-document ODF, glossaire DOCX, `customXml` UTF-7) ; M1b (aucune exemption) : 2 tests échouent (configuration, Basic) |
| Un test par cas (sous-document ODF, glossaire DOCX) | fait | `tests/unit/formats-odf.test.ts` (relance 3), deux tests |
| Tests de R1-L-1 verts | fait | 190 fichiers Basic réels : 0 partie illisible, import confirmé avec retrait (A5) ; 78 modèles de `share/template` : 0 partie illisible, 0 bloquante (A6) |
| Test `customXml` UTF-7 revu | fait | `tests/integration/formats-odf.test.ts:219-240` : refus VALIDATION puis conservation explicite |
| Texte de L-5 corrigé | fait, mais inexact (R3-L-1) | `L-formats.md:192` |
| R2-L-2 usage de `ODF_WRITE.stored` | fait | `tests/unit/formats-odf-write.test.ts` (espion) ; M2 : le test échoue |
| R2-L-3 réencodage UTF-16 | fait pour la copie et le rendu DOCX ; rendu ODT sans test (R3-L-4) | M3, M4 : un test échoue chacune ; M4b : aucun |
| R2-L-4 remarques contradictoires | fait | essai A3 : une seule consigne (« leur retrait est impossible tant que docProps/core.xml reste illisible ») ; M5 : un test échoue ; écran sans test (R3-L-5) |
| R2-L-5 `mimetype` avec fin de ligne | fait | essai A4 (adaptateur ODT) : `\n`, ` \r\n`, tabulation en tête : type exact produit ; `mimetype` stocké (méthode 0) ; M7 : un test échoue |
| R2-L-6 bibliothèque liée | fait | M8 : un test échoue |
| R2-L-7 déclaration de type | fait (option seule, défaut inchangé) | M9 : un test échoue ; aucun appelant de `externalDoctype` hors de L, sur L, K, M, N |
| `CONNECTORS_FORMATS` branché, matrice régénérée | fait | M10 : 2 tests échouent ; plus aucune ligne « non déclaré » ; matrice reproduite à l'identique |
| `exportTemplateFile` hors de l'espace | fait | essai B7 ; M11 : le test échoue ; `paths.ts` inchangé |

## Vérifié sans constat

**R2-L-1, rejeu des essais de la revue R2 [fait].**
- ODT, `Object 1/content.xml` :
  - lisible : détecté et retiré ;
  - illisible : `metadata: true`, remarque « leur retrait sera refusé » ; import confirmé par défaut **refusé**
    (VALIDATION, « la partie Object 1/content.xml est illisible… Aucune copie n'a été faite ») ; bibliothèque
    générique : refusée ; conservation explicite : acceptée.
- DOCX, `word/glossary/document.xml` :
  - lisible : l'auteur de révision est détecté et retiré ;
  - illisible : `metadata: true` ; import par défaut et bibliothèque générique **refusés**.
- R2-L-4 (A3) : `core.xml` illisible et `app.xml` lisible. La remarque `identifying_metadata` dit « leur retrait est
  impossible tant que docProps/core.xml reste illisible » ; import par défaut refusé, conservation acceptée. Sans
  autre métadonnée, seule la remarque `unreadable_part` subsiste : plus de contradiction.

**Bibliothèques Basic réelles de LibreOffice [fait].**
- ODT avec module `.xba`, index `.xlb`, dialogue `.xdl` réels :
  - aucune partie illisible ;
  - sans confirmation : refusé (contenu actif) ;
  - confirmé : importé avec retrait ; en bibliothèque générique : importé.
- Les 190 fichiers de `share/basic`, placés ensemble sous `Basic/` d'un même ODT (extensions renommées en `.xml`) :
  0 partie illisible, import confirmé avec retrait.

**Autres parties [fait].**
- `.rels` illisible (essai B6) : signalé comme contenu actif non vérifiable ; l'import exige la confirmation. Absent de
  `unreadable`, ce qui est cohérent : le retrait ne lit pas les relations.
- Nom d'entrée `Basic/../docProps/core.xml` (B6) : accepté par le lecteur ZIP et exempté. [hypothèse] Word refuse un
  nom de partie OPC contenant `..` ; non vérifié, voir « Non vérifié ».

**Export d'un modèle (B7) [fait].**
- Refusé (VALIDATION, « doit être situé(e) en dehors du dossier de l'espace ouvert ») pour : la racine de l'espace ;
  `files/` ; un dossier à créer dans l'espace ; un lien symbolique hors de l'espace qui pointe vers lui.
- Aucun fichier ni temporaire (`.project-os-tmp`) créé.
- Hors de l'espace : exporté avec retrait (4 métadonnées retirées).
- Sur la tête R2, les deux premières destinations étaient acceptées.
- [lu] `extensions.create` (coordination et N) exporte dans `mkdtemp(os.tmpdir())`, hors de l'espace, sauf si l'espace
  contient le dossier temporaire du système ; même règle que `studio.exportPack` (R3-K-2).

**Connecteurs et matrice [fait].**
- `declarations.ts` importe `CONNECTORS_FORMATS` (`src/core/connectors/formats.ts`, fichier de M, **non modifié**).
- Matrice : CSV et XLSX des connecteurs couverts F2 (import et export), export `.ics` couvert F2, import `.ics` « à
  faire ». Le test de la matrice exige qu'aucune ligne ne reste « non déclaré ».
- e2e `formats.spec.ts` mis à jour (10 lignes couvertes ; 5 en « Tableur »).
- Accord avec `docs/conception/FORMATS.md` (coordination), qui dit déjà « couvert F2 » pour les connecteurs [lu].

**CH-37 [fait].** Les messages « Contenu actif : », « Métadonnées identifiantes présentes » et « image(s) dans le
modèle » ne figurent que dans `package.ts:247-267`. Toujours corrigé.

**Chevauchements [fait].**
- Les 35 fichiers de `git diff --name-only origin/claude/cool-curie-c6snmd...702f4e2` sont tous dans « Fichiers
  attribués » de la fiche de L :
  - `docs/chantiers/L-formats.md`, `docs/formats/**` ;
  - `src/backend/modules/documents/**` (dont `service.ts`, `package.ts`, `odt.ts`) ;
  - `src/core/contracts/api/documents.ts` ;
  - `src/core/documents/**` (dont `xml.ts`, TECH.xml, responsable L) ;
  - `src/core/formats/**`, `src/renderer/features/documents/**` ;
  - `tests/e2e/formats.spec.ts`, `tests/fixtures/formats/**` ;
  - `tests/integration/documents-access.test.ts`, `tests/integration/formats-odf.test.ts` ;
  - `tests/unit/active-content.test.ts`, `tests/unit/formats-*.test.ts` (dont le nouveau `formats-odf-write.test.ts`).
- `git diff 2295ec4 702f4e2` est **vide** pour :
  - `src/backend/util/**` (dont `paths.ts`, `zip.ts`) ;
  - `src/core/connectors/**`, `src/core/imports/**`, `src/core/backup/**` ;
  - `src/backend/modules/extensions/**` ;
  - `docs/coordination/**`, `docs/chantiers/controle/**`.
- `tests/fixtures/documents/**` (partagé) : non modifié.
- Aucun fichier en commun avec les modifications non intégrées de K (`d5b96ea`), M (`55f52b6`) et N (`5a44bba`) ;
  `git merge-tree` de `702f4e2` avec chacune : sans conflit.
- Réutilisation légitime, pas de seconde implémentation :
  - `refuseInsideDirectory` (ligne `TECH.chemin-dans-dossier`, COORD) est appelé, pas recopié ;
  - aucun autre contrôle de chemin dans `src/backend/modules/documents`.
- `xml.ts` (R2-L-7) : l'option `externalDoctype` n'est utilisée que par L ; le défaut est inchangé ;
  `imports.test.ts` et `xlsx-sheet.test.ts` sont verts (dans les 186 tests ciblés et dans `check`).

**Dépendances.** `package.json` et `package-lock.json` inchangés ; aucun appel réseau, serveur ou IA ajouté.

## Commandes et résultats

| Commande (worktree temporaire) | Résultat |
|---|---|
| `npm run check`, tête `78c72b5` | sortie 0 ; typecheck vert ; frontières « conformes » ; chevauchements (statique) « aucun chevauchement trouvé » ; **93 fichiers (92 réussis, 1 ignoré), 1 007 tests réussis, 4 ignorés** |
| `npm run verify`, tête `78c72b5`, en root (xvfb-run, `--no-sandbox`) | sortie 0 ; mêmes chiffres Vitest ; **55 e2e réussis** (4,1 min) |
| `npm run verify`, tête finale `702f4e2` (= fusion à blanc avec `2295ec4`) | sortie 0 ; frontières « conformes » ; chevauchements (statique) « aucun chevauchement trouvé » ; **93 fichiers (92 réussis, 1 ignoré), 1 007 tests réussis, 4 ignorés ; 55 e2e réussis** (4,6 min). Chiffres identiques au compte rendu de L |
| `npm run formats:matrice`, `702f4e2` | sortie 0 (10 tests) ; fichier réécrit ; `git status` vide ; MD5 `3ab47e6e8d240709e96c151420e31b0c` avant et après |
| `node scripts/controle/check-overlaps.mjs --chantier L`, `78c72b5` (registre de `55974b3`) puis `702f4e2` (registre de `2295ec4`) | sortie 0 ; 0 bloquant ; 3 à examiner : CH-37 (confirmé corrigé, voir plus haut) et deux `FICHIER_HORS_ATTRIBUTION` des lignes « prévu » de la mission 2 (`src/core/presentations/**`, `src/core/spreadsheets/**`), déjà signalés en R2, sans fichier existant ; **« aucun chevauchement trouvé »** |
| idem sans `--chantier`, `702f4e2` | sortie 0 ; 5 à examiner (les 3 ci-dessus, `SYNC_PROTOCOL` de K, CH-35 N/K : aucun ne touche L) ; 13 informations (assemblage, CH connus) ; « aucun chevauchement trouvé » |
| `git merge-tree --write-tree origin/claude/cool-curie-c6snmd 702f4e2` | sortie 0, arbre `d2e9676` = arbre de `702f4e2` (la coordination `2295ec4` est ancêtre de L) ; sans conflit |
| Contrôle des fusions de L (`e52fd7b`, `e95eb5f`) | arbres identiques à `git merge-tree` de leurs parents : fusions automatiques |
| Essais de la revue (`essais-2026-09-28-relance3-L.test.ts.txt`) | 13 essais exécutés sur le code de `78c72b5` (13 réussis) ; B1, B2, B3, B7 rejoués sur `7c0d97e` pour comparaison |
| Mutations (`revue-r3-L-mutations.py`), 11 fichiers ciblés, référence 186 tests verts | détectées : M1, M1b, M2, M3, M4, M5, M7, M8, M9, M10, M11 ; **non détectées : M4b (R3-L-4), M6 (R3-L-5)** ; M12, M13, M14 (informatives, retour au comportement R2 ou casse exacte) : 186 verts |
| Correction proposée pour R3-L-1 (M12 et M13 ensemble) + essais | 13 fichiers, **199 tests verts** ; B1 et B2 refermés ; aucun faux constat sur les bibliothèques Basic réelles |

## Non vérifié

- **LibreOffice Writer et Word réels** (Writer non installé, pas de Word). À vérifier en recette :
  - l'ouverture d'un objet incorporé dont le dossier s'appelle `Scripts`, `basic` ou `Configurations2` (R3-L-1) ;
  - la lecture des propriétés d'un DOCX à `Basic/core.xml` ou `docProps/core.dat` (R3-L-1, R3-L-2) ;
  - le traitement d'un nom d'entrée ZIP contenant `..` ;
  - les métadonnées RDF (`manifest.rdf`).
- La casse des noms de parties dans LibreOffice (hypothèse : sensible à la casse).
- `npm run verify` sous Windows.
- La branche N après intégration de L : seule la fusion textuelle a été contrôlée (sans conflit), pas les tests.

## Demandes au coordinateur

1. **Relance courte de L** pour R3-L-1 : correction en 4 points (voir plus haut), de l'ordre de quelques lignes et de
   trois tests. Mineurs raisonnables à joindre : R3-L-4, R3-L-5. R3-L-2 et R3-L-3 sont préexistants : les
   joindre si la relance le permet, sinon les inscrire comme limites de la matrice ou comme écarts.
   - [proposition] Intégration immédiate possible si la coordination l'accepte : aucun bloquant, aucun chevauchement,
     verify vert. Il faudrait alors inscrire R3-L-1 comme écart (régression de détection pour des noms de parties
     atypiques), et ne pas publier la règle L-5 dans sa forme actuelle.
2. **L-5** (`en attente d'une réponse` dans la fiche de L, absente de `QUESTIONS.md`) :
   - la transcrire avec la règle corrigée par R3-L-1 ;
   - prévenir N (et K, M) du champ `unreadable` et du code `unreadable_part`.
   - L-2 : `traitée` dans la fiche (preuve d'usage `formats-odf-write.test.ts`, mutation M2 détectée) ;
     `QUESTIONS.md:248` indique encore « répondue ».
3. **À l'intégration de L** (registre) :
   - CH-37 → « résolu » (constaté corrigé) ;
   - `TECH.xml` : option `externalDoctype` bornée (une déclaration, avant la racine) ;
   - `FMT.matrice` : connecteurs branchés, plus aucune ligne « non déclaré » ; report de la matrice dans
     `docs/conception/FORMATS.md` et `STATUS.md` (réponse L-4) ;
   - `UC23.contenu-actif` : bibliothèques liées signalées.
4. **Mission 2** : les deux `FICHIER_HORS_ATTRIBUTION` (`src/core/presentations/**`, `src/core/spreadsheets/**`)
   restent à ajouter à la fiche de L avant son lancement.
5. **Recette LibreOffice** : l'installation de Writer comme outil de recette (proposée en R2) lèverait les hypothèses
   de R3-L-1, R3-L-2 et R2-L-6.

---

Faits vérifiés : [démontré] ou [fait] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse] ou [probable].
Propositions : [proposition]. Journaux de la revue : `scratchpad/gen/revue-r3-L-*`.
