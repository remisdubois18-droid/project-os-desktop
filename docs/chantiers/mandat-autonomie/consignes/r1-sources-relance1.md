# Relance 1 de la tranche r1-sources (moment C)

La coordination a relu ta branche (`faaafac32`) de façon indépendante, en lecture seule. Verdict : « prête avec corrections ». Deux
constats sont bloquants.

**Points vérifiés et conformes :**
- **Lecteur.** Codage, marque BOM, fins de ligne, `NOTE`, `STYLE` et `REGION` ; locuteur `<v>` ; ligne nommée dans les refus ; bornes.
- **Ligne sans son.** Refusée partout où un son est attendu. Jamais candidate à la conservation « Audio ». Lue par le texte parlé.
- **Migration.** Ajout seul ; empreinte SQL recalculée identique à celle de ta note.
- **Contrat.** Ajouts seulement.
- **Intervalles.** Pause, reprise, arrêt et interruption.
- **Son non gardé.** Supprimé seulement après la transaction ; refusé si le son est partagé.
- **Accord.** Relu dans la transaction.
- **Droits et rejeu.** Cohérents avec `importAudio`.
- **Réalignement.** Ton constat est exact.
- **Périmètre, règles, essais.** Conformes ; les chiffres et les hashs de la note concordent.
- **`w3-3` préexistant.** Vraisemblable : il vient de la mémoire de position de séance de B-1. La coordination le traite hors de ta tranche.

Tu restes sur `claude/mandat-r1-sources`, avec les mêmes règles (`consignes/COMMUN.md`). Ne fusionne pas la branche du mandat dans la
tienne.

**Attribution étendue pour cette relance (CH-345)**, en plus de tes fichiers :
- `src/backend/modules/recordings/shares.ts`, partie `preview` et `publish` du partage (environ l. 1140-1155) ;
- `src/renderer/features/recordings/RecordingShares.tsx`, bouton « Partager l'audio… » (environ l. 266) seulement.

## Bloquants

**B1. Ne jamais supprimer le son après une transcription vide.** `service.ts` environ l. 1504-1525.
- **Scénario :** Claire coche « Ne pas garder le son ». Le moteur ne reconnaît rien (micro muet, silence, mauvaise langue) et rend un
  texte vide. La version 1 vide est enregistrée, puis le son est supprimé. La carte invite à « recommencer, éventuellement avec une autre
  langue » : ce n'est plus possible.
- **Règle :** le produit distingue déjà ce cas (`vide`, `src/core/recordings/transcription-measure.ts:64`). La consigne exige « une
  transcription réussie ».
- **À faire :**
  - supprimer le son seulement si le texte n'est pas vide (après retrait des blancs) ;
  - sinon, garder le son et écrire au Journal « Son gardé : aucun propos reconnu » ;
  - ajouter un essai d'intégration (moteur simulé qui rend un texte vide : le son reste) et la mutation qui le fait rougir.

**B2. N'afficher que les intervalles des captures vivantes.** `TranscriptionPanel.tsx:33`.
- **Constat :** `CaptureGapsView` ne filtre que les captures sans enregistrement. Une capture abandonnée ou supprimée garde ses
  intervalles.
- **Scénario :** pause de 10:12 à 10:19, puis « Abandonner ». Le panneau dit sans fin « Propos non recueillis de 10:12 à 10:19 ».
- **À faire :**
  - ne garder que les statuts `active`, `paused` et `interrupted`, comme le dit le commentaire de la fonction ;
  - ajouter les cas `aborted` et `discarded` à l'essai d'écran.

## Non-bloquants à corriger

1. **WebVTT : un passage collé à l'en-tête est perdu sans refus** (`transcript-import.ts`, environ l. 127). Exemple :
   `WEBVTT\n00:00:00.000 --> 00:00:02.000\nBonjour`. L'en-tête finit à la ligne qui contient « --> » : coupe-le là. Ajoute le cas
   unitaire.
2. **Accord donné sans la case d'information** (`TranscriptImportDialog.tsx`, environ l. 140 ; `TranscriptionPanel.tsx`, l. 87-89).
   Passe `ready` au dialogue. Bouton grisé, ou refus, tant que `ready` est faux.
3. **CH-12.** `provenanceText` (`RecordingsPage.tsx`, environ l. 494) refait `formatDateFr` (`src/core/domain/dates.ts:36`). Emploie
   l'aide.
4. **Date d'autorisation contrôlée.** Le contrat accepte « 2026-13-45 », affiché « 45/13/2026 ». Emploie `isIsoDate`
   (`src/core/domain/dates.ts:4`), comme `contracts/api/planning.ts`.
5. **UTF-16 sans marque BOM.** Il passe pour de l'UTF-8 rempli de caractères NUL. Refuse le caractère U+0000 en nommant la ligne.
   Ajoute le cas unitaire.
6. **« (conservation) » faux pour un son supprimé par la personne ou absent.** Corrige le message du contrôle tardif (`service.ts`,
   environ l. 1468), de la remise du son (environ l. 1654) et du partage (`shares.ts`, l. 434 et environ l. 1149). Le message dit la
   vraie cause : son supprimé par la conservation, son supprimé après la transcription, ou transcription importée sans son.
7. **Partage d'une transcription importée.**
   - `preview` et `publish` refusent le partage du son avec « Cette source est une transcription importée : elle n'a pas de son. ».
   - « Partager l'audio… » est masqué quand `rec.source === 'transcript'`.
   - Ajoute un cas d'intégration et un cas d'écran.
8. **Essais plus précis.**
   - « projet clôturé » : vise le code et le message exacts du refus (aujourd'hui `rejects.toBeTruthy()`).
   - Atteins la garde « sans son » de `redeemSendConsent` (aujourd'hui seul le refus commun est vérifié), ou retire de ta note qu'elle
     est prouvée.
9. **`profiles.ts`.** La raison de `recordings.transcribe` mentionne le paramètre `dropAudio`. Le recalage des numéros de ligne reste
   un passage de la coordination (essai figé `equipe-droits-s2c-relecture-2b`) : dis-le dans ta note.
10. **Note.**
    - Écris le hash complet `aa0a0fc5cdfb81d0ae0dfc879ecadb18b53b2100`.
    - Dans le passage de l'export anonymisé : `authorized_by` est un nom ; les intervenants de `recording_transcripts.segments` sont des
      noms ; `source_kind`, `source_platform`, `authorized_on` et `recording_captures.gaps` sont techniques.
    - Ajoute le passage `tests/e2e/local-stt.spec.ts:100`, rendu rouge par la nouvelle case comme `c2-transcription.spec.ts:150`. Dis
      ce que devient l'intention de `tests/unit-web/c2-panneau-etats.test.ts` (« ni aperçu ni case »).
    - Écris comme choix à confirmer l'effet du choix 5 (`audio_deleted_at` posé à l'import) et la voie propre, qui n'est **pas** dans
      ta tranche : `src/backend/workspace/integrity.ts`, environ l. 116, n'exigerait pas de fichier pour une transcription importée.

## Fin

1. Rejoue, avec l'historique complet :
   - tes essais ;
   - les voisins unitaires, dont `history-libelles`, et ceux d'intégration ;
   - les e2e voisins du § 5 de ta consigne ;
   - les suites `tests/unit/`, `tests/unit-web/` et `tests/integration/`.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Ajoute à ta note une section « Relance 1 » (B1, B2, puis 1 à 10), avec les commandes et les résultats chiffrés.
4. Pousse ta branche. Termine par un message court : hash complet de la tête et statut.
