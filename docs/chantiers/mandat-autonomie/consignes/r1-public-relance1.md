# Relance 1 de la tranche r1-public (moment C)

La coordination a relu ta branche (`bab1f78bb`) de façon indépendante, en lecture seule. Verdict : « prête à intégrer ». Aucun constat
n'est bloquant.

Points vérifiés et conformes :
- les fichiers du § 2 seulement ;
- le filtre strict de `parsePublicState` ;
- trois phrases, sans nom ni heure ;
- le bandeau masqué par l'écran noir ;
- la lecture par `callIfAllowed`, sans copie ;
- la capture la plus récente ;
- la relecture sur les notices `recording_capture` ;
- D-296 ;
- les chiffres de la note.

Quelques corrections courtes, avant l'intégration. Tu restes sur `claude/mandat-r1-public`, avec les mêmes règles
(`consignes/COMMUN.md`). Ne fusionne pas la branche du mandat dans la tienne.

## À faire

**R1. Une seule écriture des trois phrases (CH-12).** Elles sont écrites deux fois : `src/renderer/public.tsx` (l. 49-53) et
`collection-state.ts` (l. 12). Fais importer `COLLECTION_LABELS` par `public.tsx`, à condition que la garde
`tests/unit/public-screen.test.ts` et `scripts/check-boundaries.mjs` le permettent. Sinon, écris dans ta note pourquoi, et ajoute un essai
qui relie les deux copies.

**R2. Pas d'annonce répétée.** Le bandeau porte `role="status"`, mais `render()` réécrit son texte toutes les 250 ms (`public.tsx:56`,
`:79`, `:90`). Un lecteur d'écran peut alors répéter « Enregistrement en cours ». N'écris le texte que s'il change. Ajoute un cas d'essai.

**R3. e2e (c)** (`tests/e2e/mandat-r1-public.spec.ts:112-150`) : enveloppe le corps dans `try/finally`, comme (a) et (d), pour ne jamais
laisser Electron ouvert après un échec.

**R4. Limites à écrire** dans ta note, et dans les phrases du guide 09 que tu donnes à la coordination :
- le bandeau suit l'état enregistré, pas l'enregistreur réel. Si `pauseCapture` échoue après un arrêt du micro
  (`MeetingRecordingPanel.tsx`, environ l. 157), ou si `markInterruptedCaptures` échoue à l'ouverture, la salle peut lire
  « Enregistrement en cours » alors que rien n'enregistre. Le remède est dans les fichiers de r1-sources : c'est une suite ;
- le bandeau couvre le bas de la diapositive projetée (une demi-phrase) ;
- l'écran ne relit pas l'état après un changement de compte (espace d'équipe simulé seulement ; hors V1, D-289).

**R5. Note.** Corrige « 6 fichiers unit-web voisins » en 5 (le total de 150 est juste). Pour les phrases du guide 09 :
- emploie les apostrophes typographiques (’) du guide ;
- ne coupe pas un passage en gras par un retour à la ligne ;
- mets « **État de la collecte.** » en paragraphe propre, comme « **Diapositives.** ».

## Fin

1. Rejoue tes essais et leurs voisins (`tests/unit/public-screen.test.ts`, `meetings-public-screen`, `mandat-b1-console`), puis la suite
   `tests/unit-web/`, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Ajoute à ta note une section « Relance 1 » (R1 à R5), avec les commandes et les résultats chiffrés.
4. Pousse ta branche. Termine par un message court : hash complet de la tête et statut.
