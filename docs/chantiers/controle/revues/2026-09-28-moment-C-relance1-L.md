# Revue indépendante — chantier L (Formats), relance 1

- Date : 2026-09-28. Relecteur indépendant, en lecture seule. Aucun fichier du dépôt modifié, aucun commit, aucun push.
- Branche relue : `origin/claude/chantier-l-formats`, tête `9f2b0c1`, 8 commits depuis la base `8b98a64` (`origin/claude/cool-curie-c6snmd`).
- Méthode :
  - diff `8b98a64...9f2b0c1` (22 fichiers) ;
  - lecture du code ;
  - worktree temporaire, supprimé à la fin ;
  - tests ciblés, sondes vitest temporaires et mutations locales, tous retirés avant suppression du worktree ;
  - comparaison avec la base par retour temporaire des fichiers de la base dans le worktree.
- LibreOffice 24.2 (cœur seul, **sans Writer**) est présent sur la machine. Ses fichiers ont servi de référence de format. Aucun document ODT n'a pu être ouvert dans LibreOffice.

## Verdict

**Aucun chevauchement trouvé.**
- Tous les fichiers modifiés sont attribués à L.
- Aucun second moteur ZIP ou XML n'est ajouté.
- Aucune seconde résolution « document → projet » n'existe dans K, M ou N.
- Le contrôle automatique ne relève aucun bloquant nouveau.

En revanche, la revue relève **un défaut bloquant de fond** : R1-L-1, une régression démontrée sur le format réel des bibliothèques Basic de LibreOffice. La relance est à compléter avant d'intégrer ou de publier « contenu actif ODF complet ».

## Bloquant

### R1-L-1 — Les fichiers Basic tels que LibreOffice les écrit deviennent des « parties illisibles »

**Effet.**
- Un index de bibliothèque vide devient du contenu actif.
- L'import avec retrait des métadonnées est refusé, même après confirmation du contenu actif.

**Où.**
- `src/core/documents/active-content.ts:121-129` : toute partie `.xml` que `xml.ts` n'analyse pas produit « Partie illisible (…) », compté comme contenu actif.
- `src/backend/modules/documents/package.ts` :
  - l.96-107 (`unreadableParts`, sur toute partie `.xml`) ;
  - l.113-116 (`identifyingOf`) ;
  - l.123-131 (`anonymizedCopy` refuse).
- `tests/fixtures/formats/corpus.ts:47-49` : les fichiers Basic du corpus n'ont **pas** la déclaration de type qu'écrit LibreOffice.
- Le test « index de bibliothèques vides ignorés » (`tests/unit/formats-odf.test.ts`) passe ces parties **sans texte** : il ne peut pas voir le problème.

**Preuves.**
- [fait] Les 188 fichiers `*.xlc`, `*.xlb` et `*.xba` livrés avec LibreOffice 24.2 (`/usr/lib/libreoffice/share/basic/**`) commencent tous par une déclaration de type, par exemple :
  - `share/basic/script.xlc` : `<!DOCTYPE library:libraries PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "libraries.dtd">` ;
  - `share/basic/Tools/Debug.xba` : `<!DOCTYPE script:module …>`.
- [fait] Un profil utilisateur créé par `soffice` 24.2 contient les mêmes en-têtes.
- [hypothèse forte] Les parties `Basic/script-lc.xml`, `Basic/<bibliothèque>/script-lb.xml` et `Basic/<bibliothèque>/<module>.xml` d'un document sont écrites par le même code (xmlscript). Non vérifié sur un `.odt` produit par Writer, qui n'est pas installé.
- [fait] Sonde par l'API (`documents.inspectFile`, puis `documents.importTemplate`) sur un ODT dont les parties Basic reprennent ces fichiers :

| Cas | Base `8b98a64` | Branche L `9f2b0c1` |
|---|---|---|
| ODT à macros : contenu actif | « Macros (Basic/Standard/Module1.xml) » | la même, plus 3 « Partie illisible (Basic/… : Déclaration de type de document non prise en charge) » |
| ODT à macros : `identifying` | vide | 3 « Partie illisible : Basic/… » |
| ODT à macros, `acceptActiveContent: true` | importé | refus VALIDATION « Retrait des métadonnées identifiantes impossible : la partie Basic/script-lc.xml est illisible… » |
| ODT à macros, `acceptActiveContent` + `metadata: 'keep'` | importé | importé (seule voie) |
| ODT à macros, bibliothèque générique + `acceptActiveContent` | importé | refus : impossible, car la bibliothèque impose le retrait |
| Index seul (bibliothèque Standard vide) | importé sans remarque | contenu actif « Partie illisible » (confirmation exigée), puis même refus |

