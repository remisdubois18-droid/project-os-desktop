# Relance 1 de la tranche r3-micro (moment C, CH-354)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-r3-micro` (tête `bd28523a6`).
Verdict : **prête avec corrections**, aucun point bloquant. Le code respecte le geste, D-304 et les choix de la consigne ;
`media-gate.ts` est inchangé ; aucun fichier hors attribution.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/r3-micro.md`.
Un commit par point au moins (R1 et R2 peuvent aller ensemble). Rejoue ce que chaque point touche, puis la fin du § 5 de ta
consigne.

**Extension d'attribution (CH-354)** : `src/renderer/features/recordings/MeetingRecordingPanel.tsx`, bouton « Démarrer
l'enregistrement » seulement (son état indisponible pendant un test du micro). Rien d'autre dans ce fichier.

## R1. Un seul état du test du micro pour toute la fenêtre

**Constat.** Seul `TranscriptionPanel.tsx` (l. 142, 148) grise « Démarrer l'enregistrement », par `onActiveChange`. Le bouton de
`MeetingRecordingPanel.tsx` (l. 236) reste actif pendant un test. La tranche r3-avant placera un second `<MicrophoneTest>` dans
« Avant la séance », visible en même temps (`MeetingView.tsx:168,208`). Chemin : test lancé depuis l'un, case cochée puis clic
« Démarrer » dans l'autre → l'accord est écrit, puis la garde refuse la capture.

**À faire.**
- Dans `MicrophoneTest.tsx`, un état partagé du test pour la fenêtre (petit magasin du module, avec abonnement), mis à jour par
  le composant au départ, à l'arrêt, à l'échéance et au démontage. Exporte un crochet de lecture (par exemple
  `useMicrophoneTestActive()`).
- `TranscriptionPanel.tsx` et le bouton de `MeetingRecordingPanel.tsx` lisent cet état (et non plus seulement
  `onActiveChange`) : « Démarrer l'enregistrement » indisponible pendant un test, avec la raison dite.
- Nettoyage de l'effet (`MicrophoneTest.tsx:316-318`) : au démontage pendant un test, l'état revient au repos (le bouton n'est
  jamais laissé grisé).
- Changement de `meetingId` pendant un test : la vue revient au repos (`setView(MIC_TEST_IDLE)` dans le nettoyage).
- Essais unit-web : deux composants montés ensemble ; test lancé depuis l'un, bouton de l'autre indisponible ; démontage pendant
  un test → bouton rendu disponible ; changement de réunion.

## R2. Textes visibles

- Refus de repli : jamais le message brut du navigateur (`MicrophoneTest.tsx:56-57`) ; une phrase fixe en français.
- « le micro est rendu » (`MicrophoneTest.tsx:44-45` et phrases proposées au guide) → « le micro est libéré » (ou « fermé »).
- Barre de niveau : échelle lisible pour une voix normale (par exemple dBFS de −60 à 0) ; seuils « bon », « faible »,
  « aucun son » inchangés dans leur sens ; dis la règle dans la note. Essai unitaire de la conversion.
- Essais unit-web des textes « compte sans droit » et « réunion annulée » (`TranscriptionPanel.tsx:107-115`), aujourd'hui
  essayés nulle part.

## R3. Note de livraison

- Retire les marques provisoires : « RÉSULTAT_INTEGRATION » (l. 91 : résultat chiffré du dossier d'intégration) et
  « COMMITS_SUIVANTS » (l. 119 : hash complets).
- Choix n° 8 (l. 159) : il contredit le code (`service.ts:779` vérifie la réunion). Corrige-le.
- Passage n° 8 (numéros de ligne de `profiles.ts`) : refais les décalages sur ta tête finale (cas 25 ≤ L ≤ 151 compris ; au-delà de
  740, compte exact).
- Rouges attendus : liste-les **par nom d'essai** (les deux dossiers), avec le passage qui les rend verts.
- Preuves : n'annonce en unit-web que ce que l'essai joue.
- « Rien n'est écrit » : écris « ni ligne ni fichier ; un dossier vide peut être créé par un clic « Démarrer » refusé » si c'est
  toujours vrai après R1.
- Limites à écrire : rechargement au milieu d'un test (la garde reste armée jusqu'à 30 s si l'arrêt n'arrive pas ; passage
  possible sur `src/main/main.ts`, décris-le) ; fenêtre réduite (minuterie ralentie, flux fermé jusqu'à ~1 s après l'échéance).

## Fin

1. Rejoue les essais touchés, la recette du § 5 de ta consigne et `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps`.
2. Complète ta note (section « Relance 1 » : points R1 à R3, commandes et résultats chiffrés).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
