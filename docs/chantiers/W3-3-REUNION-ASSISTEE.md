# W3-3 — Réunion assistée, de la préparation au compte rendu

Statut : en cours. Décision d’origine : D-220 (vague 3 de l’audit avant diffusion). Tête extraite : `claude/scr-integration` (`96d9dddb`). Branche : `claude/w3-3-reunion-assistee`.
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

## Demandes

(aucune pour l’instant)

## Restitution

(à écrire en fin de lot)
