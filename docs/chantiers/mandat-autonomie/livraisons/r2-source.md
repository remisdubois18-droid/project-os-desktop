# Livraison r2-source — source exacte d'une proposition ; transcription et brouillon proposés en un clic à la clôture (mandat D-288, vague 7 bis, CH-357)

- Branche `claude/mandat-r2-source`, base `559b783e3b3aa834a51d6d6fb51511cebd5e0da3` (consigne `consignes/r2-source.md`, cadrage
  `cadrage/v7-reunions.md` § 2 RD-3c et RD-3a, § 3.4, § 3.6 ; note `livraisons/r2-seance.md`). Une tranche = une conversation (D-292).
  Historique complet récupéré (`git fetch --unshallow`, `990da057` présent) : la garde UI-SOMBRE a été jouée.
- Décisions respectées : **D-300** (un clic, rien sans geste, avancement dans « Compte rendu », jamais d'office ; un service en ligne
  reste soumis à l'aperçu et à l'accord, R-31 inchangée) ; **D-288 point 3** (instant, passage, version de la pièce) ; **D-289 Q4**
  (poste seul).
- Données fictives dans tous les essais (Claire, Marie Martin, Paul Durand ; « COPIL-v2.pdf » fabriqué).
- **Statut : livré sur la branche, non intégré** (relance 1 appliquée, voir la section « Relance 1 »). Le passage 1 est posé par la
  coordination et fusionné (`fb7fb17d8`) : RD-3c et RD-3a sont prouvés sur la branche, e2e 3/3. « Terminé » attend l'intégration et la
  vérification sur le produit assemblé.
