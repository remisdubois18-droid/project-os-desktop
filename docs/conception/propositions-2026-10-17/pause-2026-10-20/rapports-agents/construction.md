# CF1a, moteur des sources entrantes réseau : compte rendu de construction (2026-10-20)

UC couvert : UC-39 (tranche CF1a de la fiche `connecteurs-familles`). Le statut d'UC-39 n'a pas changé. Aucune entrée de catalogue
n'est activable.

Les essais ont été écrits d'abord : ils étaient rouges contre le service de la tête, puis verts. Chacun des 54 défauts nommés a
été joué : tous rouges sur leur cas.

## Arbre, branche, commits

- Arbre : `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/wt-cf1a`.
- Branche locale : `cf1a-build`. Base : `4cd5738a`. Sa zone des connecteurs est identique à `bedbb95e`, vérifié par
  `git diff --quiet bedbb95e 4cd5738a -- src/backend/modules/connectors src/core/connectors src/renderer/features/connectors …`, code 0.
  Hors de cette zone, `4cd5738a` porte les intégrations d'autres domaines.
- Commits, aucun poussé :
  - `f1546f38` : essais d'abord et modules nouveaux, rouges à la tête du service ;
  - `0ab7bf6e` : moteur, essais verts ;
  - `fe28be54` : entrée « Livraisons à intégrer » de la fiche.
- `/home/user/project-os-desktop` n'a pas été touché. Seule exception : une métadonnée git. Un arbre temporaire à `4cd5738a` a été
  ajouté pour comparer les échecs d'environnement, puis retiré par `git worktree remove`.
- Electron : le binaire n'a pas été installé dans `node_modules`, qui est un lien vers le dépôt principal. Il a été téléchargé dans
  `…/cf1a/electron-dl/` puis désarchivé dans `…/cf1a/electron-dist/`, et passé aux e2e par `ELECTRON_OVERRIDE_DIST_PATH`. Sa somme
  SHA-256 est `3ae7d5bd…555a`, identique à `node_modules/electron/checksums.json` (`…/cf1a/electron-somme.txt`).

## Fichiers et fonctions

### Noyau (`src/core`, n'importe que `src/core/**` et `zod`)

- `src/core/connectors/descriptor.ts` (nouveau) :
  - `restSourceDescriptorSchema` : strict. Il refuse `write`, et `oauth2` avec son motif. Il refuse les en-têtes `authorization`,
    `cookie`, `host` et `proxy-*` sans tenir compte de la casse (`forbiddenHeader`). Ses pointeurs suivent la RFC 6901 et sont bornés ;
    son chemin n'a ni « . » ni « .. » ; il ajoute `totalPointer`, `offsetParam` et `cursorParam` en format interne.
  - `parseDescriptor` : refus `VALIDATION` avec le motif. Un `write` reçoit son propre motif.
  - `pointerGet`.
  - `resourceUrl(base, d, { params, filters })` : encode les valeurs et construit l'adresse sous la racine « / ». Seconde défense :
    `INTERNAL` si un segment vaut « . » ou « .. ».
  - `sourceValuesProblem` : règle 6.
  - `SOURCE_ID_COLUMN = 'Identifiant'`, `descriptorHeaders`.
  - `recordsOfPage` : `skipIf`, identifiant en texte, conversions `as`, cellules bornées à 10 000 caractères.
  - `sourceTable` et `canonicalSource` : lignes triées par identifiant (code de caractère), réduites à l'identifiant et aux
    colonnes reliées, en JSON à clés triées.
- `src/core/connectors/descriptors/index.ts` (nouveau) : `PROVIDED_DESCRIPTORS = []`.
- `src/core/connectors/paging.ts` (nouveau) :
  - `nextPage(pagination, page, state)` pour les cinq genres ;
  - fin si la page est vide ou si un jeton ou une adresse ont déjà été vus ;
  - motif au-delà de 50 pages ;
  - `pagingState`, `linkNext` (RFC 8288, plusieurs `rel`).
