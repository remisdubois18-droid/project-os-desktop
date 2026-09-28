# Revue indépendante — chantier K, mission 2

Revue faite le 2026-09-28 (environ 11:58Z à 12:25Z), en lecture seule sur le dépôt principal (moment C, `PROCEDURE.md`,
règles P-1 à P-10).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête **`d5b96ea`** (inchangée à la fin de la revue, après un second
  `git fetch`). Base intégrée : `4c7b629`, `b2a20bc` ; K a repris `55974b3` (avance rapide), puis fusionné `2295ec4`.
- Commits revus (`git log --first-parent 9f89b97..d5b96ea`, part propre à K) :
  - `127434d` : accusé de réception (fiche) ;
  - `c45a77b` : suites R3-K-1, R3-K-3 à R3-K-6 ;
  - `17d5552` : précisions des 20 méthodes de M ;
  - `c2e575b` : `src/core/sync/**` ;
  - `a7863ff` : squelette du point, module `sync`, contrat `sync.*` ;
  - `243a4b7` : écran et e2e ;
  - `80f8bf0` : ADR-K3 complétée, ADR-K4, K-8 à K-10, masquage R3-K-4 retiré ;
  - `bf71541` : fusion de `2295ec4` (documents seulement : `git diff --stat 55974b3 2295ec4` = registre et livraisons) ;
  - `d5b96ea` : compte rendu.
- Coordination : `2295ec4` au début ; `5ffd27f` à la fin (N intégré pendant la revue : `ecedcf3`, `ce4dced`). Les deux
  têtes ont été essayées.

**Mentions** : **démontré** (essai exécuté par la revue) ; **lu** (déduit du code) ; **probable** (non vérifiable ici).

**Fichier d'essai** : `essais-2026-09-28-mission2-K.test.ts.txt` (essais U1 à U7). Pour le rejouer, le copier dans
`tests/integration/` sous un nom `.test.ts`. Les `expect` décrivent le comportement **observé** sur `d5b96ea`, pas une
exigence. Mutations : `revue-m2-K-mutations.py` et `revue-m2-K-mutations.out`.

---

## Verdict : à corriger avant intégration

- Contrôle des chevauchements (P-3) : **aucun chevauchement trouvé**. Les 20 fichiers modifiés appartiennent à K ; aucune
  seconde implémentation des règles de M (P-4) ; fusions à blanc sans conflit.
- `npm run check` et `npm run verify` sont verts : vitest **983 réussis, 4 ignorés** ; Playwright **56 réussis**.
- Points 2 à 5 et critères de la mission : faits et vérifiés, avec deux réserves (M2-K-2, M2-K-3).
- **Un bloquant (M2-K-1)**. La correction de R3-K-3 élargit le contrôle des fichiers sources : une seule lecture
  quelconque qui couvre un projet suffit désormais pour copier n'importe quel fichier de ce projet. Une lecture
  quelconque sur tout l'espace suffit pour copier la base de l'espace. C'est une **régression** par rapport à
  l'assemblage (`2295ec4`), qui refuse ces deux copies. Démontré.
- Deux points à corriger :
  - **M2-K-2** : jeton envoyé en clair hors de la boucle locale si l'accord « liaison non chiffrée » est coché ;
  - **M2-K-3** : un test de K échoue dès que M ajoute une méthode `providers.*`. Démontré sur la fusion d'essai avec M.

---

## Bloquant

### M2-K-1 — R3-K-3 : une lecture quelconque ouvre la copie de tout fichier d'un projet, et de la base de l'espace (démontré ; régression)

**Où**
- `src/backend/modules/access/service.ts:295-311`. Le fichier source est « lisible » dès que **n'importe quelle** règle
  précisée de nature « lecture », sur tout le catalogue, est accordée sur la cible du fichier :
  `[...ACCESS_RULES.values()].some((r) => r.status === 'precise' && r.nature === 'read' && decide(...).allowed)`.
