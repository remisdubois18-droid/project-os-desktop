# Livraison X-F1 — « Mon travail » : qui décide, pour quand, et fin d'étape à décider ; protocole d'ergonomie (mandat D-288, extension F, vague 1)

Branche `claude/mandat-x-f1`, base `d826d5f7d`. UC concernés : UC-15 (cockpit, décision attendue), UC-20 (jalon de décision).
Décisions de rattachement : D-288 (mandat, extension F), R-50 Q2 et R-51 (écran d'arrivée, encarts), REV-PI-5 c et D-PIL-3
(« Ce qui me concerne »), ADR-R7 (rôle décideur : information, jamais une condition).

## Lignes du registre

| Ligne | Avant | Livré | Preuve (U unitaire, E e2e, D document) |
|---|---|---|---|
| EXT-F-2a | décision : projet et état seulement | Chaque ligne de décision dit « décideur : … » (ou « décideur non renseigné ») et « attendue le … » ; même ligne dans l'encart et dans « Voir les N éléments » (`rowMeta`, une seule fonction) | U `tests/unit-web/mandat-f-mon-travail.test.ts` ; E `tests/e2e/mandat-f-mon-travail.spec.ts` |
| EXT-F-1 | fins d'étape seulement dans « Rappels » (et seulement si la date est proche) | « Décisions à prendre » commence par la fin de l'étape courante de chaque projet à étapes : libellé du jalon, décideur attendu (rôle et personne), date prévue, points obligatoires restants ; la ligne ouvre « Étapes et jalons ». Lu de `phases.overview` sans nouveau calcul | U, E |
| EXT-F-2b | décideur absent de « Ce qui me concerne » (D-PIL-3) | Choix de la session, à confirmer : en « Ce qui me concerne », les décisions et fins d'étape dont la personne est le décideur s'ajoutent à l'encart « Décisions à prendre » seulement ; affichage seulement | U, E |
| EXT-F-4a | aucun protocole à trois profils | `docs/chantiers/mandat-autonomie/PROTOCOLE-ERGONOMIE-F.md` : parcours de l'auteur de méthode, du chef de projet, du décideur ; questions d'ouverture ; grille (abandons, erreurs, ressaisies, pertes de contexte) ; critères ; parcours automatisé séparé de l'essai humain. **Essai humain : à qualifier** | D |
| S33-c | aucun | Parcours D du même protocole (nouvel agent, compte limité, clavier, zoom, petit écran ; refus, annulation, erreur). **À qualifier** | D |

## Changements visibles (justifiés et testés)

- « Décisions à prendre » : la ligne secondaire d'une décision passe de « Projet · État » à « Projet · État · décideur : X ·
  attendue le JJ/MM/AAAA » (EXT-F-2a). Sans décideur : « décideur non renseigné » ; sans date : rien.
- Projet à étapes : une ligne de plus en tête de l'encart (« Validation du cadrage », « Projet · fin d'étape à décider ·
  décideur : X (Sponsor) · attendue le … ») ; le nombre de l'encart la compte. Rôle non attribué : « décideur : Sponsor, non
  attribué » ; méthode sans rôle décideur : « décideur non désigné par la méthode » ; date absente : « date non planifiée ».
  La ligne n'a pas d'attribut `data-item-ref` (ce n'est pas un élément) : « Voir les N éléments » reste la liste des éléments.
- Compte qui ne lit pas les étapes, ou lecture en échec : note dans l'encart (« Fins d'étape non affichées pour 1 projet :
  votre compte ne lit pas les étapes. » / « … (erreur). »). Ni compté comme lecture sautée du contenu, ni appel refusé (droit lu
  sans trace avant l'appel). Droit absent : `mineCoverage.rights` vrai, donc la note « « Ce qui me concerne » ne couvre que ce
  que votre compte peut lire » s'affiche en « Ce qui me concerne ». Lecture en échec : `mineCoverage.errors` vrai (ajouté après
  relecture), mais l'écran n'affiche pas `coverage.errors` (inchangé) : à l'écran, l'échec n'est dit **que** par la note de
  l'encart (« (erreur) ») ; la note générale « … n'a pas pu être lu en entier (erreur) » ne le compte pas (elle suit `failed`).
