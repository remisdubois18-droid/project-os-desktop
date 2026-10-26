# REP-IMP — Réplication des éléments créés par un import entre les postes de l'équipe

- **Branche** : `claude/rep-imp-replication-imports` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06, UC-42
- **État** : étape 0 faite et fusionnée (`ce54d6f1`) ; **reprise lancée le 2026-10-26 sur la branche `claude/rep-imp-replication-imports-2`** avec les décisions d'ORCH ci-dessous (« Décisions d'ORCH pour la reprise »).
- **Source** : décision D-44 (propriétaire, 2026-10-26 : « lancer un chantier de réplication ») ; constat de CONN-S1b (`docs/chantiers/CONN-S1b-cle-externe.md`, journal de la première vérification et points ouverts 1 et 2) : `imports.execute` est journalisée `local` (motif `local-path`, paramètre `sourcePath`, `src/backend/modules/sync/recovery-fields.ts`, `src/backend/api/dispatcher.ts` `localPathKeys`) ; module `imports` sans `replication` (`src/backend/modules/imports/index.ts`) ; essai de preuve du constat : `tests/integration/imports-cle-externe-deux-postes.test.ts`
- **Estimation** [H] : 5 à 9 $ (étape 0 seule : 1 à 2 $) ; reprise avec le mécanisme « journaliser sous » : 8 à 14 $.

## Mission

**Constat (vérifié par CONN-S1b-2, 2026-10-26)** : sur un montage à deux postes, après `imports.execute` sur A, le journal de A contient `[imports.execute, local, local-path]`, `sync.syncNow` envoie 0 opération, et B n'a **aucun** élément importé. La réplication fonctionne par **rejeu d'opérations** (méthode et paramètres), pas par copie de lignes ; un import reçoit un **chemin de fichier du poste** : il ne peut pas être rejoué ailleurs. Résultat : sur une équipe, les éléments importés restent sur le poste importateur, les lots d'import ne sont pas annulables par un autre poste et la clé de ticket (D-41) n'est utile qu'au poste importateur.

**Mission** : faire en sorte que les éléments (et leur provenance : lot, `externalKey`, `externalSource`) créés ou mis à jour par un import **parviennent aux autres postes** par le mécanisme de réplication existant, **sans** rejouer la lecture du fichier du poste, et que l'**annulation d'un lot** (`imports.revert`) ait le même effet partout.

