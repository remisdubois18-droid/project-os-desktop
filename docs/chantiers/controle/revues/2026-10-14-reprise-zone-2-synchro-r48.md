> Revue en lecture seule du 2026-10-14, état **avant** correctifs (base `132e18f3`). Suites données : `2026-10-14-reprise-suites.md`.

# Revue indépendante, zone 2 : synchronisation R-48 (copies partielles)

Référence : HEAD 132e18f3 (codex/qualification-one-windows), base fdf2c1a4. Lecture seule. Aucun test exécuté (voir « Non vérifié »).
Légende : [D] démontré par lecture du code et des appelants ; [S] soupçonné (scénario plausible, non rejoué).

## Résultat d'ensemble

- Migrations : aucune migration livrée n'a été modifiée en place. Le diff des 7 fichiers `migrations.ts` et de `tests/unit/migrations-frozen.test.ts` est purement additif (276 et 54 insertions, 0 suppression ; aucune empreinte existante changée). Résultat vérifié par `git diff`.
- Déclencheurs BEFORE DELETE : `removeStationData` et `reduceToScope` ne sont appelés que sur des copies de préparation (authority.ts:576-577, :1913 ; index.ts:505 ; realign sur `prep`). Aucun chemin vers la base vivante. Décision respectée. Résultat vérifié.
- Portées : la logique `rowVerdict` / `rowScopesOf` / `linkEndStatus` est cohérente, deux extrémités jamais unies, « origine seule » jamais remise. Pas de fuite démontrée dans le filtrage des opérations.
- Les défauts sérieux sont dans la livraison des copies (aucun accusé de réception) et dans la rotation du jeton (grâce de 30 s).

## BLOQUANT

Aucun bloquant démontré.

## MAJEUR