- Statut de la première livraison (`bac1285a9`) : partiel, RD-3a attendait le passage 1 (texte d'origine gardé ci-dessous).

## Ce que le chef de projet peut faire

Claire ouvre l'onglet « Propositions » : chaque proposition faite pendant la séance dit quand et où elle a été faite (« proposée à
10:21, à 00:07:12 de l'enregistrement, point « Budget », pendant « COPIL-v2.pdf », diapositive 4 (empreinte …) ») et **Lire le
passage** ouvre le texte parlé à cet endroit. Après la clôture d'une réunion enregistrée, un seul clic **Transcrire et préparer le
brouillon** transcrit sur ce poste et régénère le brouillon avec le texte parlé, en gardant ses corrections ; l'avancement se suit
dans « Compte rendu » (passage 1, posé par la coordination et fusionné à la relance 1).

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| **RD-3c** (instant, passage, pièce, diapositive, version ; instant jamais inventé) ; UC-34 | unit `mandat-r2-source` (19 : instant pendant la capture, pause retirée, avant la capture, dans une pause, interruption sans heure, intervalle resté ouvert, après la fin, capture sans relevé, aucune capture, plusieurs captures ; passage ± 15 s, aucun passage, texte sans repère de temps ; citation sur deux passages, mots entiers, citation répétée, absente ou vide ; pièce à une heure, version gardée prioritaire, pièce à un instant pauses retirées, après fermeture, capture sans relevé) ; unit-web (phrase complète, avant la capture, pause dite par `gapSentence`, texte non transcrit, aucun passage à l'instant, réunion ni enregistrée ni projetée, pièce lue au journal, autre jour : date dite, citation de l'assistant retrouvée ou non, demande « Lire le passage », citations sous la transcription) ; intégration (lectures existantes réelles : instant 4 000 ms, pause, pièce B-4 et journal, passage) ; **e2e (a)** vert sur la branche |
| **RD-3a** (D-300 : un clic, suivi, interrompue « Relancer ») ; UC-31, UC-32 | unit-web (chaque état du bloc : à faire, en cours n %, brouillon en préparation, terminé, interrompu (transcription ; brouillon ; transcription faite depuis), échec « Réessayer », annulé, corrections non enregistrées, conflit, texte déjà là, service en ligne seul, fournisseur absent, aucun moteur, son supprimé, lecture seule ; marque relue au retour ; chaîne : transcription, choix, régénération avec la révision lue, choix IA gardé, rien sans corrections enregistrées, annulation, échec, fournisseur absent, conflit) ; intégration (clôture : aucune transcription, aucun envoi, choix inchangé ; écritures du clic : correction gardée, texte parlé repris ; choix posé pour la réunion seulement) ; **e2e (b) et (c)** verts avec le passage 1, rouges sans lui |
| Projet clôturé ; accès limité | intégration : lectures permises, `setMinutesMode` et `generateMinutes` refusés (message commun) ; bloc et ligne de source en lecture seule (`editable.content`) ; toutes les lectures par `callIfAllowed` (sans droit : rien n'est dit). Espace d'équipe : bloc non montré (choix 6), V1 sans comptes (D-291 Q25) : pas d'e2e d'équipe simulée dans cette tranche |

**Non couvert** : diapositive d'une citation sous la transcription de la rubrique « Enregistrements » (dite seulement dans l'onglet
Propositions, voir limites) ; version citée d'une citation (non gardée par le service, voir passage 2).

## Changements visibles (justifiés, testés)

- Onglet **Propositions** : ligne « Source : … » sous chaque proposition (en attente et examinées) dès que la réunion a une capture ou
  qu'une pièce a été projetée ; **Lire le passage** quand le texte retenu a un passage à l'instant ; sinon « Texte de cet
  enregistrement non disponible ici : transcrivez-le, ou retenez-le dans « Compte rendu ». » ou « Aucun passage du texte autour de cet
  instant. ». Le bloc « Version présentée » (B-4) est inchangé.
- **Texte parlé** : ouvert depuis « Lire le passage », il va à la page du passage, le marque (fond `--info-soft`) et y pose le focus.
- Citations sous la transcription : « — 00:12:30–00:12:41 » et **Lire le passage** (texte des passages montré sous la citation), ou
  « passage non retrouvé dans cette version (n) ».
- Onglet **Compte rendu**, réunion tenue et enregistrée : bloc « Préparer le compte rendu » (Enregistrement, Transcription, Repères,
  Brouillon). Sous l'en-tête de la réunion (hors onglet « Compte rendu ») : bandeau « Réunion enregistrée. … » avec le bouton, qui
  ouvre « Compte rendu » et y pose le focus.
- Le clic peut **changer le choix de la réunion** « Mes notes » (ou aucun choix) en « Le texte parlé » : dit avant le clic dans la phrase
  du bloc (choix 2). Les réunions non clôturées, non enregistrées, ou sans clic : aucun changement.

## Contrat et migration

**Aucun contrat, aucune migration, aucun droit.** Lectures : `meetings.get`, `meetings.minutesSource` (avec `session`),
`recordings.captures`, `recordings.meeting`, `recordings.transcript`, `recordings.transcriptionProgress`, `providers.localEngine`,
`providers.list`. Écritures existantes, après le clic seulement : transcription du poste (`transcribeOnPoste` du module recordings,
par le passage 1), `recordings.cancelTranscription`, `meetings.setMinutesMode`, `meetings.generateMinutes`. Aucune ligne pour
`docs/CONTRACTS.md` § 8. Le type `FeatureModule.meetingTranscriber` du passage 1 est un type d'interface (`src/renderer/features/types.ts`),
pas un contrat de l'API.

## Fichiers modifiés

Code : `src/core/meetings/proposal-source.ts` (neuf, pur) ; `src/renderer/features/meetings/ReviewPanel.tsx` ;
`MeetingView.tsx` (lien « Lire le passage », bloc de clôture) ; `SpokenText.tsx` (ouvrir au passage) ; `MinutesProcessing.tsx` (neuf) ;
`minutes-processing.css` (neuve, seulement des variables de thème) ; `MinutesPanel.tsx` (fonction `MinutesPanel` : une ligne d'insertion
et un import) ; `src/renderer/features/recordings/TranscriptExcerpts.tsx`.
Essais neufs : `tests/unit/mandat-r2-source.test.ts`, `tests/unit-web/mandat-r2-source-ecrans.test.ts`,
`tests/integration/mandat-r2-source.test.ts`, `tests/e2e/mandat-r2-source.spec.ts` et son moteur factice
`tests/helpers/mandat-r2-source-stt-stub.cjs` (protocole du moteur factice de r2-seance, plus une attente par le fichier nommé dans
`POS_STUB_R2_SOURCE_HOLD`, aiguillage `POS_STUB_*` existant, lu par le moteur factice seul ; nom d'après la tranche — extension
d'attribution à confirmer, comme r2-seance).
Aucun guide modifié (guide 09 : r3-avant ; phrases ci-dessous).

## Commandes exécutées et résultats (Linux, historique complet)

- **Rouges d'abord**, sur la base `559b783e` (arbre jetable `git worktree`, seuls les fichiers d'essai neufs) : unit, unit-web,
  intégration : module absent (3 fichiers rouges) ; **e2e 3 rouges sur 3** (base construite à part).
- Essais neufs, tête de branche : unit **19 / 19**, unit-web **25 / 25**, intégration **4 / 4**.
- e2e `mandat-r2-source` : **sans le passage 1 : 1 vert ((a)), 2 rouges attendus ((b), (c) : bouton absent)** ; **avec le passage 1
  appliqué** (puis retiré, `git checkout --`) : **3 / 3**.
- e2e voisins (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`), branche sans passage :
  `mandat-r2-seance`, `mandat-r1-regen`, `mandat-r1-sources`, `c1-compte-rendu-choix`, `scr-seance-compte-rendu`, `proposals`,
  `fin-b2-transcription-locale`, `mandat-b4-dossier-seance`, `w3-3-reunion-assistee` : **17 / 17** (avec `mandat-r2-source` : 17 verts,
  2 rouges attendus (b) et (c)).
  Après les reprises de relecture, branche sans passage : `mandat-r2-source`, `proposals`, `c1-compte-rendu-choix`, `mandat-r2-seance`,
  `mandat-b4-dossier-seance`, `mandat-r1-regen` : **10 verts, 2 rouges attendus** ((b), (c)) ; avec le passage 1 : `mandat-r2-source`
  **3 / 3**.
- Vitest voisins : unit (`c1-*`, `mandat-r1-*`, `mandat-r2-*`, `meetings*`, `minutes*`, `migrations-frozen`) et unit-web (`c1-*`,
  `mandat-r1-*`, `mandat-r2-*`, `mandat-b1-*`, `mandat-b4-*`, `meetings*`, `minutes*`, `recordings-excerpts`, `ui-sombre-clair-identique`) :
  33 fichiers, **913 verts, 1 sauté** ; intégration (`c1-*`, `meetings*`, `mandat-r1-*`, `mandat-r2-*`, `mandat-b4-*`, `recordings-*`) :
  18 fichiers, **194 / 194**.
  Un premier passage avait 5 rouges (`minutes-motif`, `mandat-r1-regen-ecrans`) : **défaut de la tranche**, `useSyncExternalStore` sans
  instantané de rendu statique ; corrigé, rejoué vert.
- `npm run typecheck` : propre. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` (statique) : aucun chevauchement.

## Mutations (une à la fois, fichier restauré)

| Mutation | Effet |
|---|---|
| M1 heure inventée : avant la capture → 0:00 | rouge (2) |
| M1b heure inventée : dans une pause → instant de la reprise | rouge (2) |
| M2 brouillon régénéré sans clic : chaîne lancée à l'affichage du bloc de clôture | e2e (b) rouge (avec le passage 1) |
| M3 correction perdue : régénération malgré des corrections non enregistrées | rouge (1) |
| M4 pièce de l'instant mal choisie : la première au lieu de la dernière | rouge (2) |
| M5 brouillon sans le texte parlé : choix « Le texte parlé » non pris | rouge (1) |
| M6 pièce d'une capture sans relevé (garde retirée) | rouge (1) |
| M7 citation sans limite de mot | rouge (1) |

## Commits

- `edc46aed001318b691d256b088d0514a1c97db4d` — étape RD-3c (règle pure, Propositions, texte parlé, citations ; unit, intégration)
- `3fbd3d7bf128c626fd92827bc650e8b0937012fb` — étape RD-3a (bloc de suivi, bloc de clôture ; unit-web, e2e, moteur factice)
- `8a4ce975f53932bb2cc7854f4410c3073f21d845` — reprises de la relecture indépendante ; note
- la note complétée de ses hashes (commit suivant, tête de branche)

## Relecture indépendante (agent en lecture seule, code et consigne, sans mes conclusions)

Retenus et corrigés : (3) pièce « inventée » pour une capture sans relevé → rien n'est dit (essai, M6) ; (4) « interrompue » restait
après une transcription faite depuis par le panneau → seule la préparation du brouillon reste (essai) ; (6) « version citée » affirmée
sans donnée → « version retenue » / « cette version », et passage 2 ; (7) heure sans date pour une proposition d'un autre jour → date
dite (essai) ; (8) focus perdu → focus sur le titre du bloc (arrivée par le bandeau, et clic dans le bloc) ; `role="status"` retiré du
bandeau ; (9) bloc montré avant la lecture de la source → attend la source ; (10) mauvais enregistrement visé → un son à transcrire n'est
visé que s'il est plus récent que l'enregistrement retenu ; (11) demande « Lire le passage » consommée au rendu (StrictMode) → lue au
rendu, oubliée au montage ; (12) recherche sans limite de mot, première occurrence → mots entiers, citation répétée non placée (essais,
M7).
Non retenus, écrits ici : (1) et (2) bloquants de livraison — passage 1 ci-dessous, et cette note ; (5) choix « Le texte parlé » écrit pour
la réunion → choix 2, à confirmer ; (13) essais : l'intégration exerce le service, la chaîne `runClosure` est exercée en unit-web
avec des appels réels du client et par l'e2e (b) ; le conteneur est prouvé par l'e2e ; (14) disponibilité du moteur recalculée : la règle
`engineView` est dans le module recordings ; le passage 1 pourrait exposer aussi l'état (« installé ») — à décider par la coordination.

## Choix de la session, à confirmer

Liste finale (onze choix, numérotés ci-dessous). **À confirmer par la coordination : 1, 2 et 10** ; les autres sont des choix de mise en
œuvre écrits pour mémoire, qu'une relecture peut aussi reprendre.

1. **Fenêtre du passage** : ± 15 s autour de l'instant (point ouvert du cadrage).
2. **Le clic prend « Le texte parlé » pour cette réunion** quand le choix était « Mes notes » ou absent (jamais comme choix par défaut ;
   un choix IA est gardé) : sans cela, « préparer le brouillon » régénérerait le même brouillon tiré des notes. Dit avant le clic. Lecture
   possible de D-300 (« aucun réglage gardé par réunion ») : il s'agit du choix existant de C1, pas d'un réglage « transcrire à la
   clôture » ; à trancher par la coordination.
3. **Marque d'une chaîne en cours** dans le stockage local du poste (`project-os.meetings.cloture.<réunion>` : enregistrement, étape,
   heure), comme la mémoire de reprise de la console (B-1) ; jamais dans l'espace ; effacée à la fin (fait, annulé, échec, conflit,
   corrections non enregistrées). Relue au retour : « interrompue », jamais relancée seule.
