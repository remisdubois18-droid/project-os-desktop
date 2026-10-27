# « Version en attente » (D-SD-1 A, D-49) : conception du port au retour et de la renumérotation (DOC-1C-CONCEPTION)

- **Date** : 2026-10-27 · **Base** : `claude/scr-integration` à `a65815795265be7c1278154cfeeafcc6217b0917` (vérifié : `git rev-parse HEAD` et `git rev-parse origin/claude/scr-integration` donnent ce même SHA ; la branche `claude/doc-1c-conception` en part sans commit propre au démarrage)
- **UC** : UC-42, UC-27 · **Nature** : conception seule. Aucun code, aucun essai modifié, **aucune commande de test lancée** (seules des lectures de fichiers et des commandes `git` ont été exécutées).
- **Décisions de départ [DEC]** : D-49 (« Version en attente (D-SD-1 A) », surcoût annoncé 25 à 40 $ [H]) ; D-SD-1 A : *« une version créée sur un poste en équipe reste « en attente » sans numéro jusqu'au point, puis prend son numéro dans l'ordre du point »* ; D-51 (DOC-1 coupé en DOC-1a, DOC-1c, DOC-1b).
- **Légende** : **[L]** lu dans le code ou un document (fichier:ligne) · **[D]** déduit de lectures · **[P]** proposé · **[V]** vérifié par une commande exécutée (ici : `git` seulement ; **aucun résultat d'essai n'est revendiqué**) · **[O]** ouvert · **[H]** hypothèse chiffrée · **[DEC]** décision déjà prise.

---

## 0. En bref

1. **Constat [L]** : le « port au retour » (`onOwnReturn`, `appliedOnReturn`, `onApplied`, tranche T0p de la fiche `sync-documents`) **n'existe pas** dans le code : `git grep -E "onOwnReturn|appliedOnReturn|onApplied"` sur la tête ne trouve que des homonymes sans rapport (extensions) [V] ; `types.ts` ne porte que `writeForms` (`src/backend/modules/types.ts:357`), dont le commentaire dit « ne déclarer `'P'` qu'avec le port au retour (T0p) ». Les branches `claude/chantier-sd-documents` et `claude/chantier-k-collaboration` ne le contiennent pas non plus [V, `git fetch` puis `git grep`] ; **les 288 autres branches distantes n'ont pas été balayées** [O].
2. **Ce que livre DOC-1a aujourd'hui [L]** : la version créée hors ligne est écrite **tout de suite** chez son auteur avec un numéro local (`nextVersion`, `service.ts:2379, 2472`), envoyée avec ce `number` ; le point la **refuse** si `baseVersionId` n'est plus la dernière version (`assertRecordable`, `service.ts:2844-2864`) ; à l'arrivée de la version du point, la version locale de même numéro est **supprimée** (`displaceLocalVersions`, `service.ts:2807-2842`, déclencheur d'immutabilité levé le temps de la transaction) et son fichier est gardé sous `recovered/`. Le numéro est donc **visible puis retiré** chez l'auteur : c'est dit (événement `version_displaced`), mais ce n'est pas « sans numéro jusqu'au point ».
3. **Proposition centrale [P]** : ne **jamais renuméroter une ligne**. La version en attente n'est **pas une ligne de `document_versions`** : c'est une ligne d'une table **propre au poste** (`document_pending_versions`), **sans numéro**. La ligne répliquée **naît une seule fois, à son retour du point, avec son numéro définitif** (`MAX(version)+1` calculé au rejeu, dans l'ordre du point, donc identique partout). Conséquence : `UNIQUE (document_id, version)`, l'immutabilité, la concordance à l'octet, l'empreinte et les chemins ne sont **jamais** en jeu ; il n'y a rien à renommer ni à citer à tort. C'est la forme décrite par la fiche SD (§2.4, §2.6) ; ce document la reprend en la **réduisant** à ce dont les versions ont besoin (§2.6).
4. **Port au retour réduit [P]** : seule la moitié « effet appliqué au retour » (`appliedOnReturn`) est nécessaire. L'autre moitié (`onOwnReturn`, réaffirmation de métadonnées de la forme P) **n'est pas nécessaire** aux versions [D]. Il tient en : une déclaration par méthode, une marque posée à la journalisation (la marque `at-return` **existe déjà** et le tirage sait déjà rejouer une opération de ce poste qui porte cette marque, `sync/service.ts:2975-3028`), et **une** règle à ajouter au réalignement (ne pas réappliquer ces opérations avant leur retour).
5. **`protocol.ts` ne change pas [D]** : le point rejoue, numérote par la règle `MAX+1` et distribue l'opération telle quelle ; aucun champ nouveau sur le fil. Le seul risque de compatibilité est le **nom de méthode** (§2.7).
6. **Coût [H]** : D-49 disait 25 à 40 $. Mon estimation de cette conception est **31 à 52 $ hors DOC-4** (§3.5) ; l'ordre de grandeur de D-49 tient pour le haut de la fourchette, pas pour le bas. Le chiffre est une hypothèse calibrée sur des chantiers voisins dont les coûts réels ne sont pas tous connus (§3.5).
7. **Recommandation (la décision est au propriétaire, §4)** : **ne pas lancer DOC-1c maintenant** ; terminer d'abord la voie actuelle (DOC-1b réduit, DOC-4), puis décider D-SD-1 A sur la foi d'un usage réel. Si le propriétaire veut D-SD-1 A comme exigence de livraison, la **voie P** de ce document est la bonne, pas une renumérotation chez l'auteur.

---

## 1. Ce que j'ai lu

| Source | Ce qu'on en retient |
|---|---|
| `CLAUDE.md`, `docs/chantiers/DOC-1C-CONCEPTION.md` | Mission, fichiers attribués, règle CTRL-5 |
| `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` en entier | §3.5 (refus + reprise), §6 Q1 (D-SD-1 A à +25-40 $), §7 (relecture), constats C3, C4, C7, C9, C10 |
| `docs/chantiers/DOC-1A-DOCUMENTS.md` en entier | journal, demandes 1 à 8 (4 : le dossier de récupération de K ne reçoit pas la version refusée ; 6 : message du poste ancien ; 8 : `HEAD` par ligne gérée) |
| `docs/chantiers/DOC-1D-POINT.md` en entier | le point ne tient pas les fichiers des versions dans son espace (corrigé par `absentOk` et `point_space`) |
| `docs/revue/SONDES_DOC0_2026-10-27.md` en entier | sonde 5 (doublon = `CONFLICT` « Cette valeur est déjà utilisée. »), sonde 6 (opération inconnue = sautée avec trace) |
| `docs/conception/propositions-2026-10-17/sync-documents.md` (12 396 lignes) | **Passages lus** : l. 866-932, 1840-1995 (formes A/P/L, port `onOwnReturn`, `supersededEqualWrite`), 2407-2425 (§2.4 méthodes), 2500-2610 (§2.4 versions en attente, §2.5 copie de travail, §2.6 numéro et versions parallèles), 3795-3830 (T0p), 5040-5075 (T3). **Non lue** : le reste (annexes, relectures v7 à v18, §2.7 à §2.17, chiffrage) |
| `documents/service.ts` | `applyRecord` n'existe pas sous ce nom : la fonction commune est `writeRecordedVersions` (l. 2873) ; `declareRecord/declareCreation/declareVersions` (2324-2357), `syncOne/prepareReleve` (2406-2485), `importVersion` (2359), `recordCreation/recordVersion` (2732-2795), `displaceLocalVersions` (2807), `assertRecordable` (2845), `pathToOpen` (2658) |
| `documents/index.ts`, `documents/migrations.ts` | `replication` (stationTables, managedFiles + `locate`), migration `0004_replication` (project_id, `document_working_copies`) |
| `sync/service.ts` | envoi/acceptation (2825-2880), tirage et règle « connue » (2964-3054), `reapplyAfterRealign` (1830-1883), `recordDivergences` (1387), message du poste ancien (3051, 3097) |
| `sync/contents.ts` (470-814) | `deposit` (par lignes gérées **et** par `fileRefs` des opérations en attente), `ensureForOp`, `receive`, `placeLocated` |
| `sync/station.ts` (350-377), `realign.ts`, `recovery.ts` (en-tête), `recovery-fields.ts` (parties `documents.*`) | élagage du magasin, tables propres au poste reportées entières, dossier de récupération, marque `at-return` à l'ouverture (`sync/index.ts:860`) et à la promotion (`realign.ts:1339`) |
| `sync-server/authority.ts` (690-870, 1245-1325, 2740-2770) | rejeu serré au point (`exclusive`), refus, `ConcurrencyIndex`, `pinnedParams`, `refsOf` |
| `core/sync/protocol.ts` (60-260) | forme des opérations, `refs`, `ConflictDetail.kind` dont `'document-version'` (sorte réservée, aucun producteur) |
| `core/sync/journal.ts` | raison `at-return` et son libellé |
| `renderer/features/documents/DocumentView.tsx` (270-430) | liste des versions, bannière « Enregistrer comme version N+1 », avertissement macros |

