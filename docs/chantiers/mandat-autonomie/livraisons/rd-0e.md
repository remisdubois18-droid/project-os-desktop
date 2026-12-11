# Livraison rd-0e — son du poste capté pendant une visio tierce (mandat D-288, vague 10, CH-382)

- Branche `claude/project-thread-ghf06e` (branche désignée par la session, COMMUN § 6), base `d72e199c8efedb4f510ef0b6247fe6b9265a2842`
  (`claude/mandat-autonomie-cp`).
- Lignes : **RD-0e** ; **RD-2b** en partie ; suites de r1-panne (passages 1 et 2). Cadrage : `cadrage/v8-inventaire-reste.md` (A3).
- Décisions respectées : D-289 Q4 (poste seul), R-31 (rien sans accord d'enregistrement), D-296 (trois phrases à l'écran public).
- Données fictives (Claire, projet « Tablettes », « Visio du prestataire »). Statut : **livré sur la branche, non intégré** ; « terminé »
  attend l'intégration et la vérification sur le produit assemblé par la coordination.

## Ce que le chef de projet peut faire

Avant une réunion tenue dans l'outil de visio d'un autre, Claire choisit **Micro et son du poste** (dans « Avant la séance » ou dans le
panneau d'enregistrement). Pendant la capture, les voix entendues dans son casque sont enregistrées avec sa voix, dans un seul
enregistrement transcrit comme les autres. Aucune image n'est enregistrée. Si le micro tombe pendant une pause, ou après un envoi
refusé, la salle lit « Enregistrement interrompu ».

## Règles

- **Garde des médias** (`src/backend/app/media-gate.ts`) : l'armement porte la source (`armMicrophone(id, ttl, { systemAudio })`, redite à
  chaque renouvellement). `allows('media', [])` (forme sous laquelle Electron présente une demande d'écran) n'est vrai que pendant une
  capture armée **avec le son du poste**, et **une seule fois par capture** (ni renouvellement, ni reprise ne la rendent). `media` avec
  `video`, ou toute autre permission : toujours refusé. `isSystemAudioArmed()` pour le processus principal.
- **Processus principal** (`src/main/main.ts`) : `setDisplayMediaRequestHandler` décide par `displayMediaGrant` (pure, essayée) : refus
  hors capture armée avec le son du poste, hors interface de confiance, sans son demandé, ou depuis un cadre qui n'est pas le cadre
  principal de la fenêtre principale ; sinon `audio: 'loopback'` et, si Chromium exige une image, **la fenêtre de Project OS elle-même**
  (jamais l'écran, jamais une autre application ; aucun `desktopCapturer`, aucun sélecteur du système).
- **Service** (`recordings/service.ts`) : `startCapture` reçoit `audioSource` (absente : micro seul, comme avant) ; la source est gardée
  en mémoire pour la capture ouverte, dite dans `CaptureSummary.audioSource` et dans le journal (« Capture du micro et du son du poste
  démarrée… », « Audio capté… (micro et son du poste, …) »). Passage 1 : `pauseCapture({ cause: 'device' })` sur une capture **en pause**
  ferme la pause et ouvre une panne à la même heure (statut et armement inchangés) ; une panne déjà ouverte ne change rien (second signal).
- **Interface** (`capture-lifecycle.ts`) : `openCaptureStream` (micro seul : flux du micro tel quel ; micro et son du poste : demande
  d'écran, image arrêtée aussitôt, son mêlé par Web Audio `webAudioMixer`, refusé s'il ne démarre pas) ; refus dits, tout est rendu.
  Micro coupé pendant une capture mêlée → arrêt de l'enregistreur → chemin de panne existant ; son du poste coupé → avertissement seul.
  Passage 2 : `reportDevicePanne` signale la panne même si un envoi a échoué avant ; après un envoi refusé, si la capture est encore
  ouverte côté espace (`stillCollecting`), la panne est signalée. Choix de la source : `captureSourceStore` (par réunion, `localStorage`
  du poste, « Micro seul » par défaut), composant `CaptureSourceChoice` montré dans « Avant la séance » et dans le panneau.

## Couverture

| Point | Preuve |
|---|---|
| Garde : demande d'écran refusée sans capture et pendant une capture du micro seul ; vidéo jamais ; expiration, retrait ; usage unique | unit `media-gate.test.ts` (3 cas ajoutés) |
| Décision du gestionnaire de demande d'écran (confiance, son demandé, cadre principal, image de la seule fenêtre) | unit `media-gate.test.ts` |
| Contrat (deux sources, autre valeur refusée) ; sans accord rien d'armé ; micro seul ; micro et son du poste armé, renouvelé, retiré en pause, rendu à la reprise, retiré à l'arrêt, à l'abandon, au retrait d'accord ; journal | intégration `mandat-rd-0e.test.ts` (6 cas) |
| Passage 1 (pause puis panne → « interrompue », idempotence, reprise → « active ») ; passage 2 (panne après envoi refusé) | intégration `mandat-rd-0e.test.ts` (2 cas) |
| Ouverture des flux (micro seul inchangé ; image arrêtée ; mélange ; refus du micro, du son du poste, absence de son, mélange qui ne démarre pas) ; pannes ; passage 2 côté interface ; choix de la source | unit-web `mandat-rd-0e-source.test.ts` (11 cas) |
| Geste réel (a) : vraie demande d'écran refusée sans capture, pendant une capture micro seul ; accordée une fois pendant une capture avec le son du poste (sous Linux : `{audio: 1, video: 1, displaySurface: 'browser'}`, la fenêtre de Project OS) ; seconde demande et `getUserMedia` de source `desktop` refusés | e2e `mandat-rd-0e.spec.ts` (a) |
| Geste réel (b) : choix dans « Avant la séance », repris par le panneau ; démarrage avec un son du poste **simulé** (toile + oscillateur à la place de la demande d'écran) ; image arrêtée aussitôt ; « (micro et son du poste) » ; salle « en cours » ; pause → « suspendu » ; micro qui tombe pendant la pause → salle « Enregistrement interrompu », intervalles `pause` fermé puis `panne` ouvert ; tout rendu ; conservation | e2e `mandat-rd-0e.spec.ts` (b) |
| Reste connu (d) : `getUserMedia` de source `desktop` lancé **avant** la demande de l'interface, pendant une capture armée avec le son du poste : il **obtient une fois l'image de l'écran** (constat Linux, Electron 44 : `{ ok: true, video: 1, audio: 0, name: 'Screen' }`) et consomme la permission ; ensuite la demande de l'interface et un second essai sont refusés | e2e `mandat-rd-0e.spec.ts` (d) |
| Panne (c) : son du poste refusé → message clair, capture abandonnée, micro rendu, rien enregistré ; « Micro seul » enregistre | e2e `mandat-rd-0e.spec.ts` (c) |

Non couvert : vrai son du système (Q12 : Electron ne le capte pas sous Linux ; aucun poste Windows ni macOS joué) ; accès limité (rien de
neuf exposé : mêmes méthodes et mêmes droits que la capture du micro) ; passage 2 sur le chemin complet du panneau (envoi refusé puis
arrêt de l'enregistreur) : seulement par la fonction pure et le service.

Rouge d'abord (sur la base, essais neufs seuls) : unit 3/3 rouges, intégration 7/8 rouges (le cas « passage 2 » est vert sur la base :
le service l'acceptait déjà ; le défaut était dans l'interface, prouvé rouge en unit-web), unit-web 10/10 rouges.

## Changements visibles

- « Avant la séance » et le panneau d'enregistrement : groupe **Son à enregistrer** (Micro seul / Micro et son du poste) avec la limite
  du poste et le conseil du casque. Comportement par défaut inchangé (micro seul).
- Pendant une capture mêlée : « (micro et son du poste) » après « ● Enregistrement en cours » ; « Le son du poste n'est plus capté : seul
  le micro est enregistré. » si le partage s'arrête.
- Pause puis panne : la salle lit « Enregistrement interrompu » au lieu de « Enregistrement suspendu » (r1-panne, passage 1).
- Journal : la source est dite au démarrage et à la conservation d'une capture mêlée ; « Capture du micro en pause (arrêt du micro pendant
  la pause) ».

## Contrat et migration

- Contrat (ajout seul) : `CAPTURE_AUDIO_SOURCES`, `CaptureAudioSource`, `recordings.startCapture.audioSource` (facultatif),
  `CaptureSummary.audioSource` (facultatif). Ligne proposée pour `docs/CONTRACTS.md` § 8 : « rd-0e (CH-382) : `recordings.startCapture`
  reçoit `audioSource` facultatif (`microphone` | `microphone+system`, défaut micro seul) ; `CaptureSummary.audioSource` pour une capture
  ouverte dans la session ; ajout seul. »
- **Aucune migration.** La source n'est pas gardée en base (voir choix 2).

## Fichiers modifiés

`src/backend/app/media-gate.ts`, `src/main/main.ts`, `src/core/contracts/api/recordings.ts`, `src/backend/modules/recordings/service.ts`,
`src/renderer/features/recordings/capture-lifecycle.ts`, `MeetingRecordingPanel.tsx`, `MeetingPreparationChecks.tsx`,
`docs/guide/09-reunions-enregistrements.md` ; essais `tests/unit/media-gate.test.ts` (ajouts), `tests/integration/mandat-rd-0e.test.ts`,
`tests/unit-web/mandat-rd-0e-source.test.ts`, `tests/e2e/mandat-rd-0e.spec.ts` ; cette note.

## Commandes et résultats

- Préparation COMMUN § 6 complète (historique complet, `990da057` présent ; npm ci, Electron, Access, Rust 1.90.0, lecteur ONE natif et
  wasm, bubblewrap après `apt-get update`, `node scripts/build.mjs`) : réussie.
- `npx vitest run` voisins (`media-gate*`, `mandat-r1-*`, `mandat-r3-*`, `mandat-rd-4g*`, `mandat-rd-0e*`, `recordings*`) : 31 fichiers,
  411 essais verts ; après la relecture : rd-0e et media-gate 25/25, `tests/integration/recordings*` + `mandat-r*` + `tests/unit/recordings*`
  233/233.
- `npx vitest run tests/unit-web/` (tout le dossier) : 538 fichiers, 5 421 essais verts.
- `npm run typecheck`, `npm run lint:boundaries` (conformes), `npm run lint:overlaps` (aucun chevauchement) : verts.
- e2e (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`, un fichier à la fois) : `mandat-rd-0e` 4/4 (après la
  relance 1) ;
  `mandat-r1-panne` 2/2, `mandat-r3-micro` 1/1, `mandat-r3-avant-seance` 1/1, `recordings-micro` 1/1, `permissions` 3/3,
  `mandat-r1-public` 3/3, `audit-audio-interruption` 4/4.

## Mutations (une à la fois, essai rouge puis restauration)

| # | Mutation | Essai rouge |
|---|---|---|
| M1 | demande sans type accordée sur le simple armement du micro | unit media-gate (2) |
| M2 | cadre principal non exigé | unit media-gate (1) |
| M3 | renouvellement par morceau sans la source | intégration (1) |
| M4 | passage 1 retiré (pause puis panne) | intégration (1) |
| M5 | idempotence de la panne retirée | intégration (1) |
| M6 | image non arrêtée | unit-web (1) |
| M7 | panne non signalée après un envoi échoué | unit-web (1) |
| M8 | son du poste armé quelle que soit la source | intégration (1) |
| M9 | capture en pause non considérée ouverte après envoi refusé | unit-web (1) |
| M10 | usage unique de la demande d'écran retiré | unit media-gate (1) |
| M11 | mélange non attendu (refus du démarrage ignoré) | unit-web (1) |

## Commits

- `a6f707ec7d390a7c9db1d67785f57f653e351dd7` essais rouges
- `f5fc75c230f0388a83c675c8ebc1168bb1e1caf8` code
- `73baab6c3159755f54fa474d29b6c3bd8185fea6` e2e, groupe de boutons par emplacement, guide 09
- `73e730791297498f77da9e6da8e7ab1f682e3e2d` suites de la relecture
- `fa8aab1370885177c72502847bd67418f780795d` note de livraison
- (commit de la relance 1 de la coordination : e2e (a) exigeant, e2e (d), commentaire de la garde, « Windows (macOS à vérifier) »)

## Relecture indépendante

Agent en lecture seule (diff, consigne, sans mes conclusions). Retenu : (1) **critique** — un `getUserMedia` de source `desktop` arrive au
gestionnaire de permissions sous la même forme qu'une demande d'écran et ne passe pas par `setDisplayMediaRequestHandler` : la permission
sans type est devenue à usage unique par capture, consommée par l'interface juste après le démarrage (e2e : `getUserMedia` `desktop` et
seconde demande refusés) ; (7) mélange suspendu enregistrant du silence sans le dire : le mélange est attendu et refusé s'il ne démarre pas.
Non retenu, avec raison :
- (2) l'image de la fenêtre de Project OS est livrée à l'interface : Chromium exige une piste vidéo pour `getDisplayMedia` (Electron refuse
  sinon : « Video was requested, but no video stream was provided ») ; c'est la seule fenêtre de l'application, que l'interface arrête
  aussitôt. Limite écrite ici.
- (3) répétition de la demande : corrigée par l'usage unique.
- (4) source perdue à la reprise d'une capture interrompue : une capture n'est « interrompue » qu'après la fermeture de l'espace, quand la
  source en mémoire est de toute façon perdue (choix 2) ; le journal de démarrage la garde.
- (5) reprise possible après une panne pendant la pause : même comportement que la panne en cours de capture (r1-panne) ; inchangé.
- (6) double signal de panne : sans effet (idempotence essayée).
- Reste connu de (1), **prouvé par l'e2e (d)** : un `getUserMedia` de source `desktop` lancé avant la demande de l'interface, pendant une
  capture armée avec le son du poste, obtient une fois l'image de l'écran entier ; la demande de l'interface échoue ensuite visiblement
  (capture abandonnée). Electron ne donne au gestionnaire de permissions aucun moyen de distinguer les deux voies (même `media` sans type) et
  le `getUserMedia` `desktop` ne passe par aucun autre gestionnaire. Il faut un script exécuté dans l'interface de confiance (qui a déjà
  tout l'accès aux données du projet) ; l'interface ne charge aucun contenu distant. À arbitrer par la coordination (voir « Questions »).

## Choix de la session, à confirmer

1. **Son mêlé** au micro (une seule piste, un seul fichier) plutôt qu'une piste à part : la transcription, la conservation et l'export ne
   changent pas. RD-2b (attribution par piste) n'est donc couvert qu'en partie : la source est connue, pas qui parle.
2. **Source non gardée en base** (pas de migration) : `audioSource` n'existe que pour une capture ouverte pendant la session ; le journal la
   dit au démarrage et à la conservation. Une colonne `audio_source` (migration en ajout) donnerait une provenance durable sur
   l'enregistrement ; à décider par la coordination.
3. Choix de la source gardé **sur ce poste** (`localStorage`, par réunion), pas dans l'espace : c'est un réglage du poste du chef de projet
   (D-289), et l'encart « Avant la séance » reste sans écriture dans l'espace.
4. Son du poste refusé ou absent : la capture est **abandonnée** (rien d'enregistré) plutôt que poursuivie avec le micro seul, pour ne pas
   enregistrer autre chose que ce qui a été choisi ; le message invite à choisir « Micro seul ».
5. Son du poste coupé en cours de capture : avertissement seul, le micro continue (aucune panne dite à la salle : le micro recueille).
6. `loopback` (le son reste audible) plutôt que `loopbackWithMute`.

## Passages demandés à la coordination

1. `src/renderer/features/meetings/BeforeSession.tsx` (phrase « La séance se tient dans l'outil du lien ; Project OS capte le micro de ce
   poste. ») : ajouter « , et le son du poste si vous le choisissez ci-dessous » ou équivalent. Raison : la phrase ignore la nouvelle
   source. Fichier non attribué (et cité tel quel par `mandat-r3-avant-seance.spec.ts` et le guide 09).
2. `docs/CONTRACTS.md` § 8 : ligne ci-dessus. `REGISTRE_RESPONSABILITES.md` : CH-382 livré sur la branche.

## Phrases du guide pour la coordination

Aucune : le guide 09 (seul responsable pendant la vague) est mis à jour dans la branche (tableau d'état, « Avant la séance », écran public,
nouvelle section « Capturer le son du poste — simulé seulement »).

## Questions pour le propriétaire

- **Réponse du propriétaire (2026-12-11)** : le reste connu de la garde est accepté pour la V1 ; l'option « Micro et son du poste » est
  gardée.

- (Pour la coordination, à reformuler sans jargon si elle la pose) Le reste connu de la garde (une capture de l'écran possible une fois,
  seulement par un script malveillant déjà présent dans l'application, pendant une capture avec le son du poste) est-il acceptable pour
  la V1 ? Sinon, la seule voie sûre connue est de ne pas proposer le son du poste.

- Faut-il garder durablement, sur chaque enregistrement, qu'il contient le son du poste (petite évolution de la base) ? Choix prudent
  retenu : non, le journal le dit.

## Limites

- **Q12** : aucun poste Windows ni macOS joué ; d'après `electron.d.ts` 44, `loopback` n'est pris en charge que sous Windows (macOS à vérifier) ; le vrai son du système n'a jamais été capté. Sous Linux, la demande d'écran accordée rend
  une piste audio et l'image de la fenêtre de Project OS, mais ce son n'est pas celui du système.
- Le mélange par Web Audio n'est essayé qu'avec un son simulé (oscillateur) et le faux micro de Chromium.
- Écho : avec des haut-parleurs, le micro reprend le son du poste ; le guide conseille un casque (aucun traitement d'écho ajouté).
