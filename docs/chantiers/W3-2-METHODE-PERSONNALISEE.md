# W3-2 — Méthode personnalisée, du Studio au projet migré (vague 3 de l’audit avant diffusion, D-220)

- **Branche** : `claude/w3-2-methode-personnalisee`, depuis la tête `claude/scr-integration` (`96d9dddb`). Poussée sur cette branche seule.
- **UC** : aucun UC nouveau ; parcours transversal du Studio au projet (UC-07 à UC-14, UC-20, UC-22, UC-42 ; parcours 2 de `docs/STATUS.md`).
- **Méthode (D-220)** : le parcours d’une cheffe de projet joué **par l’écran** sur l’application assemblée (Electron réel, Linux, serveur X virtuel), écrit comme essai e2e durable. Pour chaque défaut : essai rouge commité d’abord, correctif minimal (deux fichiers de `src` au plus), mutation, `npm run typecheck`, commit « W3-2 : … », push aussitôt.

## Étape 0 — le parcours et les écrans traversés

Essai : `tests/e2e/w3-2-methode-personnalisee.spec.ts` (un seul fichier, une seule application, relancée trois fois). Suivi **mot pour mot** sur `docs/guide/studio/01` à `08`.

| # | Écran / geste | Guide |
|---|---|---|
| 1 | Espace, menu **Méthodes**, bandeau **Créer une méthode** (quatre chemins) | 01 |
| 2 | Assistant **Créer ma méthode** : un Échap par erreur (confirmation, réponses gardées, focus rendu) puis sept pages, **Retour** garde les réponses, **Créer et essayer ma méthode**, essai ouvert à la création, brouillon enregistré | 01 |
| 3 | **Relance 1** : le brouillon est retrouvé | — |
| 4 | Éditeur, onglet **Étapes** : **Ajouter une étape** au clavier, renommer, **Déplacer l’étape plus tôt / plus tard** au clavier, **Ajouter un point de validation** | 02 |
| 5 | Panneau de l’étape : document attendu (obligation, point qui le demande), réunion attendue | 03 |
| 6 | **Champs du projet** (question Oui / Non), **Règles de la méthode** : règle « Si… alors… » composée dans des listes, ligne **En clair** | 04 |
| 7 | **Essayer ma méthode** : deux scénarios, écarts écrits, onglet **Cartes** (carte ajoutée, passages), fermer ne garde rien (aucun projet créé) | 05 |
| 8 | **Relance 2** : étape, document, réunion et règle retrouvés | — |
| 9 | Problèmes de la méthode, **Publier…**, note de version, publication de la 1.0.0 | 06 |
| 10 | **Nouveau projet** sur la méthode, document créé et terminé, jalon décidé | — |
| 11 | **Nouvelle version** 1.1.0 (document et réunion de plus à une étape déjà passée), publication avec **Ce qui change** | 07 |
| 12 | Fiche projet : « Ce projet suit la version 1.0.0… », **Examiner la migration vers 1.1.0** (rien d’écrit), éléments restés derrière tranchés « À compléter » / « Non applicable », **Migrer** au clavier | 08 |
| 13 | **Relance 3** : projet en 1.1.0, décisions retrouvées ; **Annuler la migration** (confirmation lue) ; nouvelle migration ; **Repasser en « À compléter »** | 08 |
| 14 | **Exporter** la version 1.1.0 signée (« Signer avec la clé de ce poste »), **Importer un fichier** : aperçu « Signé par cet ordinateur », « déjà présente à l’identique », trois fichiers refusés (introuvable, abîmé, pas un pack), puis import dans un **autre espace** : même empreinte de définition | — |

À chaque écran, l’essai balaie le texte visible et les noms accessibles (pluriel entre parenthèses, « Phase », « dérogation », apostrophe droite, clé technique, mots anglais) et vérifie l’absence de défilement horizontal en **1366 × 768**, fenêtres ouvertes comprises.