- Le texte de K dit autre chose : « couvert par une lecture de l'élément dont il dépend (lecture du document, de
  l'objet…) ». On le lit dans la fiche (ADR-K2, l. 418), dans `scopeText` (`catalog.ts:391-393`) et dans `notices[4]`.

**Essai U1 (Mia).** Mia lit et écrit sur Alpha. Sur Bêta, elle n'a que « Lire une réunion » (`meetings.get`).
- Elle ne peut pas lire le document de Bêta : `documents.get`, `documents.pathToOpen` et `shell.openPath` rendent
  `FORBIDDEN`.
- Elle peut pourtant le copier :
  - `documents.importVersion` (document d'Alpha ← fichier de Bêta) : `OK`. La copie est identique au fichier de Bêta et
    lisible par Mia dans Alpha ;
  - `meetings.addAttachment` (réunion d'Alpha ← fichier de Bêta) : `OK`.

**Essai U2 (Noé).** Noé lit et écrit sur Alpha, et n'a que « Lister les projets » (`projects.list`) sur l'espace.
- `shell.openPath(workspace.sqlite)` : `FORBIDDEN`.
- `meetings.addAttachment(workspace.sqlite)` : `OK`. La pièce jointe commence par « SQLite format 3 » : c'est la base
  entière (tous les projets, comptes et rôles), désormais lisible par Noé comme pièce d'une réunion d'Alpha.

**Même essai avec le service de l'assemblage** (`service.ts` de `2295ec4`, seul fichier remplacé) : U1 et U2 donnent
`FORBIDDEN` aux trois copies (« … n'a pas la permission « Ouvrir un fichier de l'espace » … »). La régression vient donc
de `c45a77b` et `80f8bf0`.

**Pourquoi c'est bloquant**
- Le contrôle R2-K-5, vérifié et intégré à la relance 3, est affaibli par la mission 2.
- R3-K-3 demandait de corriger le message ou d'écrire une limite, pas d'élargir l'accord.
- Les préréglages ne sont pas touchés, car ils contiennent tous la nature « lecture ». Mais les rôles personnalisés sont
  le cœur de R-21, et un rôle étroit (lecteur des réunions d'un projet, liste des projets sur l'espace) suffit.
- Aucun test de K ne le détecte : témoin des mutations, 70 sur 70 réussis.
- Limite déjà écrite, qui ne couvre pas ce cas : sur un seul poste, quiconque accède aux fichiers contourne le contrôle
  local. Or il s'agit ici d'un compte qui passe par l'API.

**Correction (à K)**
- Ne retenir que les lectures qui lisent réellement l'élément. Par exemple :
  - « Ouvrir un fichier de l'espace », **ou** la lecture du module de l'élément, déduite du dossier du fichier
    (`files/documents/…` → lecture des documents ; `files/meetings/…` → lecture des réunions ; `files/imports/…` →
    lecture des imports) ;
  - pour un fichier sans élément connu (base…) : la règle de `shell.openPath` sur tout l'espace, comme avant.
- Garder T4 (Cid, groupe « Documents des projets » sur Alpha : copie de son propre document permise).
- Reprendre U1 et U2 dans `tests/integration/access-review-r3.test.ts`, avec le refus attendu.

---

## À corriger

### M2-K-2 — « Liaison non chiffrée acceptée » : le jeton du poste part en clair hors de la boucle locale (démontré, U3)

**Où**
- `src/core/contracts/api/sync.ts` : `allowInsecure` de `sync.configure`.
- `src/backend/modules/sync/service.ts:117` et `:178` : `checkEndpoint(url, allowInsecure)`.
- `src/renderer/features/sync/SyncPage.tsx:105-107` : la case à cocher.

**Écarts**
- La mission (point 4, D2-4) dit : « HTTPS exigé hors de la boucle locale par `checkEndpoint` ».
- Le serveur de K refuse lui-même toute écoute hors de la boucle locale sans TLS (`server.ts:49`, « la liaison n'est
  jamais en clair »). L'exception ne sert donc qu'à joindre un relais HTTP qui n'est pas le point du produit.

**Essai U3** (serveur HTTP simple sur `192.0.2.2`, adresse hors boucle locale du conteneur)
- Sans l'accord : `VALIDATION` (« Liaison non chiffrée… »).
- Avec l'accord :
  - destination « hors du poste : 192.0.2.2:… (liaison non chiffrée) » ;
  - `sync.test` : `ok: true` ;
  - le serveur a reçu `GET /v1/health Bearer <jeton>` en clair.

**Correction** : appeler `checkEndpoint(url, false)` pour le point, et retirer `allowInsecure` du contrat et de l'écran.
Si la coordination préfère garder l'exception, la décision et la limite doivent être écrites (demande 2). L'ADR-K3
(fiche l. 547) dit « sauf accord explicite » : K l'a écrit, mais c'est contraire au libellé de la mission.

### M2-K-3 — `access-precisions-m.test.ts` échoue dès qu'une méthode `providers.*` est ajoutée (démontré)

**Où** : `tests/integration/access-precisions-m.test.ts:21-22`. Le test exige `m.length === 20`, et qu'aucune méthode du
module `providers` ne soit sous la règle par défaut.

**Preuve** : fusion d'essai de K avec la branche de M (`27bc3ff`, mission 2, `git merge --no-commit`).
- Typage, frontières et contrôle statique : conformes.
- vitest : **1 échec**, 1003 réussis, 4 ignorés. L'échec est ce test : « expected 21 to be 20 », car
  `providers.transcribe` a été ajoutée par M (D2-7).

**Écart** : la fiche exige que le test des précisions « n'échoue pas quand un autre chantier ajoute une méthode » (RC-03).
Ici, l'intégration de la mission 2 de M casserait la suite de K.

**Correction** : vérifier la liste nommée des 20 méthodes (natures et portées), sans compter le module. La précision de
`providers.transcribe` et des méthodes `recordings.*` relève de la relance de K prévue par D2-10 (demande 3).

---

## Mineurs

### M2-K-4 — R3-K-1 : 6 des 14 méthodes à fichier source restent sans test (démontré par mutation)

On a retiré `sources` d'une méthode à la fois, puis lancé 8 fichiers de tests : `tests/unit/access*`,
`tests/integration/access*`, `api-guard`, `meetings-access`.

**Mutation détectée** pour 8 méthodes :
- `meetings.addAttachment` : S10, T5 ;
- `documents.importFile`, `documents.importVersion`, `imports.preview`, `imports.execute`, `connectors.inspect`,
  `connectors.create` : T1 ;
- `imports.scanDocuments` : T1, T3.

**70 sur 70 toujours réussis** pour 6 méthodes : `backup.inspect`, `studio.readPack`, `documents.importTemplate`,
`documents.importTemplateVersion`, `extensions.inspect` et `connectors.update`.

La demande minimale de R3-K-1 (5 méthodes nommées) est satisfaite. Mais le compte rendu de K (« fichiers sources des
méthodes non testées ») laisse croire que les 14 le sont.

Deux de ces méthodes non testées ont un effet réel :
- `documents.importTemplate` rendrait un fichier de Bêta visible comme modèle de tout l'espace ;
- `connectors.update` redirigerait une connexion vers un fichier de Bêta.

### M2-K-5 — `receive` ne valide pas le compteur distant (démontré, U6)

`src/core/sync/hlc.ts:66-82`. Le temps et le nœud distants sont contrôlés, pas le compteur :
- `receive(…, {wall: 1000, counter: NaN, …})` rend `counter: NaN`, et `tick` le propage. L'erreur n'apparaît qu'au
  `formatHlc` suivant (« Compteur invalide : NaN ») ;
- un compteur de -7 donne -6 ;
- un compteur de 1,5 donne 2,5.

En pratique, un horodatage reçu passera par `parseHlc`, qui est strict. Correction : contrôler `remote.counter` (entier
de 0 à `MAX_COUNTER`) dans `receive`, et `last.counter` dans `tick`.

### M2-K-6 — `SYNC_PROTOCOL` déclaré deux fois (lu ; signalé par `check-overlaps`, `SYMBOLE_DOUBLE`)

- `src/backend/modules/sync/service.ts:16` et `src/backend/sync-server/server.ts:20`.
- Les deux fichiers sont à K, mais le client et le point peuvent diverger.
- Correction : une seule déclaration, dans `src/core/sync/`.

### M2-K-7 — Commentaire périmé de `sources` (lu)

`src/core/access/catalog.ts:25-27` dit encore « contrôlé comme « Ouvrir un fichier de l'espace » ». Ce n'est plus vrai
depuis `c45a77b`, et ce ne sera pas non plus la règle exacte après M2-K-1.

### M2-K-8 — Section « Point de synchronisation » visible dans un espace individuel (lu ; e2e de K `sync.spec.ts:19-22`)

- Rien n'est activé : `configure`, `setToken` et `test` rendent `VALIDATION`, et l'écran affiche une note. C'est
  conforme au critère.
- Mais la navigation d'un espace individuel gagne une entrée. Le pré-câblage de la coordination (`fa2a2db`) disait :
  « Aucune section… tant que la fonctionnalité n'est pas réellement disponible ».
- Le contrat partagé `WorkspaceSection` (`src/renderer/features/types.ts`) n'a aucun prédicat de visibilité : K ne peut
  pas masquer la section seul (demande 6).

### M2-K-9 — Case « liaison non chiffrée » non reprise de l'adresse enregistrée (lu)

`SyncPage.tsx:27` part de `useState(false)` et ne lit pas `s.point.allowInsecure`. Réenregistrer une adresse http hors
du poste déjà acceptée échoue tant que la case n'est pas recochée. Ce point disparaît si M2-K-2 retire l'option.

### M2-K-10 — Limiteur d'essais du point (lu)

`server.ts:68-73` : la table `failures` garde une entrée par adresse, y compris pour les requêtes acceptées, et n'est
jamais purgée (croissance sans borne). Autre point : au-delà de 5 échecs, même le bon jeton reçoit 429 pendant la
fenêtre. C'est voulu et testé, mais un poste peut ainsi être bloqué par un autre derrière la même adresse. À écrire
comme limite.

### M2-K-11 — Écoute contrôlée sur le nom, pas sur l'adresse liée (probable)

`server.ts:49` applique `isLoopbackHost(host)` au nom fourni. Un nom `*.localhost`, ou `localhost` redéfini dans le
fichier des hôtes, qui résoudrait vers une interface externe, écouterait sans TLS. Non essayé : il faudrait modifier le
fichier des hôtes. Correction possible : contrôler `server.address().address` après `listen`.

---

## Vérifié sans constat

### 1. Point 0 : suites de la revue de la relance 3

- **R3-K-1** : T1 à T7 sont repris dans `tests/integration/access-review-r3.test.ts` (7 tests). T1 couvre 7 méthodes,
  S10 une huitième. La demande minimale est tenue ; voir M2-K-4 pour les 6 autres.
- **R3-K-3** : le message est juste. Il nomme le paramètre et le projet, sans citer « Ouvrir un fichier de l'espace ».
  Mutation qui rétablit `shell.openPath` : T4 échoue. Voir M2-K-1 pour l'étendue de l'accord.
- **R3-K-4** : limite écrite dans `notices[4]`, dans l'ADR-K2 (fiche l. 418-420) et dans `access.test.ts` (commentaire
  seulement). Masquage proposé en K-10. L'affirmation de K est exacte : `tests/integration/meetings-access.test.ts:63`
  (fichier de la coordination) attend « Bêta ».
- **R3-K-5** : titre d'objet contrôlé (`service.ts:400-401`). Mutation « titre non contrôlé » : T7 échoue.
- **R3-K-6** :
  - fiche l. 415 : « copiable par les 14 méthodes » ;
  - `scopeText` mentionne le fichier source ;
  - S9 est libellé « ancienne règle », sans assertion changée.

### 2. Point 2 : précisions des 20 méthodes de M

Comparaison avec M-2 (REP-20260928-0900-M-2) :

| Méthodes | Précision de K | Conforme à M-2 |
|---|---|---|
| `providers.preview` (lecture), `providers.run` (écriture) | `project('projectId')` | oui |
| `providers.runs` | projet si `projectId`, sinon espace (`optProject`) | oui |
| `connectors.setSecret`, `connectors.clearSecret`, `connectors.setPolicy` | administration, `entity('id')` (projet de la connexion) | oui |
| `connectors.testRemote`, `connectors.run` | écriture, `entity('id')` | oui |
| `providers.create`, `update`, `archive`, `setKey`, `clearKey`, `enable`, `disable` | administration | oui |
| catalogues, `list`, `get` | lecture, accordée sur n'importe quelle portée | oui |
| `providers.test` | écriture (espace) | M-2 n'en disait rien |

- Les paramètres existent dans les schémas de M : `id`, `projectId`, `assistantInput.projectId`.
- **U5 (démontré)** :
  - Rui (lecture et écriture sur Alpha) : `get` `OK` ; `setSecret`, `clearSecret`, `setPolicy` `FORBIDDEN` ;
  - Ada (avec administration sur Alpha) : `OK` sur la connexion d'Alpha, `FORBIDDEN` sur celle de Bêta ;
  - la résolution de la portée par l'historique fonctionne donc.
- Aucune précision existante n'est modifiée : le diff de `catalog.ts` n'ajoute que des lignes (2 groupes, 20 méthodes de
  M, 7 `sync.*`).
- Les méthodes de N et `recordings.*` ne sont pas faites. C'était annoncé et justifié par la chronologie :
  - N a été intégré après la tête de K (`ecedcf3`). Sur la fusion d'essai avec `5ffd27f`, les **8 méthodes de N** sont
    sous la règle par défaut ; ce sont les seules ;
  - M a poussé `recordings.*` à 11:47Z (`15f716f`), sur sa branche seulement.

### 3. Point 3 : `src/core/sync/**`

- **Horodatage** (`tick`, `receive`) : conforme au modèle standard, monotone, causal ; les égalités sont départagées par
  le nœud.
- **U6 (démontré)** : 30 000 événements sur 3 nœuds aux horloges décalées de ±3 s, qui reculent et sautent.
  - 0 violation de monotonie locale ; 0 violation causale (reçu < résultat) ;
  - 30 000 horodatages uniques ; ordre du texte = ordre de `compareHlc` ;
  - égalité (5, 1) triée `B < a < b` ;
  - dérive exactement à 300 000 ms acceptée, +1 ms refusée (`HlcError`).
- **Nœud** : paramètre validé (`NODE_PATTERN`), jamais généré.
- **Aucun identifiant de poste créé ni stocké** :
  - `grep` du diff de K (`randomUUID`, `uuid`, `nodeId`, `hostname`, `os.`, `settings`, `CREATE TABLE`, `writeFile`) :
    seule `sync_point` est créée, avec `url`, `profile`, `allow_insecure`, `updated_at`, `updated_by` (nom de
    l'auteur) ;
  - la clé du coffre est `sync/point-<identifiant de l'espace>`, pas un identifiant de poste ;
  - l'opération (`SyncOperation`) ne porte ni poste ni nœud hors de l'horodatage.
- **Mutations** : réception sans le compteur distant, dérive non contrôlée, égalité non départagée, doublons non écartés
  : chacune est détectée par `tests/unit/sync.test.ts`.

### 4. Point 4 : `src/backend/sync-server/**` et module `sync`

- **Processus séparé réellement lancé** : `buildSync` d'esbuild puis `spawn(process.execPath)`, comme dans
  `backup-interruptions.test.ts` ; sortie « LISTENING <port> » ; code 2 si la configuration est refusée.
- **Jeton exigé** : 401 sans jeton ; 403 si faux ; comparaison `timingSafeEqual` sur empreintes SHA-256 ; 24 caractères
  au moins ; `POS_SYNC_TOKEN` effacé de l'environnement après lecture.
- **Limites** : 429 au-delà de 5 échecs par fenêtre ; 413 au-delà de 64 Kio ; 405 et 404 pour le reste.
- **HTTPS hors de la boucle locale** :
  - côté point : écoute sur `0.0.0.0` sans TLS refusée (test de K) ;
  - U7 (démontré, chemin TLS non couvert par K) : écoute sur `192.0.2.2` sans TLS refusée ; avec un certificat
    autosigné, 401 sans jeton et 200 avec.
- **Côté poste** :
  - `checkEndpoint` : identifiant ou paramètre dans l'adresse refusés ; http hors du poste refusé sans accord (voir
    M2-K-2) ;
  - `boundedFetch` : délai 10 s, 16 Kio, `redirect: 'manual'` ;
  - `bindSecret` et `readBoundSecret` : jeton jamais envoyé à une autre adresse (test « autre adresse ») ;
  - `scrubSecrets` sur les messages ;
  - `destinationLabel`, `originOf` ; libellés d'état tirés de `status.ts`.
- **P-4** : aucune seconde implémentation. Le point importe seulement `isLoopbackHost` de `endpoint.ts` (M). Aucun autre
  serveur, comparateur de jeton ni limiteur n'existe dans `src/`.
- **Aucune donnée métier** : `/v1/health` ne rend que `protocol`, `state` et `time` (test sur les clés). Le point
  n'importe ni l'application, ni le dispatcher, ni `shell.*` ; tout autre chemin rend 404 (`/api/items.list` essayé).
- **Mutations** (jeton non comparé, essais non limités, HTTPS non exigé, corps non borné, espace individuel non
  contrôlé, jeton lié ignoré) : chacune fait échouer `tests/integration/sync.test.ts`.
- **Construction et dépendances** : `scripts/build.mjs`, `package.json` et `package-lock.json` inchangés (diff vide
  depuis `2295ec4` et depuis `9f89b97`). Aucune référence à `sync-server` hors de son dossier (le point n'est pas
  empaqueté).

### 5. Point 5 : écran

- **Espace individuel** : rien n'est activé. L'écran affiche la note « Espace individuel : aucun point… », sans champ
  d'adresse (e2e) ; voir M2-K-8.
- **État** : « conçu » affiché (`PROVIDER_STATUS_LABELS.designed`), aussi pour les 3 profils.
- **Profils** : chacun est décrit par ses faits (où sont les données, qui exploite, sécurité, conservation), sans
  fournisseur nommé ni recommandation. Profil « cloud » : « aucun n'est imposé ni fourni par l'éditeur ».
- **Relance** : l'adresse est conservée (e2e).

### 6. Critères

- **Tests existants inchangés** : seuls des tests de K sont modifiés (`access*`, `sync*`).
  - `access.test.ts` : un commentaire ajouté.
  - `access-review-r2.test.ts` : libellé de S9.
  - `access-delegation.test.ts` : modifié dans `c45a77b`, rétabli dans `80f8bf0` (diff net nul).
  - Aucun fichier de test de la coordination ou d'un autre chantier n'est touché.
- **Jeton (U4, démontré)** : coffre fichier réel (`FileSecretStore`) avec un chiffrement factice identité, pour que la
  recherche puisse le trouver.
  - Il est trouvé dans le coffre des réglages (témoin).
  - Il est absent du dossier de l'espace (après `wal_checkpoint`), de la sauvegarde `.posbackup` (fichier et contenu
    décompressé, 3 entrées), de l'export JSON et de l'historique.
  - Formes cherchées : UTF-8, UTF-16 et base64.
