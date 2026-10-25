# Rapport de tranche uc08-LIRE : pour modifier, il faut voir (reprise après la relecture LHB)

- **Commit** : `0748a5a1`, sur la nouvelle base `1cbae785`, branche locale `claude/uc08-lire-hist-blanc`. Non poussé. Il remplace `9025de6e` et `52addc12`.
- **UC** : UC-08 (M1, constats E1 et E1-b), UC-36.
- **Décisions** [D] : UC08-E1-LIRE, UC08-DESIGNE-LIT, REV-DR-8.
- **Relectures traitées** : v18 (M8) ; LHB (B1, M1, M2, M3 en demande, mineurs).

## Règle construite

En mode équipe, une capacité d'écriture ou d'administration (hors « toujours ») sur un **élément enregistré** n'est accordée qu'à un compte actif qui **lit cet élément**.
- **Décision de lecture** : celle de la lecture ordinaire. C'est `items.get`, ou `meetings.get` (trait `meeting`) et `documents.get` (trait `document`). Aucune permission dérivée n'en tient lieu (invité, copie).
- **Ordre (reprise M1)** : la lecture est décidée **avant la capacité**. Un compte qui ne lit pas l'élément reçoit toujours le même refus, quelle que soit la valeur des champs. L'oracle d'Ora est fermé.
- **Élément visé** :
  - la ligne brute de `items`, suppression logique comprise ;
  - sinon, l'élément rendu par le module, pour une cible `entity` ou `moduleEntity` : point d'ordre du jour, participant, proposition de réunion.
- **Où** : à l'appel direct (`check`) et pour les écritures de service (`authorizeServiceWrite`), décisions à blanc des modules comprises.
- **Jamais au rejeu reçu**. Le mode individuel est inchangé.
- **Refus** : `FORBIDDEN`, avec le message « Modification refusée : le compte « X » ne peut pas lire cet élément ; pour modifier, il faut voir. Demandez la lecture… ».
  - Les détails sont `capability`, `label`, `account`, `projectId` (masqué hors de la liste du compte) et `readRequired: true`.
  - **Changement de la reprise** : les détails ne portent **jamais `objectId`**. La cible peut être un élément que l'appel ne nommait pas : l'objet visé par une proposition (cas Vic), ou la réunion d'un point.
  - Le refus est tracé.
- **M2** : `session.authorizeServiceWrite` ne joint plus la cible à **aucun** refus (`target: null`).

## Fichiers

| Fichier | Changement |
|---|---|
| `src/backend/modules/access/service.ts` | garde LIRE dans `check` avant la décision ordinaire ; `serviceReadRequired` avant `decideServiceWrite` ; `elementOf`, `readsElement`, `receivedReplay`, `readRequiredMessage` |
| `src/backend/workspace/session.ts` (+2/-1) | `target: null` dans tout refus (M8, M2) |
| `tests/integration/acces-lire-pour-modifier.test.ts` | nouveau, **16 cas** |
| `acces-fuites-preparation-divergences` l. 279 (Wo) | adapté, annonce P-6 |
| `acces-regeneration`, cas Wno | adapté, annonce P-6 |
| `acces-acceptation-proposition`, cas Vic voie du noyau | adapté, **B1**, annonce P-6 |
| `access-review-m2r1`, cas V5 | adapté, annonce P-6 (conséquence de M1) |

## Annonces P-6 (essais d'autres tranches adaptés)