### M1 [D] Copies de réunion, extrémités de lien et copies partielles marquées « servies » avant toute réception : perte silencieuse, et retraits jamais livrés
- Fichiers : `src/backend/sync-server/authority.ts:1312` (`writeMeetingCopyMemory`), `:1401` (`writeLinkEndMemory`), `:1517` (`writePartialCopyMemory`), appelés depuis `pull()` (`finish`, :1049-1068). Côté poste : `src/backend/modules/sync/service.ts:2388` et `:2628`.
- Mécanisme : la mémoire de remise (`meeting_copies:<nœud>`, `link_ends_served:<nœud>`, `partial_copies:<nœud>`) est écrite dans la réponse au tirage, sans accusé du poste. Un document n'est réémis que si son empreinte change. Un retrait n'est émis que pour une remise connue.
- Scénario 1 (sonde) : à la confirmation du titulaire (`token_holder_unconfirmed` ou nœud ancien), `syncNow` fait `GET /v1/ops?after=MAX_SAFE_INTEGER`. `pointRequest` ajoute `x-pos-protocol: 2`, `x-pos-node` et `x-pos-caps` à toute requête `/v1/ops`. Le point calcule et enregistre donc les copies, puis la sonde ignore le corps (seuls les en-têtes sont lus). Les copies sont notées servies et ne sont plus jamais renvoyées : l'invité ne voit jamais sa réunion, l'extrémité de lien manque, les objets partiels manquent. Aucun message n'est produit.
- Scénario 2 (réponse perdue) : `pointRequest` rejoue une fois une requête GET idempotente sur ECONNRESET ou UND_ERR_SOCKET. La première réponse a déjà écrit la mémoire, la seconde ne contient plus rien. Même cas si le délai de 120 s tombe ou si `pullRounds` / `pullMs` interrompt la réception.
- Scénario 3 (rétention après retrait de droit) : un `withdraw` perdu de la même façon laisse la copie sur le poste (document de réunion, objet partiel) alors que le droit est retiré. Le point a oublié la remise, donc ne retire plus jamais rien. C'est un défaut de confidentialité au sens R-48 « jamais de données hors portée », à effet différé.
- Aucun test ne couvre la sonde, la réponse perdue ou un accusé (`sync-pull-filtre`, `sync-flux`, `meetings-copies` n'en parlent pas).
- Correctif suggéré : écrire la mémoire seulement après accusé du poste (ex. numéro de lot renvoyé au tirage suivant), ou ne pas servir de copies à la sonde (sans `x-pos-node`), ou donner au poste une demande « tout renvoyer ».

### M2 [D] Rotation du jeton : grâce de 30 s, réponse perdue = poste verrouillé hors du point
- Fichiers : `src/core/sync/protocol.ts:122` (`TOKEN_ROTATE_GRACE_MS = 30_000`), `authority.ts:1841-1864`, `service.ts:1057-1130`.
- Mécanisme : le point révoque l'ancien jeton à `now + 30 s` et émet le nouveau dans le corps de la réponse. Le poste ne garde le nouveau qu'à la réception (`secrets.set` après lecture du corps). Si la réponse est perdue (timeout, coupure, plantage entre réponse et `secrets.set`, coffre qui refuse l'écriture), le poste conserve l'ancien. `rotateTokenIfDue` capte seulement l'erreur de transport `UNSUPPORTED` et ajourne au cycle suivant, soit en pratique plus de 30 s après. La nouvelle tentative reçoit 403 (« jeton refusé »). Le jeton neuf est perdu : réémission administrative nécessaire.
- Aucun test de réponse perdue (`sync-jetons-b16`, 18 cas, tous nominaux).
- Atténuation possible : grâce plus longue (jusqu'à une rotation confirmée, ou grâce de plusieurs heures), ou nouveau jeton renvoyé tant que l'ancien n'a pas servi ensuite.
- Effet secondaire [D] : une nouvelle rotation avec l'ancien jeton pendant la grâce (nouvelle tentative légitime) émet un second jeton valable 90 jours sans révoquer le premier. La règle « mono-poste par compte » n'est plus tenue (deux jetons actifs, plus ceux de la grâce).

### M3 [S] Réalignement : report des tables propres au poste par colonnes communes, perte silencieuse si l'archive du point est d'un schéma plus ancien
- Fichier : `src/backend/modules/sync/realign.ts:339-343` (`common`), `:365-420`.
- Mécanisme : `common(t)` garde les colonnes présentes des deux côtés ; une table absente de la copie préparée donne une liste vide et est sautée. Si le point est resté à un schéma antérieur (archive avec migrations en attente, `migrationsToApply` autorisé par `backup/archive.ts:652-677`), les données propres au poste portées par des colonnes ou tables récentes sont perdues à l'échange puis l'ancienne copie est supprimée entière : `recording_extractions.state/drafts` (recordings.0008), `recording_audio_purges` (recordings.0009), `meeting_attachments.project_id`, etc. Le rapport ne signale pas ces écarts.
- Pas de garde sur le registre de migrations (`_migrations`) entre l'ancienne copie et la préparation. Aucun test de décalage de schéma pour les tables métier (seul le contexte `realign` des plages est traité).
- Le protocole exige « /2 » des deux côtés mais pas la même version de schéma.
- Correctif suggéré : refuser l'échange (copie courante gardée) si l'ancienne copie porte une migration absente de la préparation, ou appliquer d'abord les migrations à la préparation avant le report.

### M4 [D] Tests faibles ou fragilisés : cinq cas de `sync-conflicts.test.ts` passent par un réalignement complet sous le délai par défaut de 20 s
- Fichiers : `tests/integration/sync-conflicts.test.ts:370` (MC10-K-4), et les cas MC12-K-1, MC14-K-3, « droit retiré pendant un travail hors ligne », MC11 « refused: 2, realigned: true » ; `vitest.config.mts:12`.
- Chaque cas fait maintenant `backup.create`, `backup.restore` (x2 avec le point), fermeture et réouverture d'espace, sous `testTimeout: 20_000` sans délai propre (les tests de `recordings-*` utilisent `60_000` ou `120_000`, pas ceux-ci). Cohérent avec le dépassement de 20 s signalé pour MC10-K-4. Correctif : délai de 60 s sur ces cas.
- Les mêmes cas ont été réécrits : l'arbitrage « garder celle du point » / « prendre acte » disparaît, `sync.conflicts` devient `[]` et le seul contrôle de non-perte est `events.action = 'sync.realigned'` (présence de la ligne, pas son contenu). Voir m1.

## MINEUR

### m1 [D] Conflit « droit retiré » supprimé avec le projet, contenu de la saisie hors ligne non conservé de façon lisible
- `tests/integration/sync-conflicts.test.ts:207-218, 370-380` ; `realign.ts` (compteur `conflictsDropped`, `divergencesDropped`).
- La saisie locale refusée reste en `sync_ops` (journal) mais le conflit présentable et la copie des valeurs disparaissent. Les tests ne vérifient pas que l'événement `sync.realigned` détaille les conflits retirés, seulement qu'il existe. Cohérent avec la décision « projet perdu = copie perdue » (Q-16 acceptée), mais à dire dans le guide : la perte est volontaire, non silencieuse seulement si le bilan est affiché.

### m2 [D] Troncature à 1000 copies : une copie déjà servie et modifiée perd sa mémoire, le retrait ne part plus
- `authority.ts:1305-1311` (réunions), `:1394-1400` (extrémités), `:1508-1516` (partielles, 1000 moins réunions et extrémités).
- Pour un document non émis, le code fait `served.delete(c.id)`. Si le document avait déjà été servi (empreinte changée), l'entrée disparaît de la mémoire. Les retraits ont été calculés avant la troncature : si le droit est retiré avant le tirage suivant, plus aucun retrait n'est émis et l'ancienne copie reste sur le poste. Il faudrait conserver `memory.get(id)` pour un document déjà servi. Cas réaliste : un projet partiel de plus de 1000 objets lisibles.
- Les retraits sont aussi ajoutés après les nouveautés : ils attendent la fin du retard de remise.

### m3 [S] `fetchCopyAttachment` : cache jugé valide sur la seule taille
- `service.ts:1520`. Même identifiant et même taille, empreinte différente (pièce remplacée par une autre de même taille) : l'ancien fichier est servi sans contrôle de `sha256`. L'écriture est atomique, mais la validité devrait aussi comparer l'empreinte (par exemple en la mettant dans le nom du fichier).

### m4 [D] Tirage d'une seule copie de réunion illisible : toute la liste « Réunions où je suis invité » échoue
- `meetings/service.ts` `guestCopies` (lancement `INTERNAL` sur une ligne). Choix assumé (« jamais une absence silencieuse »), mais une copie corrompue masque toutes les autres. Préférable : signaler la ligne et lister les saines.

### m5 [S] `journal()` : filtre des réceptions sur le nom, paramètres sur l'identifiant
- `service.ts:3469-3498` : `mine` dépend de `acc.id`, `receivedFilter` de `acc.name`. Acteur avec identifiant mais sans nom : réceptions « failed » de tous les comptes présentées. Acteur avec nom sans identifiant : l'identifiant devient NULL (la liaison convertit `undefined`), le filtre ne retient que les lignes sans identifiant de ce nom. Repli par nom pour les lignes sans `account_id` (anciennes réceptions échouées sans opération ni entité) : deux homonymes se voient mutuellement ces lignes (limite documentée).

### m6 [D] `sync.0013_realign_ranges` : DDL effective hors de la migration, non couverte par le gel
- `tests/unit/migrations-frozen.test.ts:208, 250` : l'empreinte d'écriture est celle de la chaîne vide (`e3b0c442…`), l'empreinte « lectures » ne couvre que la requête `sqlite_master`. Le SQL réel est dans `station.ts` (`upgradeStationRangesForRealign`), partagé avec le report du réalignement. Modifier cette fonction ne casse aucun test de gel alors que la migration livrée change. À ajouter : une empreinte du texte de la fonction (`INTEGRATED_SOURCES`) ou du DDL produit sur une base réelle.
- Même remarque, plus faible, pour les migrations de données `core.0010`, `meetings.0003`, `sync.0015` : le SQL passe par `exec` (donc enregistré), mais la logique conditionnelle JS de `sync.0015` n'a pas d'empreinte de source.

### m7 [D] Jeton « grand-père » sans échéance valable indéfiniment tant que le poste ne se resynchronise pas
- `authority.ts:324-330, 356` : politique documentée (« valable jusqu'à révocation, remplacement ou rotation »). Un jeton perdu d'un poste qui ne synchronise plus ne vieillit jamais. Option : date butoir globale pour les jetons sans `expiresAt`.

### m8 [S] Composition de la portée sur les objets non retrouvés
- `authority.ts:1166-1202` (`opScopes`) : une opération dont aucun identifiant candidat ne retrouve de ligne à portée déclarée ni entrée `sync_entity_scope` est servie en portée `workspace`, donc à tous les comptes. Cas : suppression franche antérieure à `sync.0012`, ou objet cité seulement dans un paramètre imbriqué (les objets imbriqués ne sont pas lus : `candidatesOf`). L'écart avec la règle « jamais de renvoi hors portée » dépend de la colonne `entities` (relevée au rejeu). Non démontré, à tester avec une suppression de lien d'un projet non lu avant la migration.

### m9 [S] `produced` d'une copie de réunion : visibilité par règle non appliquée à l'invité
- `meetings/service.ts:454-457, 1346-1370` : les objets produits sont lus avec la session du point, pas filtrés par `accountReadsItem` de l'invité, alors que `partialCopies` le fait (Q-11 « éléments cachés par une règle non copiés »). Q-14 décide que l'invité reçoit les décisions et actions créées par la réunion ; reste à confirmer qu'une règle de masquage ne doit pas s'y appliquer. Point ouvert, pas écart démontré.

### m10 [D] Fusion à trois points limitée au poste qui enregistre
- `meetings/service.ts:1193-1300`, `src/core/meetings/merge.ts`. Au rejeu (poste ou point), pas de nouvelle fusion : si la révision a divergé et que le contenu diffère, `CONFLICT`. Deux postes qui modifient hors ligne des parties disjointes du même brouillon voient donc le second refusé au point, alors que la fusion leur épargnerait le conflit en local. C'est la décision MA48-9 (« jamais refusionné »), mais les tests (`meetings-merge`, 6 cas d'intégration) ne couvrent aucun scénario à deux postes synchronisés. Le titre « fusion à trois points » ne vaut que pour deux éditeurs sur la même copie. La base mémorisée est aussi perdue à la réouverture (cas testé : `CONFLICT`).

## INFO

- i1. `core.0010_link_ends` : reconstruction fidèle de `links` (même index `links_to`, même UNIQUE), `from_id` garde sa clé ; `to_id` perd sa clé étrangère (nécessaire à l'extrémité de remplacement). L'intégrité de `to_id` repose désormais sur le service et sur le contrôle de complétude `reduceToScope`. Idempotence : la migration n'est pas rejouable (DROP/RENAME) mais le runner ne la rejoue pas. Pas de déclencheur sur `links` perdu.
- i2. `sync.0011`, `sync.0013`, `sync.0015` : reconstructions préservant les lignes (`INSERT … SELECT`). 0015 est idempotente (colonne testée, remplissage conditionné `IS NULL`). 0013 idempotente par test du DDL. `AUTOINCREMENT` : les `seq` explicites réinitialisent `sqlite_sequence` au maximum.
- i3. `connectors.0004` retire `connector_syncs_no_delete`, `connectors.0005` le rétablit ; `extensions.0008` rétablit `extension_*_no_delete`. Séquence correcte sur base neuve et sur base existante. `removeStationData` ne lève que les déclencheurs dont le SQL contient `BEFORE DELETE` : un `BEFORE UPDATE OR DELETE` ne serait pas levé (refus nommé « table X refusée »), un `AFTER DELETE` reste actif (test présent, `sync-retrait-declencheurs.test.ts`).
- i4. Extrémité de remplacement : la charge D8 (référence, titre, libellé et catégorie d'état, suppression logique) d'un élément d'un projet non lu part au lecteur du lien. C'est le choix D1/D8 gelé (Q-13), à garder dans la liste des divulgations assumées avec l'`item_id` réel de la cible.
- i5. Compte rendu et brouillon remis à l'invité avec les titres d'éléments (Q-21 b), notes d'ordre du jour et notes générales : choix du propriétaire, pas un défaut.
- i6. Sauvegarde planifiée du point (`hosting`) : archive roulante en clair, écrasée à chaque passage, dossier voisin durci par ACL. Contient tout l'espace : à rappeler dans le guide d'exploitation.
- i7. Réalignement : l'ancienne copie est supprimée entière après échange, sans copie de sécurité. Les enregistrements et brouillons des projets perdus disparaissent (Q-16 acceptée). Une perte de droit temporaire (désaffectation puis réaffectation) détruit définitivement les données propres au poste de ce projet.

## Points contrôlés sans anomalie

- Un seul cycle `syncNow` : garde mémoire `syncCycles` (service.ts:2340-2348), partagée par toutes les instances, libérée en `finally`, refus lisible si la session est remplacée (index.ts handler). Pas de contournement vu.
- Reprise des reliquats d'échange (`recoverRealignResidues`) : cas espace présent, copie de côté seule, préparation marquée complète / incomplète, tous traités ; `realignDirsInProgress` protège le processus courant.
- Rejeu « le point fait foi » : source `received` posée au rejeu (service.ts, `replay({ source: 'received', scopes })`), jamais de nouveau contrôle d'état local ; branche rejeu de `saveMinutesDraft` sans refusion.
- Contenus par empreinte : lecture invité via `meetingGuests.guestsOf` seulement si le compte est invité actif de la réunion qui désigne l'empreinte ; sinon 404 (existence non révélée). Réception vérifiée par taille et SHA-256 avant rangement (service.ts:1553-1560). Chemins de cache assainis (`safeCacheSegment`).
- Jetons : `expiresAt` + tolérance de 2 min, 403 `token_expired` distingué, révocation immédiate même pendant la grâce, compte désactivé refusé, comparaison à temps constant.
- `sync_received.account_id` : écrit sur les trois chemins d'insertion (service.ts:1267, :2569, :2697) et rempli à la migration comme au report du réalignement (realign.ts:407-415).
- Tirage filtré : la valeur `last` en réponse est le dernier numéro appliqué, et le poste n'adopte `pull.last` que si la réponse est vide (service.ts:2650) ; pas de saut d'opération servie.
- Snapshot : un compte à portée partielle ne reçoit jamais l'archive complète, même sans `?reduced` (authority.ts:488-491).

## Non vérifié

- Aucun test exécuté (vitest écrirait dans `node_modules/.vite` et les dossiers temporaires, interdit en lecture seule). Dépassement de 20 s de MC10-K-4 non mesuré ; M4 est un raisonnement sur le contenu du test.
- M1 : l'enchaînement sonde puis tirage n'a pas été rejoué ; il découle de la lecture de `pointRequest`, du handler `pull` et de `pull()`.
- M2 et M3 : non rejoués (réponse perdue ; point à schéma plus ancien).
- Deux zones de service volumineuses lues seulement en diagonale : `meetings/service.ts` (655 lignes de delta), `recordings/shares.ts` (386), `contents.ts` côté poste (363) et `sync-server/contents.ts`.
- Non examinés : `core/contracts/api/*` hors `sync`/`meetings`/`recordingShares`, `src/core/sync/protocol.ts` (schémas Zod), `sync-server/main.ts`, `shared-contents.ts`, `point-admin/*`.
- Rien sur les UC couverts, l'état de la documentation (`CONTRACTS.md` §9, registre des responsabilités) ni la conformité à la procédure de contrôle des chevauchements.
- Pas de recherche dans les branches non intégrées.
