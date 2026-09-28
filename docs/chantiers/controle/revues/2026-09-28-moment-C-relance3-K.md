# Revue indépendante — chantier K (Collaboration), relance 3

Revue faite le 2026-09-28 (11:05Z à 11:25Z), en lecture seule sur le dépôt principal (moment C ciblé, `PROCEDURE.md`).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête `9f89b97`. Tête précédente revue : `3125df3`.
- Commits revus :
  - `a70c21d` : fusion de la coordination `58eb7e5`. Elle est propre : son arbre est identique à celui de `git merge-tree --write-tree 3125df3 58eb7e5` (`9887cde`), et `git diff 58eb7e5 a70c21d` ne touche que des fichiers de K.
  - `4988218` : le code (4 fichiers de code, 1 fichier de test, la fiche).
  - `9f89b97` : la fiche seulement.
- Coordination au moment de la revue : `21af024` au début, puis `d705e04` (intégration de M, poussée pendant la revue). Les deux têtes ont été essayées.

**Mentions utilisées**
- **démontré** : essai exécuté par la revue.
- **lu** : déduit du code, sans essai.
- **probable** : non vérifiable sur la plateforme de la revue.

**Fichier d'essai** : `essais-2026-09-28-relance3-K.test.ts.txt` (essais T1 à T7), à côté de ce rapport. Pour le rejouer, le copier dans `tests/integration/` sous un nom `.test.ts`. Les `expect` y décrivent le comportement observé sur `9f89b97`, pas une exigence.

## Verdict : K peut être intégré en l'état

- Les cinq points demandés (LIV-20260928-1055-K) sont corrigés dans le code.
- Chaque correction est couverte par un test de K qui échoue quand on l'annule, avec une exception : le contrôle des fichiers sources (R2-K-5) n'est testé que pour `meetings.addAttachment`, sur les 14 méthodes concernées (R3-K-1). Le comportement des autres méthodes est démontré par l'essai T1 de la revue.
- Rejeux : S1 à S11 et R0 à R9 donnent tous les résultats corrigés, sans régression.
- `npm run check` et `npm run verify` sont verts sur la branche. `npm run check` est vert sur la fusion d'essai avec `d705e04`.
- Contrôle des chevauchements (P-3) : **aucun chevauchement trouvé**.
  - R2-K-1 est levé : il n'y a plus de seconde implémentation du chemin réel.
  - Les 16 fichiers modifiés appartiennent tous à K.
  - Aucun service d'un autre responsable n'est touché.
- Les constats R3-K-1 à R3-K-6 ne bloquent pas l'intégration.
  - R3-K-2 est **antérieur** aux relances. Il est démontré à l'identique sur `d705e04` sans les relances de K. Il demande une décision de la coordination.

---

## Bloquant

Aucun.

---

## À corriger

### R3-K-1 — R2-K-5 : 13 des 14 méthodes contrôlées sur leur fichier source n'ont aucun test (démontré)

**Où :**
- `src/core/access/catalog.ts`, précision `sources` : lignes 168, 177, 197, 211, 220, 233, 234, 260, 261, 266, 270, 283, 284 et 285.
- Contrôle : `src/backend/modules/access/service.ts:291-299`.
- Seul test : `tests/integration/access-review-r2.test.ts:285-302` (S10, `meetings.addAttachment`).

**Preuve par mutation.** La revue a retiré `sources` de cinq méthodes : `documents.importVersion`, `documents.importFile`, `imports.preview`, `imports.scanDocuments` et `connectors.inspect`.
- Les tests d'accès de K (6 fichiers) : **59 sur 59 réussis**.
- L'essai T1 de la revue échoue. Wes, qui lit et écrit sur Alpha seulement, copie alors le document de Bêta comme nouvelle version d'un document d'Alpha (`importVersion` : `OK`), l'importe (`importFile` : `OK`), le prévisualise, liste le dossier de Bêta et l'examine comme fichier d'échange.

