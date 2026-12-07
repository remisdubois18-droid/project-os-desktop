# Livraison doc-b1 — Doc-B1 : relevé de décisions et procès-verbal de mise en production (L2.3-b, L2.3-c)

Branche `claude/mandat-doc-b1`, base `d826d5f7d`. Mandat D-288, Lot 2 · vague 1. Données fictives seulement.

## Ce qui est livré (résultat vérifié sous Linux)

Deux modèles neutres ajoutés à la bibliothèque générique (`src/core/documents/library-deliverables.ts`), en version 1,
après les quatre livrables de BAO-13. Aucun autre code touché : ils empruntent les blocs, la génération, les versions, la
liaison par le nom, la validation des correspondances (UC-24) et la garde de lecture existantes.

- `generique.releve_decisions` — « Relevé de décisions (modèle générique) » : nom, code, responsable, date du relevé ;
  tableau `decisions` (`ref`, `titre`, `decideur`, `date_decision`, `statut`). Les colonnes portent les noms des champs
  du type « Décision » de toutes les méthodes fournies (`decideur`, `date_decision`).
- `generique.pv_mep` — « Procès-verbal de mise en production (modèle générique) », calqué sur `generique.pv_recette` :
  objet, version mise en production (`version_livree`), fenêtre (`fenetre`), participants ; tableau
  `mises_en_production` (`ref`, `titre`, `changement`, `debut`, `fin`, `statut`) ; retour arrière prévu
  (`retour_arriere`) ; réserves (texte `reserves` et tableau `reserves_suivies`) ; texte d'aide « À compléter par une
  personne habilitée. Formulations possibles : « go », « go avec réserves », « no-go ». » ; `decision`, `date_decision`,
  `signataires` (mêmes noms que le PV de recette) ; trois lignes de visa vides.

Règles tenues : aucun nom d'organisation, aucune règle Exempleville, aucun « Expression_Besoin » (garde `bao13-gardes`
verte sur le catalogue à neuf modèles) ; décision, date et signataires jamais préremplis ni reliés par le nom, sur
chacune des méthodes fournies qui ont un type Document ; aucune validation ni décision prise à la place d'une personne.

## Choix de la session, à confirmer

- Relevé : **toutes les décisions du projet** (question de la cartographie L2.3-b). Le modèle ne fixe pas le filtre (il
  est porté par la correspondance) ; sa description et le guide disent de relier la liste aux décisions avec le filtre
  « Tous », qui est d'ailleurs celui que l'écran propose. Un relevé limité à une réunion ou à un comité reste possible
  par le filtre ou une restriction de liste, sans changer le modèle.
- PV de mise en production : contenu minimal = décision go/no-go, fenêtre, changement, retour arrière prévu, réserves,
  signataires, visas (question de la cartographie L2.3-c). Rien n'est relié d'office ; pas de bouton dédié (geste
  « Créer ce livrable » : tranche Doc-B2, L2.3-l).

## Vérifications exécutées

| Preuve | Commande | Résultat |
|---|---|---|
| U rouge sur la base | `flock … npx vitest run tests/unit/documents.test.ts` (essais écrits avant le code) | 7 échecs (modèles absents), 25 réussites |
| I rouge sur la base | `flock … npx vitest run tests/integration/doc-b1-modeles.test.ts` | 5 échecs (« Ce modèle ne figure pas … dans la bibliothèque ») |
| E rouge sur la base | `library-deliverables.ts` de la base, build, `run-e2e.mjs tests/e2e/doc-b1-modeles.spec.ts` | échec : carte « Procès-verbal de mise en production » introuvable |
| U + I verts | `flock … npx vitest run tests/unit/documents.test.ts tests/integration/doc-b1-modeles.test.ts` | 37 réussites |
| E vert | `flock … sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/doc-b1-modeles.spec.ts --trace off'` | 1 réussite |
| Types | `flock … npm run typecheck` | sans erreur |
| Gardes | `npm run lint:boundaries` ; `npm run lint:overlaps` | conformes ; aucun chevauchement |
| Voisins | `flock … npx vitest run` sur 59 fichiers documentaires et de garde | 944 réussites, 4 échecs (catalogue figé, ci-dessous) |
| E voisins | `run-e2e.mjs doc-b1 bao13-modeles-livrables documents.spec.ts` | 4 réussites, 2 échecs (`toHaveCount(7)` reçoit 9) |
| Mutations | décision préremplie (`'go'`) ; `{{signataires}}` → `{{chef_projet}}` ; colonne `decideur` retirée ; aide qui choisit « go » | chaque mutation rougit au moins un essai (5, 3, 4, 2 échecs) ; restauré, vert |
| Relance 1 — mutation M6 | `VISAS = [1]` (une ligne de visa au lieu de trois), puis `flock … npx vitest run tests/unit/documents.test.ts tests/integration/doc-b1-modeles.test.ts` | **survit** avec les essais d'avant (37 réussites) ; avec l'assertion ajoutée : 1 échec (« procès-verbal de mise en production : emplacements attendus… ») ; restauré : 37 réussites |
| Relance 1 — reprise | `flock … npx vitest run tests/unit/documents.test.ts tests/integration/doc-b1-modeles.test.ts tests/unit/guide-cal-cadence.test.ts tests/unit/check-boundaries.test.ts` ; `flock … npm run typecheck` ; `npm run lint:boundaries` | 103 réussites ; types sans erreur ; frontières conformes |

