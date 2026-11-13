# W3-5 — Équipe sur deux postes (point local) : parcours transversal, vague 3 de l’audit avant diffusion

- **Branche** : `claude/w3-5-equipe-deux-postes` (depuis `claude/scr-integration`, `96d9dddb`). **Décision** : D-220.
- **Étape** : 0 (parcours écrit), puis jeu par l’écran. **Statut** : clos (intégré dans g47, D-221).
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

Poste A : accueil (création de l’espace), « Projets » (assistant « Nouveau projet »), « Membres et rôles » (passage en équipe, onglets « Comptes », « Rôles », « Attributions », prise du compte par invitation), onglet « Partage » d’un projet, « Point sur ce poste » (création, jeton d’amorçage, arrêt, « Oublier ce point », recréation), « Mise en place de l’équipe » (étapes 3 à 6), « Point de synchronisation » (essai de connexion, synchronisation, fichiers, journal, conflits, sortie), fiche d’une action (description, pièce jointe), onglets « Réunions » et « Compte rendu ».
Poste B : accueil (« Rejoindre une équipe… », refus du jeton, jonction, « Choisir mon compte et définir mon code »), « Projets » (Alpha seul visible), « Point de synchronisation » (conflit, arbitrage « Garder la mienne », sortie du poste), relance de l’application (fenêtre « Déverrouiller le coffre »), nouvelle jonction après la sortie.

Essai durable : `tests/e2e/w3-5-equipe-deux-postes.spec.ts` (10 essais en série, deux applications Electron et un point lancé par l’écran « Point sur ce poste ») ; essai d’intégration `tests/integration/w3-5-noeud-coffre-verrouille.test.ts`.

**Décor préparé par l’API, dit** (impossible à l’écran sous Linux sans trousseau) : création du coffre de l’application (`ensureTestVault`) sur chaque poste avant de s’en servir ; fenêtre native de choix de fichier remplacée par un double (`dialog.showOpenDialog`) pour la pièce jointe ; « Ouvrir » la pièce jointe remplacé par un double (`shell.openPath`) qui relève le chemin. Tout le reste est joué par clics, saisies et clavier.

## Journal

| N° | Défaut (preuve) | Essai rouge | Correctif | Mutation |
|---|---|---|---|---|
| W3-5-1 | Inscription du poste A refusée quand comptes et rôles ont été créés après le lancement du point : le refus citait des noms de tables et de méthodes (`access_accounts`, `access.account_created`) et renvoyait à « créer une nouvelle archive d’état initial », geste sans écran. | `w3-5-equipe-deux-postes.spec.ts` essai 2 (commit `6ea8dc5`), rouge constaté pour la bonne raison (message brut reçu). | `sync/service.ts` : message en mots, geste à l’écran nommé (« Oublier ce point », puis recréer le point) ; tables gardées dans `details`. Essai d’intégration E19 (`sync-relance-lk3`) aligné : le message n’a plus les tables, les détails les portent. Le remède est rejoué à l’écran dans l’essai 2. | Correctif retiré : essai 2 rouge (`access[._]` dans le message). |
| W3-5-2 | Jeton d’un compte créé après l’inscription du poste : « Compte inconnu de l’espace du point. » sans issue. | Essai 8 (`Received string: "Compte inconnu de l’espace du point."`). | `sync-server/authority.ts` : le message dit quoi faire (synchroniser depuis un poste inscrit, puis émettre de nouveau le jeton) ; le geste est joué : il fonctionne. | Message d’origine reçu avant le correctif (essai 8 rouge). |
| W3-5-3 | « Mise en place de l’équipe », étape 6 : « les fichiers (documents, pièces jointes, enregistrements) ne le sont pas encore. Les autres postes ne reçoivent pas ces fichiers. » : faux, la pièce jointe passe (essai 5) ; « entités du noyau » est du jargon. | Essai 5b (commit `86a2fee`). | `PromoteWizard.tsx` ; assertion fausse de `team-setup.spec.ts:363` remplacée par le texte exact (ce n’est pas un affaiblissement : l’ancienne assertion défendait un texte faux). | Correctif retiré : 5b rouge. |
| W3-5-4 | « Point de synchronisation », note « Limites » : « écart EC-52, choix réversible K-12 », « empreinte », « module », « état initial » à l’écran. | Essai 5b, mêmes commits. | `SyncPage.tsx` : note réécrite en mots. | Ancien texte rétabli seul : 5b rouge (« jargon EC-52 »). |
| W3-5-5 | Sans trousseau (Linux), après relance : le coffre de l’application est verrouillé, le nœud est lu « illisible » et **gardé en cache** ; une fois le mot de passe saisi, la page dit encore « coffre du poste illisible … réinscrivez ce poste » et la synchronisation est impossible jusqu’à la prochaine relance (qui reverrouille : impasse). | `tests/integration/w3-5-noeud-coffre-verrouille.test.ts` (commit `46d4edd`) : « expected 'unreadable' to be 'registered' » ; aussi l’essai 8 e2e. | `sync/service.ts` : `node()` ne garde plus en cache les états « illisible » et « indisponible ». | Correctif retiré : essai d’intégration rouge. |
| W3-5-6 | « Rejoindre une équipe » : Entrée dans un champ ne valide pas (pas de formulaire). | Essai 10 (commit « essai rouge — Entrée… »). | `JoinWizard.tsx` : vrai formulaire, bouton de validation en `submit`. | Correctif retiré : essai 10 rouge (alerte introuvable). |