**Non lu** : `sync/reduced.ts`, `scopes.ts` en dehors de ce que disent les fiches DOC-1d ; `server.ts` ; le détail de `sync/recovery.ts` après l'en-tête ; les 288 branches distantes autres que les deux citées ; aucun essai existant n'a été ouvert, donc **aucune affirmation ci-dessous ne dit « un essai prouve »** — elle dit « le code dit » ou « je déduis ».

---

## 2. Conception

### 2.0 Écran par écran : ce que veut dire « en attente » (mission 1)

Principe : **un numéro n'est jamais affiché avant d'être définitif, et il ne change jamais après.** [P]

**États d'une version, vus par l'utilisateur** :

| État | Où il existe | Libellé à l'écran (français clair) | Numéro |
|---|---|---|---|
| **En attente** | seulement sur le poste de son auteur | « En attente du point » + âge (« depuis 3 jours ») | **aucun** (« — ») |
| **Acceptée n° N** | partout, identique | « Version N » | N, définitif |
| **Refusée par le point** | seulement sur le poste de son auteur, reste en attente | « Non acceptée : document archivé par Lou avant votre version. Votre fichier est conservé. » | aucun |
| **Parallèle** | partout (calculé sur les lignes répliquées) | « créée par Camille depuis la version 3, en parallèle de la version 4 (Lou) » | N |
| **Non envoyée** (poste réinscrit, jeton retiré) | poste de l'auteur | « Cette version n'a pas été envoyée : … Envoyer de nouveau / Exporter / Abandonner » | aucun |

**« Renumérotée de n à N » n'est pas un état de la voie P [D]** : comme aucun numéro n'est montré avant l'acceptation, il n'y a rien à renuméroter. Ce que l'utilisateur doit **voir et lire** au retour, c'est l'**écart entre ce qu'il attendait et ce qui s'est passé** : *« Votre version est la version 5. La version 4, ajoutée par Lou à partir de la même version 3, est arrivée avant la vôtre »*. Ce message est écrit **dans l'historique du document sur tous les postes** (événement écrit par le rejeu, donc identique partout) et affiché une fois à l'auteur par le journal de synchronisation. Un état « renumérotée de n à N » n'existerait que dans la variante rejetée « numéro provisoire affiché » (§2.1, voie R).

**Par écran** :