- Contradiction interne : `ODF_LIBRARY_INDEX` (`active-content.ts:60-61`) déclare les index « présents même vides : pas du code ».
- [fait, par sonde] Même effet pour une partie XML vide (0 octet), par exemple `Configurations2/accelerator/current.xml` → « Aucun élément racine ». [hypothèse] Cette partie vide existe dans des fichiers d'OpenOffice 3.x.
- La limite écrite dans la fiche (`docs/chantiers/L-formats.md:324`) présente ce refus comme « prudent » et réservé aux parties anormales. Or il touche des fichiers LibreOffice ordinaires sans apporter de sécurité : une déclaration `PUBLIC` sans sous-ensemble interne n'est résolue ni par `xml.ts`, ni par LibreOffice.

**Correction suggérée.**
- (a) Tolérer, sans la refuser, une déclaration de type sans sous-ensemble interne. Deux voies :
  - une option additive de `parseXml` (TECH.xml, responsable L ; rejouer `imports.test.ts` et `xlsx-sheet.test.ts`) ;
  - ou exclure du contrôle « illisible » `Basic/**` et `Dialogs/**` (déjà signalés par leur nom quand il y a des modules) ainsi que les parties vides.
- (b) Limiter le refus du retrait aux parties qui peuvent porter des métadonnées. Pour les autres, un simple avertissement.
- (c) Corpus : fichiers Basic avec les en-têtes réels de LibreOffice ; test d'import par l'API (ODT à macros accepté, puis importé avec retrait).

## À corriger

### R1-L-2 — Détection ODF : « toute adresse externe hors lien cliquable signalée » est inexact

L'affirmation vient de la fiche, l.300.

**Constats [fait].** Sondes sur `findOdfActiveContent` ; les cas 1, 2 et 3 sont aussi vérifiés par `odtAdapter.inspect` sur un vrai paquet. Chaque cas ci-dessous produit une **liste vide** :
1. `draw:image xlink:href="Pictures/../../secret.png"` et `"./../secret.png"`. Ces adresses sortent du paquet comme `../secret.png`, que le code signale. `internalHref` (`active-content.ts:102`) ne résout pas les segments `..`. [hypothèse, Windows] Même chose pour `..\secret.png`.
2. Objet OLE en ligne : `<draw:object-ole><office:binary-data>…</office:binary-data></draw:object-ole>`. Seuls les objets munis d'un `xlink:href` sont signalés (`active-content.ts:164-169`), alors que l'équivalent DOCX (`word/embeddings/`) l'est. [hypothèse forte] Le schéma ODF 1.2 autorise `office:binary-data` dans `draw:object-ole`, et LibreOffice l'importe.
3. Adresses portées hors de `xlink:href`. Seuls `xlink:href` et `form:image-data` sont lus (`active-content.ts:151`, `:162-163`) :
   - `form:property form:property-name="ImageURL" office:string-value="https://…"` ;
   - `form:form form:datasource="file://…/base.odb"` ;
   - `xforms:instance src="https://…"`.

   [hypothèse] LibreOffice charge ces ressources à l'ouverture (formulaires chargés, instance XForms).

**Vérifié par ailleurs.** Tous les contrôles positifs sont signalés :
- cadre flottant ;
- adresse en entité hexadécimale `&#x68;` ;
- autre préfixe (`zz:`) ;
- espace de noms par défaut pour `script:event-listener` ;
- `svg:font-face-uri` externe ;
- bibliothèque Basic liée (`script-lc.xml`) ;
- script dans `Object 1/content.xml` ;
- barre d'outils menant à une macro.

Aucun cas signalé par l'ancienne détection ne l'est plus : la nouvelle est un sur-ensemble de l'ancienne.

