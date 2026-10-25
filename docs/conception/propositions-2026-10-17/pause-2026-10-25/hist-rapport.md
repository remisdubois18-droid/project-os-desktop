# Rapport de tranche uc08-HIST : l'historique suit la lecture de chaque élément (second tour, relecture LH2)

- **Commits** : `78061ecd` (HIST, titre inchangé) puis `2301681c` (uc08-LIRE-f, essai seul). Ils sont sur la tête de la branche `74dfbb7e` (LIRE poussée). Branche locale `claude/uc08-lire-hist-blanc`, non poussée.
- HIST remplace `4a7c0c40`, rejouée par cherry-pick sans conflit, puis corrigée.
- **Origine** : D-SEC-5 (SEC, attribuée à UC08), B2 de la relecture v18, REV-IA-3, REV-DR-8. Reprises : relecture LHB (M1, M2, H1 à H4), puis relecture LH2 (N-H1, HM2, HM4, LM4).

## Règle construite

`filterHistoryEvents` : un événement n'est rendu que si le compte lit ce dont il parle, **aussi** quand l'historique du projet est lisible. Les règles sont celles du **Journal** (SEC-2c, `backup/audit.ts`). La lecture d'un élément est décidée par sa décision ordinaire (`readsElement`, la même que LIRE).

| Entité de l'événement | Décision |
|---|---|
| élément (ligne `items`, suppression logique comprise ; réunion, document) | `items.get`, ou `meetings.get` / `documents.get` selon le trait ; jamais la seule invitation ; ligne d'un autre projet que l'événement : refusée |
| proposition | objet visé (sa lecture) ou objet à créer (`items.get` sur ses valeurs) ; inconnue : tout le projet |
| fiche du projet (`entityKind: 'project'` sur le projet : création, modification, phases, jalons, références, clôture, réouverture) | `projects.get` |
| lien | deux extrémités lues ; extrémité absente des tables : lecture de tout l'espace ; sans extrémités : tout le projet |
| événement portant `data.meetingId` (`recording`, `recording_consent`, `recording_capture`) | la réunion |
| `item:*` sans ligne | copie détenue, ou tout le projet |
| autre genre (transcription, refus, import, connecteur…) | lecture de tout le projet (fiche et chaque objet, **supprimés compris**) |
| **hors projet** | **administrateur seul (SEC-5)** — nouveau au second tour |

**Réduction** : sans lecture de tout le projet, tout événement gardé est réduit (`reduceObjectEvents`), voie « projet » comprise.

**Second tour, N-H1 (règle 6 de la fiche)** : pour un compte qui n'administre pas l'espace, deux règles du Journal s'appliquent aux événements gardés et réduits (`neutralForReader`).
- Motif d'un refus d'accès (`access_*` avec `message`) d'un **autre** compte : remplacé par `NEUTRAL_DENIAL_MESSAGE`, le texte du Journal. Le refus du compte lui-même reste tel quel.
- Hors contenu d'objet (`OBJECT_CONTENT_EVENTS`), un événement dont les données ou les changements nomment un autre projet que le compte ne lit pas (`projects.get`) est rendu neutre (`neutralNames`). Le nom compte qu'il soit actuel ou passé : création et renommages, comme M2-1 du Journal.

**Administrateur** : défini comme dans le Journal. C'est un compte à qui chaque capacité d'administration du catalogue est accordée sur l'espace. Il reçoit tout tel quel.

**Code du Journal non réutilisé** : `administers`, `NEUTRAL_DENIAL_MESSAGE` et `neutralNames` ne sont pas exportés par `backup/audit.ts`, et l'import entre modules est interdit (`lint:boundaries`). Ils sont donc **recopiés** dans `access/service.ts` (`administersWorkspace`, `NEUTRAL_DENIAL_MESSAGE`, `neutralForReader`, `projectNamesOf`). C'est une copie de plus, à résorber par le **port commun D-SEC-4**.