Essais (fichiers) :
- `tests/unit/documents.test.ts`, bloc « Doc-B1 » : catalogue (clés, versions, place des sept modèles d'avant),
  emplacements attendus écrits à la main, trois lignes de visa exactement après « Visas » (ajout de la relance 1), emplacements saisis seuls dans leur paragraphe, liaison par le nom sur les
  méthodes fournies (décision, date, signataires jamais reliés ; liste des décisions jamais reliée seule), rendu du relevé
  (toutes les décisions vivantes, décision supprimée absente, décideur absent signalé), rendu du PV sans saisie, UC-24
  (décideur renommé dans une nouvelle version de méthode : correction proposée).
- `tests/integration/doc-b1-modeles.test.ts` (nouveau) : génération réelle par l'API (méthode fournie « Services et
  changements » 2.2.0) puis relecture de `word/document.xml` dans le DOCX produit et de l'aperçu ; **panne** : publication
  refusée tant que la décision n'est reliée à rien ; **accès limité** : en équipe, un compte qui ne lit pas les décisions
  est refusé (`FORBIDDEN`, `generation_unread`, message qui ne nomme pas la décision), aucune version écrite ; un compte
  qui les lit génère le relevé ; valeurs saisies par une personne reprises telles quelles.
- `tests/e2e/doc-b1-modeles.spec.ts` (nouveau) : Modèles de documents → aperçu → « Ajouter à mes modèles » → « Choisir
  la méthode » → « Relier automatiquement les champs de même nom » → liste des décisions et ses colonnes reliées par
  l'écran (filtre « Tous ») → « Enregistrer les liens » → « Publier la version 1 » → projet, onglet Documents,
  « Générer un document » ; le relevé généré contient les trois décisions. Le PV de mise en production : ajout et
  méthode par l'écran, génération par l'écran ; **correspondances et publication par l'API, non éprouvées à l'écran**,
  avec une liaison artificielle (chaque emplacement simple autre que `nom` relié à « Document — Description », les listes
  à `mise_en_production` et `risque`) qui ne sert qu'à atteindre la génération ; décision rendue « [Valeur absente : …] ».
  Seul le relevé suit le geste du chef de projet de bout en bout à l'écran.

## Changement visible et effets sur l'existant

- Le panneau « Modèles fournis » montre **neuf** cartes au lieu de sept (`documents.library` rend deux entrées de plus).
  Aucun espace ni projet existant n'est touché : une copie déjà ajoutée garde sa version ; pas de migration ; pas de
  changement de contrat.
- Six assertions existantes **figent l'ancien catalogue** et rougissent ; elles ne sont pas dans les fichiers attribués
  à la tranche, donc non modifiées ici (corrections exactes ci-dessous ; **à appliquer par la coordination dans le même
  geste que l'intégration**, sinon l'assemblage est rouge) :
  `tests/unit/bao13-gardes.test.ts` (« sept modèles »), `tests/unit/bao13-liaison.test.ts` (« exactement les quatre
  modèles de livrables »), `tests/integration/bao13-bibliotheque.test.ts` (« BAO-13 R1 — catalogue »),
  `tests/integration/documents.test.ts` (« bibliothèque : modèles anonymes… »), `tests/e2e/bao13-modeles-livrables.spec.ts`
  et `tests/e2e/documents.spec.ts` (`toHaveCount(7)`). Constat exécuté : ces six-là échouent sur le compte (9 au lieu de
  7) ; dans 59 fichiers voisins (documents, BAO-13, BAO-14, CR-MODELE, D-231, gardes du guide, des onglets et des frontières), les 944 autres essais restent verts, ainsi que les quatre autres e2e rejoués (`bao13-modeles-livrables` bilan, `documents.spec.ts` × 2, `doc-b1`).