- **Liste des versions** (`DocumentView.tsx`, tableau ~l. 375-420) : les versions en attente du poste sont **en tête**, avant la dernière version numérotée, avec le badge « En attente du point » et la colonne « n° » vide. Les versions acceptées gardent l'ordre par numéro. La colonne « créée le » reste la date du **geste** (c'est `op.at`) : une version n° 5 peut avoir été créée **avant** la n° 4 ; l'écran le dit (« créée le 12/10 à 10:00 · acceptée après la version 4 »). L'heure d'acceptation n'est **pas** dans la ligne (elle différerait entre postes, cf. concordance) ; elle est dite à l'auteur par le journal de synchronisation (station seule).
- **Ouverture** (« Consulter », `pathToOpen`) : une version en attente s'ouvre **en lecture seule depuis la copie gardée sur ce poste** (§2.4), contrôlée par son empreinte comme toute version. Le nom proposé à l'éditeur ne contient **pas** `vN` : « …-en-attente.ext ». La **copie de travail** reste le seul fichier modifiable ; son bandeau dit « votre copie part de la version en attente » (ou « de la version N »).
- **Bandeau d'enregistrement** (l. 298) : « Enregistrer comme version {N+1} » est **faux** en équipe (le numéro n'est pas connu et d'autres versions peuvent arriver). Il devient « Enregistrer comme nouvelle version » en équipe ; en usage individuel le libellé numéroté reste (le numéro y est immédiat et certain).
- **Comparaison** (« Comparer », `documents.divergences(versionId)`) : permise sur une version en attente (lecture locale du fichier gardé) ; l'écran écrit « version en attente » à la place de « version N ». **[O]** `divergences` doit être relu pour confirmer qu'il ne suppose pas une ligne de `document_versions`.
- **Export** (Office, PDF, XML de planning) : permis, nom de fichier sans numéro (« …-en-attente »), et une ligne dans l'export lui-même n'est **pas** ajoutée (on ne modifie pas le fichier de l'utilisateur) : l'écran d'export dit « version en attente, sans numéro ».
- **Aperçu / recherche** : l'aperçu marche (même fichier local). La **recherche plein texte** ne voit **que** les versions acceptées (`search` lit la dernière ligne, `service.ts:2711`) : limite écrite, pas corrigée.
- **Validation / état du document** : « la validation couvre la dernière version **numérotée** » ; l'événement « nouvelle version créée alors que le document est terminé » (`new_version_after_validation`, `service.ts:2906`) est écrit **à l'acceptation**, pas au geste. La règle de validation en équipe (R-VAL, D-SD-13 A) **reste hors de cette conception** (§5.8 du document COLLAB).
- **Archivage** : un document qui a une version en attente **ne peut pas être archivé** depuis ce poste (message : « Une version de ce document attend l'accord du point : archivez-le une fois qu'elle est acceptée »). Raison : l'archivage sans version est immédiat aujourd'hui ; avec une version en attente il devrait attendre le retour (sinon le point verrait l'archivage avant la version et la refuserait). **[P, limite écrite]**, à valider (§4).

**Scénarios** [P] :

- **Hors ligne long (A seul)** : A enchaîne p1, p2, p3 (trois versions en attente) ; chacune a pour base la précédente (§2.3) ; elles prennent leurs numéros dans l'ordre à la reconnexion. Plafond **[O]** : nombre et taille cumulée des versions en attente par poste (à fixer ; au-delà, refus du geste avec un message, jamais une perte).
- **Trois postes** : état initial : version 3 partout. A et B hors ligne créent chacun une version depuis la 3 ; C, en ligne, crée la sienne (acceptée n° 4). A revient (envoi accepté, n° 5), puis B (n° 6).
  - Sur **tous** les postes, dans cet ordre : 4 (C, depuis 3), 5 (A, depuis 3, **parallèle** à 4), 6 (B, depuis 3, parallèle à 4 et 5).
  - A voit : « votre version est la n° 5 (après la n° 4 de C) » ; B : « la n° 6 (après les n° 4 de C et 5 de A) ». Personne ne voit un numéro changer.
  - L'arbitrage « versions parallèles » est celui de la fiche SD (§2.6) : ouvrir chaque version, enregistrer une nouvelle version, « prendre acte » ; aucune fusion de contenu. **Hors de cette conception** : la table d'accusé de réception (`acknowledgeParallel`) ; la sorte de conflit `'document-version'` existe déjà dans `ConflictDetail` et `CONFLICT_CHOICES` (`['acknowledge']`, `sync/service.ts:4299`) sans producteur : une réutilisation est possible **[O]**.
- **Au retour** : l'opération revient du point à sa place dans l'ordre ; la version prend son numéro ; le journal dit « Version acceptée : n° 5 » ; la ligne « en attente » disparaît de la liste et la ligne « Version 5 » apparaît au même endroit relatif.

### 2.1 Deux voies possibles et pourquoi la voie P

| | **Voie R — écrire la ligne tout de suite, la renuméroter au retour** | **Voie P — ligne propre au poste, la ligne répliquée naît au retour** *(proposée)* |
|---|---|---|
| Ligne `document_versions` chez l'auteur avant l'accord | oui, avec un numéro provisoire | **non** |
| `UNIQUE (document_id, version)` | collisions au retour (A a un v3 local, le point a déjà un v3 de B → il faut le pousser à v4 ; deux postes qui échangent v3/v4 : impasse sans table de passage) | jamais : `MAX+1` à l'insertion unique |
| Immutabilité (déclencheur sur tout `UPDATE`/`DELETE`, `migrations.ts` l. 89-93 [L]) | à lever pour renuméroter (comme `displaceLocalVersions` le fait déjà pour supprimer) | intacte |
| Chemin du fichier (`.../versions/v<N>-<nom>`, dérivé du numéro [L], `service.ts:2892`) | à **renommer** chez l'auteur au retour, avec reprise après interruption | calculé une fois, à la naissance de la ligne |
| Lignes identiques à l'octet (concordance, `SELECT *`, C9 [L]) | différentes entre le geste et le retour ; transitoirement non concordantes | jamais de ligne provisoire ; concordance tenue |
| Historique (`events`) | textes « version 3 » déjà écrits chez l'auteur, à corriger | écrit une fois, au retour, identique partout |
| Liens « version n » déjà cités | peuvent pointer la mauvaise version | aucun numéro avant l'accord ; après, immuable |
| Numéro qui change **en silence** | c'est le risque central | impossible |

La voie R est celle que D-49 laissait entendre (« renumérotation chez l'auteur » dans COLLAB Q1 b) ; elle est **plus risquée sur les données** et ne diminue pas le travail dans le cœur de synchronisation. **Elle n'est pas proposée.**

### 2.2 Cycle de vie d'une version en attente (voie P) [P]

```
geste (generate / importFile / importVersion / syncExternal), en équipe
  ├─ écrit chez l'auteur, dans UNE transaction :
  │     document_pending_versions (version_id imposé, operation_id, base_version_id,
  │        sha256, taille, fichier_gardé, métadonnées de la version, note, créé_le/par)
  │     [création de document : l'objet du noyau + document_details existent tout de suite]
  │     copie de travail : référence → cette version en attente (§2.5)
  │   et journalise l'opération sous documents.record… avec marque « appliquée au retour »
  ├─ copie gardée : files/documents/<doc>/pending/<version_id>-<nom>   (station seule)
  └─ contenu au magasin (files.stage) → dépôt au point par le cycle (deposit, fileRefs de l'opération)

le point rejoue (source 'point', rejeu serré, une opération à la fois)
  ├─ refus possible : document supprimé/archivé, projet clôturé, droit retiré, contenu absent
  │     → version reste en attente chez l'auteur avec le motif (aucun refus « de concurrence »)
  └─ accepté : INSERT document_versions (version = MAX+1, id imposé, created_at = op.at,
        created_by = compte de l'opération, base_version_id = celui de l'opération),
        événements « version N … » ; l'opération est distribuée telle quelle

les autres postes la reçoivent (source 'received')
  └─ même gestionnaire : même INSERT, même MAX+1 → même numéro ; le fichier arrive par le
     magasin (ensureForOp avant, receive après) ; chemin dérivé de N

l'auteur la reçoit à son tour (sa propre opération, marquée « appliquée au retour »)
  └─ le tirage la rejoue (au lieu de la sauter) ; le gestionnaire trouve la ligne en attente
     par operation_id : écrit la ligne répliquée, supprime la ligne en attente, écrit les
     événements, dans la même transaction ; après la validation : fichier gardé → chemin
     définitif (ou, à défaut, pose par la passe de réception depuis le magasin)
```

**Le numéro** : `MAX(version)+1` lu **au rejeu**, dans la transaction du rejeu, sur le document visé. Chaque poste rejoue les opérations dans l'ordre du point [L, `sync/service.ts:2964`], et les lignes de `document_versions` d'un poste ne viennent que de ces rejeux (et de l'état initial, qui est l'état du point à un numéro d'ordre donné) ⇒ le `MAX` vu est le même partout [D]. Les versions en attente d'un poste n'étant **pas** dans `document_versions`, elles ne perturbent pas ce `MAX`. Au point, le rejeu est serré (`exclusive`, `authority.ts:702`) : pas de course entre deux opérations. Un doublon de numéro ne peut plus venir que d'un état corrompu : il tombe dans le chemin « erreur interne : rien n'est enregistré, nouvel essai possible » (`authority.ts:816-818`), **pas** dans un refus définitif [L].

**Le paramètre `number` disparaît de l'opération** (aujourd'hui `recordedVersions[].number`, contrôlé par `assertRecordable`, `service.ts:2861`). Le nom de fichier porté par `fileRefs` devient **sans numéro** (le contrôle `ref.fileName !== v.fileName`, `service.ts:2881`, change de forme) ; le récepteur dérive `v<N>-<nom de la copie de travail>`.

**La base (`base_version_id`)** : l'opération porte l'**identifiant** de la version d'où vient la copie de l'auteur, **même si cette version est elle-même en attente** (version suivante de la même chaîne d'un poste). Comme les opérations d'un poste sont rejouées dans l'ordre [L, `service.ts:2901`], cet identifiant existe déjà au moment où la suivante est rejouée. Si la précédente a été refusée, la suivante l'est aussi (même document, même cause) ; sinon la base inconnue est traitée comme « parallèle à vérifier », jamais comme une erreur. *Différence avec la fiche SD* (qui porte `accepted_base_version_id`) : porter l'identifiant de la version réellement utilisée évite de marquer à tort « parallèle » une version qui suit la précédente du **même** poste.

Une version est **parallèle** si sa base n'est pas la ligne qui la précède par le numéro. Calcul à la lecture, sur des lignes répliquées ⇒ identique partout. Colonne nouvelle **répliquée** `document_versions.base_version_id` (migration `ADD COLUMN`, nullable : les lignes existantes disent « base inconnue »).

### 2.3 Création de document en attente [P]

`recordCreation` crée un objet du noyau, ses compléments et sa première version. En équipe :

- **L'objet (`items`) et `document_details` existent tout de suite chez l'auteur** (le document apparaît dans la liste, comme aujourd'hui) ; **la version 1 est en attente**.
- Au retour, le gestionnaire doit reconnaître « mon objet existe déjà » (ligne en attente trouvée par `operation_id`) et **n'écrire que la version** ; ailleurs, il crée l'objet comme aujourd'hui (`recordCreation`, `service.ts:2732`).
- **Création refusée par le point** (projet clôturé, droit retiré) : l'objet reste **seulement chez l'auteur**. C'est déjà le cas d'une création refusée d'un objet du noyau aujourd'hui **[O]** (comportement actuel non rouvert ici) ; l'écran doit dire « document non synchronisé : … » et offrir « exporter le fichier ».
- **Référence lisible (`ref`, « DOC-007 »)** : deux créations hors ligne peuvent recevoir la même référence ; le mécanisme existant (`recordDivergences`, `sync/service.ts:1387`) **enregistre l'écart et le présente** (« la référence du point fait foi »), sans la corriger. C'est un **voisin non traité** par D-SD-1 A (il vise les numéros de **versions**). À mentionner au propriétaire (§4).

### 2.4 Fichiers [P]

- **Contenu** : `files.stage` au geste (comme DOC-1a, `recordedVersions`, `service.ts:2296`) ; l'opération porte `fileRefs` (empreinte, taille, nom **sans numéro**) et `projectId` au premier niveau ⇒ `ManagedFiles.deposit` le dépose déjà **par les opérations en attente** (`opts.mine`, `contents.ts:648-661`) et `blocksSend` retient l'envoi tant que le dépôt n'est pas confirmé [L]. **Aucun changement du transport.**
- **Copie gardée** : `files/documents/<document>/pending/<version_id>-<nom>` (dossier du poste, **non servi** : `servedSubdir: 'versions'` ne sert que `versions/` [L, `index.ts:381`]). Elle est la source de **lecture locale** (« Consulter ») et le filet de sécurité si le magasin perd le contenu : `onSessionOpen` du module re-dépose au magasin (`files.stage`) le contenu de toute version en attente qui manque. **[O]** à prouver : le réalignement garde-t-il le magasin des opérations en attente ? (`sync/station.ts:353-377` n'élague que ce qu'aucune ligne gérée ne désigne ; les contenus d'écritures non acceptées passent au dossier de récupération, `recovery.ts` en-tête.) La copie `pending/` rend la question non bloquante mais le test est à écrire. **Limite [D]** : `pending/` est sous le dossier d'objet `files/documents/<document>/` (`objectFileDirs`), pas dans un `stationFileDirs` : il suit la ligne du document ; si le réalignement retire le projet, le sort de `pending/` (récupération ou perte) n'est **pas établi** [O] — essai rouge d'abord, éventuellement un dossier propre au poste distinct.
- **Chemin définitif** : *qui* et *quand* ? Le **gestionnaire du retour**, dans le crochet qui suit la validation de sa transaction (même schéma que le `cleanup` de `recordVersion`, `service.ts:2793`) : déplacement de `pending/…` vers `versions/v<N>-<nom>`. Reprise : si le déplacement n'a pas eu lieu (arrêt), la **passe de réception** (`ManagedFiles.receive`, exécutée dans le même cycle après le tirage, `sync/service.ts:3082`) pose le fichier depuis le magasin, **jamais par-dessus un fichier existant** (`contents.ts:799-803`). Pour une version de plus de 128 Mio (`withoutContent`, D-SD-5) rien n'est dans le magasin : **seul** le déplacement fait foi ; si le fichier `pending/` manque, la ligne reste « sans fichier » comme dans DOC-1a, et le point la tolère (DOC-1d).
- **Version de plus de 128 Mio** : acceptée au point, numérotée normalement, contenu non transporté (comme DOC-1a). *Différence avec la fiche SD* (« en attente sans numéro tant que T3d n'est pas livrée ») : plus simple ici, car il n'y a plus de numéro à ne pas donner.
- **Dossier des documents partagé** (P4B, `locate`) : le fichier définitif est posé via `locate` par la passe de réception (déjà le cas) ; la copie `pending/` reste dans l'espace du poste, jamais dans le dossier partagé.

### 2.5 Copie de travail : base **et** référence [P]

Aujourd'hui `document_working_copies` porte une seule colonne `base_version_id` (de quelle version vient la copie), utilisée **à la fois** pour comparer la copie (relevé) et pour décider de la rafraîchir (`pathToOpen`, `service.ts:2689-2695`). Avec une version en attente, les deux rôles se séparent (la fiche SD §2.5 l'avait vu) :

- `base_*` : la dernière version **acceptée** d'où vient la copie (sert à décider un rafraîchissement) ;
- `ref_*` (colonnes nouvelles, table propre au poste) : le dernier contenu **enregistré depuis cette copie**, accepté ou en attente (sert à décider qu'une copie est « modifiée »).

Sans cette séparation, une copie intacte dont la référence est une version **en attente** serait prise pour « intacte par rapport à une version plus ancienne » et **écrasée** par un rafraîchissement : la modification de l'utilisateur serait perdue. Cas ajouté à la relecture (§5, n° 9).

### 2.6 Le port au retour : contrat, appel, idempotence (mission 2)

**Ce qui est nécessaire [D]** (par rapport à T0p de la fiche SD, qui livrait aussi `onOwnReturn` pour la ligne `projects` et les lignes figées du noyau) :

| Élément de T0p | Nécessaire aux versions ? |
|---|---|
| `ReplicationDeclaration.appliedOnReturn?: readonly string[]` (méthodes dont l'effet n'est écrit qu'à leur retour) | **oui** |
| Rejeu au tirage d'une opération de ce poste marquée à appliquer au retour | **oui — existe déjà** (`at-return`, `sync/service.ts:2975-3028`) |
| Ne pas réappliquer ces opérations au réalignement | **oui — à ajouter** (`reapplyAfterRealign` rejoue aujourd'hui toute opération `pending`, `service.ts:1836-1881`) |
| `onApplied` (crochet de fin, y compris « retour sauté ») | **non** : le gestionnaire fait tout dans sa transaction ; le « retour sauté » n'existe pas puisque l'opération n'est jamais sautée |
| `onOwnReturn` (réaffirmer `updated_at/by`, `rev`, colonnes mixtes) | **non** : la ligne naît au retour avec les valeurs de l'opération, aucune colonne n'est récrite |

**Contrat [P]** (COORD pour `types.ts`, K pour `sync/**`) :

1. `ReplicationDeclaration.appliedOnReturn?: readonly string[]` — liste de méthodes (rejeu seul) de **ce** module.
2. **Journalisation** : `journalUnder(method, params)` (`workspace/session.ts:225`, aujourd'hui sans option) reçoit un paramètre facultatif « à appliquer au retour » ; l'opération est journalisée avec `reason = 'at-return'` dès sa création. Le module décide **par appel** (une opération `recordVersion` sans version, un simple archivage, reste immédiate : `versions.length === 0` ⇒ pas de marque).
3. **Tirage** : inchangé (la marque `at-return` fait déjà rejouer la propre opération du poste, source `received`, et efface la marque après succès, `service.ts:3023-3028`).
4. **Réalignement** : `reapplyAfterRealign` **saute** les opérations marquées `at-return` dont la méthode est déclarée `appliedOnReturn` (elles gardent leur marque, le libellé du journal existe déjà : « non réappliquée au réalignement : son effet s'appliquera à son retour du point », `journal.ts:82`). Même règle pour les marquages de masse (`sync/index.ts:860`, `realign.ts:1339`) : ils posent déjà `at-return` sur toutes les opérations `pending`, ce qui est **compatible** ici.
5. **Aucun** changement de `core/sync/protocol.ts` ni de `sync-server/authority.ts` (§2.7).

**Appel par `sync/service.ts`** : le tirage appelle `this.replay(...)` comme pour toute opération reçue [L, 2993-2997] ; le gestionnaire du module reconnaît « mon opération » par la **présence d'une ligne `document_pending_versions` portant `operation_id = callInfo().operationId`**.

**Idempotence et rejeu interrompu** [P] :

- Le gestionnaire est **une transaction** (ligne répliquée + suppression de la ligne en attente + événements). Arrêt avant la validation : rien d'écrit, la marque `at-return` reste, le tirage suivant rejoue. Arrêt **après** la validation et **avant** l'effacement de la marque (`service.ts:3027`) : le tirage suivant rejoue encore ⇒ le gestionnaire doit répondre **succès sans rien écrire** quand la ligne répliquée de cet `operation_id` existe déjà (identifiant imposé présent). **Essai « rejeu double » obligatoire.**
- Si le déplacement du fichier échoue après la validation : la passe de réception ou le prochain `pathToOpen` le répare ; la ligne dit « fichier introuvable » tant que ce n'est pas fait (même mécanisme que DOC-1a).
- Rejeu du point lui-même (source `point`) : une seule fois par identifiant d'opération (`logRow`, `authority.ts:728-745`) [L].

**Boucle de retour** : le rejeu d'une opération reçue **n'est pas re-journalisé** (`declareRecord` sort si `info.replayed`, `service.ts:2326` [L]) ⇒ pas de nouvelle opération, donc pas de boucle.

### 2.7 `protocol.ts`, nom des méthodes, poste ancien et point ancien (mission 2)

- **`core/sync/protocol.ts` : aucun changement [D].** `params` est `z.unknown()` (`protocol.ts:140`) ; le numéro n'est pas attribué en réécrivant les paramètres (contrairement à `pinnedParams`, qui ne sait figer qu'une écriture d'**une seule** entité sans création, `authority.ts:1029` — donc inutilisable ici) mais **déduit** au rejeu. `refs` (`refsOf`, ne lit que `items.ref`, `authority.ts:2747`) n'est pas employé.
- **Poste ancien (sonde 6 [L du rapport])** : une opération inconnue est **sautée avec trace** (`UNSUPPORTED`), pas d'arrêt, pas de divergence signalée. DOC-1a a ajouté un message à l'écran **si** `r.error.code === 'UNSUPPORTED' && op.method.startsWith('documents.record')` (`sync/service.ts:3051`). Conséquence pour D-SD-1 A :
  - **si les méthodes gardent leurs noms** (`documents.recordVersion`) mais changent de forme (plus de `number`, `fileRefs` sans numéro), un poste qui a la version DOC-1a rejettera l'opération en `VALIDATION` (schémas stricts, `documents.ts:709-740`) ⇒ **ni `UNSUPPORTED` ni message** : il compte « reçue non appliquée » sans dire « mettez à jour » et **perd la version en silence apparent** ;
  - **si les méthodes ont de nouveaux noms** commençant par `documents.record` (p. ex. `documents.recordSubmittedVersion`, nom à fixer par FORMATS), un poste ancien répond `UNSUPPORTED` et le message existant s'affiche ✓.
  - Recommandation **[P]** : nouveaux noms **si** un poste porteur de DOC-1a a été donné à une vraie équipe ; sinon modification en place avant toute diffusion. **Question de fait à poser à ORCH [O]** : DOC-1d écrit « aucun point en service n'a de document répliqué (DOC-1a n'est pas livrée) » ; je ne peux pas le vérifier.
- **Point ancien** : le point exécute le **même code de modules** que les postes (`syncCapturePort(this.app)`, `authority.ts:704`). Un point plus ancien que les postes répond `UNSUPPORTED` au rejeu ⇒ **refus définitif** de chaque version (`authority.ts:795-796`). Avec le D-SD-1 A, ce refus **ne perd rien** (la version reste en attente chez son auteur) et le motif est dit. Règle à écrire au guide : **mettre le point à jour avant les postes** (R-ANCIEN-POINT).
- **Aucune négociation de version** n'existe dans le protocole [L, rapport sondes] ; ce document n'en ajoute pas (hors mission, D-51).

### 2.8 Refus, « jamais acceptée », dossier de récupération [P]

- **Refus au point** (remplacent le refus de concurrence) : document supprimé, archivé, projet clôturé, droit retiré, contenu introuvable. La version **reste en attente** avec le motif (celui du journal du poste, par `operation_id`). Actions offertes, jamais automatiques : **Renvoyer** (poste réinscrit : le renvoi « sur demande » des opérations de l'ancien nœud existe déjà, `sync/service.ts:1929` ; refus définitif : nouvelle opération avec un **nouvel identifiant de version**, l'ancienne ligne en attente est remplacée, car un refus ne se renvoie pas — `resendable: false`, rapport des sondes), **Exporter le fichier**, **Enregistrer comme nouveau document** (si le document d'origine est archivé), **Abandonner** (confirmation, après proposition d'export).
- **« Jamais acceptée »** : poste réinscrit (ses opérations de l'ancien nœud ne sont **jamais renvoyées en silence**, seulement sur demande, `sync/service.ts:1896, 1929` [L]), jeton retiré, droit retiré durablement. La version reste en attente **sans expiration automatique** (D-SD-9 A : « rien n'est retiré sans son choix ») ; l'écran montre son âge et le motif ; « Renvoyer » est offert.
- **Dossier de récupération de K (T1c)** : la table `sync_recovery_items` a déjà les sortes `'working-copy'` et `'document'` dans son `CHECK` (`recovery.ts`, `ensureRecoveryTables`) sans producteur. **Source unique [P]** : la ligne `document_pending_versions` (CTRL-5 : une seule fonction, un seul responsable). K n'en reçoit pas de copie ; l'écran de récupération peut **lister** ces versions en lecture, et « Abandonner » passe par le module. **[O]** (avec K, demande 4 de DOC-1a) : afficher ces entrées dans l'écran de récupération ou seulement sur la fiche du document.
- **Effacement** : seul le propriétaire de la version (action « Abandonner », avec confirmation) retire une ligne en attente et son fichier ; le réalignement **ne l'efface pas** (table et dossier propres au poste, reportés **entiers**, `recovery.ts` en-tête et `realign.ts:468-478` [L]).

### 2.9 Comparaison honnête avec la voie actuelle (refus + reprise)

| | **Voie actuelle (DOC-1a livrée)** | **D-SD-1 A, voie P (ce document)** |
|---|---|---|
| Ce que voit l'auteur d'une version concurrente | une version « v3 » qui disparaît puis réapparaît comme « v4 » après son action ; message `version_displaced` | une version « en attente », puis « version 5 » ; aucun numéro retiré |
| Numéro visible avant l'accord | **oui** (local) | **non** |
| Refus d'une version concurrente | **oui** (`CONFLICT`, message nommant l'auteur) | **jamais** pour concurrence (parallèle signalée) |
| Travail à refaire par l'utilisateur | un clic « Enregistrer comme nouvelle version » | rien (sauf arbitrer les parallèles) |
| Travail perdu si l'utilisateur ne fait rien | non (fichier sous `recovered/`, copie de travail gardée) | non |
| Touche au cœur de synchronisation | **non** (module + 2 lectures `locate`/`servedSubdir`, déjà livrées) | **oui, étroitement** : 1 déclaration, 1 option de journalisation, 1 règle de réalignement |
| Lignes réécrites / supprimées après coup | **oui** (suppression d'une version locale sous déclencheur levé, `service.ts:2821-2824`) | **non** |
| Code propre aux modes | un chemin pour tous les modes | **deux** chemins de geste (individuel = immédiat, équipe = en attente) |
| Surface d'écran | peu | liste, bandeaux, refus, renvoi, abandon |
| Contrat `generate`/`syncExternal` | inchangé | change (`version` peut être absente, `pending`) : 124 appels de `documents.generate` dans 37 fichiers d'essai, 72 appels de `documents.syncExternal` dans 22 fichiers [V, `grep -c`] à retaper (typage) |
| Risque principal | numéro vu puis retiré ; reprise incomplète côté K (demande 4) | une exception de plus à la règle « l'opération revenue est sautée » ; états à tenir (jamais acceptée) |
| Ce qu'on jette de DOC-1a | — | `displaceLocalVersions`, `assertRecordable` (la partie concurrence), `version_displaced`, `recovered/`, le contrôle `number` |

---

## 3. Tranches (≤ 4)

**Ordre** : DOC-1c-1 → DOC-1c-2 → DOC-1c-3 → DOC-1c-4. DOC-1b (durcissement de DOC-1a) : son chapitre « concurrence de versions » devient **sans objet** si DOC-1c est lancé ; le reste de DOC-1b (droit retiré, rejeu interrompu, trois postes sur lignes déjà répliquées, poste restauré) est **indépendant** et peut passer avant. DOC-2 (modèles) peut réutiliser `appliedOnReturn` (fiche SD : `recordTemplateVersion`) mais **pas la version en attente** (D-SD-15 B exige la connexion). DOC-4 (preuve à deux instances) vient **en dernier** et doit contenir le scénario de ce document.

### 3.1 DOC-1c-1 — « Effet appliqué au retour » (contrat et cœur de synchronisation)

- **Fichiers** : `src/backend/modules/types.ts` (déclaration `appliedOnReturn` — **COORD**) ; `src/backend/workspace/session.ts` et `call-context.ts` (option de `journalUnder`) ; `src/backend/api/dispatcher.ts` (transmission de l'option) ; `src/backend/modules/sync/service.ts` (`reapplyAfterRealign` saute ces opérations) ; un module témoin d'essai.
- **Responsables (CTRL-5)** : `types.ts` : COORD (un seul responsable de contrat à la fois) ; `sync/service.ts` : **K (SD)**, zone non réveillée, **passage à accorder par ORCH (P-6)** ; `session.ts`/`dispatcher.ts` : à confirmer au registre (les lignes `REGISTRE_RESPONSABILITES.md` à créer : `UC42.effet-au-retour`). **Je n'ai pas relu le registre dans cette session** [O] : proposition, à confirmer.
- **Essais écrits d'abord (rouges)** : (1) module témoin : à l'appel, rien n'est écrit dans sa table répliquée ; l'opération est journalisée `at-return` ; (2) au retour, l'effet est écrit avec les paramètres servis ; (3) **refusée** : rien d'écrit, motif au journal ; (4) **réalignement** avec l'opération en attente : **non réappliquée**, marque gardée ; (5) **rejeu double** (arrêt entre la transaction du gestionnaire et l'effacement de la marque) : un seul effet ; (6) une opération **sans** la marque (même méthode, `versions` vides) reste sautée au retour.
- **Preuve** : typecheck des deux projets, lint des frontières, `sync-*`, `capture-declarations`, `recovery-*` ; rien de plus.
- **Coût [H]** : 5 à 9 $.

### 3.2 DOC-1c-2 — Versions en attente dans le module `documents`

- **Fichiers** : `documents/{service,index,migrations}.ts` (migration **`documents.0005`**, voir ci-dessous) ; `core/contracts/api/documents.ts` (méthodes d'enregistrement, résultats de `generate`/`syncExternal`, `DocumentDetail.pendingVersions`, `DocumentVersion.baseVersionId`) ; `sync/recovery-fields.ts` (classement des nouvelles méthodes) ; essais.
- **Responsables** : FORMATS (zone `documents/**`, `contracts/api/documents.ts`) ; K pour `recovery-fields.ts` (lignes `documents.*` seulement, passage déjà accordé à DOC-1a, à reconduire).
- **Migration** [P] : `documents.0005` = `ALTER TABLE document_versions ADD COLUMN base_version_id` (répliquée, nullable ; `ADD COLUMN` n'est pas un `UPDATE`, le déclencheur d'immutabilité n'est donc **pas** levé) ; table propre au poste `document_pending_versions` ; colonnes `ref_*` de `document_working_copies`. **Numéro** : `0004` est prise (`documents.0004_replication`, livrée). La branche en pause `claude/chantier-sd-documents` visait aussi `0004` (renumérotée `0005` dans la décision D-51 « si elle est relancée ») : **conflit à arbitrer par ORCH avant lancement**. Le test `migrations-frozen` fige l'empreinte à l'intégration.
- **Essais écrits d'abord (rouges)** : *deux postes simulés* : A hors ligne génère, se reconnecte ⇒ B reçoit, mêmes lignes à l'octet (`document_versions`, `events`) ; *trois postes* : l'exemple de §2.0 (numéros 4, 5, 6 identiques partout ; parallèles marquées) ; *hors ligne long* : p1, p2, p3 dans l'ordre ; *rejeu double* ; *aucun numéro dans `sync_ops.params`* ; *aucune ligne de `document_versions` chez l'auteur avant l'accord* ; *individuel* : numéro immédiat inchangé ; *copie de travail intacte non écrasée* (§2.5) ; *fichier de plus de 128 Mio* ; *Dossier partagé*.
- **Coût [H]** : 12 à 20 $.

### 3.3 DOC-1c-3 — Écrans et messages

- **Fichiers** : `src/renderer/features/documents/*` (liste, bandeaux, refus, renvoi, export sans numéro) ; `src/renderer/features/sync/*` (message d'acceptation, poste ancien) ; `docs/guide/08-documents-modeles.md` (états, R-ANCIEN, R-ANCIEN-POINT, limites).
- **Responsable** : FORMATS (zone `renderer/features/documents`) ; `features/sync` : passage à accorder.
- **Essais** : composants (états, libellés en français clair, aucun numéro avant l'accord), e2e `documents*.spec.ts` rejoués (deux passes après `node scripts/build.mjs`).
- **Coût [H]** : 5 à 8 $.

### 3.4 DOC-1c-4 — Refus, reprises et durcissement

- **Contenu** : refus du point (document archivé/supprimé/projet clôturé/droit retiré/contenu absent) ⇒ version en attente + motif ; « Renvoyer » (nouvel identifiant) ; « Abandonner » ; poste réinscrit ; **poste restauré** ; réalignement avec versions en attente (magasin et dossier `pending/`) ; point ancien ; plafond des versions en attente ; suppression du code devenu inutile de DOC-1a (`displaceLocalVersions`, `version_displaced`, `recovered/`) ; **relecture adversariale du code** par une session indépendante (comme REP-IMP-3).
- **Essais écrits d'abord** : *droit retiré* entre le geste et l'envoi ; *poste restauré d'une sauvegarde antérieure* à l'envoi, puis postérieure ; *réalignement* qui garde puis perd puis regagne un projet ; *poste réinscrit* ; *point ancien* (`UNSUPPORTED`) ; *document archivé au point pendant l'attente* ; *deux versions en attente dont la première est refusée*.
- **Preuve exigée (CLAUDE.md)** : **deux instances réelles** (`tests/qualite/equipe-deux-instances.spec.ts`, DOC-4, Linux ; Windows reste reporté, REV-EQ-5 (b)) : A hors ligne crée, B crée, A revient ⇒ A voit « version 5 » ; sans cette preuve, **jamais « terminé »**.
- **Coût [H]** : 9 à 15 $.

### 3.5 Coût (mission : « chiffré honnêtement »)

| Tranche | Coût [H] |
|---|---|
| DOC-1c-1 | 5-9 $ |
| DOC-1c-2 | 12-20 $ |
| DOC-1c-3 | 5-8 $ |
| DOC-1c-4 (relecture comprise) | 9-15 $ |
| **Total DOC-1c** | **31 à 52 $** |
| DOC-4 (déjà au plan, mais à étendre) | 5-9 $ (déjà compté ailleurs) |

- **D-49 (25 à 40 $) est-il juste ?** Pour le haut de la fourchette, plausible ; **le bas (25 $) ne tient pas** si on compte les écrans, jusqu'à 59 fichiers d'essai (37 + 22, recouvrement non mesuré) dont les appels de `generate`/`syncExternal` changent de type, et la relecture. La conception COLLAB (+25-40 $) chiffrait la voie R (renumérotation chez l'auteur) : la voie P coûte davantage en écrans et états, moins en risque sur les données.
- **Calibrage faible** : DOC-0 a coûté 3,69 $ pour 5-9 $ estimés (rapport DOC-1a) ; le coût réel de DOC-1a n'est pas écrit dans sa fiche (le journal renvoie au « rendu de session ») ; les 124 + 72 appels de test sont comptés, pas leur effort. **Tous ces chiffres sont des hypothèses.**
- **Seuil** : au-delà de 1,5 × la fourchette haute d'une tranche (≈ 12 / 30 / 12 / 22 $), arrêter et écrire l'état en tête de la fiche.

---

## 4. Décision à rendre au propriétaire

**Question** : garder **D-SD-1 A** (version « en attente », numéro attribué par le point) comme exigence de la première livraison, ou garder la voie **« refus avec reprise » déjà livrée** et reporter D-SD-1 A ?

**Option 1 — garder la voie actuelle pour la première livraison (recommandée).**
- *Ce que vous gagnez* : rien à construire pour le cœur de synchronisation ; la preuve à deux instances (DOC-4) peut commencer tout de suite ; ~31 à 52 $ économisés ; moins de choses à comprendre pour l'utilisateur.
- *Ce que vous perdez* : quand deux personnes ajoutent une version au même document en même temps, la seconde voit **son numéro disparaître** (un message le dit), et doit cliquer « Enregistrer comme nouvelle version ». Rien n'est perdu (le fichier est gardé), mais ce n'est pas « sans numéro jusqu'au point ». C'est un **écart assumé avec D-SD-1 A** : il vous faut l'écrire.
- *Pourquoi je la recommande* : la situation visée (deux personnes sur le **même** document en même temps) est rare ; la voie actuelle ne perd rien ; le plus gros risque de D-SD-1 A est dans le cœur de synchronisation que le propriétaire protège (« un seul responsable de contrat à la fois ») ; et D-SD-1 A **reste possible plus tard** : aucune équipe n'utilise encore ces documents [à confirmer, §2.7], donc le changement de forme (nouveaux noms de méthodes, §2.7) coûtera la même chose dans quelques semaines.

**Option 2 — maintenir D-SD-1 A (voie P de ce document).**
- *Ce que vous gagnez* : l'utilisateur ne voit **jamais** un numéro retiré ni un refus pour cause de concurrence ; les numéros sont les mêmes partout et ne changent jamais ; les lignes ne sont plus jamais réécrites.
- *Ce que vous perdez* : **31 à 52 $** [H] ; une exception de plus dans le cœur de synchronisation (étroite, avec un précédent) ; des états à comprendre (« en attente », « non acceptée », « non envoyée ») ; un document avec une version en attente ne s'archive pas ; la recherche plein texte ne voit pas les versions en attente.
- *À savoir avant de choisir* : le **cœur de synchronisation** est touché en trois points seulement (§2.6) ; aucun changement du protocole ; le risque restant est **de sémantique** (la propre opération du poste n'est plus sautée pour ces méthodes), à couvrir par les six essais de DOC-1c-1.

**Option 3 — la renumérotation chez l'auteur (voie R).** Non recommandée : plus risquée sur les données (§2.1), pas moins chère.

**Autres décisions courtes, seulement si l'option 2 est retenue** :
1. **Archivage** d'un document qui a une version en attente : refusé jusqu'au retour (recommandé) ou différé avec la version ?
2. **Référence lisible « DOC-007 »** dupliquée par deux créations hors ligne : le mécanisme actuel l'enregistre et la présente (« la référence du point fait foi ») sans la corriger. Est-ce suffisant, ou faut-il que la référence soit aussi donnée au retour ? (Hors D-SD-1 A, mais du même esprit.)
3. **Plafond** de versions en attente par poste (nombre ou taille) : à fixer.

---

## 5. Relecture adversariale de cette conception

Faite une fois contre le texte ci-dessus. « Disposition » dit ce que la conception fait du cas.

| # | Cas | Ce qui casserait | Disposition |
|---|---|---|---|
| 1 | Renumérotation qui casse une **citation** « version n » | un lien ou un texte pointe la mauvaise version | **Voie P : n'existe pas** (pas de numéro avant l'accord, lignes immuables après). Variante R : cassait. La note libre que l'utilisateur écrit lui-même (« voir v4 ») peut devenir fausse : limite écrite, le message d'acceptation nomme l'écart |
| 2 | Renumérotation qui casse une **empreinte** | `sha256` ne dépend pas du nom ; mais `UNIQUE(relative_path)` dépend de `vN` | **Traité** : chemin calculé à la naissance de la ligne ; essai « chemins distincts pour deux versions de même base » |
| 3 | **Deux postes qui se renumérotent mutuellement** | A passe v3→v4 pendant que B passe v4→v3 | **Impossible par construction** (aucune renumérotation) |
| 4 | **Boucle de retour** | le rejeu d'une propre opération la journalise de nouveau | **Non** : `declareRecord` sort si `info.replayed` (`service.ts:2326`) ; essai « aucune opération créée par le retour » |
| 5 | Version **jamais acceptée** | version fantôme qui grossit | **Traité** : pas d'expiration, âge et motif visibles, « Renvoyer / Exporter / Abandonner » ; plafond **[O]** à fixer |
| 6 | **Effacement par le dossier de récupération** | K efface la copie, la ligne en attente reste orpheline (ou l'inverse) | **Traité** : source unique (ligne en attente), K ne copie pas ; effacement = « Abandonner » du module avec confirmation ; le réalignement ne touche pas la table (propre au poste, reportée entière) ; **[O]** à valider avec K |
| 7 | **Poste restauré** d'une sauvegarde | (a) sauvegarde avant le geste : la version arrive comme une version reçue, sans ligne en attente ⇒ chez l'auteur elle apparaît « acceptée n° N » au nom de l'auteur, **sans** copie `pending/` ; (b) sauvegarde après l'envoi : ligne en attente + opération `applied` ⇒ le tirage la rejoue (marque), gestionnaire normal ; (c) sauvegarde après l'envoi mais le point a été recréé/nœud réinscrit ⇒ opération « ancien nœud », jamais renvoyée en silence | **Traité** (a), (b) ; (c) ⇒ « non envoyée » + « Renvoyer ». **Essai « poste restauré » obligatoire** (trois variantes) |
| 8 | **Réalignement** pendant une version en attente | `reapplyAfterRealign` rejoue l'opération avec la source `received` ⇒ la ligne répliquée naît **avant** l'accord, avec un `MAX+1` local faux | **Traité par la règle 4 de §2.6** (saut des opérations `appliedOnReturn`) ; essai (4) de DOC-1c-1 |
| 9 | **Copie de travail écrasée** par un rafraîchissement | la copie référence une version en attente, comparée à une base plus ancienne ⇒ jugée « intacte » ⇒ remplacée | **Traité** : `ref_*` séparé de `base_*` (§2.5) ; essai rouge d'abord |
| 10 | **Rejeu double** du retour | crash entre la transaction du gestionnaire et l'effacement de la marque ⇒ second rejeu ⇒ `PRIMARY KEY` en double | **Traité** : gestionnaire idempotent (identifiant imposé présent ⇒ succès sans écriture) ; essai |
| 11 | `MAX+1` **différent entre postes** | un poste a une ligne que le point n'a pas (donnée héritée, état initial d'un autre numéro d'ordre) | **Déduit impossible** si les lignes ne viennent que de l'état du point et de ses rejeux ; **[O]** à prouver par l'essai « trois espaces identiques » (empreintes comparées) ; DOC-1a n'est pas en service, donc pas de lignes locales héritées |
| 12 | Version **parallèle** mal détectée dans une chaîne d'un même poste | p2 marquée parallèle à p1 | **Traité** : base = identifiant de la version utilisée (même en attente) ; essai « chaîne p1 → p2 → p3 » |
| 13 | Poste **ancien** qui reçoit la nouvelle forme | `VALIDATION` au lieu de `UNSUPPORTED` : pas de message | **Traité** par le choix des noms (§2.7) ; décision de fait à confirmer **[O]** |
| 14 | **Point ancien** | `UNSUPPORTED` ⇒ refus définitif | Rien perdu (version en attente, motif dit, « Renvoyer ») ; règle R-ANCIEN-POINT au guide |
| 15 | **Droit retiré** à l'auteur entre le geste et le rejeu | version rejouée avec des droits périmés | Le point revalide les droits du compte auteur (garde du dispatcher, comme `imports.apply`, COLLAB §3.6) ⇒ refus `FORBIDDEN`, version en attente ; essai |
| 16 | **Heure** : `created_at` = heure du geste | la version n° 5 est plus ancienne que la n° 4 ; le tri par date et le tri par numéro divergent | **Dit à l'écran** (§2.0) ; la liste est triée par numéro ; l'heure d'acceptation n'est pas stockée (elle diffère entre postes) |
| 17 | Document **archivé en même temps** | le point voit l'archivage (immédiat) avant la version en attente ⇒ refus | **Traité** : l'archivage est refusé tant qu'une version est en attente (§2.0) ; si le choix du propriétaire est autre, essai à écrire |
| 18 | `generate` sur une copie **modifiée** : relevé + nouvelle version dans la même opération | deux versions en attente à ordonner | Les deux sont dans **la même opération** (deux lignes en attente dans l'ordre), numérotées `MAX+1`, `MAX+2` dans la même transaction ; essai |
| 19 | **Création de document** : l'objet existe chez l'auteur, refus du point | document local sans équivalent | Comportement actuel des créations refusées **[O]** non rouvert ; message « document non synchronisé » |
| 20 | **Magasin élagué** (réalignement, restauration) | contenu d'une version en attente perdu avant le dépôt | **Copie `pending/` + re-dépôt à l'ouverture** (§2.4) ; **[O]** essai à écrire |
| 21 | **Concordance** : `content_text` > 1 Mio, `base_version_id`, `created_at` | lignes différentes entre postes | Même règle que DOC-1a (texte plafonné et recalculé) ; `base_version_id` et `created_at` viennent de l'opération ⇒ identiques ; limite du texte inchangée |
| 22 | **Coût du dépôt** (`HEAD` par ligne gérée à chaque cycle, DOC-1d limite 4) | croît avec les versions | Inchangé ; les versions en attente ajoutent des `fileRefs` d'opération (un `HEAD` chacune) ; limite écrite |
| 23 | **Recherche** et **comparaison** d'une version en attente | texte non indexé ; `divergences` suppose une ligne répliquée | Recherche : limite écrite ; comparaison : **[O]** à relire dans DOC-1c-2 |
| 24 | **Deux comptes sur un poste** | l'un voit la version en attente de l'autre | La ligne en attente porte `created_by` (compte) ; l'écran ne montre à un compte que ses versions en attente (comme le dossier de récupération, « entrées du compte choisi seulement », `recovery.ts`) ; essai |

**Défauts de la conception trouvés par cette relecture et corrigés dans le texte** : #8 (`reapplyAfterRealign`, règle 4 de §2.6), #9 (`ref_*` séparé de `base_*`, §2.5), #10 (idempotence), #12 (base = identifiant de la version utilisée, différence assumée avec la fiche SD), #17 (archivage), #13 (nom des méthodes).

---

## 6. Points ouverts, limites, et ce qui n'a pas été fait

- **Non exécuté** : aucun essai, aucune commande de test, aucun typecheck. Rien n'est « terminé » ni « prouvé » : c'est une conception. Les seuls **[V]** de ce document sont des commandes `git` (SHA, `git grep`, `git ls-remote`, `git fetch` de deux branches) et des comptages `grep` (124/37 et 72/22).
- **[O]** Registre `REGISTRE_RESPONSABILITES.md` non relu dans cette session : les responsables proposés (§3) sont à confirmer et les lignes à inscrire par la coordination (`UC42.effet-au-retour`, `UC42.versions-en-attente`).
- **[O]** Les 288 branches distantes non balayées : une implémentation partielle du port au retour pourrait exister ailleurs (CTRL-5).
- **[O]** Un poste porteur de DOC-1a a-t-il été donné à une vraie équipe ? (décide les noms de méthodes.)
- **[O]** `documents.divergences` sur une version en attente ; réalignement et magasin des contenus en attente ; présentation au dossier de récupération de K ; plafond des versions en attente ; validation en équipe (R-VAL) avec une version en attente ; production de la sorte de conflit `'document-version'`.
- **[O]** Migration `documents.0005` et branche `sd-FUITE-PC` (même numéro) : arbitrage d'ORCH.
- **Hors périmètre** : modèles (DOC-2), packs (DOC-3), accès partiel aux fichiers (D-SD-2 B), coédition, validation en équipe, la référence lisible dupliquée (signalée §4).
- **Hypothèses [H]** : tous les coûts (§3.5) ; le comportement de la voie P sous Windows et sur deux vrais PC (REV-EQ-5 (b) reste reporté).
- **Décisions confirmées reprises telles quelles [DEC]** : D-49, D-SD-1 A, D-SD-5 (128 Mio), D-SD-9 A (rien n'est retiré sans choix), D-SD-15 B (nouvelle version de modèle : connexion exigée), D-51.
