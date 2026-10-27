# Réplication des documents, des modèles et des packs entre les postes d'une équipe (COLLAB-1-DOCUMENTS)

- **Date** : 2026-10-27 · **Base** : `claude/scr-integration` à `bafdc2d` (vérifié : `git log -1`, identique à `origin/claude/scr-integration`)
- **UC** : UC-42, UC-27, UC-25, UC-23, UC-13 · **Nature** : conception seule (aucun code, aucun essai modifié, aucune commande de test lancée)
- **Origine** : décision du propriétaire **D-47** (2026-10-27, « Tout corriger : conflits et documents », `docs/DECISIONS.md:55`). Elle **rouvre en partie** l'« équipe complète (SD) » mise en pause le 2026-10-25 (`docs/revue/RECADRAGE_2026-10-25.md`, ligne RC-3) **pour ce besoin précis** : que les lignes des documents, de leurs versions, des modèles et des packs arrivent sur les autres postes. Le reste de SD (coédition, présence, copies partielles, serveur de documents…) **reste en pause** (voir §5.4).
- **Légende** : **[L]** lu dans le code ou un document (fichier:ligne) · **[D]** déduit de lectures · **[P]** proposé · **[O]** ouvert · **[H]** hypothèse chiffrée · **[DEC]** décision du propriétaire déjà prise.

---

## 0. En bref