4. **Seul le moteur du poste** est lancé par le clic ; un service en ligne seul : phrase qui renvoie au panneau « Transcription »
   (aperçu, case) ; rien n'est appelé.
5. **Corrections non enregistrées** dans l'écran du brouillon (copie de secours locale) : rien n'est régénéré, « Relancer » après les
   avoir enregistrées ; **conflit** de la régénération : « à trancher » par « Régénérer à partir de la réunion » (r1-regen), aucune
   réponse à la place de la personne.
6. **Espace d'équipe** : bloc non montré (le texte parlé reste sur le poste) ; la ligne de source s'appuie sur les lectures permises.
7. **Heure** : « proposée à HH:MM » le jour d'une capture, sinon la date et l'heure.
8. **Citation** : cherchée dans la version retenue du texte, mots entiers ; présente plusieurs fois : non placée.
9. **Instant** : capture conservée qui a commencé en dernier avant l'heure ; heure après la fin de cette capture : « après la fin de
   l'enregistrement (instant inconnu) ».
10. **Enregistrement retenu différent de celui transcrit** (relance 1, R3, lecture prudente de la coordination) : le choix « texte
    parlé » déjà posé avec un enregistrement Y n'est pas changé quand la chaîne transcrit X ; c'est dit à la fin (« Brouillon préparé avec
    « Y », l'enregistrement retenu ; « X » est transcrit : changez l'enregistrement retenu dans « Compte rendu » si besoin. »).
