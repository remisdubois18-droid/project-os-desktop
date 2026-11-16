# D235-MODELE-ANCIEN-FORMAT — modèle importé dans un ancien format jamais converti à travers un lien

- **UC** : UC-23 (import d'un modèle et d'une version), UC-24.
- **Portée** : un modèle importé dans un ancien format (`.doc`, `.dot`, `.xls`, `.xlt`, `.xlsb`, `.ppt`, `.pot`, `.pps` : table `LEGACY_FORMATS`), par `documents.importTemplate` ou `documents.importTemplateVersion`, depuis le « Dossier des documents » ou le dossier de l'espace. Aussi, par décision d’ORCH (D-235, choix 4), l’inspection d’un fichier avant l’import d’un modèle (`documents.inspectFile`), tous formats. Les écrans ne changent pas.
- **État** : « prévu » (moment A, D-235). Passe à « actif » au lancement, juste après le versement de ce moment A.
- **Branche** : `claude/d235-modele-ancien-format`. Une session de développement en arbre isolé ; niveau annoncé par ORCH ; un relecteur adverse.
- **Base** : `integ-g48`, tête `23e06b32` (relue le 2026-11-16 ; `D234-IMPORT-DOCUMENT-SANS-LIEN` intégrée en `5493c93d`).
- **Statut visé** : « intégré (Linux) », jamais « vérifié ». La partie Windows n'est éprouvée qu'à la troisième recette Windows.
- **Tranche courte** : elle n'écrit aucune nouvelle lecture ni copie ; elle fait passer deux gestionnaires par l'aide existante. Contexte : fiches `D234-IMPORT-DOCUMENT-SANS-LIEN` et `D231-MODELES-SANS-LIEN`.

## Décision

### Décisions du propriétaire (texte exact, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`)

- **Section D-226, point 8** : « [Répondu le 2026-11-15, D-229 (même réponse) : option (a), tranche `D229-COPIES-SANS-LIEN` lancée] » ; option (a) : « (a) **étendre le refus du lien à toutes les copies de travail** (lecture de l’empreinte, copie en version et remise en écriture refusent un lien ; un essai DOCX « copie remplacée par un lien → aucune version » d’abord rouge) ». Les modèles en relèvent depuis D-231 (`D231-MODELES-SANS-LIEN`, « Décision »).
- **Section D-234, point 11** (pour information, texte versé par ORCH sous la décision ci-dessus) : « **Modèle dans un ancien format encore lu à travers un lien** (D-234, trouvé en préparant la tranche) — UC-23, UC-24 — un modèle importé dans un ancien format (`.doc`, `.xls`…) depuis le « Dossier des documents » est encore converti à travers un lien. Il relève de votre décision du point 8 (option (a)) ; ORCH le fermera de la même façon, sous cette décision, par une tranche courte préparée après l’intégration de `D234-IMPORT-DOCUMENT-SANS-LIEN` (elle réutilise sa copie contrôlée), avant la troisième recette Windows — source : `docs/chantiers/D234-IMPORT-DOCUMENT-SANS-LIEN.md` (« Points ouverts à ORCH »). Renvoi de la fiche : IMP-4. »
- Rien d'autre n'est décidé par le propriétaire pour cette tranche.

### Choix d'ORCH (réversibles ; jamais des décisions du propriétaire)

