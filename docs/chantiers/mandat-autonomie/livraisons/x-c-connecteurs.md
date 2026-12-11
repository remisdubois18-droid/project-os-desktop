# Livraison x-c-connecteurs — provenance lisible, cause d'échec classée, fournisseur remplacé, ticket renommé (mandat D-288, vague 11, CH-388)

- Branche `claude/project-thread-6v1kj0` (branche désignée par la session, COMMUN § 6), base `b5ab4550c8292f3a16dad4af14beec9e7d36fe79`
  (`claude/mandat-autonomie-cp`). Consigne `docs/chantiers/mandat-autonomie/consignes/x-c-connecteurs.md` ; cadrage A13.
- Lignes : **S35-a** (provenance lisible), **S35-c** (cause classée, temporaire ou non), **S36-b** (fournisseur remplacé, deux fournisseurs
  simulés), **S28** (écart 1 de x-t-essais : ticket renommé, choix provisoire de la coordination). S35-b reste couvert par x-t-essais
  (rejoué ici, vert).
- Données fictives (Claire, Marie Martin) ; outils simulés seulement (WebDAV simulé, exports Redmine, OpenProject, GLPI fabriqués).
- Statut : **livré sur la branche, en attente de deux passages de la coordination** (empreinte de la migration, voir plus bas). « Terminé »
  attend ces passages, l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

- Sur la fiche d'un élément repris d'un outil, Claire lit « Repris de GLPI le 11/12/2026 à 10:02 — référence externe : 312 » (ou « Repris
  de Suivi du prestataire le … » pour un tableur), la source détaillée, et pour une connexion l'issue de sa dernière synchronisation
  (« réussie » ou « en échec (cause) »), sans ouvrir le journal.
- Après un échec, l'historique de la connexion dit la cause en mots, et si elle est temporaire (« réessayez plus tard ») ou durable (« une
  action est nécessaire »), puis le texte exact ; la même phrase apparaît sous « Appliquer la synchronisation ». Une lecture impossible de
  l'outil au moment d'appliquer est maintenant inscrite à l'historique.
- Elle peut changer d'outil (export Redmine puis OpenProject, tableur d'un prestataire puis d'un autre) : rien n'est dupliqué ni perdu ; ce
  que le nouvel outil apporte dit son nom. Un ticket rapproché une fois par son titre est ensuite retrouvé par son numéro, même renommé.

## Lignes couvertes et preuves

| Ligne | Preuve | Essai |
|---|---|---|
| S35-c : classement pur sur chaque erreur connue (49 textes), inconnue jamais devinée, mot clé dans un titre ignoré, mots de chaque genre | unitaire | `tests/unit/mandat-x-c-causes.test.ts` |
| S35-c : 503 à l'écriture (connexion, temporaire) puis rejeu sans doublon ; 401 à la lecture au moment d'appliquer (droits, durable, sans secret) ; 503 à la lecture inscrit une fois ; réponse 418 non reconnue ; fichier distant non remis en état jamais « temporaire » ; résumé `connectors.get` | intégration | `tests/integration/mandat-x-c-connecteurs.test.ts` |
| S35-c : refus `FORBIDDEN` au moment d'écrire, texte quelconque : droits, durable | intégration | `tests/integration/mandat-x-c-refus.test.ts` |
| S35-a : `origin.tool` (connexion, import par profil), élément manuel inchangé | intégration | `mandat-x-c-connecteurs` |
| S36-b : Redmine puis OpenProject (ni doublon ni perte, provenance OpenProject pour le lot nouveau, lot renommé retrouvé par son numéro) ; tableur A remplacé par B | intégration | `mandat-x-c-connecteurs` |
| S28 : ticket renommé retrouvé par son numéro (ligne mise à jour ou inchangée) ; lot annulé : numéro oublié ; deux postes (lot répliqué) | intégration | `tests/integration/mandat-x-t-s28.test.ts`, `tests/integration/mandat-x-c-deux-postes.test.ts` |
| Geste complet : panne (fichier protégé), cause sous l'alerte et dans l'historique, rejeu, fiche « Repris de … le … » | e2e | `tests/e2e/mandat-x-c-connecteurs.spec.ts` |
| S28 à l'écran : second export renommé, aucun doublon, la réserve lit A-1 sous son nouveau titre | e2e | `tests/e2e/mandat-x-t-s28.spec.ts` (étape 3 réécrite) |

