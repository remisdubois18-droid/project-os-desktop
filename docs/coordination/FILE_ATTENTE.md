# File d'attente des lots

Convention des lignes de lot (une ligne par lot, dans `## Lots`) :

- `- [ ] texte` : lot en attente, sera proposé par la relance automatique.
- `- [x] texte` : lot fait (préciser date/commit de clôture si possible).
- `- [!] texte` : lot bloqué, décision humaine requise — mettre la question en fin de ligne.
  Dès qu'une telle ligne existe, la relance s'interrompt.

Ce fichier est lu par le hook Stop `.devin/hooks/relance.mjs` (déclaré dans `.devin/hooks.v1.json`) :
quand Devin s'arrête, le hook relance automatiquement sur le premier lot `- [ ]`.
Plafond : 5 relances par session (surchargeable par `DEVIN_RELANCE_MAX`), compteur dans
`.git/devin-local/relance/<session_id>.count`.
Coupe-circuit manuel : créer le fichier `.git/devin-local/relance/STOP` (le supprimer pour réarmer).

## Lots

- [x] Exemple : vague MC118–MC122 (clôturée le 2026-10-10 02:10, commit 78f5e11a)
- [x] Écran d’invitation à une réunion (CH-53) — fusion `feed562b`, vérifié 6/6 e2e + 22/22 unit (clôturé le 2026-10-10, commit 6a2508c4)
- [x] Retrait du reliquat `devin/k-limites` (CH-54 résolu, décision du propriétaire) + mécanisme de relance consigné (clôturé le 2026-10-10, commits 58344b65/ff95f2a3)
- [x] Écrans du partage de transcriptions (R-35, CH-55) — fusion `1d1f9df4`, vérifié e2e 2/2 + unit 8/8 + intégration 123/123 (clôturé le 2026-10-10, commit 08cd28af)
- [ ] CH-L3 : vérifier MC11-N-3 (trace des accords propres au poste — rejouer `tests/integration/extensions-station.test.ts`, clore la ligne STATUS) — plan : `docs/coordination/CHANTIERS_RESTANTS.md`
- [ ] CH-L1 : pagination de `remoteHistory` au-delà de 500 autorisés (curseur `before`, `nextBefore`, boucle/écran) — sync-server + service + contrat
- [ ] CH-L2 : quota du dossier `files/.copies` (borne documentée, éviction LRU, tests)
- [ ] CH-P1 : `recordingShares.publishProposals` (EC-54) — contrat + gestionnaire + écran ; mode équipe : propositions présentées puis publiées (capté)
- [ ] CH-P2 : partage audio `kind: 'audio'` (prérequis C5 livré) — contrat + gestionnaire + écran, borne de taille dédiée
- [ ] CH-P3 : `retention.automatic` des partages — lever le refus, producteur de file pour `recordingShares.retire` à l'échéance (`enqueueShareCall` sans producteur aujourd'hui)
- [ ] CH-T : moteur de transcription local sherpa-onnx + modèle dans l'installateur hors ligne (UC-31, R-34) — `local-sherpa`, processus dédié, extraResources/asarUnpack, `dist:win` + transcription hors ligne réelle
- [ ] CH-V : protocole de validation humaine multi-postes (prérequis, scénarios dont audio/propositions/conservation/transcription locale, grille, fiche anomalies) + vérifications d'ensemble