- **`acces-acceptation-proposition.test.ts` (uc08-ACCEPT), cas « rouge (min-4, S6) : voie du noyau — Vic »**
  - `proposals.accept` de la **modification** de SECRETE est désormais refusé par LIRE, avant `assertAcceptance`. Vic ne lit pas SECRETE.
  - L'essai attend `FORBIDDEN`, `readRequired`, le message de LIRE et **ni `objectId` ni rien de l'élément** (`leaks`, qui contient aussi l'identifiant de SECRETE).
  - La **création** (aucun élément enregistré) garde `REFUSED_CORE`.
  - La voie des réunions (`meetings.acceptProposal`) n'a pas changé : la cible est la réunion, que Vic lit.
- **`access-review-m2r1.test.ts` (K), cas V5 (Noé, objet de Bêta)**
  - Noé ne lit pas l'objet. Avec M1, il reçoit le refus de LIRE au lieu du refus ordinaire au projet masqué.
  - L'essai vérifie toujours que Bêta n'est jamais nommé, ni son identifiant ni celui de l'objet. Il vérifie en plus `readRequired`.
- **Wo (`acces-fuites-preparation-divergences`) et Wno (`acces-regeneration`)** : comme au premier tour.

## Demande C-3 à la coordination (M3)

`src/backend/workspace/session.ts` n'est pas dans la zone d'UC08. Le registre le place sous TECH.capture-operations (COORD), sous TECH.integrite-audit (DATA) et dans la zone de CH-80 (R).

UC08 demande un passage C-3 sur `session.ts`, pour une seule ligne de `authorizeServiceWrite` : `target: null` dans les détails du `FORBIDDEN` d'une écriture de service refusée (M8, M2). Sans cette ligne, un refus transmet les valeurs actuelles de l'élément (`target.subject`), et `connectors.apply` les relaie au client.

Il faut aussi inscrire LIRE, HIST et BLANC dans la file d'`access/service.ts` (C-31, C-35, O-20).

## Commandes et résultats

- **Rouge avant LIRE** (service et session à `1cbae785`) : **14 rouges sur 16**. Les 2 verts sont les gardes (Lea/Sec, mode individuel).
- **Nouveaux cas de la reprise** :

  | Cas | Ce qu'il vérifie |
  |---|---|
  | Ora, OraV | même refus de LIRE pour « haute » et pour « normale », sur `items.update` et `proposals.accept` |
  | Wil `items.restore` | L3, L4 |
  | Gui | invité sans lecture ordinaire (L1) |
  | écritures de service de Wil | transition, suppression, rétablissement (L2) |
  | Nob | M2 |
  | Ora en service | même refus pour « haute » et « normale » |
  | Lec | refus ordinaire de service avec `target: null` (M2) |
  | WilP | projet listé nommé, jamais l'élément |

- Après LIRE, sur le commit LIRE seul : LIRE, ACCEPT, m2r1, REGEN et fuites-preparation donnent **108/108**. Le typecheck du nœud est OK.
- Sur l'assemblage HIST : essais ciblés `acces-*`, `access*`, `meetings*`, `history*`, `proposals*`, `sec*` et `portfolio*` (intégration et unitaires) : **101 fichiers, 911 verts**, 7 ignorés, 0 rouge (Vic compris).
- `npm run typecheck` : OK. `lint:boundaries` : conformes. `lint:overlaps` : aucun chevauchement.
- **e2e** (build, puis meetings, meetings-invite, history-amont, proposals, tranche1, transition-scope, uc08-lecture-limitee, uc08-copie-regle, access, permissions, ux-mon-travail-liste, copie-partielle, recordings) : **24/24**.
- **Suite complète** sur l'assemblage : voir la fin de ce rapport.
- **Coût** (banc de la relecture `zz-revlhb-cout`) : 2 000 écritures de service par Pat, lecture sous règle : médiane 518 ms. La machine est chargée : la relecture mesurait 408 → 394 ms.

## Mutations (16 jouées, puis retirées)

Script : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/lire/mutate2.py`. Sortie : `…/lire/mutations-final.txt`.

| Mutation | Rouges | Mutation | Rouges |
|---|---|---|---|
| garde de `check` retirée | 12 | point (2) retiré | 2 |
| cible gardée dans le refus (M8) | 3 | M8 réduit au refus de LIRE (M2) | 1 (Lec) |
| capacité d'abord, appel direct (M1) | 1 (Ora/OraV) | capacité d'abord, service (M1) | 1 |
| contrôle refait au rejeu reçu | 1 | `items.get` seul pour une réunion | 1 (Sec) |
| élément de module ignoré | 1 (WoP) | lecture du projet au lieu de l'élément | 3 |
| existence par `lookup.item` sans protection | 1 (rattachement-reunion) | **L1** dérivées comptées (`items.get`) | 1 (Gui) |
| **L2** point (2) limité à `items.update` | 1 | **L3** lignes supprimées ignorées | 2 |
| **L4** identifiants montrés | 11 | L1b dérivées comptées (`meetings.get`) | **0, mutation équivalente** |

L1b est équivalente : `meetings.get` n'est pas dans `GUEST_READ_METHODS` (`reach.ts`), donc l'invité n'y gagne rien.

## Lignes proposées

- **Journal des contrats** : « 2026-10-25 — uc08-LIRE (`0748a5a1`) : aucun contrat modifié. `ServiceWriteDecision.details` peut porter `readRequired: true`. `session.authorizeServiceWrite` lève `FORBIDDEN` avec `target: null` pour tout refus (M8, M2 ; passage C-3 demandé). »
- **STATUS UC-08 / UC-36** : « LIRE construite (`0748a5a1`, à intégrer) : en équipe, écrire un élément exige de le lire, décidé avant la capacité (sans oracle) ; appel direct, élément tenu par un module, écritures de service ; refus `readRequired` sans valeur ni identifiant ; jamais au rejeu reçu. Limite FRR « Wo garde i2 et i6 » levée. »

## Limites et points ouverts

- **Écritures `recordings.*`** : elles exigent désormais de lire la réunion. Par exemple, Rec (groupe `recordings`) est refusé sur `recordConsent` d'une réunion qu'il ne lit pas (P8). C'est un changement de comportement, à écrire dans les guides (clause G4a).
- **Liens (Lin, P3)** : `links.create` a pour cible le projet. Un compte qui écrit les liens les pose depuis une action qu'il ne lit pas, et le message de cycle cite « A-2 … A-1 ». C'est conforme à la fiche (le lien n'est pas un élément) ; « modifier sans voir » reste ouvert jusqu'à la ligne K de la grille.
- **`baselines.capture` avec `changeId`** : la cible est le projet. Les messages `VALIDATION` disent le type et l'état d'une demande que le compte ne lit pas. C'est hors de LIRE, à traiter avec la grille ou par le module.
- **Refus antérieurs changés par M1** : un compte qui ne lit pas l'élément reçoit le refus de LIRE même sans la capacité d'écriture. Les messages ordinaires (« n'a pas la permission … ») ne sont plus rendus dans ce cas. Seul V5 dépendait de ce texte.
- **Compte absent ou désactivé** : refus ordinaire, au texte fixe, avant LIRE.
- La revue indépendante est à refaire sur la reprise.

## Suite complète (assemblage `340b0610`)

`TMPDIR=/dev/shm/lire/tmp npx vitest run --maxWorkers=3` (692 s) : 563 fichiers, 6 317 essais, **10 échecs dans 6 fichiers**. Ce sont tous des échecs d'environnement connus : documents-one ×4, formats-pieces ×2, formats-matrix, extensions-x3 ×1, x3-securite ×2.