## Demandes

- **W3-5-A (grille des droits, en pause ; au propriétaire)** : le refus d’écriture d’un compte en lecture affiche le nom de la méthode : « n’a pas la permission « Créer un objet » (items.create) sur le projet « Alpha » ». Texte commun à tous les refus de droits (`access/service.ts`), repris par une dizaine d’essais. Essai rouge marqué `test.fixme` (`Demande W3-5-A`). Correctif proposé : retirer la parenthèse de la phrase montrée à une personne et la garder dans `details` (changement large, hors de deux fichiers de `src`).
- **W3-5-B (grille des droits, en pause)** : « Mes permissions » (`PermissionsTable.tsx`) : « accordée(s) » (déjà connu, D-219) et le texte des capacités dit « dérogation tracée » pour `access.setStationPolicy` (`core/access/catalog.ts`). Non relu par mes essais, qui excluent ce tableau.
- **W3-5-C (observation, à décider)** : le bouton « + Action » est proposé à un compte en lecture ; le refus vient après la saisie du titre. Un bouton absent ou grisé serait plus simple pour une personne, mais c’est une règle d’interface des droits (grille, en pause).
- **W3-5-D (observation, AUD-8)** : une notification d’erreur reste affichée jusqu’à sa fermeture et, à 1366 × 768, peut couvrir le bouton « Créer » d’une fenêtre ouverte ensuite (constaté après un refus de jeton ; l’essai ferme la notification comme le ferait la personne).
- **W3-5-E (à confirmer)** : à la sortie d’un poste, puis nouvelle jonction dans un dossier neuf, le code de Dora, déjà posé sur ce poste, est redemandé (pas de nouveau code). Constaté seulement ; cohérent avec le code posé par la première jonction, non jugé.

## Restitution

Joué par l’écran : voir « Écrans traversés » et le journal (six défauts corrigés, essais `tests/e2e/w3-5-equipe-deux-postes.spec.ts` et `tests/integration/w3-5-noeud-coffre-verrouille.test.ts`). Non joué : équipe complète (SD) et grille des droits (en pause) ; deux vrais ordinateurs ; Windows (trousseau DPAPI) ; une personne devant l’écran.

Vérification faite par ORCH sur l’assemblage g47 (`integ-g47`, tête `5fe6c80c`, Linux, conteneur), la session du lot s’étant arrêtée avant ses suites complètes : `npm run typecheck`, frontières, chevauchements : 0 ; `npx vitest run` (10 tranches) : 15 743 réussis, 1 échec (`formats-matrix`, preuve ODB, connu), 73 ignorés, 1 échec attendu ; `node scripts/build.mjs` puis `node scripts/run-e2e.mjs` (12 tranches) : **616 réussis, 11 ignorés, 1 échec et 1 non joué** — l’échec est `f1b-signature-fichier` (instable connu : après la fermeture d’une fenêtre, le focus s’est posé sur le message d’état au lieu du bouton d’origine ; rejoué seul trois fois : 2 essais sur 2 réussis à chaque fois ; journaux résumés dans `docs/revue/VERIFICATION_G47_2026-11-13.md`), le non joué est le second essai du même fichier, en série après l’échec (réussi dans les trois reprises). Les essais de ce lot sont verts dans ce passage, sauf l’essai `test.fixme` de la Demande W3-5-A, ignoré (rouge connu). Rien n’est vu par une personne ni sous Windows.
