# Revue indépendante — chantier L (Formats), relance 4

- Date : 2026-09-28. Relecteur indépendant (moment C ciblé, `docs/chantiers/controle/PROCEDURE.md`), en lecture seule
  sur le dépôt principal : aucun fichier du dépôt modifié, aucun commit, aucun push.
- Branche relue : `origin/claude/chantier-l-formats`.
  - Code relu à la tête `c07308e` (relance 4). Commits depuis la tête revue en R3 (`702f4e2`) : `b1efff9` (fusion de
    `affc8ba`), `7a5ae71` (accusé de réception), `c07308e` (code).
  - **Tête finale revue : `3639216`** (compte rendu de L, arrivé pendant la revue). `git diff c07308e 3639216` ne touche
    que `docs/chantiers/L-formats.md` (+21 lignes, compte rendu). Aucun fichier de code ni de test ne change.
  - La fusion `b1efff9` (← `affc8ba`) est automatique : son arbre (`3f53578`) est identique à `git merge-tree
    --write-tree 702f4e2 affc8ba`.
- Coordination (`origin/claude/cool-curie-c6snmd`) : `affc8ba` au début de la revue (ancêtre de `3639216`) ; elle a
  avancé pendant la revue à `5ffd27f` (intégration de N), puis à `a3da923` (moment C des missions 2 de K et M). La
  fusion à blanc complète a été refaite sur les deux (voir « Commandes et résultats »).
- Méthode :
  - worktrees temporaires (tête de L ; copie pour les essais et les mutations ; deux fusions à blanc), supprimés à la
    fin (`git worktree remove --force`) ;
  - lecture du diff et du code ;
  - essais par l'API (`documents.inspectFile`, `documents.importTemplate`, `documents.exportTemplateFile`) et par les
    adaptateurs, fichier temporaire rendu à part : `gen/revue-r4-L-essais.test.ts.txt` (12 essais) ;
  - mutations : chaque correction de la relance 4 annulée, 12 fichiers de tests ciblés rejoués (192 tests), plus l'e2e
    `formats.spec.ts` pour l'écran ;
  - fichiers réels de LibreOffice (`/usr/lib/libreoffice/share/basic`, `share/template`) comme référence.

## Verdict

**L peut être intégré en l'état.** Aucun bloquant. **Aucun chevauchement trouvé** (P-3).

- **R3-L-1 : corrigé, démontré.**
  - La détection (`identifyingOf`) et le retrait (`anonymizedCopy`) relisent toute partie `.xml` lisible.
  - L'exemption ne vaut plus que pour la valeur `metadata` d'une partie **illisible**, dans un paquet **ODF**, à la
    **casse exacte**, jamais pour les flux fixes d'un sous-document.
  - B1 à B3 de la revue R3 sont refermés. Chaque point est protégé par un test qui échoue sans la correction.
- **Mineurs de R3 :**
  - R3-L-4 (rendu ODT en UTF-16) et R3-L-5 (phrase de l'écran d'import) : corrigés et protégés par un test. La
    mutation de l'écran fait échouer l'e2e.
  - R3-L-2 et R3-L-3 : écrits en limites dans les déclarations et la matrice. Un test échoue si ces limites sont
    retirées sans régénérer la matrice.
- **Bibliothèques Basic réelles de LibreOffice** : toujours acceptées, sans faux constat (190 fichiers : 0 partie
  illisible, 0 métadonnée trouvée dans ces fichiers).
- **Nouveau constat : un seul, mineur (R4-L-1, un test manquant).** Le comportement est juste ; ce n'est pas un
  préalable à l'intégration.
- **`npm run check` et `npm run verify` : verts**, sur la tête de L et sur la fusion à blanc avec la coordination
  courante (voir « Commandes et résultats »).

## Bloquant

Aucun.

## Constats

### R4-L-1 — [démontré] Mineur : aucun test ne vérifie que la **copie** DOCX refuse une partie illisible au nom exempté en ODF

- **Où.** `tests/unit/formats-odf.test.ts:521-522`. Pour le DOCX `Basic/x.xml` illisible, le test vérifie seulement
  `docxAdapter.inspect(...).unreadable` (`metadata: true`). Il ne vérifie pas le refus de
  `docxAdapter.anonymizedCopy`.