11. **Brouillon ancien sans base de régénération** (relance 1, R1 ; relance 2, R1 et R2) : jamais régénéré par la chaîne, et rien n'est
    écrit, pas même le choix (garde avant tout changement) ; renvoi à « Régénérer à partir de la réunion » (confirmation). L'état se relit
    du brouillon : il disparaît dès que le brouillon a une base.

## Passages demandés à la coordination

1. **Fournisseur du moteur du poste pour le bloc de clôture (indispensable à RD-3a).** — **Posé par la coordination** (`fb7fb17d8`,
   `meetingTranscriber()` du registre) ; repris à la relance 1 (R0) : `meetings/MinutesProcessing.tsx` lit le fournisseur par
   `meetingTranscriber()` du registre, sans importer « recordings » (un module d'interface n'en importe pas un autre). Raison :
   réutiliser `transcribeOnPoste` et `decodeAudioToWav` (CH-12), jamais une seconde copie. Diff demandé à la première livraison (pour
   mémoire ; la coordination l'a posé sous une forme proche) :

   `src/renderer/features/types.ts` — dans `FeatureModule`, après `documentGenerator?: DocumentGenerator;` :
   ```ts
     /** Mandat D-288, r2-source (RD-3a, D-300) : transcription par le moteur du poste pour le bloc de clôture de la réunion (un seul module). */
     meetingTranscriber?: MeetingTranscriber;
   }

   /**
    * Mandat D-288, r2-source (RD-3a, D-300) : transcription par le moteur du poste, fournie par le module « recordings » au bloc
    * « Préparer le compte rendu » du module « meetings » (un module d'interface n'en importe pas un autre). Même chaîne que le
    * bouton « Transcrire » (`transcribeOnPoste`) : moteur prêt ou préparé, son préparé par l'écran, aperçu, accord du seul moteur
    * du poste. Jamais un service en ligne.
    */
   export interface MeetingTranscriber {
     transcribeOnPoste(p: { recordingId: string; language: string | null; isCancelled: () => boolean; onStage: (stage: 'engine' | 'sound' | 'running') => void }): Promise<{ kind: 'done' } | { kind: 'cancelled' }>;
     failureOf(e: unknown): { message: string; advice: string };
   }
   ```
   `src/renderer/features/recordings/index.tsx` — imports `call` (`../../api/client`), `decodeAudioToWav` (`./decodeAudio`),
   `failureOf`, `transcribeOnPoste`, `type CallFn` (`./transcription-model`) ; dans `recordingsFeature`, après `meetingPanels` :
   ```ts
     // Mandat D-288, r2-source (RD-3a, D-300) : la même chaîne que « Transcrire », pour le bloc de clôture de la réunion.
     meetingTranscriber: {
       transcribeOnPoste: async (p) => {
         const engine = await call('providers.localEngine');
         const r = await transcribeOnPoste(
           { call: call as unknown as CallFn, decode: decodeAudioToWav, isCancelled: p.isCancelled, setStage: p.onStage, onDuration: () => undefined },
           { recordingId: p.recordingId, language: p.language, engine },
         );
         return { kind: r.kind };
       },
       failureOf: (e) => {
         const f = failureOf(e);
         return { message: f.message, advice: f.advice };
       },
     },
   ```
   Posé : lu par `meetingTranscriber()` du registre (relance 1, R0) ; e2e (b) et (c) verts sur la branche.
2. **Version citée d'une citation (non bloquant).** `recording_excerpts` ne garde pas la version du texte sur laquelle l'extraction a été
   faite (`recordings.transcript` rend les citations par extraction de la version lue). La phrase dit « version retenue » ; dire la version
   citée demanderait une lecture du service (module recordings, AP-FINALISATION). Rien n'est changé.
3. **Extension d'attribution** : `tests/helpers/mandat-r2-source-stt-stub.cjs` (moteur factice de l'e2e), comme pour r2-seance.
4. **Une seule règle « texte avec repères de temps » (relance 2, R3).** `src/backend/modules/meetings/service.ts` (`spokenState`, l. 1586) :
   remplacer `hasTimings: t.segments.some((x) => x.endMs > x.startMs)` par `hasTimings: textHasTimings(t.segments)`, avec
   `import { textHasTimings } from '../../../core/meetings/proposal-source';` (module pur tenu par r2-source, même règle). Raison :
   CH-12 ; l'écran lit déjà `hasTimings` du service (`ReviewPanel`, `SpokenText`) et `textHasTimings` là où le service ne le donne pas
   (`TranscriptExcerpts`). Fichier non attribué (zone r3-avant pendant la vague 7 bis) : non modifié.