1. **Constat [L]** : le module `documents` et le module `packs` n'ont **aucune déclaration de réplication** ; toutes leurs écritures sont journalisées « locales » (`undeclared`, `local-path`) et ne partent donc jamais au point. Un document généré, importé ou versionné sur un poste n'existe pas sur les autres. Seul voyage un **instantané** (état initial, réduit ou réaligné) lors d'une inscription ou d'un réalignement.
2. **Mécanisme proposé [P]** — le patron déjà éprouvé deux fois dans ce dépôt, sans rien inventer :
   - **comme les imports (REP-IMP)** : le geste local (générer, importer, relever une modification…) reste local ; il se **journalise sous** une méthode « enregistrer le résultat » (`documents.recordCreation`, `documents.recordVersion`, …) rejouable sur les autres postes, **jamais appelable à la main** ; le rejeu **ne régénère rien** (un rendu n'est pas reproductible) : il écrit les lignes ;
   - **comme les pièces jointes des réunions (C5)** : les octets voyagent **à part, par empreinte**, par le magasin des contenus du point (`fileRef` + `managedFiles`) ; l'opération ne porte ni chemin ni octets ; l'opération n'est envoyée qu'après le dépôt du contenu, et rejouée qu'après sa réception.
3. **Trois tranches** (§5) : **DOC-1** documents, versions et fichiers (le gros morceau) ; **DOC-2** modèles ; **DOC-3** packs ; plus une tranche préalable **DOC-0** (contrats et sondes) et une de **durcissement** après revue adversariale. Coût **[H]** : **46 à 79 $**, plus 4 à 8 $ pour une extension du magasin des contenus que **K** devra faire pour les modèles (§4), soit **50 à 87 $**.
4. **Décision qui change le plan** (Q1, §6) : *deux personnes versionnent le même document en même temps*. La décision **D-SD-1 A** déjà prise (numéro attribué par le point, version « en attente ») exige un mécanisme lourd (« port au retour », 25 à 40 $ [H] de plus). Je propose de livrer d'abord **« la seconde version est refusée par le point, son fichier est gardé, reprise guidée »**, qui s'appuie sur ce qui existe (refus du point, dossier de récupération T1c), et de garder D-SD-1 A comme cible. **Cela diffère une décision déjà prise : il faut l'accord explicite du propriétaire.**
5. **Cinq défauts de conception trouvés à la lecture, qui feraient échouer une réplication naïve** (§2.3) : (a) `generate` fait un relevé *avant* sa transaction, ce qui interdit « journaliser sous » tel quel ; (b) la copie de travail serait enregistrée à tort comme « modification hors application » dès qu'une version arrive d'un autre poste ; (c) le « Dossier des documents » d'un poste (P4B) n'est pas connu du transport des fichiers gérés (il recréerait une copie locale, ou jugerait le fichier introuvable) ; (d) `document_versions` n'a pas de colonne projet, et les modèles n'ont pas de projet du tout : le magasin du point exige un projet (`project_required`) ; (e) la copie de travail (éventuellement modifiée, non enregistrée) d'un poste **part dans l'état initial servi aux autres** (essai épinglé : `tests/integration/sync-etat-reduit-fichiers-objets.test.ts:6`).
6. **Chevauchements (CTRL-5)** : la branche **non intégrée** `claude/chantier-sd-documents` (SD en pause, `sd-FUITE-PC`) déclare déjà `replication: { stationTables: ['document_edit_marks'], uncapturedMethods: ['documents.*'] }` et la migration `documents.0004_marques_ouverture` : **elle entrerait en collision** avec ce plan (§4, §8). Ne pas lancer DOC-0 sans que la coordination ait tranché l'ordre.

---

## 1. Ce que j'ai lu

Chaque ligne : ce qui a été ouvert et ce qu'on en retient. Je n'ai exécuté aucun essai.

| Source | Ce qu'on en retient |
|---|---|
| `CLAUDE.md`, `docs/chantiers/COLLAB-1-DOCUMENTS.md` | Mission, fichiers attribués (ce document et la fiche), règle de relecture adversariale |
| `docs/revue/PASSE_COMPLETE_2026-10-27.md:18,126,386-435` | Écart UC-42 : documents (fiches, versions, modèles) et packs non répliqués ; « le dossier partagé ne partage que les fichiers » |
| `docs/DECISIONS.md:55` | D-47 |
| `src/backend/modules/documents/index.ts:244-265` | Aucune `replication` ; `tableScopes` (l. 249-254) et `objectFileDirs` (l. 258-261) ne font que « la portée » ; le commentaire l. 247-248 dit « n'active jamais la capture » |
| `src/backend/modules/packs/index.ts:13-31` | Idem : `tableScopes: { packs_versions: workspace }` (l. 30), aucune `replication` |
| `src/backend/api/dispatcher.ts:67-76, 80-111, 236` | `uncapturedReason` : un module sans déclaration → `undeclared` (l. 75) ; `declareJournal` (« journaliser sous », garde-fous) ; `REPLAY_ONLY_METHODS` (l. 236) |
| `src/core/contracts/capture.ts:63` | `REPLAY_ONLY_METHODS = ['imports.apply']` (liste nominative) |
| `src/core/access/catalog.ts:42, 384` | `equivalentTo?: string` (une seule capacité équivalente) ; ligne d'`imports.apply` ; lignes `documents.*` l. 303-352, `packs.*` l. 255-263 |
| `src/backend/modules/imports/index.ts:46-62`, `docs/chantiers/REP-IMP*.md` (5 fiches) | Le patron : `imports.apply` ; `stationFileDirs` + `stationColumns` ; décisions d'ORCH (taille 4 Mio, fichier source qui ne quitte pas le poste) ; durcissement REP-IMP-3 à 5 |
| `src/backend/modules/meetings/index.ts:106-139`, `meetings/service.ts:885-960` | Le patron des fichiers : `managedFiles` sur `meeting_attachments` ; forme `fileRef` + `projectId` ; identifiant par `newEntityId()` ; chemin **dérivé** par le module, jamais reçu |
| `src/backend/modules/sync/contents.ts:480-747` | `deposit` (dépôt avant envoi, `projectId` obligatoire), `receive` (réception puis `materialize`), `rowsOf` |
| `src/backend/modules/types.ts:275-358, 423-447, 498-647` | `ReplicationDeclaration`, `ObjectFileDirDeclaration`, `ManagedFilesDeclaration` (point ouvert l. 527-529 : fichier d'espace hors projet), `FilesPort` |
| `src/backend/modules/documents/service.ts` (1743-2480 en entier ; 625-680 ; 840-1300 par grep des écritures) | Toutes les écritures de `documents.*` (§2.2) |
| `src/backend/modules/documents/migrations.ts` (1-117), `packs/migrations.ts` | Schéma, déclencheurs d'immutabilité |
| `src/backend/modules/documents/folder.ts:38-46` | `resolveDocumentPath` : le « Dossier des documents » du poste redirige `files/documents/**` |
| `src/backend/modules/packs/service.ts:85-160` | `insert`, `create` (lit un modèle en imbriqué, l. 154) |
| `src/backend/modules/sync/recovery-fields.ts:125-162, 270-278` | Inventaire des champs saisis : `documents.*` et `packs.*` classées « sans réplication » |
| `src/backend/modules/sync/concordance.ts:30-47` | La concordance hache `SELECT *` : **toute colonne** d'une table répliquée compte |
| `docs/conception/propositions-2026-10-17/sync-documents.md` (§0, §3.1, §4.1 ; 12 396 lignes, **non lue en entier**) et `…-chiffrage-2026-10-23.md` §3.4 | La fiche SD v18.6 : 77 à 117 cycles « avant la sortie », fondée sur D-SD-1 A (numéro au point) |
| `docs/conception/COLLABORATION.md` (titres, §5-6) | Principe : copie locale complète + point de synchronisation |
| `docs/chantiers/COLLAB-0-CONFLITS.md` | Chantier jumeau (conflits à deux postes) : le « jeton de version de base » qu'il concevra est le même besoin que celui de §3.5 |
| `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md:88, 150-156, 190, 385` | Lignes SD, REP-IMP*, COLLAB-1, `UC42.fichiers-c5` |
| Branche **non intégrée** `origin/claude/chantier-sd-documents` (`git show`, `git grep`) | `documents.0004_marques_ouverture`, `replication` déclarée, `service.ts` +394 lignes ; aucune trace de `recordVersion` ni de `writeArchived` (la conception SD n'a donc **jamais été construite**) |

**Non lu** : le détail des 12 000 lignes de `sync-documents.md` (annexes de relectures, §2.2 à §2.16) ; `sync/service.ts` en dehors des lignes citées ; `authority.ts` en dehors du rejeu (l. 746) et de la gestion des refus ; le renderer. Les affirmations qui en dépendraient sont marquées **[O]**.

---

## 2. État réel aujourd'hui

### 2.1 Par table [L/D]

| Table | Portée déclarée | Réplication des écritures | Fichiers | Ce que voit un poste inscrit après coup |
|---|---|---|---|---|
| `items` (la ligne « document » du noyau) | noyau (répliquée) | créée **en imbriqué** par `documents.generate` / `importFile` (`service.ts:1752`) : l'opération de premier niveau est `documents.*`, non capturable → **la ligne ne part pas** | — | l'instantané seulement |
| `document_details` | projet (`project_id`, `index.ts:252`) | non | `files/documents/<id>/` (`objectFileDirs`, `index.ts:259`) | l'instantané, **copie de travail comprise** [L] `tests/integration/sync-etat-reduit-fichiers-objets.test.ts:6` |
| `document_versions` | projet **par `items`** (`index.ts:253`) — **pas de colonne projet** | non | `files/documents/<id>/versions/` | l'instantané |
| `document_templates` | espace | non | — | l'instantané |
| `document_template_versions` | espace | non | `files/documents/modeles/<id>/` (`objectFileDirs`, `index.ts:260`) | l'instantané |
| `packs_versions` | espace (`packs/index.ts:30`) | non | aucun (contenu JSON ≤ 1 Mio, `src/core/packs/format.ts:45`) | l'instantané |
| `events` (historique) | noyau | reproduit par le rejeu (pas copié) | — | — |

L'« instantané » est ce que le point sert à l'inscription, au réalignement ou au tirage réduit ; il contient ce qui est **déjà** dans la base du point, c'est-à-dire ce qu'un poste d'origine avait **avant** de s'inscrire. Un document créé ensuite ne l'atteint jamais **[D]** (à confirmer par une sonde rouge, §5 DOC-0).

### 2.2 Par méthode [L]

Colonnes : l'écriture, ce qu'elle a de local, pourquoi elle ne se rejoue pas telle quelle.

| Méthode (`service.ts`) | Écrit | Obstacle au rejeu |
|---|---|---|
| `generate` (1870-1998) | item (si création), `document_details`, `document_versions`, copie de travail, fichier de version | **Rendu non reproductible** (modèle + données + heure → octets et empreinte différents) ; identifiants par `newId()` (l. 1957) ; **relevé `syncOne` avant la transaction** (l. 1887) |
| `importFile` (2052) | item, détails, version 1, copie de travail | `sourcePath` (chemin du poste) → `local-path` ; octets lus du poste |
| `importVersion` (2152) | version, copie de travail | idem + relevé préalable (l. 2160) |
| `syncExternal` / `syncOne` (2199-2290) | version « external » depuis la copie de travail | l'octet source est **la copie de travail du poste** : n'existe qu'ici |
| `setArchived` (2463) | `document_details.archived_at/by` | relevé préalable (l. 2468), heure et acteur locaux |
| `applyDivergence` (2688) | `items.update` (champ ou titre, l. 2865-2866) | lit la version (fichier) ; déterministe si les données concordent |
| `pathToOpen` (2402), `previewFile`, `previewPdf`, `exportPdf`, `exportOfficeFile`, `exportView`, lectures | rien (ou **recrée** la copie de travail, l. 2421-2429) | propres au poste |
| `setFolder` / `getFolder` / `checkFolder` (`index.ts:201-226`) | réglage du poste | propres au poste, jamais captées |
| `importTemplate` (912), `addFromLibrary` (995), `copyTemplate` (1028), `importTemplateVersion` (1144) | modèle, version de modèle, fichier sous `files/documents/modeles/` | `sourcePath` ; `newId()` (l. 923, 998, 1048, 1115) |
| `associateTemplate` (1081), `dissociateTemplate` (1100), `updateTemplate` (1175), `setBindings` (1198), `publishTemplateVersion` (1248), `discardTemplateDraft` (1287) | `UPDATE`/`DELETE` de lignes, sans octets | **rejouables telles quelles** une fois les lignes présentes |
| `packs.create` (133), `packs.import` (264), `insert` (100) | `packs_versions` (ligne immuable, clé `pack_key`+`version`) | `import` lit un `path` ; `create` lit un modèle en imbriqué (l. 154) et la méthode du catalogue |

### 2.3 Dix constats qui orientent la conception

- **C1 [L]** Aucune réplication déclarée → `undeclared` (`dispatcher.ts:75`). Corollaire : l'item créé en imbriqué n'est pas journalisé non plus (REP-IMP, étape 0, constat 1 : un appel imbriqué n'est jamais une opération).
- **C2 [L]** Six identifiants sont pris par `newId()` (`service.ts:923, 998, 1048, 1115, 1957, 2134`), pas par `newEntityId()` : au rejeu, un autre poste fabriquerait d'autres identifiants. À corriger (REP-IMP l'a fait pour le lot d'import).
- **C3 [D]** *« Journaliser sous » doit être déclaré avant la première transaction de l'appel* (`dispatcher.ts:91-92`, `op.transactions > 0` refusé). Or `generate` sur un document existant lance d'abord `syncOne` (l. 1887), qui ouvre **sa propre transaction** (l. 2238) quand la copie de travail a été modifiée : c'est elle qui deviendrait la « première ». Même chose pour `importVersion` (l. 2160) et `setArchived` (l. 2468). Il faut **réordonner chaque méthode en trois temps** : *préparer* (lire, rendre, copier à côté, calculer les empreintes) → *déclarer* → *écrire en une seule transaction* (relevé éventuel **et** nouvelle version).
- **C4 [D]** La copie de travail est comparée à la **dernière version** (`syncOne`, l. 2205-2210 ; `checkFile`, l. 647-664). Dès qu'une version arrive d'un autre poste, la copie intacte du poste B (celle de la v1) « diffère » de la dernière version (v2) et serait **enregistrée comme v3 « modification hors application »**, au nom de B. Il faut une **base** par copie de travail (de quelle version elle vient) : table propre au poste, §3.4.
- **C5 [L]** `receive` et `deposit` (`sync/contents.ts:~590-600` et `~735-738`) cherchent et posent le fichier à `join(dossier de l'espace, chemin)`, alors que le poste peut avoir réglé un **Dossier des documents** (`folder.ts:40-46`). Résultat : soit une **copie locale recréée** (le défaut que P4F a corrigé pour le réalignement), soit un fichier jugé « introuvable » au dépôt. Il faut que le module puisse dire **où** le fichier se trouve : extension de `ManagedFilesDeclaration`.
- **C6 [L]** `deposit` ignore toute ligne sans projet (`r.projectId === null → continue`) ; `document_versions` n'a pas de colonne projet (`migrations.ts:69-87`) et les versions de modèles sont de portée **espace** (point ouvert déjà écrit : `types.ts:527-529`). Documents : migration d'une colonne `project_id`. Modèles : extension du magasin par K.
- **C7 [L]** `document_versions` est immuable (`migrations.ts:89`, déclencheur sur tout `UPDATE`) : on ne peut ni renuméroter une version ni remplir une colonne ajoutée **sans lever le déclencheur dans la migration**.
- **C8 [L]** La copie de travail part dans l'état servi (`tests/integration/sync-etat-reduit-fichiers-objets.test.ts:6, 422`) : un brouillon non enregistré d'un poste peut se retrouver sur un autre. À limiter aux seules versions (`versions/`).
- **C9 [L]** La concordance hache `SELECT *` (`concordance.ts:30-47`). Une fois les tables répliquées, **les lignes doivent être identiques à l'octet** d'un poste à l'autre : heure, auteur, texte compris. Les essais « trois espaces identiques » (`sync-capacites-equipe.test.ts`) s'y fient. Conséquence : le rejeu doit reprendre `at` et l'auteur de l'opération (comme `imports.apply`), et `content_text` (texte de recherche, parfois volumineux) doit voyager ou être exclu (§3.3).
- **C10 [L]** Le **point peut refuser** une opération avec un code et un message (`authority.ts:694-704, 791-810`), et le poste en garde la trace (dossier de récupération T1c, intégré `bf4ba3da`, `sync/recovery-fields.ts`) ; c'est ce qui rend le refus d'une version concurrente praticable (§3.5). **[O]** à prouver par une sonde : un `INSERT` qui viole `UNIQUE (document_id, version)` au rejeu *du point* est-il rendu comme un refus propre (et non une erreur interne) ?

---

## 3. Mécanisme proposé [P]

### 3.1 Principe : on réplique le **résultat**, pas le geste

Pour chaque méthode d'écriture de `documents.*` :

1. **Le geste local reste identique** (octets lus du poste, rendu, copie de travail, chemins, relevé).
2. Le geste **se journalise sous** une méthode « enregistrer » du **même module** (`call-context.journalUnder`, déjà construit pour `imports`), dont les paramètres portent **ce qui doit être identique partout** : identifiants, métadonnées, `fileRef` des octets. **Aucun chemin, aucun octet, aucun texte de chemin du poste.**
3. **Un seul chemin d'écriture des lignes, deux entrées** (leçon de `ImportService.applyBatch`, REP-IMP) : le geste local prépare ses paramètres puis appelle `applyRecord(params)` ; le rejeu appelle la même fonction. Ainsi les identifiants se créent **dans le même ordre** à l'origine et au rejeu (condition de `createdIds`).
4. Les méthodes « enregistrer » sont **rejeu seul** (`REPLAY_ONLY_METHODS`, `capture.ts:63`) : un appel direct d'un écran est refusé `FORBIDDEN` (garde (iv) de REP-IMP). Sinon la règle « l'acceptation humaine est l'aperçu » (`CONTRACTS.md`, règle 5) serait contournable.

### 3.2 Méthodes à ajouter (contrat `documents.ts` et `packs.ts`, additif)

| Méthode (rejeu seul) | Journalise | Paramètres (esquisse) | Écrit au rejeu |
|---|---|---|---|
| `documents.recordCreation` | `generate` (sans `documentId`), `importFile` | `projectId`, `documentId`, `typeKey`, `title`, `fields`, `origin?`, `templateId?`, `workingName`, `versions[]` (voir ci-dessous) | l'item (service du noyau, id imposé), `document_details`, puis les versions |
| `documents.recordVersion` | `generate` (document existant), `importVersion`, `syncExternal`, `setArchived` | `projectId`, `documentId`, `baseVersionId`, `versions[]`, `archived?` | versions (0, 1 ou plusieurs), puis l'archivage s'il est demandé |
| `documents.recordTemplate` | `importTemplate`, `addFromLibrary`, `copyTemplate` | modèle + sa version 1 + `fileRef` | `document_templates`, `document_template_versions` |
| `documents.recordTemplateVersion` | `importTemplateVersion` | `templateId`, version + `fileRef` | version de modèle (brouillon) |
| `packs.record` | `packs.create`, `packs.import` | le pack **complet** (clé, version, nom, contenu, somme de contrôle, origine, source) | `packs_versions` |

Une entrée de `versions[]` : `versionId`, `number`, `source` (`generated`/`external`/`imported`), `fileName`, `fileRef` (ou `withoutContent`, §3.3), `templateVersionId?`, `bindings?`, `referenceValues?`, `report?`, `text?`, `stateAtCreation`, `note?`. `at` et l'auteur sont ceux de l'opération.

Les autres méthodes d'écriture (`associateTemplate`, `dissociateTemplate`, `updateTemplate`, `setBindings`, `publishTemplateVersion`, `discardTemplateDraft`, `applyDivergence`) sont **captées telles quelles** (déclarées dans `replication`) ; leur rejeu est déjà déterministe une fois les lignes présentes. `publishTemplateVersion` garde sa règle D-SD-12 B [DEC] (connexion au point exigée) : elle existe sur le papier mais n'est pas construite (§5.4) ; en attendant, la publication hors ligne est rejouée au retour et **refusée par le point** si la version est déjà publiée (déclencheur `IMMUTABLE`, `migrations.ts:48`).

**Sont propres au poste** (`uncapturedMethods`, jamais captées) : `documents.getFolder`, `setFolder`, `checkFolder`, `pathToOpen` (écrit seulement la copie de travail), `previewFile`, `previewPdf`, `export*`, `converterStatus`, `oneStatus`, `inspectFile`, `library`, `sources`, `validateBindings`, `checkMethodVersion`, `previewTemplate`, `reviewTemplate`, `exportTemplateFile`.

### 3.3 Les octets : par empreinte, jamais dans l'opération

**Choix [P] : les deux voies, chacune pour ce qu'elle sait faire.**

- **Voie principale : le magasin du point (C5)**, comme les pièces jointes des réunions. `document_versions` est déclarée `managedFiles` (`pathColumn: relative_path`, `sha256Column: sha256`, `sizeColumn: size`, `projectColumn: project_id`). Le poste auteur dépose le contenu **avant** d'envoyer l'opération (`blocksSend` / `deposit`, `sync/service.ts:2735`), le poste récepteur le reçoit **avant** de rejouer (`ensureForOp`, l. 2983), sinon réponse transitoire « réessayer » : **jamais un rejeu sans le contenu, jamais un échec silencieux**. Le paramètre s'appelle `fileRefs` (règle `FILE_REF_PARAM`, `capture.ts:243`) et l'opération porte `projectId` au premier niveau (lu par `deposit`).
- **Voie d'appoint : le « Dossier des documents » partagé (P4B)**. Si plusieurs postes ont réglé le **même** dossier, le fichier y est **déjà**. Le récepteur ne copie rien : il **vérifie l'empreinte du fichier présent** (pas seulement son existence) ; en cas d'écart, il ne l'écrase jamais, il le signale (« le fichier du dossier partagé ne correspond pas à la version reçue »). Mais il **dépose quand même** au point (un poste sans dossier partagé en aura besoin) : l'auteur dépose depuis le dossier. Cela suppose l'extension C5 de §4 (le module dit où chercher/poser).
- **Chemin dérivé, jamais reçu** (leçon de `meetings.addAttachment`) : le récepteur calcule `files/documents/<documentId>/versions/v<number>-<workingName>` à partir de **champs validés** (`documentId` identifiant, `number` entier, `workingName` nom portable) ; il refuse tout segment non portable. Aucun `relativePath` n'est accepté dans l'opération.
- **Taille** : `CONTENT_MAX_BYTES` = 128 Mio (`core/sync/protocol.ts:76`). **[DEC] D-SD-5** : au-delà, « le fichier reste sur son poste avec un message clair ». Réalisation : l'opération part avec `withoutContent: { size, sha256, reason: 'too-large' }` ; la ligne arrive, le fichier non ; l'écran de l'autre poste dit « version non transmise : fichier trop volumineux (…) ». Les opérations elles-mêmes restent petites (sans octets) ; le texte de recherche est plafonné (ci-dessous). Bornes du point : 200 opérations et 8 Mio par envoi (`server.ts:273`).
- **Texte de recherche (`content_text`)** [P, **[O]** à relire] : il est écrit dans la ligne et haché par la concordance (C9). Il voyage dans l'opération **jusqu'à 1 Mio par version** ; au-delà, l'opération porte `text: null` et **le récepteur le recalcule** depuis le fichier (`textOf`). Limite écrite : au-delà de 1 Mio de texte, la ligne peut différer d'un poste à l'autre (le texte seul) ; les essais « espaces identiques » n'utilisent que de petits documents. Variante plus propre mais plus chère : table de textes propre au poste (ancienne T2 de SD), +2 à 4 $ [H].
- **Versions sans fichier à l'origine** (copie de travail illisible au relevé) : déjà passées sans erreur par le relevé (`syncOne`, `mode !== 'refuse'`) ; rien à répliquer.

### 3.4 La copie de travail reste propre au poste ; elle a une **base**

- **Nouvelle table propre au poste** `document_working_copies (document_id PK, base_version_id, base_sha256, base_size)`, déclarée `stationTables`. Posée chaque fois que le poste écrit ou rafraîchit la copie (génération, import, `restoreWorkingCopy`, réception d'une version quand la copie est intacte).
- `syncOne` compare la copie à **sa base**, plus à la dernière version (corrige C4). Trois cas à la réception d'une version : (a) copie **intacte** (empreinte = base) → on peut la rafraîchir (ou la laisser et afficher « version plus récente disponible ») ; (b) copie **modifiée** → on la garde, on affiche « votre copie part de la version N ; la version M est arrivée » ; le relevé suivant créera une version dont la **base** est N (→ §3.5) ; (c) copie **absente** → recréée depuis la dernière version par `pathToOpen` (déjà le cas, l. 2421).
- **La copie de travail ne quitte plus le poste** dans l'état servi (corrige C8) : `ObjectFileDirDeclaration` reçoit un champ **facultatif** « sous-dossier servi » (`versions`), lu par `sync/reduced.ts` et `station.ts` (zone K). Les modèles gardent leur déclaration entière (`documents/modeles`).
- Avec un **Dossier des documents partagé**, la copie de travail est de fait **commune** à tous les postes qui le partagent (comportement existant, limite déjà écrite au guide `08-documents-modeles.md:130` : « pas de coédition ni de verrou entre postes ») : la base n'a de sens que par poste ; en dossier partagé, le relevé reste une comparaison à la dernière version, comme aujourd'hui, et la limite reste écrite.

### 3.5 Version concurrente, doublons, suppression

- **Identité** : une version = son `versionId` (imposé). Le `number` est le rang à l'origine, `UNIQUE (document_id, version)` le garde.
- **Deux postes versionnent le même document en même temps** [Q1, §6] : A et B créent chacun « v3 ». Le premier arrivé au point est accepté. Le second **rejeu échoue** sur l'unicité (ou sur un contrôle explicite : `baseVersionId` ≠ dernière version connue du point). Le point **refuse l'opération** avec un message clair (« Lou a ajouté la version 3 avant vous ; votre fichier est conservé »). Côté auteur : le travail **non accepté** est versé au dossier de récupération (T1c, `recovery-fields.ts`), **fichier compris**, avec l'action guidée « Enregistrer comme version 4 » qui **émet une nouvelle opération** (le contenu est déjà au point, aucun nouveau dépôt). Rien n'est perdu, rien n'est écrasé en silence (UC-27 : « la nouvelle version ne remplace pas silencieusement l'ancienne »).
- **Le même fichier importé deux fois** sur deux postes : deux documents distincts (identifiants distincts) — comme deux éléments créés. Le magasin déduplique les octets par (empreinte, projet).
- **Une version identique à la précédente** (même empreinte) n'est pas bloquée par le rejeu : c'est le poste auteur qui décide (`syncOne`, l. 2230).
- **Document supprimé ou archivé entre-temps** : le rejeu refait `assertDocWritable` (`service.ts:1621`) ; un document archivé/supprimé/projet clôturé → refus `CONFLICT` explicite, travail en récupération (même mécanisme).
- **Suppression** : les versions ne se suppriment jamais (déclencheurs). Un document disparaît par `items.delete` du noyau (suppression logique), déjà répliqué. Un modèle : seul un **brouillon** se supprime (`discardTemplateDraft`) ; sa suppression arrive en rejeu, le fichier local est retiré par le poste.
- **Conflit sur le même champ du document** (titre, champs de l'item) : relève du noyau et de COLLAB-0 (jeton de version de base), pas d'ici.

### 3.6 Droits, lecture seule, projet non lu

- Chaque méthode « enregistrer » a une ligne au catalogue **équivalente** à celles qu'elle remplace : `recordCreation` ← `importFile` (règle `newItem`) / `generate` ; `recordVersion` ← `generate`/`importVersion`/`syncExternal` (règle `item`) ; modèles ← `importTemplate`… Le rejeu **revalide** les droits du compte auteur (garde du dispatcher, comme `imports.apply`). Le champ `equivalentTo` du catalogue doit accepter **une liste** (aujourd'hui une seule capacité, `catalog.ts:42`) : contrat **additif** (§4).
- **Lecture seule** : un compte en lecture n'émet rien ; il reçoit lignes et contenus de ses projets (portée `project` + magasin : le point ne sert un contenu qu'aux comptes qui lisent le projet, `types.ts:545-560`).
- **Projet non lu** : ses lignes ne sont pas servies (portées), son contenu est servi `404` par le point ; **essai rouge d'abord** pour le contenu.
- **Compte en accès partiel** (copie partielle, L5) : **[DEC] D-SD-2 B** : « jusque-là, l'objet seul » → il ne reçoit **ni le fichier ni les versions** en première livraison ; essai explicite (`document_versions` vide chez lui, `GET` du contenu refusé).
- **Dépôt par un écrivain limité** (T3a, intégré) : le dépôt exige un droit d'écriture sur le projet ; refusé → l'opération reste retenue (« jamais une opération acceptée sans son contenu », `capture.ts:231-233` d'après la fiche SD).
- **Contenu actif** : **[DEC] D-SD-6 A** : une version à macros reçue d'un autre membre déclenche un avertissement avant sa première ouverture sur ce poste. **Obligatoire dans la première livraison** (sécurité), tranche DOC-2.

### 3.7 Modèles

- Les modèles sont de portée **espace**, sans projet : le magasin du point exige un projet (C6). **Il faut une extension du magasin décidée et écrite par K** : soit « contenu d'espace » (clé = empreinte seule, lisible par tout compte de l'espace), soit un projet fictif réservé. **Je recommande la première** (aucun projet fictif dans les données). Tant qu'elle n'existe pas, DOC-2 ne démarre pas.
- Modèle `private` / `library` : c'est un **filtre**, pas un droit (`service.ts:833`, `938`). Mais un modèle importé avec `metadata: 'keep'` garde ses **métadonnées identifiantes** dans son fichier : le partager le diffuse (R-16). → **Q2 (§6)**.
- `addFromLibrary` produit un fichier à partir du code : même fichier partout *pour une même version du logiciel*, pas entre versions ; on réplique le **résultat** (octets par empreinte), pas le geste.
- Une version publiée est figée (déclencheurs, `migrations.ts:48-55`) : le rejeu d'une publication tardive contre une version déjà publiée est refusé proprement (§3.2).
- Dossier de modèles `files/documents/modeles/<id>/` : suit sa ligne (`objectFileDirs`, déjà là).

### 3.8 Packs

- `packs_versions` : **immuable**, clé (`pack_key`, `version`), contenu JSON ≤ 1 Mio, **aucun fichier**. C'est le cas le plus simple : `packs.create` et `packs.import` se journalisent sous `packs.record` (pack complet, somme de contrôle incluse) ; le rejeu insère la ligne (**mêmes heures et auteur** : `at` et compte de l'opération). `packs.import` ne porte plus son `path` : le pack lu y est déjà.
- **Même clé et même version sur deux postes** avec des contenus différents : le second est refusé par le point (la ligne existe, `insert` refuse, `service.ts:102-103`) avec le message existant « existe déjà dans l'espace » ; le pack du perdant va au dossier de récupération.
- `packs.create` lit un modèle (`documents.getTemplate`, l. 154) **à l'origine seulement** ; au rejeu on n'exécute rien de la lecture : on écrit le résultat. Les **références de modèles** d'un pack (empreinte, nom, format) désignent des modèles qui doivent exister sur le poste récepteur : `packs.resolveTemplates` les résout déjà ; ils arrivent par DOC-2. Avant DOC-2 : la situation « modèle non résolu » existante s'affiche (aucun comportement nouveau).
- Pas de portée projet : tous les postes reçoivent le pack. Limite écrite : un pack n'est pas filtré par droit (comme `tableScopes: workspace` aujourd'hui).

### 3.9 Poste en retard, réalignement, sauvegarde, poste plus ancien

- **Poste en retard** : il rejoue les opérations dans l'ordre du point ; une version dont le contenu n'est pas encore arrivé répond « réessayer » (`ensureForOp`), la **passe de réception** (`receive`) pose le fichier ensuite (comme les pièces jointes).
- **Réalignement** (R-48) : les lignes redevenues en portée reviennent avec l'état servi ; les fichiers des **versions** reviennent via `objectFileDirs` (restreint à `versions/`, §3.4) ; la copie de travail du poste est **reportée** par le réalignement existant (`realign.ts`, report des fichiers propres au poste) — **[O]** à confirmer : `document_working_copies` y figure (`stationTables`). Cas déjà traité par P4F : poste en dossier partagé → aucune copie recréée.
- **Sauvegarde / restauration** : inchangées (la sauvegarde contient lignes et fichiers). Après restauration d'un poste d'équipe, la passe de réception **retélécharge** les contenus manquants (`receive`). Le cas « dossier partagé injoignable à la restauration » reste celui de P4G.
- **Poste plus ancien** : une méthode inconnue d'un poste ancien ne doit pas être « sautée ». **[O]** comportement réel non établi par ma lecture ; règle proposée **R-ANCIEN** : *tous les postes d'une équipe sont mis à jour avant que le premier ne crée un document* (D-SD-4 C : aucun espace d'équipe n'est encore utilisé sur plusieurs postes réels), avec une sonde rouge d'abord (un poste sans `documents.recordVersion` reçoit l'opération : arrêt explicite « mettez à jour », jamais de saut ni de divergence silencieuse).
- **Espaces existants** : D-SD-4 C [DEC] : **aucune reprise** des documents créés avant la mise à jour ; ils voyagent par l'instantané comme aujourd'hui. Limite écrite.