**Étape 0 (conception, bornée à 2 $, sans modifier le code produit)** : lis le contrat de capture (`src/core/contracts/capture.ts`, `ReplicationDeclaration`, `docs/CONTRACTS.md`), `dispatcher.ts` (`record()`, appels imbriqués `ctx.app.call`, rejeu sous le compte auteur, identifiants imposés acceptés seulement d'un rejeu du module `sync`), `src/backend/modules/imports/service.ts` (comment un lot crée ses éléments : appels imbriqués à `items.*` ou écritures directes), `recovery-fields.ts` et les essais `capture-declarations`, `recovery-fields-inventory`, `sync-*`. Compare **au moins trois options chiffrées** (par exemple : (A) l'import journalise ses effets comme appels imbriqués réplicables `items.create` / `items.update` et une méthode de lot réplicable, `execute` restant locale pour la lecture du fichier ; (B) deuxième méthode `imports.apply` prenant les lignes déjà converties plutôt qu'un chemin, rejouable ; (C) déclaration de réplication de tables du module). Pour chacune : coût, effet sur l'ordre et les identifiants, conflit avec `imports.revert`, risque de sécurité (aucune lecture de fichier ni chemin du poste ne voyage ; droits de l'auteur revalidés au rejeu), taille des opérations. Consigne la comparaison et ta recommandation dans la fiche. **Tu poursuis seulement si l'option recommandée ne demande ni migration, ni modification du contrat partagé, ni modification de `dispatcher.ts` / `capture.ts` / `journal.ts`** ; sinon tu t'arrêtes après l'étape 0 (commit, push, main rendue) : ORCH décidera avec le propriétaire.

**Preuve exigée (si tu poursuis)** : essais écrits d'abord et constatés rouges : à deux postes (point + A + B), après un import sur A et `sync.syncNow`, B voit les éléments avec la même provenance et la même clé externe ; un second import sur B avec le même export met à jour sans doublon par la clé externe ; l'annulation du lot sur A retire (ou rétablit) les éléments sur B ; un import refusé ou partiel (compte partiel) ne diffuse rien de refusé ; aucun chemin ni contenu de fichier du poste dans les opérations journalisées ; `tests/integration/imports-cle-externe-deux-postes.test.ts` **adapté** (il épingle aujourd'hui le constat inverse) ; essais d'import, de capture et d'inventaire existants verts (`imports*.test.ts`, `capture-declarations`, `recovery-fields-inventory`, `migrations-frozen`) ; `typecheck`, `lint:boundaries`. Pas de suite complète.

**Hors mission** : remplacer la réplication par copie de lignes, réplication de fichiers (pièces jointes, C5), contrats partagés hors ajout facultatif approuvé par ORCH, profils d'import, connecteurs, `convert.ts`, `plan.ts`.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/imports/service.ts`, `src/backend/modules/imports/index.ts` (uniquement la réplication des effets d'un lot et son annulation ; zone H/DATA, passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les lignes de l'inventaire des méthodes d'import ; passage accordé le 2026-10-26 par ORCH, P-6 ; zone SD)
- `tests/integration/imports-cle-externe-deux-postes.test.ts` (adaptation), `tests/integration/imports-replication-deux-postes.test.ts` (nouveau), `tests/unit/capture-declarations.test.ts` et `tests/unit/recovery-fields-inventory.test.ts` (uniquement les lignes du module `imports`)
- `docs/guide/10-import.md` (uniquement la phrase sur le poste importateur, à corriger ; passage accordé le 2026-10-26 par ORCH, P-6), `docs/CONTRACTS.md` (uniquement une ligne du journal si un contrat facultatif est ajouté avec l'accord d'ORCH)
- `docs/chantiers/REP-IMP-replication-imports.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), sur validation du propriétaire (D-44). Zone synchronisation tenue par la session SD (non réveillée) : le passage est accordé par ORCH pour ces seuls fichiers. Parallèle aux chantiers de connecteurs (fichiers disjoints).

2026-10-26 — Étape 0 faite (lecture de `dispatcher.ts`, `capture.ts`, `service.ts`, `index.ts`, `recovery-fields.ts`, essais de capture ; `npm ci --ignore-scripts` exécuté). Trois options chiffrées, recommandation B ; arrêt par la règle de la fiche (contrat partagé / journalisation). Aucun essai écrit, aucun code produit modifié, aucune commande de test lancée.

## Étape 0 — conception (2026-10-26, sans modification du code produit)

**Vérifié dans le code** (lu, non rejoué) :
1. `dispatcher.ts` : la capturabilité se décide sur la méthode et les paramètres validés de **premier niveau** (`uncapturedReason`) ; `localPathKeys` voit `sourcePath` → `imports.execute` est `local-path` quels que soient les effets. Un appel imbriqué n'est jamais une opération : il hérite de l'opération englobante, et s'il est lui-même non capturable il la rend non capturable.
2. `service.ts` : un lot n'écrit **pas** par `ctx.app.call` mais par les services du noyau (`this.s.items.create/update/transition/delete`, `applyRow`) sous `runServiceOperation({kind:'import'})`, plus `INSERT import_batches/import_rows` directs. `ImportService` n'a pas accès à `ctx.app`. L'identifiant du lot est `newId()` (pas `newEntityId()`) : il ne serait pas imposé au rejeu.
3. `replicatedTables` (types.ts, `sync/concordance.ts`) n'est **pas un transport** : c'est la liste des tables dont l'empreinte doit être identique sur les postes (contrôle de concordance). Le transport est le seul rejeu d'opérations (`sync_ops`, ≤ 200 par envoi, ≤ 10 000 `createdIds` par opération).
4. Module `imports` : aucune `replication` ; `imports.revert` ({id, reason}, sans chemin) serait capturable dès qu'un module déclare sa réplication, mais le lot n'existe pas sur B : le rejeu échouerait.

**Comparaison** (coûts [H], en $ ; tous incluent essais à deux postes) :

| | A. effets en appels imbriqués `items.*` | B. `imports.apply` (lignes converties, rejouable) | C. `replicatedTables` sur `import_*` |
|---|---|---|---|
| Principe | `execute` reste local, ses effets deviennent des opérations | l'exécution écrit à partir du plan converti (titre, champs, décision, `externalKey`/`externalSource`, `rev` attendue), sans chemin ni fichier | déclarer les tables comme répliquées |
| Faisable dans les fichiers attribués | **Non** : l'opération de premier niveau reste `imports.execute` (`local-path`) ; il faudrait faire journaliser des appels imbriqués comme opérations = modifier `dispatcher.ts` / `capture.ts` / `journal.ts` | **Non en l'état** : nouvelle méthode = entrée du contrat partagé `imports.ts` (hors attribution) ; et `execute` (chemin) ne peut pas se journaliser sous le nom `apply` sans (a) que l'interface appelle `apply` après l'aperçu (renderer/preload, hors attribution) ou (b) un champ générique « journaliser sous » dans `call-context.ts`/`dispatcher.ts` | Oui, mais **inutile et nuisible** : aucune donnée ne voyage ; la concordance signalerait une divergence permanente (lignes présentes sur A seulement) |
| Coût | 8 à 12 | 6 à 9 (contrat + service + essais) ; +1 à 2 si (b) | 0,5 |
| Ordre / identifiants | ids d'éléments imposés par l'opération englobante ; ordre = ordre des lignes | ids imposés dans l'ordre (lot d'abord, puis éléments) : passer le lot en `newEntityId()` ; `createdIds` ≤ 10 000 (5 000 lignes max : suffisant) | sans objet |
| `imports.revert` | non résolu (le lot n'existe pas sur B) | résolu : B reçoit `import_batches`/`import_rows` par l'`apply` ; `revert` ({id, reason}) devient rejouable après déclaration du module ; `revertBlockers` recalculé sur B | non résolu |
| Sécurité | — | aucun chemin, aucun fichier : seulement le plan converti (valeurs de cellules = contenu d'éléments, comme `items.create`) ; droits de l'auteur revalidés au rejeu par le dispatcher ; compte partiel : seules les lignes autorisées figurent au plan, rien de refusé ne voyage | — |
| Taille d'une opération | proportionnelle aux appels | jusqu'à 5 000 lignes : plusieurs Mo en pire cas ; à borner (découpage en lots de lignes ou refus au-delà d'un seuil, **à décider**) | nulle |
| Fichier source du lot (`files/imports/<lot>/`) | non | **non** répliqué (C5, hors mission) : sur B, le lot est visible mais sans fichier conservé | non |

**Recommandation : option B**, avec le point d'entrée (a) (l'interface appelle `imports.apply` avec le plan confirmé) ou (b) (champ générique de journalisation sous un autre nom de méthode). **Règle d'arrêt appliquée** : B demande une modification de contrat partagé (`src/core/contracts/api/imports.ts`, et `API_PARAM_SCHEMAS`) et, selon (a)/(b), du renderer ou de `dispatcher.ts` / `call-context.ts` : je m'arrête, sans toucher au code produit.

**Hypothèses non vérifiées** : coûts ; taille réelle d'une opération de 5 000 lignes face aux bornes du point ; comportement de `sync` sur une opération `apply` dont une ligne est devenue refusée sur B (rejeu en `CONFLICT`, à traiter comme les autres conflits).

**Décisions demandées à ORCH / au propriétaire** : (1) accord pour ajouter `imports.apply` au contrat partagé (propriétaire du contrat : H) ; (2) point d'entrée : (a) interface qui appelle `apply`, ou (b) champ générique « journaliser sous » (touche `dispatcher.ts`) ; (3) borne de taille / découpage ; (4) réplication du fichier source du lot : hors mission, à rattacher à C5 ou à abandonner ; (5) en attendant, limite documentée dans `docs/guide/10-import.md` (déjà demandé par CONN-S1b).

## Décisions d'ORCH pour la reprise (2026-10-26, réponses aux décisions (1) à (5) de l'étape 0)

La conception B de l'étape 0 est **retenue**. Décisions :

1. **Contrat** : accord pour ajouter la méthode `imports.apply` à `src/core/contracts/api/imports.ts` et à `API_PARAM_SCHEMAS` (ajout seulement, aucun champ existant modifié ; passage accordé par ORCH, P-6 ; H clos). Le plan converti est la seule donnée qui voyage (titre, champs, décision, `externalKey`, `externalSource`, révision attendue) : **aucun chemin, aucun fichier, aucun octet du fichier source**.
2. **Point d'entrée : (b)**, un mécanisme **générique et étroit** « journaliser sous » : le gestionnaire de `imports.execute` (local, `sourcePath`) déclare, après réussite, l'opération réplicable `imports.apply` avec ses paramètres convertis ; le dispatcher la journalise à la place de l'appel local. Contraintes de sécurité **obligatoires**, chacune avec un essai rouge d'abord : (i) seule une méthode du **même module**, **capturable** (`uncapturedReason` nul) et dont les paramètres passent **son** schéma peut être substituée ; (ii) l'auteur et son compte sont ceux de l'appel d'origine ; (iii) au rejeu sur un autre poste, les droits de l'auteur sont **revalidés** par le dispatcher comme pour toute opération rejouée ; (iv) **un appel direct de `imports.apply` par une personne (hors rejeu du module `sync`) est refusé** : la règle 5 de `CONTRACTS.md` (l'aperçu confirmé est l'acceptation humaine) ne se contourne pas par une méthode appelable de l'écran ; (v) l'inscription au catalogue des droits (`src/core/access/catalog.ts`) place `imports.apply` dans le groupe des méthodes internes de rejeu ; (vi) aucune migration, aucun changement du format du journal (`sync_ops`) : si c'est impossible, **arrête** et écris pourquoi. Le mécanisme est écrit **génériquement** (aucun nom de module codé dans le dispatcher) mais **aucun autre module ne l'utilise** dans cette tranche.
3. **Taille** : mesure la taille réelle d'une opération pour un lot de 5 000 lignes et les bornes du point (corps, nombre d'opérations par envoi). Si un lot peut dépasser une borne, **découpe en opérations de lignes successives** rattachées au même lot (identifiants imposés dans l'ordre ; le lot est créé par la première opération) ; sinon une seule opération. Consigne la mesure et le choix ; jamais de troncature silencieuse.
4. **Fichier source du lot** : **non répliqué** (C5, hors mission). Sur un autre poste, le lot est visible, ses éléments aussi, mais le fichier d'origine n'y est pas conservé ; l'annulation du lot (`imports.revert`, rejouable) fonctionne sans fichier. À écrire au guide `10-import.md`.
5. **Limite documentée** au guide : phrase corrigée (« les éléments importés sont partagés avec l'équipe ; le fichier source reste sur le poste importateur »).

Fichiers ajoutés à l'attribution pour la reprise (passages accordés le 2026-10-26 par ORCH, P-6, zones SD, K et H/DATA clos ou non réveillées ; **uniquement** ce que le mécanisme exige, toute autre ligne : demande au coordinateur) :
- `src/core/contracts/api/imports.ts` (uniquement `imports.apply` et son schéma), `docs/CONTRACTS.md` (une ligne du journal)
- `src/backend/api/dispatcher.ts`, `src/backend/workspace/call-context.ts`, `src/core/contracts/capture.ts` (uniquement le mécanisme « journaliser sous » et sa garde ; si `journal.ts` doit changer, demande d'abord)
- `src/core/access/catalog.ts` (uniquement la ligne de `imports.apply`), `tests/unit/access.test.ts` et `tests/integration/acces-canaux-reunion.test.ts` (uniquement la ligne de `imports.apply` dans les listes de méthodes)
- Essais : `tests/unit/dispatcher-journaliser-sous.test.ts` (nouveau), `tests/integration/imports-replication-deux-postes.test.ts` (nouveau), adaptation de `tests/integration/imports-cle-externe-deux-postes.test.ts`, `tests/unit/capture-declarations.test.ts`, `tests/unit/recovery-fields-inventory.test.ts`.

**Arrêt obligatoire (et note dans la fiche)** si : une migration ou un changement du format du journal devient nécessaire ; la garde (iv) ne peut pas être prouvée par un essai ; plus de 14 $ dépensés. Preuve exigée : celle de la mission, plus les essais de garde (i) à (vi), plus `capture-declarations`, `recovery-fields-inventory`, `migrations-frozen`, `sync-*` voisins verts.

## Demandes au coordinateur

1. Décision sur l'option B et son point d'entrée (a)/(b) : voir « Étape 0 », décisions (1) à (5). Fichiers hors attribution qui seraient touchés : `src/core/contracts/api/imports.ts`, et selon le choix le renderer/preload ou `src/backend/api/dispatcher.ts` / `src/backend/workspace/call-context.ts`.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
