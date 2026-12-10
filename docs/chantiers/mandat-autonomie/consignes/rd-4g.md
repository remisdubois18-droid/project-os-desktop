# Consigne de la tranche rd-4g (mandat D-288, transcription partielle gardée, vague 9)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `docs/chantiers/mandat-autonomie/livraisons/rd-4g.md`.
- Taille : M. Passage au registre : CH-370.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A2) ; notes `livraisons/r1-sources.md`, `r3-micro.md`. Cette consigne prévaut.
- Décisions : D-289 Q4 et Q6 (IA facultative, moteur local) ; R-31 (pas de transcription automatique sans geste).

**Tranches parallèles (vague 9).** r1-panne (CH-369), rd-4g (CH-370), ti-invitation (CH-371), doc-f (CH-372), deck-doc-g (CH-373),
x-e (CH-374), x-b4 (CH-375), atelier (CH-376) : fichiers deux à deux disjoints. Ne touche à aucun fichier attribué à une autre tranche
(liste dans `docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 9 »).

## 1. Geste et critère

**Geste.** Claire lance la transcription d'un enregistrement long ; elle l'annule, ou le moteur s'arrête (panne, fermeture). Les passages
déjà reçus ne sont pas perdus : ils forment une transcription **« partielle »** signalée (jusqu'à quelle minute), relisible et corrigible ;
relancer reprend la transcription complète et remplace la partielle sans doublon.

**Critère.** RD-4g. Rien n'est gardé quand aucun passage n'a été reçu. La partielle n'alimente jamais un compte rendu sans le dire.

## 2. Fichiers attribués

- `src/backend/stt-worker.ts` et `src/backend/modules/providers/localEngine.ts` : rappel par passage seulement.
- `src/backend/modules/recordings/service.ts` : `transcribe` et une fonction neuve au besoin.
- `src/core/contracts/api/recordings.ts` (ajout seul ; **seule tranche** qui modifie ce contrat pendant la vague).
- `src/backend/modules/recordings/migrations.ts` : une étape après `recordings.0011_sources` si nécessaire (ajout seul ; empreinte
  dans `tests/unit/migrations-frozen.test.ts` à demander en passage).
- `src/renderer/features/recordings/TranscriptionPanel.tsx`, `transcription-progress.ts`, `RecordingsPage.tsx`.
- Essais neufs `mandat-rd-4g*` (moteur factice `POS_STT_WORKER` des essais existants). Guide 09 : phrases dans ta note.

## 3. Règles

- CTRL-5 avec AP-FINALISATION (`stt-worker.ts`) : vérifie au registre qu'aucune branche active ne le modifie ; dis-le dans ta note.
- Le produit ne lit aucune variable d'environnement d'essai (le moteur factice reste le mécanisme d'essai existant).
- Pas de nouveau droit si `recordings.transcribe` suffit ; sinon passage décrit (catalogue, profils).

## 4. Recette

Unitaire et intégration : annulation après N passages, panne du moteur, aucun passage, relance complète (pas de doublon), droits. E2e :
annuler une transcription, lire « partielle (jusqu'à 12 min) », relancer. Voisins : `mandat-r1-*`, `mandat-r3-*`, `recordings*`,
`stt*`, `ap-fin*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