- **Preuve.** Mutation M5b : `docx.ts:96` passe `odfNoMetadataPart` à `anonymizedCopy`, `inspect` reste inchangé.
  Résultat : 12 fichiers et 192 tests restent verts. La mutation M5 (exemption appliquée aussi à `inspect`) est, elle,
  détectée.
- **Comportement actuel juste [démontré].**
  - Essai C4 : `docxAdapter.anonymizedCopy` refuse (« Retrait des métadonnées identifiantes impossible : la partie
    Basic/x.xml est illisible… »).
  - Essai B1 : par l'API, l'import par défaut d'un DOCX dont `Basic/core.xml`, `Dialogs/core.xml`, `Scripts/core.xml`,
    `Configurations2/core.xml`, `basic/core.xml`, `meta-inf/manifest.xml` ou `META-INF/manifest.xml` est illisible
    est refusé (VALIDATION).
- **Portée.** Faible : il faudrait qu'une modification future passe la règle ODF à l'adaptateur DOCX, et seulement pour
  la copie.
- **Suggestion.** Une ligne dans le test existant :
  `expect(() => docxAdapter.anonymizedCopy(docx, …)).toThrow(/Basic\/x\.xml est illisible/)`. Elle peut être faite à la
  mission 2.

### Informations (aucune action demandée à L)

- **I-1 [démontré, essai C2] Les flux fixes sont reconnus à toute profondeur.**
  - Règle : `package.ts:174`, `/(^|\/)(content|styles|meta|settings)\.xml$/`.
  - Conséquence : `Basic/Standard/content.xml` illisible a `metadata: true`, donc bloque le retrait. Une bibliothèque
    Basic dont un module s'appellerait `content`, `styles`, `meta` ou `settings`, **et** serait illisible, bloquerait
    donc le retrait.
  - C'est plus strict que la demande, dans le sens sûr : un refus explicite, jamais une fuite. Les vrais modules sont
    lisibles (0 partie illisible sur 190).
- **I-2 [démontré, essai C2 ; hypothèse sur LibreOffice] Casse des flux fixes.** `Scripts/Content.xml` illisible reste
  exempté (`metadata: false`). C'est cohérent avec la règle « casse exacte ». [hypothèse, Writer absent] LibreOffice
  ne lit le flux d'un objet que sous le nom exact `content.xml`.
- **I-3 [démontré, essai C2 ; préexistant] Manifeste racine illisible.** Un ODT dont `META-INF/manifest.xml` est
  illisible est :
  - exempté (`metadata: false`), comme la demande le prévoit ;
  - inspecté sans refus ;
  - importé avec retrait après confirmation.
  - [hypothèse] LibreOffice jugerait ce paquet endommagé. C'est une question de validité du paquet, antérieure à la
    relance 3, hors R3-L-1.
- **I-4 [lu] Formulation de L-5.** `L-formats.md:192` dit « toute partie illisible ». Or seules les parties dont le
  nom finit par `.xml` sont examinées (limite R3-L-2, désormais écrite dans la matrice). Il faudra le préciser en
  transcrivant L-5.
- **I-5 [lu] Nom d'une fonction supprimée dans l'historique.** `L-formats.md:405`, dans le journal de la relance 3,
  cite encore `canCarryMetadata`. Cette fonction n'existe plus, mais ce texte est un historique daté, remplacé par
  l'entrée de la relance 4. Aucun autre usage dans `src/`, `docs/` ni sur les branches K, M, N et sur la coordination.

## Demandes de la relance 4 (LIV-20260928-1215-L) : suites

