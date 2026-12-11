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

#### 2026-12-03 — point 3 (aucune régression : rejeu, appelants, relanceurs) — **un essai existant rouge, arrêt et demande D-1**

- **Rejeu, un vitest à la fois** [Résultat vérifié] : les 43 fichiers de `grep -l "cardfile\.\|addAttachment\|fetchContent"
  tests/integration/*.test.ts`, plus `sd-realign-refuse-duree`, `sd-contenus-empreinte-decision`, `tests/unit/access.test.ts`
  (26/26) et `scr-a5-export` (export du compte rendu, qui joint par `sourcePath` : 4/4). **Tous verts sauf un** :
  `tests/integration/copies-v2.test.ts`, 1 rouge sur 5 (voir D-1). Verts notables : `d2b-pieces-api` 17/17,
  `d2b-pieces-deux-postes` 8/8, `meetings-attachments` 3/3, `meetings-attachments-indisponibles` 12/12 (« Récupérer » par
  `meetings.restoreAttachmentFile` → `sync.fetchContent`), `acces-canaux-reunion` 34/34, `sync-dossier-recuperation` 22/22 et
  `-renvoi` 9/9, `documents-replication-deux-postes` 27/27, `sync-realign-sauvegardes-magasin` 6/6, `sd-realign-refuse` 15/15.