- `src/core/connectors/rate-limit.ts` (nouveau) :
  - `quotaOf` lit `Retry-After` (secondes ou date), `RateLimit-*`, `RateLimit:` et `X-RateLimit-*`. Le quota restant vaut `null`
    s'il n'est pas annoncé.
  - `rateDecision` : une attente au plus, si elle tient en 10 s et dans le budget restant.
- `src/core/connectors/spreadsheet.ts` :
  - `SheetInput.mode` accepte maintenant `'calendar-incoming' | 'incoming'`, et `isIncoming` couvre les deux ;
  - le contrôle `UID` ne vaut que pour l'agenda ;
  - pour une source, tous les maîtres valent « la source » ;
  - les messages sont propres à la source (disparu, supprimé, orphelin, choix interdits) ;
  - aucune réécriture d'identifiant, aucun `fill` ;
  - un conflit est signalé.

### Service (`src/backend/modules/connectors`)

- `remote.ts` :
  - `exchangeTyped` rend `ok` ou `failure { kind, sent, code }`. Il contrôle `allowedUrl` avant l'envoi et garde la reprise
    unique ; `sent: 'no'` seulement pour `ECONNREFUSED`, `ENOTFOUND` et `EHOSTUNREACH`.
  - `exchange` enveloppe `exchangeTyped` en gardant les textes de `send`, avec `opts.maxBytes`. `send` devient un alias interne :
    WebDAV et CalDAV ne changent pas.
  - `allowedUrl` : la racine d'une source `rest` est le chemin de base terminé par « / ».
- `sources/index.ts` (nouveau) : `SourceReadContext`, `SourceReading`, `ProbeStep`, `SourceModule`, `sourceOf`.
- `sources/rest.ts` (nouveau) :
  - `readRest` : boucle par `exchange` en `GET` seulement, `maxBytes` égal au budget restant, `accept` plus les en-têtes du
    descripteur, statut 200 exigé, JSON, `recordsOfPage`. Il refuse au-delà de 5 000 enregistrements avec son motif propre.
    Il applique `nextPage` et `rateDecision`, puis rend le tableau canonique, l'empreinte SHA-256 de la forme canonique et le quota.
  - `probeRest` : un `GET` de la première page.
  - `restSource` : `implemented: true`, `writes: false`.
- `sources/carddav.ts`, `git.ts`, `ldap.ts`, `feed.ts` (nouveaux) : capacités toutes fausses, lecture et test refusés.
- `sources/not-tested.ts` (nouveau, **écart**) : fabrique commune à ces quatre modules.
- `descriptor-source.ts` (nouveau) : `AvailableDescriptor`, `availableDescriptors(session)` (vide en CF1a), `usageContextFor(session)`.
- `usable.ts` :
  - règle 1 : `treatedRemoteKind`, c'est-à-dire `webdav`, `caldav`, ou `sourceOf(kind)?.capabilities.implemented` ;
  - `TREATED_SOURCE_DIRECTIONS = ['incoming']` ;
  - `UsageContext.descriptorOf?` ajouté ;
  - règle 6 après la règle 5 : descripteur absent, puis `sourceValuesProblem` ;
  - `DEFAULT_USAGE_CONTEXT` reste inchangé.
