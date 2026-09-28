# Revue indépendante — chantier L (Formats), relance 2

- Date : 2026-09-28. Relecteur indépendant (moment C, `docs/chantiers/controle/PROCEDURE.md`), en lecture seule sur le
  dépôt principal : aucun fichier du dépôt modifié, aucun commit, aucun push.
- Branche relue : `origin/claude/chantier-l-formats`, tête `7c0d97e`. Diff de la relance 2 : `9f2b0c1..7c0d97e` ;
  diff d'intégration : `origin/claude/cool-curie-c6snmd...7c0d97e` (34 fichiers).
- Coordination : `21af024` au début de la revue, puis `d705e04` (intégration de M, 11:04Z) et `fa2a2db` (moment A des
  missions 2) pendant la revue. Les deux fusions à blanc (`d705e04` et `fa2a2db`) ont été faites.
- Précision sur le contexte reçu [fait] : `66b091c` fusionne `336c731`, pas `21af024`. `21af024` n'est pas un ancêtre
  de L. Les deux commits manquants (`58eb7e5`, `21af024`) ne touchent que `src/backend/util/paths.ts`, ses tests et des
  revues ; aucun fichier de L.
- Méthode :
  - worktree de la tête de L et worktree de fusion, tous deux temporaires et supprimés à la fin (`git worktree remove --force`) ;
  - lecture du code ;
  - essais par l'API (`tests/integration`, fichier temporaire) ;
  - mutations locales : chaque correction est annulée, puis 9 fichiers de tests ciblés sont rejoués (119 tests) ;
  - fichiers réels de LibreOffice 24.2 (cœur seul, sans Writer) comme référence.
- Les essais sont rendus à part, `essais-2026-09-28-relance2-L.test.ts.txt`, à publier à côté de ce rapport si la
  coordination le souhaite.

## Verdict

**À corriger avant intégration.** Il n'y a aucun bloquant et aucun chevauchement. Reste **un point à corriger (R2-L-1)**
et quelques mineurs.

- **R1-L-1 (bloquant) : corrigé, démontré.**
  - Les 190 fichiers Basic de LibreOffice 24.2 sont lus avec l'option et refusés sans elle.
  - Un ODT fait de fichiers réels (module `.xba`, index `.xlb`, dialogue `.xdl`) est importé après confirmation, avec
    retrait des métadonnées, et aussi en bibliothèque générique.
  - Un index seul est importé par défaut.
  - Les tests échouent si l'on annule la correction.
- **R1-L-2 : corrigé.** Tous les cas de la revue R1 sont signalés, un test par cas, et chaque règle est protégée par un
  test (mutations).
- **R1-L-3 : corrigé.**
  - UTF-16 LE et BE, avec ou sans BOM : lu.
  - Réencodage dans l'encodage d'origine : vérifié par essai.
  - Signal distinct : `unreadable`, `unreadable_part`.
  - Il reste une incohérence de messages (R2-L-4) et un réencodage sans test (R2-L-3).
- **Nouveau (R2-L-1, à corriger).** La correction R1-L-1 (b) borne le refus du retrait à une liste de parties
  (`METADATA_PARTS`) plus étroite que ce que le retrait lit réellement. Une partie illisible hors liste qui porte un nom
  est copiée **telle quelle**, sans refus. La copie annonce pourtant « Métadonnées identifiantes retirées ».
  - Ce n'est pas une régression par rapport à l'assemblage intégré : avant la relance 1, toute partie illisible était
    ignorée.
  - Mais la règle publiée dans le contrat (`UnreadablePart.metadata`, demande L-5) est inexacte.
- **EC-45 : branché**, sans aucune modification de `src/core/imports/**` ni de `src/core/backup/**`.
  `npm run formats:matrice` reproduit exactement `docs/formats/MATRICE.md`, sur la tête de L comme sur la fusion.
- **Chevauchements : aucun.**
  - Tous les fichiers modifiés sont attribués à L.
  - CH-37 est constaté corrigé : les messages sont communs, dans `package.ts` seulement.