**Raccourci** : un lecteur sans condition de tous les objets **et** de toutes les fiches de l'espace reçoit les événements de projet tels quels. HM2 est maintenant essayé (cas Itm). Ce raccourci ne vaut pas pour le hors projet : SEC-5 s'applique.

## Fichiers

- `src/backend/modules/access/service.ts` :
  - `filterHistoryEvents` ;
  - `entireProjectReader` ;
  - `elementEvents` ;
  - nouveaux au second tour : `administersWorkspace`, `neutralForReader`, `projectNamesOf`, `NEUTRAL_DENIAL_MESSAGE`.
- `tests/integration/acces-historique-lecture.test.ts` : 11 cas.
- uc08-LIRE-f : `tests/integration/acces-lire-pour-modifier.test.ts`, un cas LM4 (17 cas au total).

## Cas (11)

| Cas | Ce qu'il vérifie | Point |
|---|---|---|
| Carla | ni SECRET-DEC, ni SECRET-D1, ni proposition, ni fiche non lue, ni réunion non lue | H1 |
| Carla P5/P6 | ni liens, ni enregistrement, ni accord | P5, P6 |
| Hob | historique de la seule décision : rien | — |
| Gus | invité : rien | H2 |
| Xq | ligne d'un autre projet retirée | H4 |
| Sec P7 | réduction sur la voie « projet » | P7 |
| Lecteur de tout | historique du projet égal à celui de l'administrateur ; **rien hors projet**, alors que l'administrateur en reçoit | SEC-5, rouge |
| **N-H1** | voir ci-dessous | N-H1 |
| **Itm** | lit tous les objets, aucune fiche : aucun événement de fiche, ni SECRET-PROJ | HM2 |
| **Ty** | lit la fiche et les actions ; la seule décision est supprimée : l'événement d'un objet disparu est retiré, car Ty ne lit pas tout le projet | HM4 |
| Doc / Nod | document lu par `documents.get` | H3 |

Le cas N-H1 vérifie, pour Carla :
- aucun événement hors projet ;
- ni « Projet caché », ni son ancien nom.

Il vérifie, pour Vp (qui lit tout Travaux) :
- le motif du refus de Xs est neutre ;
- le refus de Vp lui-même est gardé ;
- les événements qui nomment « Projet caché » ou « Ancien nom secret » sont neutres ;
- pour le lecteur de tout, ces mêmes événements ne sont pas neutres.

## Commandes et résultats

- Essais ciblés `acces-*`, `access*`, `history*`, `sec*`, `pil*`, `meetings*` (intégration et unitaires) : **94 fichiers, 864 verts**, 1 ignoré, 0 rouge.
  - FHL et FRR restent verts, ainsi que les essais `sec*`, dont le Journal.
  - Aucun autre essai ne dépendait des événements hors projet pour un compte non administrateur.
- `npm run typecheck` : OK. `lint:boundaries` : conformes. `lint:overlaps` : aucun chevauchement.
- Suite complète : voir la fin du rapport.

## Mutations (40, toutes rejouées, anciennes et nouvelles)