- `service.ts` :
  - constructeur : `usage = usageContextFor(s)`.
  - `isSource`, `sourceContext` (`INTERNAL` si le descripteur est introuvable), `sourceLabel`.
  - `SOURCE_MANUAL` : garde dans `setPolicy`, dans `run` (qui rend `reasons = [SOURCE_MANUAL]`) et dans `applyCore` en mode politique.
  - `validate` : pour une source, ni format d'échange ni feuille. Il exige `idColumn = Identifiant` et des colonnes parmi celles du
    descripteur. Le doublon n'est refusé que pour la même source : même adresse, même genre, même `source`.
  - `snapshot` : la source est lue par son module.
  - `testRemote` : la source passe par le module, sans `PROPFIND`.
  - `analyseFull`, branche source :
    - mode `incoming`, table de la lecture, `fileSha` égal à l'empreinte canonique ;
    - `public.source` et `public.file` : adresse de base, libellé du descripteur, `csv`, taille et empreinte canoniques ;
    - lien rangé par l'identifiant distant (`incomingUids`, `incomingKind`) ;
    - avertissement de lecture seule, et rappel de première lecture propre à la source.
  - **Empreinte d'application** : `source.quotaRemaining` et `source.pages` n'y entrent plus (relecture, tour 3, défaut 1).
  - `applyRemote` : pour une source, le passage à blanc doit rendre `content === null`, sinon `INTERNAL` ; l'application se fait
    ensuite sans aucun `PUT`.
  - `applyCore` : la relecture du fichier d'agenda ne vaut que pour `incomingKind === 'calendar'`. `file_name` de la trace vient
    de `public.file.fileName`.

### Écran (`src/renderer/features/connectors`)

- `sources/source-choice.ts` (nouveau) : `restDescriptorsOffered`, `offeredSourceKinds`, `sourceCreateRequest`. Ce dernier
  accepte en plus `valueMappings`, `timeoutSeconds` et `allowInsecure`.
- `sources/RestSourceForm.tsx` : `RestSourceFormView` (paramètres et filtres, motif affiché, attribut `pattern`) et
  `RestSourceForm` (s'appuie sur `restDescriptorsOffered(props.catalog)`).
- `sources/registry.ts` : ajout de `SourceFormProps.catalog`.
- `ConnectionForm.tsx` :
  - charge `connectors.catalog` ;
  - n'affiche le bouton radio « Depuis un outil » que si `offeredSourceKinds` n'est pas vide ;
  - pour une source, envoie `sourceCreateRequest(…)` ;
  - transmet `catalog` au sous-formulaire.

### Essais et aides

- Nouveaux essais :
  - `tests/unit/connectors-descriptor.test.ts` (R-10, R-3 b) ;
  - `tests/unit/connectors-paging.test.ts` (R-4 a) ;
  - `tests/unit/connectors-rate-limit.test.ts` (R-6) ;
  - `tests/integration/connectors-rest.test.ts` (R-1 à R-3, R-4 b, R-5, R-6, R-7, R-8, R-9 b) ;
  - `tests/unit-web/connectors-source-form.test.ts` (R-11) ;
  - `tests/e2e/connectors-sources.spec.ts` (R-12).
- Essais modifiés :
  - `tests/integration/connectors-usage-guard.test.ts` (R-9 a, cinq motifs exacts) ;
  - `connectors-usage-guard-commun.ts` (option `rest`, journal REST vide exigé par `expectRefusedEverywhere`).
- **Hors de la zone CF, à signaler** (§5, point 52) : `tests/helpers/simulated/rest-server.ts` et
  `tests/helpers/simulated/rest-profiles/generique.ts`, tous deux nouveaux.
- Interdits respectés :
  - aucun fichier de `src/core/contracts/**` ;
  - aucune migration ;
  - ni `docs/CONTRACTS.md`, ni `docs/STATUS.md`, ni le registre, ni `docs/DECISIONS.md` ;
  - ni `src/core/access/catalog.ts`, ni `package.json`.
- Seul document de la conception modifié : la fiche, pour son entrée « Livraisons à intégrer ».

## Défauts du tour 3 corrigés en construction

1. **Majeur, quota dans l'empreinte** : les champs variables de la lecture, `quotaRemaining` et `pages`, sortent de
   `checksumOf`. Nouveau cas R-3 « quota qui baisse à chaque requête » : analyse puis application acceptée. Avec le défaut
   « quota dans l'empreinte », il est rouge (`CONFLICT`).
2. **R-5 a** : le cas porte maintenant 10 pages de 1 000 enregistrements. Il exige le motif propre de la lecture, l'arrêt après la
   page 6 et 6 requêtes. Avec le défaut, il est rouge : le motif de `planSheetSync` (« Le fichier contient 10 000 lignes… »)
   remplace celui de la lecture.
3. **R-3, second cas** :
   - essai unitaire R-3 b sur `canonicalSource`, rouge avec « forme canonique réduite à l'identifiant ». Avec ce défaut, le cas
     de service reste vert, comme annoncé par la relecture ;
   - défaut de service nommé : « lecture de l'analyse réutilisée à l'application, sans relecture », rouge.
4. **R-8** :
   - `readRest` et `probeRest` sont appelés directement sur un 401, avant tout masquage par le service. Ni le jeton, ni `Bearer`,
     ni `authorization` n'apparaissent, et les messages du service sont vérifiés de même ;
   - `run` est essayé avec une politique rangée directement en base et exige `reasons = [SOURCE_MANUAL]` ;
   - la garde de `setPolicy` est jouée à part.
5. **R-5 b** : le nombre d'appels observés doit égaler le nombre de requêtes reçues. Le défaut de contournement (lecture par
   `exchangeTyped`) est joué : rouge, « expected +0 to be 11 ».