## Phrases du guide pour la coordination

Guide `docs/guide/09-reunions-enregistrements.md` (responsable : r3-avant ; à poser par la coordination) :
- § « Examiner les propositions », nouveau paragraphe : « **Source d'une proposition.** Sous chaque proposition, Project OS dit quand et
  où elle a été faite : l'heure, l'instant dans l'enregistrement, le point, et la pièce projetée avec sa diapositive et son empreinte.
  Un instant qu'il ne peut pas connaître est dit tel quel : avant le début de l'enregistrement, pendant une pause, après une
  interruption. **Lire le passage** ouvre le texte parlé, dans « Compte rendu », au passage autour de cet instant. Pour une action
  extraite par l'assistant, la citation est cherchée dans le texte retenu ; sinon « passage non retrouvé ». »
- § « Choisir comment préparer le compte rendu », nouveau paragraphe avant « Où commence chaque point ? » (**remplacé à la relance 1**,
  R8, puis relance 2, R5) : « **Après la clôture.** Quand une réunion enregistrée est clôturée, Project OS propose **Transcrire et préparer le brouillon**.
  Rien n'est lancé sans ce clic. Enregistrez d'abord vos corrections en cours. Le clic transcrit le son sur ce poste puis régénère le
  brouillon en gardant vos corrections enregistrées ; si votre choix était « Mes notes », ou si vous n'aviez encore rien choisi, il
  prend « Le texte parlé » pour cette réunion ; un choix « texte parlé » ou IA est gardé. Un brouillon ancien n'est jamais remplacé par
  ce bouton, et rien n'est alors changé, pas même votre choix : utilisez « Régénérer à partir de la réunion », qui vous demande
  confirmation. Le bloc « Préparer le compte rendu » dit où en est chaque étape, et si le brouillon a été
  préparé avec le texte parlé. Si l'application est fermée pendant la transcription, le bloc dit « interrompue » au retour : cliquez sur
  **Relancer**. Un service en ligne n'est jamais appelé par ce bouton : il passe par l'aperçu et votre accord, dans le panneau
  « Transcription ». »

