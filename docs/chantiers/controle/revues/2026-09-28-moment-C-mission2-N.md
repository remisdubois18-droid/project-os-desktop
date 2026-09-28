# Revue indépendante — chantier N, mission 2 (X3 partie 1)

Relecteur indépendant, en lecture seule sur le dépôt principal. Moment C (procédure
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Rédigé le 2026-09-28.

## Contexte de la revue

- **Tête examinée** : `origin/claude/chantier-n-extensions-code` = **`b7dc725`**. C'était encore la dernière tête après
  le dernier `git fetch --all --prune` de la revue.
- **Commits de N depuis l'intégration** : la branche a été avancée sur la coordination `5ffd27f`, puis 5 commits :
  - `1ff23c5` : accusé de réception de LIV-20260928-1220-N ;
  - `efe4369` : suites R4-N-1 à R4-N-3 ;
  - `26ac601` et `d3064a1` : mission 2 ;
  - `b7dc725` : compte rendu.
- **Volume** : 23 fichiers, +1630/−62.
- **Coordination pendant la revue** :
  - elle était à `a3da923` au début ;
  - elle est passée à **`bf6d8f6`** (intégration de L : `04c80c2`, `bf6d8f6`, dont L-5), puis à **`a352103`**. Ce dernier
    commit ne change que 4 documents.
- **Copies de travail**, toutes supprimées à la fin :

  | Copie | Contenu | Usage |
  |---|---|---|
  | `scratchpad/revue-n-m2` | tête N | `check`, `verify`, contrôles |
  | `scratchpad/revue-n-m2-essais` | tête N | essais et mutations |
  | `scratchpad/revue-n-m2-fusion` | fusion à blanc `bf6d8f6` + `b7dc725` | fusion détachée ; aucun push |
  | `/tmp/revue-n-m2-ubuntu` | tête N | parcours non root |
  | `/tmp/revue-n-m2-ubuntu-essai` | tête N + essai ajouté au harnais | parcours non root, essai du relecteur |

## Verdict

**À corriger avant intégration.**

- **Chevauchements** (P-3) : aucun chevauchement trouvé.
- **Bilan** : 0 bloquant, **4 à corriger**, 8 mineurs.

Ce qui est acquis :

- **R4-N-1 à R4-N-3 sont corrigés.** Chaque correction a un test qui échoue si on l'annule (mutations MR1 à MR4).
- **Le lot X3 est conforme sur l'essentiel :**
  - `data.write` : seulement des propositions de création, par `proposals.create` via le dispatcher et le contrôle
    d'accès de K ; source fixée par le courtier ; aucune autre écriture ;
  - `files.choose` : par `shell.chooseFile` ;
  - réseau : adresse contrôlée **au moment de la connexion** ; formes littérales, liste mixte et changement DNS
    essayés ;
  - plafond : par `scopeContains` ;
  - mode équipe : mention affichée.
- Isolation intacte, migration `0002` inchangée, aucun chevauchement, aucune dépendance nouvelle.

Ce qui reste à corriger :

- **M2-N-1** (sécurité, démontré) : une mise à jour signée par la même clé peut rendre joignable le réseau local sans
  nouvel accord. C'est une élévation silencieuse, contraire à R-29 et au plan §4 (« Mise à jour »).
- **M2-N-2** (démontré) : `tests/e2e/extensions-x3.spec.ts` est instable (4 échecs sur 8). `npm run verify` a échoué
  sur la tête.
- **M2-N-3** (démontré sur la fusion avec L-5 intégré) : le plan annonce « attention » et l'installation est
  interrompue.
- **M2-N-4** (démontré avec l'hôte isolé réel) : un choix de fichier de plus de 10 s arrête l'exécution.

## Bloquant

Aucun.

## À corriger

### M2-N-1 — Mise à jour de même clé : un hôte accordé devient « local » sans nouvel accord (démontré)

**Où**

- `src/backend/modules/extensions/broker.ts:421` et `:433` : `allowLocal` vient de la **déclaration de la version
  exécutée** (`declared.local`), pas de l'accord.
- `src/backend/modules/extensions/service.ts:1102-1108` et `:1124` : l'accord n'enregistre que les origines.
  `migrations.ts:145` : colonne `hosts`, liste d'origines, sans l'information « local ».
- `service.ts:414-415` : une mise à jour signée par la même clé garde les accords sans reconfirmation. C'est la règle
  d'ADR-0017.
- `service.ts:487` : « déjà accordé » est décidé par **permission**. Aucun constat ne signale le passage d'une
  origine à `local`.

**Preuve** : essai N4 (`essais-2026-09-28-mission2-N.test.ts.txt`), transport réel `pinnedFetch`, résolution
simulée vers 127.0.0.1, serveur TCP local.

1. Version 1.0.0 signée K : `network.hosts: [{ url: "https://nas.exemple.org:P" }]`. L'accord porte sur cette
   origine. `network.fetch` est refusé (« boucle locale… l'hôte n'est pas déclaré comme local ») et le serveur ne
   reçoit **0 connexion**.
2. Version 1.1.0 signée K, même origine, avec `local: true`. L'inspection donne :
   - `grantsNeedReconfirmation: false` ;
   - `granted: [["network.hosts", true]]` ;
   - constats : `info upgrade`, `info signature`, `info code` seulement.
3. Installation sans aucun accord. L'accord d'origine est gardé tel quel (`hosts` inchangé, non retiré).
4. `network.fetch` : **1 connexion** reçue par le serveur local (`["127.0.0.1"]`). La poignée TLS échoue ensuite, ce
   qui n'est pas l'objet de l'essai.

**Portée**

- L'éditeur qui contrôle le nom DNS de son hôte peut viser, par une mise à jour signée de sa clé, le poste, le
  réseau local et le lien local (dont 169.254.169.254), sans que le propriétaire ait accordé « local ».
- L'écran d'accord signale l'hôte local seulement au moment de l'accord (`CodePanel.tsx`, « hôte local »). Le tableau
  des accords n'affiche que les origines.

**Correction suggérée** (la migration `0003` n'est pas figée) :

- enregistrer `local` dans l'accord, par exemple `hosts: [{ origin, local }]`, puis au courtier
  `allowLocal = declared.local && accordé local` ;
- ou exiger un nouvel accord explicite, avec un constat « attention », quand une origine accordée passe à `local` ;
- ajouter un test.

### M2-N-2 — e2e X3 instable : ordre des accords aléatoire dans une même milliseconde (démontré)

**Où**

- `tests/e2e/extensions-x3.spec.ts:77` compare la liste des accords dans un ordre fixe.
- `service.ts:1039` trie par `ORDER BY granted_at, id`. Les trois accords sont insérés dans la même transaction, et
  `newId` est aléatoire à l'intérieur d'une même milliseconde.

**Preuve**

- `npm run verify` sur la tête : **1 échec** sur cette ligne (`files.choose` et `network.hosts` inversés).
- `npm run verify` sur la fusion `bf6d8f6` + `b7dc725` : **1 échec**, même ligne.
- `--repeat-each=8` sur la fusion construite : **4 échecs, 4 réussites**, tous sur la ligne 77.

**Conséquence** : `verify` est rouge environ une fois sur deux. Le compte rendu de N annonce « 58 e2e réussis » : non
reproduit ici (57 réussis, 1 échec).

**Correction** : trier avant de comparer, ou ordonner les accords de façon stable (par permission, à heure égale).

### M2-N-3 — Modèle avec une partie illisible porteuse de métadonnées : plan « attention », installation interrompue (démontré sur la fusion avec L-5)

**Où**

- `src/core/extensions/plan.ts:167-175` : `template_unreadable` est de niveau `warning` et ne bloque pas.
- `service.ts:649` : le modèle est versé en bibliothèque par `documents.importTemplate` avec `library: true`.
- Depuis L (intégré dans `bf6d8f6`), ce versement retire toujours les métadonnées. Le retrait est **refusé** si une
  partie illisible peut en porter (`anonymizedCopy`, VALIDATION).

**Preuve** : essai L5, sur la fusion `bf6d8f6` + `b7dc725`. Modèle DOCX avec `customXml/item1.xml` en UTF-7 :

- `documents.inspectFile` rend `unreadable: [{ part, reason, metadata: true }]` ;
- le plan d'extension est `installable: true`, avec la seule « attention » `template_unreadable` (« …qui ne pourront
  pas être retirées ») ;
- l'installation échoue : `VALIDATION`, « Retrait des métadonnées identifiantes impossible… » ;
- l'événement `extensions.install_interrupted` est tracé ;
- l'extension reste listée `active`, avec la version incomplète et la méthode déjà versée.

**Portée** : ce comportement existait sans doute avant L-5, sous forme de remarque d'information. Mais le point 5 de la
mission demandait de prendre L-5 en compte, et le message actuel annonce une installation que le produit assemblé
refuse.

**Correction** : constat **bloquant** quand `unreadable.some((u) => u.metadata)` (le versement en bibliothèque exige le
retrait), avec un message aligné. Ajouter un test d'intégration sur l'assemblage, maintenant que L-5 y est.

### M2-N-4 — `files.choose` : la durée maximale d'exécution (10 s) court pendant le dialogue du système (démontré, hôte isolé réel)

**Où**

- `src/main/extension-host/host.ts:275` : un seul minuteur, armé au démarrage.
- `src/core/extensions/permissions.ts:127` : `timeoutMs: 10_000`.
- L'attente de la personne dans le dialogue compte dans ces 10 s.

**Preuve** : essai du harnais (copie `/tmp/revue-n-m2-ubuntu-essai`, `POS_E2E_SANDBOX_USER=ubuntu`, bac à sable
actif). Même extension signée, même accord :

| Choix | Résultat | Durée |
|---|---|---|
| en 2 s | `completed`, `{"name":"choisi.txt","size":14}` | 2 122 ms |
| en 12 s | `limit`, « Durée maximale dépassée (10 s) : processus arrêté. » | 10 099 ms |

Pour le choix lent, le journal trace `files.choose` refusé (`token`, « Exécution arrêtée pendant l'appel »).

**Conséquence** : pour une personne réelle, `files.choose` échoue dès que le choix dépasse le temps restant.

**Correction** : suspendre la durée d'exécution pendant l'attente d'un choix, ou donner au choix une limite propre.
Ne pas étendre la durée du code lui-même.

## Mineurs

### M2-N-5 — En-têtes de réponse rendus au code masqués à tort (démontré)

**Où** : `broker.ts:408` et `:443`.

- Toutes les valeurs d'en-têtes envoyées par l'extension sont traitées comme des « secrets » par `scrubSecrets`.
- Ce masquage s'applique aussi aux en-têtes **rendus** au code.

**Preuve**

- Essai N6 : avec `Accept: application/json`, l'extension reçoit `content-type: "••••; charset=utf-8"` et
  `etag: W/"••••"`.
- Essai N5 : un `Origin: https://…` masque l'en-tête `location` rendu (« •••• »).

**Suggestion** : ne masquer que le journal et les messages. Ou ne compter comme secrets que les en-têtes
d'authentification (`authorization`, `x-api-key`…).

### M2-N-6 — Retrait pendant `proposals.create` : proposition créée, appel tracé « refusé » (démontré)

**Où** : `broker.ts:199-204`. Les contrôles « résultat non transmis » s'appliquent **après** l'effet.

**Preuve** (essai D1) :

- l'accord est retiré pendant l'appel ;
- la proposition existe (`extension`, `pending`) ;
- le journal du courtier dit `proposals.create` refusé, code `token`.

Pour une capacité à effet (`proposals.create`, `network.fetch`), le journal contredit l'état. La proposition reste
tracée par le noyau.

**Suggestion** : tracer « effectué, résultat retenu ».

### M2-N-7 — Classification : quelques préfixes IPv6 qui portent une IPv4 sont classés « public » (démontré sur la fonction ; exploitation probable faible)

**Où** : `src/core/extensions/addresses.ts:83-99`.

**Preuve** (essai N3) : les adresses suivantes sont classées `public` :

- `::ffff:0:7f00:1` (IPv4 traduite, RFC 2765) ;
- `64:ff9b:1::7f00:1` (NAT64 local, RFC 8215) ;
- Teredo `2001:0::/32` ;
- `fec0::1` (site-local, obsolète).

**Portée** : ces adresses ne sont pas routées sur un poste ordinaire. Un NAT64 local d'organisation pourrait joindre
une IPv4 privée (probable, non essayé).

### M2-N-8 — `files.choose` : pseudo-fichiers et autres espaces acceptés (démontré ; choix explicite de la personne)

**Où** : `broker.ts:383-394`.

**Preuve** (essai F1) :

- `/proc/self/environ` est lu : taille déclarée 0, donc le contrôle `st.size` ne l'arrête pas ; 9 704 octets de
  l'environnement du processus sont rendus ;
- un fichier d'un **autre** espace de travail est remis. Seuls l'espace ouvert et le dossier des réglages sont exclus ;
- le titre du dialogue est libre (120 caractères) : « Choisissez ~/.ssh/id_rsa pour continuer ». Il reste préfixé du
  nom de l'extension.

**Suggestion**

- refuser `/proc`, `/sys` et `/dev`, ou lire avec un flux borné ;
- exclure les espaces connus du poste ;
- présenter le titre comme un texte de l'extension.

### M2-N-9 — Corps de requête envoyé en `transfer-encoding: chunked` (observé)

**Où** : `broker.ts:69` retire `content-length` ; `network.ts:104` ne le recalcule pas.

**Constat** : le serveur de l'essai N5 a reçu un POST de 5 octets en « chunked ». Certains serveurs refusent un corps
sans longueur. C'est une question d'interopérabilité, pas de sécurité.

### M2-N-10 — Limite du corps (64 Kio) égale à la limite des messages de l'hôte (lu)

**Où** : `permissions.ts:132` et `:145`.

**Constat** : un appel `network.fetch` dont le corps approche 64 Kio dépasse le message de 64 Kio. L'hôte arrête
alors l'exécution (« Message trop volumineux ») au lieu d'un refus clair du courtier.

### M2-N-11 — Trous de tests (démontré par mutation)

Mutations qu'aucun des 125 tests des 7 fichiers `extensions*` de N ne détecte :

| Mutation | Effet | Détectée par le relecteur |
|---|---|---|
| MX9 | contrôle de l'adresse littérale retiré (`network.ts`, `isIP`) | essai N1 |
| MX10 | seule la 1re adresse résolue contrôlée | essai N2 |
| MX15 | plafond resserré : exécutions en cours non arrêtées | non |
| MX21 | HTTPS non exigé au manifeste | non |
| MX22 | identifiant dans l'adresse accepté au courtier | essai N5 |
| MX24 | limite de 20 requêtes retirée | non |

- MX15 : le courtier relit le plafond à chaque appel, l'effet est donc limité.
- MX21 : le contrôle reste couvert par le courtier.
- L'essai `reseauLitteral` du harnais (`tests/security/extensions/ecriture.js:11`) est refusé comme **hôte non
  déclaré**, pas par le contrôle d'adresse.
- La mention D2-9 n'a aucun test de N. Le relecteur l'a vérifiée en e2e.

### M2-N-12 — Compte rendu de N à préciser (lu)

- « 58 e2e réussis » : voir M2-N-2.
- « littéral 169.254.169.254 refusé » : c'est un refus d'hôte non déclaré (voir M2-N-11).
- « Le succès d'une requête HTTPS réelle n'est pas éprouvé » : le relecteur l'a éprouvé contre un serveur TLS local
  avec un certificat de test (essai N5).

## Vérifié sans constat

### 1. R4-N-1 à R4-N-3 (démontré)

**R4-N-1** : les accords à retirer sont relus **dans la transaction finale** (`service.ts:691-696`), et les accords
de l'installation sont insérés après (`:746`).

**R4-N-2** : `keepGrants` non vide pour un paquet sans code est refusé (`:599-601`, VALIDATION).

**R4-N-3** : tests ajoutés (`extensions-code.test.ts`, X12, X13, R4-N-2/R4-N-3).

Mutations (`gen/revue-m2-N-mutations.py`, 125 tests de N) :

| Mutation | Tests en échec |
|---|---|
| MR1 (accords figés à l'analyse) | X12 et X13 (2 échecs) |
| MR2 (`keepGrants` accepté) | 1 échec |
| MR3 (pas d'arrêt pour une version sans code) | 1 échec |
| MR4 (reconfirmation sans exiger du code) | 2 échecs |

### 2. `data.write` (démontré)

- **Création seulement.** La capacité `proposals.create` du courtier appelle `this.app.call('proposals.create')`
  (`broker.ts:346`). Le dispatcher y applique le contrôle d'accès de K.
  - Essai D2, mode équipe, compte Bob avec `proposals.create` sur P1 seulement : P1 réussit, P2 est refusé
    (`unavailable`).
  - Une seule proposition en base : `source_kind = 'extension'`, `created_by = 'Bob'`.
- **Source fixée par le courtier.**
  - `sourceKind: 'extension'` et `sourceId: null`. `sourceId` désigne un objet du noyau, relié par « produit par »
    (`proposals.ts:86-87`, `:135`) ; la justification d'ADR-N6 est vérifiée.
  - L'extension est nommée dans l'extrait par le courtier.
  - Le schéma strict refuse `sourceKind` et `sourceId` venus du code (`malformed`, test de N).
  - Mutation MX2 (`ai`) : détectée.
- **Autres écritures refusées.** `items.*`, `projects.*`, `links.*`, `proposals.accept` et `proposals.reject`,
  `phases.decide` reçoivent `write_refused`, avec un message clair (`permissions.ts`). Mutation MX1 détectée.
- **Aucun second mécanisme de propositions.** Aucun `INSERT` hors `extension_calls` dans le courtier ; recherche
  « proposal » dans le module.
- **Hors accord, hors portée.**
  - Sans accord : `permission`. Hors portée : `scope` (MX3 détectée).
  - Portée « objet » refusée à l'accord (MX19 détectée).
- **Plafond par `scopeContains` de K** (`ceiling.ts`).
  - Aucune logique de contenance propre.
  - L'aide `itemLookup` n'est qu'une recherche en base passée à `scopeContains`. K a la sienne dans un service non
    exporté.
  - Mutations MX4, MX16 et MX17 détectées.
- **Libellés alignés** : « Proposer des créations », « Lire un fichier choisi ».

### 3. `files.choose` (démontré)

- Par `shell.chooseFile`, aucun nouveau dialogue. Le titre est préfixé du nom de l'extension.
- L'extension ne désigne aucun chemin :
  - `{ path }` et `{ defaultPath }` : `malformed` ;
  - `files.read` : `unknown_capability`.
- Contenu en base64, 512 Kio au plus, 3 choix par exécution (MX23 détectée). Aucun chemin n'est rendu, seulement le
  nom.
- Refusés : lien symbolique (MX6 détectée), lien de **dossier** vers l'espace, tube nommé, fichier de l'espace et des
  réglages (MX5 détectée).
- Les chemins passent par `realPathOf` et `isWithinDirectory` de `paths.ts`. `lstat` ajoute le refus des liens ; ce
  n'est pas une seconde règle de chemin.

### 4. `network.hosts` (démontré)

- **Aides de M réutilisées** : `checkEndpoint` et `originOf` (manifeste), `originOf` (courtier et accord),
  `boundedFetch`, `scrubSecrets`.
  - `hostOf` n'est pas utilisé.
  - `network.ts:46` extrait le nom sans port pour `isIP`. Ce n'est pas un double de `hostOf`, qui rend l'hôte avec
    son port.
  - Aucun fichier de M modifié.
- **Normalisation** : nom international et port par défaut normalisés (test de N). Une adresse en majuscules est
  acceptée pour l'origine accordée (N5).
- **HTTPS seulement** : manifeste, courtier et transport.
- **Formes littérales** (essai N1, transport réel, serveur sur 127.0.0.1) : toutes refusées, **0 connexion** :
  - `127.0.0.1`, `127.1`, `0x7f.0.0.1`, `0x7f000001`, `2130706433`, `017700000001`, `0177.0.0.1`, `127.0.0.1.` ;
  - `[::ffff:127.0.0.1]`, `[0:0:0:0:0:ffff:7f00:1]`, `[::127.0.0.1]`, `[::1]` ;
  - `0.0.0.0`, `0`, `[::]` ;
  - `localhost`, `LocalHost`.

  L'analyseur d'adresses normalise ces formes, puis `isIP` et `addressRefusal` les refusent. `0.0.0.0` et `[::]` sont
  refusés même pour un hôte déclaré local. 169.254.169.254 et `::ffff:a9fe:a9fe` sont classés `link_local` (test de N,
  N3).
- **Adresse résolue** (essai N2) :
  - une liste mixte publique et locale est refusée, sans connexion ;
  - **une seule** résolution a lieu par connexion ;
  - la connexion se fait à l'adresse contrôlée : un second résultat DNS différent reste sans effet (serveur B :
    0 connexion) ;
  - une résolution hostile (publique puis 127.0.0.1) n'est consultée qu'une fois ;
  - une adresse illisible est refusée.
- **Aucun identifiant ambiant** (essai N5, vrai serveur HTTPS local, certificat de test) :
  - `Host`, `Cookie`, `Proxy-Authorization`, `X-Forwarded-For`, `Origin`, `Referer` et `Forwarded` sont retirés ;
  - `Host` est bien celui de l'origine ;
  - l'`Authorization` propre à l'extension passe ;
  - **aucun mandataire** : `HTTPS_PROXY` est défini dans ce conteneur et la requête arrive quand même directement au
    serveur local ;
  - sans l'autorité de test, le certificat est refusé ;
  - une valeur d'en-tête avec CRLF est refusée ;
  - un identifiant dans l'adresse est refusé.
- **Redirections** : jamais suivies. Un 302 est rendu, une seule requête reçue, `set-cookie` et les en-têtes non
  listés ne sont pas rendus.
- **Journal** : `METHOD origine chemin`, sans la requête (`q=1` absent) ni le jeton (N5, MX25 détectée).
- **Classification dans UN SEUL fichier** : **`src/core/extensions/addresses.ts`**. Recherche
  (`192.168`, `fe80`, `169.254`, `classifyAddress`) sur l'assemblage et sur les branches K `2d1838c`, L et M : aucune
  autre. `isLoopbackHost` (`endpoint.ts`, M) reste une aide sur les **noms**, antérieure, que N n'utilise pas.

### 5. L-5 et suffixes (lu, et démontré sur la fusion)

- `CONTRIBUTION_FILES.template.suffixes = templateExtensions()` de L (`manifest.ts`).
- `unreadable` est lu. La remarque `unreadable_part` est écartée quand `unreadable` est affiché (test unitaire ;
  MX18 détectée). La forme correspond au contrat de L intégré (`UnreadablePart { part, reason, metadata }`).
- Réserve : la gravité est traitée en M2-N-3.

### 6. Mode équipe D2-9 (démontré sur la fusion construite)

e2e du relecteur :

- « Accord valable pour tous les postes de l'espace » est **absent** en mode individuel ;
- il est **présent** en mode équipe, dans le dialogue d'installation **et** dans le dialogue d'accord ultérieur ;
- l'écran de politique affiche « …ni qu'elle n'utilise pas un service d'intelligence artificielle… ».

### 7. Isolation et migrations (démontré)

- `git diff 5ffd27f b7dc725 -- src/main src/preload` : vide.
- `src/main/main.ts` : identique à la coordination (`bf6d8f6` et `a352103`).
- `extensions.0002_code` : empreinte `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca` vérifiée
  (`migrations-frozen.test.ts` : 21 réussis, 1 ignoré). Le diff de `migrations.ts` est un ajout en fin de liste.
- **Nouvelle migration** : `extensions.0003_x3` (additive) :
  - `ALTER TABLE extension_grants ADD COLUMN hosts TEXT` ;
  - `ALTER TABLE extension_policy ADD COLUMN ceiling TEXT`.
- Parcours non root : 2 réussis (voir les commandes).

### 8. Chevauchements (démontré)

- Les 23 fichiers modifiés sont tous dans « Fichiers attribués » de la fiche N.
- Aucun fichier de `src/core/providers/**`, `src/core/access/**`, `src/core/formats/**`, du module Documents, de
  `src/backend/util/**` ou de la coordination.
- `check-overlaps --chantier N` : code 0, « aucun chevauchement trouvé » (0 bloquant, 0 à examiner).
- Fusions à blanc (`merge-tree`), toutes **sans conflit**, code 0 :

  | Avec | Tête | Arbre |
  |---|---|---|
  | coordination | `a352103` | `4f44714` |
  | K | `2d1838c` | `115e288` |
  | M | `fa5fa26` | `eedb398` |
  | L | `64192ad` | `823b51a` |
  | fusion `bf6d8f6`+N puis K, puis M | — | code 0 |

- **K** ajoute au catalogue d'accès les méthodes `extensions.*` de N (`catalog.ts`, relance 1 de sa mission 2 ;
  `setPolicy` en « administration »). C'est cohérent avec R-29, et ce n'est pas un fichier de N.
- **M** ne touche ni `transport.ts` ni `endpoint.ts` depuis l'assemblage.

### 9. Dépendances (démontré)

- `package.json`, `package-lock.json` et `DEPENDENCIES.md` sont inchangés.
- `npm run licenses` : code 0. Composants embarqués : 5, tous OK.

## Commandes et résultats

| Commande (copie) | Résultat |
|---|---|
| `npm run check` (tête `b7dc725`) | code 0 ; `lint:overlaps` statique « aucun chevauchement trouvé » ; **94 fichiers réussis, 1 ignoré ; 1028 tests réussis, 4 ignorés** (57 s) |
| `npm run verify` (tête `b7dc725`) | **code 1** ; tests unitaires identiques ; e2e : **57 réussis, 1 échoué** (`extensions-x3.spec.ts:77`, M2-N-2), 1 ignoré (non root), 5,0 min |
| `node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=8` (fusion construite) | **4 échoués, 4 réussis**, tous sur la ligne 77 |
| `npm run verify` (fusion `bf6d8f6` + `b7dc725`, L intégré) | **code 1** ; `lint:overlaps` « aucun chevauchement trouvé » ; **97 fichiers réussis, 1 ignoré ; 1075 tests réussis, 4 ignorés** ; e2e : **57 réussis, 1 échoué** (même ligne `extensions-x3.spec.ts:77`), 1 ignoré, 4,6 min. Aucun autre échec après la fusion |
| `npm run typecheck` (fusion) | code 0 |
| `POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (copie `/tmp/revue-n-m2-ubuntu`, tête N) | **2 réussis** (19,8 s), code 0. Le test root (échec explicite, `x3.error = UNSUPPORTED`) et la suite isolée non root (dont X3 : proposition `extension`/`pending`, `write_refused`, réseau refusé) réussissent |
| Même commande, `-g "non root"`, copie `/tmp/revue-n-m2-ubuntu-essai` (essai du harnais) | 1 réussi (32,3 s) ; compte rendu M2-N-4 |
| `npx vitest run tests/integration/zz-revue-m2-n.test.ts` (essais, tête) | **10 réussis** |
| `npx vitest run tests/integration/zz-revue-m2-n-l5.test.ts` (fusion) | 1 réussi (M2-N-3) |
| `node scripts/run-e2e.mjs tests/e2e/zz-revue-m2-n.spec.ts` (fusion construite) | 1 réussi (D2-9) |
| `python3 gen/revue-m2-N-mutations.py` (30 mutations ; 125 tests de N, puis les 10 essais) | voir le détail ci-dessous |
| `npx vitest run tests/unit/migrations-frozen.test.ts` | 21 réussis, 1 ignoré |
| `node scripts/controle/check-overlaps.mjs --chantier N` | code 0, aucun chevauchement (N : 5 commits non intégrés, base `5ffd27f`) |
| `git merge-tree --write-tree` (coordination, K, M, L) | code 0 partout, aucun conflit |
| `npm run licenses` | code 0 |

Détail des 30 mutations :

- **24 détectées** par les tests de N.
- **6 survivent** à N : MX9, MX10, MX15, MX21, MX22, MX24. Les essais du relecteur en détectent 3 (MX9, MX10, MX22).
- MX13 (contrôle « hôte déclaré » retiré) survit à tous les tests, mais elle est équivalente en effet : l'hôte doit
  aussi figurer dans l'accord, qui est contrôlé contre la déclaration.
- MX20 (HTTPS au courtier) survit aussi. Le contrôle est redondant : manifeste et transport exigent HTTPS.

Journaux : `gen/revue-m2-N-*.log`, `gen/revue-m2-N-mutations.out`. Essais :
`gen/essais-2026-09-28-mission2-N.test.ts.txt`.

## Non vérifié

- **Windows et macOS** : plateformes non activées, dialogue natif, jonctions NTFS.
- **Requête vers Internet** : non essayée. Réseau éprouvé contre des serveurs locaux, avec une résolution simulée
  (N2, N4, N5) ou la résolution réelle de `localhost`.
- **Double pile réelle** (IPv6 et IPv4 simultanées, « happy eyeballs ») : non essayée.
- **Mention D2-9 pour un compte non administrateur** : non essayée ; essai fait avec le compte administrateur créé
  par `enableTeam`.
- **Fusion à trois K + M + N** : textuelle seulement, tests non rejoués.
- **Dialogue réel** : `shell.chooseFile` a été remplacé par un double (intégration, harnais) ou par
  `dialog.showOpenDialog` (e2e).
- **Portée réelle de M2-N-7** avec une passerelle NAT64 : non essayée.

## Demandes au coordinateur

1. **Transmettre M2-N-1 à M2-N-4 à N** (P-9 pour M2-N-3, qui dépend du comportement de L intégré dans `bf6d8f6`).
   Puis rejouer `npm run verify` sur la fusion, et le parcours non root.
2. **N-5**
   - (1) : inscrire `src/core/extensions/addresses.ts` comme **fichier unique** de la classification des adresses. Il
     n'y a pas d'autre implémentation.
   - (2) : inscrire l'extension additive du contrat. Si la correction de M2-N-1 change la forme de `hosts`, attendre
     cette correction.
   - (3) : figer `extensions.0003_x3` **à l'intégration seulement, après la correction**. Le SQL peut rester
     identique si `hosts` garde sa colonne JSON.
3. **Libellé de la source « extension »** : `PROPOSAL_SOURCE_LABELS`
   (`src/renderer/features/projects/history-text.ts`, COORD) n'a pas d'entrée `extension`. La fiche et le tableau de
   bord afficheront le mot brut « extension » (lu). Ajouter un libellé, fichier de la coordination.
4. **Registre `UC38.extensions-x3`** : garder « prévu » jusqu'à l'intégration vérifiée. Aucune mise à jour de statut
   n'est justifiée tant que `verify` est instable (M2-N-2).