**Comportement actuel correct (T1, démontré) :**
- Source dans Bêta : `FORBIDDEN` pour les 7 méthodes essayées (`importVersion`, `importFile`, `imports.preview`, `imports.execute`, `scanDocuments`, `connectors.inspect`, `connectors.create`).
- Source hors de l'espace, ou document et dossier d'Alpha : aucun `FORBIDDEN`.
- T2 : les 14 paramètres déclarés dans `sources` existent bien dans le schéma de leur méthode.
- T3 : `imports.scanDocuments` sur la racine de l'espace rend `FORBIDDEN`. Le dossier parent de l'espace est permis, et comme l'examen ne descend pas dans les sous-dossiers, il ne liste aucun fichier de l'espace.

**Correction :** reprendre T1 (ou l'équivalent) dans `tests/integration/access-review-r2.test.ts`, au moins pour `documents.importVersion`, `documents.importFile`, `imports.preview`, `imports.scanDocuments` et `connectors.inspect`.

### R3-K-2 — Une méthode de **lecture** écrit à un emplacement choisi dans l'espace : un compte en lecture seule remplace un fichier d'un autre projet ou la base de l'espace (démontré ; antérieur aux relances, hors demande)

**Où :**
- `src/backend/modules/imports/service.ts:696-701` : `exportReport` écrit le compte rendu par `writeFileAtomic` à `targetPath`, sans vérifier que ce chemin est hors de l'espace. Le module appartient à H (clos) ; il n'est pas à K.
- `src/core/access/catalog.ts:265` : `imports.exportReport` est une **lecture** sur la portée du lot.
- Même famille, lu seulement :
  - `studio.exportPack` (`catalog.ts:176`, lecture sur l'espace) remplace un fichier existant avec `overwrite: true` (`src/backend/modules/studio/packs.ts:39`) ;
  - `documents.exportTemplateFile` (`catalog.ts:213`) refuse un fichier existant, mais peut en créer un dans le dossier d'un autre projet (`src/backend/modules/documents/service.ts:850-868`).
- À comparer avec `backup.auditExportCsv`, `backup.create` et `backup.exportData`, qui refusent une destination dans l'espace (`refuseInsideWorkspace`, `src/backend/modules/backup/index.ts:20-26` et `190-197`).

**Essai T6.** Olga n'a que les lectures, attribuées sur Alpha. Écrire sur Bêta lui est refusé (`meetings.addParticipant` : `FORBIDDEN`). Pourtant, `imports.exportReport` d'un lot d'Alpha :
- vers la pièce jointe d'une réunion de Bêta : `OK`, et le fichier contient désormais « Compte rendu d'import… » ;
- vers un nouveau fichier sous `files/documents/…` : `OK` ;
- vers `workspace.sqlite` : `OK`. Le fichier commence par « Compte rendu » au lieu de « SQLite format 3 ». La session ouverte continue sur l'ancien fichier ; l'espace est probablement illisible à sa réouverture.

Même résultat sur la coordination `d705e04` sans les relances de K : le constat est antérieur.

**Pourquoi c'est à corriger :**
- C'est l'envers de R2-K-5 : une écriture, et plus seulement une lecture, passe par une capacité de lecture.
- La limite écrite (`notices[4]`, « un fichier hors de l'espace ne s'ouvre pas… ») ne couvre pas les destinations.

**Correction (décision de la coordination) :**
- (a) soit une précision `destinations` dans le catalogue de K : refuser, sauf « toutes les capacités », une destination dans l'espace, ou exiger l'écriture sur le projet de l'élément ;
- (b) soit un refus des destinations dans l'espace par les modules concernés, comme la sauvegarde. Ces fichiers ne sont pas à K ;
- (c) soit une limite écrite dans `notices[4]` et dans l'ADR-K2.

---

## Mineurs

### R3-K-3 — Le fichier source est contrôlé par la capacité « Ouvrir un fichier de l'espace » et non par la lecture de l'élément : refus et message inexacts pour un rôle personnalisé (démontré, T4)

**Où :** `service.ts:295`. On décide avec la règle de `shell.openPath` (groupe « Fichiers de l'espace »), et le message dit : « appartient à un élément que le compte ne peut pas lire ».

**Essai T4.** Cid détient tout le groupe « Documents des projets » sur Alpha :
- `documents.get` et `documents.pathToOpen` du document d'Alpha : `OK` ;
- `documents.importVersion` depuis la version de ce même document : `FORBIDDEN`, avec le message « …n'a pas la permission « Ouvrir un fichier de l'espace » sur le projet « Alpha »… » ;
- depuis un fichier externe : `OK`.

Les préréglages ne sont pas touchés : ils contiennent tous la nature « lecture ». À corriger dans le message, ou à écrire dans l'aperçu.

### R3-K-4 — Le refus d'un fichier source révèle le nom d'un projet que le compte ne voit pas (démontré, T5 ; antérieur pour les autres refus)

**Message rendu à Wes** (qui ne voit pas Bêta dans `projects.list`) : « …sur le projet « Bêta » (type « document ») — accordée seulement sur le projet « Alpha » ». Les détails contiennent aussi l'identifiant du projet de Bêta et celui de l'élément. Le refus est tracé dans l'historique de Bêta.

C'est le texte commun des refus (`src/core/access/decision.ts:251`) : c'était déjà le cas pour `shell.openPath` et pour tout refus visant un élément d'un autre projet. À masquer, ou à écrire comme limite.

### R3-K-5 — Renommage : un nom utilisé comme **titre** d'objet n'est pas détecté (démontré, T7)

**Où :** `service.ts:387-391`. `nameUsedInItems` ne parcourt que `items.fields`. Or une règle peut porter sur `title` (`src/core/domain/conditions.ts:31`), et `bindMe` remplace `@moi` dans toute condition.

**Essai T7.** Gil, gestionnaire des comptes sans « toutes les capacités » :
- renomme Dan en « Zoé », titre d'un objet : `OK` ;
- le renomme en « Yann », valeur d'un champ : `FORBIDDEN`, comme prévu ;
- le renomme en « yann » : `OK`. Ce cas est sans effet, car la comparaison respecte la casse.

L'effet n'existerait que si Dan recevait ensuite une règle `title = @moi`, ce qui relève déjà de la limite R1-K-7.

### R3-K-6 — Textes et essai (lu)

- **Fiche, ADR-K2, l. 333** : la limite R2-K-3 dit « (donc examinable, jamais ouvert) ». Or un chemin `\\localhost\C$\…` vu hors de l'espace est aussi **copiable** par les 14 méthodes à fichier source. `notices[4]` le dit correctement (« examiné ou copié »).
- **Catalogue** (`catalog.ts:357`, `scopeText`) : il ne mentionne pas le contrôle du fichier source des 14 méthodes. Seule `notices[4]` en parle.
- **Essai S9** (`tests/integration/access-review-r2.test.ts:276-277`) : il affiche encore le classement de l'ancienne règle supprimée (`!rel || rel.startsWith('..')`), sans assertion. Ce n'est pas du code du produit, mais le résultat affiché induit en erreur. Il faut le retirer ou le libeller « ancienne règle ».

---

## Vérifié sans constat

### 1. Les cinq points demandés, correction par correction

La revue a annulé chaque correction dans une copie jetable, puis lancé les tests d'accès de K : `tests/unit/access.test.ts` et `tests/integration/{access,access-delegation,access-review-r1,access-review-r2,api-guard}.test.ts`, soit 59 tests.

| Point | Correction (lu) | Correction annulée | Tests de K |
|---|---|---|---|
| R2-K-1 | `relativeFile` appelle `relativeWithin` (`service.ts:148`) ; `relativeToWorkspace` supprimée | ancienne fonction remise | **S8 échoue** (« ..x » redevient hors de l'espace) |
| R2-K-2 | filtre de `history.list` (`service.ts:365-376`) : lecture du projet, sinon décision sur l'objet du même projet (type, objet, sujet) | ancien filtre | **S6 échoue** |
| R2-K-4 | « toutes » exigée si le compte détient `@moi` **ou** si le nom est déjà utilisé (`service.ts:583-593`) | ancienne règle (`!self`) / sans le contrôle du nom / sans le contrôle `@moi` | **S7 échoue** dans les trois cas |
| R2-K-5 | boucle `sources` (`service.ts:291-299`), 14 méthodes | boucle retirée | **S10 échoue** ; voir R3-K-1 pour les 13 autres méthodes |
| R2-K-6 | `notices[4]` et `targetRuleText` (`targets.ts:218`) : modèle connu hors projet accordé par une lecture sur n'importe quelle portée | texte | sans objet (conforme à S8 : `openTemplate` rend `UNSUPPORTED`, `inspectTemplate` rend `OK`) |
| R2-K-3 | limite dans `notices[4]`, l'ADR-K2 et le compte rendu | texte | sans objet (voir R3-K-6) |
| R2-K-7 | absorbé par R2-K-1 | — | S8 : `inspectDotX` rend `FORBIDDEN` et `relDotX` vaut `..x/f.docx` |

Le compte rendu de K sur ses essais est exact : `diff` entre les essais de la revue 2 et `access-review-r2.test.ts` ne montre que des assertions ajoutées et l'import de `relativeWithin`. Aucun essai n'est affaibli.

### 2. Rejeu des essais précédents

**S1 à S11** (`essais-2026-09-28-relance2-K.test.ts.txt`, identique à `gen/essais-revue-R2-K.test.ts.txt`) : 11 sur 11 réussis.
- Une seule adaptation, en S8 : `svc.relativeToWorkspace(dir, dotx)` est remplacé par `relativeWithin(dir, dotx)`, avec l'import correspondant, car la fonction a été supprimée.
- S1, S2, S3 : inchangés, l'anti-blocage tient.
- S4 : le propriétaire peut tout faire.
- S5 : le mode individuel est inchangé avant et après le retour.
- S6 : Tia, Oli et Rex voient 2 événements, comme le propriétaire ; `history.list({projectId})` leur rend `FORBIDDEN` ; Lou en voit 8.
- S7 : `OK`, `OK`, `OK`.
- S8 : voir le point 1.
- S10 : `FORBIDDEN` et `FORBIDDEN`.
- S11 : 5 fois `FORBIDDEN`, aucune erreur interne.

**R0 à R9** (`essais-2026-09-28-relance1-K.test.ts.txt`, identique à `gen/rejeu-essais-relance1-K.test.ts.txt`), rejoués sans modification : 7 échecs attendus (R1, R1b, R2, R3, R4, R5, R9 : assertions de l'ancien comportement, donc les corrections tiennent) et 4 réussites (R0, R6, R7, R8). C'est la même répartition qu'en relance 2.
- R0 sur la branche : 195 méthodes, dont 174 précisées, 21 toujours permises et 0 sous la règle par défaut.

**Sur la fusion d'essai avec `d705e04`**, les rejeux et T1 à T7 donnent les mêmes résultats. R0 y passe à 215 méthodes, dont **20 sous la règle par défaut** : ce sont les méthodes ajoutées par M (voir les demandes).

**Autres essais (T7, démontré).** Pour Tia, `history.list` d'un document d'Alpha (autre type) rend `FORBIDDEN`. Pour Rex, l'historique d'un objet dont il n'est pas responsable rend `FORBIDDEN`. Le filtre élargi n'ouvre donc rien au-delà de l'objet lisible.

### 3. R2-K-1 : plus de seconde règle

- `grep -rn "realpathSync\|path.relative\|relative(" src/backend/modules/access src/core/access` : **aucun résultat**. Il n'y a plus non plus d'import `node:fs` ou `node:path` dans ces deux dossiers.
- Dans le diff de K (`a70c21d..9f89b97`), les seuls `relative(` et `startsWith('..')` restants sont dans l'essai S9 (voir R3-K-6).
- `src/backend/util/paths.ts` n'est pas modifié par K : `git diff origin/claude/cool-curie-c6snmd 9f89b97 -- src/backend/util/` est vide, et le seul commit qui l'atteint est la fusion `a70c21d`, qui apporte `58eb7e5` de la coordination.

### 4. Chevauchements

**Fichiers modifiés.** `git diff --name-only origin/claude/cool-curie-c6snmd...origin/claude/chantier-k-collaboration` donne 16 fichiers, tous dans les attributions de K (fiche, l. 102-110 ; registre, ligne `UC36.comptes-droits`) :
- `docs/chantiers/K-collaboration.md` ;
- `src/backend/modules/access/{index,service}.ts` ;
- `src/core/access/{catalog,decision,delegation,index,targets}.ts` ;
- `src/core/contracts/api/access.ts` ;
- `src/renderer/features/access/PermissionsTable.tsx` ;
- `tests/e2e/access.spec.ts` ;
- `tests/integration/access{,-delegation,-review-r1,-review-r2}.test.ts` ;
- `tests/unit/access.test.ts`.

**Aucun service ou contrat de `meetings`, `documents`, `connectors`, `imports`, `backup`, `studio` ou `extensions` n'est touché.** R2-K-5 est fait entièrement par la précision `sources` du catalogue de K (RC-03 : précisions tenues par K seul) et par le contrôle du module `access`.

**Contrôle automatique.** `node scripts/controle/check-overlaps.mjs --chantier K`, lancé depuis la branche puis depuis la coordination `d705e04` : sortie 0, **aucun chevauchement trouvé**. On y trouve 0 bloquant nouveau, 0 bloquant connu et 1 point à examiner, CH-35 (« corrigé sur branche » chez N).

**Conclusion sur CH-35.** `decision.ts`, `delegation.ts` et `index.ts` sont inchangés depuis `3125df3`. `intersectScope`, `scopeCovers`, `EffectiveScope` et `scopeText`, que N importe, ne bougent pas. Le seul ajout partagé est le champ facultatif `sources` de `CapabilityPrecision`, que N n'utilise pas. Enfin, `git merge-tree` de K avec N (`e9030c8`) se fait sans conflit.

**Branches voisines.**
- L (`7c0d97e`) ajoute `src/backend/modules/documents/access.ts` (crochet `resolveAccessTarget`, K-3). Il traite des **identifiants** (`documentId`, `versionId`, `templateId`), pas des chemins : ce n'est pas une seconde implémentation de R2-K-5.
- `git merge-tree` de K avec L se fait sans conflit.

### 5. Fusion à blanc

- `git merge-tree --write-tree origin/claude/cool-curie-c6snmd origin/claude/chantier-k-collaboration` : sortie 0, **aucun conflit**, avec `21af024` (arbre `8e4ae85`) comme avec `d705e04` (arbre `4304e57`).
- Fusion d'essai complète avec `d705e04`, qui contient M, dans un arbre jetable (`git merge --no-commit`, rien poussé) :
  - `npm run check` : sortie 0 ;
  - typage et frontières conformes, contrôle statique « aucun chevauchement » ;
  - vitest : **955 réussis**, 4 ignorés (89 fichiers, 1 ignoré).

### 6. Fiche et journal

- Les deux entrées du journal concordent avec les commits :
  - 10:54Z, avec la fusion `a70c21d` (10:54:26Z) ;
  - 11:01Z, avec `4988218` (11:01:27Z).
- `notices[0]` correspond au code. L'ADR-K2 (renommage, l. 347 ; fichiers sources et limites, l. 326-334) aussi, sauf ce qui est dit en R3-K-6.
- « Questions : aucune nouvelle » : exact, les demandes K-1 à K-7 sont inchangées.
- Chiffres annoncés par K (vitest 853 réussis, 4 ignorés ; Playwright 52) : **confirmés** (voir les commandes).

---

## Commandes et résultats

Il y avait trois copies jetables : `revue-k3` (`9f89b97`), `revue-k3-essais` (`9f89b97`, mutations et essais) et `revue-k3-fusion` (`d705e04` et fusion d'essai). Toutes trois sont supprimées à la fin.

| Commande | Résultat |
|---|---|
| `npm run check` (copie `9f89b97`) | sortie 0 ; typage OK ; frontières conformes ; contrôle statique « aucun chevauchement » ; vitest **853 réussis, 4 ignorés** (83 fichiers réussis, 1 ignoré) |
| `npm run verify` (copie `9f89b97`, xvfb par `scripts/run-e2e.mjs`) | sortie 0 ; même vitest (853 et 4) ; Playwright **52 réussis** (4,8 min), dont `access.spec.ts` |
| `npm run check` sur la fusion d'essai `d705e04` + K | sortie 0 ; vitest **955 réussis, 4 ignorés** |
| `git merge-tree --write-tree` avec `21af024` et `d705e04` | sortie 0, aucun conflit |
| `node scripts/controle/check-overlaps.mjs --chantier K` (branche, puis coordination) | sortie 0, « aucun chevauchement trouvé » ; 1 point à examiner (CH-35), conclu au point 4 |
| `grep -rn "realpathSync\|path.relative\|relative(" src/backend/modules/access src/core/access` | aucun résultat |
| rejeu R0 à R9 et S1 à S11 | voir le point 2 |
| mutations des corrections (6 fichiers de tests d'accès, 59 tests) | voir le point 1 ; `sources` retiré de 5 méthodes : 59 sur 59 réussis (R3-K-1) |
| essais T1 à T7 (`9f89b97`, puis fusion d'essai) | 7 sur 7 réussis (constats) ; T1 et T6 aussi sur `d705e04` seul : T1 accorde les 5 copies depuis Bêta (problème d'origine) et T6 est identique (antérieur) |

Journaux dans `gen/` : `revue-r3-K-*.log` et `.txt`, ainsi que le script de mutation `revue-r3-K-mutate.py`.
- Ils ont d'abord été écrits sous des noms génériques (`check.log`, `verify.log`, `r3.log`, `mutate.py`), puis renommés.
- Leur contenu confirme qu'ils viennent de cette revue.
- La revue ne peut pas exclure qu'un fichier de même nom ait existé avant dans ce dossier partagé.

---

## Non vérifié

- **Windows et macOS réels** :
  - comportement de `realpathSync.native` (8.3, `\\?\`, `subst`, casse) ;
  - exactitude des limites écrites par K pour `\\localhost\C$` et le lecteur substitué. K écrit « vu hors de l'espace » ; `realpathSync.native` résout probablement `subst`, ce qui rendrait la limite seulement prudente.
- **e2e sur la fusion d'essai** : seul `npm run check` y a été lancé.
- `npm run licenses` : non lancé, car K ne change pas les dépendances (`package.json` et `package-lock.json` intacts).
- **Méthodes à fichier source** `backup.inspect`, `studio.readPack`, `extensions.inspect`, `documents.importTemplate`, `documents.importTemplateVersion` et `connectors.update` : lues, et paramètres vérifiés par T2, mais non essayées.
- **Méthodes à destination** : `studio.exportPack` (avec `overwrite`) et `documents.exportTemplateFile`, lues seulement (R3-K-2).
- **Chemin source relatif sous Electron** : lu seulement. Le contrôle (`resolve`) et les services résolvent tous deux par rapport au dossier courant du processus ; aucune divergence vue.

---

## Demandes au coordinateur

1. **R3-K-2 : décision.**
   - Options : contrôler les chemins de destination (précision de K, ou refus dans les modules comme `refuseInsideWorkspace` de la sauvegarde), ou écrire la limite.
   - Constat antérieur aux relances, présent sur l'assemblage `d705e04`.
   - Une méthode de lecture (`imports.exportReport`) remplace `workspace.sqlite` ou un fichier d'un projet non lisible.
2. **R3-K-1** : demander à K d'ajouter les essais des autres méthodes à fichier source. T1 peut servir de base.
3. **Méthodes ajoutées par M** : après intégration, 20 méthodes relèvent de la règle par défaut (écriture, espace, permission explicite) : `connectors.catalog`, `connectors.setSecret`, `connectors.clearSecret`, `connectors.testRemote`, `connectors.setPolicy`, `connectors.run` et `providers.*`. C'est prudent, mais un rôle ordinaire ne peut plus les utiliser : il faut les faire préciser par K (R-31).
4. **Hors périmètre de K (fichier de la coordination)** : `connectors.create` avec `kind: 'spreadsheet'` sans `spreadsheet` rend `INTERNAL` (TypeError, `src/backend/modules/connectors/service.ts:283`, `p.spreadsheet!`), alors que le schéma accepte l'appel. Démontré dans T1, avec le compte Wes (lecture et écriture sur Alpha), pour une source hors de l'espace et pour une source d'Alpha. Le contrôle d'accès passe, et le service échoue ensuite.
5. **Mineurs R3-K-3 à R3-K-6** : à confier à la prochaine relance de K. Aucun n'empêche l'intégration.
6. **CH-35** : rien de nouveau du côté de K (point 4) ; « résolu » à l'intégration de N vérifiée, comme prévu.

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