## Questions pour le propriétaire

Aucune nouvelle question. Le choix 2 (le clic prend « Le texte parlé » pour la réunion) relève de la lecture de D-300 par la
coordination.

## Relance 1 (moment C, consigne `consignes/r2-source-relance1.md` sur `fb7fb17d8`, verdict « prête avec corrections »)

Fusion de `origin/claude/mandat-autonomie-cp` (tête `fb7fb17d8b7b355986af1b4b10d71a68abe39797`, porte le passage 1) : `53a0f75f654f5e487562251f5d174ef8f3beed45`
(fusion, sans conflit, aucune réécriture).

| Point | Fait | Preuve |
|---|---|---|
| R0 passage 1 | `closureTranscriber()` lit `meetingTranscriber()` du registre (plus `FEATURES`) ; le texte de repli ne se voit qu'en l'absence de fournisseur | e2e (b) et (c) **verts sur la branche** |
| R1 brouillon ancien | après `meetings.get`, brouillon sans `regenerationBase` : rien n'est régénéré, état « Brouillon ancien : utilisez « Régénérer à partir de la réunion » ci-dessous, qui vous demandera confirmation. » | unit-web ; mutation M8 rouge |
| R2 textes | `startNote(changesChoice)` : le choix n'est dit que s'il change ; « Rien n'est lancé sans ce clic. » ; « Enregistrez d'abord vos corrections en cours. » ; fin lue du brouillon relu (« régénéré à HH:MM, avec / sans texte parlé ») ; « terminé » ne vaut que pour le brouillon produit (heure égale, données non changées) | unit-web (IA gardé, texte non repris, brouillon régénéré ensuite, données changées) ; e2e (b), (c) |
| R3 retenu différent | choix déjà « texte parlé » avec Y, chaîne sur X : retenu inchangé, phrase de fin (choix 10, à confirmer) | unit-web |
| R4 annulation tardive | redemandée dans le suivi dès qu'il apparaît (comme `TranscribeStep`) ; après `transcribeOnPoste`, chaîne arrêtée si l'annulation a été demandée ; texte gardé par le moteur : « Préparer le brouillon avec le texte parlé » proposé, jamais lancé seul | unit-web (transcripteur factice qui rend `done` après annulation : aucun `generateMinutes`) ; mutation M9 rouge |
| R5 citation sans repère de temps | `rangeHasTiming` (noyau) : « citation retrouvée (texte sans repère de temps, version retenue n) », ni instant ni pièce ; sous la transcription « — texte sans repère de temps » | unit, unit-web ; mutation M10 rouge |
| R6 focus | demande de focus gardée jusqu'à l'affichage du titre ; e2e (c) lancé par le bouton du bandeau, focus sur « Préparer le compte rendu » vérifié | e2e (c) |
| R7 garde des onglets | étape « Propositions » de la réunion ouverte au clavier depuis « Compte rendu » (← puis Entrée), sélection vérifiée par `selected: true` ; aucune exception ajoutée à la garde | `tests/unit/onglets-projet-garde.test.ts` vert |
| R8 note et guide | relecture n° 8 corrigée par R6 ; seconde phrase du guide 09 remplacée ; choix 10 et 11 ajoutés à la liste (voir « Choix de la session ») | cette note |