- Une personne décideur d'une décision ou d'une fin d'étape affichée arrive sur « Ce qui me concerne » au lieu de « Tous mes
  projets » avec la note de repli (avant : la note disait que rien ne la concernait).
- Guide `docs/guide/04-projets-vues.md`, § « Mon travail : À faire cette semaine » : un paragraphe ajouté.

Aucun contrat (`src/core/contracts/api/*`) ni aucune migration. Aucune bibliothèque nouvelle. `designatedOn`, la grille des
droits et `mine.itemIds` sont inchangés. Le chargement des autres appelants (`loadMyWork()` sans `stageExits`) garde sa suite
d'appels : seul l'écran lit `phases.overview`.

## Choix de la session, à confirmer

1. **EXT-F-2b / D-PIL-3** (question au propriétaire de la cartographie) : les décisions dont la personne est seulement le
   décideur entrent dans « Ce qui me concerne », **encart « Décisions à prendre » seulement**, et décident du mode d'arrivée.
   `hasMine` (désignation) et la définition de la grille (D-PIL-3, Q-DES b) sont inchangés ; le retrait est local (`deciding`,
   `hasDeciding`, filtre `exits` de `scopeWork`).
2. Reconnaissance du décideur : décision — champ du rôle `assignee` égal au nom exact de la personne (comparaison de
   `designatedOn`, sans casse ni espaces normalisés) ; fin d'étape — compte du rôle s'il en porte un et que la personne a un
   compte (équipe), sinon nom exact.
3. Fin d'étape « à décider » = étape courante encore active d'un projet actif, quelle que soit sa date (pas seulement proche ou
   dépassée comme dans « Rappels »). Les points de validation obligatoires restants sont comptés sur la ligne, pas listés.
4. Copie partielle d'un projet : aucune lecture des étapes, aucune ligne, rien de « non lu » (comme la Recette), même si les
   droits propres de la copie accordent `phases.overview`.

Questions du suivi touchées : Q3 (décideur imposé) — non tranchée ici : la ligne affiche le décideur attendu comme information
(ADR-R7) ; Q12 (moyens de recette) — l'essai humain du protocole attend des personnes réelles et un poste Windows.

## Vérifications exécutées

