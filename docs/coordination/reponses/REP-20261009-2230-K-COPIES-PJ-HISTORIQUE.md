# REP-20261009-2230-K-COPIES-PJ-HISTORIQUE — Copies : état, historique du point, pièces jointes récupérables

## Constat préalable (vérifié dans le code, `5aac9c15`)

- **`FIELD_TYPES` n'a pas de type fichier** (`src/core/contracts/method.ts`) et la seule table `managedFiles` est
  `meeting_attachments` : **un élément ne peut pas porter de pièce jointe**. « La copie partielle ne transporte
  pas les fichiers joints » signifie donc, dans le produit réel :
  - les **copies de réunion des invités** portent les métadonnées des pièces jointes
    (`guestAttachmentSchema` : `id`, `fileName`, `size`, `sha256`) et le point sert déjà leurs octets à un invité
    actif (L4.7, prouvé L7) — mais **aucune méthode du poste ne permet de les récupérer** : pas de chemin local,
    pas d'ouverture ;
  - les **copies partielles d'éléments** n'ont rien à transporter : pas de champ `state` non plus (le document
    `item` du protocole ne le porte pas — `partialItemDocumentSchema`), alors que le repli `items.get` le rend.
- **Historique** : un poste qui ne reçoit que des copies n'a aucun événement de ces projets (les événements
  arrivent avec les opérations) ; `history.list` sur une copie rendra toujours une liste vide sans le dire.
- **Documents liés aux éléments** : le module documents n'a pas de bloc `replication` — non transportés, hors
  portée (limitation séparée, déjà documentée).

## Options étudiées pour « inclure les pièces jointes dans une copie »

| Option | Effet | Retenue |
|---|---|---|
| Inclusion automatique des fichiers | volume non borné vers des postes restreints ; fichiers restés sur le poste après perte du droit | non |
| **Métadonnées (déjà fait pour les invités), fichier récupéré à la demande** | rien de lourd sans geste ; le point décide au moment de la demande avec les droits du moment ; canal existant L4.7 | **oui** |
| Copier des pièces jointes d'éléments | n'existe pas (aucun champ fichier sur les éléments) | sans objet |

## Décision (coordination)

1. **Capacité `partial-v2`** annoncée par le poste (`x-pos-caps`, avec `link-end`) : le point ajoute alors aux
   documents `item` le champ facultatif `state: string | null` (clé de l'état ; libellé calculé au poste par la
   méthode de la copie). Sans la capacité : documents actuels inchangés. Schéma : extension stricte acceptant les
   deux formes. `itemFromCopy` pose `state`.
2. **`GET /v1/history?projectId=…&entityId=…&limit=…`** au point (ajout ; point ancien : `404` → « non
   disponible ») : le point lit son historique puis le **filtre événement par événement pour le compte du
   jeton** (même règle que `filterResult('history.list')`, factorisée pour un compte donné), au plus 500.
   Poste : `sync.remoteHistory({ projectId, entityId?, limit? })` → `{ source: 'point', fetchedAt, events }` ou
   `{ source: 'unavailable', reason }` ; jamais rangé sur le poste. Compte courant : titulaire du jeton ou aucun
   compte choisi (règle M109-1b), sinon `FORBIDDEN`. Catalogue : `always`.
3. **Récupération de contenu** (module `sync`, deux méthodes, catalogue `always` + même règle de compte) :
   - `sync.fetchContent({ sha256, size })` → `{ state: 'present' | 'fetched' }` : si le contenu est absent du
     magasin de l'espace, téléchargement **en flux** (lot transport), empreinte et taille vérifiées, rangé dans
     `CONTENTS_DIR`. `NOT_FOUND` si le point refuse (`404`/`410`) ou sans point configuré ; autres erreurs
     lisibles. Le point fait la vraie décision (lecteur du projet, invité actif — règles L4.7 inchangées).
   - `sync.fetchCopyAttachment({ copyKind: 'meeting', copyId, attachmentId })` → `{ absolutePath }` : seulement si
     la copie détenue **liste** cette pièce (sinon `NOT_FOUND`, aucune requête). Téléchargement en cache lié à la
     copie `files/.copies/meeting-<copyId>/<attachmentId>-<nom sûr>` ; cache **purgé** au `withdraw` de la copie et
     quand un remplacement ne liste plus la pièce ; `NOT_FOUND` si la copie ne la liste plus. Point injoignable :
     erreur lisible, fichier déjà en cache ouvrable tant que la copie le liste.
4. **Écrans** (U et C) : badge d'état sur un élément en copie ; pièces jointes d'une copie de réunion invitée :
   « Récupérer » puis « Ouvrir » (chemin du cache), texte du refus lisible ; historique d'un projet ou d'un
   élément en copie : sources distinguées — « Historique disponible sur ce poste » (local), « Historique complet
   autorisé, récupéré du point le {date} » (bouton « Récupérer auprès du point », appel automatique à l'ouverture
   si un point est configuré), « Historique non disponible hors ligne : seul l'historique de ce poste est
   affiché. » ; toujours : « Les événements des éléments hors de votre périmètre ne sont pas affichés. »

## Fichiers attribués

K : `src/core/sync/protocol.ts` (ajouts), `src/backend/sync-server/**`, `src/backend/modules/sync/**`,
`src/backend/modules/files/**`, `src/backend/modules/access/service.ts` (filtrage d'historique pour un compte),
`src/backend/modules/core/items.ts` (`itemFromCopy`), `src/core/access/catalog.ts` (trois entrées),
`src/core/contracts/api/sync.ts` (trois méthodes). U : `src/renderer/features/projects/**`.
C : `src/renderer/features/meetings/**`, `src/backend/modules/meetings/**`, `src/core/contracts/api/meetings.ts`.
`tests/**` ; fiches. Rien d'autre.

## Essais attendus

Copie partielle avec `state` (badge) ; `partial-v2` absent (documents actuels) ; `sync.remoteHistory` : événements
filtrés au point (jamais un élément illisible, jamais un autre projet), `limit`, point arrêté (`unavailable`),
compte non titulaire (`FORBIDDEN`) ; `sync.fetchContent` : contenu déjà présent (`present`, aucune requête),
téléchargé (`fetched`, empreinte vérifiée, flux borné), `404`/`410` (`NOT_FOUND`), sans point (erreur lisible),
taille/empreinte fausse (refus) ; `sync.fetchCopyAttachment` : pièce listée (chemin, ouvert), non listée
(`NOT_FOUND`, aucune requête), copie retirée (cache purgé), remplacement sans la pièce (cache purgé, `NOT_FOUND`),
nom hostile (nom sûr), hors ligne (cache ouvrable, nouveau refus lisible), compte non titulaire (`FORBIDDEN`).
Régressions : `copies-*`, `acces-copies`, `meetings-copies`, `collaboration-l7-preuve`, `sync-*`, `point-*`,
e2e `access-*`.
