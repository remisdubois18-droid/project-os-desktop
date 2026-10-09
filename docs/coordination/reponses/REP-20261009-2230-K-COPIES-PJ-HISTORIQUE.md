# REP-20261009-2230-K-COPIES-PJ-HISTORIQUE — Copies partielles : état, pièces jointes à la demande, historique du point

## Modèle de la copie partielle (code de `5aac9c15`)

- **Objectif** (Q-10 (ii), Q-11) : un compte limité par une règle ou une portée type/objet reçoit, en lecture
  seule, ce que `items.get` lui accorde d'un projet qu'il ne lit pas entier — sans jamais recevoir les
  opérations du projet ni ses tables de modules.
- **Données** : document `project` (nom, part de méthode) et documents `item` (id, projet, référence, type,
  titre, valeurs, `rev`, `updatedAt`) — **ni état, ni pièces jointes, ni historique** (`partialItemDocumentSchema`,
  strict). Rangés dans `sync_copy_documents`, jamais dans les tables réelles ; le réel prime toujours.
- **Sécurité / confidentialité** : décision par objet au point (`accountReadsItem`) à chaque tirage ; projet sans
  objet lisible jamais émis ; `withdraw` à la perte de droit ; lecture locale accordée par la copie détenue
  (`copyReadGranted`), jamais d'écriture.
- **Hors ligne** : la copie se lit hors ligne ; elle se met à jour au tirage suivant. **Volumétrie** : bornée à
  1 000 documents par tirage, mémoire de remise par nœud. **Conflits** : aucun (lecture seule, remplacée entière).
- **Historique** : le poste n'a aucun événement d'un projet reçu en copie (les événements arrivent avec les
  opérations) — l'onglet est vide sans le dire.
- **Pièces jointes** : le point sert déjà un contenu à la demande, décidé au moment de la requête, pour un lecteur
  du projet ou un invité actif (L4.7) ; jamais pour un lecteur partiel.

## Options étudiées pour les pièces jointes

| Option | Effet | Retenue |
|---|---|---|
| Inclusion automatique des fichiers | volume non borné vers des postes restreints ; fichiers restés sur le poste après perte du droit | non |
| Inclusion facultative (case par copie) | même problème de rétention ; réglage de plus à expliquer | non |
| **Métadonnées dans la copie, fichier récupéré à la demande** | rien de lourd sans geste de l'utilisateur ; le point décide au moment de la demande avec les droits du moment ; même canal que les invités (L4.7) | **oui** |
| Seuil de taille | inutile avec la demande explicite | non |
| Exclusion explicite de fichiers | aucun besoin exprimé ; la décision par objet suffit | non |

## Décision (coordination)

1. **Capacité `partial-v2`** annoncée par le poste (`x-pos-caps`, liste à virgules, avec `link-end`) : le point
   ajoute alors aux documents `item` deux champs facultatifs — `state: string | null` (clé de l'état ; libellé
   calculé au poste par la méthode de la copie) et `attachments: {id, fileName, size, sha256}[]` (lignes gérées
   dont l'objet est le propriétaire). Sans la capacité : documents actuels, inchangés (poste ancien jamais
   cassé). Schéma : extension stricte acceptant les deux formes. `itemFromCopy` pose `state`.
2. **Propriétaire d'une ligne gérée** : `ManagedFilesDeclaration.ownerColumn?: string` (ajout à `types.ts`) —
   déclaré par les réunions (`meeting_id`). Le point l'emploie pour les métadonnées (1) et pour la **décision de
   lecture d'un contenu** : `GET`/`HEAD` accordé aussi quand le compte lit l'objet propriétaire d'une ligne qui
   désigne le couple (`accountReadsItem`) ; sinon `404` comme aujourd'hui.