| Demande | Suite | Preuve |
|---|---|---|
| R3-L-1 (a) `identifyingOf` relit toute partie `.xml` lisible | fait (`package.ts:208`) | M1 : 2 tests échouent (DOCX `Basic/core.xml`, ODT `./Scripts`) ; essais B1, B2 |
| R3-L-1 (a) `anonymizedCopy` retire sur toute partie `.xml` lisible | fait (`package.ts:232`) | M2 : 2 tests échouent ; essais B1, B2, C3 (export anonymisé) |
| R3-L-1 (b) exemption seulement pour `metadata` d'une partie illisible, ODF seul, casse exacte, pas les flux fixes | fait. `odfNoMetadataPart` (`package.ts:173-176`) ; règle par défaut `NONE` (`:179`) ; ODT : `odt.ts:114`, `:141` ; DOCX sans exemption : `docx.ts:68`, `:96` | M3 (flux fixes exemptés), M4 (casse ignorée), M5 (exemption appliquée au DOCX) : 1 test échoue chacune ; M6 (copie ODT sans exemption) : 2 tests ; M7 (inspection ODT sans exemption) : 3 tests ; M5b : aucun (R4-L-1) |
| R3-L-1 (c) tests demandés | faits : `formats-odf.test.ts:486` (DOCX `Basic/core.xml` lisible → retiré), `:494` (ODT `./Scripts` → retiré), `:507` (`SCRIPTS/x.xml` illisible → bloquant ; `Scripts/content.xml` → bloquant ; DOCX `Basic/x.xml` → `metadata: true`) | voir M1 à M7 |
| R3-L-1 (d) textes | faits et exacts : L-5 (`L-formats.md:192`), `package.ts:166-172`, `UnreadablePart` (`documents.ts:112-117`) | lecture ; I-4 (précision « `.xml` ») |
| R3-L-4 rendu ODT en UTF-16 | fait : `formats-odf.test.ts:525` | M8 (`encodeLike` remplacé par UTF-8, `odt.ts:66`) : le test échoue |
| R3-L-5 phrase de l'écran | fait : `tests/e2e/formats.spec.ts:48-53` | M9 (`blocking: false`, `TemplatesPage.tsx:53`) : Vitest 192 verts (attendu) ; e2e `formats.spec.ts` **échoue** (« Received: … Aucune métadonnée identifiante détectée … ») |
| R3-L-2, R3-L-3 en limites | faits : `src/core/formats/documents.ts:15-19`, limites des `.docx`, `.dotx`, `.odt`, `.ott` ; `MATRICE.md` régénérée | M10 (limites retirées du DOCX) : le test de la matrice échoue ; texte conforme aux essais B4 à B6 de R3 (code inchangé depuis, [lu]) |

## Vérifié sans constat

**B1 à B3 de la revue R3, rejoués par l'API (code `c07308e`).** Avant : journal R3, code `78c72b5`, identique à
`702f4e2`.

| Essai | Tête `702f4e2` (R3) | Tête `c07308e`/`3639216` |
|---|---|---|
| B1 DOCX, propriétés (`dc:creator`) lisibles sous `Basic/`, `Dialogs/`, `Scripts/`, `Configurations2/`, `basic/`, `meta-inf/manifest.xml` (et `META-INF/manifest.xml`, ajouté) | `identifying` = `[]` ; nom conservé | « Auteur : Camille Martin » détecté ; **retiré** (import par défaut et bibliothèque générique) |
| B1 mêmes parties **illisibles** (DOCX) | `metadata: false` ; import accepté, nom conservé | `metadata: true` ; import par défaut **refusé** (VALIDATION, aucune copie) |
| B2 ODT, objet incorporé dans `Scripts`, `basic`, `Configurations2` (et `Basic`, `Dialogs`, ajoutés), `content.xml` + `meta.xml` lisibles | `identifying` = `[]` ; nom conservé | 5 métadonnées détectées ; **retirées** de `<dossier>/content.xml` et de `<dossier>/meta.xml` |
| B2 mêmes sous-documents, `content.xml`, `styles.xml`, `meta.xml`, `settings.xml` **illisibles** (ajouté) | — | les 4 à `metadata: true` ; import confirmé **refusé** |
| B3 `SCRIPTS/x.xml` illisible | `metadata: false` | `metadata: true` ; import confirmé avec retrait **refusé**, bibliothèque générique refusée, conservation explicite acceptée |