---

## 4. Contrats partagés et migrations touchés

**Règle** : un seul responsable modifie un contrat à la fois ; l'ordre ci-dessous est celui des tranches. Responsables = zones du registre ; à confirmer par la coordination (CTRL-5, ajouter au registre `UC42.replication-documents`, `UC42.replication-packs`).

| # | Contrat / fichier | Changement (additif) | Responsable proposé | Tranche | Compatibilité |
|---|---|---|---|---|---|
| 1 | `src/core/contracts/api/documents.ts`, `packs.ts` (+ `API_PARAM_SCHEMAS`) | 5 méthodes « enregistrer » (§3.2) | FORMATS (documents), G (packs) | DOC-0 | ajout seul ; un poste ancien ne les connaît pas (R-ANCIEN) |
| 2 | `src/core/contracts/capture.ts:63` | `REPLAY_ONLY_METHODS` + les 5 noms | COORD | DOC-0 | ajout seul |
| 3 | `src/core/access/catalog.ts` (+ `decision.ts`, `selectorCovers`) | lignes des 5 méthodes ; `equivalentTo` accepte une **liste** | K (accès) / COORD | DOC-0 | le type `string` reste accepté |
| 4 | `src/backend/modules/types.ts` | `ManagedFilesDeclaration` : champ **facultatif** « localiser/poser » (le module dit où est le fichier : dossier des documents) ; `ObjectFileDirDeclaration` : « sous-dossier servi » | COORD (contrat), puis K (lecture) | DOC-0 → DOC-1 | facultatifs |
| 5 | `src/backend/modules/sync/contents.ts` (`deposit`, `receive`), `reduced.ts`, `station.ts`, `realign.ts` | lire les deux champs ci-dessus | K / SD (zone `sync/**`, non réveillée : passage accordé par ORCH, P-6) | DOC-1 | sans déclaration : comportement inchangé |
| 6 | Magasin du point (`authority.ts`, `core/sync/protocol.ts`) | **contenu d'espace sans projet** (modèles) | K | DOC-2 (préalable) | additif ; hors périmètre de ce document de dire comment |
| 7 | Migration `documents.NNNN` | `document_versions.project_id` (+ remplissage, **déclencheur d'immutabilité levé puis recréé dans la même migration**, C7) ; table propre au poste `document_working_copies` | FORMATS | DOC-1 | **numéro : voir ci-dessous** |
| 8 | `src/backend/modules/sync/recovery-fields.ts` | classer les 5 méthodes « enregistrer » et re-classer les `documents.*` captées (aujourd'hui « sans réplication », l. 139-162) | K (SD) | DOC-1/2/3 | test d'inventaire (`recovery-fields-inventory`) |
| 9 | `documents/index.ts`, `packs/index.ts` | `replication` : tables, `managedFiles`, `stationTables`, `uncapturedMethods` | FORMATS / G | DOC-1/2/3 | — |

**Numérotation des migrations** : `documents.0001` à `0003` sont figées (`tests/unit/migrations-frozen.test.ts:107-118`). La branche non intégrée `claude/chantier-sd-documents` prend **`documents.0004_marques_ouverture`**. Règle : **celui qui s'intègre en second renumérote avant le gel** ; la coordination fixe l'ordre. Mon plan ne fixe pas de numéro.

**Collision sur `replication`** : la branche SD déclare `uncapturedMethods: ['documents.*']` (tout non capté) et `stationTables: ['document_edit_marks']`. Mon plan **remplace** `documents.*` par une liste explicite (§3.2). Les deux déclarations sont à fusionner par celui qui s'intègre en second ; `sd-FUITE-PC` ajoute en outre une table propre au poste qui doit rester propre au poste (compatible).

---

## 5. Tranches

Tout chantier : branche isolée, fichiers attribués, essais **rouges d'abord**, une relecture adversariale **du code** (comme REP-IMP-3, 5,5 $) avant intégration, arrêt à 1,5 × l'estimation. Coûts **[H]**, calibrés sur REP-IMP (≈ 23 $ au total pour les imports, sans fichier à faire voyager).

### 5.1 DOC-0 — Sondes et contrats (préalable) · **5 à 9 $** [H]

- **Fichiers** : `src/core/contracts/api/documents.ts`, `packs.ts` ; `core/contracts/capture.ts` ; `core/access/{catalog,decision}.ts` ; `modules/types.ts` ; `tests/unit/access.test.ts` (lignes des nouvelles méthodes) ; essais ci-dessous ; **aucune** logique métier.
- **Sondes (rouges d'abord)** : (1) *un document créé sur A après l'inscription n'est jamais sur B* (constat C1/§2.1) ; (2) *`generate` sur un document à copie modifiée ouvre deux transactions* (C3) ; (3) *la copie de travail de A part dans l'état servi* (C8) ; (4) *`receive` pose le fichier hors du Dossier des documents* (C5) ; (5) *un `INSERT` en doublon de version est-il rendu en refus propre au rejeu du point ?* (C10) ; (6) *un poste sans la méthode reçoit l'opération : que se passe-t-il ?* (R-ANCIEN).
- **Terminé quand** : contrats ajoutés, essais d'inventaire verts, les six sondes documentées (résultat réel, pas supposé).

### 5.2 DOC-1 — Documents, versions et fichiers · **16 à 26 $** [H] · UC-42, UC-25, UC-27

- **Fichiers** : `documents/{service,index,migrations}.ts` ; `sync/{contents,reduced,station,realign,recovery-fields}.ts` (passages P-6) ; essais `tests/integration/documents-replication-deux-postes.test.ts` (nouveau), adaptation de `documents-dossier-partage`, `sync-etat-reduit-fichiers-objets`, `sync-fichiers-objets`, `documents-portees`, `recovery-fields-inventory`, `capture-declarations`, `migrations-frozen`.
- **Contenu** : réordonner `generate`/`importFile`/`importVersion`/`syncOne`/`setArchived` en *préparer → déclarer → une transaction* (C3) ; `applyRecord` partagé ; `newEntityId()` (C2) ; migration `project_id` + `document_working_copies` ; `replication` + `managedFiles` ; base de la copie de travail ; copie de travail retirée de l'état servi ; extension « localiser » pour le Dossier des documents ; `withoutContent` > 128 Mio ; chemin dérivé ; avertissement macros D-SD-6 A.
- **Essais (rouges d'abord)** : deux postes simulés (point + A + B) — *document généré sur A visible sur B, même fichier à l'octet près* ; *import* ; *nouvelle version* ; *relevé d'une modification hors application* ; *archivage* ; *B ouvre, A ajoute v2, B n'enregistre pas de fausse v3* (C4) ; *copie modifiée de B conservée à l'arrivée de v2* ; *Dossier des documents partagé : aucune copie recréée, fichier vérifié par empreinte* ; *fichier de 128 Mio + 1* → `withoutContent` ; *contenu absent du point* → « réessayer » ; *compte en lecture seule*, *projet non lu*, *accès partiel* (D-SD-2 B) ; *trois espaces identiques* (empreintes comparées) ; *aucun chemin ni octet dans `sync_ops.params`*.
- **Terminé quand** : le parcours est prouvé à deux postes simulés **et** `tests/qualite/equipe-deux-instances.spec.ts` étendu (DOC-4) ne reste pas rouge. Jamais « terminé » sans cette preuve (CLAUDE.md).
- **Risques** : refonte de `service.ts` (2 881 lignes, zone partagée avec `sd-FUITE-PC`) ; ordre fichier/ligne ; texte de recherche volumineux.

### 5.3 DOC-1b — Durcissement après revue adversariale · **7 à 12 $** [H]

Équivalent de REP-IMP-3. Revue du code par une session indépendante qui cherche : concurrence de versions (Q1), droit retiré entre-temps, rejeu interrompu entre fichier et ligne, trois postes, doublons, texte volumineux, dossier partagé injoignable, réalignement d'un poste qui perd puis regagne un projet, poste restauré. Chaque défaut confirmé : essai rouge, correction, vert.

### 5.4 DOC-2 — Modèles · **10 à 17 $** [H] (+ 4 à 8 $ côté K pour le magasin d'espace, §4 n° 6) · UC-23, UC-24

- **Préalable** : extension K du magasin (contenu d'espace) ; décision **Q2**.
- **Fichiers** : `documents/{service,index}.ts` ; `sync/` (K) ; `recovery-fields.ts` ; essais deux postes.
- **Contenu** : `recordTemplate`, `recordTemplateVersion` ; `managedFiles` sur `document_template_versions` ; captées telles quelles : `associate`, `dissociate`, `update`, `setBindings`, `publish`, `discardDraft` ; règle de numéro de version de modèle concurrent identique à §3.5.
- **Essais** : modèle importé sur A, document **généré sur B** à partir de lui (le cas métier) ; publication tardive refusée proprement ; modèle `keep` selon la réponse à Q2.

### 5.5 DOC-3 — Packs · **3 à 6 $** [H] · UC-13

- **Fichiers** : `packs/{service,index}.ts`, `contracts/api/packs.ts`, `recovery-fields.ts`, essais. Aucune migration, aucun fichier.
- **Essais** : pack créé sur A (avec référence de modèle) présent sur B ; même clé et version en parallèle → refus présenté ; `packs.resolveTemplates` sur B après DOC-2.

### 5.6 DOC-4 — Preuve d'assemblage et documentation · **5 à 9 $** [H]

- `tests/qualite/equipe-deux-instances.spec.ts` (deux instances réelles, trousseau) étendu : document généré sur A visible sur B, version concurrente refusée avec reprise ; guide `08-documents-modeles.md` (retirer « non répliqué »), `docs/STATUS.md`, registre, `docs/guide/13-comptes-equipe.md`.
- **Statut honnête à garder** : prouvé à deux instances **sur Linux**, pas sur deux vrais PC Windows (REV-EQ-5 (b) reste reporté) → UC-42 ne passe pas « vérifié » sur cette seule base.

### 5.7 Totaux et ordre

| Ordre | Tranche | Coût [H] | Dépend de |
|---|---|---|---|
| 1 | DOC-0 | 5-9 $ | décision d'ordre avec SD (§4) |
| 2 | DOC-1 puis DOC-1b | 23-38 $ | DOC-0, Q1 |
| 3 | DOC-3 (peut aller en parallèle de DOC-1b : fichiers disjoints) | 3-6 $ | DOC-0 |
| 4 | DOC-2 | 10-17 $ (+4-8 K) | DOC-1, magasin d'espace, Q2 |
| 5 | DOC-4 | 5-9 $ | DOC-1 à 3 |
| | **Total** | **46 à 79 $ + 4-8 $ K = 50 à 87 $** | |

À titre de repère seulement : la fiche SD annonçait **77 à 117 cycles** « avant la sortie » (unité différente, non convertible) pour une cible plus large (numéro au point, validation en équipe, copies partielles, coédition).

### 5.8 Ce qui n'est **pas** dans ce plan (reste en pause, limites écrites)

- Numéro de version attribué par le point et version « en attente » (D-SD-1 A) → Q1.
- Validation en équipe (D-SD-13 A, R-VAL) : une validation faite pendant qu'une version arrive **n'est pas détectée** en première livraison ; à écrire au guide.
- Accès partiel aux fichiers (D-SD-2 B, T5), invités de réunion (D-SD-8 A), publication de modèle exigeant le point (D-SD-12 B), modes de modèles privés (D-SD-10), coédition et présence (D-SD-7), transfert de gros fichiers repris après coupure (D-SD-5, T3d).
- `sd-FUITE-PC` (marque d'ouverture) : sa livraison reste indépendante, sous réserve de §4.

---

## 6. Questions au propriétaire

**Q1 — Deux personnes ajoutent une version au même document en même temps (le cas d'exemple de la mission).**
- (a) **Le point accepte la première ; la seconde est refusée, son fichier est conservé, et un bouton « Enregistrer comme version suivante » la renvoie** *(recommandé pour la première livraison)*. Rien n'est écrasé ni perdu. Coût : celui du plan.
- (b) **Le point numérote dans l'ordre d'arrivée, la version reste « en attente » sans numéro chez son auteur** (c'est la décision **D-SD-1 A** déjà prise). Il faut le « retour au point » (renumérotation chez l'auteur, déclencheur d'immutabilité à relâcher, chemins par identifiant) : **+ 25 à 40 $ [H]**, plus de risque.
- (c) Dernière écriture gagnante : **déconseillé**, contredit UC-27.
- **Recommandation : (a) maintenant, (b) plus tard si l'usage le justifie.** Choisir (a), c'est **différer D-SD-1 A** : à confirmer expressément.

**Q2 — Un modèle importé en gardant ses métadonnées identifiantes (nom d'auteur, société…) doit-il être partagé à l'équipe ?**
- (a) *Oui, avec un avertissement à l'import en équipe (« ce modèle sera visible de tous »)* *(recommandé)* : cohérent avec D-SD-0 A ; le propriétaire garde le choix (R-16) ; les trois modes de D-SD-10 viendront plus tard.
- (b) Non : il reste sur son poste, avec un message ; coût en plus : une colonne et une règle (+1 à 2 $ [H]).
- (c) Aucun modèle ne voyage en première livraison (on y génère, les autres reçoivent les documents) : DOC-2 est reportée ; le cas « modèle importé sur A, document généré sur B » n'est alors pas couvert.

**Q3 — Périmètre : livrer cette version légère et laisser en pause le reste de SD (§5.8) ?** *Recommandé : oui.* Sans cela, le plan lourd de SD (77 à 117 cycles) n'a pas de raison d'être abandonné.

*Pas des questions* (décisions déjà prises, reprises telles quelles) : D-SD-0 A, D-SD-2 B, D-SD-4 C, D-SD-5, D-SD-6 A, D-SD-9 A, D-SD-11.

---

## 7. Relecture adversariale de ce document (ce qui casserait)

Faite une fois, contre le texte ci-dessus ; chaque cas dit sa disposition.

| # | Cas | Ce qui casserait | Disposition |
|---|---|---|---|
| 1 | `generate` d'un document dont la copie a été modifiée hors application | deux transactions → « journaliser sous » refusé ou journal ouvert sur la mauvaise opération | **Traité** : C3, réordonnancement en trois temps, relevé **inclus** dans `versions[]` de la même opération ; sonde (2) |
| 2 | Origine et rejeu n'écrivent pas dans le même ordre | `createdIds` divergents, ids imposés mal rangés | **Traité** : `applyRecord` unique (§3.1 point 3) ; essai « mêmes identifiants sur A, point, B » |
| 3 | `relativePath` reçu dans l'opération | écriture hors de l'espace (`..`, chemin absolu) | **Traité** : chemin dérivé de champs validés, segments portables refusés (§3.3) |
| 4 | Fichier présent mais **autre contenu** au chemin (dossier partagé, poste en retard) | écrasé, ou jugé bon parce qu'il existe (`existsSync`, `contents.ts:735`) | **Traité** en principe (vérification par empreinte, jamais d'écrasement, signalement) ; **[O]** le code actuel ne vérifie que l'existence : à corriger par DOC-1 |
| 5 | Même fichier déposé par deux postes (même empreinte) | doublon au magasin | Sans effet : la clé est (empreinte, projet), dépôt idempotent (`HEAD` avant `PUT`) |
| 6 | Dépôt refusé (écrivain limité) puis opération envoyée | version sans contenu chez les lecteurs | **Traité** : l'opération reste retenue (T3a, règle du contrat) ; essai |
| 7 | Poste B hors ligne très longtemps | gros retard de contenus, point recréé | `receive` réessaie à chaque cycle ; contenu `404/410` → « absent du point », le poste auteur redépose (mécanisme C5 existant) ; **[O]** durée de conservation au point non étudiée |
| 8 | Droit retiré à l'auteur entre l'écriture et le rejeu | version rejouée avec des droits périmés | Le rejeu revalide les droits **du compte auteur** (garde du dispatcher) ; refus → récupération. Essai demandé |
| 9 | Compte en lecture seule qui « enregistre » | n'émet rien | Garde d'accès à l'origine (catalogue) |
| 10 | Un compte partiel reçoit des lignes de versions (portée projet via `items`) | fuite de fichiers de documents d'un projet à demi lu | **Traité** par D-SD-2 B ; essai rouge d'abord ; **[O]** la portée `project` sert-elle ces lignes à une copie partielle ? à établir par sonde |
| 11 | Texte de recherche > 1 Mio | opération trop grosse, ou ligne différente d'un poste à l'autre | Plafond + recalcul ; limite écrite ; variante propre chiffrée (§3.3) |
| 12 | Déclencheur d'immutabilité vs migration de remplissage de `project_id` | migration qui échoue | **Traité** dans le contrat n° 7 (lever et recréer dans la même migration) ; essai de migration sur archive existante |
| 13 | Migration `0004` prise par SD | deux migrations de même numéro | §4 : renumérotation par le second ; test `migrations-frozen` |
| 14 | Dossier partagé + `receive` crée une copie locale | doublon de gigaoctets, divergence | Extension « localiser » (C5) ; essai « aucune copie locale recréée » ; sans elle DOC-1 ne passe pas |
| 15 | Copie de travail d'un poste B reçue par l'état servi | brouillon d'autrui chez un tiers | **Traité** (§3.4, sous-dossier servi) ; essai (3) |
| 16 | Opération `record*` énorme (beaucoup de `versions[]`, longs `bindings`/`report`) | dépasse les 8 Mio d'envoi | Chaque `versions[]` est petit (sans octets, texte plafonné) ; **[O]** `report`/`bindings` d'un modèle riche : mesurer, comme REP-IMP l'a fait (2,37 Mo pour 5 000 lignes) |
| 17 | Rejeu qui échoue à mi-chemin (fichier posé, ligne non écrite) | fichier orphelin | Le fichier est posé **après** la ligne (comme `addAttachment`, rejeu : ligne écrite d'abord, passe de réception ensuite) ; nettoyage des orphelins par le contrôle d'intégrité existant (**[O]** à vérifier) |
| 18 | Pack rejoué dont la **version du logiciel** du poste B diffère | contenu non lisible | Le pack complet est écrit tel quel (somme de contrôle) ; sa lecture suit les règles existantes de `packs.get` |
| 19 | `imports.recordDocuments`, qui note l'import de documents d'un dossier | double enregistrement | Aucun appel imbriqué à `documents.importFile` trouvé (`imports/service.ts:1567-1596` ne fait que des contrôles de droit) ; **[O]** à confirmer par essai |
| 20 | Poste plus ancien | saut ou divergence silencieuse | R-ANCIEN + sonde (6) ; **[O]** |
| 21 | Chevauchement avec COLLAB-0 | deux mécanismes de « version de base » | Le champ `baseVersionId` de §3.2 est volontairement **local** à `documents` ; si COLLAB-0 introduit un jeton générique, on l'adopte (une seule source) — **à décider à l'intégration, un seul responsable** |

**Défauts trouvés par cette relecture et ajoutés au document** : #4 (vérification par empreinte du fichier présent), #10 (portée des lignes pour les comptes partiels), #12 (déclencheur dans la migration), #14 (coût du Dossier partagé), #16 (taille des `report`/`bindings`), #17 (orphelins), #21 (une seule source du jeton de base).

---

## 8. Points ouverts

- **[O]** Sonde (5) : un doublon de version au rejeu *du point* est-il un refus propre ? Si c'est une erreur interne, DOC-1 doit d'abord ajouter un contrôle explicite (`baseVersionId`).
- **[O]** Sonde (6) / R-ANCIEN : comportement d'un poste qui ne connaît pas la méthode.
- **[O]** La portée `project` sert-elle des lignes `document_versions` à un compte partiel ? (jusqu'ici uniquement lu dans `types.ts:394-412`, pas essayé.)
- **[O]** Durée de conservation des contenus au point, point recréé (`CONTENT_GONE_STATUS`) : non étudiée.
- **[O]** `document_working_copies` dans le report du réalignement (`realign.ts`) : non lu en entier.
- **[O]** Texte de recherche : plafond 1 Mio et recalcul, ou table propre au poste ? (à trancher à la relecture de DOC-0, pas par le propriétaire.)
- **[O]** Ordre avec `sd-FUITE-PC` (même `service.ts`, même `index.ts`, migration `0004`) et avec **COLLAB-0** (jeton de version de base) : décision de la coordination avant DOC-0.
- **[O]** Registre : inscrire `UC42.replication-documents`, `UC42.replication-packs` ; CTRL-5 : une seule fonction, un seul responsable.
- **Non vérifié** : tous les coûts (**[H]**), le comportement réel de l'essai à deux instances sous Windows, l'ensemble de la fiche SD (non lue en entier).