Non couvert : accès limité (V1 sans comptes, D-291 Q25 ; la fiche lit l'historique par `callIfAllowed`, rien n'est dit sans droit) ;
outils réels (Q12) ; S36-b avec deux **sources d'enregistrements** (Redmine puis OpenProject en connexion directe) : une source entrante ne
rapproche pas par titre au premier lot (`src/core/connectors/spreadsheet.ts`, hors attribution) ; elle créerait des doublons (voir
« Questions »).

## Changements visibles

- Fiche d'un élément repris : « Repris de <outil> le <date de création> » (+ « — référence externe : … » pour une source) remplace la
  première ligne ; le détail garde les mots d'avant (« Importée depuis … », « Issue d’une synchronisation de connecteur : … ») ; ligne
  « Dernière synchronisation de la connexion le … : réussie / en échec (cause) » pour une connexion.
- Historique de la connexion : ligne en gras « Connexion à l’outil impossible — temporaire : réessayez plus tard » (ou autre genre) au-dessus
  de « Cause : … ». Sous l'alerte d'un « Appliquer » refusé : la même phrase quand la cause est reconnue et unique.
- Nouvelle entrée d'historique : lecture de l'outil (WebDAV ou source) impossible au moment d'appliquer, ou par politique en vigueur (une
  fois par cause tant qu'aucun succès n'intervient). Avant, cet échec n'était dit qu'à l'écran.
