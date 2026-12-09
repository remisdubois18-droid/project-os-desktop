# Consigne de la tranche r3-micro (mandat D-288, tester le micro avant la séance, vague 7)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-r3-micro`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r3-micro.md`.
- Taille : M (deux étapes, un commit chacune au moins : 4.1 et 4.2, puis 4.3).
- Passage au registre : CH-354.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v7-reunions.md` (coordination, lecture seule, sur `0ff51043f`), surtout
  § 1, § 2 (« RD-1b »), § 3.3 (tranche D), § 3.6 et § 5. Cette consigne prévaut sur le cadrage ; les numéros de ligne sont à
  revérifier.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md`) :
- **D-304** : avant une réunion, le micro peut être **testé sans accord d'enregistrement**. Rien n'est enregistré ni écrit ;
  **30 secondes au plus**, non renouvelé ; voyant visible ; seul le niveau du son est montré ; refusé pendant une capture.
- **D-27** (accord avant tout enregistrement) et **R-31** : inchangés pour l'enregistrement. Un test n'est ni un enregistrement
  ni un envoi.
- **D-289 Q4** : poste seul.

**Tranches parallèles.** s36a1 (CH-350), j4a (CH-351), studio-suites (CH-352) et r2-seance (CH-353) avancent en même temps, sur
des fichiers disjoints. Ne touche pas à leurs fichiers, en particulier : `src/backend/modules/backup/**`,
`src/renderer/features/backup/**`, `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/**`,
`src/core/studio/**`, `src/renderer/features/studio/**`, `src/core/meetings/**`, `src/backend/modules/meetings/**`,
`src/renderer/features/meetings/**` (dont `SessionConsole.tsx`, `PreparationPanel.tsx` : le bloc « Avant la séance » est une
tranche ultérieure, r3-avant, qui placera ton composant), les contrats `backup.ts`, `core.ts`, `entities.ts`, `meetings.ts`. Tu es
la **seule** tranche qui modifie `src/core/contracts/api/recordings.ts`. Le guide 09 est à r2-seance : tes phrases vont dans ta
note, « Phrases du guide pour la coordination ».

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Garde du micro.** `media-gate.ts` reste inchangé : le test arme le micro par identifiant (`armMicrophone(id, ttl)`), 30 s au
  plus ; refus « Une autre capture utilise déjà le micro » pendant une capture. Si la garde ne suffit pas sans changement, le
  changement est un passage (décris-le), pas une modification de ta part.
- **Rien n'est écrit** : aucune ligne, aucun fichier, aucun événement du Journal, aucune opération de réplication. Le flux du
  micro est rendu à l'arrêt.
- **Niveau** : trois états, « bon », « faible », « aucun son » (règle pure, seuils écrits dans la note).
- **Point d'entrée** : dans le panneau **Transcription**, étape « Source du son », un bouton **Tester le micro** ; le composant
  est réutilisable par le bloc « Avant la séance » (r3-avant).
- **Projet clôturé ou archivé** : test refusé, comme toute écriture de la réunion (à confirmer) ; compte sans droit sur les
  enregistrements : refusé.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Tester le micro avant la séance, sans rien enregistrer ».

**Geste.**
- Avant le COPIL, Claire ouvre la réunion, panneau **Transcription**, et clique **Tester le micro**.
- Un voyant « Micro ouvert pour un test — rien n'est enregistré » s'affiche, avec une barre de niveau qui bouge quand elle parle
  et un état « bon », « faible » ou « aucun son ».
- Le test s'arrête seul au bout de 30 secondes, ou sur **Arrêter le test**. Le micro est rendu.
- Pendant une capture en cours, le bouton est indisponible et dit pourquoi.
- Micro absent ou refusé par le système : refus clair, en français.
- Elle démarre ensuite l'enregistrement de la réunion comme d'habitude (accord exigé, inchangé).

**Lignes couvertes.** RD-1b (partie micro et son). UC-29, UC-31.