3. **Récupération à la demande** (module `sync`) : `sync.fetchContent({ copyKind: 'item' | 'meeting', copyId,
   attachmentId })` — seulement si la copie détenue **liste** cette pièce (sinon `NOT_FOUND`, aucune requête) et
   si le compte courant est le titulaire du jeton ou qu'aucun compte n'est choisi (règle M109-1b ; sinon
   `FORBIDDEN`). Téléchargement en flux (lot transport), empreinte et taille vérifiées, rangé dans un **cache lié à
   la copie** `files/.copies/<genre>-<id>/<attachmentId>-<nom sûr>` ; rend le chemin à ouvrir. Cache **purgé** au
   `withdraw` de la copie et quand un remplacement ne liste plus la pièce ; ouverture refusée si la copie ne la
   liste plus. Point injoignable : message lisible, fichier déjà en cache ouvrable tant que la copie le liste.
   Catalogue : `always` (décision locale ci-dessus, puis le point décide).
4. **Historique du point** : nouvelle route `GET /v1/history?projectId=…&entityId=…&limit=…` (ajout ; point ancien :
   `404` → « non disponible ») — le point lit son historique puis le **filtre événement par événement pour le
   compte du jeton** (même règle que `filterResult('history.list')`, factorisée pour un compte donné), au plus 500.
   Poste : `sync.remoteHistory({ projectId?, entityId?, limit? })` → `{ source: 'point', fetchedAt, events }` ou
   `{ source: 'unavailable', reason }` ; jamais rangé sur le poste. Même règle de compte que (3).
5. **Écrans** (U) :
   - copie partielle : badge d'état d'après `state` ; section « Pièces jointes » d'un élément (nom, taille ;
     « Récupérer et ouvrir » ; en cache : « Ouvrir » ; erreur : texte du refus) ;
   - copie invitée : mêmes actions sur ses pièces jointes ;
   - historique d'un projet ou d'un élément en copie : sources distinguées — « Historique disponible sur ce
     poste » (local), « Historique complet autorisé, récupéré du point le {date} » (bouton « Récupérer auprès du
     point », appel automatique à l'ouverture si un point est configuré), « Historique non disponible hors ligne :
     seul l'historique de ce poste est affiché. » ; toujours : « Les événements des éléments hors de votre
     périmètre ne sont pas affichés. »

## Fichiers attribués

K : `src/core/sync/protocol.ts` (ajouts), `src/backend/modules/types.ts` (ajout `ownerColumn`),
`src/backend/sync-server/**`, `src/backend/modules/sync/**`, `src/backend/modules/access/service.ts` (filtrage
d'historique pour un compte), `src/backend/modules/core/items.ts` (`itemFromCopy`), `src/core/access/catalog.ts`
(deux entrées), `src/core/contracts/api/sync.ts` (deux méthodes), `src/backend/modules/meetings/index.ts`
(déclaration `ownerColumn`). U : `src/renderer/features/projects/**`, `src/renderer/features/meetings/**`.
`tests/**` ; fiches K et U. Rien d'autre.

## Essais attendus

Copie partielle avec et sans pièces jointes ; fichier volumineux récupéré en flux (mémoire bornée) ;
synchronisation ultérieure (pièce ajoutée/retirée à distance : métadonnées remplacées, cache purgé) ; travail hors
ligne (point arrêté : refus lisible, cache ouvrable) ; retour en ligne ; fichier du cache supprimé (récupéré de
nouveau) ; modification distante (état et valeurs remplacés) ; historique incomplet (local vide + note) ;
historique récupéré du point (événements filtrés : jamais un élément illisible) ; compte à portée partielle dont
le droit est retiré (copie retirée, cache purgé, point `404`) ; poste sans `partial-v2` (documents actuels) ;
sécurité : pièce non listée (aucune requête), compte non titulaire (`FORBIDDEN`), nom de fichier hostile (nom
sûr), lien dans le cache (refus), lecteur non autorisé au point (`404`). Régressions : `copies-*`, `acces-copies`,
`meetings-copies`, `collaboration-l7-preuve`, `sync-*`, e2e `access-*`.