- Rouge sur la base (`src/renderer/features/my-work` remis à `d826d5f7d`, essais de la tranche gardés) : unitaires 11 échecs
  sur 12 (le seul réussi vérifie que les autres appelants gardent leur suite d'appels) ; e2e `mandat-f-mon-travail.spec.ts`
  1 échec sur 1 (le décideur arrivait sur « Tous mes projets »).
- Vert sur la branche : `npm run typecheck` sans erreur ; `tests/unit-web/mandat-f-mon-travail.test.ts` 12 sur 12 ; voisins
  (`pil-mon-travail-moi`, `ux-mon-travail-liste`, `mt-semaine-encart`, `aud-3-chargeurs`, `aud-3-filtres-accents`,
  `audit-identity-copies`, `f3d-ecrans`, `g46-filtres-ligatures`, `tl3-personne`, `ux-changement-compte`, `ux-lecture-limitee`,
  `ux-mon-travail-copie`, `ux-sortie-ecran`, `v2-6-personnaliser-encarts`, `tests/integration/tl1-securite-designation`)
  15 fichiers, 96 sur 96 ; e2e `mandat-f-mon-travail.spec.ts` 1 sur 1 ; e2e voisins `pil-mon-travail`, `ux-mon-travail-liste`,
  `ux-personnalisation`, `mt-semaine-encart`, `uc08-lecture-limitee`, `pil-champ-personne`, `w4-6-listes-vides`,
  `t10-comptes-limites`, `pil-voir-tout` : 13 sur 13 ; `lint:boundaries` conforme ; `lint:overlaps` aucun chevauchement.
- Mutations (l'essai unitaire rougit à chaque fois, puis restauration) : décideur retiré de la ligne ; étape courante sans
  contrôle « active » ; compte du rôle ignoré ; mode d'arrivée sans le décideur ; étapes lues sans le droit ; décideur comparé
  sans la casse ; échec de lecture des étapes tu. Aucune mutation e2e jouée (coût de construction) : les règles sont tenues par
  l'unitaire, le parcours par l'e2e.
- Parcours d'écran (e2e) : geste du chef de projet et du décideur ; donnée manquante (rôle retiré, date effacée) ; accès limité
  (compte sans lecture des étapes : aucune ligne, note, aucun refus au Journal). Panne de lecture (`phases.overview` en
  erreur) : couverte par l'unitaire seulement (ligne absente, note « (erreur) », `mineCoverage.errors`).

## Reprise après relecture indépendante (2026-12-07)

Aucun bloquant. Quatre réserves, toutes jugées justes et appliquées :

| Réserve | Constat vérifié | Suite |
|---|---|---|
| Copie partielle non testée | Mutation MA (`if (phased && !project.copy)` → `if (phased)`) : les essais de la tranche restaient verts | Essai « copie partielle (choix 4) » : projet `copy: true`, droit `phases.overview` accordé, `stageExits` ; aucun appel `phases.overview`, `exits` vide, `exitsUnread` absent, aucune ligne en « Ce qui me concerne ». MA le rougit |
| Chargement dépassé non couvert sur le chemin de l'écran | Les essais de changement de compte appellent `loadMyWork()` sans `stageExits` ; mutation MG (retrait de `rights.ensureCurrent()` avant `phases.overview`) restait verte | Deux essais avec `stageExits` : écran quitté (`cancelMyWork`) juste après la dernière lecture avant les étapes → `SupersededLoadError`, aucun `phases.overview` ; relecture qui dépasse le chargement → un seul `phases.overview` (celui de la relecture). MG les rougit |
| Nombre de l'encart non testé | Mutation `count={rows.length}` : l'e2e restait vert | L'e2e lit `.cockpit-count` de « Décisions à prendre » : Bruno 2 en « Ce qui me concerne » (1 décision + 1 fin d'étape), 3 en « Tous mes projets » ; Carla (sans les étapes) 1 puis 2. Mutation rejouée avec construction : rouge (« Expected 2, Received 1 ») |
| Note plus forte que le code (`mineCoverage` en cas d'erreur) | Exact : seul `exitsUnread === 'rights'` entrait dans `mineCoverage` | Défaut corrigé, essai rouge d'abord (`{ errors: false }` reçu) : `errors` compte aussi `exitsUnread === 'error'` (data.ts, une condition de plus). Note corrigée : à l'écran, l'échec reste dit seulement par la note de l'encart |

Vérifications de la reprise : `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ; vitest ciblés (la tranche et
les 15 fichiers voisins listés plus haut) 16 fichiers, 112 sur 112 ; e2e `mandat-f-mon-travail.spec.ts` et `pil-mon-travail.spec.ts`
2 sur 2 après construction. Mutations MA, MG (unitaire) et du nombre (e2e) jouées, rouges, puis restaurées (`git diff` vide sur
le fichier muté avant la suite).

## Limites et points ouverts

- **Essai humain non joué** (EXT-F-4a, S33-c) : aucune personne réelle disponible ; résultat « à qualifier ». Le protocole dit
  ce qui est vérifié automatiquement et ce qui ne l'est pas (§ 2 et § 8).
- « Quel jalon risque de glisser » reste hors de « Mon travail » (EXT-F-3, après L1-A).
- Vérifié sous Linux seulement (Electron assemblé) ; Windows à qualifier.
- La décision de jalon elle-même n'est pas prise depuis « Mon travail » : la ligne ouvre « Étapes et jalons », où la décision
  reste un geste humain.
