# Consigne de la tranche ch-rd-m (mandat D-288, D-294)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (historique complet, feuilles de style, méthode).

- Branche : `claude/mandat-ch-rd-m`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/ch-rd-m.md`.
- Taille : L (deux étapes, un commit chacune au moins).

**Décision du propriétaire D-294, réponse à un choix (2026-12-08) :** « Oui, méthodes fournies (Recommandé) ». Question posée : les
méthodes fournies avec Project OS n'ont pas de type « Réserve » ; le suivi automatique des réserves (D-293 Q27 : réserves préremplies,
tâches au Kanban, tout lié) ne marche donc qu'avec une méthode faite au Studio. Option retenue : une nouvelle version des méthodes
fournies avec un type « Réserve » ; les nouveaux projets l'ont d'office ; un projet existant l'a s'il passe à la nouvelle version.

Ta base contient la tranche ch-rd intégrée (geste « Suivre ces réserves… », `src/core/quality/reserve-follow.ts`,
`src/renderer/components/reserve-follow.tsx`). Le cadrage de la coordination (lecture seule sur `4aad8936c`) est repris ici ; les
numéros de ligne ont pu glisser : revérifie-les.

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Périmètre.** Les dix méthodes de la bibliothèque **et** `builtin.phases` (fournie d'office à chaque espace : c'est elle qui rend
  vrai « les nouveaux projets l'ont d'office »). `builtin.simple`, `blank` et `board` n'ont pas d'étape : hors tranche.
- **Q-STU-6 gardée.** La bibliothèque n'est jamais installée d'office : l'administrateur ajoute la nouvelle version depuis
  « Méthodes prêtes à l'emploi… ». Le guide le dit. La carte « Fournies » de la galerie qui ajoute la 1.0.0 (limite connue, D-145)
  n'est pas changée.
- **Contenu minimal**, identique à l'exemple du Studio : un type « Réserve », sans vue, sans point, sans contrôle de clôture, sans
  trait `action`, avec un champ de description seulement (la personne et l'échéance sont sur l'action qui lève la réserve).
- **Aucun bloc qualité complet** : seul le rôle « réserves » (`modules.quality = { reserves: { typeKey: 'reserve' } }`), même pour
  le Cycle en V (pas de matrice ni de campagnes ajoutées).
- **Aucune règle propre à une organisation** ; le pack Exempleville n'est pas touché.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Réserves suivies dès la méthode fournie : type « Réserve » dans les méthodes prêtes à l'emploi et la méthode par phases ».

**Geste.** Claire crée un projet « Méthode par phases » (ou une méthode de la bibliothèque, après son ajout en nouvelle version), valide
un point « avec réserves » : la fenêtre « Suivre ces réserves ? » s'ouvre d'office, sans passer par le Studio. Pour un projet existant,
l'avis non modal lui dit quelle version de la méthode porte le type « Réserve » et où changer de version.

**Lignes couvertes.** D-293 Q27 sans Studio ; UC-04 (méthodes prêtes à l'emploi), UC-14 (changement de version), UC-16 (réserves).

## 2. Fichiers attribués

**Étape 1 — bibliothèque, dix versions** (modèle D-271 : `2a84882a5`, `d15a6948c`, `55d24d2e6` ; CH-217, CH-219) :
- `src/core/methods/library/{etapes,cinq-temps,iterations-courtes,flux,cycle-v,services}-2.3.0.ts` (neufs) ;
- `src/core/methods/library/{agile,agilepm,safe,hybride}-1.3.0.ts` (neufs) ;
- `src/core/methods/library/index.ts` (dix imports, dix entrées à la fin, dix exports) ;
- `tests/fixtures/studio-reference/**` (dix JSON neufs, dix lignes d'`ECARTS.md`, par `scripts/fixtures/regenerer-reference-studio.mjs`) ;
- attentes rendues fausses seulement (nombres, listes, empreintes) :
  `tests/unit/{stu-bibliotheque,bibliotheque-registre-documents,bibliotheque-mots-budget,sm24-controles,sm13-lecteur,sm15-criticite,sm13-contrat-v2,sm14-points-domaine,sm36-methodes,mandat-doc-b3-livrables}.test.ts`,
  `tests/unit-web/e-methode-mots.test.ts`, `tests/integration/{sm02-reference,sm06-changement-version}.test.ts`,
  `tests/e2e/{stu-bibliotheque,bibliotheque-mots-budget,bibliotheque-registre-documents}.spec.ts` ;
- `tests/unit/mandat-j2b-preuve.test.ts` (l. 120-121 seulement : viser `deliverables[].evidence.reserves` au lieu de la chaîne
  `"reserves"` entière, que le bloc qualité contient désormais) ;
- `tests/unit/mandat-ch-rd-m-methodes.test.ts`, `tests/integration/mandat-ch-rd-m-methodes.test.ts`,
  `tests/e2e/mandat-ch-rd-m-methodes.spec.ts` (neufs).

**Étape 2 — `builtin.phases` 1.4.0** (1.1.0 et 1.2.0 sont réservées : `builtin/phases.ts:1-18`) :
- `src/core/methods/builtin/phases-1.4.0.ts` (neuf), `src/core/methods/builtin/phases.ts`, `src/core/methods/builtin/index.ts` ;
- `tests/unit/builtin-frozen.test.ts` ; la référence du Studio de `builtin.phases@1.4.0` ; les mêmes nombres que l'étape 1, plus un ;
- `tests/e2e/phases.spec.ts` (l. 58-64 : la fenêtre s'ouvre d'office après « Validé avec réserves » ; « Ne rien suivre », puis la
  suite ; capture `12-phases` revue) ;
- `tests/e2e/mandat-ch-rd-reserves.spec.ts` (cas (e) seulement : il emploie une méthode non éligible épinglée, par exemple
  `builtin.phases` `methodVersion: '1.3.0'`) ;
- `tests/unit-web/mandat-ch-rd-ecrans.test.ts` et `tests/integration/mandat-ch-rd-reserves.test.ts` : attentes rendues fausses
  seulement.

**Étape 3 — avis d'un projet existant** :
- `src/core/quality/reserve-follow.ts` (motif `NO_RESERVE_TYPE` et une fonction pure qui trouve, parmi les versions publiées de la
  même clé, la plus récente qui rend `followTypes(def).ok`) ;
- `src/renderer/components/reserve-follow.tsx` (l'avis non modal seulement : « La version 2.3.0 de cette méthode a un type
  « Réserve » : changez de version depuis … pour suivre vos réserves. », avec le nom exact du geste de changement de version) ;
- leurs essais `tests/unit/mandat-ch-rd-reserves.test.ts` et `tests/unit-web/mandat-ch-rd-ecrans.test.ts` (cas ajoutés).

**Documentation** :
- `docs/guide/03-methodes-studio.md` (versions de la bibliothèque) ;
- `docs/guide/05-phases-jalons.md` (§ « Suivre les réserves une à une » et § « La recette » : les méthodes fournies portent le
  type « Réserve » dans leur nouvelle version ; l'administrateur ajoute la version de la bibliothèque ; un projet existant change de
  version pour l'avoir ; l'onglet « Recette » apparaît ; une réserve « Bloquante » compte dans les blocages) ;
- `docs/chantiers/mandat-autonomie/livraisons/ch-rd-m.md` (neuf).

## 3. Fichiers en lecture seule et passages à demander

- Tout le reste. En particulier `src/core/quality/config.ts`, `src/core/quality/insert.ts` (modèle du type d'exemple),
  `src/core/studio/gallery.ts`, `src/backend/modules/core/methods.ts`, `projects.ts`, `migration.ts`, `MigrationPanel.tsx`.
- Un essai hors de cette liste devient faux : n'y touche pas ; écris le passage dans ta note (fichier, ligne, attente, raison).
- Règle de la coordination (CH-142) : un seul lot de versions à la fois par clé. Aucun autre n'est ouvert.

## 4. Instructions d'implémentation

### 4.1 Contenu d'une nouvelle version

Recopie exacte de la dernière version (`library/<nom>-2.2.0.ts` ou `-1.2.0.ts`, `builtin/phases-1.3.0.ts`). Seuls changent :
- `version` et l'en-tête de commentaire (D-294, D-293 Q27) ;
- un type `reserve` : libellé « Réserve », pluriel « Réserves », préfixe `RS`, `traits: []`, statuts `reserve`, champ `description`
  (texte long) et rôle `description` ; description du type sans « (exemple, à valider) » : ce n'est plus un exemple du Studio ;
- un jeu de statuts `reserve` : `ouverte` (« Ouverte », actif, initial), `bloquante` (« Bloquante », actif, `blocked: true`),
  `levee` (« Levée », terminé) ; aucune transition (statuts libres, comme l'exemple du Studio) ; libellé du jeu sans le mot
  « États » (garde SM-27) ;
- `modules.quality = { reserves: { typeKey: 'reserve' } }`.

Rien d'autre : ni vue, ni point, ni contrôle de clôture, ni trait `action` sur la réserve (`byTrait('action')` prend le premier type
à trait `action`). Numéros : 2.3.0 (`etapes`, `cinq_temps`, `iterations_courtes`, `flux`, `cycle_v`, `services`), 1.3.0 (`agile`,
`agilepm`, `safe`, `hybride`), 1.4.0 (`builtin.phases`).

Formats : garde le format de la version source (1 pour `agile`, `hybride` et `builtin.phases`, 2 pour les autres).

### 4.2 Effets à mesurer et à écrire dans la note

- L'onglet « Recette » apparaît (blocs « Réserves » et « Réserves des décisions de jalon » ; ni campagnes, ni matrice, ni
  « Préparer »).
- Une réserve « Bloquante » entre dans les blocages du tableau de bord, des rapports et du portefeuille.
- « Réserve » apparaît dans « Créer un autre type d'élément ».
- La liste `reserves_suivies` du PV de mise en production reste « à remplir » (elle se relie par un autre nom) : limite écrite,
  aucun renommage.
- Les actions créées comptent dans les prérequis existants (« Aucune action ne reste ouverte »), comme dans ch-rd.
- Un poste plus ancien en équipe : il accepte l'ajout de la bibliothèque au rejeu ; il **refuse** un projet créé en
  `builtin.phases` 1.4.0 (« Ce poste doit être mis à jour pour créer ce projet. ») : limite écrite, sans effet en V1 (D-289).
- `pret.hybride` a deux types d'action au Kanban : la fenêtre offre le choix (« Tâche » d'abord).

### 4.3 Avis d'un projet existant (étape 3)

Une fonction pure du noyau prend la définition du projet et les versions publiées de la même clé, et rend la plus récente qui
rend `followTypes(def).ok`, ou rien. L'avis non modal la nomme, avec le geste exact de changement de version (lis
`MigrationPanel.tsx` pour son nom). Sans version éligible publiée dans l'espace : l'avis d'aujourd'hui, inchangé, plus « Une
version plus récente de cette méthode est fournie avec Project OS : l'administrateur peut l'ajouter depuis « Méthodes prêtes à
l'emploi… » » quand la bibliothèque en a une. Aucune écriture.

## 5. Recette

**Essais rouges d'abord.**

**Unitaire** `tests/unit/mandat-ch-rd-m-methodes.test.ts` :
- différence exacte avec la source, pour chacune des onze versions : version, en-tête, un type, un jeu de statuts, le bloc, rien
  d'autre ;
- `followTypes(def).ok` vrai pour les onze nouvelles, faux pour toutes les anciennes ;
- validateurs (contrat, bloc qualité) et simulation sans alerte ;
- empreintes épinglées ;
- la fonction de l'étape 3.

**Intégration** `tests/integration/mandat-ch-rd-m-methodes.test.ts`, par clé :
- ajout par `methods.importDefinition` (bibliothèque) ou présence d'office (`builtin.phases` 1.4.0 dans un espace neuf ; espace
  existant : la 1.3.0 reste et la 1.4.0 s'ajoute) ;
- projet neuf, point « validé avec réserves », réserve et action créées par les appels du déroulé de ch-rd, lien posé ;
- projet en version précédente migré : plan sans bloquant ni perte, puis le geste marche ;
- un projet existant non migré garde sa version et ne change pas.

**Écrans (unit-web)** : l'avis de l'étape 3 (version éligible publiée ; bibliothèque seulement ; aucune).

**e2e** `tests/e2e/mandat-ch-rd-m-methodes.spec.ts` :
(a) Espace neuf, projet « Méthode par phases » : point « validé avec réserves » sur deux lignes, fenêtre d'office, RS-1 et son
action au Kanban, lien dans l'onglet Recette.
(b) Ajout de `pret.etapes` 2.3.0 par « Méthodes prêtes à l'emploi… », projet, même geste.
(c) Projet existant en `builtin.phases` 1.3.0 : l'avis nomme la 1.4.0 et le geste de changement de version ; après la migration,
la fenêtre s'ouvre.

**Mutations**, une à une : bloc qualité absent d'une version ; type réserve avec trait `action` ; champ de description sans rôle ;
réserve créée « Bloquante » par défaut ; `builtin.phases` 1.3.0 modifiée au lieu d'une 1.4.0 ; avis qui nomme une version non
publiée.

**Essais voisins à rejouer**
- vitest : suites complètes `tests/unit`, `tests/unit-web`, `tests/integration` (les attentes de la liste du § 2 seulement changent).
- e2e : les tiens, `phases`, `mandat-ch-rd-reserves`, `stu-bibliotheque`, `bibliotheque-mots-budget`,
  `bibliotheque-registre-documents`, `bao14-recette`, `sm30-recette-principale`, `mandat-j3-go-mep`, `mandat-l2-preuve-jalon`, et
  **tous** les parcours qui créent un projet « Méthode par phases » (grep `builtin.phases|Méthode par phases` dans `tests/e2e` ;
  environ 38) : écris la liste et le résultat dans ta note.

## 6. Contrat, migration, taille

- Contrat d'API : **aucun**. Migration de base : **aucune**. Droit nouveau : **aucun**. Méthodes : onze versions neuves, aucune
  version existante modifiée.
- **Taille : L.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note (lignes couvertes, fichiers, commandes et résultats, choix à confirmer, passages, limites).
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
