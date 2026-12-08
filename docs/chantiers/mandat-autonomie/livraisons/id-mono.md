# Livraison id-mono — identifiants croissants dans une même milliseconde (mandat D-288, défaut de la vague 5)

- Branche `claude/mandat-id-mono`, base `cb2e0d41dcd1b26483874e25a512a79d96c58bce` (inscription CH-343). Taille S.
- Historique complet récupéré (`git fetch --unshallow origin`). `git cat-file -e 990da057^{commit}` réussit : la garde UI-SOMBRE a
  été jouée.
- Données fictives : Claire, Marie Martin.
- **Statut : livré sur la branche, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Quand Claire crée une carte depuis un modèle de carte, ou copie une carte, les cases gardent toujours l'ordre du modèle. C'est vrai
même quand toutes les cases sont écrites dans la même milliseconde. Avant le correctif, on pouvait obtenir « Deux, Un, Trois ».

## Défaut et cause

- **Où trier.** Les cases et les listes d'une carte sont rangées par `position, id` (`src/backend/modules/checklists/service.ts`,
  `listRows`, `rows`, `rowsOfList`). Un ajout prend une position constante (`APPEND_POSITION`). L'ordre de deux ajouts repose donc
  sur l'identifiant.
- **Cause.** `newId` (`src/core/domain/ids.ts`) écrivait l'horodatage à la milliseconde, puis de l'aléa, sans compteur. Deux
  identifiants tirés dans la même milliseconde étaient donc rangés au hasard.

## Correctif

UUID version 7, RFC 9562 § 6.2, méthode 1 : un compteur de longueur fixe. Dans un même processus, deux appels successifs de
`newId` rendent des identifiants strictement croissants (ordre des chaînes) :

- **Nouvelle milliseconde.** Le compteur de 12 bits (champ `rand_a`, juste après la version) part d'une valeur aléatoire sur
  11 bits, au plus `0x7ff`. Il reste au moins 2 048 pas de marge avant le débordement.
- **Même milliseconde que l'appel précédent.** Le compteur est incrémenté de 1.
- **Horloge qui recule.** L'horodatage de l'appel précédent est repris et le compteur est incrémenté.
- **Débordement du compteur.** L'horodatage devient celui de l'appel précédent plus 1 ms, et le compteur repart d'une valeur
  aléatoire.
- **`now` explicite plus grand que le précédent.** Il est écrit tel quel.
- **Valeurs hors domaine.** `now` vaut 0 s'il est NaN, infini ou négatif. Il est plafonné à 2^48 − 1 : au-delà, l'horodatage
  serait tronqué et l'ordre rompu (suite de la relecture). Avant le correctif, ces cas écrivaient aussi des octets incohérents.
- **Forme inchangée.** `rand_b` garde 62 bits aléatoires. `UUID_PATTERN`, la version 7 et la variante RFC ne changent pas.
- **Rejeu inchangé.** `newEntityId` reprend tel quel l'identifiant imposé et n'appelle pas `newId`.
- **D'un poste à l'autre.** L'ordre reste celui du temps, et il est au hasard dans une même milliseconde. C'est la règle déjà
  écrite ; elle ne change pas.
- **État en mémoire.** Le dernier horodatage et le dernier compteur sont gardés en mémoire, au niveau du module, et ne sont jamais
  persistés. La consigne attribue « seule fonction `newId` et son commentaire ». Les deux variables d'état et les trois constantes
  qu'il fallait ajouter au-dessus de `newId` sont donc à valider (voir « Choix de la session, à confirmer »).

## Lignes couvertes et preuves

| Exigence (consigne § 4) | Preuve |
|---|---|
| 10 000 identifiants à la suite : strictement croissants, tous différents, conformes, version 7 | unitaire `tests/unit/mandat-id-mono.test.ts` |
| Même `now` 5 000 fois : toujours croissants ; au moins un débordement ; l'horodatage n'avance que de 1 ms par pas | unitaire |
| Horloge qui recule : toujours croissants, l'horodatage ne recule pas | unitaire |
| `now` explicite plus grand : horodatage exactement `now` | unitaire (garde, verte aussi sur la base) |
| Départ du compteur aléatoire et borné (< 0x800) | unitaire |
| Carte faite d'un modèle de 20 cases, 20 fois, horloge figée : ordre du modèle | intégration `tests/integration/mandat-id-mono-cases.test.ts` |
| Panne : un ajout refusé au 13ᵉ arrête la suite ; les 12 cases écrites gardent l'ordre du modèle | intégration |
| Geste réel : créer une carte depuis un modèle, copier une carte, listes à cocher | e2e existants `t5-modeles`, `t5-copier-carte`, `t7-listes`, `checklist` |