**Non couvert ici** (écris-le dans ta note) : bloc « Avant la séance » (lien, rôles, son d'essai, état du moteur, place du test)
→ **r3-avant** ; son du poste (RD-0e) ; transcription partielle (RD-4g).

## 2. Fichiers attribués

**Code.**
- `src/core/contracts/api/recordings.ts` (ajout seul).
- `src/backend/modules/recordings/service.ts` (méthode nouvelle seulement) ; `src/backend/modules/recordings/index.ts`
  (gestionnaire).
- `src/core/recordings/mic-level.ts` (nouveau, pur : niveau → « bon », « faible », « aucun son »).
- `src/renderer/features/recordings/MicrophoneTest.tsx` (nouveau) ; `src/renderer/features/recordings/microphone-test.css`
  (nouvelle).
- `src/renderer/features/recordings/TranscriptionPanel.tsx` (étape « Source du son » : **Tester le micro**).
- Une entrée pour la méthode dans `src/core/access/catalog.ts`, `domains.ts` (clé `enregistrements:edit`), `profiles.ts` et
  `src/backend/modules/sync/recovery-fields.ts`. La coordination fait les transferts P-6 (EQUIPE-DROITS, SD).

**Essais neufs.** `tests/unit/mandat-r3-micro.test.ts`, `tests/unit-web/mandat-r3-micro-ecran.test.ts`,
`tests/integration/mandat-r3-micro.test.ts`, `tests/e2e/mandat-r3-micro.spec.ts`.

**Note.** `docs/chantiers/mandat-autonomie/livraisons/r3-micro.md`.

## 3. Fichiers en lecture seule et passages à demander

**Lecture seule** : `src/backend/app/media-gate.ts`, `src/main/main.ts`, `src/backend/modules/recordings/{migrations,shares,purge}.ts`,
`src/core/recordings/collection-gaps.ts`, `MeetingRecordingPanel.tsx`, `src/core/access/partial-write.ts`.

**Passages à demander**, avec la valeur exacte dans ta note :
- totaux et listes fermées des droits : `equipe-droits-*` (total, rubrique réunions, `enregistrements:edit`),
  `tests/unit/acces-lecture-seule-regle.test.ts` et `partial-write.ts` (la méthode dans `MEETING_WRITES`, comme `startCapture` :
  à confirmer), `tests/integration/acces-canaux-reunion.test.ts` (canal `recording`). Donne chaque nombre avant et après ;
- phrases du guide 09 (§ « Capturer le micro ») ;
- `docs/CONTRACTS.md` § 8 : la ligne proposée ;
- tout changement nécessaire de `media-gate.ts` ;
- tout autre essai existant qui devient faux : n'y touche pas ; écris fichier, ligne, attente et raison.

## 4. Instructions d'implémentation

### 4.1 Règle pure et contrat
- `mic-level.ts` : niveau RMS ou crête (dis lequel) → état ; seuils constants nommés.
- `recordings.testMicrophone { meetingId, action: 'start' | 'stop', testId? }` → `{ testId, until }`. Armement de 30 s au plus,
  non renouvelé ; refus pendant une capture ; aucune écriture ; non capté.

### 4.2 Service et garde
- `start` arme le micro pour l'identifiant du test ; `stop` le désarme ; l'échéance le désarme seule. Aucune ligne en base.
- Vérifie par l'essai que, sans test armé, `getUserMedia` reste refusé (garde inchangée).

### 4.3 Écran
- `MicrophoneTest.tsx` : bouton, voyant, barre de niveau (avec texte, jamais la couleur seule), état, compte à rebours, **Arrêter
  le test** ; refus dits ; micro rendu à l'arrêt et au démontage du composant.
- Intégré dans `TranscriptionPanel.tsx`, étape « Source du son ». Clavier complet, focus visible, annonce unique du début et de
  la fin du test.

## 5. Recette

**Essais rouges d'abord**, sur la base, avec les seuls fichiers d'essai neufs.

- **Unitaire** : seuils de niveau ; textes.
- **Intégration** : armé puis désarmé ; échéance ; refus pendant une capture ; **tables identiques avant et après** (empreinte de
  la base) ; projet clôturé ; compte sans droit.
- **Unit-web** : « Rien n'est enregistré » ; compte à rebours ; arrêt ; refus.
- **e2e** `mandat-r3-micro.spec.ts` : faux micro Chromium, niveau > 0 ; **Arrêter le test** ; puis une capture démarre (accord
  exigé) ; sans test, `getUserMedia` reste refusé ; relance au milieu.
- **Mutations** : test renouvelé au-delà de 30 s ; une ligne écrite pendant le test ; test accepté pendant une capture ; micro
  non rendu à l'arrêt. Une à une, rouges, puis restaurées.
- **Voisins à rejouer** : e2e `recordings-micro`, `c2-transcription`, `local-stt`, `audit-audio-interruption`,
  `mandat-r1-sources` ; unitaires et intégration de la garde du micro, `recordings*`, `equipe-droits-*` (rouges attendus :
  passages).

**Recette réelle** : micro réel, réglages de confidentialité de Windows : « à qualifier » (Q12).

## 6. Contrat, migration, droit, taille

- **Contrat** `recordings.ts`, ajout seul : `recordings.testMicrophone`.
- **Migration** : aucune. **Export** : rien.
- **Droit** : une méthode nouvelle des enregistrements, non captée. Aucune capacité nouvelle.
- **Taille : M.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, phrases du guide,
   limites, et comment r3-avant réutilisera ton composant.
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
