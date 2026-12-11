# Livraison r3-micro — tester le micro avant la séance, sans rien enregistrer (mandat D-288, vague 7, CH-354)

- Branche `claude/mandat-r3-micro`, base `1362d06fbae6774dc3b57edd9c64d217ba79558a` (consigne `consignes/r3-micro.md`, une tranche =
  une conversation, D-292). Historique complet récupéré (`git fetch --unshallow`, `990da057` présent) : la garde UI-SOMBRE a été jouée.
- Décisions du propriétaire respectées : **D-304** (test sans accord, rien d'enregistré ni d'écrit, 30 secondes au plus, non
  renouvelé, voyant, niveau seul, refusé pendant une capture) ; **D-27 / R-31** inchangées pour l'enregistrement (la capture exige
  toujours l'accord) ; **D-289 Q4** (poste seul).
- Données fictives dans tous les essais (Claire, Marie Martin, Paul Durand).
- **Statut : livré sur la branche, non intégré.** Six essais figés de droits, hors de mes fichiers, attendent les passages de la
  coordination (section « Passages demandés ») ; « terminé » attend l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Avant le COPIL, Claire ouvre la réunion, panneau **Transcription**, étape « Source du son », et clique **Tester le micro** : un voyant
dit « Micro ouvert pour un test — rien n'est enregistré », une barre montre le niveau du son avec son état écrit (« Bon », « Faible »,
« Aucun son ») ; le test s'arrête seul au bout de 30 secondes ou sur **Arrêter le test**, et le micro est libéré. Elle démarre ensuite
l'enregistrement comme d'habitude, avec l'accord.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| RD-1b, partie micro et son : test du micro sans accord, ni ligne ni fichier écrits, 30 s au plus | intégration `mandat-r3-micro` (armé puis désarmé, tables et fichiers identiques au départ et à l'arrêt simples, échéance, non renouvelé, fermeture de l'espace) ; e2e `mandat-r3-micro` (aucune capture, aucun accord, Journal et dossier `files/recordings` inchangés) |
| Refus pendant une capture (en cours, en pause) ; capture refusée par la garde pendant un test ; l'arrêt d'un test ne désarme jamais une capture ; arrêt limité à la réunion du test | intégration |
| « Tester le micro » indisponible pendant une capture, raison dite | unit-web (rendu statique du panneau Transcription, capture `active` et `paused`) ; e2e |
| « Démarrer l'enregistrement » indisponible pendant un test, où qu'il soit lancé, raison dite (R1) | unit-web (magasin partagé par deux contrôleurs ; bouton des deux panneaux rendu avec le magasin actif) ; e2e (panneau Transcription, case cochée, aucun accord écrit) |
| Projet clôturé ; compte sans droit d'écriture des enregistrements ; réunion annulée | intégration (projet clôturé et compte en lecture : FORBIDDEN, micro jamais armé) ; unit-web (raisons dites : projet clôturé, compte sans droit, réunion annulée) |
| Niveau → « bon », « faible », « aucun son » ; barre en dBFS (R2) | unit (seuils, bornes, textes, conversion dBFS) |
| Écran : voyant, barre avec texte, compte à rebours, arrêt, refus (micro absent, refusé, occupé, repli fixe, débranché), micro libéré à l'arrêt, à l'échéance, au démontage, démontage pendant le départ | unit-web (contrôleur avec faux périphériques, vue statique) |
| Changement de réunion pendant un test (R1) | unit-web (contrôleur démonté puis neuf : repos, test arrêté) ; e2e (l'autre réunion s'ouvre au repos, micro libéré) |
| Clavier, focus, annonce unique du début et de la fin | e2e (Entrée sur le bouton, focus sur « Arrêter le test » puis retour) ; unit-web (deux annonces seulement, au niveau du contrôleur ; le focus n'est pas joué en unit-web, faute de DOM) |
| Sans test, `getUserMedia` reste refusé (garde inchangée) | e2e (avant le test, après l'arrêt, après le rechargement, après la relance) ; `permissions.spec.ts` rejoué |
| Pannes : rechargement de la page et relance de l'application au milieu d'un test | e2e |
| UC-29, UC-31 (préparation de la séance, transcription) | par les lignes ci-dessus |

**Non couvert ici** : bloc « Avant la séance » (lien, rôles, son d'essai, état du moteur, place du test) → **r3-avant** ; son du poste
(RD-0e) ; transcription partielle (RD-4g) ; micro réel et réglages de confidentialité de Windows : « à qualifier » (Q12).

## Changements visibles (justifiés, testés)

1. Panneau **Transcription**, étape « Source du son » : bouton **Tester le micro** et sa phrase « Rien n'est enregistré : seul le
   niveau du son est montré, 30 secondes au plus. Aucun accord n'est demandé pour un test. » (D-304).
2. Pendant le test : voyant, barre de niveau (`role="meter"`, état écrit à côté), phrase d'aide de l'état, « Arrêt automatique dans
   N secondes. », **Arrêter le test**.
3. Bouton indisponible, avec la raison dite : capture en cours ou en pause ; projet clôturé ; réunion annulée ; compte sans droit.
4. Refus dits : micro refusé par le système, absent, occupé, débranché pendant le test ; refus du service (capture en cours, test
   déjà en cours).
5. « Démarrer l'enregistrement » (panneau Transcription et panneau d'enregistrement) indisponible pendant un test, où qu'il soit
   lancé, avec « Arrêtez le test du micro avant de démarrer l'enregistrement. » (phrase sous le test, et info-bulle du bouton) (R1).
6. Barre de niveau en dBFS, de −60 à 0 (R2) : une voix normale la remplit à plus de la moitié.
7. Rien d'autre ne change dans le panneau ; la capture garde son comportement (accord exigé).

## Contrat et migration

- **Contrat** `src/core/contracts/api/recordings.ts`, ajout seul : méthode `recordings.testMicrophone { meetingId, action: 'start' |
  'stop', testId? }` → `MicrophoneTestState { testId, until }` ; constante `MICROPHONE_TEST_MAX_MS = 30_000`.
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « `recordings.testMicrophone` (r3-micro, D-304, CH-354) : test du micro avant la
  séance, sans accord d'enregistrement ; `start` arme le micro du poste 30 secondes au plus (`MICROPHONE_TEST_MAX_MS`), jamais
  renouvelé ; refusé pendant une capture et dans un projet clôturé ; `stop` désarme ce test seulement ; aucune écriture (ni ligne,
  ni fichier, ni événement), méthode non captée ; écriture des enregistrements (`enregistrements:edit`), cible : la réunion. »
- **Migration** : aucune. **Export** : rien (aucune donnée).
- **Droit** : une méthode nouvelle des enregistrements, nature écriture, cible `item('meetingId')` comme `startCapture`, non captée
  (`recordings.*` déjà non captées). Aucune capacité nouvelle.

## Fichiers modifiés

- `src/core/recordings/mic-level.ts` (nouveau) — règle pure.
- `src/core/contracts/api/recordings.ts` — ajout seul.
- `src/backend/modules/recordings/service.ts` — méthode nouvelle `testMicrophone`, fonction nouvelle `endMicrophoneTest` et l'état du
  test (hors base) ; aucune méthode existante modifiée.
- `src/backend/modules/recordings/index.ts` — gestionnaire `recordings.testMicrophone` (avec un service sans état qui rend le micro à
  la fermeture de l'espace).
- `src/core/access/catalog.ts`, `src/core/access/domains.ts` (`enregistrements:edit`), `src/core/access/profiles.ts`
  (`PROFILE_EDIT_METHODS`), `src/backend/modules/sync/recovery-fields.ts` — une entrée chacun.
- `src/renderer/features/recordings/MicrophoneTest.tsx` (nouveau), `src/renderer/features/recordings/microphone-test.css` (nouvelle).
- `src/renderer/features/recordings/TranscriptionPanel.tsx` — étape « Source du son ».
- `src/renderer/features/recordings/MeetingRecordingPanel.tsx` — **bouton « Démarrer l'enregistrement » seulement** (extension
  d'attribution CH-354, relance 1) : indisponible pendant un test ; import du crochet.
- Essais : `tests/unit/mandat-r3-micro.test.ts`, `tests/integration/mandat-r3-micro.test.ts`,
  `tests/unit-web/mandat-r3-micro-ecran.test.ts`, `tests/e2e/mandat-r3-micro.spec.ts`.
- Cette note.

`media-gate.ts` et `main.ts` : **non touchés** ; l'armement par identifiant a suffi.

## Commandes exécutées et résultats (Linux, historique complet)

- **Rouges d'abord**, sur la base `1362d06f` (worktree jetable, seuls les quatre fichiers d'essai neufs) : unit et unit-web : modules
  absents (2 fichiers rouges) ; intégration : **6 rouges / 6** (« Opération inconnue : recordings.testMicrophone ») ; e2e (base
  construite à part) : **rouge** (bouton « Tester le micro » absent ; l'étape « sans test, `getUserMedia` refusé » passe déjà sur la
  base : garde inchangée).
- Essais neufs, tête de branche : unit **6 / 6**, intégration **6 / 6**, unit-web **16 / 16**, e2e **1 / 1**.
- Voisins Vitest (98 fichiers : `equipe-droits-*`, `recordings*`, `media-gate`, `acces-lecture-seule-regle`, `acces-canaux-reunion`,
  `d229-capture-*`, `access-recordings`, `access-precisions-*`, `mandat-r1-sources*`, `f1a-classement-tables`,
  `recovery-fields-*`, `mandat-r3-micro*`) : **897 verts, 7 rouges attendus** (passages 1 à 5).
- `npx vitest run tests/unit/` : **11 479 verts, 49 sautés, 6 rouges attendus** (passages 1 à 4 ; 779 fichiers).
- `npx vitest run tests/unit-web/` : **5 143 verts, 1 rouge** au premier passage (`history-libelles` : le relevé textuel prenait
  `action: 'start'` de ma signature pour une action du Journal) ; corrigé (signature par le type du contrat, commit `deb6d5c3`) ;
  rejoué : vert.
- `npx vitest run tests/integration/` (lancée sur `deb6d5c3`, 1 075 fichiers, 30 min) : **10 333 verts, 2 attendus en échec, 81 sautés,
  2 rouges** : `acces-canaux-reunion` G1 (passage n° 6, attendu) ; `mandat-r3-micro` « non renouvelé » : artefact de ma reprise
  faite **pendant** la passe (l'essai modifié a été lu avant le changement du service) ; rejoué seul sur la tête avec
  `d229-capture-fermeture` et `recordings` : **80 / 80 verts**. La passe complète n'a pas été relancée sur la tête après la reprise
  (les changements de la reprise touchent l'écran et l'arrêt du test ; voisins rejoués).
- Après la relecture : essais neufs rejoués (unit 6, intégration 6, unit-web 16, `history-libelles` 6 : **34 / 34**) ; e2e rejoués
  ci-dessous après reconstruction.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) : `mandat-r3-micro`,
  `recordings-micro`, `c2-transcription` (2), `local-stt`, `audit-audio-interruption` (4), `mandat-r1-sources` (3), `permissions` (3) :
  **15 / 15 verts**, rejoués après la reprise (reconstruction) : **15 / 15 verts**.
- `npm run typecheck` : propre. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` (statique) : aucun chevauchement.
- Relance 1 : voir la section « Relance 1 » (résultats sur la tête finale).

## Mutations (une à la fois, restaurée par `git checkout -- <fichier>`)

| Mutation | Effet |
|---|---|
| test renouvelé : second départ accepté pendant un test | rouge (intégration « non renouvelé ») |
| armement de 60 s au lieu de 30 | rouge (intégration : encore armé à 30 s) |
| départ avec un `testId` accepté | rouge (intégration) |
| une ligne écrite pendant le test (événement du Journal) | rouge (intégration « tables identiques ») |
| test accepté pendant une capture (contrôle des captures retiré) | rouge (intégration : capture en pause) |
| garde non désarmée à l'arrêt | rouge (intégration, 5 essais) |
| pistes du micro non arrêtées à la fin | rouge (unit-web, 5 essais) |
| démontage sans rendre le micro | rouge (unit-web) |
| écran sans plafond de 30 s (échéance du service seule) | rouge (unit-web) |
| seuil « faible / bon » inclusif | rouge (unit) |

## Commits

- `4afb1c739668c89166e2349849d01a4a827be1fc` — 4.1 et 4.2 : règle, contrat, service, droits
- `d974f87b772c959267ae5ba4eec0a29cc9ffd170` — 4.3 : écran
- `deb6d5c365af4ceb23d472c399f2c9690ecb99ce` — signature par le type du contrat
- `bd28523a6cb4ad59c85157d633df5b308ba29729` — reprise après relecture indépendante
- `e0d91e6505d80376d3123bc79bcb8f9179ec03c2` — note, résultats de la première passe d'intégration
- relance 1 : voir la section « Relance 1 »

## Relecture indépendante (agent en lecture seule, code et consigne, sans mes conclusions)

Retenus et corrigés (commit de reprise) :
1. **Important** : pendant un test, « Démarrer l'enregistrement » restait actif ; un clic écrivait l'accord d'enregistrement
   (`ensureConsent`) puis la garde refusait la capture : un accord consigné sans enregistrement. → Le panneau rend le bouton
   indisponible pendant un test (`integrated.ready` à faux) et le dit : « Arrêtez le test du micro avant de démarrer
   l'enregistrement. » ; e2e : bouton grisé, case cochée, aucun accord écrit. Depuis la relance 1 (R1), le bouton est aussi
   indisponible quand un accord est déjà en vigueur, et dans le panneau d'enregistrement lui-même.
2. Note absente des commits → écrite (ce fichier).
3. Focus perdu après un départ refusé → rendu au bouton (seulement après un départ, jamais au montage).
4. Démontage pendant la réponse du service → le micro du système n'est plus demandé ; garde désarmée (essai unit-web neuf).
5. Identifiants fixes (`aria-describedby`, `aria-labelledby`) → `useId()` (deux instances possibles, r3-avant).
6. `stop` ne comparait pas la réunion → l'arrêt ne vaut que pour le test de cette réunion (essai d'intégration neuf).

Non retenus, écrits ici : (7) réunion annulée non refusée par le service : choix n° 5, comme `startCapture` ; (8) rechargement de la
page : l'appel `stop` sur `pagehide` n'est pas garanti ; s'il n'arrive pas, la garde reste armée jusqu'à 30 secondes après le départ,
sans voyant, et un nouveau test est refusé (« encore N secondes ») : limite ci-dessous ; (9) l'empreinte « rien n'est écrit » couvre
le départ et l'arrêt simples, pas l'échéance ni les refus (un refus de droit peut être inscrit au Journal par le répartiteur, par
conception) ; elle ignore le dossier des réglages du poste, hors de l'espace (le service n'y écrit pas).

## Choix de la session, à confirmer

1. **Garde du micro inchangée** (lecture de la coordination) : le test arme par identifiant (`armMicrophone(id, 30 000)`).
   Pendant un test, « Démarrer l'enregistrement » est indisponible à l'écran (R1) ; un appel direct de `recordings.startCapture` est
   refusé par la garde (« Une autre capture utilise déjà le micro. »), sans ligne.
2. **Rien n'est écrit** (lecture de la coordination) : **ni ligne ni fichier** ; l'état du test est en mémoire (une table faible par
   garde), jamais en base. Réserve vérifiée par une sonde : un appel `recordings.startCapture` refusé pendant un test laisse un
   **dossier vide** `files/recordings/<réunion>` (créé par l'écrivain de la capture avant l'armement ; code de la capture, inchangé).
   Depuis R1, l'écran ne permet plus ce clic.
3. **Niveau** : RMS d'un bloc de 2 048 échantillons de l'analyseur Web Audio, rafraîchi tous les 100 ms, tenu (montée immédiate,
   retombée de 15 % par pas). Seuils : **< 0,01** (≈ −40 dBFS) « aucun son » ; **0,01 à < 0,05** (≈ −26 dBFS) « faible » ;
   **≥ 0,05** « bon ». Valeurs à qualifier sur un micro réel (Q12).
4. **Non renouvelé** : un départ pendant un test en cours est refusé (« Un test du micro est déjà en cours (encore N secondes) ») ;
   un départ avec un `testId` aussi. **Un nouveau test, par un nouveau geste, est permis après la fin du précédent.**
5. **Projet clôturé ou archivé** : test refusé, comme toute écriture de la réunion ; **réunion annulée** : bouton indisponible à
   l'écran (comme les autres gestes du panneau), le service ne la refuse pas (comme `startCapture`).
6. **Compte sans droit** : la méthode est une écriture des enregistrements (`enregistrements:edit`) ; un compte qui ne fait que lire
   est refusé.
7. **Capture « en cours »** pour le refus : toute ligne `recording_captures` en état `active` ou `paused` de l'espace, quelle que soit
   la réunion (prudent : un seul micro).
8. **Arrêt** : `stop` ne désarme que le test dont l'identifiant **et** la réunion correspondent (`service.ts`, `testMicrophone`,
   branche `stop`) ; jamais une capture ; un arrêt venu d'une autre réunion est sans effet.
9. **Fermeture de l'espace** : le test en cours est désarmé aussitôt (service sans état libéré avec les autres).
10. **Rechargement de la page** : le composant rend le micro sur `pagehide` ; à défaut d'appel arrivé, l'échéance de 30 s reste la
    borne.
11. **Échéance côté écran** : la plus proche de l'échéance du service et de 30 s après l'ouverture du micro dans l'écran.

## Passages demandés à la coordination

Totaux et listes fermées des droits (une méthode d'écriture nouvelle, rubrique réunions, ouverte par la Modification) :

1. `tests/unit/equipe-droits-s2b-totaux.test.ts` (l. 30-36) : `TOTAL` 683 → **684** ; `'rubrique reunions'` 38 → **39** ; commentaire :
   « 684 et « rubrique reunions » 39 : r3-micro : `recordings.testMicrophone` (MANDAT-AUTONOMIE, vague 7, CH-354). »
2. `tests/unit/equipe-droits-s2c-liste.test.ts` : `'rubrique reunions'` 37 → **38** ; 194 → **195** écritures ; partage hors S2c-1
   86 → **87** (S2c-1 reste 108) ; libellés des `it` à suivre.
3. `tests/unit/equipe-droits-s2c-relecture-2b.test.ts` : place `rubrique reunions`, `count` 37 → **38** (raison écrite dans
   `profiles.ts`).
4. `tests/unit/equipe-droits-g1a-compilation.test.ts` l. 134 : ajouter `'recordings.testMicrophone'` après `'recordings.stopCapture'`
   dans `enregistrements:edit`.
5. `src/core/access/partial-write.ts` : ajouter `'recordings.testMicrophone'` à `MEETING_WRITES` (comme `startCapture`, lecture de la
   coordination : à confirmer) ; `tests/unit/acces-lecture-seule-regle.test.ts` l. 65-76 : ajouter la méthode à la liste, et
   `MEETING_WRITES.size` 40 → **41**. Aujourd'hui l'essai l. 348-355 est rouge (« toute écriture … est classée ») : la méthode n'est
   pas classée ; tant que le passage n'est pas posé, un compte partiel est refusé (règle par défaut).
6. `tests/integration/acces-canaux-reunion.test.ts` (inventaire G1, l. 877-991) : `'recordings.testMicrophone': 'recording',` (près
   de `'recordings.startCapture'`, l. 960).
7. `src/core/access/profiles.ts` : numéros de ligne cités pour `recordings/service.ts`, décalages sur la tête finale (ajouts l. 25-26,
   154-178 et 768-803) : base L → **L** pour L ≤ 24 ; **L + 2** pour 25 ≤ L ≤ 151 ; **L + 27** pour 152 ≤ L ≤ 740 ; **L + 63** pour
   L ≥ 741. Les numéros écrits aujourd'hui dans `profiles.ts` étaient déjà décalés à la base (passage n° 4 de r1-sources) ; valeurs
   exactes sur ma tête, depuis les débuts relevés à la base : `startCapture` 792-846 → **855-909** ; `appendCapture` 848-887 →
   **911-950** ; `pauseCapture` 889-905 → **952-968** ; `resumeCapture` 907-925 → **970-988** ; `stopCapture` 961-1011 →
   **1024-1074** ; `abortCapture` 1013-1020 → **1076-1083**, `endWithoutRecording` 773-785 → **836-848** ; `recoverCapture`
   1023-1071 → **1086-1134** ; `recordConsent` 1139-1180 → **1202-1243**, `endCapturesOf` 1128-1137 → **1191-1200** ; `importAudio`
   1184-1240 → **1247-1303** ; `importTranscript` 1248-1323 → **1311-1386** ; `transcribe` 1385-1558 → **1448-1621** ;
   `correctTranscript` 1702-1745 → **1765-1808** ; `extractActions` 1787-1830 → **1850-1893**. `testMicrophone` : **l. 774-802**
   (état et `endMicrophoneTest` : l. 154-178). Un essai figé (`equipe-droits-s2c-relecture-2b.test.ts`) cite ces textes : recalage
   par la coordination.
8. `src/main/main.ts` (facultatif, limite du rechargement) : à chaque navigation ou perte du rendu de la fenêtre principale
   (`webContents.on('did-start-navigation')` pour la page elle-même, `'render-process-gone'`), appeler une fonction du backend qui
   termine le test du micro en cours (`endMicrophoneTest(backend.microphone)` exposée par `BackendApp`, par exemple
   `backend.endMicrophoneTest()`), pour ne plus dépendre de l'appel `stop` sur `pagehide`. Raison : sans cela, si l'appel n'arrive
   pas, la garde reste armée jusqu'à 30 s après le départ, sans voyant.
9. `media-gate.ts` : aucun changement demandé.

## Phrases du guide pour la coordination

Guide `docs/guide/09-reunions-enregistrements.md`, § « Capturer le micro — simulé seulement », nouveau paragraphe **avant** « Propos
non recueillis » :

> **Tester le micro avant la séance.** Dans l'étape **Source du son**, **Tester le micro** ouvre le micro pour 30 secondes au plus,
> sans accord d'enregistrement : rien n'est enregistré ni gardé, seul le niveau du son est montré. Un voyant « Micro ouvert pour un
> test — rien n'est enregistré » reste affiché ; la barre de niveau dit « Bon », « Faible » ou « Aucun son ». Le test s'arrête seul au
> bout de 30 secondes, ou sur **Arrêter le test** ; le micro est alors libéré. Le test est indisponible pendant une capture, et
> **Démarrer l'enregistrement** est indisponible pendant un test : arrêtez le test d'abord. Si le micro manque ou est refusé par le système, le panneau le
> dit.

## Questions pour le propriétaire

Aucune nouvelle. D-304 a tranché la question du test sans accord.

## Comment r3-avant réutilisera le composant

`import { MicrophoneTest } from '../recordings/MicrophoneTest'` puis `<MicrophoneTest meetingId={id} disabledReason={raison ou null} />`.
La raison d'indisponibilité est calculée par l'appelant (même règle que `TranscriptionPanel.tsx` : projet clôturé, réunion annulée,
capture en cours ou en pause, droit `recordings.testMicrophone`). Le niveau suit `mic-level.ts` (une seule règle). La feuille
`microphone-test.css` est importée par le composant. Si r3-avant place le test dans le bloc « Avant la séance », retirer l'appel de
`TranscriptionPanel.tsx` ou le garder : deux instances ne peuvent pas tester en même temps (le service refuse le second), et l'état
du test est unique pour la fenêtre (`useMicrophoneTestActive()`, R1) : tout bouton qui ouvre le micro pour une capture doit le lire,
avec la phrase `MIC_TEST_BLOCKS_CAPTURE`.

## Relance 1 (moment C, consigne `consignes/r3-micro-relance1.md` sur `820e32f7`, verdict « prête avec corrections »)

**R1 — un seul état du test du micro pour toute la fenêtre.**
- `MicrophoneTest.tsx` : magasin de la fenêtre (`createMicTestStore`, `microphoneTestStore`, abonnement) ; chaque contrôleur y tient
  sa propre entrée : active au départ et pendant le test ; retirée à la fin, à l'échec du départ, à l'échéance et au démontage (le
  bouton n'est jamais laissé grisé). Crochet de lecture `useMicrophoneTestActive()` (`useSyncExternalStore`). Changement de
  `meetingId` : le nettoyage arrête le test et remet la vue au repos (`setView(MIC_TEST_IDLE)`). `onActiveChange` retiré.
- `TranscriptionPanel.tsx` et `MeetingRecordingPanel.tsx` (extension CH-354, bouton seulement) lisent cet état : « Démarrer
  l'enregistrement » indisponible pendant un test, avec la phrase `MIC_TEST_BLOCKS_CAPTURE` (sous le test, et info-bulle du bouton),
  même si l'accord est déjà en vigueur.
- Essais : unit-web (deux contrôleurs sur un même magasin ; démontage pendant un test, échec du service, refus du système,
  échéance → repos ; changement de réunion ; bouton des deux panneaux en rendu statique, magasin actif puis au repos) ; e2e
  (changement de réunion pendant un test : l'autre réunion s'ouvre au repos, micro libéré, aucune phrase de blocage).

**R2 — textes visibles.**
- Refus de repli : phrase fixe « Le micro est indisponible sur ce poste : vérifiez qu'il est branché et autorisé, puis réessayez. »,
  jamais le message du navigateur.
- « le micro est rendu » → « le micro est libéré » (annonces de fin, phrase du guide proposée).
- Barre de niveau en **dBFS, de −60 à 0** (`micLevelPercent`, `mic-level.ts`) : remplissage = (20·log10(RMS) + 60) / 60, borné à
  0-100 et arrondi ; RMS nul ou non fini → 0. Repères : seuil « faible » (0,01) → 33 ; seuil « bon » (0,05) → 57 ; RMS 0,1 → 67 ;
  0,3 → 83. Les seuils d'état (« aucun son », « faible », « bon ») ne changent pas. Essai unitaire de la conversion (bornes, repères,
  croissance).
- Unit-web des textes « Votre compte ne peut pas utiliser le micro pour cette réunion. » et « Réunion annulée : le test du micro est
  indisponible. ».

**R3 — note.** Marques provisoires retirées ; choix n° 8 corrigé (l'arrêt vérifie la réunion) ; passage n° 7 (numéros de ligne de
`profiles.ts`) refait sur la tête finale ; rouges attendus listés par nom ci-dessous ; preuves unit-web ramenées à ce que l'essai
joue ; « ni ligne ni fichier », avec la réserve du dossier vide (vérifiée par une sonde jetable, non commitée) ; limites du
rechargement (passage possible sur `main.ts`, n° 8) et de la fenêtre réduite.

**Rouges attendus sur la tête, par nom d'essai, et passage qui les rend verts.**

| Dossier | Essai | Passage |
|---|---|---|
| unit | `acces-lecture-seule-regle` › « uc08-RO-1 — classement fermé des écritures des réunions › toute écriture meetings.* ou recordings.* visant un projet est classée » | n° 5 (`MEETING_WRITES`, liste et taille 40 → 41) |
| unit | `equipe-droits-g1a-compilation` › « la table de `domains.ts` est exactement l'instantané relu, rangé par place » | n° 4 |
| unit | `equipe-droits-s2b-totaux` › « nombre de capacités par place (tête de S2b) » | n° 1 |
| unit | `equipe-droits-s2c-liste` › « 194 écritures, place par place (…) » | n° 2 |
| unit | `equipe-droits-s2c-liste` › « partage : 108 pour S2c-1 (…), 86 pour S2c-2 (…) » | n° 2 |
| unit | `equipe-droits-s2c-relecture-2b` › « rubrique reunions : 37 écritures, toutes relues avec leur raison, aucune passée en Suppression » | n° 3 |
| intégration | `acces-canaux-reunion` › « relevé G › G1 : chaque méthode des réunions, enregistrements et partages classée ; détail et proposition réduits comme meetings.get » | n° 6 |

**Commandes et résultats sur la tête finale** (code de `d5ac312f`, rejoués après R1 et R2) :
- `npx vitest run tests/integration/` : **1 075 fichiers ; 10 334 verts, 2 attendus en échec, 81 sautés, 1 rouge** (G1 ci-dessus),
  30 min.
- `npx vitest run tests/unit/` : **11 480 verts, 49 sautés, 6 rouges** (les six ci-dessus ; 779 fichiers).
- `npx vitest run tests/unit-web/` : **5 151 verts / 5 151** (511 fichiers).
- Essais neufs : unit **7 / 7**, intégration **6 / 6**, unit-web **22 / 22**, e2e **1 / 1**.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) : `mandat-r3-micro`,
  `recordings-micro`, `c2-transcription` (2), `local-stt`, `audit-audio-interruption` (4), `mandat-r1-sources` (3), `permissions` (3) :
  **15 / 15 verts**.
- `npm run typecheck` : propre. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` (statique) : aucun chevauchement.
- Mutations de la relance (une à la fois, restaurées) : « Démarrer » non grisé par l'état du test → **2 rouges** (unit-web) ;
  magasin non remis au repos au démontage → **2 rouges** (unit-web) ; bas de l'échelle à −100 dBFS → **1 rouge** (unit).
- Incident de méthode, réparé : pendant la première mutation, `git checkout -- MeetingRecordingPanel.tsx` a aussi retiré mes
  changements non commités de R1 dans ce fichier ; reposés à l'identique et rejoués avant le commit R1. Ensuite, les mutations
  n'ont été faites que sur un arbre propre.

**Commits de la relance.**
- `7a28afd71730cd1b52abb6f18983138922276176` — R1
- `d5ac312f70986af7b053044f4d5fb8b646efe5b3` — R2
- `fc7e96d24838c26a14b0876efa8402b865b7eb29` — R3 (note, provisoire)
- la note complète : commit suivant (tête de branche)

## Limites

- **Q12** : aucun poste Windows, aucun micro réel, aucun réglage de confidentialité de Windows joué ; faux micro de Chromium sous
  Linux (bips : niveau « Faible » observé) ; seuils à qualifier.
- **Rechargement de la page au milieu d'un test** : le micro est libéré par un appel `stop` sur `pagehide`, non garanti ; s'il
  n'arrive pas, la garde reste armée jusqu'à 30 secondes après le départ (D-304 tenue), sans voyant pendant ce reste, et un nouveau
  test est refusé (« encore N secondes »). L'e2e l'a vu libéré à chaque passage. Passage possible sur `src/main/main.ts` (n° 8).
- **Fenêtre réduite ou cachée** : Chromium ralentit les minuteries (environ une par seconde) ; l'écran peut fermer le flux jusqu'à
  ~1 seconde après l'échéance. La garde, elle, refuse toute nouvelle demande dès 30 secondes.
- **Unit-web sans DOM** (aucune bibliothèque de rendu DOM dans le dépôt, aucune ajoutée) : les effets React (focus, abonnement,
  remise au repos au changement de réunion) sont joués par l'e2e ; l'unit-web joue le contrôleur, le magasin et le rendu statique.
- La garde ne coupe pas un flux déjà ouvert : c'est l'écran qui arrête les pistes à 30 secondes (et à l'arrêt, au démontage, au
  rechargement). Un flux obtenu par un code hostile de l'interface pendant un test resterait ouvert ; le risque est le même pour
  une capture (garde inchangée).
- L'échéance du test est sur l'horloge du système (comme la garde), pas sur l'horloge injectable de l'application.
- Rien sur le bloc « Avant la séance » (r3-avant), le son du poste (RD-0e), la transcription partielle (RD-4g).