**Décor et lectures** : l’API ne sert qu’à **lire** pour prouver (liste des méthodes, projets, empreintes). Une seule préparation hors écran : `ensureTestVault` (un coffre applicatif de l’essai, parce que la clé de signature de ce poste ne se crée pas sans le trousseau du système).

## Journal (un défaut par ligne : preuve, essai, commits, mutation)

| N° | Défaut (preuve) | Essai | Commits (rouge, puis correctif) | Mutation |
|---|---|---|---|---|
| W3-2-1 | **« À vérifier À vérifier — L’étape « Demande » n’a aucun point de validation. »** dans la fenêtre de publication et l’onglet Simulation : la pastille de gravité et le nom de la règle `method_check` s’appelaient tous deux « À vérifier ». Constaté à la publication de la 1.0.0 (5 lignes) et de la 1.1.0 (6 lignes). Corrigé : la règle s’appelle « Contrôle de la méthode » (`SimulationPanel.tsx`). | `tests/unit-web/w3-2-alerte-doublon.test.ts` | `48703be4`, `f8fd07bd` | nom remis : rouge |
| W3-2-2 | **« Annuler la migration » disparaît sans dire pourquoi** : après « Repasser en « À compléter » » (le projet a changé), la ligne de l’historique n’avait plus de bouton ni de mot, alors que le guide 08 dit « possible tant que le projet n’a pas été modifié ». Corrigé : « · retour impossible : le projet a changé depuis » (`MigrationPanel.tsx`). | `tests/e2e/w3-2-methode-personnalisee.spec.ts`, étape « une décision reprise ôte l’annulation, et l’écran dit pourquoi » | `7bb87f38`, `ff7b20bf` | rouge constaté sans le correctif (même essai, même source) |
| W3-2-3 | **« Statuts : Statuts : Actions, Statuts : Réunions… »** dans l’aperçu d’un fichier de méthode créé par l’assistant (l’assistant nomme ses suites « Statuts : … » et la ligne ajoute « Statuts : »). Corrigé : le préfixe est retiré à l’affichage (`PackDialogs.tsx`). | `tests/unit-web/w3-2-apercu-statuts.test.ts` | `0ef07282`, `04f237b3` | correctif retiré : rouge |
| W3-2-4 | **Guide du Studio infidèle à l’écran** : (01, étape 6) le guide dit de cliquer sur « Enregistrer le brouillon », grisé juste après la création car déjà enregistré ; (03, 08) « état » là où l’écran dit « statut » (« dans un état « fait » », « états à faire correspondre »). Corrigé dans les trois guides. | `tests/unit/w3-2-guide-studio.test.ts` (3 essais) | essai rouge puis guides corrigés (voir le journal git, « W3-2 : guide du Studio… ») | guides remis : 3 rouges |

## Demandes (jamais corrigées ici)

- **W3-2-D1 — Confirmations par boîte du système (`window.confirm`).** « Annuler la migration » (et 16 autres gestes, dont la sortie de l’assistant avec des réponses non gardées) passent par la boîte native du navigateur intégré : titre et boutons ne sont pas ceux de l’application (anglais probable sous un système en anglais, non constatable ici : l’essai accepte la boîte par programme). Les phrases sont en français. Correctif proposé : une fenêtre de confirmation de l’application (le composant `Modal` existe), à faire par fichier et par domaine : remaniement, hors de ce lot.
- **W3-2-D2 — « Migration impossible en l’état : » en bandeau d’erreur rouge dès l’ouverture de la fenêtre de migration**, alors que la situation est normale (éléments à trancher : « 2 éléments à trancher avant de changer de version… »). Le guide 08 cite cette phrase comme message d’échec. Décision de mot et de gravité (bandeau d’information plutôt que d’erreur ?) à prendre ; non corrigé.
- **W3-2-D3 — Fiche projet après annulation** : la section « Éléments tranchés aux changements de version » reste affichée avec un titre et une liste vide tant que toutes les décisions sont hors vigueur (« Voir toutes les décisions » reste utile). Cosmétique, non corrigé.
- **W3-2-D4 — Fiche projet migré** : « Version 1.0.0 — antérieure — Examiner la migration vers 1.0.0 » propose de repasser en arrière par une migration ordinaire, à côté de « Annuler la migration ». Comportement voulu à confirmer.
- **Non reproduit** : la Demande D6 d’AUD-1 (messages en anglais de la bibliothèque de schémas pour un pack mal formé) : trois fichiers refusés (introuvable, texte, JSON étranger) et un pack mal formé à code de contrôle recalculé disent tous une phrase française.