**Rejeu des essais de la revue R2 [fait].**
- A1, ODT `Object 1/content.xml` :
  - lisible : détecté et retiré (import par défaut et bibliothèque générique) ;
  - illisible : `metadata: true`, remarque « leur retrait sera refusé » ; import par défaut et bibliothèque générique
    **refusés** (VALIDATION, « Aucune copie n'a été faite ») ; conservation explicite acceptée.
- A2, DOCX `word/glossary/document.xml` :
  - lisible : détecté et retiré ;
  - illisible : `metadata: true` ; import par défaut et bibliothèque générique **refusés** ; conservation explicite
    acceptée, avec la remarque « leur retrait est impossible tant que word/glossary/document.xml reste illisible ».
- A3 (R2-L-4) : même résultat qu'en R3, une seule consigne cohérente.

**Bibliothèques Basic réelles de LibreOffice [fait, essai A5].**
- ODT avec module `.xba`, index `.xlb` et dialogue `.xdl` réels :
  - aucune partie illisible ;
  - sans confirmation : refusé (contenu actif) ;
  - confirmé : importé avec retrait des 4 métadonnées de `meta.xml` ; en bibliothèque générique : importé.
- Les 190 fichiers de `share/basic`, placés ensemble sous `Basic/`, puis sous `Dialogs/` :
  - 0 partie illisible ;
  - `identifying` limité aux 4 métadonnées de `meta.xml` ;
  - **0 métadonnée trouvée dans les fichiers de bibliothèque** (`findIdentifyingMetadata` sur chacun) ;
  - import confirmé avec retrait : accepté.
- 78 modèles `.ott` et `.odt` de `share/template` (A6) :
  - 0 illisible, 0 bloquant, 71 avec métadonnées : identique à R3 ;
  - **0 constat dans les parties anciennement exemptées** ;
  - 3 refus, préexistants et attendus : `common/styles/{Default,Modern,Simple}.ott`, modèles de styles sans
    `content.xml`.

**Nouveaux essais [fait].**
- C1 :
  - `.dotx` du corpus avec `Basic/core.xml` lisible : détecté, retiré à l'import par défaut ;
  - `.ott` avec `Scripts/meta.xml` lisible : 4 métadonnées détectées, retirées (import confirmé).
- C2 (ODT, parties illisibles) :
  - `metadata: false` : `Basic/Standard/Module1.xml`, `Dialogs/x.xml`, `Configurations2/accelerator/current.xml`,
    `META-INF/manifest.xml` (racine) ;
  - `metadata: true` : `dialogs/x.xml`, `meta-inf/manifest.xml`, `META-INF/manifest.XML`, `META-INF/x.xml`,
    `Basic.xml`, `ScriptsX/x.xml`, `Scripts/Object 1/meta.xml`, `Configurations2/settings.xml`,
    `Basic/Standard/content.xml` ;
  - voir I-1 à I-3.
- C3 : export (`documents.exportTemplateFile`, anonymisation) d'un modèle conservé avec ses métadonnées. DOCX
  `Basic/core.xml` et ODT `Scripts/meta.xml` : métadonnées retirées de la copie exportée.
- C4 : même règle entre `inspect` et `anonymizedCopy` :
  - ODT `Basic/x.xml` et `Configurations2/y.xml` illisibles : non bloquants, la copie retire les 4 métadonnées ;
  - DOCX `Basic/x.xml` illisible : bloquant à l'inspection, et la copie est refusée.

**Utilisateurs du contrat.**
- N (intégrée en `ce4dced` ; mission 2 en cours, `26ac601`) lit `unreadable[].metadata` dans
  `src/core/extensions/plan.ts:160-173` (« elles peuvent porter des métadonnées identifiantes, qui ne pourront pas être
  retirées »). C'est cohérent avec la règle de la relance 4 : réutilisation du contrat, pas une seconde implémentation.
- La forme de `UnreadablePart` est inchangée ; seule la valeur de `metadata` change pour les noms atypiques.
- `canCarryMetadata` et `NO_METADATA_PARTS` sont supprimés ; aucun appelant sur la coordination (`a3da923`), ni sur
  K (`d5b96ea`), M (`27bc3ff`) ou N (`26ac601`).

**Chevauchements [fait].**
- Les 36 fichiers de `git diff --name-only origin/claude/cool-curie-c6snmd...3639216` sont tous dans « Fichiers
  attribués » de la fiche de L. Un seul est nouveau depuis R3 : `src/core/formats/documents.ts`, couvert par
  `src/core/formats/**`.
- `git diff affc8ba a3da923` (coordination avancée) n'a **aucun fichier en commun** avec ces 36 fichiers.
- `git diff affc8ba 3639216` est vide pour :
  - `src/backend/util/**`, `src/core/connectors/**`, `src/core/imports/**`, `src/core/backup/**` ;
  - `src/backend/modules/extensions/**`, `docs/coordination/**`, `docs/chantiers/controle/**` ;
  - `docs/conception/**`, `tests/fixtures/documents/**` ;
  - `package.json`, `package-lock.json`.
- Aucun fichier en commun avec les modifications non intégrées de K (`d5b96ea`), M (`27bc3ff`) et N (`26ac601`) ;
  `git merge-tree` de `3639216` avec chacune : sans conflit.
- CH-37 : toujours corrigé. Les messages communs sont dans `package.ts` et la relance 4 n'y touche pas.

**Dépendances.** Aucune ajoutée ; aucun appel réseau, serveur ou IA ajouté.

## Commandes et résultats

| Commande (worktree temporaire) | Résultat |
|---|---|
| `npm run check`, tête `c07308e` | sortie 0 ; typecheck vert ; frontières « conformes » ; chevauchements (statique) « aucun chevauchement trouvé » ; **93 fichiers (92 réussis, 1 ignoré), 1 011 tests réussis, 4 ignorés** (118 s) |
| `npm run verify`, tête finale `3639216` (root, xvfb-run) | sortie 0 ; frontières « conformes » ; « aucun chevauchement trouvé » ; **93 fichiers (92 réussis, 1 ignoré), 1 011 tests réussis, 4 ignorés ; 55 e2e réussis** (4,7 min). Chiffres identiques au compte rendu de L |
| Fusion à blanc complète : `5ffd27f` (coordination après intégration de N) + `git merge 3639216`, puis `npm run verify` | fusion automatique, arbre `404b43c` (= `git merge-tree --write-tree`) ; sortie 0 ; frontières « conformes » ; « aucun chevauchement trouvé » ; **96 fichiers (95 réussis, 1 ignoré), 1 060 tests réussis, 4 ignorés ; 57 e2e réussis** (4,3 min) |
| Fusion à blanc complète : `a3da923` (coordination finale) + `git merge 3639216`, puis `npm run verify` | fusion automatique, arbre `c83d8ed` (= `git merge-tree --write-tree`) ; sortie 0 ; frontières « conformes » ; « aucun chevauchement trouvé » ; **97 fichiers (96 réussis, 1 ignoré), 1 061 tests réussis, 4 ignorés ; 57 e2e réussis** (4,8 min) ; journal `gen/revue-r4-L-verify-fusion-a3da923.log` |
| `git merge-tree --write-tree origin/claude/cool-curie-c6snmd 3639216` | avec `affc8ba` : sortie 0, arbre `3a52dda` = arbre de `3639216` (la coordination est ancêtre de L) ; avec `5ffd27f` : `404b43c` ; avec `a3da923` : `c83d8ed` ; sans conflit |
| `git merge-tree` de `3639216` avec K `d5b96ea`, M `27bc3ff`, N `26ac601` | sortie 0 pour chacune |
| `node scripts/controle/check-overlaps.mjs --chantier L`, registre de `affc8ba` puis de `5ffd27f` | sortie 0 ; 0 bloquant ; 3 à examiner : deux `FICHIER_HORS_ATTRIBUTION` des lignes « prévu » de la mission 2 (`src/core/presentations/**`, `src/core/spreadsheets/**`, sans fichier existant, déjà signalés en R2 et R3), CH-37 (confirmé corrigé) ; **« aucun chevauchement trouvé »** |
| `npm run formats:matrice`, `3639216` | sortie 0 (10 tests) ; `git status` vide ; MD5 de `docs/formats/MATRICE.md` `b96d09e2e9e4df691f25fffe88a5a94e` avant et après. Le test de la matrice passe aussi sur les deux fusions à blanc |
| Essais de la revue (`gen/revue-r4-L-essais.test.ts.txt`), code `c07308e` | 12 essais, 12 réussis ; journal `gen/revue-r4-L-essais-c07308e.log` |
| Mutations (`gen/revue-r4-L-mutations.py`), 12 fichiers ciblés, référence 192 tests verts | typecheck vert pour chacune. Détectées : M1, M2, M3, M4, M5, M6, M7, M8, M10. **Non détectée : M5b (R4-L-1).** Non détectée par Vitest, comme attendu : M9 (écran). Informative, non détectée : M11 (exemption étendue aux dossiers imbriqués ; la règle actuelle est ancrée, donc plus stricte) |
| e2e `tests/e2e/formats.spec.ts` avec M9 (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/formats.spec.ts`) | **1 échec** attendu (`formats.spec.ts:50`) ; journal `gen/revue-r4-L-e2e-M9.log` |

## Non vérifié

- **LibreOffice Writer et Word réels** : Writer n'est pas installé (seul le socle `soffice` est présent, sans module
  texte), et il n'y a pas de Word. Restent des hypothèses :
  - la casse des noms de flux (I-2) ;
  - l'ouverture d'un objet incorporé dont le dossier s'appelle `Scripts`, `Basic`, `Dialogs` ou `Configurations2` ;
  - la lecture des propriétés d'un DOCX placées à `Basic/core.xml` ;
  - le comportement devant un manifeste illisible (I-3).
- Les essais B4 à B6 de R3 (limites R3-L-2 et R3-L-3) n'ont pas été rejoués : le code concerné est inchangé
  (`library.ts` et le filtre `/\.xml$/` sont relus). Le texte des limites est conforme à leurs résultats de R3.
- La seconde assertion de l'e2e (`formats.spec.ts:53`, `not.toContainText`) n'a pas été soumise à une mutation.
- `npm run licenses` : non exécuté. `package.json` et `package-lock.json` sont inchangés par rapport à `affc8ba`,
  `5ffd27f` et `a3da923`.
- `npm run verify` sous Windows.

## Demandes au coordinateur

1. **Intégrer L** (tête `3639216`). La fusion est automatique, et la fusion à blanc avec la coordination courante est
   verte (voir le tableau). Après intégration, reprendre les points 3 de la revue R3 :
   - registre : CH-37 → « résolu » ;
   - `TECH.xml` : option `externalDoctype` bornée ;
   - `FMT.matrice` : connecteurs branchés et limites R3-L-2 et R3-L-3 écrites ; report de la matrice dans
     `docs/conception/FORMATS.md` et `STATUS.md` (L-4) ;
   - `UC23.contenu-actif` : bibliothèques liées signalées ;
   - `UC23.formats-odf` : preuve de la relance 4 (`formats-odf.test.ts`, bloc « relance 4 »).
2. **L-5** (toujours « en attente d'une réponse » dans la fiche, absente de `QUESTIONS.md`) :
   - la transcrire avec la règle de la relance 4, en précisant « partie `.xml` illisible » (I-4) ;
   - elle est déjà transmise à N (LIV-20260928-1220-N), et `plan.ts` de N lit `metadata` de façon cohérente.
3. **R4-L-1** : ajouter la ligne de test à la mission 2 de L, ou l'accepter tel quel. Ce n'est pas un préalable à
   l'intégration.
4. **Mission 2** : les deux `FICHIER_HORS_ATTRIBUTION` (`src/core/presentations/**`, `src/core/spreadsheets/**`)
   restent à ajouter à la fiche de L avant son lancement.
5. **Recette LibreOffice** : installer Writer comme outil de recette lèverait les hypothèses de I-2, I-3 et de R3-L-1
   (dossiers d'objets atypiques).

---

Faits vérifiés : [démontré] ou [fait] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse] ou [probable].
Propositions : [proposition]. Journaux de la revue : `scratchpad/gen/revue-r4-L-*`.