6. **« Terminé »** : chaque défaut nommé de chaque ligne a été joué. Le tableau est dans `…/cf1a/defauts-injectes.md`.

## Écarts à la fiche, et pourquoi

- **`nextPage`** reçoit tout l'objet `pagination` au lieu du seul genre : le genre `offset-total` a besoin de `totalPointer`, et
  le genre `body-cursor` de `cursorPointer`.
- **`offsetParam` et `cursorParam`** sont ajoutés au format interne, comme `totalPointer`, jusqu'à CF-X. Sans eux, le nom du
  paramètre de requête n'est pas déterminé.
- **`resourceUrl`** prend `{ params, filters }` et ajoute les filtres renseignés à la requête. La fiche ne disait pas où vont les
  filtres.
- **`sources/not-tested.ts`** est un fichier de plus dans `sources/`, qui est déjà attribué à CF1a.
- **`pages` hors de l'empreinte**, en plus de `quotaRemaining` : le découpage des pages n'est pas une donnée.
- **Cellules** coupées à 10 000 caractères. Le titre reste borné à 500 caractères par `readTarget`, ce qui donne une erreur de ligne.
- **`run` pour une source** lit la source (des `GET` seulement) pour rendre l'analyse : `ConnectorPolicyRun` exige une analyse.
- **`applyRemote` pour une source** appelle directement `applyCore` après le passage à blanc. Il n'y a aucun fichier distant à
  remettre en état.
- **`sourceCreateRequest`** prend aussi `valueMappings`, `timeoutSeconds` et `allowInsecure`. Ce sont des champs facultatifs, pour
  la correspondance des statuts et pour que le formulaire n'en perde aucun.
- **R-2, défaut supplémentaire** « test par `remoteProbe` » : le défaut de la fiche bloque dès la création (requête de
  `sourceCreateRequest`), et un `PROPFIND` n'est jamais observé.
- **e2e** : il tourne avec `TMPDIR=/tmp/cf1ae`. Avec le `TMPDIR` long imposé, Chromium s'arrête (« Socket path too long ») ; la
  sortie est gardée dans `e2e-vert-echec-tmpdir-long.txt`.

## Commandes exécutées et résultats exacts

Sauf mention, toutes les commandes tournent avec `TMPDIR=…/cf1a/tmp`. Les sorties sont dans `…/cf1a/`.

- **Base** : `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` rendent 0, 0 et 0 (`tete-*.txt`).
- **Rouge à la tête** : `npx vitest run tests/integration/connectors-rest.test.ts tests/integration/connectors-usage-guard.test.ts
  tests/unit-web/connectors-source-form.test.ts` donne 35 rouges et 29 verts sur 64 (`rouge-tete.txt`).
  - R-1 et R-2 sont refusés par la règle 1, sans aucune requête.
  - R-9 a donne 5 rouges.
