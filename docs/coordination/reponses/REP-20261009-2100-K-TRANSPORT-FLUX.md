# REP-20261009-2100-K-TRANSPORT-FLUX — Contenus des fichiers gérés transférés en flux, jamais entiers en mémoire

## Constat (code de `5aac9c15`)

Le dépôt au magasin du poste (`files.stage`) copie déjà en flux. Le **transport** ne l'est nulle part :

- envoi du poste : `ManagedFiles.deposit` → `readFileSync(this.files.pathOf(ref))` puis `PUT` d'un `Uint8Array`
  (`modules/sync/contents.ts`) ;
- serveur du point : le corps est accumulé (`chunks` puis `Buffer.concat`, `sync-server/server.ts`) jusqu'à
  `CONTENT_MAX_BYTES` (128 Mio) ;
- magasin du point : contenu rangé en `BLOB` SQLite (`sync-server/contents.ts`, `contenus-du-point.sqlite`), lu
  entier par `get` et renvoyé par `Buffer.from(stored.data)` ;
- réception du poste : `boundedFetch` accumule la réponse, puis `stageBytes` l'écrit dans un fichier temporaire.

Une pièce jointe de 100 Mio occupe donc plusieurs fois sa taille en mémoire, des deux côtés.

## Décision (coordination)

Transfert de bout en bout en flux pour les **fichiers gérés** (pièces jointes, `CONTENT_MAX_BYTES`) :

1. **Transport commun** (`src/core/providers/transport.ts`, ajout sans effet pour les appelants actuels) :
   `boundedFetch` accepte un corps en flux (`ReadableStream<Uint8Array>` + longueur annoncée, `duplex: 'half'`
   pour `fetch`) et une destination de réponse en flux (fonction appelée par morceau, borne `maxBytes`
   toujours appliquée, rien d'accumulé). Le cœur reste sans `node:fs` : les fichiers sont ouverts côté backend.
2. **Poste** : `deposit` envoie le contenu du magasin par flux de fichier (longueur = taille de la référence) ;
   les trois transports (`localhost`, transport épinglé, `fetch` par défaut) écrivent le corps en flux ; les
   lectures (`ensureForOp`, `receive`) écrivent la réponse en flux dans un fichier temporaire en calculant
   l'empreinte au fil de l'eau, puis `files.stage` ; empreinte ou taille fausse → fichier temporaire retiré,
   rien de rangé. Descripteurs toujours fermés (succès, erreur, délai dépassé, abandon).
3. **Serveur du point** : pour `PUT` sur `/v1/contents/…`, le corps est écrit en flux dans un fichier temporaire
   du dossier du point (empreinte et taille calculées au fil de l'eau ; borne dépassée → `413`, requête
   détruite, fichier retiré) ; `GET` répond par flux de fichier avec `content-length`. Aucun corps de contenu
   accumulé.
4. **Magasin du point, version 2** : métadonnées en SQLite (table `contents` sans colonne `data`), octets en
   fichiers nommés par l'empreinte (dédoublonnés entre projets) dans `<dossier du point>/contenus-du-point/`,
   **hors de l'espace du point** (`<dossier>/espace`) : jamais dans l'état initial ni dans une sauvegarde de
   l'espace. Rangement par création exclusive puis renommage atomique dans ce dossier (jamais de lien suivi) ;
   chemin dérivé de l'empreinte validée seulement. Retrait d'un couple : ligne supprimée ; fichier réécrit de
   zéros puis supprimé quand plus aucune ligne ne l'utilise (effacement soigné, au mieux — consigné : non
   garanti sur SSD ni sur système de fichiers journalisé, comme `secure_delete` de SQLite).
5. **Migration 1 → 2** à l'ouverture du magasin : chaque `BLOB` écrit dans son fichier (un à la fois, écriture
   temporaire puis renommage), puis table reconstruite sans `data` dans une transaction, `user_version = 2`,
   place rendue (`VACUUM`). Reprise sûre après interruption (fichiers déjà écrits sautés, table non basculée
   recommencée). Un magasin d'une version plus récente reste refusé (règle existante). Nouvelle installation :
   version 2 directement.
6. **Inchangé** : bornes (`CONTENT_MAX_BYTES`, 100 Mio des pièces jointes au module), contrôles d'accès du
   point, codes `404`/`410`, protocole, `fileRefSchema`. Les **contenus partagés** (ADR-K8, ≤ 4 Mio, rangés en
   table propre au poste) restent en mémoire, bornés : hors de ce lot, consigné. Reprise partielle (plages
   d'octets) : non prévue par le protocole — un envoi interrompu est refait entier au cycle suivant
   (`HEAD` d'abord), consigné.

## Fichiers attribués

`src/core/providers/transport.ts` (ajout), `src/backend/modules/sync/service.ts`,
`src/backend/modules/sync/contents.ts`, `src/backend/sync-server/server.ts`,
`src/backend/sync-server/authority.ts`, `src/backend/sync-server/contents.ts`, `tests/**`,
`docs/chantiers/K-collaboration.md` (entrée datée). Rien d'autre.

## Essais attendus

Petit fichier, fichier moyen (≈ 10 Mio), fichier proche de la borne (≈ 99 Mio) par la chaîne réelle
poste → point → poste ; plusieurs envois successifs ; coupure réseau pendant l'envoi (contenu en attente,
renvoyé au cycle suivant, aucun fichier temporaire ni ligne laissés au point) ; borne dépassée (`413`, rien
rangé) ; empreinte fausse (`400`, rien rangé) ; contenu absent au moment du dépôt (verdict « introuvable »
L4.7b inchangé) ; erreur de lecture pendant l'envoi ; descripteurs fermés ; migration d'un magasin version 1
réel (lignes, octets servis à l'identique), reprise après migration interrompue, nouvelle installation,
version plus récente refusée ; dossier des contenus absent de l'état initial et des sauvegardes de l'espace
du point. **Mesure mémoire** (pic de `arrayBuffers`/`external` et `rss` pendant l'envoi et la réception) pour
≈ 1 Kio, ≈ 10 Mio, ≈ 99 Mio, **avant** (code actuel) et **après** : la consommation ne doit plus croître avec
la taille du fichier. Régressions : suites `sync-*`, `meetings-attachments`, `collaboration-l7-preuve`,
`point-balayage`, `hosting*`, `extensions*` (transport commun), `migrations-frozen`.