Commandes de la relance (Linux, historique complet, tête après les commits R0 à R7) :
- `npx vitest run tests/unit/` : **784 fichiers verts, 2 sautés ; 11 587 essais verts, 49 sautés** (garde des onglets comprise).
- unit-web voisins et `mandat-r2-source-ecrans` : 15 fichiers, **546 / 546** ; intégration voisine et `mandat-r2-source` : 18 fichiers,
  **194 / 194**.
- e2e `mandat-r2-source` et les neuf voisins du § 5 (branche seule, passage 1 fusionné) : **19 / 19**.
- `npm run typecheck` propre ; `npm run lint:boundaries` conformes ; `npm run lint:overlaps` : aucun chevauchement.

Mutations de la relance (une à la fois, restaurées) : M8 brouillon ancien régénéré (garde R1 retirée) : rouge (1) ; M9 annulation tardive
perdue : rouge (1) ; M10 citation sans repère avec instant : rouge (2).

Commits de la relance :
- `0d87fe7001d99dc1244a7e79d056eb8219c0c0b2` — r2-source relance 1, R0 : transcripteur lu par meetingTranscriber() du registre (passage 1 posé)
- `e3cc8baa68ae242dea666a3bfe550cea38b503fa` — r2-source relance 1, R1 : brouillon ancien sans base jamais remplacé par la chaîne
- `76414d8b0b7550bfb5f81e5e3e28847ccdbb95fd` — r2-source relance 1, R2 : textes justes (choix dit s'il change, fin lue du brouillon relu, « terminé » ne masque plus un changement)
- `f8add2f538d90e52dad8038618ba8f9099612b3d` — r2-source relance 1, R3 : enregistrement retenu différent de celui transcrit, dit sans changer le retenu
- `ed35d6a99c9daf7e27f822fed59ef141ffa7364e` — r2-source relance 1, R4 : annulation tardive redemandée au suivi et chaîne arrêtée
- `610d2e70ac714d92cc9bbad6cbb8faeabbd2233d` — r2-source relance 1, R5 : citation d'un texte sans repère de temps, sans instant ni pièce
- `2d218379fc2bf8aa92a57fa10e5a25b46735a166` — r2-source relance 1, R6 : focus du bandeau gardé jusqu'à l'affichage du bloc ; e2e (c) lancé par le bandeau, focus vérifié
- `0642453c5aa22e825ca2aedcff23272c0117eadb` — r2-source relance 1, R7 : étape « Propositions » de la réunion ouverte au clavier (garde des onglets)
- la note complétée (commit suivant, tête de branche)

## Relance 2 (consigne `consignes/r2-source-relance2.md` sur `01cc7b384`, verdict « conforme avec réserves »)

Aucune fusion. Extension d'attribution (CH-357) : `tests/unit/onglets-projet-garde.test.ts`, une entrée d'`EXCEPTIONS`.

| Point | Fait | Preuve |
|---|---|---|
| R1 garde avant tout changement | la garde du brouillon ancien passe avant `setMinutesMode` : brouillon ancien, choix « Mes notes », clic → rien n'est écrit (ni choix, ni brouillon) ; la révision est relue après le changement de choix | unit-web (appels : `minutesSource`, `get` seulement) ; mutation M11 rouge (2) |
| R2 état relu | « brouillon ancien » se relit du brouillon (`regenerationBase`), même sans chaîne en mémoire ; disparaît après « Régénérer à partir de la réunion » ; texte de l'étape sans redite (« Brouillon : ancien, sans base de régénération : … ») ; aucun geste « Préparer le brouillon » proposé sur un brouillon ancien | unit-web |
| R3 une seule règle | `rangeHasTiming` retiré ; l'écran lit `hasTimings` du service (enregistrement retenu) dans `ReviewPanel`, et `textHasTimings` (noyau, même règle) sous la transcription et dans `passageAround` ; passage 4 pour que le service lise la même fonction | unit et unit-web (passage de durée nulle d'un texte horodaté : instant dit) ; mutation M12 rouge (2) |
| R4 onglet de la réunion | clic direct sur l'étape « Propositions » de la barre de la réunion ; entrée d'`EXCEPTIONS` (`motif: 'Propositions'`, `nombre: 1`) | `onglets-projet-garde` 9 / 9 ; e2e (a) |
| R5 note et guide | lecture par `FEATURES` retirée de la note (l. 21, 158, 198) ; liste finale des choix numérotée, à confirmer : 1, 2, 10 ; phrase « Après la clôture… » : cas « aucun choix », brouillon ancien (rien n'est changé) | cette note |

Commandes de la relance 2 (tête avant la note) :
- e2e `mandat-r2-source` : **3 / 3** ; e2e voisins du § 5 (`mandat-r2-seance`, `mandat-r1-regen`, `mandat-r1-sources`,
  `c1-compte-rendu-choix`, `scr-seance-compte-rendu`, `proposals`, `fin-b2-transcription-locale`, `mandat-b4-dossier-seance`,
  `w3-3-reunion-assistee`) : **16 / 16**.
- unit voisins, `mandat-r2-source` et `onglets-projet-garde` : 19 fichiers, **381 verts, 1 sauté** ; unit-web voisins : 15 fichiers,
  **547 / 547** ; intégration voisine : 18 fichiers, **194 / 194**.
- `npm run typecheck` propre ; `npm run lint:boundaries` conformes ; `npm run lint:overlaps` : aucun chevauchement.

Mutations de la relance 2 : M11 choix changé avant la garde du brouillon ancien : rouge (2) ; M12 règle des repères de temps divergente
(passage de durée nulle) : rouge (2).

Commits de la relance 2 :
- `58731795349872b1802f6e8c1877666c0878f665` — r2-source relance 2, R1 : garde du brouillon ancien avant tout changement de choix
- `9cbd90626260b7fbd488e469f738093ca76974fd` — r2-source relance 2, R2 : « brouillon ancien » relu du brouillon, texte de l'étape sans redite
- `fc18abc576cff0c00d3ccec81bc583887d3790b9` — r2-source relance 2, R3 : une seule règle « texte avec repères de temps » (hasTimings du service ; textHasTimings du noyau)
- `7c59e2d7119567a6f41ef19e49619721c66117ac` — r2-source relance 2, R4 : clic direct sur l'étape « Propositions » de la réunion ; entrée d'EXCEPTIONS de la garde des onglets (extension CH-357)
- la note complétée (commit suivant, tête de branche)

## Limites

- **Q12** : aucun poste Windows, aucun fichier Office réel, aucun vrai micro, aucun moteur réel ; faux micro Chromium, moteur factice,
  Linux sous Xvfb. Recette réelle : « à qualifier ».
- RD-3a dépendait du passage 1 : posé et fusionné à la relance 1 ; sans fournisseur, le bloc renvoie au panneau « Transcription ».
- **La chaîne vit dans l'écran** (le son est préparé par l'écran) : application fermée → « interrompue » au retour, à relancer ; une
  clôture faite ailleurs (fiche, autre écran) ne lance rien et le bloc est montré au retour dans la réunion ; un autre poste ne voit pas
  la marque (propre au poste).
- La diapositive d'une citation n'est dite que dans l'onglet Propositions, et seulement pour la transcription retenue (le journal de séance
  n'est rendu que pour la capture retenue, `entriesForCapture`).
- Instant d'une proposition faite pendant une capture autre que celle retenue : instant dit, **Lire le passage** absent (« texte non
  disponible ici »).
- Pas d'e2e d'espace d'équipe simulé : bloc non montré en équipe (choix 6), lectures par `callIfAllowed`.
- Heures dites selon le fuseau du poste (`localClock`) ; les essais calculent l'attendu avec la même fonction.