- Import : un élément rapproché par son titre (ou sa référence) n'est plus rapproché par titre d'un **autre** numéro du même outil (comme
  un élément créé par l'import, règle `hasOtherKey` existante) ; il l'est par son numéro retenu.

## Contrat et migration

- `src/core/contracts/entities.ts` (ajout seul) : `Provenance.import.tool?`, `Provenance.connector.tool?` et `.externalKey?`.
- `src/core/contracts/api/connectors.ts` (ajout seul) : `SYNC_FAILURE_KINDS`, `SyncFailureKind`, `SyncFailureCause`, `ConnectorSync.cause?`,
  `ConnectorLastSync.cause?`.
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « Mandat D-288, tranche x-c-connecteurs (CH-388) : provenance `tool` (import, connexion) et
  `externalKey` (connexion) ; cause classée d'un échec de synchronisation `cause: { kind, transient }` sur `ConnectorSync` et
  `ConnectorLastSync` (genres `connection`, `rights`, `format`, `limit`, `concurrent`, `unknown` ; `transient` `null` si non tranché). »
- **Migration `imports.0003_numero_de_la_ligne`** (ajout seul : colonnes `external_key`, `external_source` de `import_rows`). Nécessité :
  la provenance d'un élément est figée à sa création (`core/items.ts`), seul le résultat de la ligne d'import peut garder le numéro d'un
  élément rapproché par titre. Empreintes pour `tests/unit/migrations-frozen.test.ts` (`INTEGRATED`) : SQL
  `bb858f682b263115cc1a09b227f2bfefa0eb21ff922fbe430ba833015d7a4b2b` ; texte de la migration
  `f9efafe947b59eba1080bbeb8aed9aa16aad522477e26397c384466758554273`. La cause d'un échec est rangée dans la colonne JSON `details`
  existante (aucune migration côté connecteurs).

## Fichiers modifiés

- Contrats : `src/core/contracts/entities.ts`, `src/core/contracts/api/connectors.ts`.
- Noyau : `src/core/imports/plan.ts` (`byExternal`, numéros retenus ; `toolNameOf`), **nouveau** `src/core/connectors/failure-cause.ts`.
- Partie locale : `src/backend/modules/connectors/service.ts`, `src/backend/modules/imports/service.ts`, **`src/backend/modules/imports/migrations.ts`**
  (hors attribution : voir « Passages »).
- Écrans : `src/renderer/features/projects/ItemEditor.tsx`, `src/renderer/features/connectors/SyncHistory.tsx`, `SyncPanel.tsx`.
- Essais : neufs `tests/unit/mandat-x-c-causes.test.ts`, `tests/integration/mandat-x-c-connecteurs.test.ts`, `mandat-x-c-refus.test.ts`,
  `mandat-x-c-deux-postes.test.ts`, `tests/e2e/mandat-x-c-connecteurs.spec.ts` ; modifiés (attribués, point 4) `tests/integration/mandat-x-t-s28.test.ts`,
  `tests/e2e/mandat-x-t-s28.spec.ts`. Aucune feuille `.css` touchée.

## Commandes exécutées et résultats

- Préparation COMMUN § 6 complète (Access, OneNote natif et wasm, `bubblewrap` installé en cours de session, `node scripts/build.mjs`).
- Essais rouges sur la base (`git worktree` de `b5ab4550c`, nouveaux essais copiés) : 11 rouges sur 14 en intégration, fichier unitaire
  rouge (module absent) ; les 3 verts sont les essais S28 inchangés.
- `npx vitest run tests/unit/` : 807 fichiers, 11 897 essais verts, **1 rouge attendu** (`migrations-frozen`, complétude :
  `imports.0003_numero_de_la_ligne` à inscrire par la coordination) ; `formats-pieces` et `formats-matrix`, d'abord rouges faute de
  `bubblewrap`, verts une fois le paquet installé (essai non joué, pas une régression).
- Voisins après les dernières corrections : `tests/integration/connectors*`, `imports*`, `mandat-x*`, `tests/unit/connectors*`, `imports*`,
  `tests/unit-web/connectors*` : 89 fichiers, 1 215 verts, 26 sautés. `tests/integration/sync*` : 54 fichiers, 597 verts (avant les
  corrections de relecture, qui ne touchent pas la synchronisation). GLPI (`imports-profils`, `connectors-descriptor-variants`) : verts.
- e2e (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`, un à un) : `mandat-x-c-connecteurs` 1/1, `mandat-x-t-s28` 1/1,
  `mandat-x-t-s35` 1/1, `connectors` 3/3, `connectors-webdav` 1/1, `imports-glpi` 1/1 ; `imports` 5/5 (avant les corrections de relecture).
- `npm run typecheck` : vert. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement trouvé.

## Mutations (une à la fois, restaurées)

| Mutation | Essai qui rougit |
|---|---|
| Erreur 5xx « durable » | unitaire, intégration (6 rouges) |
| Cause inconnue devinée « connexion » | unitaire, intégration (2) |
| Code `FORBIDDEN` ignoré | unitaire (1) |
| Lecture en échec non inscrite à l'application | intégration (2) |
| Cause relue du texte seul (non rangée) ; erreur d'origine non transmise | `mandat-x-c-refus` (1 chacune) |
| Fichier non remis en état laissé « temporaire » | intégration (1) |
| Outil absent de la provenance (connexion ; import) | intégration (2 chacune) |
| Numéros retenus ignorés par le plan | S28, S36-b (3) |
| Lot annulé non filtré | S28 (1) |
| Ligne inchangée sans numéro | S28 (1) |
| Numéro d'un autre outil accepté | S28, S36-b (2) |
| Numéro non gardé au rejeu d'un lot reçu | deux postes (1) |
| **Survivantes** : classement du texte composé au lieu de l'erreur d'origine (équivalent avec les messages actuels : la cause d'origine précède toujours la seconde dans l'ordre des règles) ; code d'une erreur de **lecture** perdu (aucune lecture refusée par la décision d'accès n'est simulable ici) | — |

## Commits

- `6a3104d829a37b22edaf6bc0be95b78593119208` étape 1 : provenance, cause classée, fournisseur remplacé.
- `a5a4bba043cb193663f2d1bd512151d7c8ef37b9` étape 1 (suite) : e2e, refus de droits par son code, mots.
- `41f59c0810ef30d778282e47b54dc3e020de0d03` étape 2 : ticket renommé retrouvé par son numéro (point 4, à part).
- `861aafe6aade0bee4e75a99396470c237731d131` suites de la relecture indépendante.
- (commit de cette note : voir la tête de branche.)

## Relecture indépendante (agent en lecture seule)

Retenus et corrigés : classement sur l'erreur d'origine et non sur le texte composé ; « injoignable » nuancé (ENOTFOUND durable, sans code
non tranché) ; motifs ancrés ; code de lecture gardé ; erreur passée au cas « après le PUT » ; politique seulement en vigueur ; numéro gardé
au rejeu (lignes créées ou mises à jour) avec essai deux postes ; fiche sans lecture du coffre ; « Appliquer » : une cause seulement si
unique ; commentaire du contrat aligné. Non retenus, avec raison :
- Migration hors attribution : demandée en passage (ci-dessous) ; aucune autre place propre (provenance figée par `core/items.ts`).
- Ligne **inchangée** d'un lot reçu sans numéro : le contrat `imports.ts` (hors attribution) ne transporte pas le numéro d'une ligne sans
  écriture ; passage demandé. Le garde de rejeu (`replayGuard`) ne regarde que les clés de provenance : limite écrite.
- Échec d'un fichier **local** (verrouillé, disparu) au moment d'appliquer non inscrit quand il est vu à l'analyse : comportement de S35-b
  gardé (l'essai x-t-s35 attend `['applied', 'applied', 'failed']`) ; seule la lecture distante est nouvelle ; à décider si voulu.
- `toolNameOf` placé dans `plan.ts` (attribué) plutôt que `profiles.ts` (non attribué) ; `tool` posé seulement quand la ligne porte un
  numéro (le lot transporte la source avec le numéro seulement) : commentaire du contrat aligné.

## Choix de la session, à confirmer

1. Genres de cause : connexion, droits (« Accès refusé (droits, identifiants ou fichier protégé) »), format, limite, **modification faite en
   même temps ailleurs** (genre ajouté : 412, fichier ou projet changé pendant l'opération), cause non reconnue. Quota de l'outil (429) :
   « limite », temporaire. Fichier verrouillé dans un tableur : « droits », durable (le message demande de le fermer).
2. La date de « Repris … le … » est la date de création de l'élément (instant de la reprise) ; une synchronisation ultérieure est dite par
   la ligne « Dernière synchronisation ».
3. Un fichier distant réécrit et non remis en état n'est jamais dit « temporaire ».
4. Le numéro retenu ne vaut que pour le même outil (profil) ; un lot annulé l'oublie.

## Passages demandés à la coordination

1. `tests/unit/migrations-frozen.test.ts`, liste `INTEGRATED` : ajouter `'imports.0003_numero_de_la_ligne': 'bb858f682b263115cc1a09b227f2bfefa0eb21ff922fbe430ba833015d7a4b2b'`
   (et, si la coordination la tient, `INTEGRATED_SOURCES` : `f9efafe947b59eba1080bbeb8aed9aa16aad522477e26397c384466758554273`). Seul rouge
   de `tests/unit/` sur la branche.
2. Attribution a posteriori de `src/backend/modules/imports/migrations.ts` (ajout de `imports.0003`, demandé à la coordination le
   2026-12-11 dans ce fil, sans réponse avant la livraison) et du fichier nouveau `src/core/connectors/failure-cause.ts`.
3. (Facultatif, suite) `src/core/contracts/api/imports.ts`, `applyRowSchema` : ajouter `externalKey`/`externalSource` aux lignes sans
   écriture, pour qu'une ligne **inchangée** garde son numéro sur les autres postes.
4. `docs/CONTRACTS.md` § 8 : la ligne proposée ci-dessus.

## Phrases du guide pour la coordination

- Guide 10 (`docs/guide/10-import.md`), section « Importer l'export d'un outil de gestion de projet », après la phrase « L'aperçu et le compte
  rendu disent « retrouvé par le numéro de … » » : « Un élément rapproché par son titre ou sa référence garde aussi le numéro du ticket :
  au lot suivant du même outil, il est retrouvé par ce numéro, même si le ticket a été renommé. Annuler le lot oublie ce numéro. La fiche
  d'un élément créé par l'import dit « Repris de <outil> le <date> », avec son numéro. »
- Guide 12 (`docs/guide/12-connecteurs-assistants.md`), section « Synchroniser un projet avec un tableur », après « Les objets créés par la
  synchronisation indiquent leur provenance (connexion, fichier, ligne). » : « La fiche dit « Repris de <connexion ou outil> le <date> » et
  l'issue de la dernière synchronisation de la connexion. Après un échec, l'historique de la connexion dit la cause en mots (connexion à
  l'outil, accès refusé, format, limite, modification faite en même temps ailleurs, ou cause non reconnue) et si elle est temporaire
  (« réessayez plus tard ») ou demande une action. Une lecture impossible de l'outil au moment d'appliquer y est aussi inscrite. »

## Questions pour le propriétaire

1. (S28, choix provisoire de la coordination appliqué) Après un rapprochement par le titre, Project OS retient le numéro du ticket : est-ce
   bien ce que vous voulez ? Choix prudent retenu : oui, réversible (annuler le lot l'oublie).
2. (S36-b, sources directes) Quand une connexion directe à un outil est remplacée par une autre (Redmine puis OpenProject), faut-il
   rapprocher les éléments par leur titre au premier échange ? Aujourd'hui, non : la nouvelle connexion créerait des doublons. Choix prudent :
   rien changé (fichier hors attribution) ; le remplacement est couvert par l'import et par les tableurs.

## Limites

- Q12 : aucun poste Windows ni outil réel (GLPI, Redmine, OpenProject, serveur WebDAV) joué ; serveurs et exports simulés ou fabriqués.
- Classement des causes par le texte des erreurs connues : une erreur nouvelle d'un connecteur reste « cause non reconnue » tant qu'une
  règle ne la nomme pas (l'essai unitaire liste les textes connus).