1. **Même enveloppe que les documents** (choix d'ORCH, réversible) : les deux gestionnaires de modèles appellent `withChosenSourceCopy` pour un ancien format, exactement comme `documents.importFile` (`index.ts` l. 232) ; les autres formats de modèle gardent leur chemin d'aujourd'hui (contrôle au service par `storeTemplateFile` et `readChosenSource`). Rejeté : une copie propre aux modèles (seconde implémentation, CH-12) ; envelopper tous les formats (changerait le texte d'une ouverture impossible pour un `.docx`, hors de cette tranche).
2. **Ouverture impossible sous la racine, ancien format seulement** (choix d'ORCH, réversible) : `NOT_FOUND` « Fichier introuvable ou illisible. », texte rendu par `withChosenSourceCopy` (même texte que pour un ancien format importé comme document, D-234 point 9). Aujourd'hui, la conversion lève l'erreur du système (copie par `copyFileSync`). Pour un modèle `.docx`, l'erreur reste « Erreur interne inattendue » (défaut connu, point ouvert 1).
3. **Dossier de travail de genre `import`** (choix d'ORCH, réversible) : la copie privée vit dans `project-os-import-document-…` ; si son retrait échoue, le journal du poste parle d'une « copie du fichier importé ». Aucun paramètre ajouté à `withChosenSourceCopy`.

4. **Inspection avant l'import d'un modèle incluse** (décision d'ORCH, D-235, choix réversible ; sur le constat voisin du moment A) : sous une racine, `documents.inspectFile` passe par la même enveloppe, `withChosenSourceCopy`, pour **tous** les formats. Pour un ancien format, la conversion se fait ensuite sur la copie. Pour un format ordinaire, l'inspection lit la copie contrôlée : c'est la lecture contrôlée existante (`stageChosenImport` et `stageChosenSource` sur `withChosenSource`), jamais une seconde copie (CH-12). Hors des racines, rien ne change. Le texte de refus est celui des modèles.

## Constat (vérifié par lecture sur `23e06b32`)

Chemin exact d'un `.doc` choisi sous le « Dossier des documents », qui est un lien vers un fichier hors de l'espace (ou qui se trouve sous un dossier lié) :

1. `src/backend/modules/documents/index.ts` l. 161-162, gestionnaire `documents.importTemplate` : `withImportableSource(p.sourcePath, (sourcePath, c) => d().importTemplate({ ...p, sourcePath, … }))`, sans contrôle préalable. Même chose l. 182-185 pour `documents.importTemplateVersion`, après `requirePoint`.
2. `src/backend/modules/documents/conversions.ts` l. 238-253, `withImportableSource` : `LEGACY_FORMATS['.doc']` existe, donc `requireConverter`, puis `convertFile(converter.path, sourcePath, legacy.filter, what)` (l. 244) sur le **chemin choisi**.
3. `src/backend/modules/documents/converter.ts` l. 311-336, `convertFile` : `copyFileSync(source, input)` (l. 318) **suit le lien** et copie le fichier visé dans le dossier de travail du convertisseur ; le convertisseur produit le `.docx`.
4. `conversions.ts` l. 248-249 : le résultat est écrit dans `project-os-converti-…/<nom>.docx` (dossier temporaire du système), puis `fn(converted, …)` : le service reçoit ce chemin.
5. `src/backend/modules/documents/service.ts` l. 1718-1734 (`importTemplate`), puis `storeTemplateFile` l. 1300-1343 : `chosenRootPlace(chosenPath)` (l. 1323) rend `null`, car le fichier converti n'est sous aucune racine ; la lecture se fait par `readNoFollow(chosenPath, limit, 'Le fichier', false)` (l. 1343). Le contrôle `chosenSourceLink` et `readChosenSource` ne sont jamais atteints. Même chose pour `importTemplateVersion` (l. 1892-1905).

Résultat : le contenu d'un fichier hors de l'espace, atteint par un lien posé dans le « Dossier des documents », entre dans l'espace comme modèle (ou version de modèle), puis est répliqué. Pour un document, le même chemin est fermé depuis D-234 par `withChosenSourceCopy` (`service.ts` l. 1594-1602 ; `stageChosenImport` l. 1572-1581) ; le commentaire de `withChosenSourceCopy` (l. 1592-1593) l'écrit : « Les modèles importés dans un ancien format ne passent pas par ici (point ouvert à ORCH). ». L'essai K2 de `tests/integration/d234-import-document-sans-lien.test.ts` (l. 1051) fixe le défaut voisin des `.docx` (« Erreur interne inattendue »).

**Inspection (`documents.inspectFile`)**, appelée par l'écran avant l'import d'un modèle (`TemplatesPage.tsx` l. 48, `TemplateFileActions.tsx` l. 134, `replace-draft.ts` l. 36) :

- `index.ts` l. 163 : `withImportableSource(p.sourcePath, (sourcePath, c) => … d().inspectFile(sourcePath) …)` ; pour un ancien format, la conversion lit le chemin choisi par `copyFileSync` (points 2 et 3 ci-dessus) ;
- `service.ts` l. 1757-1762, `inspectFile` : `fileSize(sourcePath)` (`statSync`, l. 277, suit les liens), puis `adapter.inspect(sourcePath)`, qui lit le fichier par son chemin en suivant les liens. Aucun contrôle de place.

Résultat : les emplacements, les problèmes, les métadonnées identifiantes et le contenu actif d'un fichier hors de l'espace sont rendus à l'écran ; pour un ancien format, le convertisseur est lancé sur ce fichier. Rien n'est rangé.

## Résultat attendu

- **Sous une racine** (le « Dossier des documents », réglé ou `files/documents`, ou le dossier de l'espace, par le texte ou par le chemin réel, `chosenRootPlace`), pour un ancien format, `documents.importTemplate` et `documents.importTemplateVersion` passent par `withChosenSourceCopy(p.sourcePath, chain)`. `chain` est la chaîne d'aujourd'hui (`withImportableSource` puis le service). Le convertisseur ne reçoit que la copie contrôlée. Il n'y a **aucune seconde copie contrôlée** (CH-12) : la seule est celle de `stageChosenImport` et `stageChosenSource`, que le gestionnaire appelle sans la modifier.
- **Refus, avant tout lancement du convertisseur**, avec les textes des modèles (refus par défaut de `withChosenSource`, mot pour mot) : fichier lié ou dossier lié → `CONFLICT` « Le fichier choisi est un lien, ou se trouve dans un dossier qui est un lien (« <nom> ») : Project OS ne le suit pas et n’a rien importé. Choisissez le fichier à son emplacement réel. » ; second nom → `CONFLICT` « Le fichier choisi a un autre nom ailleurs sur le disque (lien physique) : Project OS n’a rien importé. Retirez l’autre nom ou choisissez une copie du fichier, puis réessayez. » ; fichier changé → `UNSUPPORTED` « Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez. » ; lien posé entre la marche et l'ouverture (`ELOOP`) → `CONFLICT` « Un lien a pris la place du fichier pendant l’opération : Project OS ne le suit pas et n’a rien écrit. Réessayez. » ; dossier choisi → `VALIDATION` « Le chemin indiqué n’est pas un fichier. » ; ouverture impossible → `NOT_FOUND` « Fichier introuvable ou illisible. » (choix 2). Dans tous ces cas : aucun modèle, aucune version, aucune opération enregistrée, aucun reste dans les dossiers de travail.
- **Cas sain sous une racine** : même modèle qu'aujourd'hui (format, nom du fichier `.docx`/`.xlsx`/`.pptx`, empreinte, description ou note « Converti depuis « <nom d'origine> » par … »), identique au même fichier choisi hors de la racine.
- **Hors des racines, rien ne change** : `chain(p.sourcePath)` direct (l'aide rend `task(sourcePath)`). Un lien choisi ailleurs est suivi comme aujourd'hui (D-234 point 10).
- **Inspection** (choix 4) : le gestionnaire `documents.inspectFile` devient `documents.withChosenSourceCopy(p.sourcePath, (path) => withImportableSource(path, …inspectFile…))`, pour tous les formats (`const documents = d()` avant l'attente). Sous une racine, les refus, textes et codes sont ceux de l'import (ci-dessus), avant toute inspection et avant tout lancement du convertisseur. Le fichier sain donne la même inspection qu'aujourd'hui, car la copie porte le même nom. Hors des racines, l'appel est le même qu'aujourd'hui. `inspectFile` du service n'est pas modifiée.
- **`importTemplateVersion`** : `requirePoint` reste le premier geste, avant toute lecture ; le contrôle du format (« même format que le modèle ») reste au service.
- Les extensions sont comparées en minuscules (`extname(p.sourcePath).toLowerCase()`, comme `withImportableSource`) : `PIECE.DOC` est traité comme `.doc`.
- `tests/integration/d231-modeles-sans-lien.test.ts` et `tests/integration/d234-import-document-sans-lien.test.ts` ne sont **pas modifiés** et restent verts.

## Fichiers attribués

- `src/backend/modules/documents/index.ts` (seulement les gestionnaires `documents.importTemplate`, `documents.importTemplateVersion` et `documents.inspectFile` ; aucune importation ajoutée : `extname` et `LEGACY_FORMATS` sont déjà importés)
- `src/backend/modules/documents/service.ts` (seulement le commentaire de `withChosenSourceCopy`, phrase « Les modèles importés dans un ancien format ne passent pas par ici », mise à jour ; aucune ligne de code de ce fichier)
- `tests/integration/d235-modele-ancien-format.test.ts` (nouveau)

Appelées sans être modifiées : `inspectFile` (service), `withChosenSourceCopy`, `stageChosenImport`, `stageChosenSource` (ligne `UC26.import-document-sans-lien`), `withChosenSource`, `chosenRootPlace` (ligne `TECH.lecture-source-choisie` : **non touchée**), `withImportableSource`, `conversionNote`, `convertFile`, `importTemplate`, `importTemplateVersion`, `storeTemplateFile`, `readChosenSource` (titulaires inchangés).

## Essais (d'abord rouges sur `23e06b32`, journal joint)

Nouveau fichier `tests/integration/d235-modele-ancien-format.test.ts`. Il reprend les aides de l'essai D234 (crochet `openSync` de `node:fs`, `linkRefusal`/`hardLinkRefusal`, `redirectTmp`, `writeFakeConverter` avec la variable existante `PROJECT_OS_CONVERTER`, espion `converterProcess.spawn`), recopiées dans le nouveau fichier : l'essai D234 n'est pas modifié. Un crochet de plus, propre à ce fichier : `vi.mock` de `converter.ts`, qui enveloppe `convertFile` (chemin reçu noté, rappel `beforeConvert` appelé une fois). Chaque cas joue `importTemplate` puis `importTemplateVersion` (sur un modèle `.docx` déjà importé hors de la racine, même format après conversion). Après un refus, l'essai vérifie : liste des modèles et des versions inchangée, aucune opération, `spawn` jamais appelé, aucun dossier `project-os-import-document-*`, `project-os-converti-*` ni `project-os-modele-*` restant.

| Id | Cas | Attendu | Rouge sur la base |
|---|---|---|---|
| A1 | `.doc` sous `files/documents`, lien de fichier vers un `.doc` hors de l'espace | `CONFLICT`, texte du lien (nom du fichier) | importé (convertisseur lancé) |
| A2 | `.xls` (octets de `tableur/note.xlsx` du corpus, comme `legacyFile` de `formats-binaires`) sous un dossier lié (dossier sous `files/documents` → dossier hors de l'espace) | `CONFLICT`, texte du lien (nom du dossier) | importé |
| A3 | `PIECE.PPT` (octets de `presentation/note.pptx` du corpus ; sinon `VALIDATION`), en majuscules, lien sous le dossier de l'espace (seconde racine) | `CONFLICT` | importé |
| A4 | dossier des documents réglé par un lien, `.doc` choisi par le chemin réel, dossier lié dessous | `CONFLICT` | importé |
| B1 | second nom : `.doc` sous la racine, lien physique d'un fichier hors de l'espace (`it.skipIf(hardLinkRefusal)`) | `CONFLICT`, texte du second nom | importé |
| B2 | second nom posé juste après l'ouverture (`afterOpen`) | `CONFLICT`, texte du second nom | importé |
| C1 | `.doc` sous la racine, ouverture qui lève `EACCES` puis `EBUSY` | `NOT_FOUND` « Fichier introuvable ou illisible. », convertisseur jamais lancé | erreur du système |
| D1 | **hors racine inchangé** : lien `.doc` hors des racines vers un fichier sain | importé, description « Converti depuis « x.doc » … », `withChosenSourceCopy` sans copie (aucune ouverture `wx` d'une copie privée) | vert (non-régression) |
| D2 | `.doc` sain sous la racine et le même fichier, copié, hors de la racine | même format, même nom de fichier, même empreinte, même description et même note de version ; chemin choisi ouvert une seule fois ; aucun reste | vert sur la base ; ouverture comptée : rouge (aucune ouverture par `openSync` aujourd'hui) |
| E1 | `.doc` sain sous la racine : chemin reçu par `convertFile` | sous le dossier `project-os-import-document-…`, jamais le chemin choisi ni un chemin sous une racine | rouge |
| E2 | `.doc` sain sous la racine ; `beforeConvert` remplace le fichier du chemin choisi (renommage d'un autre fichier, « motautre ») | le modèle rangé porte l'empreinte des octets d'origine, jamais ceux de « motautre » | rouge |
| F1 | `.docx` sous la racine, ouverture qui lève `EACCES` (modèle ordinaire) | toujours `INTERNAL` (frontière : rien ne change pour les formats ordinaires) | vert |
| I1 | inspection : `.docx` lié sous `files/documents` (fichier hors de l'espace qui porte une métadonnée identifiante) | `CONFLICT`, texte du lien ; rien de ce fichier n'est rendu | inspection du fichier visé rendue |
| I2 | inspection : `.odt` sous un dossier lié du dossier de l'espace | `CONFLICT` | inspection rendue |
| I3 | inspection : `.doc` lié sous la racine | `CONFLICT`, convertisseur jamais lancé | convertisseur lancé, inspection rendue |
| I4 | inspection : second nom (lien physique) d'un `.docx` hors de l'espace | `CONFLICT`, texte du second nom | inspection rendue |
| I5 | inspection : `.docx` et `.doc` sains sous la racine, comparés au même fichier hors de la racine | même résultat (`format`, `slots`, `identifying`, `activeContent`, `convertedFrom`) ; chemin choisi ouvert une seule fois ; aucun reste | rouge pour `.doc` seulement ; `.docx` : 1 ouverture sur la base et après (`ZipReader.open`) ; la mutation 11 en donne 2 |
| I6 | inspection : lien `.docx` hors des racines (non-régression) | inspection du fichier visé, comme aujourd'hui | vert |
| G1 | Windows simulé (`NO_FOLLOW_OPEN.flag = 0`, `COPY_PLACE.platform = 'win32'`) : A1, A2 et I1 | `CONFLICT`, convertisseur jamais lancé | rouge |

`it.skipIf(linkRefusal !== null)` là où un lien ne peut pas être créé ; attentes portables sous Windows. Non-régression : `d231-modeles-sans-lien`, `d234-import-document-sans-lien` (dont K2 l. 1051 et I l. 742-771), `formats-binaires` (FMT-5 : imports de modèles `.doc`, `.dot`, faux `.ppt`, convertisseur absent) restent verts sans modification.

## Mutations à tuer (une par journal rouge, avec la différence observée)

| # | Mutation | Essai qui la tue | Différence observée |
|---|---|---|---|
| 1 | `documents.importTemplate` sans `withChosenSourceCopy` (retour au code de la base) | A1 | modèle créé, `spawn` appelé, au lieu de `CONFLICT` |
| 2 | même chose pour `documents.importTemplateVersion` seulement | A1 (partie version) | version 2 créée au lieu de `CONFLICT` |
| 3 | condition sans `toLowerCase()` | A3 | `PIECE.PPT` importé (pas de copie contrôlée, la conversion suit le lien) |
| 4 | condition `ext === '.doc'` à la place de `LEGACY_FORMATS[ext] !== undefined` | A2 | `.xls` lié importé |
| 5 | condition toujours vraie (tous les formats par la copie) | F1 et K2 de l'essai D234 (l. 1051) | `NOT_FOUND` au lieu de `INTERNAL` pour un `.docx` |
| 6 | `withChosenSourceCopy(p.sourcePath, () => chain(p.sourcePath))` (la conversion repart du chemin choisi) | E1, E2 | `convertFile` reçoit le chemin choisi ; empreinte de « motautre » rangée |
| 7 | `withChosenSourceCopy` appelé avant `requirePoint` dans `importTemplateVersion` | essai H : point injoignable (`requirePoint` refuse, `CONFLICT`), `.doc` sain sous la racine | une ouverture du chemin choisi (`hook.opens` = 1) au lieu de 0 avant le refus du point |
| 8 | seconde copie propre aux modèles (`copyFileSync` du chemin choisi dans un dossier privé, puis `chain`) | A1, B1 | lien suivi : modèle créé au lieu de `CONFLICT` |
| 9 | `documents.inspectFile` sans `withChosenSourceCopy` (code de la base) | I1, I3 | inspection du fichier visé rendue ; `spawn` appelé |
| 10 | inspection enveloppée seulement pour un ancien format (condition `LEGACY_FORMATS`) | I1, I2, I4 | `.docx` et `.odt` liés inspectés |
| 11 | inspection de `p.sourcePath` au lieu de la copie (`withChosenSourceCopy(p.sourcePath, () => …inspectFile(p.sourcePath))`) | I5 (ouverture comptée) et une variante d'E2 : le fichier du chemin choisi est remplacé juste avant l'inspection | l'inspection rend les emplacements du fichier de remplacement |

Ajouter à la table l'essai **H** (mutation 7) : `importTemplateVersion` d'un `.doc` sain sous la racine, espace partagé dont le point est injoignable (même montage que l'essai hors ligne de `tests/integration/doc-modeles-deux-postes.test.ts` l. 210) : refus du point, chemin choisi jamais ouvert. Si ce montage ne peut pas être repris tel quel, la session l'écrit dans sa livraison et la mutation 7 reste un point ouvert (jamais un essai simulé).

## Commandes à exécuter et à rendre

Dans l'arbre de la session :

- `npx vitest run tests/integration/d235-modele-ancien-format.test.ts` : rouge sur la base (journal joint), vert ensuite ; puis `--sequence.shuffle`, vert.
- `npx vitest run tests/integration/d231-modeles-sans-lien.test.ts tests/integration/d234-import-document-sans-lien.test.ts tests/integration/formats-binaires.test.ts tests/integration/formats-libreoffice.test.ts tests/integration/doc-modeles-deux-postes.test.ts tests/integration/formats-odf.test.ts tests/integration/formats-rtf.test.ts tests/integration/formats-plat.test.ts tests/integration/formats-macros.test.ts tests/integration/formats-dotx.test.ts tests/integration/formats-classeurs.test.ts tests/integration/documents-export-vues.test.ts tests/integration/access-review-r2.test.ts` : verts ; `git diff --quiet 23e06b32 -- tests/integration/d231-modeles-sans-lien.test.ts tests/integration/d234-import-document-sans-lien.test.ts` : code 0.
- `npm run typecheck`, `npm run lint:boundaries`, `node scripts/controle/check-overlaps.mjs --statique --chantier D235-MODELE-ANCIEN-FORMAT` : conformes.
- `npm run test:e2e -- tests/e2e/b2-modeles-champs.spec.ts tests/e2e/a2-documents-premier-projet.spec.ts` : verts.
- Mutations 1 à 11 : un journal rouge par mutation, avec la différence observée.
- Livraison : fichiers modifiés, les trois gestionnaires touchés, « aucune importation ajoutée », diff de `service.ts` limité au commentaire.

Par ORCH, au moment C : fusion à blanc sur `integ-g48` (avec l'étape b de `D234-CHANGEMENT-DOSSIER` si elle est déjà intégrée) ; `npm ci && npm run verify` ; revue indépendante ; registre ; ajout de l'essai à la liste `vitest_files` de la troisième recette Windows.

## Limites (à écrire dans le code et dans `docs/DECISIONS.md`)

- Ce sont celles de `withChosenSourceCopy` (fiche D234, « Limites ») : une copie de plus sous la racine, synchrone, dans le processus principal ; vraie course du second nom (point 15 de la section D-226, ratifié pour une source de modèle) ; échange très rapide d'un dossier du chemin (Node n'offre pas `openat`).
- Sous la racine, sans convertisseur, la copie contrôlée est faite avant le message « faute de convertisseur », qui ne change pas (même ordre que pour un document).
- Le texte d'un reste de dossier de travail parle du « fichier importé » (choix 3), même pour une inspection.
- Inspection sous une racine : une copie du fichier à chaque inspection (l'écran inspecte puis importe, donc deux copies contrôlées pour un import, une par geste, jamais deux pour un même geste). Un fichier d'un format inconnu sous la racine est copié avant le refus de format (même texte) ; s'il est un lien, le refus du lien vient d'abord. Une ouverture impossible donne `NOT_FOUND` « Fichier introuvable ou illisible. », le texte de `fileSize` d'aujourd'hui.
- Sous une racine, un fichier d'un format ordinaire plus gros que la capacité de lecture (`READ_TOOL_MAX_BYTES`), ou d'un format inconnu, est copié en entier dans le dossier privé avant le refus, qui garde le même texte ; choix d'ORCH, réversible : pas d'importation ajoutée pour refuser plus tôt.
- Rien n'est éprouvé sous Windows avant la troisième recette.

## Points ouverts à ORCH

1. **Modèle ordinaire (`.docx`…) dont l'ouverture échoue sous la racine** : « Erreur interne inattendue » (K2 de l'essai D234). Pour le traduire comme `stageChosenSource`, il faudrait toucher `readChosenSource` (`D231-MODELES-SANS-LIEN`, close). C'est hors de cette tranche : il faut un moment A distinct, ou un point au propriétaire si l'on juge que le comportement visible change.
2. **Inspection** (`documents.inspectFile`) : incluse dans la tranche par décision d'ORCH (D-235, choix 4, réversible) ; plus un point ouvert.
3. **Pièce jointe d'une carte** (point ouvert à ORCH 2 de la fiche D234) : inchangé, hors de cette tranche.

## Hypothèses

- Le gestionnaire garde la session de l'appel (`const documents = d()` avant l'attente, comme `documents.importFile`) ; non éprouvé.
- La copie privée porte le nom du fichier choisi (`withChosenSourceCopy` l. 1597) : la note de conversion est inchangée (éprouvé par D2).

## Journal

- 2026-11-16 — **Moment A (ORCH)** sur `integ-g48` `23e06b32`, constat relu dans le code ; `documents.inspectFile` ajouté par décision d'ORCH (choix 4), puis corrections de la relecture indépendante. Branches non intégrées : `origin/claude/chantier-sd-documents` (en pause, base `8df60d85`, aucun bloc sur ces gestionnaires ni sur `withChosenSourceCopy`), partage accepté ; `claude/d234-changement-dossier` (étape b, `72979b0e`, ne touche que `folder.ts` dans `documents/` depuis `23e06b32`). Contrôle simulé (copie neuve, textes insérés) : `--statique --racine <copie> --chantier D235-MODELE-ANCIEN-FORMAT` : code 0, « aucun chevauchement trouvé », 0 bloquant, 3 « à examiner » (`FICHIER_ATTRIBUE_AILLEURS`, fonctions disjointes ; `UC_PARTAGE` UC-23, UC-24), 8 informations ; `--statique --racine <copie>` : code 0, 0 bloquant, 128 « à examiner », 80 informations (base : 125 et 72). À refaire au versement.

2026-11-16 — **Intégration (D-236)** : livrée `89d0c88d` (niveau 3), relecture adverse conforme (huit anciens formats refusés quelle que soit la casse, rien ne change pour un fichier sain ni hors des racines), intégrée en `eb216f5e` ; vérification complète au moment C de D-236. Limites acceptées : une copie de plus par inspection sous une racine ; un fichier trop gros ou de format inconnu y est copié avant son refus ; l'ordre des refus de l'inspection change sous une racine (invisible à l'écran : les appelants filtrent les extensions).