- **`npm run verify` : vert.**
  - Sur la tête de L : 82 fichiers de tests, 851 tests, 52 e2e.
  - Sur la fusion avec `d705e04` : 88 fichiers, 954 tests, 55 e2e.
  - Sur la fusion avec `fa2a2db` : 88 fichiers, 958 tests, 55 e2e.

## Bloquant

Aucun.

## À corriger

### R2-L-1 — Refus du retrait borné à une liste trop étroite : métadonnées conservées en silence dans la copie

**Où.**
- `src/backend/modules/documents/package.ts:170` : `METADATA_PARTS` vaut
  `^(docProps/[^/]+|word/[^/]+|meta|content|styles|settings)\.xml$`.
- `package.ts:192` : `metadata` en découle.
- `package.ts:213` : seules ces parties bloquent le retrait.
- `package.ts:251` : message « Elle ne porte pas de métadonnées identifiantes connues : leur retrait reste possible ».
- Or le retrait lit **toute** partie `.xml` :
  - `identifyingOf`, `package.ts:198-204` ;
  - `anonymizedCopy`, `package.ts:222-232` ;
  - `findIdentifyingMetadata` et `anonymizePart` (`src/core/documents/library.ts:137-190`) repèrent `dc:creator`,
    `w:author`… dans n'importe quelle partie.

