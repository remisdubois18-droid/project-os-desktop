# Relance 1 de la tranche r2-source (moment C, CH-357)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-r2-source` (tête `bac1285a9`).
Verdict : **prête avec corrections**, aucun point bloquant. RD-3c et D-300 sont conformes (rien sans clic, moteur du poste seul,
R-31 inchangée, « interrompue, Relancer » au retour) ; CH-12 et UI-SOMBRE respectés.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/r2-source.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis tout le § 5 de ta consigne (e2e (b) et (c) compris), et tout `tests/unit/` (la garde des onglets est
rouge, voir R7).

## R0. Passage 1 posé par la coordination

Le contrat d'interface porte désormais `FeatureModule.meetingTranscriber` et l'interface `MeetingTranscriber`
(`src/renderer/features/types.ts`), la lecture `meetingTranscriber()` (`src/renderer/features/registry.ts`) et le fournisseur du module
« recordings » (`src/renderer/features/recordings/index.tsx`, forme courte : `transcribeOnPoste` et `failureOf` repris tels quels).
**À faire** : `MinutesProcessing.tsx` lit le transcripteur par `meetingTranscriber()` du registre (plus `FEATURES` directement) ; le
texte de repli ne se voit plus qu'en l'absence de fournisseur. e2e (b) et (c) verts sur ta branche après la fusion.

## R1. Brouillon ancien sans base : jamais de corrections remplacées en silence

`runClosure` régénère sans regarder `regenerationBase` (`MinutesProcessing.tsx:192-194`) ; le service remplace tout pour un brouillon
sans base (`meetings/service.ts:1723-1724`). Après `meetings.get`, si `fresh.minutesDraft && fresh.minutesDraft.regenerationBase !==
true`, ne régénère pas : état propre (« Brouillon ancien : utilisez « Régénérer à partir de la réunion » ci-dessous, qui vous demandera
confirmation. »). Essai unit-web et mutation.

## R2. Textes justes en mode IA et sans texte parlé

`START_NOTE` dit « le choix « Le texte parlé » est pris » alors que le choix IA est gardé (l. 189, 217-218) ; la fin dit « régénéré avec
le texte parlé » même quand il n'y entre pas (l. 279 ; `src/core/meetings/minutes.ts:56`). Le texte de fin vient du brouillon relu
(`draftBase.spokenIncluded`) ; `START_NOTE` ne parle du choix que s'il change. « Rien ne part sans ce clic » → « Rien n'est lancé sans
ce clic. » L'état « terminé » ne masque plus un changement fait ensuite. Essais unit-web.

## R3. Enregistrement retenu différent de celui transcrit

Si le choix est déjà « transcription » avec un enregistrement Y et que la chaîne transcrit X (l. 189, 356 ; `meetings/service.ts:1432`),
**dis-le** à la fin, sans changer le retenu : « Brouillon préparé avec « Y », l'enregistrement retenu ; « X » est transcrit : changez
l'enregistrement retenu dans « Compte rendu » si besoin. » (lecture prudente de la coordination, à confirmer). Essai unit-web.

## R4. Annulation tardive

Une annulation entre l'aperçu et le départ du moteur est perdue, puis le brouillon est régénéré (l. 136-142, 170-181). Redemande
l'annulation dans `useProgress` dès que le suivi apparaît si le drapeau est posé (comme `TranscribeStep.tsx:345`) ; après
`transcribeOnPoste`, arrête la chaîne si l'annulation a été demandée. Essai unit-web (transcripteur factice qui rend `done` après
annulation : aucun `generateMinutes`).

## R5. Jamais d'heure inventée pour une citation sans repère de temps

`findQuote` ne regarde pas les temps (`proposal-source.ts:102-123`) : un `.txt` sans horodatage donne « de 00:00:00 à 00:00:00 »
(`ReviewPanel.tsx:88`, `TranscriptExcerpts.tsx:32-33`). Si aucun passage trouvé n'a de durée, dis « citation retrouvée (texte sans
repère de temps) », sans instant, et ne cherche pas la pièce. Essai unitaire et mutation.

## R6. Focus à l'arrivée par le bandeau

`MinutesProcessing` rend `null` tant que ses lectures manquent (l. 453) mais consomme la demande de focus au premier rendu (l. 450-452).
`if (heading.current && focusFollow.delete(meetingId)) heading.current.focus();`. Dans l'e2e (b) ou (c), lance la chaîne par le
bouton du bandeau et vérifie le focus sur « Préparer le compte rendu ».

## R7. Garde des onglets (rouge sur l'assemblage)

`tests/unit/onglets-projet-garde.test.ts` refuse `tests/e2e/mandat-r2-source.spec.ts:145`
(`getByRole('tab', { name: /Propositions/ })`) : passe par l'aide commune d'ouverture des onglets, comme les autres e2e.

## R8. Note et phrases du guide 09

- Relecture n° 8 (« focus … arrivée par le bandeau ») : corrige selon R6.
- Seconde phrase pour le guide 09 (à transmettre à r3-avant par la coordination) : suit R1 et R2, ajoute « Enregistrez d'abord vos
  corrections en cours. », et « Rien n'est lancé sans ce clic. ».
- Choix 1 (± 15 s) et choix 2 : gardés, toujours « à confirmer » ; ajoute R3.

Fin : note à jour (statut : plus « partiel » si R0 est vert), branche poussée, message court : branche, hash complet de la tête, statut.