- **Horloge figée.** L'aide `tests/helpers/backend.ts` n'expose pas d'horloge. L'essai d'intégration simule donc seulement `Date`
  par `vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 })`. Les minuteries restent réelles.
- **Pourquoi figer en avant.** L'horloge est figée en avant de l'heure réelle, sinon l'essai passerait par la branche « horloge
  qui recule » au lieu de la branche « même milliseconde » (suite de la relecture). Toutes les cases tombent ainsi dans la même
  milliseconde.
- **Pas de nouvel e2e.** Aucun fichier e2e n'est attribué à la tranche. Les e2e existants rejouent le geste, mais ils ne figent
  pas l'horloge : ils ne prouvent pas seuls le cas d'une même milliseconde, que l'intégration prouve.
- **Accès limité.** Sans objet pour cette tranche. L'e2e `t5-modeles` (cas 6) rejoue quand même le compte à lecture partielle.

**Essais rouges sur la base** (seuls fichiers d'essai nouveaux, `ids.ts` de la base) :

- unitaire : 4 échecs sur 5. Seule la garde « `now` explicite » passe, comme prévu ;
- intégration : 2 sur 2 rouges, rejoués avec la version finale de l'essai et l'`ids.ts` de `cb2e0d41`. Premier échec : carte 1,
  « Étape 19… » en tête au lieu de « Étape 01… ».

## Mutations (une à la fois, restaurée ensuite)

| Mutation | Résultat |
|---|---|
| Sans compteur (valeur aléatoire à chaque appel) | unitaire : 3 rouges sur 5 ; intégration : 2 sur 2 rouges |
| Débordement sans +1 ms | unitaire : 1 rouge |
| Départ du compteur sur 12 bits au lieu de 11 | unitaire : 1 rouge |

Ces mutations ont été jouées avant la borne à 2^48 et l'essai exact du débordement. Depuis, l'essai « même `now` » vérifie en plus
que l'horodatage `now + 1` apparaît.

## Changements visibles

Aucun texte ni écran ne change. Les cases d'une carte faite d'un modèle (ou copiée) ne peuvent plus s'afficher dans le désordre.

## Contrat, migration, droit

Aucun. La forme des identifiants est inchangée.

## Fichiers modifiés

- `src/core/domain/ids.ts` : `newId`, son commentaire, deux variables d'état et trois constantes de module ;
- `tests/unit/mandat-id-mono.test.ts` (neuf) ;
- `tests/integration/mandat-id-mono-cases.test.ts` (neuf) ;
- `docs/chantiers/mandat-autonomie/livraisons/id-mono.md` (neuf).

## Commandes exécutées et résultats (version finale `67242dc8`)

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit/` | 769 fichiers verts, 2 ignorés ; 11 308 essais verts, 49 ignorés |
| `npx vitest run tests/integration/` (historique complet) | 1 064 fichiers verts, 4 ignorés ; 10 210 verts, 2 échecs attendus, 81 ignorés (2 195 s) |
| `npx vitest run tests/unit-web/` | 505 fichiers, 5 075 essais verts |
| `npx vitest run` sur les 2 essais neufs, `core-domain`, `t7-copie-listes` | 31 sur 31 verts |
| `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/t5-modeles.spec.ts tests/e2e/t5-copier-carte.spec.ts tests/e2e/t7-listes.spec.ts tests/e2e/checklist.spec.ts --trace off` | 7 sur 7 verts (45,9 s) |
| `npm run typecheck` | 0 erreur |
| `npm run lint:boundaries` | conformes |
| `npm run lint:overlaps` (statique) | aucun chevauchement |

Les suites `t7-*`, `t5-*`, `checklists-*`, ainsi que les essais de rejeu et de fichier de projet qui imposent des identifiants,
font partie des suites complètes ci-dessus. `t7-copie-listes` passe sans changement.

**Écart de méthode, à signaler.** Pendant un premier passage de `tests/integration/`, j'ai lancé un vitest unitaire en même temps et
modifié `ids.ts`, ce qui enfreint la règle « un seul vitest à la fois ». J'ai arrêté ce passage sans en garder le résultat. La suite
complète a ensuite été rejouée seule, sur la version finale : ce sont les chiffres du tableau.

## Requêtes qui rangent par identifiant après une valeur égale (relevé, non modifié)

Elles profitent du correctif quand plusieurs lignes sont créées dans la même milliseconde **dans un même processus** avec la même
première clé.

**Profitent directement.** Il s'agit d'une position constante, ou d'une suite d'écritures rapides du même processus :

- `checklists/service.ts` : `checklist_lists` et `checklist_items` (`ORDER BY position, id`, position `APPEND_POSITION`). C'est le
  défaut corrigé.
- Les requêtes `ORDER BY created_at, id` (ou `added_at`, `granted_at`, `decided_at`, `detected_at`, `recognized_at`), quand deux
  lignes partagent la même heure écrite. L'ordre suit alors celui de création au lieu du hasard. Fichiers concernés :
  - `boards/templates.ts`, `boardmodels/service.ts` ;
  - `core/links.ts`, `access/service.ts`, `recordings/shares.ts` ;
  - `surveys`, `providers`, `portfolio`, `analyses`, `connectors` (et `connectors/microsoft`) ;
  - `sync/service.ts`, `sync/recovery.ts`, `sync-server/authority.ts` ;
  - `cardfiles/service.ts`, `extensions/service.ts`, `extensions/broker.ts` ;
  - `projectfile/signers.ts`.

**Sans effet notable.** Les positions y sont déjà distinctes, ou la première clé n'est pas temporelle :

- `boards/templates.ts` `board_card_template_entries` (position = rang) ;
- `rules/service.ts` (`MAX(position) + 1`) ;
- `docreviews/service.ts` (positions écrites dans l'ordre) ;
- `meetings/guests.ts`, `sync-server/authority.ts` (`p.position, p.id`) ;
- `workcal/read.ts` (`name, id`) ;
- `studio/packs.ts`, `core/methods.ts`, `core/migrations.ts`, `core/phases.ts`, `core/project-migration.ts` (départage final
  seulement).

**Limites du relevé.** Il a été fait par `grep` sur une ligne. Une requête écrite sur plusieurs lignes a pu échapper au relevé.
D'un poste à l'autre, ou d'un processus à l'autre, l'ordre reste au hasard dans une même milliseconde.

## Commits

- `a76fd1429243d83639a31c585ad2981ef716c1f8` : correctif et essais ;
- `67242dc8d43ccc5fac97d4e7f476d0686cb17427` : suites de la relecture (borne 48 bits, débordement vérifié, horloge figée en avant) ;
- le commit de cette note (hash donné dans le message de fin).

## Relecture indépendante (agent en lecture seule, sans mes conclusions)

**Verdict :** conforme à RFC 9562 § 6.2 méthode 1 et à la consigne. Aucun bogue bloquant.

**Retenu :**

- borne à 2^48 − 1 ;
- horloge figée en avant de l'heure réelle dans l'intégration ;
- vérification exacte du +1 ms au débordement ;
- mention dans cette note de l'état ajouté au niveau du module.

**Non retenu, avec la raison :**

- **Un `now` explicite loin dans le futur fige les appels suivants du processus à cet horodatage.** C'est le comportement voulu
  par la consigne (« horloge qui recule : l'horodatage de l'appel précédent »). Aucun appelant de `src/` ne passe de `now`.
- **Pas de monotonie d'un processus à l'autre** (moteur, interface, travailleur). C'est hors du périmètre : les identifiants rangés
  (cases, listes) sont tirés dans le moteur.
- **Les essais unitaires dépendent de l'ordre des cas** (état global). Ils restent justes grâce à des décalages croissants
  (+60 s, +120 s, +180 s, +3 j), et chaque cas reste vert seul.

## Choix de la session, à confirmer

- **État du module.** Deux variables d'état (`lastMs`, `lastCounter`) et trois constantes (`COUNTER_START_MAX`, `COUNTER_MAX`,
  `MS_MAX`) sont posées au niveau du module, au-dessus de `newId`, dans le seul fichier attribué. Elles sont indispensables au
  compteur.
- **`now` invalide.** Un `now` invalide (NaN, infini, négatif) compte comme 0, puis la règle « horloge qui recule » s'applique.

## Passages demandés à la coordination

Aucun. Aucun essai existant n'est devenu faux. Le seul essai qui passe un `now` explicite, `tests/unit/core-domain.test.ts:38-41`
(`newId(1_000)` puis `newId(2_000)`), ne lit pas l'horodatage et reste vert.

## Phrases du guide pour la coordination

Aucune.

## Questions pour le propriétaire

Aucune.

## Limites

- **Q12 :** aucun poste Windows ni fichier Office réel n'a été joué.
- **Profil Windows lent :** l'essai d'intégration fait 400 ajouts de cases (environ 1,2 s de tests ici, 4,1 s avec le chargement). Il n'a pas été mesuré sur ce profil.
- **Aucun e2e à horloge figée :** aucun fichier e2e n'est attribué à la tranche. L'intégration couvre ce cas.