- **ADR-K3 complétée** (fiche l. 500-560) : capture, périmètre C3, ADR-K4 (collisions), **proposition** pour EC-46
  (l. 532), sécurité, premier administrateur, promotion, états, hébergement.
  - La nature est écrite : « choix techniques réversibles proposés par K (aucune décision du propriétaire) ».
  - Aucune décision du propriétaire n'est prise ; la forme du contrat de capture est demandée en K-9.
- **Mesure de l'ADR, rejouée (démontré)** : sous Electron 44.4.5 (Node 24.21.0, `ELECTRON_RUN_AS_NODE=1`) et sous
  Node 22.22.2, `createSession` et `applyChangeset` fonctionnent. Le jeu de modifications fait **28 octets** ; appliqué
  sur une base divergente, il signale 1 conflit et l'application est annulée (valeur inchangée).

### 7. Chevauchements (P-1, P-3, P-4, P-8)

- **Fichiers** : `git diff --name-only origin/claude/cool-curie-c6snmd...d5b96ea` donne 20 fichiers, tous attribués à K
  (fiche l. 139-151 ; registre `UC36.comptes-droits`, `UC42.point-synchronisation`).
- **Contrôle automatique** : `check-overlaps.mjs --chantier K` → sortie 0, « aucun chevauchement trouvé ».
  - 0 bloquant nouveau, 0 bloquant connu, 2 points à examiner.
  - `SYMBOLE_DOUBLE SYNC_PROTOCOL` : interne à K (M2-K-6).
  - CH-35 : fichiers de portée non touchés par K. N est intégré avec le modèle de K, la conclusion revient à la revue
    de N.
