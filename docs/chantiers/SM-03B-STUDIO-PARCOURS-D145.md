# SM-03B-STUDIO-PARCOURS-D145 — Parcours et maquette du Studio à jour des réponses du propriétaire (D-145)

- **Branche** : `claude/sm-03b-studio-parcours-d145` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-03B-STUDIO-PARCOURS-D145` (suite de SM-03 et SM-01B, intégrés).
- **UC** : aucun UC construit ; parcours et maquette du Studio (§59 E, §60).
- **Décisions** : **D-145 (elle prime)**, D-146 (proposition d'ORCH : défaut « jours du calendrier » pour une nouvelle méthode ou une copie, `durationUnit`), D-139, D-133.
- **Estimation** : 4 à 8 $ [H]. Documents seulement.

## Mission

Applique les demandes A et B de la fiche `docs/chantiers/SM-01B-STUDIO-DOCS-D145.md` (« Demandes au coordinateur ») :

- **Parcours** (`docs/studio/STUDIO_PARCOURS.md`) : galerie avec les dix méthodes de référence d'office (ordre de D-139) et « aucune imposée » ; choix de méthode d'un projet listant les dix, « Méthode simple » proposée par défaut ; changement de version : « Non applicable » validé par le Responsable de projet (Administrateur à défaut ; seul sur son poste, la personne elle-même), nom et date ; étape ajoutée avant l'étape en cours « à compléter » rattrapée sans retour ; repasser un « non applicable » en « à compléter » (deux décisions visibles) ; clôture avec un « non applicable » validé, mention de la version au bilan ; éditeur : réglage « jours de travail » / « jours du calendrier » par méthode (défaut [P] : jours du calendrier) ; section « Réponses du propriétaire » : D-145 ajoutée, questions fermées retirées ; ARB-E-05 réglé (installation neuve).
- **Maquette** (`docs/studio/maquette/studio-maquette.html`) : mêmes écrans ; plus aucun « chef de projet » hors citation ni « sur demande » pour les dix ; contrat de page gardé (copie du dépôt avec doctype et charset) ; rejoue `docs/studio/maquette/controle-maquette.cjs` (console propre, aucun défilement horizontal à 400 px et 1280 px, clair et sombre, `compatMode` « CSS1Compat », 14 flèches du §60, Test A) et écris les résultats au journal.
- **STATUS** (`docs/studio/STUDIO_DEVELOPMENT_STATUS.md`) : uniquement la ligne de tête qui dit « reste une ligne de fait à poser » (demande C.4 de SM-01B).

## Fichiers attribués (seuls modifiables)

- `docs/studio/STUDIO_PARCOURS.md`, `docs/studio/maquette/studio-maquette.html`, `docs/studio/maquette/controle-maquette.cjs` (uniquement s'il faut l'adapter aux écrans neufs).
- `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` (uniquement la ligne de tête citée).
- `docs/chantiers/SM-03B-STUDIO-PARCOURS-D145.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-04 — **Lancement par ORCH en autonomie** (D-147, D-148). Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée. Une proposition d'ORCH n'est jamais écrite comme une décision du propriétaire. Ne publie rien : ORCH publie la maquette. Pousse souvent.

2026-11-04 — **Étape 0** : branche créée depuis la tête de `claude/scr-integration`, SHA `282a8b406de74799bbe1d4c6dcc259e0987892ee` ; `npm ci --ignore-scripts` réussi. Lus : `CLAUDE.md`, cette fiche, demandes A et B de SM-01B, D-145, D-146, parcours, maquette, script de contrôle.

2026-11-04 — **Parcours** (`STUDIO_PARCOURS.md`) : E01 (dix méthodes d'office dans l'ordre de D-139, « aucune imposée », « Agile itératif » et « Hybride » gardées), E13 (choix de méthode, « Méthode simple » par défaut), E05 (réglage « jours de travail » / « jours du calendrier » par méthode, `durationUnit`, défaut [P] calendrier), E06 et E14 (unité suivie), E16 (Responsable de projet, étape ajoutée rattrapée sans retour, repasser en « À compléter » avec les deux décisions, clôture et bilan), §6 (D-145 ajoutée, questions fermées retirées, ARB-E-05 réglé). Plus aucun « chef de projet » ni « sur demande ».

2026-11-04 — **Maquette** (`studio-maquette.html`, 232 855 octets) : les dix méthodes passent sous « Fournies avec Project OS » (14 cartes) et au choix de méthode du projet ; bouton « Repasser en « À compléter » » sur la fiche du projet ; réglage « Durées des étapes » dans les options de la méthode (libellé de la durée suivi) ; « Responsable de projet » partout. Script de contrôle inchangé.

2026-11-04 — **Contrôle rejoué** (`node docs/studio/maquette/controle-maquette.cjs`) : **168 vérifications réussies, 0 échec** ; console propre, aucun défilement horizontal à 400 px et 1280 px, clair et sombre, `compatMode` « CSS1Compat », doctype et charset présents, 14 flèches du §60 (14/14 dans les quatre configurations), Test A (7 boutons, 5 étapes, 2 points, 3 documents), aucun mot interdit. Essais complémentaires hors script (Playwright, 400 px, console sans erreur) : galerie = 14 cartes dans l'ordre voulu et aucun « sur demande » ; choix de méthode = les dix présents ; E16 : « Non applicable » validé puis changement, puis « Repasser en « À compléter » » (l'historique garde les deux décisions) ; unité réglable dans l'éditeur d'un brouillon (le libellé passe à « jours de travail »).

2026-11-04 — **STATUS** : seule la ligne de tête (ligne 9) est changée (demande C.4 de SM-01B).

2026-11-04 — **Intégration et clôture par ORCH (D-151)** : documents seulement ; produit assemblé : typecheck, frontières, chevauchements verts ; vitest complet (seul échec permanent `formats-matrix`) ; **e2e complet 458 réussis, 0 échec**. Maquette republiée par ORCH (même adresse). Relecture par une personne toujours à faire. Chantier clos.

## Demandes au coordinateur

- Publier la maquette (ORCH) ; relecture par une personne toujours à faire (étape E du §59).
- [P] défaut « jours du calendrier » et responsable unique de l'affichage d'office des dix (SM-31) : propositions d'ORCH, à dire au propriétaire (D-146).

## Limites

- Documents seulement ; rien construit. Le script de contrôle n'a pas de vérification propre aux écrans neufs : les essais ci-dessus sont hors script et non rejoués par une autre personne.
- Le bilan de clôture n'a pas d'écran dans la maquette : la mention « compte comme fait » est un texte sur la fiche du projet.
- Les quatre références sans contenu (AgilePM, SAFe, MSP, MoP) restent des emplacements.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucun mot interdit (§4), aucune méthode DSI ni structure. Restitution : changements, contrôle de la maquette (résultats), limites.