**Preuve [fait, essai par l'API].** Même contenu dans la partie ; version « illisible » = déclaration de type avec
sous-ensemble interne. Import par `documents.importTemplate`, retrait par défaut.

| Paquet et partie | Partie lisible | Partie illisible |
|---|---|---|
| ODT, `Object 1/content.xml` (sous-document d'un objet), annotation `dc:creator` = « Camille Martin » | `identifying` = « Auteur : Camille Martin » ; retiré de la copie | `unreadable` = `{metadata: false}`, remarque « leur retrait reste possible » ; import confirmé (contenu actif « Partie illisible ») : **accepté**, aucune notice de retrait, **nom conservé dans la copie** |
| DOCX, `word/glossary/document.xml` (bloc de construction), `w:ins w:author` = « Camille Martin » | retiré | `metadata: false`, **aucun contenu actif** (le DOCX ne lit que relations et types) ; import par défaut : **accepté**, notice « Métadonnées identifiantes retirées de cette copie : Auteur… ; Société… » (les 4 autres), **« Camille Martin » reste dans la partie** |

**Portée.**
- [hypothèse forte, par lecture : même fonction `anonymizedCopy`, non sondé] Même effet :
  - pour une bibliothèque générique, où le retrait est imposé ;
  - pour `documents.exportTemplateFile` avec anonymisation, utilisé à la création d'une extension.
- Quand une partie est-elle encore illisible après la relance 2 ?
  - une déclaration de type avec sous-ensemble interne ;
  - un XML mal formé ;
  - un encodage déclaré autre qu'UTF-8 ou UTF-16. [hypothèse] Par exemple ISO-8859-1, que LibreOffice lit.
- [fait, lecture] Comparaison dans le temps :
  - base `8b98a64` : même silence, toute partie illisible étant ignorée ;
  - R1 `9f2b0c1` : refus pour toute partie illisible ;
  - la relance 2 rouvre le silence pour les parties hors liste.
- Le contrat annoncé à N, K et M (L-5 : « refusé que pour une partie illisible qui peut en porter ») publie donc une
  valeur `metadata: false` fausse pour ces parties.

**Correction suggérée.**
- Calquer `metadata` sur la portée réelle du retrait : toute partie `.xml` est `metadata: true`, sauf celles dont on
  sait qu'elles n'en portent pas :
  - `Basic/**`, `Dialogs/**`, `Scripts/**` ;
  - `Configurations2/**` ;
  - `META-INF/manifest.xml`.
- Ou, au minimum, étendre la liste à `word/**` et aux parties des sous-documents ODF (`*/content.xml`, `*/meta.xml`,
  `*/styles.xml`).
- Ajouter un test par cas : sous-document ODF, glossaire DOCX.
- Garder verts les tests de R1-L-1 : bibliothèques Basic, parties vides.
- Le test « partie illisible hors métadonnées » (`tests/integration/formats-odf.test.ts:219`, `customXml` en UTF-7) est
  à revoir selon la règle retenue.

## Mineurs

- **R2-L-2 — R1-L-5 traité en partie : l'usage de `stored` par l'adaptateur ODF n'est pas prouvé.**
  - [fait, mutation M10] Sans `ODF_WRITE.stored` dans `src/backend/modules/documents/odt.ts:51`, les 9 fichiers et 119
    tests ciblés restent verts.
  - Le test (`tests/unit/formats-odf.test.ts:381-398`) prouve que `writeEntries(…, stored)` respecte l'option, et que
    la constante `ODF_WRITE` a la bonne valeur. Il ne prouve pas que l'adaptateur l'utilise : le `mimetype` court reste
    stocké par l'heuristique.
  - Risque faible. La preuve citée pour L-2 « traitée » porte sur l'option, pas sur son usage.
  - Suggestion : contrôler l'appel, par exemple avec un espion sur `writeEntries`, ou faire passer `render` par une
    fonction exportée qui reçoit `ODF_WRITE`.
- **R2-L-3 — Réencodage dans l'encodage d'origine : aucun test.**
  - [fait, mutation M8] Une copie anonymisée réécrite en UTF-8 (`package.ts:231`) laisse tous les tests verts.
  - [fait, essai] Le comportement réel est juste : `docProps/core.xml` en UTF-16 LE avec BOM donne une copie `fffe…`,
    UTF-16, sans l'auteur.
  - Suggestion : un test d'import d'une partie de métadonnées en UTF-16. Idem pour le rendu (`encodeLike`, `docx.ts:43`,
    `odt.ts:66`), non sondé.
- **R2-L-4 — Messages contradictoires quand une partie de métadonnées est illisible** (`package.ts:248-259`,
  `src/renderer/features/documents/TemplatesPage.tsx:158-163`).
  - [fait, essai] Cas testé : DOCX avec `core.xml` illisible et `app.xml` lisible. Deux remarques coexistent :
    - `identifying_metadata` : « faites une copie qui les retire » ;
    - `unreadable_part` : « leur retrait sera refusé ».
  - L'écran annonce « Seront retirées de la copie : Société… », puis l'import par défaut est refusé (VALIDATION).
  - Sans autre métadonnée, l'écran dit « Aucune métadonnée identifiante détectée » suivi de « leur retrait sera refusé ».
  - Le refus reste explicite. Suggestion : adapter la remarque et la phrase de l'écran quand une partie bloquante existe.
- **R2-L-5 — `mimetype` de modèle suivi d'une fin de ligne : plus converti à la génération.**
  - [fait, essai] `…text-template\n` est accepté à la lecture (`odt.ts:32`, `trim`). Le document produit garde
    `"application/vnd.oasis.opendocument.text-template\n"`, alors que le manifeste est converti en texte : paquet
    incohérent.
  - En cause : l'égalité stricte de `odt.ts:70`.
  - [lu] Avant la relance 2 (`9f2b0c1`, `odt.ts:58`, `includes`), la valeur était convertie. Petite régression, sur
    une entrée non conforme à ODF.
  - Suggestion : comparer la valeur débarrassée de ses espaces, ou refuser un `mimetype` inexact dès la lecture.
- **R2-L-6 — [hypothèse] Bibliothèque Basic liée par une variable de chemin de LibreOffice, non signalée.**
  - [fait, essai] Dans `Basic/script-lc.xml`, `library:link="true"` avec `xlink:href="$(USER)/basic/Lib/script.xlb/"`
    (ou `$(INST)/…`) donne une liste vide. `internalHref` (`active-content.ts:163-175`) y voit un chemin relatif du
    paquet.
  - `file://` et `vnd.sun.star.expand:` sont bien signalés.
  - [hypothèse] LibreOffice développe ces variables et charge le code lié hors du paquet.
  - Impact limité : l'appel d'une macro passe par un événement ou un lien, eux-mêmes signalés.
  - Suggestion : signaler tout `library:link="true"` dans `script-lc.xml` et `dialog-lc.xml`.
- **R2-L-7 — Observation sur l'option `externalDoctype`** (`src/core/documents/xml.ts:83-88`).
  - [fait, essai] L'option accepte aussi deux déclarations de type, et une déclaration placée après l'élément racine
    (`top === root` est de nouveau vrai une fois la racine fermée). XML 1.0 ne le permet pas.
  - Sans effet de sécurité [fait, essai] :
    - un sous-ensemble interne est refusé ;
    - `<!ENTITY>` isolé est refusé ;
    - `SYSTEM "http://…"` est accepté mais jamais chargé ; `&e;` reste brut.
  - Le comportement par défaut est inchangé ; les tests des utilisateurs de `xml.ts` sont verts.

## Mineurs de la revue R1 : suites

| Point | Suite | Preuve |
|---|---|---|
| R1-L-4 `it.fails` | traité | rapporteur `tests/fixtures/formats/proof-reporter.mjs` ; mutation M9 (`!t.fails` retiré) : le test négatif échoue |
| R1-L-5 `stored` | en partie | R2-L-2 |
| R1-L-6 macros par clic ou menu | traité | mutations M11a et M11b : 1 et 3 tests échouent ; un dialogue `.xdl` réel de LibreOffice est bien signalé (« Lien qui lance une macro ») |
| R1-L-7 espaces de noms 1.x | traité | mutation M12 : un test échoue |
| R1-L-8 encodage déclaré | traité | mutation M13 : le test d'intégration UTF-7 échoue |
| R1-L-9 DOCX sur XML analysé | traité | mutation M14 (entités non décodées) : 4 tests échouent, dont le test OOXML `&#69;xternal` |
| R1-L-10 commentaire orphelin | traité | `docx.ts` : ligne retirée |
| R1-L-11 compte rendu | traité | chiffres rejoués à l'identique (voir plus bas) |
| R1-L-12 statuts | traité côté fiche | L-2 « traitée » avec commit `e1eee20` et preuve (partielle, R2-L-2) ; L-3 et L-4 « répondue ». `QUESTIONS.md` (coordination) indique encore L-2 « répondue » et ne contient pas L-5 : à la coordination |
| R1-L-13 `.mpp` | traité | note écrite une seule fois (`matrix.ts`, champ `first` ; `FormatsPage.tsx`) ; attribution écrite dans la note, à confirmer par la coordination |
| R1-L-14 modèle de styles | traité | message clair ; les 3 modèles de styles de LibreOffice (`Default`, `Modern`, `Simple.ott`) le reçoivent ; mutation M15 : un test échoue |

## Vérifié sans constat

**R1-L-1 — cas de la revue R1 rejoués [fait].**
- Les 190 fichiers `.xlc`, `.xlb`, `.xba` et `.xdl` de `/usr/lib/libreoffice/share/basic` portent tous une déclaration
  de type :
  - sans option : 190 refus ;
  - avec `externalDoctype` : 0 refus ;
  - réémission à l'identique (`Tools/Debug.xba`).
- ODT avec parties réelles : `Basic/script-lc.xml` (en-tête LibreOffice), `Basic/Standard/script-lb.xml` (copie de
  `Tools/script.xlb`), `Basic/Standard/Module1.xml` (copie de `Tools/Debug.xba`, DOCTYPE `script:module`), dialogues
  (`Gimmicks/dialog.xlb`, `UserfieldDlg.xdl`) et `meta.xml` identifiant :
  - `unreadable` vide ; `identifying` = 4 métadonnées réelles, sans pseudo-entrée ;
  - contenu actif = macros et liens de macros du dialogue ;
  - sans confirmation : refusé ;
  - confirmé, avec retrait par défaut : importé ;
  - en bibliothèque générique, confirmé : importé.
- Index seul (bibliothèque Standard vide) avec `Configurations2/accelerator/current.xml` vide : aucun contenu actif,
  aucune partie illisible, importé par défaut.
- Mutations :
  - M1 (option ignorée) : 4 tests échouent (intégration × 2, banc, unitaire) ;
  - M2 (toute partie illisible bloque) : le test « hors métadonnées : sans refus » échoue ;
  - M3a et M3b (partie vide illisible) : 1 et 2 tests échouent.

**R1-L-2 [fait].**
- Tous signalés : `Pictures/../../secret.png`, `./../secret.png`, `..\secret.png`, `\\serveur\partage\a.png`, OLE en
  ligne (`office:binary-data`), `form:property ImageURL`, `form:datasource`, `xforms:instance src`,
  `xforms:submission action`.
- Également par `odtAdapter.inspect` sur un vrai paquet.
- `Pictures/a.png` reste interne.
- Mutations M4, M5, M6a, M6b et M6c : chacune fait échouer un test.

**R1-L-3 [fait].**
- `customXml/item1.xml` en UTF-16 LE avec BOM, LE sans BOM ou BE avec BOM : lu et importé par défaut.
- `identifying` ne contient plus de pseudo-entrée.
- Mutation M7 (UTF-16 non décodé) : le test d'intégration échoue.

**Non-régression sur fichiers réels [fait].** Les 77 `.ott` et l'`.odt` de `share/template` de LibreOffice 24.2 :
- 65 sans constat ;
- 10 « Macro liée à un événement » (modèles d'assistant, comme en R1) ;
- 3 refusés avec le nouveau message clair ;
- **0 partie illisible**, aucun faux positif des nouvelles règles.

**EC-45 [fait].**
- `src/core/formats/declarations.ts` importe `IMPORTS_FORMATS` et `AUDIT_FORMATS`.
- `git diff origin/claude/cool-curie-c6snmd...7c0d97e -- src/core/imports src/core/backup` est vide.
- Frontières « conformes ».
- Matrice : CSV et XLSX de l'import couverts (F2, F1), CSV du journal couvert (F2). Les preuves (`imports.test.ts`,
  `audit.test.ts`) sont exécutées par le test de la matrice.
- `npm run formats:matrice` : `git status` vide et même empreinte MD5 (`5a790358…`), sur la tête de L comme sur la
  fusion avec `d705e04`.

**Contrat.**
- Changement additif : `unreadable`, `unreadable_part`.
- Seul appelant hors de L sur l'assemblage : `extensions/service.ts:271-272` et `plan.ts:152-154`. La remarque
  `unreadable_part` y devient une information du plan ; `identifying` n'y contient plus de pseudo-entrée.
- La branche N utilise `writeOdt` de `odf-builder.ts`, dont la signature est inchangée.

**Chevauchements [fait].**
- Les 34 fichiers de `git diff --name-only origin/claude/cool-curie-c6snmd...origin/claude/chantier-l-formats` sont
  tous dans la liste attribuée à L (fiche, « Fichiers attribués ») :
  - `docs/chantiers/L-formats.md`, `docs/formats/**` ;
  - `src/backend/modules/documents/**`, `src/core/contracts/api/documents.ts` ;
  - `src/core/documents/**` (dont `xml.ts`, TECH.xml, responsable L, modification additive) ;
  - `src/core/formats/**`, `src/renderer/features/documents/**` ;
  - `tests/e2e/formats.spec.ts`, `tests/fixtures/formats/**` ;
  - `tests/integration/documents-access.test.ts`, `tests/integration/formats-odf.test.ts` ;
  - `tests/unit/active-content.test.ts`, `tests/unit/formats-*.test.ts`.
- Aucun fichier des branches K, M ou N en commun.
- Aucune seconde implémentation :
  - ZIP : `util/zip.ts` ;
  - XML : `xml.ts` ;
  - messages : `package.ts`.
- CH-37 : les chaînes « Contenu actif : », « Métadonnées identifiantes présentes… » et « image(s) dans le modèle » ne
  figurent que dans `package.ts:244-261`. Constat corrigé.

**Dépendances.**
- `package.json` et `package-lock.json` sont inchangés.
- `npm run licenses` : sortie 0.
- Aucun appel réseau, serveur ou IA dans le code de L ; les adresses citées sont des espaces de noms.

## Commandes exécutées et résultats

| Commande (worktree temporaire) | Résultat |
|---|---|
| `npm run check`, tête de L `7c0d97e` | sortie 0 ; typecheck vert ; frontières « conformes » ; chevauchements (statique) « aucun chevauchement trouvé » ; **82 fichiers (81 réussis, 1 ignoré), 851 tests réussis, 4 ignorés** |
| `npm run verify`, tête de L, en root (`--no-sandbox` de `tests/e2e/app.ts`, xvfb-run, sans `DISPLAY`) | sortie 0 ; mêmes chiffres Vitest ; **52 e2e réussis** (3,9 min), dont `formats.spec.ts` |
| `npm run formats:matrice`, tête de L | sortie 0 (10 tests) ; `git status` vide ; MD5 `5a790358d0cae3f4d3676a66a89938d4` |
| `npm run licenses` | sortie 0 |
| `node scripts/controle/check-overlaps.mjs --chantier L`, coordination `21af024` | sortie 1 « chevauchement à résoudre » : seul constat, CH-37 « à résoudre » au registre de `21af024`, bloquant connu et non défaut de L (corrigé dans le code, voir plus haut) |
| idem, coordination `d705e04` (CH-37 passé à « corrigé sur branche ») | sortie 0 ; 0 bloquant ; 1 à examiner (CH-37 : confirmé corrigé) ; **« aucun chevauchement trouvé »** |
| idem, coordination `fa2a2db` | sortie 0 ; 3 à examiner : CH-37, et deux `FICHIER_HORS_ATTRIBUTION` sur les lignes « prévu » de la mission 2 (`UC23.formats-presentations` : `src/core/presentations/**` ; `UC23.formats-classeurs-modeles` : `src/core/spreadsheets/**`), absentes des deux versions de la fiche de L et sans fichier existant. Ce n'est pas un défaut de la relance 2 ; voir les demandes. Verdict « aucun chevauchement trouvé » |
| `git merge-tree --write-tree origin/claude/cool-curie-c6snmd origin/claude/chantier-l-formats` | `21af024` : arbre `770f4cc`, sans conflit ; `d705e04` : `0fb907c`, sans conflit ; `fa2a2db` : `5ee6b0e`, sans conflit |
| Fusion à blanc réelle `d705e04` + L, puis `npm run verify` | sortie 0 ; **88 fichiers (87 réussis, 1 ignoré), 954 tests réussis, 4 ignorés ; 55 e2e réussis** ; `npm run formats:matrice` : matrice identique (même MD5) |
| Fusion à blanc réelle `fa2a2db` + L, puis `npm run verify` | sortie 0 ; frontières « conformes » ; chevauchements (statique) « aucun chevauchement trouvé » ; **88 fichiers (87 réussis, 1 ignoré), 958 tests réussis, 4 ignorés ; 55 e2e réussis** (5,0 min) |
| Essais de la revue (`essais-2026-09-28-relance2-L.test.ts.txt`) | 12 essais (11 d’intégration et la sonde `mimetype`), tous exécutés sur la tête de L ; sorties citées ci-dessus |
| Mutations M1 à M15 (19 variantes), 9 fichiers ciblés, 119 tests de référence verts | détectées : toutes sauf **M8** (R2-L-3) et **M10** (R2-L-2) ; M14 refaite (première version invalide) |

## Non vérifié

- **LibreOffice Writer et Word réels** (non installés) ; à vérifier en recette :
  - le chargement effectif des ressources de formulaires et des instances XForms ;
  - les espaces de noms 1.x ;
  - l'expansion de `$(USER)` dans une bibliothèque liée d'un document (R2-L-6) ;
  - [hypothèse, faible] une adresse encodée `Pictures/%2e%2e/%2e%2e/x.png`, non signalée : elle sortirait du paquet
    seulement si LibreOffice décodait `%2e` avant de résoudre les segments.
- Un `.odt` à macros produit par Writer lui-même. Les en-têtes utilisés sont ceux des fichiers réels de LibreOffice
  24.2 ; l'hypothèse forte de R1 (même code xmlscript) n'est pas vérifiée.
- R2-L-1 par la bibliothèque générique et par `documents.exportTemplateFile` (création d'extension) : déduit de la
  lecture (même `anonymizedCopy`), non sondé.
- Le réencodage UTF-16 au rendu (`encodeLike`) : lu, non sondé.
- `npm run verify` sous Windows.

## Demandes au coordinateur

1. **Relance courte de L avant intégration**, pour R2-L-1 : règle `metadata` calquée sur la portée du retrait, tests
   des sous-documents ODF et du glossaire DOCX. Mineurs raisonnables à joindre : R2-L-2 à R2-L-5.
   - [proposition] Si la coordination préfère intégrer tout de suite, R2-L-1 n'est pas une régression par rapport à
     l'assemblage actuel. Il faudrait alors l'inscrire comme écart, et ne pas reporter « contenu actif ODF complet »
     avec la phrase « retrait des métadonnées garanti ».
2. **L-5** (`en attente d'une réponse`, fiche de L seulement) :
   - la transcrire dans `QUESTIONS.md` ;
   - prévenir N (et K) du champ `unreadable` et du code `unreadable_part`, **avec la règle corrigée par R2-L-1**.
   - Mettre aussi L-2 à « traitée » dans `QUESTIONS.md` une fois R2-L-2 levé (ou dès maintenant, avec la limite
     notée).
3. **Connecteurs (M intégré en `d705e04`).**
   - `CONNECTORS_FORMATS` n'est pas encore branché dans `src/core/formats/declarations.ts`, fichier de L. Sur le produit
     assemblé, la matrice dira donc « non déclaré par son module » pour le tableur des connecteurs, alors que
     `docs/conception/FORMATS.md` (mis à jour en `d705e04`) dit « couvert F2 ».
   - Le branchement impose aussi de modifier deux tests de L qui affirment « non déclaré » :
     `tests/unit/formats-matrix.test.ts:179-181` et `tests/e2e/formats.spec.ts:103`.
   - À confier à L à la relance, ou à faire à l'intégration, avec régénération de la matrice.
4. **Registre**, à l'intégration de L :
   - CH-37 → « résolu » (constaté corrigé ici) ;
   - `TECH.xml` : noter l'option additive `externalDoctype` (défaut inchangé ; `imports.test.ts` et
     `xlsx-sheet.test.ts` verts) ;
   - `UC23.contenu-actif` : étendu à l'ODF ;
   - `FMT.matrice` : limite `it.fails` levée.
5. **Mission 2** : ajouter à la fiche de L les chemins des lignes « prévu » `UC23.formats-presentations`
   (`src/core/presentations/**`) et `UC23.formats-classeurs-modeles` (`src/core/spreadsheets/**`). Sinon le contrôle
   les signale « à examiner ».
6. **Report de la matrice** (réponse L-4) : « contenu actif ODF complet » peut être reporté pour R1-L-1 et R1-L-2, qui
   sont corrigés. Il ne faut pas écrire que le retrait des métadonnées est garanti pour toute partie tant que R2-L-1
   est ouvert.
7. **Recette LibreOffice.** Installer Writer dans l'environnement de test, comme outil de recette et non comme
   dépendance du produit (MPL-2.0, à évaluer). Il permettrait de lever les hypothèses de R1-L-2, R1-L-7 et R2-L-6.

---

Faits vérifiés : marqués [fait] (exécution) ou [lu] (lecture du code). Hypothèses : marquées [hypothèse]. Propositions :
marquées [proposition].