Sortie : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/lire/mutations-final2.txt`.
- **39 rouges sur 40.** La survivante, L1b, est équivalente : `meetings.get` n'est pas dans `GUEST_READ_METHODS`.
- LIRE : 16 mutations, plus **LM4**, attrapée par le cas uc08-LIRE-f.
- HIST, premier tour : 14 mutations, toutes rouges.
- **Second tour** :

  | Mutation | Rouges |
  |---|---|
  | SEC-5 retiré | 2 |
  | motif gardé | 1 |
  | motif propre neutralisé | 1 |
  | noms ignorés | 1 |
  | noms passés ignorés | 1 |
  | administrateur pour tous | 2 |
  | **HM2** raccourci sans fiches | 1 (Itm) |
  | **HM4** tout le projet sans les supprimés | 1 (Ty) |

## À corriger dans la fiche (H2), par la coordination

La **règle 1 de la fiche (l. 688)** est à corriger : HIST, comme le Journal (relecture B-1 de SEC-2c) et `reach.ts`, ne compte pas l'invitation pour l'historique (cas Gus). La fiche dit le contraire.

## Lignes proposées

- **Journal des contrats** : « 2026-10-25 — uc08-HIST (`78061ecd`) : aucun contrat modifié. Le comportement de `history.list` (et de `GET /v1/history` du point) change : règles du Journal (SEC-2c) — appartenance par élément, lien, proposition, fiche, réunion ; réduction sur toutes les voies ; hors projet réservé à l'administrateur ; motif des refus d'autrui et noms de projets non lus neutres. »
- **STATUS UC-36** : « HIST construite (`78061ecd`, à intégrer) : `history.list` suit la grille comme le Journal (D-SEC-5, B2, règle 6 de la fiche). »

## Limites et points ouverts

- **Code dupliqué** : les règles du Journal sont recopiées (quatrième copie de fait). Il faut un port commun (D-SEC-4).
- **Proposition** : `history.list` résout l'objet visé ; le Journal exige la lecture de tout son projet. L'écart est gardé, comme la consigne du premier tour le demandait.
- **Le point** (`GET /v1/history`) passe par le même filtre ; SEC-5 et les neutralisations s'y appliquent aussi. L'administrateur y est décidé pour le compte du jeton.
- **Charge** : `neutralForReader` relit la table `projects`, puis les événements de nom de chaque projet non lu, une fois par appel. Ce n'est fait que pour un compte non administrateur ; le hors projet n'est plus calculé pour lui.
- La revue indépendante est à refaire sur le second tour.

## Suite complète (`2301681c`)

Commande : `TMPDIR=/dev/shm/lire/tmp npx vitest run --maxWorkers=3`. Durée : 739 s. Couverture : 567 fichiers, 6 339 essais.

Résultat : **11 échecs dans 7 fichiers**.
- 10 échecs viennent de l'environnement connu : documents-one ×4, formats-pieces ×2, formats-matrix, extensions-x3 ×1, x3-securite ×2.
- 1 délai dépassé sous charge : controle-chevauchements-portee. Relancé seul, il est vert (4/4).

## Finition uc08-HIST-f (`ab1ba4d5`, relecture HIST3)

- **Écart avec le Journal levé** : `neutralForReader` neutralise maintenant aussi le motif du refus du compte lui-même (`NEUTRAL_DENIAL_MESSAGE`), comme le Journal (sonde R3). Le cas Vp vérifie que son propre refus est neutre.
- **NM2** : nouveau cas Ges (gestionnaire délégué, groupe `access` sur l'espace, historique). Il reçoit 0 événement hors projet. La mutation NM2 (administrateur = la seule gestion des droits) le fait échouer.
- **NM4** : le cas du lecteur de tout vérifie que les motifs des refus d'autres comptes sont neutres, raccourci compris. La mutation NM4 le fait échouer.
- **Mutations** : 42 rejouées, 41 échouent. Elles comprennent NM2, NM3, NM4 et l'inverse « motif propre gardé ». La seule survivante est L1b, équivalente. Sortie : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/lire/mutations-final3.txt`.
- **Essais ciblés** (`acces-*`, `access*`, `history*`, `sec*`, `pil*`, `meetings*`) : 94 fichiers, 865 verts, 1 ignoré.
- **Typecheck et lints** : `typecheck` OK, `lint:boundaries` conformes, `lint:overlaps` sans chevauchement.
- **Suite complète** (770 s) : 567 fichiers, 6 340 essais, 10 échecs dans 6 fichiers, tous de l'environnement connu (documents-one ×4, formats-pieces ×2, formats-matrix, extensions-x3 ×1, x3-securite ×2).
