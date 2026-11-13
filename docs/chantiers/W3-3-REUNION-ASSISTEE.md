# W3-3 — Réunion assistée, de la préparation au compte rendu

Statut : tenue (parcours joué de bout en bout ; deux défauts corrigés ; une Demande). Décision d’origine : D-220 (vague 3 de l’audit avant diffusion). Tête extraite : `claude/scr-integration` (`96d9dddb`). Branche : `claude/w3-3-reunion-assistee`.
Essai durable : `tests/e2e/w3-3-reunion-assistee.spec.ts` (et, au besoin, `w3-3-*.spec.ts`).

## Étape 0 — le parcours et les écrans traversés

Personne jouée : une cheffe de projet non informaticienne, qui prépare, tient puis rend compte d’une réunion. Tout passe par l’écran
(clics, clavier, champs). L’interface de programmation ne sert qu’à préparer un décor impossible à l’écran ; chaque emploi est dit
dans le journal.

| Étape du parcours | Écran | Points regardés |
|---|---|---|
| 1. Espace et projet | Accueil, « Nouveau projet » | mots, clavier |
| 2. Préparer | Projet › Réunions › « Planifier une réunion », ordre du jour, dossier | mots, Tab/Entrée/Échap |
| 3. Tenir | Onglet « Tenue » : participants et présences, console de séance, « Projeter » (écran public), « Saisir un élément… » | présences inconnues refusées en français |
| 4. Accord et capture | Panneau « Transcription » : notice, case d’information, « Démarrer l’enregistrement », pause, arrêt (faux périphérique de Chromium, fichier WAV) | accord donné au premier geste |
| 5. Transcription | « Transcrire » (faux moteur, `tests/helpers/stt-worker-stub.cjs`) | avancement, texte rattaché |
| 6. Compte rendu | Onglet « Compte rendu » : choix « Le texte parlé », repère de point, brouillon par type | sections du type |
| 7. Propositions | Onglet « Propositions » : doublon, contradiction, source, accepter / modifier / rejeter | alertes, motifs |
| 8. Intégration | Actions, Kanban, Planning, Calendrier : même référence, provenance | visible partout |
| 9. Publier et partager | « Publier la version 1 », onglet « Communications » : modèle « Compte rendu de réunion », format, « Copier » | texte copié |
| 10. Relance | Fermeture et réouverture de l’application au milieu du parcours (après la tenue ; après la publication) | rien de perdu |
| Transversal | Fenêtre 1366 × 768 sans défilement horizontal ; mots interdits (anglais, clé technique, « Phase », « (s) », « dérogation ») | |

Hors périmètre de cette fiche (dit, pas joué) : grille des droits, équipe complète (SD), connecteurs par familles (CF) — en pause
(propriétaire, 2026-11-12). Compte en lecture : voir la restitution.

## Journal

Un défaut par ligne : preuve, essai, commits, mutation.

| N° | Défaut | Preuve | Essai rouge | Correctif | Mutation | Commits |
|---|---|---|---|---|---|---|
| D1 | Journal : le sujet des événements de réunion, de communication, d’enregistrement, d’accord et de transcription était un identifiant technique (« Réunion · 01a1d41f-… ») ; un lien d’élément produit affichait « (decided_in) » ou « (produced_by) » | Écran Journal en fin de parcours (analyse des mots visibles du parcours e2e) | `tests/integration/w3-3-journal-sujets.test.ts` (rouge : identifiant en sujet) ; `ecran(page, 'Journal')` du parcours | `src/backend/modules/backup/audit.ts` seul : sujet « R-1 « Comité de suivi » », résumé du module pour communication et enregistrements, liens « issu de la réunion » / « décision prise en réunion » | Correctif retiré : essai vitest rouge (« genre meeting : expected 01a1… »), constaté | `9bb9d04` (rouge), `cebbabf` (correctif, poussé) |
| D2 | Tenue : la présence choisie pour un participant (par exemple « Excusé ») restait dans le formulaire et s’appliquait au suivant sans que la personne le voie | Parcours : Sam arrivait « Excusé » après Dominique | `w3-3-reunion-assistee.spec.ts` › « revient à Présent » (rouge : reçu « excused ») | `src/renderer/features/meetings/Participants.tsx`, une ligne | Rouge constaté sur la même construction avant le correctif, vert après | `ceccd6d` (rouge), `13b2e0f` (correctif, poussé) |

