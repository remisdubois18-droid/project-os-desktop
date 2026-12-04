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