- **Vert** : la même commande donne 64 verts sur 64 (`vert-1.txt`).
- **Essais nouveaux, dans leur état final** : `npx vitest run` sur les six fichiers, c'est-à-dire
  `tests/unit/connectors-{descriptor,paging,rate-limit}.test.ts`, `tests/integration/connectors-{rest,usage-guard}.test.ts` et
  `tests/unit-web/connectors-source-form.test.ts`. Résultat : 6 fichiers et 105 essais verts (`vert-final.txt`).
- **Rejeu des connecteurs** : `npx vitest run tests/integration/connectors-*.test.ts tests/unit/connectors-*.test.ts
  tests/unit-web/connectors-*.test.ts tests/integration/acces-fuites-*.test.ts` donne 40 fichiers et 481 essais verts
  (`rejeu-connecteurs.txt`).
- **`npm run check`** (`npm-run-check.txt`, 12 min) :
  - le contrôle de types passe ;
  - frontières : « conformes » ;
  - chevauchements : « aucun chevauchement trouvé » ;
  - Vitest : 503 fichiers verts, 5 rouges, 3 ignorés ; 5 456 essais verts, 8 rouges, 140 ignorés.
  - Les 8 rouges sont `documents-one` ×4, `documents-print-pdf-chromium`, `formats-pieces` (intégration et unitaire) et
    `formats-matrix`. Ils sont **identiques à la base** : les mêmes 5 fichiers, rejoués à `4cd5738a`, donnent 8 rouges et 66 verts
    (`echecs-env-a-la-base.txt`). Ce sont des échecs d'environnement : moteur ONE non préparé, Chromium absent.
- **Chevauchements après la mise à jour de la fiche** : `npm run lint:overlaps` rend 0, « aucun chevauchement trouvé »
  (`overlaps-final.txt`).
- **e2e** : `node scripts/build.mjs` rend 0. Ensuite, avec `TMPDIR=/tmp/cf1ae` et `ELECTRON_OVERRIDE_DIST_PATH=…/electron-dist`,
  `node scripts/run-e2e.mjs tests/e2e/connectors-sources.spec.ts tests/e2e/connectors.spec.ts
  tests/e2e/connectors-webdav.spec.ts tests/e2e/providers.spec.ts` donne 6 verts sur 6 (`e2e-vert.txt`).
- **Défauts injectés** : `python3 -I scripts/jouer.py scripts/defauts.py` donne 52 défauts, tous rouges sur leur cas
  (`defauts/jouer-2.log`, `defauts/resultats.jsonl`).
  - `--e2e` donne 2 défauts sur R-12, rouges (« Depuis un outil » rendu, trois libellés).
  - L'arbre est propre après chaque passage, et `dist/` a été reconstruit propre ensuite.
  - Le premier passage était invalide : il visait les fichiers sources au lieu des essais. Il est gardé sous
    `defauts/passage-1-invalide/` et non compté.

## Limites et décisions encore ouvertes

- **Relecture adverse de la construction** : à faire. §2.18 et §3.2 restent [P].
- **`npm run verify`** (suite e2e entière) : non joué.
- **Envoi du formulaire pour une source** : aucun essai ne l'atteint, faute d'entrée activable. C'est la limite [O] du point 11 ;
  l'e2e de CF1b la couvrira.
- **R-7 a**, sur un serveur « neuf » : une réutilisation de port par le système, dans le même fichier et en moins de 10 minutes,
  pourrait fausser le cas. C'est peu probable, et ce n'est pas traité.
- **Message de coupure** : une page coupée en cours de corps rend le texte d'avant, « Serveur … injoignable … Rien n'a été
  modifié. ». C'est vrai pour une lecture, mais le mot « injoignable » est imprécis.
- **Variante R-11 d « sans `vi.mock` »** : non rejouée. Ce n'est pas un défaut nommé.
- **Coordination** :
  - transfert de la zone de M à CF ;
  - élargissement aux aides REST (§5, point 52) ;
  - ligne de `STATUS.md` ;
  - intégration de la branche (non poussée).
