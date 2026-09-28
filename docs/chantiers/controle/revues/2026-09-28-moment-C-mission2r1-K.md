# Revue indépendante — chantier K, relance 1 de la mission 2

Revue faite le 2026-09-28 (environ 12:44Z à 13:20Z), en lecture seule sur le dépôt principal (moment C,
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Demande revue : LIV-20260928-1245-K
(`docs/coordination/LIVRAISONS.md` de la coordination, l. 630 à `bf6d8f6`).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête **`2d1838c`** (inchangée après le dernier `git fetch --all
  --prune`). Tête revue précédemment : `d5b96ea`.
- Commits revus (`git log d5b96ea..2d1838c`) :
  - `cab3b09` : fusion de la coordination `a3da923` (N intégré, libellés `sync` du journal, test `meetings-access`
    adapté pour K-10) ;
  - `9bae6f0` : accusé de réception (fiche) ;
  - `c5d43c2` : corrections M2-K-1 à M2-K-11, précisions de N, masquage K-10 ;
  - `2d1838c` : compte rendu.
- Coordination : `a3da923` quand K a fusionné ; **`bf6d8f6`** au début de la revue (intégration de L, 12:46Z) ;
  **`a352103`** à la fin (documents seulement : revue de M, livraisons, registre des décisions). M : `1072359` au début,
  **`a8c0f8d`** à la fin (relance 2 de M). Les fusions à blanc sont faites avec `bf6d8f6`, puis refaites avec
  `a8c0f8d` (qui contient `a352103`).

**Mentions** : **démontré** (essai exécuté par la revue) ; **lu** (déduit du code) ; **probable** (non vérifiable ici).

**Fichiers d'essai** (dans `scratchpad/gen/`) : `revue-m2r1-K-essais.test.ts.txt` (essais V1 à V7 ; à copier dans
`tests/integration/` sous un nom `.test.ts` ; les `expect` décrivent le comportement **observé** sur `2d1838c`),
`revue-m2r1-K-mutations.py` et `.out` (mutations), `revue-m2r1-K-defaut.test.ts.txt` (recensement de la règle par
défaut).

---

## Verdict : K peut être intégré en l'état

- Contrôle des chevauchements (P-3) : **aucun chevauchement trouvé**. Les 23 fichiers modifiés par K depuis la base
  commune appartiennent tous à K ; fusions à blanc sans conflit avec la coordination (`bf6d8f6`, puis `a352103`), L, M et N.
- `npm run check` et `npm run verify` sont verts sur `2d1838c` : vitest **1041 réussis, 4 ignorés** ; Playwright
  **58 réussis**. Fusion à blanc avec `bf6d8f6` : `npm run check` et `npm run verify` verts (vitest **1087 réussis, 4 ignorés** ;
  Playwright **58 réussis**). Fusion à blanc avec `bf6d8f6` puis M (`1072359`) : `npm run check`
  vert (vitest **1118 réussis, 4 ignorés**) ; refaite avec la tête finale de M (`a8c0f8d`) : vert (**1124 réussis,
  4 ignorés**). Le test des précisions n'échoue plus à cause de `providers.transcribe`.
- **Bloquant M2-K-1 corrigé et testé** : U1 et U2 sont refusés ; une mutation qui rétablit « une lecture quelconque »
  fait échouer 3 tests de K. Aucun autre contournement trouvé parmi ceux demandés (type, objet, `@moi`, historique,
  autre module, fichier sans élément connu, lien symbolique, casse sous Windows) : essais V1 à V4.
- M2-K-2, M2-K-3, précisions de N, K-10 et mineurs : faits. Quatre constats **mineurs**, sans blocage, à confier à la
  prochaine relance de K (celle qui suivra l'intégration de M, déjà prévue) :
  - **M2R1-K-1** : un compte qui a une permission quelconque sur tout l'espace voit nommé, dans un refus, un projet que
    sa liste de projets lui masque (K-10 incomplet par rapport à la conséquence écrite de la réponse) ;
  - **M2R1-K-2** : `http://<nom>.localhost` est jugé « ce poste » sur le nom ; si le résolveur répond une adresse externe, le
    jeton part en clair (démontré) ;
  - **M2R1-K-3** : le refus d'une adresse http invite encore à cocher une case retirée de l'écran ;
  - **M2R1-K-4** : 5 corrections sans test qui échoue sans elles (mutations survivantes).

---

## Constats

### M2R1-K-1 — K-10 : « visible » = toute permission, y compris une permission sur tout l'espace sans lecture des projets (démontré, V5) — mineur, à décider

**Où**
- `src/backend/modules/access/service.ts:413-426` (`touchesProject`) : `case 'workspace': return true`. Toute
  permission de portée « tout l'espace », quelle que soit sa capacité (« Lister les projets », « Créer un projet »,
  « Lister les méthodes »…), rend **tous** les projets « visibles » dans les refus (`service.ts:289-290`, `:322-324`).
