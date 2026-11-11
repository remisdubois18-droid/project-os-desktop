# SM-31 et SM-32 — Méthodes de référence 1 et 2 (nouvelles versions 2.0.0)

Lots du Studio de méthodes lancés par ORCH (D-205, tête `312516b5`, 2026-11-11), tenus par une seule session sous Sonnet.
Branche : `claude/sm-31-32-methodes-reference` (créée depuis la tête extraite, poussée sur elle seule).
Modèle de fiche : `SM-22-STUDIO-REGLES.md`. Plan : `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md` (SM-31 et SM-32) ;
sources, marques et licences : `docs/studio/phase0/ARBITRAGE.md` (Q-STU-1, § « Méthodes de référence : sources consultées »).

**UC** : UC-04 (méthodes), UC-12 et UC-13 (points de validation, publication), UC-20 à UC-22 (documents, réunions attendus) par leur seul usage dans
les nouvelles méthodes ; aucun UC nouveau.

## Étape 0 — état réel du code (relevé le 2026-11-11) [V lu ou exécuté]

- `src/core/methods/library/` : 8 fichiers `*-1.0.0.ts` + `index.ts` (liste `METHOD_LIBRARY`, 8 entrées). Aucune version 2.0.0.
- Empreintes épinglées des huit 1.0.0 : `tests/unit/stu-bibliotheque.test.ts` (`FROZEN`, 8 entrées). Les versions fournies du noyau ne sont pas concernées
  (`builtin-frozen.test.ts` porte les `builtin.*`) ; l'ordre de la liste n'est pas contrôlé par un essai.
- Format v2 : `src/core/contracts/method-v2.ts` (points de validation `phases[].points`, `deliverables`, `expectedMeetings`, `conditionalRules`, `projectCriticality`,
  `durationUnit`) ; contrôles croisés bloquants : `src/core/domain/method-validation.ts` (`crossCheckV2`, l. 540 et suivantes) ; liste « à vérifier » non
  bloquante : `src/core/studio/milestone-editing.ts` (`methodChecks`).
- Barre de publication et d'import « zéro bloquant » : `src/backend/modules/core/methods.ts` (`barIssues`, `importDefinition`, `assertLibraryDefinition`,
  `publish`), SM-04. L'import d'une entrée `pret.*` n'accepte que le contenu exact de `METHOD_LIBRARY` (`matchesLibrary`).
- Un document est « fourni » par un élément qui le porte (`methodElement`) dans un état de catégorie « fait » (`obligations.ts`, D-139 Q-FOURNI) ; le document
  attendu ne lit pas le champ « nature » : une 2.0.0 qui demande un document remplace donc le prérequis par nature de la 1.0.0 (sinon double demande).
