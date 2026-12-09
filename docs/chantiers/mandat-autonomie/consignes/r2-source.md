# Consigne de la tranche r2-source (mandat D-288, source d'une proposition et traitement à la clôture, vague 7 bis)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-r2-source`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r2-source.md`.
- Taille : M (deux étapes, un commit chacune au moins : RD-3c, puis RD-3a).
- Passage au registre : CH-357.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v7-reunions.md`, § 2 « RD-3c » et « RD-3a », § 3.4 (tranche B), § 3.6 ; note
  `livraisons/r2-seance.md` (journal de séance, `MinutesSourceInfo.session`, `entriesForCapture`). Cette consigne prévaut ; les
  numéros de ligne sont à revérifier.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md`) :
- **D-300** : à la clôture d'une réunion enregistrée, la transcription puis le brouillon sont **proposés en un clic** : un bouton lance
  la transcription puis le brouillon ; **rien ne part sans geste** ; l'avancement se suit dans l'onglet « Compte rendu ». Jamais
  d'office ; aucun réglage gardé par réunion ; un service en ligne reste soumis à l'aperçu et à l'accord d'envoi (R-31 inchangée).
- **D-288, point 3** : vérifier la source exacte d'une proposition (instant, passage, version de la pièce).
- **D-289 Q4** : poste seul.

**Tranches parallèles.** j4b (CH-355), decision-motif (CH-356), r3-avant (CH-358), s36a2 (CH-359), anon-intervenants (CH-360) avancent
en même temps sur des fichiers disjoints. Ne touche pas à `src/core/contracts/api/meetings.ts` (r3-avant), `src/backend/modules/meetings/**`,
`SessionConsole.tsx`, `SessionPanel.tsx`, `MeetingsTab.tsx`, `PreparationPanel.tsx` (r3-avant), au guide 09 (r3-avant : tes phrases
vont dans ta note), ni à `src/backend/modules/providers/**` (AP-FINALISATION).

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Source exacte d'une proposition ; transcription et brouillon proposés en un clic à la clôture ».

**Gestes** (cadrage § 2) :
- **RD-3c.** Une proposition faite pendant la projection montre sa source : instant dans l'enregistrement, passage autour de cet
  instant, pièce projetée et diapositive à cet instant, version de la pièce. **Lire le passage** ouvre le texte au bon endroit.
- **RD-3a (D-300).** À la clôture d'une réunion enregistrée, un bloc propose **Transcrire et préparer le brouillon** : un clic lance la
  transcription sur ce poste puis régénère le brouillon (corrections gardées, r1-regen) ; le bloc dit l'avancement (en attente, en cours,
  terminé, interrompu, « Relancer ») dans l'onglet « Compte rendu ». Application fermée pendant la transcription : au retour,
  « interrompue, Relancer ». Rien ne part sans ce clic ; un moteur en ligne passe par l'aperçu et l'accord existants.

**Lignes couvertes.** RD-3c, RD-3a ; UC-31, UC-32, UC-34.

## 2. Fichiers attribués

- `src/core/meetings/proposal-source.ts` (nouveau, pur) : instant d'une proposition, passage autour d'un instant, citation retrouvée,
  pièce projetée à un instant (importe `session-log.ts`, lecture seule).
- `src/renderer/features/meetings/ReviewPanel.tsx` ; `MeetingView.tsx` (bloc « Version présentée » ; bloc de clôture) ;
  `SpokenText.tsx` (ouvrir au passage) ; `MinutesProcessing.tsx` (nouveau) ; `minutes-processing.css` (nouvelle) ;
  `MinutesPanel.tsx` (fonction `MinutesPanel` seulement : insertion du bloc) ; `src/renderer/features/recordings/TranscriptExcerpts.tsx`.
- Essais neufs `mandat-r2-source*` (unitaire, unit-web, intégration, e2e `tests/e2e/mandat-r2-source.spec.ts`).
- Note `docs/chantiers/mandat-autonomie/livraisons/r2-source.md`.

## 3. Règles

- **Aucun contrat** : lectures existantes (`meetings.get`, `meetings.minutesSource` avec `session`, `recordings.captures`,
  `recordings.transcript`, `recordings.transcriptionProgress`) et écritures existantes (transcription du poste, `meetings.generateMinutes`,
  `recordings.extractActions`). Si une donnée manque, décris le passage, ne change pas le contrat.
- Une seule règle par geste (CH-12) : conversion heure → instant par `session-log.ts` ; phrase d'intervalle par `collection-gaps.ts`.
- Jamais une heure inventée : instant avant la capture, dans une pause, après une interruption sans heure → dit tel quel.
- La chaîne de clôture vit dans l'écran : si l'application se ferme ou si la clôture est faite ailleurs, l'état est relu au retour
  (limite écrite).

## 5. Recette

Essais rouges d'abord.
- **Unitaire** : instant avant la capture, dans une pause, après une interruption ; citation trouvée ou non ; pièce à l'instant. Mutations.
- **Unit-web** : chaque état du bloc de suivi ; source d'une proposition.
- **Intégration** : lectures ; projet clôturé ; aucun envoi sans le clic.
- **e2e** `mandat-r2-source.spec.ts` : proposition faite pendant la projection → source avec instant et diapositive, **Lire le passage** ;
  clôture → bloc ; **Transcrire et préparer le brouillon** (moteur factice) → transcription, repères, brouillon régénéré, correction
  gardée ; application fermée pendant la transcription → au retour, « interrompue, Relancer ».
- **Mutations** : heure inventée ; brouillon régénéré sans clic ; correction perdue ; pièce de l'instant mal choisie. Une à une.
- **Voisins** : e2e `mandat-r2-seance`, `mandat-r1-regen`, `mandat-r1-sources`, `c1-compte-rendu-choix`, `scr-seance-compte-rendu`,
  `proposals`, `fin-b2-transcription-locale`, `mandat-b4-dossier-seance`, `w3-3-reunion-assistee`.

## 6. Contrat, migration, droit, taille

Aucun contrat, aucune migration, aucun droit. **Taille : M.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet, puis `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps`.
2. Écris ta note (lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, phrases du guide 09, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