- La liste des projets, elle, ne garde que les projets lisibles (`filterResult`, `service.ts:376-378` :
  `canRead('projects.get', p.id) || this.readsWithin(account, p.id)`).

**Essai V5 (Noé : lecture et écriture sur Alpha ; « Lister les projets » sur l'espace — le compte de U2)**
- `projects.list` → `["Alpha"]` : Bêta est masqué.
- `documents.get` sur un document de Bêta → refus : « … sur le projet « **Bêta** » (type « document ») … », détails
  `projectId` = identifiant de Bêta, `objectId` = identifiant du document.
- Témoin : Bob (lecture et écriture sur Alpha seulement) : aucune fuite (nom, identifiant du projet ou de l'objet)
  dans les messages et détails de 5 refus (`documents.get`, `meetings.addAttachment` d'un fichier de Bêta,
  `items.update`, `history.list` par `entityId`, `history.list` de Bêta) ni dans l'historique d'Alpha.

**Écart** : la règle de K suit à la lettre REP-20260928-1240-K-10 (« projet visible si une permission du compte touche
ce projet »), mais pas sa conséquence écrite (« un compte ne découvre plus, par un refus, le nom d'un projet qu'il ne
voit pas »). Les préréglages ne sont pas touchés (ils contiennent tous la nature « lecture »), seulement les rôles
personnalisés avec une permission d'espace sans lecture des projets.

**Correction proposée (K)** : aligner `touchesProject` sur le filtre de `projects.list` (projet lisible par
`projects.get`, ou lecture plus étroite dans le projet, `readsWithin`), ou au moins exiger qu'une permission
d'espace soit une lecture. Test : V5 (Noé).

### M2R1-K-2 — M2-K-2 : une adresse `http://<nom>.localhost` est jugée « ce poste » sur son nom ; le jeton part en clair si le nom se résout hors du poste (démontré, V7) — mineur, à corriger

**Où**
- `src/backend/modules/sync/service.ts:116` (`configure`) et `:176` (`test`) appellent `checkEndpoint(url, false)`.
- `src/core/providers/endpoint.ts:22` (fichier de M) : `isLoopbackHost` accepte tout nom qui finit par `.localhost`,
  sans contrôler l'adresse résolue.
- Dans le conteneur, `dns.lookup('abc.localhost')` rend `ENOTFOUND` : glibc ne traite pas ces noms comme spéciaux et
  interroge le résolveur du réseau.

**Essai V7** : la réponse d'un résolveur est simulée (`dns.lookup` remplacé dans le processus de test, ce que `fetch`
respecte : essai `revue-m2r1-K-dns.cjs`). `point-equipe.localhost` → `192.0.2.2` (adresse hors boucle locale du
conteneur).
- `sync.configure('http://point-equipe.localhost:<port>')` accepté : destination « ce poste
  (point-equipe.localhost:<port>) » ;
- `sync.test` → `ok: true`, message « Point joint (ce poste …) » ;
- le serveur http de `192.0.2.2` a reçu `GET /v1/health Bearer <jeton>` **en clair**.

**Écart** : la demande 2 (« plus aucun moyen d'envoyer le jeton en http hors de la boucle locale ») n'est pas tenue
pour ce cas. C'est le pendant, côté poste, de M2-K-11 (corrigé côté point par `checkBoundAddress`). La portée est
limitée aujourd'hui : le point est un squelette (seul `/v1/health` répond), et il faut un nom `.localhost` saisi par un
administrateur et un résolveur hostile ou mal configuré. D'où « mineur ». À corriger avant tout échange réel (C3).

**Correction proposée (K, dans ses fichiers)** : pour le point, n'accepter http que pour `localhost`, `127.x.x.x` et
`[::1]` (refuser `*.localhost`), ou contrôler l'adresse résolue avant l'envoi. **Signal pour M** (fichier de M) : même
règle de nom pour les fournisseurs (clé envoyée en http sans accord vers `*.localhost`).

### M2R1-K-3 — Message de refus qui renvoie à une case retirée (démontré, V6) — mineur

- `sync.configure` avec une adresse http hors du poste rend le message de `checkEndpoint` (`endpoint.ts:44`, M) :
  « … Utilisez https, **ou cochez explicitement « liaison non chiffrée acceptée »** ». `SyncPage.tsx` l'affiche tel quel
  (`ErrorBanner`, l. 60). Même texte dans le résultat de `sync.test` pour une adresse http enregistrée avant la
  correction (l. 145).
- Or la case a été retirée de l'écran (M2-K-2), et le contrat refuse `allowInsecure` (« Paramètres invalides. »).
- Correction : message propre au point dans `sync/service.ts` (« HTTPS exigé hors de ce poste ; le jeton ne part
  jamais en clair »).

### M2R1-K-4 — Cinq corrections sans test qui échoue sans elles (démontré par mutation) — mineur

La demande exige un test qui échoue sans chaque correction. Mutation par mutation, sur 13 fichiers de tests
(`tests/unit/access`, `tests/unit/sync`, `tests/integration/access*`, `api-guard`, `meetings-access`, `sync`), le
témoin donnant 87 réussis sur 87, **ces mutations restent à 87 sur 87** :

| Correction | Mutation | Où |
|---|---|---|
| K-10 : `objectId` masqué dans les détails | `objectId` toujours rendu | `access/service.ts:324` |
| M2-K-2 : adresse http enregistrée avant la correction refusée à l'essai | `checkEndpoint(p.url, true)` dans `test` | `sync/service.ts:176` |
| M2-K-5 : compteur local contrôlé dans `receive` | contrôle de `last.wall` et `last.counter` retiré | `core/sync/hlc.ts:76-77` |
| M2-K-10 : limiteur purgé | purge retirée | `sync-server/server.ts:85-89` |
| M2-K-11 : adresse liée contrôlée | `checkBoundAddress` rend toujours `null` | `sync-server/server.ts:66-70`, `main.ts:31` |

- Les essais V5 et V6 de la revue détectent les deux premières.
- Les autres corrections sont testées : voir « Vérifié sans constat ».

---

## Vérifié sans constat

### 1. M2-K-1 (bloquant de la mission 2) : corrigé

- **Code** (lu) : `access/service.ts:296-313`. Le fichier source n'est permis que si une des lectures de
  `fileReaders(rel)` (`service.ts:952-961`) est accordée sur la cible du fichier :
  - `files/documents/…` : `items.get`, `documents.get`, `documents.pathToOpen` ;
  - `files/meetings/…` : `items.get`, `meetings.get` ;
  - `files/imports/…` : `imports.get` ;
  - `files/connectors/…` : `connectors.get` ;
  - toujours, en plus : `shell.openPath` (« Ouvrir un fichier de l'espace ») ;
  - un fichier sans dossier connu (base, manifeste…) : `shell.openPath` seulement, sur une cible prudente (tout
    l'espace).
- **U1 et U2 rejoués** (fichier d'essai de la revue précédente, inchangé) : `documents.importVersion` et
  `meetings.addAttachment` refusés pour Mia (`FORBIDDEN`, « le fichier source (sourcePath) dépend d'un élément… ») ;
  la base de l'espace refusée pour Noé. U4, U5 et U7 inchangés (réussis). U3 et U6 échouent comme attendu après les
  corrections : l'accord est refusé par le contrat (« Paramètres invalides. ») ; le compteur NaN lève `HlcError`.
- **Autres contournements cherchés (V1 à V4, démontrés)** ; chaque compte lit et écrit sur Alpha, la copie est une
  pièce jointe à une réunion d'Alpha :

| Essai | Permission sur Bêta | Fichier | Copie |
|---|---|---|---|
| T1 | `items.get`, `documents.get`, `pathToOpen`, `shell.openPath` limités au type « action » | document | refusée |
| T2 | `documents.get` limité au type « document » | document | permise (témoin) |
| T3 / T4 | `documents.get` limité à l'objet d2 | d1 / d2 | refusée / permise |
| Moé, Moé2 / V1b | `items.get` si titre = `@moi` | « Secret B » ; « Moé » par un autre compte / par « Moé » | refusée, refusée / permise |
| T6 | `history.list`, `backup.auditQuery`, `backup.auditExportCsv` | document | refusée |
| T7 | `meetings.get`, `imports.get`, `connectors.get`, `documents.list`, `documents.search`, `items.list`, `projects.get`, `documents.divergences` | document | refusée |
| T8 | `documents.get`, `documents.pathToOpen` | pièce jointe d'une réunion | refusée |
| T9 | `meetings.get` | pièce jointe d'une réunion | permise (témoin) |
| T10 / T11 | `items.get` sur le projet | document / pièce jointe | permises (voir demande 3) |

  - **Fichiers sans élément connu (V2, Noé)** : `workspace.sqlite`, `project-os-workspace.json`, `.project-os.lock`
    refusés ; `imports.scanDocuments` refusé pour le dossier d'un document de Bêta, pour le dossier de l'espace (`''`)
    et pour `files/`. Le dossier parent de l'espace (hors de l'espace, lecture non récursive) est permis. Dora
    (`documents.get`, `items.get`, `pathToOpen` sur **tout l'espace**) : base refusée, document de Bêta permis.
  - **Modèle de document** (`files/documents/modeles/<modèle>/…`) : copie permise à Noé, par sa lecture sur Alpha.
    C'est la règle écrite (« un modèle de document connu de l'historique est accordé par une lecture sur n'importe
    quelle portée ») ; inchangée depuis la relance 3.
  - **Liens symboliques (V3, Mia)** : lien vers un fichier de Bêta, lien vers `files/` puis chemin dessous, lien vers
    le dossier d'un document examiné par `scanDocuments`, `documents.importFile` par le lien : tous refusés (chemin
    réel, `realPathOf`). Un **lien physique** hors de l'espace est permis : limite écrite (accès aux fichiers du poste).
  - **Casse sous Windows (V4)** : `relativeWithin(…, { platform: 'win32' })` rend le même chemin relatif (en
    minuscules) pour un chemin en majuscules ou en casse mêlée. `fileReaders` rend les lectures des documents, et
    `resolveTarget` le même document de Bêta. Aucun élargissement par la casse. Sous Linux, un chemin en majuscules est
    un autre fichier, avec la cible prudente.
- **Mutations** (`revue-m2r1-K-mutations.out`) :
  - « lecture quelconque » rétablie : 3 échecs (U1, U2, `access-sources`) ;
  - `meetings.get` compté pour un document : U1 échoue ;
  - dossier ignoré : U1 échoue ;
  - « Lister les projets » compté pour un fichier sans élément : U2 échoue.
- **Méthodes à fichier source** : les 14 méthodes ont `sources`. Les 6 que M2-K-4 citait sont testées par
  `access-sources.test.ts` : retirer `sources` d'une seule d'entre elles fait échouer ce test (6 mutations sur 6).

### 2. M2-K-2 : HTTPS toujours exigé (hors M2R1-K-2 et M2R1-K-3)

- **Contrat** : `allowInsecure` retiré de `sync.configure` (`z.strictObject`) ; l'envoyer rend `VALIDATION`
  « Paramètres invalides. » (V6).
- **Service** : `checkEndpoint(url, false)` dans `configure` et dans `test` ; colonne `allow_insecure` retirée de la
  migration `sync.0001_point` (non figée, jamais intégrée).
- **Écran** : case retirée ; indication « http seulement vers ce poste lui-même ».
- **Adresse enregistrée avant la correction** (V6 : ligne http hors du poste écrite directement dans `sync_point`) :
  `sync.test` rend `ok: false` et le serveur http ne reçoit rien. La mutation qui rouvre cette voie survit aux tests de
  K (M2R1-K-4).
- **Mutation** « accord dans `configure` » : U3 de K et `sync.test.ts` échouent.
- Redirections : `boundedFetch` (`redirect: 'manual'`), inchangé.

### 3. Masquage K-10 (hors M2R1-K-1)

- Message : « le projet « (projet non visible) » » ; détails : `projectId: null`, `objectId` omis, si aucune
  permission du compte ne touche le projet (`service.ts:289-290`, `:322-324`).
- La trace du refus garde le projet réel (`recordDenial`). Elle reste invisible au compte : filtrage de `history.list`
  (V5 : aucune fuite par `history.list({ entityId })`, refus de `history.list` sur Bêta, historique d'Alpha sans
  « Bêta »).
- `tests/integration/meetings-access.test.ts` (coordination, adapté en `a3da923`) passe : suite complète de `check` et
  `verify`.
- Mutations : nom non masqué (3 échecs), `projectId` non masqué (2), visibilité élargie à tout projet (3). L'`objectId`
  n'est pas testé (M2R1-K-4).

### 4. Précisions des 8 méthodes de N

Liste exacte de `src/core/contracts/api/extensions.ts` (l. 390-406) :

| Méthode | Précision de K (`catalog.ts:282-290`) |
|---|---|
| `extensions.isolation` | toujours permise (état de l'isolation du poste, sans rien exécuter ; handler `service.isolation()` = état en cache) |
| `extensions.policy`, `extensions.activity` | lecture, espace |
| `extensions.grant`, `extensions.revoke`, `extensions.setPolicy` | administration, espace |
| `extensions.run`, `extensions.stop` | écriture, espace |

- Conformes à D2-9 (accords au niveau de l'espace).
- Recensement (`revue-m2r1-K-defaut`) sur `2d1838c` : **230 méthodes, 0 sous la règle par défaut**. Les 17
  `extensions.*` sont précisées.
- Test `access-precisions-m.test.ts` : liste nommée, natures et portées. Mutations « précision retirée »,
  « `run` en lecture », « `isolation` sous la règle par défaut », « `grant` en écriture » : chacune le fait échouer.

### 5. M2-K-3 : test robuste à l'ajout d'une méthode

- Plus de total ni de filtre par module : 27 méthodes nommées, une méthode retirée est seulement signalée.
- **Fusion à blanc avec M** : `npm run check` vert avec `1072359` (1118 réussis) et avec `a8c0f8d` (1124 réussis).
- Recensement sur la fusion : **246 méthodes, 16 sous la règle par défaut** avec `1072359` (`providers.transcribe` et
  15 `recordings.*`) ; **247 et 17** avec `a8c0f8d` (`recordings.sendAllowed` en plus). Elles sont attendues à la
  relance de K qui suivra l'intégration de M (D2-10).

### 6. Mineurs M2-K-4 à M2-K-11

- **M2-K-4** : `access-sources.test.ts` (6 méthodes ; mutations détectées, point 1).
- **M2-K-5** :
  - `checkCounter` dans `tick` (`hlc.ts:59-60`) et dans `receive` (`:76-77`, `:80`) ;
  - U6 de K : NaN, -7, 1,5 refusés ;
  - mutations : compteur distant et `tick` détectées ; `receive` local non (M2R1-K-4).
- **M2-K-6** : `SYNC_PROTOCOL` déclaré une seule fois (`src/core/sync/index.ts:9`), réexporté par le point. Le
  contrôle ne signale plus `SYMBOLE_DOUBLE`.
- **M2-K-7** : commentaire de `sources` corrigé (`catalog.ts:24-28`).
- **M2-K-8** : raison « Espace individuel : rien n'est activé (…) » (`sync/service.ts:97`) affichée en note ; e2e
  `sync.spec.ts:21` (réussi). Le prédicat de visibilité de la section reste une décision de la coordination (demande 6
  de la revue précédente).
- **M2-K-9** : sans objet (case retirée).
- **M2-K-10** : purge des adresses sans échec récent (`server.ts:85-89`) ; limite écrite dans la fiche (postes
  derrière une même adresse). Non testé (M2R1-K-4).
- **M2-K-11** : `checkBoundAddress` après `listen` (`main.ts:29-36`, `server.ts:66-70`), lu : adresse liée hors
  `127.*` et `::1` sans TLS → sortie 2. Non testé (M2R1-K-4).

### 7. Chevauchements (P-1, P-3, P-4, P-6, P-8)

- `git diff --name-only origin/claude/cool-curie-c6snmd...2d1838c` : 23 fichiers, tous dans les « Fichiers
  attribués » de K (fiche l. 139-149) :
  - `src/core/access/catalog.ts`, `src/backend/modules/access/service.ts` ;
  - `src/core/contracts/api/sync.ts`, `src/core/sync/**`, `src/backend/sync-server/**` ;
  - `src/backend/modules/sync/**`, `src/renderer/features/sync/**` ;
  - `tests/*/access*`, `tests/*/sync*` et la fiche.
- Aucun fichier d'un autre chantier ni de la coordination n'est modifié. Le changement de `meetings-access.test.ts`
  vient de `a3da923` (coordination).
- `node scripts/controle/check-overlaps.mjs --chantier K` (assemblage `bf6d8f6`) : sortie 0, « aucun chevauchement
  trouvé » ; 0 bloquant nouveau, 0 connu, 0 à examiner, 0 information.
- **P-4** : aucune seconde implémentation. `fileReaders` réutilise `decide` et `resolveTarget` de K, et
  `relativeWithin` de la coordination. Aucune règle de chemin nouvelle.
- Dépendances : `package.json`, `package-lock.json` et `scripts/` inchangés depuis `a3da923` (diff vide) ;
  `npm run licenses` non relancé.

### 8. Compte rendu de K

- Chiffres exacts : vitest 1041 et 4 ; Playwright 58.
- « U1 et U2 refusés », « `allowInsecure` retiré », « N précisé » : exacts.
- Inexact par omission : « M2-K-10 : limiteur purgé » et « M2-K-11 : adresse contrôlée » sont présentés comme faits,
  sans dire qu'ils ne sont pas testés (M2R1-K-4).
- La fiche nomme bien « Lire un objet » parmi les lectures d'un fichier de document ou de réunion (ADR-K2, l. 418-421).

---

## Commandes et résultats

Il y avait trois copies jetables, toutes supprimées à la fin :
- `revue-k-m2r1` (`2d1838c`) : `check` et `verify` ;
- `revue-k-m2r1-essais` (`2d1838c`) : essais et mutations ;
- `revue-k-m2r1-fusion` : `bf6d8f6` + `2d1838c` = `dc1bfdd` (arbre `9513f8a`) ; puis + `1072359` = `f6b0f7f` ;
  puis, depuis `dc1bfdd`, + `a8c0f8d` = `578a130`.

`node_modules` était un lien vers le dépôt principal.

| Commande | Résultat |
|---|---|
| `npm run check` (`2d1838c`, 12:47:32Z à 12:49:13Z) | sortie 0 ; typage OK ; frontières conformes ; contrôle statique « aucun chevauchement » ; vitest **1041 réussis, 4 ignorés** (100 fichiers, 1 ignoré) |
| `npm run verify` (`2d1838c`, 12:49:48Z à 12:57:23Z) | sortie 0 ; même vitest ; Playwright **58 réussis** (5,6 min), dont `sync.spec.ts` et `access.spec.ts` |
| `node scripts/controle/check-overlaps.mjs --chantier K` | sortie 0 ; « aucun chevauchement trouvé » ; 0/0/0/0 |
| `git merge-tree --write-tree origin/claude/cool-curie-c6snmd 2d1838c` | sortie 0 ; arbre `9513f8a` (identique à la fusion réelle `dc1bfdd`) |
| `git merge-tree` de K avec L (`53ab972`), M (`1072359`), N (`b7dc725`) | sortie 0 pour les trois |
| fusion `bf6d8f6` + K, `npm run check` (13:02:56Z à 13:04:25Z) | sortie 0 ; vitest **1087 réussis, 4 ignorés** (102 fichiers, 1 ignoré) |
| fusion `bf6d8f6` + K, `npm run verify` (13:06:31Z à 13:13:01Z) | sortie 0 ; vitest **1087 réussis, 4 ignorés** ; Playwright **58 réussis** (4,7 min) |
| fusion `bf6d8f6` + K + M, `npm run check` (13:04:34Z à 13:05:54Z) | sortie 0 ; vitest **1118 réussis, 4 ignorés** (104 fichiers, 1 ignoré) |
| fusion `bf6d8f6` + K + M `a8c0f8d` (tête finale de M ; contient `a352103`), `npm run check` (13:13:28Z à 13:14:36Z) | sortie 0 ; vitest **1124 réussis, 4 ignorés** (104 fichiers, 1 ignoré) ; `access-precisions-m` réussi |
| recensement de la règle par défaut | `2d1838c` : 230 méthodes, 0 par défaut ; fusion avec M `1072359` : 246 et 16 (`providers.transcribe`, 15 `recordings.*`) ; avec M `a8c0f8d` : 247 et 17 (`recordings.sendAllowed` en plus) |
| `check-overlaps --chantier K`, relancé après `git fetch` (assemblage `a352103`) | sortie 0 ; « aucun chevauchement trouvé » ; 0/0/0/0 ; `git merge-tree` avec `a352103` : sortie 0 |
| essais U1 à U7 de la revue précédente, inchangés | 3 réussis (U4, U5, U7), 4 échecs attendus : U1 et U2 désormais refusés, U3 « Paramètres invalides. », U6 `HlcError` |
| essais V1 à V7 (`revue-m2r1-K-essais`) | 8 sur 8 réussis (comportements observés) |
| mutations (`revue-m2r1-K-mutations.py`) | témoin 87 sur 87 ; 25 mutations : 20 détectées, 5 survivantes (M2R1-K-4) |
| `dns.lookup` de `abc.localhost` dans le conteneur | `ENOTFOUND` (nom envoyé au résolveur, pas traité comme boucle locale) |

Journaux dans `gen/`, sous des noms préfixés `revue-m2r1-K-` :
- `check.log`, `verify.log`, `overlaps.log`, `mt-coord.txt` ;
- `essais-anciens.log`, `essais-v.log`, `essais.test.ts.txt`, `dns.cjs` ;
- `mutations.py`, `mutations.out` ;
- `fusion-coord-check.log`, `fusion-coord-verify.log`, `fusion-M-check.log`, `fusion-M-defaut.log`,
  `fusion-M2-check.log`, `fusion-M2-defaut.log`, `tete-defaut.log`, `defaut.test.ts.txt`.

---

## Non vérifié

- **Windows et macOS réels** : casse vérifiée par `relativeWithin(…, { platform: 'win32' })` seulement ; noms courts
  8.3, flux `::$DATA` et points finaux non essayés (Linux). Sous macOS, la casse n'est pas ignorée : limite déjà
  écrite, non essayée.
- **M2-K-11 en processus réel** : `main.ts` lu, non lancé avec un `localhost` redéfini (il faudrait modifier le fichier
  des hôtes).
- **M2R1-K-2 avec un vrai résolveur** : réponse DNS simulée dans le processus (`dns.lookup`), pas de serveur DNS.
- **e2e sur les fusions avec M** : seul `npm run check` y a été lancé (l'e2e a été lancé sur la fusion avec
  `bf6d8f6`).
- **`npm run licenses`** : non relancé (aucune dépendance changée).
- **Méthodes d'administration qui lisent un fichier sans `sources`** (`backup.restore`, `studio.importPack`,
  `extensions.install`, portée espace, administration) : hors de la demande. Non essayé : une restauration de la
  sauvegarde automatique de l'espace par un compte qui n'a que `backup.restore`.

---

## Demandes au coordinateur

1. **Intégrer K** (`2d1838c`) : aucune partie bloquée.
   - Figer la migration `sync.0001_point` (désormais sans `allow_insecure`) à l'intégration.
   - Inscrire le contrat `sync.*` au journal des contrats.
2. **M2R1-K-1 : décision.** Au choix :
   - (a) « visible » aligné sur la liste des projets (`projects.get` ou lecture plus étroite dans le projet) ;
   - (b) la règle actuelle, avec une limite écrite (permission d'espace sans lecture des projets).
   La revue recommande (a).
3. **Lectures d'un fichier de document ou de réunion : confirmer.** « Lire un objet » (`items.get`) sur le projet
   suffit pour copier le fichier d'un document ou une pièce jointe de réunion (V1, T10 et T11), alors que l'ouverture
   directe exige « Ouvrir un fichier de l'espace ». C'est écrit par K (ADR-K2, « lecture de l'objet »), mais la revue
   précédente ne proposait que les lectures du module (documents, réunions). À confirmer, ou à restreindre.
4. **Relance de K après l'intégration de M** (D2-10), avec :
   - M2R1-K-1 selon la décision ;
   - M2R1-K-2 : http seulement vers `localhost`, `127.*`, `[::1]` pour le point, ou adresse résolue contrôlée ;
   - M2R1-K-3 : message propre au point ;
   - M2R1-K-4 : tests des 5 corrections (V5 et V6 peuvent être repris) ;
   - précisions de `providers.transcribe` et des 16 `recordings.*` (tête `a8c0f8d` de M), dont `sources: ['sourcePath']` pour
     `recordings.importAudio`, et administration à la portée de l'espace pour `setRetention` et `applyRetention`.
5. **Signal pour M** (`src/core/providers/endpoint.ts:22`, fichier de M) : `isLoopbackHost` accepte `*.localhost` sur le
   nom. Une clé de fournisseur peut partir en http, sans accord, vers une adresse externe si le résolveur y fait
   pointer le nom (même mécanisme que V7).

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