- **e2e** [Résultat vérifié] : `node scripts/build.mjs` (réussi) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/d2b-kanban-commentaires-pieces.spec.ts tests/e2e/fin-a-collaboration.spec.ts tests/e2e/f2-partage-dossier.spec.ts`
  → **8 passed (46.3s)** : pièce ajoutée depuis un fichier, ouverte, retirée ; fichier joint déposé sur A, reçu et posé sur B.
- **Parcours légitimes, un par un** : pièce de carte depuis un fichier du poste (essai du montage 3, `d2b-pieces-api`, e2e) :
  vert ; pièce de réunion depuis un fichier (montage 3, `meetings-attachments`, export du compte rendu) : vert ;
  « Récupérer » une pièce d'un projet lu (`present` sans requête, `fetched` après retrait du magasin ;
  `meetings-attachments-indisponibles`) : vert ; rejeu d'une opération reçue, pièce posée par la passe de réception
  (montage 3, `d2b-pieces-deux-postes`, e2e `fin-a-collaboration`) : vert ; renvoi depuis le dossier de récupération (rejeu
  local, `replayed` vrai : la marque n'est pas exigée ; `sync-dossier-recuperation-renvoi`) : vert ; espace individuel : vert.
  Copie ou duplication d'une carte ou d'une réunion : **aucune ne passe par `fileRef`** (voir les appelants).
- **Appelants internes en forme `fileRef`** (`grep -rn "fileRef" src/backend`, `grep -rn "'cardfile.add'\|'meetings.addAttachment'" src`)
  [Résultat vérifié, lu] : `cardfiles/index.ts` l. 15 et `meetings/index.ts` l. 42 (le rappel `deps.call` du service, seul
  émetteur de la forme `fileRef` : marqué) ; `meetings/minutes-export.ts` l. 85 (forme `sourcePath`) ; l'écran (`CardFiles.tsx`
  l. 123, `SessionPanel.tsx` l. 129 : forme `sourcePath`) ; `sync/recovery-fields.ts` l. 148 et 501 (description des champs
  du dossier de récupération, aucun appel) ; `sync/recovery.ts`, `sync/contents.ts`, `content-store/store.ts` (lecture des
  références d'une opération, dépôt) ; `documents/**` (`fileRefs` au pluriel de `documents.record*` : autre forme, voir D-3).
- **Relanceurs génériques** (`grep -rn "outsideOperation(() => ctx.app.call" src/backend`) [Lu dans le code, non mesuré] :
  - `sync/index.ts` l. 362 (exécuteur de premier niveau) : n'appelle que les méthodes `outboxMethods` des modules — une seule
    déclaration, `recordings/index.ts` l. 94 (`recordingShares.*`) — et `access.myPermissions` (`entireProjectsNow`). **Ne
    peut pas** atteindre `cardfile.add` ni `meetings.addAttachment`.
  - `sync/index.ts` l. 740 (`resendRefusedEntry`, « renvoyer ma saisie » d'un refus « droit retiré ») : `entityOrigin` rend
    `null` pour une opération qui crée un identifiant (`created_ids !== '[]'`), ce que font les deux ajouts : **ne peut pas**
    les atteindre (refus existant « Écriture d’origine introuvable au journal de ce poste… »).
  - `sync/index.ts` l. 702 (`resolveByNewEntry`, conflit « même champ » d'une entité qui n'est pas un objet) : exige un conflit
    « même champ » sur l'opération ; un ajout de pièce crée une ligne neuve sous un identifiant neuf, il n'a pas de champ
    concurrent. [Supposé] inatteignable ; s'il l'était, l'appel d'origine en forme `fileRef` serait désormais **refusé**
    `NOT_FOUND` avec le message du contenu absent (« Le contenu de la pièce jointe n’est pas sur ce poste : ajoutez le fichier
    depuis la carte. » ou celui de la réunion), le conflit restant ouvert — au lieu d'ajouter une seconde pièce.
- **Citations de lignes décalées** (lecture seule, **demande D-4 à EQUIPE-DROITS**, non corrigées) : `src/core/access/profiles.ts`
  l. 336 « cardfiles/service.ts l. 165-240 » → **l. 208-295** ; l. 442 « meetings/service.ts l. 862-934 … (l. 896-898) … (l. 931) »
  → **l. 905-989, l. 952-954, l. 986**. Règle pour les autres citations de `meetings/service.ts` du même fichier (l. 440-457) :
  lignes 223 à 887 d'avant : **+43** ; lignes 917 et suivantes : **+55** (ex. `restoreAttachmentFile` l. 971 → l. 1026).
  `cardfiles/service.ts` : +43 de l. 70 à l. 194, +55 après l. 224. `sync/service.ts` : +1 après l. 94, +3 après l. 1606, +11
  après l. 1615 (`entireProjectsNow` : l. 2440 → l. 2451).
- **Limite mesurée, hors de ce correctif** (`tests/integration/sd-contenus-empreinte-client-modifie.test.ts`, 1/1 : l'essai
  **passe** et décrit l'état actuel, **non voulu**) [Résultat vérifié] : un client modifié sous le compte de Sacha (Alpha
  seulement, sans les octets) pousse par `POST /v1/ops` une opération `cardfile.add` en forme `fileRef` sur une carte d'Alpha
  avec l'empreinte et la taille du fichier de Beta : le point répond `200`, `"status":"applied"` ; avant le cycle de O, le
  point ne sert pas le contenu à Sacha (`GET /v1/contents/<empreinte>?projectId=<Alpha>` → 404) ; le poste honnête O (Noor lit
  Beta, son magasin tient le contenu) reçoit l'opération, le **rejeu pose les 55 octets de Beta sous la carte d'Alpha**, puis
  O **dépose le contenu au point sous Alpha** (`PUT` → 200) ; le même `GET` sous le jeton de Sacha rend alors **200 et les
  octets de Beta**. Condition : connaître l'empreinte et la taille. Non corrigé ici (rejeu et point) : demande D-2.

#### 2026-12-03 — point 4 (mutations), contrôle de fin, limites et demandes

- **Mutations** [Résultat vérifié] — chacune appliquée seule au code produit, `npx vitest run
  tests/integration/sd-contenus-empreinte.test.ts` (24 essais), puis fichier rétabli (`git status` propre après) :

  | Mutation | Résultat | Essais rougis |
  |---|---|---|
  | M1 décision retirée de `cardfile.add` | 10 rouges | refus carte (3 montages), « aucun octet de Beta sous Alpha », marque consommée, ajout refusé avant dépôt |
  | M2 décision retirée de `meetings.addAttachment` | 9 rouges | refus réunion (3 montages), « aucun octet… », marque consommée (réunion) |
  | M3 décision retirée de `sync.fetchContent` | 3 rouges | `fetchContent` (montages 1 et 2), empreinte non désignée sans requête |
  | M4c, M4d accordé **sans marque** si le contenu est au magasin (carte, réunion) | 10 et 9 rouges | les mêmes que M1 et M2 |
  | M4e, M4f marque ni consommée ni bornée par le `finally` (carte, réunion) | 1 rouge chacune | « la marque de dépôt est consommée » |
  | M5a, M5b, M5c message distinct « existe mais non lisible » (carte, réunion, `fetchContent`) | 5, 4 et 2 rouges | les refus « présent ou non au magasin : même message » |
  | M6 marque exigée aussi en espace individuel | 1 rouge | espace individuel |
  | M7 marque exigée aussi au rejeu | 1 rouge | rejeu d'une opération reçue |
  | M8 décision de `fetchContent` placée **après** `files.has` | 2 rouges | `fetchContent` (montages 1 et 2) |
  | **M4a, M4b** marque non consommée, `finally` gardé | **0 rouge (survit)** | — |
  | **M4g** marque consommée, `finally` sans effet (carte) | **0 rouge (survit)** | — |

  **Deux mutations survivent** [Résultat vérifié] : consommation et `finally` se couvrent l'une l'autre **en séquence** (un
  appel après l'autre) ; seule leur mutation commune rougit (M4e, M4f). Ce que chacune apporte seule n'est **pas essayé** :
  la consommation ferme la fenêtre d'un second appel `fileRef` **pendant** l'appel `sourcePath` en cours (appels simultanés,
  non déterministes depuis l'API) ; le `finally` retire la marque d'un rappel refusé **avant** d'atteindre la forme `fileRef`
  (aucun moyen trouvé de provoquer ce refus depuis l'API). Limite écrite, pas de preuve.
- **Contrôle à la fin** [Résultat vérifié] : `node scripts/controle/check-overlaps.mjs --statique --chantier
  SD-CONTENUS-EMPREINTE` → « Verdict : aucun chevauchement trouvé », mêmes constats qu'au début (1 « à examiner » sur
  `sync/recovery-fields.ts`, non touché ; 12 informations). `git fetch --all` : `claude/orch-sauvegarde` a avancé d'un commit
  (`27fa182f5`, D-279 : `docs/DECISIONS.md` et `docs/chantiers/EQUIPE-DROITS.md` seulement) ; aucun commit d'une autre branche
  sur `cardfiles/**`, `meetings/service.ts`, `sync/service.ts`, `sync/station.ts` depuis le début. Rien touché sous
  `src/backend/modules/access/**`, ni aux essais de EQUIPE-DROITS, ni sous `.github/`. `npm run typecheck` : sans erreur ;
  `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- **Fichiers modifiés** : `src/backend/modules/cardfiles/service.ts`, `src/backend/modules/meetings/service.ts`,
  `src/backend/modules/sync/service.ts` (`fetchContent`, un import), `src/backend/modules/sync/content-reading.ts` (nouveau),
  `src/backend/modules/sync/station.ts` (type d'un paramètre de deux fonctions, annonce P-6),
  `tests/integration/sd-contenus-empreinte.test.ts`, `-monde.ts`, `-decision.test.ts`, `-client-modifie.test.ts` (nouveaux),
  `tests/integration/sd-realign-refuse.test.ts` (deux attentes, annonce P-6), cette fiche (journal). Aucun contrat, aucune
  migration, pas de catalogue, ni `types.ts`, ni `backend-app.ts`, ni `check-boundaries.mjs`.
- **UC** : UC-42 (reste « non vérifié »), UC-37, UC-08. Statut : correctif **sur branche**, non intégré ; un essai existant
  rouge (D-1) : **pas « terminé »**.

##### Demandes au coordinateur

- **D-1 (arrêt demandé par la consigne, point 2 : « si un parcours existant en dépend, s'arrêter et le demander »)** —
  `tests/integration/copies-v2.test.ts`, essai « fetchContent : présent sans demande, récupéré et vérifié… » (l. 277-306) :
  **rouge** depuis le correctif (`NOT_FOUND` « Contenu absent du point… » à la l. 295, au lieu de `fetched`). Le compte Lou y
  lit Alpha **en partie** (rôle à règle « responsable = @moi ») et est **invité** de la réunion qui porte la pièce : le point
  lui sert le contenu (règle L4.7 des invités, `authority.ts` l. 2333-2343), la règle « projet lu en entier » de ce correctif
  le lui refuse sur le poste. [Supposé, lu dans le code] aucun écran n'emprunte cette voie pour un invité (ses pièces passent
  par `sync.fetchCopyAttachment` ; `meetings.restoreAttachmentFile` exige la ligne `meeting_attachments`, qu'une copie
  d'invité ne tient pas) : seul cet essai en dépend. Je ne l'ai pas modifié (hors des essais attribués). **Choix à trancher** :
  (a) garder la règle écrite, au plus prudent, et faire changer l'attente de `copies-v2` (Lou lit Alpha en entier dans le
  montage, ou attente `NOT_FOUND`) par son responsable ; (b) élargir la décision du poste à la règle du point : un contenu
  listé par une **copie de réunion détenue** par le titulaire du jeton (`heldMeetingCopy`, même condition que
  `sync.fetchCopyAttachment`) est lisible — élargissement de la consigne, dans `sync/content-reading.ts` et `fetchContent`
  seulement. Ma proposition : (a), la voie des invités existe déjà ; (b) si la coordination tient à l'équivalence avec le point.
- **D-2 (sécurité, hors de ce correctif : rejeu et point)** — la limite du client modifié est **mesurée**
  (`sd-contenus-empreinte-client-modifie.test.ts`) : une opération `fileRef` poussée au point sans son contenu est acceptée,
  un poste honnête qui tient l'empreinte la pose au rejeu et la dépose sous le projet cible, et le compte du client modifié
  lit alors les octets au point. Pistes (propositions, non essayées) : le point refuse ou retient une opération qui porte une
  référence tant que son contenu n'est pas déposé **sous le projet cible par le compte de l'opération** ; ou, au rejeu
  « reçu », un poste ne pose un contenu de son magasin que s'il le tient déjà pour ce projet (clé empreinte + projet), et ne
  dépose jamais au point un contenu qu'il n'a pas reçu ou déposé lui-même sous ce projet. À dire au propriétaire avec le
  correctif (même condition : connaître l'empreinte et la taille).
- **D-3 (à vérifier, même classe)** [Supposé, lu dans le code, **non mesuré**] — `documents.recordCreation`,
  `documents.recordVersion`, `documents.recordTemplate*` prennent des `fileRefs` (au pluriel) et écrivent une ligne
  `document_versions` qui **désigne** l'empreinte donnée ; `documents/index.ts` l. 116-125 (`recomputeTexts`) lit alors le
  magasin par empreinte (`ctx.files.has` puis copie pour extraire le texte). Si ces méthodes sont servies au premier niveau à
  l'origine, la même fuite existe par elles (texte extrait, puis fichier posé et déposé) — et la ligne ainsi écrite rendrait
  le contenu « lisible » pour `sync.fetchContent`. Hors de mes fichiers : à mesurer et, s'il y a lieu, à corriger par le
  responsable des documents.
- **D-4 (EQUIPE-DROITS, lecture seule)** — citations de lignes décalées dans `src/core/access/profiles.ts` (l. 336, l. 440-457) :
  valeurs au point 3.
- **D-5 (information)** — `sync/station.ts` : type d'un paramètre élargi (annonce P-6 ci-dessus) ; `sd-realign-refuse.test.ts` :
  deux attentes et le titre de l'essai changés ; le journal de l'étude SD-REALIGNEMENT-REFUSE (point 2, « présent sans
  question au point ») décrit désormais l'état d'avant.
- **D-6 (essais non faits)** — les deux mutations survivantes (M4a/M4b, M4g) ; la ligne de portée espace (versions de
  modèles) n'est essayée que sur la décision seule (tables témoins), pas par `sync.fetchContent` de bout en bout.

#### 2026-12-04 — réponses de la coordination aux demandes (moment B) et relance 1 *(Orchestrateur, moment B, D-274.)*

- **D-1, tranchée (a), au plus prudent** : la règle « le compte lit en entier un projet dont une ligne désigne le contenu » est
  gardée pour `sync.fetchContent` ; un invité obtient les pièces d'une réunion par sa voie propre (`sync.fetchCopyAttachment`, copie
  détenue), jamais par `sync.fetchContent`. L'attente de `tests/integration/copies-v2.test.ts` (essai « fetchContent : présent sans
  demande, récupéré et vérifié… ») est changée par cette relance : **corps de l'essai l. 276-306, sans toucher l'aide `chain`** ;
  sous Lou (lecture partielle d'Alpha, invitée de la réunion), `NOT_FOUND` « Contenu absent du point (jamais déposé, ou retiré). »
  deux fois (contenu absent puis présent au magasin), sans requête ; `fetched`, `present` et taille fausse → `VALIDATION` passent
  sous un compte qui lit Alpha en entier (poste joint dans l'essai avec un jeton de Camille, contenu retiré du magasin pour obtenir
  `fetched`) ; le même contenu reste obtenu par Lou par `sync.fetchCopyAttachment` (attente ajoutée si l'essai n'en a pas) ; garder
  un cas où le point répond 404/410 pour une empreinte **désignée** (contenu retiré du point), ou nommer l'essai qui le couvre déjà
  (`SHA_ABSENT`, l. 298, est désormais refusé sur le poste, sans requête). Annonce P-6 au journal du chantier K, d'où vient l'essai
  (`docs/chantiers/K-collaboration.md` l. 12659 ; le registre ne nomme pas d'autre titulaire). **Limite à dire au propriétaire,
  avec D-2** : un invité, ou un lecteur partiel invité, ne récupère plus un contenu par son empreinte nue (`sync.fetchContent`) ;
  il garde les pièces de la réunion par la copie. *(Orchestrateur, moment B, D-274 ; corrigé après relecture, D-281.)*
- **D-2** : limite réelle du point (client modifié), mesurée ; portée à une tranche SD ultérieure (point et rejeu), niveau 3, avec
  les deux pistes de la session ; **à dire au propriétaire** avec ce correctif. *(Orchestrateur, moment B, D-274.)*
- **D-3** : non atteignable à l'origine : `documents.recordCreation`, `recordVersion`, `recordTemplate*` sont des méthodes de rejeu
  seulement, refusées `FORBIDDEN` au premier niveau par la garde du dispatcher (`src/backend/api/dispatcher.ts` l. ~298-307,
  `REPLAY_ONLY_METHODS` de `src/core/contracts/capture.ts` l. ~63-77 ; relecture du moment A du correctif). La relance **l'écrit au
  journal avec une attente** (un appel de premier niveau de `documents.recordVersion` avec un `fileRefs` étranger : `FORBIDDEN`,
  rien d'écrit ; l'essai passe des **paramètres valides**, le schéma étant contrôlé avant la garde, `dispatcher.ts` l. 287-297, sinon
  il obtient `VALIDATION`). **Voie du rejeu** : une opération `documents.record*` poussée par un client modifié avec un `fileRefs`
  étranger relève de D-2 ; un `recordTemplate*` écrirait une ligne de portée espace, lisible par tout compte via `sync.fetchContent` :
  à inscrire dans la tranche D-2. *(Orchestrateur, moment B, D-274 ; complété après relecture, D-281.)*
- **D-4** : notée pour EQUIPE-DROITS (citations de `profiles.ts`). **D-5** : notée. **D-6** : la relance **tue les deux mutations
  survivantes** (M4a/M4b, M4g) par des essais **au niveau du service** (`deps.call` témoin), dans
  `tests/integration/sd-contenus-empreinte*`, sans couture ajoutée au produit (M4a/M4b : le témoin rappelle deux fois la forme
  `fileRef`, le second rappel doit être refusé ; M4g : le témoin lève avant la forme `fileRef`, un appel direct `fileRef` ensuite doit
  être refusé) ; elle essaie la ligne de portée espace
  (versions de modèles) par `sync.fetchContent` de bout en bout. *(Orchestrateur, moment B, D-274.)*
- **Relance 1** : même branche `claude/sd-contenus-empreinte`, fusionner d'abord `claude/orch-sauvegarde` ; fichiers : ceux de la
  consigne, plus `tests/integration/copies-v2.test.ts` (corps de l'essai l. 276-306 seulement). Conflit attendu à la fusion, dans cette fiche
  seulement : garder en entier le journal de la session, puis la section du moment B, puis le journal de la relance 1. Journal sous
  « ##### Journal de la relance 1 ». *(Orchestrateur, moment B, D-274 ; complété après relecture, D-281.)*
- **Ajout de la relance (signalé par la relecture du moment B, choix de la coordination au plus prudent, D-267)** : `teamSpace()`
  rend `false` si `access_settings` est illisible (`src/backend/modules/cardfiles/service.ts` et `src/backend/modules/meetings/service.ts`,
  bloc `catch`) : la marque n'est alors pas exigée, la garde s'ouvre en cas d'erreur. La relance la **ferme** : réglage illisible →
  traité comme un espace d'équipe (marque exigée), refus clair si la marque manque ; essai et mutation. *(Orchestrateur, D-281.)*
- Relecture indépendante du moment B (niveau 3, Fable 5.2, 2026-12-04) : « prête avec corrections » ; cinq corrections reprises
  ci-dessus, plus le signalement de `teamSpace()`. Fusion à blanc avec `origin/main` (`c08da9a7e`) : un seul conflit, dans cette
  fiche ; aucun fichier du code touché par la branche n'a bougé sur `main`. *(Orchestrateur, D-281.)*

##### Journal de la relance 1

- **2026-12-04 — Relance 1 reprise** à 22:53Z (`session_01FeHsbmKC1mQMs5P5Vq2mLC`, depuis la branche du chantier, fusion de `claude/orch-sauvegarde` `7098e144c` en première étape, niveau 3, Fable 5.2). *(Orchestrateur, D-281.)*


- **2026-12-04, D-281 (ordre du propriétaire)** : relance 1 **interrompue** par la coordination peu après son lancement ; ses
  commits déjà poussés sur `claude/sd-contenus-empreinte` sont gardés ; la relance reprend, avec ses réponses du moment B (à faire
  relire), quand « tout le reste » sera fini. *(Orchestrateur, D-281.)*

- **2026-12-04 — Relance 1, note de livraison** (session de la branche `claude/sd-contenus-empreinte`).
  - **Fusion** [Résultat vérifié] : `git fetch origin claude/orch-sauvegarde && git merge --no-edit FETCH_HEAD` → un seul conflit,
    dans cette fiche ; résolu comme demandé (journal de la session en entier, puis section du moment B, puis ce journal) ; aucun
    fichier de code en conflit ; les fichiers du correctif (`cardfiles/**`, `meetings/**`, `sync/**`, essais attribués) ne sont
    pas modifiés par la fusion.
  - **Contrôle au début** [Résultat vérifié] : `node scripts/controle/check-overlaps.mjs --statique --chantier
    SD-CONTENUS-EMPREINTE` → « Verdict : aucun chevauchement trouvé » ; 12 informations (CH-113, CH-238, CH-294, déjà acceptées).
  - **UC** : UC-42 (reste « non vérifié »), UC-37, UC-08. Aucun écran touché (pas d'e2e à rejouer).
  - **Ajout — `teamSpace()` fermé en cas d'erreur** [Résultat vérifié] : `src/backend/modules/cardfiles/service.ts` et
    `src/backend/modules/meetings/service.ts`, bloc `catch` de `teamSpace()` : `return true` (au lieu de `false`). Réglage
    `access_settings` illisible → traité comme un espace d'équipe : à l'origine, la forme `fileRef` sans marque est refusée
    `NOT_FOUND` avec le message exact du contenu absent (**choix de la session, à confirmer** : le « refus clair » demandé est
    ce même message, jamais un texte qui dise que le réglage est illisible ou que le contenu existe) ; la forme `sourcePath`
    pose sa marque et reste servie. **Rouge d'abord** : les deux essais (carte, réunion) rougissaient avant le changement
    (`{ servi: true }` : les 55 octets de Beta auraient été posés sous Alpha), verts après. Essai : un service construit sur
    une session dont la seule lecture de `access_settings` lève (témoin de l'essai, la session de l'application n'est pas
    touchée) — aucun moyen trouvé de rendre ce réglage illisible par l'API sans casser aussi la garde d'accès du dispatcher.
    **Effet de bord écrit** : en espace **individuel** dont le réglage serait illisible, un appel direct en forme `fileRef`
    est désormais refusé lui aussi (au plus prudent ; l'écran n'envoie jamais cette forme).
  - **D-6, mutations survivantes tuées, au niveau du service** [Résultat vérifié] :
    `tests/integration/sd-contenus-empreinte-marque.test.ts` (nouveau, 8 essais). Le service est celui de la session (celui
    que l'API emploie) ; seul son canal `deps.call` est remplacé par un témoin le temps d'un appel `sourcePath` direct — aucune
    couture ajoutée au produit (`attachDeps` existait). M4a/M4b : le témoin rappelle **deux fois** la forme `fileRef` par
    l'API réelle pendant l'appel `sourcePath` en cours ; le premier rappel est servi, le second refusé `NOT_FOUND` (message du
    contenu absent), une seule ligne, un seul fichier. M4g (carte **et** réunion) : le témoin lève avant la forme `fileRef` ;
    le contenu est au magasin ; l'appel direct `fileRef` ensuite est refusé, rien d'écrit.
  - **D-6, portée espace de bout en bout** [Résultat vérifié] : Camille importe un modèle sur A (`documents.importTemplate`),
    le point le reçoit, O tire la ligne `document_template_versions` (table sans colonne de projet) ; aucune ligne d'un projet
    ne désigne l'empreinte ; sous Noor, `sync.fetchContent` → `present`, **zéro** requête. **Limite trouvée, d'avant le
    correctif (demande D-7)** : le même contenu retiré du magasin n'est **pas** repris par cette voie — la décision du poste
    l'accorde, mais `fetchContent` demande `GET /v1/contents/<empreinte>` **sans** la portée espace (`fetchToStore(ref, null)`,
    `sync/service.ts`), le point répond 404, le poste rend `NOT_FOUND` « Contenu absent du point… ». L'essai **décrit cet état**
    (non voulu, non corrigé : hors du correctif de sécurité, ce serait une fonction de plus).
  - **D-3, écrit avec une attente** [Résultat vérifié] : même fichier d'essais — `documents.recordVersion` appelée au premier
    niveau sous Noor avec des **paramètres valides** (contrôlés par `API_PARAM_SCHEMAS['documents.recordVersion'].safeParse`
    dans l'essai) et un `fileRefs` étranger (empreinte et taille du fichier de Beta, présent au magasin), sur Alpha puis sur le
    document de Beta : `FORBIDDEN`, « Cette méthode n’est appelée que par la synchronisation de l’équipe, jamais directement :
    … », aucune ligne `document_versions`, aucune opération, aucun fichier, aucune requête. La voie du rejeu reste dans D-2.
  - **D-1 (a), `tests/integration/copies-v2.test.ts`** [Résultat vérifié] : corps de l'essai seulement (l. 276-306 d'avant,
    l. 276-371 maintenant ; titre de l'essai complété ; aide `chain` et imports non touchés — `readdirSync` et `rmSync` sont
    pris par un `import()` dans le corps). Sous Lou (lecture partielle d'Alpha, invitée) : `NOT_FOUND` « Contenu absent du
    point (jamais déposé, ou retiré). » deux fois (contenu absent du magasin, puis fichier posé au magasin du poste par
    l'essai), **zéro** demande de contenu au point ; la même pièce obtenue par `sync.fetchCopyAttachment` (octets conformes,
    attente ajoutée). Sous Camille (poste D joint dans l'essai avec son jeton, contenu retiré du magasin) : `fetched` (une
    demande), `present` (aucune de plus), taille fausse → `VALIDATION`. `SHA_ABSENT` : `NOT_FOUND` sur le poste, zéro demande.
    **Cas 404/410 gardé pour une empreinte désignée** : fichier du contenu retiré du magasin du point par l'essai, puis du
    poste D → une demande, `NOT_FOUND`, rien de rangé. **Écart constaté, attente adaptée** : l'ancien dernier cas (« jamais
    configuré : `VALIDATION` qui nomme le point ») portait sur une empreinte qu'aucune ligne du poste H ne désigne ; depuis
    le correctif la décision passe avant `tokenFor`, ce poste répond `NOT_FOUND` « absent du point ». L'essai attend
    désormais ce refus, **puis** garde l'erreur lisible pour un contenu désigné (pièce jointe sur H, contenu retiré de son
    magasin : `VALIDATION`, message qui nomme le point). **Choix de la session, à confirmer** : un poste sans point configuré
    à qui l'on demande une empreinte non désignée reçoit « absent du point » plutôt que « configurez le point » (aucun écran
    ne fait cette demande : « Récupérer » part d'une ligne). Mutation M3 (décision retirée de `fetchContent`) rejouée sur ce
    fichier : l'essai rougit. **Annonce P-6** : l'essai vient du chantier K (`docs/chantiers/K-collaboration.md` l. 12659) ;
    ce journal-là n'est pas dans mes fichiers : annonce écrite ici, **à reporter par la coordination**.
  - **Mutations de la relance** [Résultat vérifié] — chacune appliquée seule au produit, `npx vitest run
    tests/integration/sd-contenus-empreinte-marque.test.ts` (8 essais), fichier rétabli ensuite (`git status` propre) :

    | Mutation | Résultat |
    |---|---|
    | M4a carte, M4b réunion : marque non consommée (`takeStaged` sans retrait), `finally` gardé | 1 rouge chacune — **tuées** |
    | M4g carte, M4g réunion : marque consommée, `finally` sans effet | 1 rouge chacune — **tuées** |
    | M9a carte, M9b réunion : `teamSpace()` rend `false` en cas d'erreur (état d'avant) | 1 rouge chacune |
    | M10 : branche « portée espace » retirée de `contentReadableByDesignation` | 1 rouge |
    | M3 (rejouée sur `copies-v2.test.ts`) : décision retirée de `sync.fetchContent` | 1 rouge sur 5 |

  - **Rejeu, un vitest à la fois** [Résultat vérifié] : 76 fichiers, **842 essais, tous verts, 0 rouge** — les fichiers
    `tests/integration/` dont le nom commence par `sd-contenus-empreinte`, `copies-v2`, `sd-realign-refuse`, `meetings`,
    `cardfiles` (aucun fichier de ce nom), `sync`, plus `d2b-pieces-*`, `acces-canaux-reunion`,
    `documents-replication-deux-postes`, `scr-a5-export` et `tests/unit/access.test.ts`. Notables : `sd-contenus-empreinte`
    24/24, `-marque` 8/8, `-decision` 5/5, `-client-modifie` 1/1, `copies-v2` 5/5, `sd-realign-refuse` 15/15 et `-duree` 7/7,
    `meetings-attachments` 3/3, `meetings-attachments-indisponibles` 12/12, `d2b-pieces-api` 17/17, `d2b-pieces-deux-postes`
    8/8, `sync-dossier-recuperation` 22/22 et `-renvoi` 9/9, `acces-canaux-reunion` 34/34, `access` (unité) 26/26.
    `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. ». e2e : non
    rejoués (aucun écran touché, aucun fichier du rendu modifié).
  - **Contrôle à la fin** [Résultat vérifié] : même commande → « Verdict : aucun chevauchement trouvé » ; 0 bloquant ;
    4 « à examiner » (`sync/recovery-fields.ts` attribué à AP sous le motif `sync/**` — non touché ; UC-42, UC-08, UC-37
    partagés entre fiches sans découpage au registre) ; 12 informations. Rien touché sous `.github/`, ni contrat, ni
    migration, ni catalogue, ni `types.ts`, ni `backend-app.ts`, ni `check-boundaries.mjs`, ni `src/backend/modules/access/**`.
  - **Fichiers modifiés par la relance** : `src/backend/modules/cardfiles/service.ts` et
    `src/backend/modules/meetings/service.ts` (`teamSpace()` : le `catch` et son commentaire) ;
    `tests/integration/sd-contenus-empreinte-marque.test.ts` (nouveau) ; `tests/integration/copies-v2.test.ts` (corps d'un
    essai) ; cette fiche (résolution du conflit de fusion, ce journal). Citations de lignes décalées : `cardfiles/service.ts`
    et `meetings/service.ts`, **+4** après `teamSpace()` (l. 104 et l. 257 d'avant) — s'ajoute à D-4.
  - **Limites** : (1) l'essai du réglage illisible passe par un service construit par l'essai sur une session témoin, pas
    par l'API ; (2) la consommation de la marque est essayée par un second rappel **en séquence** dans l'appel en cours, pas
    par deux appels réellement simultanés ; (3) portée espace : `present` essayé de bout en bout, la reprise au point ne
    marche pas par cette voie (D-7) ; (4) les autres modules qui lisent `access_settings` avec le même `catch { return false }`
    (`comments`, `docreviews`, `imports`, `workcal`, `sync/service.ts` l. 594, `meetings/spoken.ts`…) ne sont pas dans mes
    fichiers : non regardés, non changés ; (5) correctif **sur branche**, non intégré : pas « terminé ».
  - **Questions et demandes** :
    - **D-7 (nouvelle)** — `sync.fetchContent` ne reprend pas au point un contenu de **portée espace** (version de modèle)
      absent du magasin : requête sans `?scope=space`, 404. État d'avant le correctif, mesuré. À trancher : le corriger
      (dans `fetchContent`, demander sous la portée espace quand seule une ligne d'espace désigne l'empreinte) ou l'écrire
      comme limite voulue.
    - **D-8 (nouvelle, même classe que l'ajout)** — faut-il fermer de la même façon les autres lectures de
      `access_settings.team` qui rendent « espace individuel » en cas d'erreur (liste à la limite 4) ? Hors de mes fichiers.
    - **À confirmer** : le message du refus sous réglage illisible (celui du contenu absent) ; le refus « absent du point »
      d'un poste sans point configuré pour une empreinte non désignée ; l'annonce P-6 à reporter au journal du chantier K.
    - **À dire au propriétaire**, avec D-2 (inchangé) : un invité, ou un lecteur partiel invité, ne récupère plus un contenu
      par son empreinte nue ; il garde les pièces de la réunion par la copie (essayé dans `copies-v2`).

- **2026-12-04 — Moment C (correctif et relance 1)** : relecture indépendante (niveau 3, Fable 5.2) « conforme avec réserves », aucun
  bloquant. Vérifié : la décision d'accès passe avant toute lecture du magasin, avant le jeton et avant toute requête
  (`sync.fetchContent`) ; marque exigée avant `files.has` pour les formes `fileRef` des fiches et des réunions, refus identique que
  le contenu soit présent ou non ; rejeu inchangé ; pièces d'une copie de réunion toujours servies par `sync.fetchCopyAttachment`
  (essayé à l'octet) ; D-1, D-3, D-6 et `teamSpace()` fermé conformes ; 72 fichiers d'essai, 751 verts ; mutations tuées ; fusion
  avec `claude/orch-sauvegarde` sans conflit. Intégré dans la ligne publiable (`4fec4a734`). *(Orchestrateur, moment C, D-281.)*
- **D-7, tranchée au plus prudent (D-267)** : écrite comme **limite voulue**, pas corrigée ici : aucun écran n'en dépend (seul appelant
  `meetings.restoreAttachmentFile`), le cycle reprend déjà les contenus d'espace sous `SPACE_SCOPE` ; corriger ouvrirait une lecture
  de plus au point tant que D-2 est ouverte (un `recordTemplate*` rejoué peut fabriquer une ligne d'espace) : à réexaminer avec D-2.
- **D-8** : pas de fermeture en bloc. Seule vraie garde ouverte en cas d'erreur : `meetings/spoken.ts` l. 17-23 (`isTeamSpace`,
  titulaire C1-COMPTE-RENDU-CHOIX), à fermer dans une tranche à part (moment A à écrire) ; les autres lectures relevées servent à la
  journalisation (étude avant tout changement) ou sont déjà fermées ; la limite 4 du journal de la session est corrigée par ce
  constat (`comments`, `docreviews`, `workcal` n'ont pas de `catch`).
- **Choix de la session acceptés** (réversibles) : refus sous réglage illisible avec le message du contenu absent ; « Contenu absent
  du point » pour une empreinte non désignée sur un poste sans point ; forme `fileRef` directe refusée en espace individuel au réglage
  illisible. `sync/station.ts` (type d'un paramètre élargi, sans effet) entériné au passage CH-299. Annonce P-6 portée au journal du
  chantier K (`copies-v2`) ; D-4 (citations de lignes de `profiles.ts`) portée à EQUIPE-DROITS. **À dire au propriétaire, avec D-2** :
  un invité ou un lecteur partiel ne récupère plus un contenu par son empreinte nue ; « Récupérer » une pièce de réunion dont le
  contenu manque au poste échoue pour un lecteur partiel du projet ; les pièces restent obtenues par la copie de la réunion.
  *(Orchestrateur, moment C, D-281.)*