- Qui lit `METHOD_LIBRARY` : `core/studio/gallery.ts:314` (`find` de la **première** entrée d'une clé : la carte « Fournies » décrit cette entrée),
  `core/studio/library.ts`, `LibraryDialog.tsx` (liste toutes les entrées), et des essais (`stu-bibliotheque`, `sm12-galerie`, `sm13-lecteur`, `sm15`, `sm16`,
  `stu-depart`, `sm13-controles-croises`).
- Essais qui comptent les méthodes fournies : `tests/unit/sm15-criticite.test.ts` (« les 19 méthodes fournies », aucune criticité), `stu-bibliotheque` (8) ;
  les autres essais itèrent sur `METHOD_LIBRARY` sans compte.
- Branches non intégrées (`git fetch --all --prune`, 2026-11-11) : aucune ne touche `src/core/methods/library/**` (historique des fichiers sur toutes
  les branches : seules les branches STU, déjà intégrées). SM-36 (AgilePM, SAFe) n'a pas encore de branche : ajouts de lignes à `index.ts` attendus, ORCH fusionne.
  SM-26 tient `core/phases.ts`, `obligations.ts`, `project-migration.ts` : non touchés.
- Environnement : dépendances installées par `npm ci` (absentes au départ) ; l'e2e Electron est un échec connu du conteneur seulement pour les essais listés par ORCH.

## Critères, un par un (ceux de SM-31, repris par SM-32)

1. **1.0.0 intactes**, mêmes empreintes : essai de comparaison aux empreintes épinglées des huit versions (déjà dans `stu-bibliotheque`) + essai neuf dédié qui relit les
   six 1.0.0 et le contenu 2.0.0 comme deux objets distincts (aucune référence partagée mutable) ; aucun fichier `*-1.0.0.ts` modifié (`git diff --stat`).
2. **Chaque 2.0.0 : 0 bloquant** à `validateMethodDefinition`, aux bornes d'écriture (`methodBoundIssues`), à `moduleBlockIssues` et `barIssues` (barre de publication) ;
   **export puis import** dans un espace vide : même empreinte (`studio.exportPack`, `studio.readPack`, `studio.importPack`, essai d'intégration). Visé en plus :
   `methodChecks` vide (aucun « à vérifier »), zéro alerte de simulation.
3. **Nom et phrase de marque relus** : PRINCE2® 7, PMBOK® Guide 8e édition, ITIL® selon Q-STU-1 ; aucun logo ni badge ; aucune marque hors nom et description ; relecture au journal.
4. **Projets sur 1.0.0 continuent** : essai d'intégration (projet créé sur 1.0.0, 2.0.0 ajoutée à l'espace, le projet garde sa 1.0.0, ses éléments, son avancement).
5. **Relecture indépendante** par un agent Sonnet sans cette fiche : aucun texte de manuel ; résultat consigné ci-dessous.
6. (plan SM-31 (6), hors brief d'ORCH de ce lancement) visibilité d'office dans la galerie : **non fait ici**, voir Demandes.

## Contenu de chaque 2.0.0 [P : propositions réversibles, valeurs d'exemple]

Principe : on part de la 1.0.0 (contenu rédigé par nous, déjà relu), on met à jour la mention d'édition et on ajoute le format v2 **là où il sert** :
documents attendus (remplacent les prérequis « nature du document »), réunions attendues, points de validation « pour information » ou « obligatoire ».
**Aucune règle de la méthode (`conditionalRules`) ni criticité** : aucune ne sert ces méthodes sans règle métier inventée (décision : s'en abstenir, proposition).
Les clés d'étape, de type et de champ restent celles de la 1.0.0 (continuité pour SM-26). Durée d'étape : `durationUnit` absent (jours du calendrier, D-136 (3)).

| Clé | 2.0.0 : nom | Marque (phrase de tête) | Édition et statut de vérification |
|---|---|---|---|
| `pret.etapes` | Étapes contrôlées (inspirée de PRINCE2® 7) | « PRINCE2® est une marque déposée de PeopleCert ; … ni affiliée ni approuvée ni certifiée par PeopleCert » | 7e édition (2023) vérifiée indirectement, jamais lue ; structure publique de haut niveau seulement ; noms de processus non revérifiés |
| `pret.cinq_temps` | Management de projet (inspirée du PMBOK® Guide, 8e édition) | « PMBOK® est une marque déposée du Project Management Institute, Inc. ; … » | 8e édition (nov. 2025) d'après des tiers et une page vue par un moteur ; noms des domaines **non vérifiés** : aucun n'est cité |
| `pret.iterations_courtes` | Scrum : itérations courtes | aucune marque déposée ; source citée : Guide Scrum 2020 (Schwaber, Sutherland), CC BY-SA 4.0, **aucun texte repris** (D-145) | Guide 2020 ; l'Expansion Pack 2025 non étudiée |
| `pret.flux` | Kanban : flux continu | aucune ; « inspirée des pratiques Kanban » | aucune édition de référence consultée, dit tel |
| `pret.cycle_v` | Cycle en V | aucune | modèle générique, aucune norme consultée, dit tel |
| `pret.services` | Services et changements (inspirée d'ITIL®) | « ITIL® est une marque déposée de PeopleCert ; … » | ITIL 4 (2019) connu ; ITIL 5 annoncée par des tiers : **non vérifiée**, non reprise dans le produit |

Éléments v2 par méthode (détail dans les fichiers, relevé final au journal) : documents attendus aux sorties d'étape (dont ceux de la 1.0.0 qui étaient des prérequis par nature),
réunions attendues (comité, revue) rattachées à l'étape, et des points « pour information » (adaptation de la méthode, personnes concernées pour PRINCE2 ; revue du flux pour Kanban, etc.).
Une réunion obligatoire n'est attachée qu'à une sortie d'étape (toujours « obligatoire »), jamais à un point « pour information » (ARB-I-08, `crossCheckV2`).

## Fichiers attribués (D-205)

- Neufs : `src/core/methods/library/{etapes,cinq-temps,iterations-courtes,flux,cycle-v,services}-2.0.0.ts`.
- Ajouts de lignes seulement : `src/core/methods/library/index.ts` (imports, six entrées, exports, commentaire d'ordre).
- Essais neufs : `tests/unit/sm31-methodes-reference.test.ts`, `tests/integration/sm31-export-import.test.ts`.
- Essais existants mis à jour **pour les comptes** seulement : `tests/unit/stu-bibliotheque.test.ts` (empreintes 2.0.0 épinglées, 14 entrées),
  `tests/unit/sm15-criticite.test.ts` (« 19 » devient 25 méthodes fournies), et tout essai qu'un compte fait échouer (au journal).
- Cette fiche et `docs/chantiers/SM-31-32-RELECTURE.md` (résultat de la relecture indépendante).

## Jamais

- Modifier un fichier `*-1.0.0.ts`, `agile-1.0.0.ts` ou `hybride-1.0.0.ts` (D-145) ; changer une empreinte épinglée.
- Toucher aux contrats (`src/core/contracts/**`), à `core/phases.ts`, `obligations.ts`, `project-migration.ts` (SM-26), à `gallery.ts`, à `methods.ts` du backend.
- Copier un texte, un tableau, un schéma, un logo d'un manuel ; reproduire une source payante ; citer un nom de domaine ou de processus que nous n'avons pas vérifié.
- Écrire une règle propre à une organisation ; réintroduire `Expression_Besoin` ; employer « dérogation » (« exception justifiée »), « (s) », l'apostrophe droite dans un texte neuf.
- Publier une 2.0.0 dans un espace réel (D-139, ARB-R-11 : pas de v2 publiée avant SM-34) : elles sont des entrées de la bibliothèque, ajoutées sur demande seulement (Q-STU-6).
- Annoncer « terminé » sans vitest complet, e2e complet et relecture indépendante consignée.

## Journal

- **Essais rouges d'abord** (commit « essais rouges ») : `tests/unit/sm31-methodes-reference.test.ts` et `tests/integration/sm31-export-import.test.ts`.
  Constat avant tout code : `npx vitest run` des deux fichiers → 46 rouges, 19 verts. Raison des rouges : « `pret.x@2.0.0` : expected undefined to be defined » (la 2.0.0 n'existe pas) ;
  les 19 verts sont les contrôles « 1.0.0 intactes » (vrais d'avance : ils protègent contre une régression, mutation notée plus bas). `npm run typecheck` : 0.

- **Code** : six fichiers `*-2.0.0.ts` (formatVersion 2, documents et réunions attendus, points « pour information » ; documents attendus à la place des prérequis par nature de la 1.0.0 ;
  aucune règle, criticité ni unité de durée), six entrées ajoutées **à la suite** dans `index.ts` (donc `gallery.ts` décrit encore la 1.0.0 : voir Demande 1).
- **Essais verts à l'écriture, mutation constatée rouge puis annulée** : 1.0.0 de `flux` modifiée (2 rouges) ; nom PRINCE2 sans « 7 » (2 rouges) ; apostrophe droite dans un libellé
  (1 rouge) ; réunion obligatoire rattachée à un point « pour information » (6 rouges) ; clé `conditionalRules` ajoutée (2 rouges) ; phrase « aucun manuel n'a été lu » retirée (2 rouges).
- **Essais existants mis à jour** : `stu-bibliotheque` (unit : 14 empreintes ; intégration : une 2.0.0 ajoute des contrôles de sortie), `sm02-reference` (25 méthodes, six fichiers de référence
  ajoutés à `tests/fixtures/studio-reference/` avec leurs lignes d'`ECARTS.md`, script `regenerer-reference-studio.mjs`), `sm06` et `sm24` et `sm15` (25), `sm13-lecteur`, `sm13-contrat-v2`, `sm14`
  (témoins « format 1 » : limités aux méthodes au format 1, 19).
- **Relecture indépendante** : `SM-31-32-RELECTURE.md` (aucun texte de manuel reconnu ; limites dites).
- `npm run typecheck` : 0 ; `lint:boundaries` : conforme ; `lint:overlaps` : « aucun chevauchement trouvé ».

## Résultats finaux (conteneur Linux, 2026-11-11) [V exécuté]

- `npx vitest run` complet : **15 135 réussis, 19 échoués, 147 ignorés** ; 1 377 fichiers réussis, 6 échoués : uniquement les échecs connus du conteneur
  (`documents-one` 4, `formats-pieces` 1 + 1 unit, `one-wasm-component` 10, `one-wasm-parity` 2, `formats-matrix` 1). Aucun échec dans un essai de ce lot ni dans un essai touché.
  (Avant les mises à jour de comptes : 34 échecs, dont 15 de ce lot, corrigés ensuite ; cause : comptes de 19 méthodes, empreintes à épingler, fichiers de référence SM-02.)
- `node scripts/build.mjs` : réussi. `node scripts/run-e2e.mjs` complet : **521 réussis, 4 échoués, 7 ignorés** (40,9 min), avant la correction des sélecteurs :
  `documents-one` (échec connu), `f1b-signature-fichier` (réussi ensuite à la relance seule : intermittent, étranger au lot), `stu-bibliotheque` et `stu-depart` (sélecteurs devenus ambigus :
  deux entrées par clé dans le dialogue « Méthodes prêtes à l'emploi », 8 → 14). Ces deux essais e2e corrigés (`.first()`, compte 14, « Scrum » proposé une fois de plus) et relancés seuls : 4 réussis.
  **Limite** : l'e2e complet n'a pas été relancé en entier après cette correction.
- **Constat produit** : le dialogue liste deux cartes de même nom pour une clé (1.0.0 et 2.0.0), sans mention de version sur le bouton « Ajouter à l'espace » : à traiter avec l'affichage d'office (Demande 1).
- Rien n'a été vu par une personne ; rien n'a été exécuté sous Windows.

## Demandes à ORCH

1. **Visibilité d'office (plan SM-31 critère (6), D-145)** : non faite. `gallery.ts:314` décrit la première entrée d'une clé : la 2.0.0 est ajoutable depuis « Méthodes prêtes à l'emploi » (le dialogue
   liste toutes les entrées) mais la carte « Fournies » montre la 1.0.0. Afficher la 2.0.0 d'office demande de toucher `gallery.ts` (hors fichiers attribués) : à attribuer.
2. **Fusion avec SM-36** : `index.ts` (imports, entrées, exports), `stu-bibliotheque` (empreintes, 14 → 16), `sm02-reference` (ATTENDUES, 25 → 27) et ses fichiers de référence, `sm06`, `sm24`, `sm15`, `sm13-lecteur` : comptes à additionner.
3. **Reformulations facultatives** relevées par la relecture (catégories de changement de `pret.services`, intitulés d'artefacts de `pret.cinq_temps`) : à demander si le propriétaire veut s'éloigner davantage des référentiels.
4. **Marques et éditions non vérifiées** (propriétaire ou conseil juridique, ARBITRAGE) : mention de marque (n° 20 de `POINTS_A_VALIDER_LICENCE.md`), 7e édition de PRINCE2, 8e édition du PMBOK (novembre 2025), édition d'ITIL, Expansion Pack de Scrum.
5. **Aucune v2 publiée dans un espace réel** (ARB-R-11, avant SM-34) : les 2.0.0 sont des entrées de la bibliothèque, ajoutées sur demande.
6. **Proposition réversible** : aucune règle de la méthode, criticité ni unité de durée dans ces méthodes ; à reprendre si le propriétaire en veut.

## Clôture (ORCH, 2026-11-11)

SM-31 et SM-32 intégré et clos par l'intégration g39 (D-206) ; résultats, correctifs d'intégration, réponses aux Demandes et points ouverts : D-206.