**Correction suggérée.**
- Normaliser l'adresse avant le test « interne » : `\` → `/`, résolution de `.` et `..`, sortie du paquet = externe.
- Signaler `draw:object-ole` et `draw:object` sans `xlink:href` (données en ligne).
- Signaler dans `office:forms` :
  - toute valeur d'attribut ou `office:string-value` d'adresse externe ;
  - ou, plus simplement, tout formulaire lié à une source de données et toute instance XForms `src`.
- Un test par cas.
- Ne pas reporter « contenu actif ODF complet » (demande L-4) avant cette correction.

### R1-L-3 — Refus du retrait étendu à des parties DOCX valides, et messages trompeurs

**Où.** `package.ts:96-107` et `:123-131` (décodage UTF-8 seul) ; `package.ts:152-158` ; `src/renderer/features/documents/TemplatesPage.tsx:156-158`.

**Preuve de régression [fait, sonde par l'API].** DOCX avec une partie `customXml/item1.xml` en UTF-16 avec BOM. La norme OPC (ECMA-376 partie 2, règle M1.17) admet UTF-8 ou UTF-16.
- Base : `documents.importTemplate` par défaut → importé.
- Branche L : refus VALIDATION « … la partie customXml/item1.xml est illisible (Balise invalide (position 2)) … ».
- Avec `metadata: 'keep'` : importé.

**Messages [lu].**
- Le champ `identifying` du contrat `documents.inspectFile`, décrit comme les métadonnées identifiantes, contient désormais des pseudo-entrées « Partie illisible : … ».
- `packageRemarks` conseille « faites une copie qui les retire », alors que cette copie sera refusée.
- L'écran affiche « Seront retirées de la copie : Partie illisible : … ».
- Chez N (branche N, `src/core/extensions/plan.ts:172`), le plan annoncerait « métadonnées identifiantes retirées de la copie (Partie illisible : …) ».

**Correction suggérée.**
- Décoder l'UTF-16 (BOM) avant l'analyse.
- Donner aux parties illisibles un signal distinct (champ ou code de remarque dédié), documenté dans le contrat de L.
- Aligner les messages de l'inspection et de l'écran.
- Informer N.

## Mineurs

- **R1-L-4 — Contrôle des preuves : `it.fails` compte** (`tests/unit/formats-matrix.test.ts:42`, filtre `status === 'passed'`).
  - [fait] Dans le rapport JSON de Vitest, un `it.fails('… (formats:x:import)')` dont le corps échoue apparaît `passed`, donc il compterait comme preuve.
  - `skip`, `skipIf`, `runIf(false)`, `todo`, `describe.skip`, un test en échec et un titre de bloc sont bien refusés.
  - Correction : refuser les tests en mode `fails` (rapporteur dédié ou contrôle de la source) et ajouter le cas au test négatif.
- **R1-L-5 — L-2 adoptée mais non prouvée.**
  - [fait, mutation] Sans l'argument `stored` dans `src/backend/modules/documents/odt.ts:38`, `formats-bench`, `formats-odf` (unitaire et intégration) et `zip.test.ts` restent verts (4 fichiers, 58 tests). Les contrôles `method 0` (`formats-bench.test.ts:115`, `tests/integration/formats-odf.test.ts:77`) passent grâce à l'heuristique, le `mimetype` étant très court.
  - Correction : tester `writeEntries(…, stored)` avec une entrée compressible.
- **R1-L-6 — Macros lancées par un clic, non signalées.**
  - [fait, sondes] `text:execute-macro text:name="Standard.Module1.Main"` sans écouteur → liste vide.
  - `Configurations2/menubar/menubar.xml` avec `menu:id="vnd.sun.star.script:…"` → liste vide. La barre d'outils, qui utilise `xlink:href`, est bien signalée.
  - Correction : signaler `text:execute-macro` et toute valeur d'attribut `vnd.sun.star.script:` ou `macro:`.
- **R1-L-7 — [hypothèse] Versions d'espaces de noms** (`active-content.ts:63-75`, URN exactes).
  - [fait, sondes] Liste vide pour : un écouteur `script` en `…:script:1.2` sans `xlink:href` ; un `draw:object-ole` interne en `…:drawing:1.2` ; un `office:script` en `…:office:1.2`.
  - [hypothèse] LibreOffice ramène `urn:oasis:names:tc:*:xmlns:<x>:1.x` à la version 1.0.
  - Les adresses externes restent signalées par la règle générique.
  - À vérifier en recette ; sinon comparer le nom sans la version.
- **R1-L-8 — [hypothèse] Encodage déclaré ignoré.**
  - Les parties sont toujours décodées en UTF-8 (`odt.ts:66`, `package.ts:101`).
  - [fait, sonde] Une partie déclarée UTF-7 avec `+ADw-draw:image …` → liste vide.
  - Correction : tenir pour illisible tout encodage déclaré autre qu'UTF-8 ou UTF-16.
- **R1-L-9 — DOCX, défaut préexistant hors relance.** La détection travaille sur le texte brut (`active-content.ts:42-45`).
  - [fait, sondes] `TargetMode="&#69;xternal"` → liste vide ; `<r:Relationship …>` préfixé → liste vide. Le contrôle positif est signalé.
  - Ce n'est pas une régression, mais c'est l'inverse du principe « sur le XML analysé » retenu pour l'ODF.
- **R1-L-10** — Commentaire JSDoc orphelin, reste de `remarksOf` : `src/backend/modules/documents/docx.ts:119`.
- **R1-L-11 — Compte rendu.** La fiche annonce « 80 fichiers de tests » (l.294). La tête `9f2b0c1` en compte 81 dans le périmètre Vitest : 80 dans la base, plus `documents-access.test.ts`. Les autres chiffres du `verify` n'ont pas été rejoués par moi.
- **R1-L-12 — Statuts des questions.**
  - La fiche passe L-2 et L-3 à « traitée ». `QUESTIONS.md` (base) les dit « répondue ».
  - `docs/coordination/README.md:48` exige, pour « traitée », de citer un commit et une vérification. L-2 ne cite pas `e1eee20`, et son adoption n'est pas prouvée (R1-L-5).
- **R1-L-13 — `.mpp`** (`src/core/formats/inventory.ts:91`).
  - La ligne est scindée en deux : l'import des tâches va à « imports », l'aperçu et l'export « en XML de projet » restent au module Documents, dont l'import devient « sans objet ».
  - La note est recopiée sur les deux lignes.
  - L'attribution de l'export des données de projet est à confirmer (voir les demandes).
- **R1-L-14 — Observation, défaut préexistant.** Trois modèles de styles de LibreOffice 24.2 sont refusés avec le motif « parties content.xml absentes » : `share/template/common/styles/Default.ott`, `Modern.ott`, `Simple.ott`. Le refus est explicite mais le message est technique ; limite à documenter.

## Demandes au coordinateur

1. **L-4** (`en attente d'une réponse`, posée par `e1eee20`).
   - [proposition] Reporter dans `FORMATS.md` §3 et `STATUS.md` :
     - la réattribution des imports `.mpp`, `.odb`, `.accdb` et `.vcf` ;
     - la nouvelle légende des preuves.
   - **Ne pas** reporter « contenu actif ODF complet » tant que R1-L-1 et R1-L-2 ne sont pas corrigés.
2. **Intégration.** R1-L-1 est mêlé à d'autres points dans `1467919` et `e1eee20`, qui porte aussi CH-37, L-2, K-3 et l'inventaire. On ne peut pas l'isoler simplement. [proposition] Relance corrective courte (R1-L-1 à R1-L-3), puis intégration.
3. **Registre.**
   - CH-37 → résolu à l'intégration : vérifié, messages communs dans `package.ts` seulement, plus aucune copie.
   - `UC23.contenu-actif` : étendre la description à l'ODF.
   - `FMT.matrice` : contrôle des preuves renforcé, avec la limite `it.fails`.
4. **`QUESTIONS.md`** : accorder L-2 et L-3 avec la fiche (R1-L-12).
5. **Attribution** de l'export « XML de projet » et de l'aperçu `.mpp` (module Documents ou import UC-06), et de l'import d'un `.mpp` comme pièce jointe (R1-L-13).
6. **Contrat `identifying` élargi** (R1-L-3) : prévenir N, et K et M dont les branches portent le même code d'extensions (`plan.ts:172`).
7. **Recette LibreOffice.** Writer est absent de cette machine (seul le cœur 24.2 est installé). Sont donc à vérifier en recette les hypothèses de chargement : R1-L-2 points 1 à 3, R1-L-7, R1-L-8. [proposition] Installer Writer dans l'environnement de test, comme outil de recette et non comme dépendance du produit ; licence MPL-2.0 à évaluer.

## Vérifié sans constat

**Relance, point par point.**
1. Cas listés tous signalés, un test chacun, 15 cas :
   - `draw:floating-frame` ;
   - `style:background-image` ;
   - `draw:fill-image` ;
   - `form:image-data` ;
   - `office:script` ;
   - adresse écrite en entité ;
   - autre préfixe ;
   - `meta:template` traité en modèle attaché.

   Import refusé sans confirmation puis accepté : test d'intégration (`modele-attache.odt`).
2. Contrôle des preuves :
   - la constante `TAGS` est supprimée ;
   - la marque doit figurer dans le titre d'un test passé ;
   - les preuves sont limitées aux tests Vitest ;
   - un test négatif existe (limite : R1-L-4).
3. CH-37 : `packageRemarks` est utilisé par `docx.ts` et `odt.ts`.
4. Un `meta.xml` ou un `docProps/core.xml` avec déclaration de type : refus explicite, aucune copie, DOCX compris (portée trop large : R1-L-1 et R1-L-3).
5. K-3 : `resolveAccessTarget`.
   - Cohérent avec `resolveCallTarget` de K : `projectId: null` donne l'espace, et un projet inconnu est rejeté par K.
   - La priorité donnée au document est sûre : le service vérifie que la version appartient au document et que le document appartient au projet (`service.ts:1199`, `:1415-1420`, `:1482-1486`).
6. Inventaire réattribué ; matrice cohérente.
7. ADR-L-4 précisée et testée (`formats-odf.test.ts:82-85`) ; emplacement de `DocumentFormatAdapter` corrigé dans la fiche ; `mimetype` écrit avec `store`.

**Tests et contrôles.**
- Sur `9f2b0c1`, 13 fichiers et 175 tests verts :
  - unitaires : `active-content`, `documents`, `formats-bench`, `formats-matrix`, `formats-odf`, `zip` ;
  - intégration : `access`, `documents-access`, `documents`, `extension-active-content`, `extensions`, `formats-dotx`, `formats-odf`.
- `npm run typecheck` vert.
- `npm run lint:boundaries` : « conformes ».
- `npm run formats:matrice` sur `9f2b0c1` : `git status` vide, donc la matrice commitée est identique à la matrice produite.

**Chevauchements.**
- `node scripts/controle/check-overlaps.mjs --chantier L` :
  - 0 bloquant nouveau, 0 point à examiner ;
  - seul CH-37 figure, comme constat connu, résolu dans le code.
- En global, rien de nouveau ne concerne L.
- Tous les fichiers modifiés sont attribués à L ; aucun fichier de l'import ni de la coordination n'est touché.

**Aucune seconde implémentation.**
- ZIP : `util/zip.ts`.
- XML : `xml.ts`.
- Messages : `package.ts`.
- Aucune résolution « document → projet » dans K, M ou N.

**Fichiers réels : les 77 `.ott` de LibreOffice 24.2.**
- 64 sans constat, copie faite.
- 10 signalés « Macro liée à un événement (content.xml : office:new) » : ce sont les modèles d'assistant, qui appellent effectivement des macros. Détection correcte.
- 3 refusés (R1-L-14).
- Aucun faux « Partie illisible » : ces modèles n'ont pas de partie Basic.

**Module Documents et DOCX.** Aucune régression dans les tests existants. La seule régression de comportement est R1-L-3.

## Non vérifié

- `npm run verify` et les e2e, dont le changement de `tests/e2e/formats.spec.ts` : non lancés, conformément aux consignes. « 52 e2e passés » reste l'affirmation de L.
- Comportement réel de LibreOffice Writer (chargement des ressources, normalisation des espaces de noms) et de Word : recette.
- Un `.odt` à macros produit par Writer lui-même (hypothèse forte de R1-L-1).

---

Rapport de l’agent de revue indépendant (session de coordination, lecture seule), publié tel quel par la coordination
le 2026-09-28 ; décision de la coordination : `../revue-2026-09-28-moment-C-relance1-KLMN.md`.