## Demandes

- **W3-3-D3 — clés techniques restantes au Journal** : les liens simples et les dépendances s’affichent encore « (relates) » et « (depends_on) » (Journal et export CSV). Hors du parcours de réunion et figé par `tests/integration/audit.test.ts` (trois attentes) : non touché pour ne pas modifier l’essai d’un autre chantier. Correctif proposé : étendre `MEETING_LINK_KIND_LABELS` d’`audit.ts` à `relates` (« lien simple ») et `depends_on` (« dépendance »), et adapter ces trois attentes. À décider par le propriétaire. **Levée à l’intégration (D-221)** : W3-4 traduisait déjà `relates` et `depends_on` ; ORCH a gardé les deux correctifs dans `LINK_KIND_LABELS` (« lien », « dépendance », « issu de la réunion », « décision prise en réunion ») ; le libellé « lien » (au lieu de « lien simple ») est un choix d’ORCH soumis au propriétaire (`docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, partie « Ajoutés par la vague 3 », ligne 8).
- Observation (pas un défaut tranché) : dans le Journal, la colonne « Action » des événements de réunion ne dit que « Réunion » ; le détail donne le résumé. Un libellé par action serait plus lisible.

## Restitution

**Joué par l’écran** (Electron réel, 1366 × 768, essai `tests/e2e/w3-3-reunion-assistee.spec.ts`, 2 essais) : espace et projet neufs ; planification et ordre du jour (dossier, Entrée au clavier) ; participants et présences ; console de séance (Tab, Entrée, focus visible) ; notes ; saisie rapide d’une décision ; écran public (titre seul, fermeture) ; décision passée à « décidée » par la fiche ; notice aux participants, accord au premier geste, capture avec faux périphérique de Chromium (démarrer, pause, reprise, arrêt) ; relance de l’application ; transcription par le faux moteur ; trois propositions (doublon, contradiction, source) ; Échap et piège du focus dans la fenêtre de proposition ; rejet avec motif, modification puis acceptation, acceptation après vérification d’une alerte ; éléments visibles sous la même référence en Actions, Kanban, Planning, Calendrier, Décisions ; pièce jointe introuvable (message en français) ; réunion tenue ; compte rendu du type, « Le texte parlé » avec repère, régénération ; relance ; publication de la version 1 ; communication « Compte rendu de réunion » copiée au format Mail (presse-papiers lu) ; Journal et rubrique Enregistrements. À chaque écran : aucun mot interdit (anglais, clé technique, identifiant, « Phase », « (s) », « dérogation », apostrophe droite) et aucun défilement horizontal.

**Décor par l’interface** : lecture seule de l’état (liste des projets non utilisée finalement) ; aucune action par l’interface.

**Non joué** : compte en lecture seule (grille des droits et équipe, en pause) ; vrai micro, vrai moteur, Windows, écran secondaire ; export Word du compte rendu (couvert par `c1-compte-rendu-choix`) ; erreur « sans objet » : le bouton « Planifier » reste inactif, sans message. **Rien n’a été vu par une personne ni sous Windows.**

**Résultats** (conteneur Linux) : `npx vitest run` : 1489 fichiers passés, 6 en échec (`documents-one`, `formats-pieces` ×2, `formats-matrix`, `one-wasm-component`, `one-wasm-parity` : outils absents, échecs connus) ; 15 639 essais passés, 19 en échec. `node scripts/run-e2e.mjs` : 586 passés, 3 en échec (`documents-one`, `f1b-signature-fichier`, `t6-inserer-colonne` : connus ou instables), 9 sautés, 1 non joué. `npm run typecheck` à 0.