## Ce qui n’a pas été joué (et pourquoi)

- **Compte en lecture** : la grille des droits et l’équipe complète sont en pause (confirmé par le propriétaire le 2026-11-12).
- **Fichier signé par un autre poste, signature cassée** : déjà joués par `sm35-signature-methode.spec.ts` ; non rejoués ici.
- **Rien n’a été vu par une personne, rien n’a été essayé sous Windows**. Focus visible : lu par le style calculé (contour plein de 2 px sur le champ et le bouton), pas par l’œil. Rendu : fenêtre de 1366 × 768 vérifiée par la mesure (défilement horizontal), pas par capture regardée.
- Les décors de plusieurs méthodes fournies figées et les gestes de l’éditeur hors parcours (types, statuts, vues, formulaires) relèvent d’AUD-1 / V2-1.

## Résultats (exécutés)

- `npm run typecheck` : 0 erreur.
- Essai du lot : `node scripts/run-e2e.mjs tests/e2e/w3-2-methode-personnalisee.spec.ts` : réussi (environ 15 s).
- Essais neufs : `w3-2-alerte-doublon`, `w3-2-apercu-statuts`, `w3-2-guide-studio` : réussis ; contrôle du guide (`npx vitest run guide`) : 5 fichiers, 68 essais réussis.
- **vitest complet** (`npx vitest run`, tête `04f237b3` plus le guide) : 1 500 fichiers, 1 491 réussis, 6 en échec, 3 ignorés ; **15 643 essais réussis, 19 en échec**, 147 ignorés, 1 échec attendu. Les 19 échecs sont **tous des échecs connus du conteneur** : `documents-one` (4), `formats-pieces` (1 d’intégration, 1 unitaire), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun autre.
- **e2e complet** (`node scripts/run-e2e.mjs`, build de la tête poussée, 44,0 minutes) : **588 réussis, 9 ignorés, 1 échec** : `documents-one` (connu, outils absents du conteneur). Aucun autre échec ; `f1b-signature-fichier` et `t6-inserer-colonne` ont réussi cette fois.

## Restitution

- **Statut** : lot rendu, pas « terminé » au sens de CLAUDE.md (rien vu par une personne, rien sous Windows).
- **UC couverts** : UC-07 à UC-14, UC-20, UC-22, UC-42 (parcours, pas de UC nouveau).
- **Fichiers modifiés (src)** : `src/renderer/features/studio/SimulationPanel.tsx`, `src/renderer/features/studio/PackDialogs.tsx`, `src/renderer/features/projects/MigrationPanel.tsx` (une ligne chacun). Guides : `docs/guide/studio/01`, `03`, `08`. Essais neufs : `tests/e2e/w3-2-methode-personnalisee.spec.ts`, `tests/unit-web/w3-2-alerte-doublon.test.ts`, `tests/unit-web/w3-2-apercu-statuts.test.ts`, `tests/unit/w3-2-guide-studio.test.ts`. Aucun essai existant changé, aucun contrat, aucune migration, aucune méthode fournie touchés.
- **Défauts corrigés** : W3-2-1 à W3-2-4. **Demandes ouvertes** : D1 à D4.
- **Limites** : voir « Ce qui n’a pas été joué ».
