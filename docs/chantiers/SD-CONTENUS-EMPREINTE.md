# SD-CONTENUS-EMPREINTE — Un contenu du magasin d'un poste n'est rendu, par son empreinte, qu'à un compte qui le lit

- Chantier inscrit le 2026-12-03 par la coordination (D-274 ; constat C1 de la relecture du moment C de l'étude
  SD-REALIGNEMENT-REFUSE) ; consigne ci-dessous, relue au moment A ; passage CH-299 au registre. *(Orchestrateur, moment A, D-274.)*

## Correctif SD-CONTENUS-EMPREINTE, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « prête avec corrections » ; huit reprises (règle resserrée :
  marque de dépôt seule pour les deux ajouts, lecture du projet pour `sync.fetchContent` ; forme de la marque ; lieu de la décision
  dans `sync/**` ; rejeu ; fenêtre ordinaire ; messages exacts ; relanceurs ; limite du client modifié ; registre). *(Orchestrateur, moment A, D-274.)*

> **Constat de départ (tête `16def6714`, branche `claude/orch-sauvegarde`)** [Résultat vérifié par la relecture, mesuré] : dans le
> montage de l'étude SD-REALIGNEMENT-REFUSE (`tests/integration/sd-realign-refuse-monde.ts` : poste O d'avant, compte Noor, accès
> à Beta retiré, réalignement refusé), Noor appelle **au premier niveau** `cardfile.add({ itemId: <objet d'Alpha>, fileRef: {
> sha256: <empreinte du fichier joint de Beta>, size: 55, fileName: 'pris.txt' }, projectId: <Alpha> })` : **servi**, `state:
> 'available'`, le fichier est posé sous `files/cards/<objet d'Alpha>/…` avec les octets de Beta ; même chose par
> `meetings.addAttachment` (forme `fileRef`) sur une réunion d'Alpha ; au cycle suivant, le poste dépose ces octets au point sous
> Alpha (`PUT /v1/contents/<empreinte>` → 200). Cause : le magasin local des contenus est lu **par empreinte, sans décision
> d'accès** (`src/backend/modules/cardfiles/service.ts` l. 213-218 ; `src/backend/modules/meetings/service.ts` l. 903-905) ; la
> garde ne vérifie que la carte ou la réunion cible (`src/core/access/catalog.ts` : `sources: ['sourcePath']` couvre `sourcePath`,
> pas `fileRef`). Même racine, en moins grave : `sync.fetchContent` (`src/backend/modules/sync/service.ts` l. 1611-1616) répond
> `present` sans requête pour un contenu du magasin, quel que soit le compte (signe d'existence). Condition : connaître
> l'empreinte (64 caractères) et la taille, rendues par `documents.get` tant que le compte lisait le projet. [Supposé] La voie ne
> dépend pas du réalignement refusé : tout poste dont le magasin tient un contenu que le compte courant ne lit pas (fenêtre
> ordinaire d'un cycle, autre compte choisi sur le même poste) est concerné. La forme `fileRef` est la forme **transportée et
> rejouée** ; à l'origine, l'écran ne l'envoie jamais (`grep -rn fileRef src/renderer` : vide) : la forme `sourcePath` dépose le
> fichier au magasin puis rappelle la forme `fileRef` par `outsideOperation` (`cardfiles/service.ts` l. 192-195).
> *(Orchestrateur, moment A, D-274.)*

- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : fuite d'octets d'un projet à un compte qui ne le lit pas. Branche
  `claude/sd-contenus-empreinte`, partie de `claude/orch-sauvegarde` (tête du lancement). **UC** : UC-42 (reste « non vérifié »),
  UC-37, UC-08. Passage **CH-299**. *(Orchestrateur, moment A, D-274.)*
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier SD-CONTENUS-EMPREINTE` ; relever sur
  la tête chaque ligne citée et écrire au journal celles qui ont bougé ; chercher dans les branches non intégrées (`git fetch
  --all` puis `git log --all --grep fileRef`, `--grep materialize`) un travail en cours sur ces lignes. Session en cours à ne pas
  toucher : EQUIPE-DROITS S3a-1b (relance) sur `src/backend/modules/access/**` et des essais d'intégration nommés. *(Orchestrateur, moment A, D-274.)*

## Fichiers attribués

- `src/backend/modules/cardfiles/service.ts` (forme `fileRef` à l'origine)
- `src/backend/modules/meetings/service.ts` (forme `fileRef` de `meetings.addAttachment` à l'origine)
- `src/backend/modules/sync/service.ts` (`fetchContent` seulement)
- la décision de lecture d'un contenu par empreinte, dans `src/backend/modules/sync/**` (un seul endroit, dit au journal ;
  `sync/station.ts` peut être lu et appelé, pas recopié), et ses essais
- `src/backend/modules/cardfiles/index.ts` et `src/backend/modules/meetings/index.ts` : seulement si le câblage de la marque (a)
  l'exige (le dire au journal). **Jamais** `scripts/check-boundaries.mjs`, `src/backend/modules/types.ts` (`FilesPort`, contrat),
  `src/backend/app/backend-app.ts` : si le correctif en a besoin, s'arrêter et le demander.
- `tests/integration/sd-contenus-empreinte*` (nouveaux)
- `docs/chantiers/SD-CONTENUS-EMPREINTE.md` (sous « Journal de SD-CONTENUS-EMPREINTE » seulement)

## Attendu

**Attendu**, un commit par point *(Orchestrateur, moment A, D-274.)*

1. **Essais rouges d'abord** (`tests/integration/sd-contenus-empreinte.test.ts`, aides de montage **copiées** de
   `tests/integration/sd-realign-refuse-monde.ts`, jamais importées) : la fuite mesurée ci-dessus, par `cardfile.add` et par
   `meetings.addAttachment` en forme `fileRef` ; **et** le même geste dans la fenêtre ordinaire, sans réalignement refusé (le poste a **reçu** le retrait de l'accès — un appel direct sur Beta y est refusé — mais n'a pas encore réaligné sa copie ; avant
   la réception du retrait, le poste ne peut rien refuser : l'écrire comme limite, sans essai) ; et, si le montage le permet sans effort, un second compte choisi sur le même poste
   (`access.selectAccount`). Attente après correctif : refus, **même message que pour un contenu absent du magasin** (« Le contenu
   de la pièce jointe n'est pas sur ce poste : ajoutez le fichier depuis la carte. » pour une carte ; pour une réunion, le message
   existant de `meetings/service.ts` l. 916, au caractère près : « Contenu de la pièce jointe absent du magasin de l’espace :
   déposez-le d’abord (files.stage). ») — jamais un message qui dise que le contenu existe ; rien d'écrit (ni ligne, ni fichier, ni opération à envoyer). Chaque refus est essayé deux fois, contenu présent au magasin puis
   absent : même code, même message, même nombre de requêtes au point (zéro).
2. **Le correctif, à l'origine seulement** (jamais sous `replayed` : un rejeu applique une opération déjà décidée — acceptée par le
   point, ou captée à l'origine sur ce poste pour un rejeu local), en mode équipe (en mode individuel, rien ne change). Règle.
   **Pour `cardfile.add` et `meetings.addAttachment`** : à l'origine, la forme `fileRef` n'est acceptée que si le contenu vient
   d'être déposé au magasin **par l'appel `sourcePath` en cours de ce même service** (marque (a) ci-dessous) ; aucun autre
   appelant légitime n'existe (l'écran n'envoie jamais `fileRef`, aucune copie de carte ou de réunion ne passe par elle). Sans
   marque : refus avec le message exact du contenu absent, **avant** `files.has`, que le contenu soit au magasin ou non. **Pour
   `sync.fetchContent`** : avant `files.has` **et** avant toute requête au point, le compte choisi doit lire un projet dont une
   ligne gérée désigne l'empreinte — même règle que le point (`src/backend/sync-server/authority.ts` l. 2330-2343), au grain du
   **projet lu en entier**, décidée **sans trace** (jamais un appel contrôlé qui inscrit un refus au Journal : reprendre
   `entireProjectsNow`, `sync/service.ts` l. 2440-2457) ; les lignes sont lues par les déclarations `managedFiles` des modules,
   avec `designatedContentsOfProjects` (`sync/station.ts` l. 395) ou une aide voisine dans `sync/**` — jamais une seconde liste de
   tables (CH-12). Une ligne d'une table sans colonne de projet (versions de modèles, portée espace) désigne son contenu pour tout
   compte de l'espace, comme au point. Sinon `NOT_FOUND`, message exact « Contenu absent du point (jamais déposé, ou retiré). »,
   sans requête. Limite à écrire au journal : un compte qui ne lit qu'une partie d'un projet ne « récupère » plus par cette voie
   (au plus prudent) ; si un parcours existant en dépend, s'arrêter et le demander.
   **Marque (a)**, forme retenue : un ensemble en mémoire du service (une instance par session, la même pour l'appel `sourcePath`
   et son rappel), clé `<identifiant de la carte ou de la réunion>` + `<empreinte>` + `<taille>` ; posée juste avant
   `outsideOperation(() => deps.call(…))`, **consommée** (retirée) par la forme `fileRef` à l'origine, retirée aussi dans un
   `finally` de l'appel `sourcePath`. Jamais un paramètre (le contrat est strict), jamais écrite en base ni sur disque, jamais une
   variable d'environnement, jamais lue sous `replayed`. `callInfo()` ne peut pas servir : `outsideOperation` efface le contexte,
   le rappel arrive en profondeur 0 comme un appel de l'écran. Si la session trouve mieux, elle le justifie au journal avant de
   coder.
   **Limite écrite, hors de ce correctif** [Supposé, lu dans le code, non mesuré] : une opération en forme `fileRef` poussée au
   point par un client modifié qui n'a pas les octets est acceptée sans son contenu ; un poste honnête dont le magasin tient
   l'empreinte la pose au rejeu puis la dépose sous le projet cible. Ne pas la corriger ici (rejeu et point) ; si le montage le
   permet sans effort, la mesurer par un essai qui décrit l'état actuel, et la rendre en demande.
3. **Aucune régression** : les parcours légitimes restent verts — pièce ajoutée depuis un fichier du poste (carte, réunion) ;
   « Récupérer » une pièce indisponible d'un projet lu ; rejeu d'une opération reçue (pièce posée par la passe de réception) ;
   copie ou duplication d'une carte qui porte des pièces si elle passe par `fileRef` (le dire) ; mode individuel. Chercher tous les appelants internes en forme `fileRef` (`grep -rn "fileRef" src/backend`) **et** les relanceurs génériques
   qui rappellent une méthode d'origine avec ses paramètres (`grep -rn "outsideOperation(() => ctx.app.call" src/backend` :
   `sync/index.ts` l. 362, 702, 740) ; dire pour chacun s'il peut atteindre `cardfile.add` ou `meetings.addAttachment` en forme
   `fileRef`, et ce qu'il devient (refus attendu, avec son message). Dire au journal les citations de lignes que le correctif décale
   dans `src/core/access/profiles.ts` (l. 336 et l. 442, lecture seule : demande à EQUIPE-DROITS, ne pas corriger).
4. **Mutations** : la décision retirée de chacun des trois appelants (un essai rougit chacun) ; (a) accordé sans marque de dépôt
   (un essai rougit) ; message distinct pour « existe mais non lisible » (un essai rougit).

**Essais** : nouveaux seulement, sauf l'attente de l'étude SD-REALIGNEMENT-REFUSE qui décrivait l'état d'avant :
`tests/integration/sd-realign-refuse.test.ts` l. 241-250 (`sync.fetchContent` répondait `present`, et le témoin « empreinte
inconnue » faisait une requête au point) — les deux attentes changent, annonce P-6. **Lecture seule** : `src/core/access/**`, `src/backend/modules/access/**`,
`src/backend/modules/sync/contents.ts` (lu, jamais recopié), les contrats. **Jamais** : un contrat (demande), une migration,
`.github/`. Si le correctif exige de changer un contrat ou le catalogue (`sources` de `cardfile.add`), s'arrêter et le demander.
*(Orchestrateur, moment A, D-274.)*

**Rejeu** : les nouveaux essais ; `tests/integration/sd-realign-refuse*` ; les essais existants des pièces de carte, des pièces de
réunion et de la récupération des contenus (`grep -l "cardfile\.\|addAttachment\|fetchContent" tests/integration`) ;
`tests/unit/access.test.ts` ; un vitest à la fois ; `npm run typecheck` ; `npm run lint:boundaries` ; contrôle des chevauchements
au début et à la fin. Si un e2e couvre l'ajout d'une pièce depuis un fichier, le rejouer après `node scripts/build.mjs` par
`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`. Aucune exécution GitHub. *(Orchestrateur, moment A, D-274.)*

**Rapport final** : UC, fichiers, la fuite (rouge avant, refus après, message), l'aide commune et ses appelants, chaque parcours
légitime rejoué, mutations, commandes et sorties réelles, limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-274.)*

### Journal de SD-CONTENUS-EMPREINTE


#### 2026-12-03 — début (contrôle des chevauchements) et point 1 (essais rouges)

- **Contrôle au début** [Résultat vérifié] : `node scripts/controle/check-overlaps.mjs --statique --chantier SD-CONTENUS-EMPREINTE`
  → « Verdict : aucun chevauchement trouvé » ; 0 bloquant ; 1 « à examiner » (`src/backend/modules/sync/recovery-fields.ts`
  attribué à AP, couvert par le motif `sync/**` de cette fiche : fichier **non touché** par ce correctif) ; 12 informations
  (CH-113, CH-238, CH-294 : attributions partagées déjà acceptées ; `types.ts` et `backend-app.ts` cités par la fiche comme
  interdits, non touchés).
- **Branches non intégrées** [Résultat vérifié] : `git fetch --all` (579 branches distantes) puis `git log --all --grep fileRef`
  (5 commits : `feaa7a035`, `01916cfb4`, `7dbc4021d`, `9adb03e27`, `455f5b4cd`) et `--grep materialize` (1 commit :
  `4d51e6404`) — tous déjà dans l'histoire de cette branche ou sans rapport (`profileRefusalText`) ; aucun travail en cours
  sur les lignes du correctif.
- **Lignes citées par la consigne, relevées sur la tête `b4e79afa7`** [Résultat vérifié] : `cardfiles/service.ts` l. 192-195
  (dépôt puis rappel `outsideOperation`) et l. 213-218 (`files.has` puis `materialize`) : inchangées ; `meetings/service.ts`
  l. 903-905 et l. 916 (message) : inchangées ; `sync/service.ts` l. 1611-1616 (`fetchContent`) et l. 2440-2457
  (`entireProjectsNow`) : inchangées ; `sync/station.ts` l. 395 (`designatedContentsOfProjects`) : inchangée ;
  `sync-server/authority.ts` l. 2330-2343 : inchangée ; `sync/index.ts` l. 362, 702, 740 : inchangées ;
  `tests/integration/sd-realign-refuse.test.ts` l. 241-250 : inchangées. Aucune n'a bougé.
- **Point 1, essais rouges** [Résultat vérifié] : `tests/integration/sd-contenus-empreinte-monde.ts` (aides **copiées** de
  `sd-realign-refuse-monde.ts`, module témoin renommé `sdce` ; ajouts : compte Sacha sur Alpha seulement, carte et réunion
  d'Alpha créées par O, coupure de `GET /v1/snapshot` par le point) et `tests/integration/sd-contenus-empreinte.test.ts`.
  Trois montages : (1) réalignement refusé (le constat) ; (2) **fenêtre ordinaire** : retrait reçu et appliqué, réalignement
  du cycle interrompu par une panne de réseau simulée au point (connexion de la copie réduite coupée), aucun écart de
  version ; (3) aucun retrait : parcours légitimes sous Noor, puis **second compte** (Sacha) choisi sur le même poste par
  `access.selectAccount`. Plus un espace individuel. Commande : `npx vitest run tests/integration/sd-contenus-empreinte.test.ts`
  → **15 rouges, 9 verts sur 24** avant correctif. Rouges : dans chacun des trois montages, `cardfile.add` et
  `meetings.addAttachment` en forme `fileRef` **servis** (`state: 'available'`, 55 octets de Beta posés sous Alpha) et l'essai
  « aucun octet de Beta sous Alpha » ; dans les montages 1 et 2, `sync.fetchContent` répond `present` ; la marque de dépôt non
  consommée (carte, réunion, ajout refusé avant dépôt) ; l'empreinte inconnue demandée au point (1 requête au lieu de 0).
  Verts dès maintenant (parcours légitimes) : pièce de carte depuis un fichier, « Récupérer » (`present` sans requête, puis
  `fetched` après retrait du magasin), rejeu d'une opération reçue, espace individuel, états de départ.
- **Limite, sans essai** [Décision de la consigne] : avant d'avoir **reçu** le retrait, le poste ne peut rien refuser.
- **Limite des essais rouges** : l'essai « le cycle suivant ne dépose pas ce contenu au point » rougit sur sa première attente
  (octets sur le disque) ; le dépôt `PUT … → 200` de l'état d'avant est celui mesuré par la relecture du moment C, non remesuré ici.

#### 2026-12-03 — point 2 (le correctif, à l'origine seulement)

- **Marque (a), forme retenue** [Résultat vérifié] : dans `CardFileService` et `MeetingService` (une instance par session, la
  même pour l'appel `sourcePath` et son rappel), une table en mémoire, clé `<carte ou réunion>` + `<empreinte>` + `<taille>`.
  Posée juste avant `outsideOperation(() => deps.call(…))`, **consommée** par la forme `fileRef` à l'origine, bornée dans le
  `finally` de l'appel `sourcePath`. **Écart justifié avec la consigne** (« un ensemble ») : deux compteurs par clé (appels
  `sourcePath` en cours, marques non consommées) au lieu d'un ensemble — les appels de l'API ne sont pas mis en file
  (`backend-app.ts`, lecture seule) : avec un ensemble, deux ajouts simultanés du même fichier sur la même carte partageaient
  une seule marque, et le second était refusé « contenu absent ». Le `finally` ramène les marques au nombre d'appels encore
  en cours : aucune marque ne survit à son appel. Jamais un paramètre, jamais en base ni sur disque, jamais une variable
  d'environnement, jamais lue sous `replayed`. `cardfiles/index.ts` et `meetings/index.ts` : **non touchés** (le câblage
  existant suffit).
- **Refus sans marque** : à l'origine (`callInfo().replayed` faux) et en espace d'équipe (`access_settings.team`, lecture
  seule, même lecture que les autres modules), `NOT_FOUND` avec le message exact du contenu absent, **avant** `files.has`,
  après le seul contrôle « projet de la référence ≠ projet de la carte ou de la réunion » (gardé en tête : il ne dépend que
  des paramètres et de la cible, et des essais existants l'attendent). Les deux messages sont devenus des constantes des
  services (`CARD_FILE_CONTENT_ABSENT_MESSAGE`, `ATTACHMENT_CONTENT_ABSENT_MESSAGE`) : un seul texte pour « absent » et pour
  « sans marque ». En espace individuel, rien ne change (essai).
- **Décision de lecture par empreinte, un seul endroit** : `src/backend/modules/sync/content-reading.ts` (nouveau),
  `contentReadableByDesignation(db, modules, sha256, readsEntire)`. Elle **appelle** `designatedContentsOfProjects` (lignes
  des tables à colonne de projet, projet lu en entier) et `designatedContents` sur les seules déclarations **sans** colonne de
  projet (portée espace : versions de modèles) — aucune liste de tables, aucune requête SQL propre sur les tables gérées.
  **Un seul appelant** : `SyncService.fetchContent`, après `requireTeam` et `requireTokenHolder`, avant `files.has` et avant
  toute requête ; `readsEntire` vient de `entireProjectsNow` (sans trace). Sinon `NOT_FOUND`, « Contenu absent du point
  (jamais déposé, ou retiré). », sans requête. Les deux services de pièces n'appellent pas cette décision : la consigne
  resserrée leur donne la marque seule.
- **Annonce P-6, `src/backend/modules/sync/station.ts`** (zone SD, session en pause) : le **type** du premier paramètre de
  `designatedContents` et de `designatedContentsOfProjects` passe de `SqliteDb` à `Pick<SqliteDb, 'all'>` (seule méthode
  employée), pour les appeler avec la base de la session (`Db`). Aucune ligne de comportement changée, rien de recopié.
- **Annonce P-6, `tests/integration/sd-realign-refuse.test.ts`** (étude SD-REALIGNEMENT-REFUSE) : les deux attentes prévues
  (l. 241-250) changent — `sync.fetchContent` du contenu de Beta : `NOT_FOUND` « Contenu absent du point… » sans requête (au
  lieu de `present`) ; témoin « empreinte inconnue » : même refus, **zéro** requête (au lieu d'une) ; le titre de l'essai et
  son commentaire suivent. Rejoué : 15 verts sur 15.
- **Coût** : `fetchContent` lit désormais l'aperçu des permissions (un appel `access.myPermissions`) et parcourt les colonnes
  d'empreinte des tables gérées de la copie à chaque appel (geste à la demande, jamais dans un cycle).
- **Limites écrites** [Décision de la consigne, au plus prudent] : (1) un compte qui ne lit qu'une **partie** d'un projet
  (pas « en entier ») ne récupère plus un contenu par `sync.fetchContent` ; (2) un **invité** d'une réunion, que le point
  sert sous le projet de la ligne, ne passe pas par cette voie (ses pièces passent par `sync.fetchCopyAttachment`, non
  touchée) ; (3) aucun compte choisi en espace d'équipe : `entireProjectsNow` décide sur la capacité « Lire un projet » de
  l'espace ; (4) aperçu des permissions illisible : l'erreur est rendue telle quelle, avant le magasin (même réponse que le
  contenu soit ici ou non).
- **Résultat** : `npx vitest run tests/integration/sd-contenus-empreinte.test.ts` → **24 verts sur 24** ;
  `tests/integration/sd-contenus-empreinte-decision.test.ts` (décision seule, tables témoins) → 5 verts sur 5 ;
  `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
