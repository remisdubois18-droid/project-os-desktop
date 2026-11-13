# W3-5 — Équipe sur deux postes (point local) : parcours transversal, vague 3 de l’audit avant diffusion

- **Branche** : `claude/w3-5-equipe-deux-postes` (depuis `claude/scr-integration`, `96d9dddb`). **Décision** : D-220.
- **Étape** : 0 (parcours écrit), puis jeu par l’écran. **Statut** : en cours.
- **UC** : UC-42 (collaboration, deux postes), UC-36 (comptes et droits). Hors périmètre, en pause : grille des droits, équipe complète (SD), connecteurs par familles (CF).
- **Repères** : `docs/guide/13-comptes-equipe.md`, `docs/guide/16-partage-de-projet.md`, `docs/VERIFICATION_DEUX_PC.md` (ce qui se joue sur une machine), modèle `tests/e2e/fin-a-collaboration.spec.ts`.

## Parcours joué (par l’écran, deux applications Electron réelles, un vrai point en processus séparé)

1. Poste A : création de l’espace, d’un projet, passage en espace d’équipe (« Membres et rôles »).
2. Poste A : « Point sur ce poste » (le point est lancé par l’application, processus séparé), jeton d’amorçage.
3. Poste A : comptes et invitation (« Comptes »), rôle en lecture, accès en modification sur un seul projet (« Partage »).
4. Poste A : « Mise en place de l’équipe » : adresse, jeton du compte, inscription du poste.
5. Poste B : accueil → « Rejoindre une équipe… », prise du compte.
6. Saisies croisées, conflit sur un même champ et arbitrage à l’écran, fichier joint, partage d’un compte rendu.
7. Droits réduits : compte en lecture, compte en modification sur un projet.
8. Relance d’une application au milieu du parcours.
9. Départ du poste B (« Sortie de ce poste »), réinscription.

À chaque écran : mots (français, apostrophe ’, pas de « (s) », pas de clé technique), messages d’erreur, clavier (Tab, Entrée, Échap, focus), fenêtre 1366 × 768 sans défilement horizontal.

## Écrans traversés

(complété au fil du jeu)

## Journal

(un défaut par ligne : preuve, essai, commits, mutation)

## Demandes

(aucune pour l’instant)

## Restitution

(à la fin)