- **Fusions à blanc**, toutes en sortie 0, sans conflit :
  - avec `2295ec4` : arbre `bc83742`, identique à celui de `d5b96ea` ;
  - avec `5ffd27f` : arbre `1233cf7` ;
  - avec L (`702f4e2`), M (`27bc3ff`) et N (`5a44bba`).

### 8. Dépendances

- Aucune dépendance ajoutée : `package.json` et `package-lock.json` intacts. `esbuild`, déjà présent, ne sert que dans
  le test.
- `npm run licenses` : sortie 0. Les 5 composants embarqués sont sous MIT ; les outils de développement sont inchangés.

### 9. Compte rendu de K

- Les chiffres sont exacts : vitest 983 et 4 ; Playwright 56 ; nombres de tests par fichier (6, 3, 1, 7, 2).
- « `2295ec4` n'apporte que des documents » : exact.
- Les demandes K-8 à K-10 suivent le format du protocole.
- Inexact par omission : « fichiers sources des méthodes non testées » (M2-K-4) et « lecture précisée de l'élément »
  (M2-K-1).

---

## Commandes et résultats

Il y avait trois copies jetables : `revue-k-m2` (`d5b96ea`), `revue-k-m2-essais` (`d5b96ea`, essais et mutations) et
`revue-k-m2-fusion` (fusions d'essai). Toutes trois sont supprimées à la fin. `node_modules` était un lien vers le dépôt
principal.

| Commande | Résultat |
|---|---|
| `npm run check` (copie `d5b96ea`) | sortie 0 ; typage OK ; frontières conformes ; contrôle statique « aucun chevauchement » ; vitest **983 réussis, 4 ignorés** (94 fichiers, 1 ignoré) |
| `npm run verify` (même copie) | sortie 0 ; même vitest ; Playwright **56 réussis** (4,7 min), dont `access.spec.ts` et `sync.spec.ts` |
| `npm run licenses` | sortie 0 ; embarqués : electron, react, react-dom, scheduler, zod (MIT) |
| `node scripts/controle/check-overlaps.mjs --chantier K` | sortie 0 ; « aucun chevauchement trouvé » ; 2 points à examiner (point 7) |
| `git merge-tree --write-tree origin/claude/cool-curie-c6snmd d5b96ea` | sortie 0 ; arbre `bc83742` (identique à `d5b96ea`) ; avec `5ffd27f` : `1233cf7` |
| `git merge-tree` de K avec L, M et N | sortie 0 pour les trois |
| fusion d'essai K + M `27bc3ff`, `npm run check` | sortie 1 : **1 échec** (`access-precisions-m`, 21 au lieu de 20), 1003 réussis, 4 ignorés ; typage et frontières OK (M2-K-3) |
| fusion d'essai K + coordination `5ffd27f` (N intégré), `npm run check` | sortie 0 ; vitest **1032 réussis, 4 ignorés** ; R0 : 230 méthodes, 8 sous la règle par défaut (toutes `extensions.*`) |
| essais U1 à U7 (`d5b96ea`) | 7 sur 7 réussis (constats) |
| U1 et U2 avec `service.ts` de `2295ec4` | les deux copies sont refusées (`FORBIDDEN`) : régression M2-K-1 |
| mutations (`revue-m2-K-mutations.py`) | témoins 70 sur 70 (accès) et 9 sur 9 (sync) ; `sources` retiré : 8 méthodes détectées, 6 non (M2-K-4) ; R3-K-3, R3-K-5, 6 mutations du point et du module, 4 de la logique pure : toutes détectées |
| mesure `node:sqlite` (`revue-m2-K-changeset.cjs`) | Electron 44.4.5 et Node 22.22.2 : 28 octets, 1 conflit, application annulée |

Journaux dans `gen/`, sous des noms préfixés `revue-m2-K-` :
- `check.log`, `verify.log`, `licenses.log`, `overlaps.log` ;
- `essais-d5b96ea.log`, `essais-avant-2295ec4.log` ;
- `mutations.py`, `mutations.out` ;
- `fusion-M-check.log`, `fusion-M-precisions.log`, `fusion-5ffd27f-check.log` ;
- `mt-*.txt`, `changeset.cjs`.

---

## Non vérifié

- **Windows et macOS réels** : coffre du poste chiffré réel (`safeStorage`). Dans le conteneur, l'e2e montre « coffre
  indisponible », comme K le dit.
- **e2e et `npm run verify` sur les fusions d'essai** : seul `npm run check` y a été lancé.
- **M2-K-11** : écoute sur un nom redéfini dans le fichier des hôtes.
- **Charge et durée du point** : lenteur volontaire (slowloris), nombreuses adresses (M2-K-10).
- **Méthodes non essayées** : `providers.preview` et `providers.run` sur les API réelles (précision lue, paramètres
  vérifiés), et `sync.*` en mode équipe avec un compte non administrateur (lu : `configure` et `forget` en
  administration, `status`, `profiles` et `test` en lecture sur n'importe quelle portée, `setToken` et `clearToken`
  toujours permis car propres au poste).

---

## Demandes au coordinateur

1. **M2-K-1 (bloquant)** : relance de K.
   - Restreindre les lectures qui couvrent un fichier source (celles de l'élément, ou « Ouvrir un fichier de
     l'espace ») ; un fichier sans élément connu garde l'ancienne règle.
   - Tester U1 et U2 avec le refus attendu.
2. **M2-K-2 : décision.** Au choix :
   - (a) HTTPS toujours exigé pour le point hors de la boucle locale : `allowInsecure` retiré du contrat et de
     l'écran. C'est conforme au libellé de la mission et au serveur de K ;
   - (b) exception maintenue, avec une limite écrite (jeton en clair).
3. **Relance nommée de K après M (D2-10) et N** :
   - précisions de `recordings.*`, dont `setRetention` et `applyRetention` en administration, portée espace ;
   - précision de `providers.transcribe` ;
   - précisions des 8 méthodes de N, désormais intégrées ;
   - **`sources: ['sourcePath']` pour `recordings.importAudio`**. Ce paramètre de M est un fichier source : sans cette
     précision, la faille R2-K-5 réapparaît pour l'audio ;
   - correction de M2-K-3 avant ou avec l'intégration de la mission 2 de M. Sinon, la suite échoue à la fusion
     (démontré).
4. **K-8, K-9, K-10** : réponses attendues (libellés du journal pour `sync`, forme du contrat de capture, masquage du
   projet invisible).
5. **Migration `sync.0001_point`** : à figer à l'intégration, comme K-6 pour `access`.
6. **M2-K-8** : accepter la section visible dans un espace individuel, ou ajouter à `WorkspaceSection` (contrat partagé
   de la coordination) un prédicat de visibilité.
7. **Mineurs M2-K-4 à M2-K-7, M2-K-9 et M2-K-10** : à confier à la même relance. M2-K-11 est facultatif.

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