- Corrections à appliquer par la coordination (non appliquées ici : fichiers hors tranche ; la relecture indépendante les
  a appliquées temporairement puis restaurées : 60/60 sur les quatre fichiers vitest, 5/5 en e2e sur `documents.spec.ts`
  et `bao13-modeles-livrables.spec.ts`) :
  - `tests/unit/bao13-gardes.test.ts` (« sept modèles… ») : `toHaveLength(7)` → `toHaveLength(9)` (et « neuf » dans l'intitulé) ;
  - `tests/unit/bao13-liaison.test.ts`, `ATTENDU` : ajouter
    `'generique.releve_decisions': { nom: 'project.name', code: 'project.code', chef_projet: 'project.fields.chef_projet', date: 'generation.date' }`
    et `'generique.pv_mep': { nom: 'project.name' }` (valeurs recalculées sur `hybride_1_0_0` par la relance 1 : aucun
    emplacement ambigu ni incomparable ; l'intitulé « quatre modèles » devient « six ») ;
  - `tests/integration/bao13-bibliotheque.test.ts` (« BAO-13 R1 — catalogue ») : clés attendues
    `[…, ...NOUVEAUX, 'generique.releve_decisions', 'generique.pv_mep']` et versions `[1, 1, 2, 2, 1, 1]` ;
  - `tests/integration/documents.test.ts` (« bibliothèque : modèles anonymes… ») : ajouter les deux clés à la fin de la liste ;
  - `tests/e2e/documents.spec.ts` et `tests/e2e/bao13-modeles-livrables.spec.ts` : `toHaveCount(7)` → `toHaveCount(9)`.
- Guide 08, § Bibliothèque générique : « sept » → « neuf » ; « Six de ces neuf modèles sont des livrables ; quatre sont
  décrits ici » (relance 1 : « Quatre de ces neuf » était faux) ; un paragraphe sur les deux modèles, précédé de sa mention
  d'état en italique (convention du guide : la mention précède son paragraphe), avec la limite du PV de mise en production.

## Limites et points ouverts

- **PV de mise en production : geste d'écran non éprouvé sur les méthodes fournies** (relance 1, constat vérifié). Chaque
  emplacement doit être relié avant de publier (`validateBindings`, `src/core/documents/sources.ts`, « L’emplacement … n’a
  pas de correspondance »). Le type Document des 36 méthodes fournies n'a que quatre champs en tout (`nature`,
  `redacteur`, `echeance`, `description`, relevé par un calcul sur `METHOD_LIBRARY`), alors que le PV a neuf emplacements
  simples à saisir en plus de `nom` (`objet`, `version_livree`, `fenetre`, `participants`, `retour_arriere`, `reserves`,
  `decision`, `date_decision`, `signataires`) ; le type « Mise en production » n'existe que dans `pret.services` (1.0.0 à
  2.2.0). Un PV utile suppose donc d'ajouter au type Document des champs pour la décision, sa date, les signataires, la
  fenêtre, etc. (Studio, sur une copie de la méthode), dans une méthode qui a un type de mise en production. Écrit dans le
  guide 08 ; le parcours d'écran correspondant (Studio puis correspondances à l'écran) n'est pas joué.

- Rien n'est intégré au produit assemblé ; Windows et Word réel (ouverture du DOCX produit) non vérifiés.
- Pas de correspondances fournies avec le modèle (contrairement au CR-MODELE, `library-minutes.ts`, hors tranche) : la
  personne relie la liste et les colonnes, ou la tranche Doc-B2 (« Créer ce livrable ») les proposera.
- La suite complète n'a pas été rejouée ; seuls les fichiers documentaires voisins l'ont été.

## Relance 1 (relecture indépendante) — points traités

- Catalogue figé (réserve de coordination) : accepté comme condition d'intégration ; corrections exactes et valeurs de
  liaison recalculées écrites ci-dessus ; fichiers non touchés (hors tranche). Une application temporaire des corrections
  dans cet arbre a été refusée par le garde-fou de la session : seule la reproduction de la relecture (60/60, 5/5) fait foi.
- Guide 08 : « Quatre de ces neuf » corrigé (« Six de ces neuf… ; quatre sont décrits ici »). Placement : **accepté sur le
  fond, refusé sur la forme proposée**. Dans ce guide, la mention en italique **précède** le paragraphe qu'elle couvre (le
  commit `c69f66c76` de BAO-13 étape 2 ajoute ensemble sa mention puis le paragraphe du bilan v2, qui la suit). Placer le
  paragraphe Doc-B1 après la mention « étape 2 » l'aurait rattaché à BAO-13 étape 2. Correction faite : la mention Doc-B1
  est placée **avant** son paragraphe, entre le paragraphe des quatre livrables BAO-13 et la mention « étape 2 » ;
  chaque mention couvre ainsi le seul paragraphe qui la suit.
- PV de mise en production : limite écrite (ci-dessus et guide 08) ; geste d'écran des correspondances et de la
  publication déclaré non éprouvé. Aucun code changé.
- Mutation M6 : survie reproduite, assertion ajoutée sur les trois lignes de visa (et rien après), rouge sous mutation,
  verte restaurée. Aucun e2e rejoué : ni l'écran ni le code du produit n'ont changé dans cette relance (essai unitaire et
  guide seulement).
