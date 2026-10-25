Verdict : approuvée

# Relecture 3 (adverse : sécurité, code, essais) — finitions de la reprise 2 de `cf-CF-Ta`, session CF (UC-39), 2026-10-25

Objets relus :
- `git -C …/scratchpad/wt-cfta diff bac3e17d..HEAD` : deux commits, `af83c68a` (code et essais) et `c739dbd2` (fiche). Trois fichiers,
  +191 / −25 :
  - `src/backend/modules/connectors/service.ts` (+7) ;
  - `tests/integration/connectors-valeurs-recues.test.ts` (+100 / −1) ;
  - la fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md`.
- `…/scratchpad/cfta/reprise-2.md` et `…/scratchpad/cfta/relecture-2.md` (quatre mineurs à reprendre) ;
- la table « ordre de passage » du registre, à la tête du dépôt principal (`6878e434`, `claude/chantier-cf-connecteurs`).

Cette relecture n'a modifié ni l'arbre `wt-cfta` (`git status` vide, tête `c739dbd2` avant et après) ni le dépôt principal (`git status`
vide ; `node_modules/.vite` du 2026-10-20 12:28:16 et `.vite-temp` du 2026-10-24 22:32:56, inchangés). Tout a été joué dans une copie
de sonde `…/scratchpad/cfta/sonde-f2` :
- `git archive HEAD` de `wt-cfta`, puis un dépôt git local à la copie, pour restaurer `src` après chaque défaut ;
- `node_modules` en dossier de 295 liens vers les paquets du dépôt principal, sans `.vite` ni `.vite-temp` ;
- `TMPDIR=…/scratchpad/cfta/tmp`.

La copie est retirée. Résultats sous `…/scratchpad/cfta/r3/`, sondes sous `…/scratchpad/cfta/r3/sondes/`, outils sous
`…/scratchpad/cfta/r3/outils/`. Je n'ai utilisé ni `pkill` ni `kill`.

## Verdict : approuvée

Aucun bloquant, aucun majeur, aucun essai incapable d'échouer.

Les quatre mineurs de la relecture 2 sont traités, et chaque essai ajouté échoue avec son défaut :
1. **Genre source ↔ fichier.** `update` refuse ce changement d'une connexion synchronisée, dans les deux sens. `update` est le seul chemin
   de l'API qui écrit le genre. Les changements légitimes restent acceptés (sondes F-1 a à F-1 c, F-4).
2. **Trace d'une source.** `state` et les valeurs d'un conflit sont essayés (T-1 e, T-1 d).
3. **Identifiant de clé.** Il est essayé (T-4 f).
4. **W-3 c.** Il a un défaut nommé (D-W3e).

Les défauts rejoués sont tous rouges sur les cas attendus : I2-S1, I2-S2, I2-S3, I2-6, le défaut de R2-a et sept variantes. Je n'ai trouvé
ni régression ni défaut de sécurité nouveau.

Compte : **bloquants 0, majeurs 0, mineurs 1 (documentation), essais incapables d'échouer 0**, plus six informations, qui ne comptent pas.

---

## Défaut

### 1. Mineur (documentation, traçabilité) — répartition des cas fausse dans la fiche et dans le compte rendu

Le total est juste : 44 cas. La répartition ne l'est pas [V] (`r3/sain.txt`, comptée par fichier) :

| | Écrit | Constaté |
|---|---|---|
| `tests/integration/connectors-valeurs-recues.test.ts` (T) | 31 | **30** |
| `tests/unit/connectors-empreintes.test.ts` (U) | 5 | 5 |
| `tests/unit-web/connectors-valeurs-recues.test.ts` (W) | 8 | **9** |

Les neuf cas W sont W-1, W-1 b, W-2, W-3, W-3 b et les quatre W-3 c. L'erreur date de la reprise 1 : W-1 b, ajouté à `unit-web`, y est
compté en T. La fiche porte « 38 cas (T 25, U 5, W 8) » (l. 4774) au lieu de T 24 et W 9. Les mêmes chiffres sont dans la relecture 2.

Lignes à corriger :
- la fiche, l. 4792 : « 44 cas (T 31, U 5, W 8) » ;
- `reprise-2.md` (tableau des vérifications) ;
- la fiche, l. 4774 (même erreur, reprise 1).

**Reprise proposée [P]** : corriger les chiffres à l'intégration, ou dans la prochaine finition de la fiche. Cela n'a aucun effet sur le
code ni sur les essais.

---

## Informations (sans effet sur le verdict)

- **I-1 — les deux branches de la condition de la règle du genre ne sont pas distinguées par un essai.** La condition est « une
  synchronisation appliquée **ou** un lien ». Avec la seule moitié « appliquée » (V-7e) ou la seule moitié « lien » (V-7f), les 51 cas
  restent verts. C'est aussi le cas de la variante plus stricte « tout changement de genre » (V-7g).

  Ces variantes sont équivalentes dans les états qu'on peut atteindre [lecture] :
  - un lien ne s'écrit que dans la transaction d'une application (`service.ts:1766` et `:1897`) ;
  - une application sans lien ne laisse aucune base à comparer ;
  - V-7g ne refuse de plus que des passages entre deux genres de source (aucun n'est activable), ou entre deux genres de fichier, que
    `validate` juge déjà.

  La règle de l'agenda (l. 1020-1021) a la même forme. Ce n'est pas un défaut.
- **I-2 — aucun contournement trouvé** [V, sondes F-2 a et F-2 b]. Une source synchronisée qui reçoit un `remote` WebDAV seul (sans
  tableur), ou le genre `caldav`, est refusée, et son genre reste `rest`. Ces deux sondes restent vertes sans la règle (R2-a) : d'autres
  contrôles les refusent déjà.

  Le genre n'est écrit que par `create` (`INSERT`, l. 964) et `update` (`UPDATE`, l. 1059) : relevé avec `grep` dans `src`. Les tables des
  connecteurs sont propres au poste et recopiées telles quelles (`realign.ts`, `recovery-fields.ts:68`). L'écran garde le genre rangé
  (`ConnectionForm.tsx:71` et `:193`), et le formulaire de modification ne propose pas l'emplacement. `SyncPanel.tsx:387` ne touche que le
  tableur ou l'agenda.
- **I-3 — clé orpheline (sonde F-4).** Une source analysée (clé tirée) puis jamais synchronisée peut devenir fichier : c'est voulu,
  comme T-7 c. Sa clé `connectors/<id>.link-key` reste alors au coffre jusqu'au retrait, qui l'efface sans condition (`service.ts:1121`).
  Le fichier garde ses bases en clair, et `hmac1:` y reste une valeur (F-4 vert). Ce n'est pas une fuite : la clé est tirée au hasard et
  ne quitte pas le coffre. Même nature que l'I-5 de la relecture 2.
- **I-4 — petites inexactitudes du texte.**
  - Point 4 de la fiche (l. 4655) : « juste après la règle de l'agenda (l. 1017-1023) ». La règle vient en fait après celles de
    l'agenda, des correspondances de valeurs et du type d'objet (l. 1033), et avant la règle d'usage.
  - `reprise-2.md` : « T-7 et T-7 b gardent chacun deux défauts » est contredit par la même phrase (« T-7 a D-T7 »). Un défaut nommé
    suffit au critère (4).
- **I-5 — e2e non rejoués par cette relecture.** Avec le `TMPDIR` imposé (`…/scratchpad/cfta/tmp`), Electron ne démarre pas :
  `FATAL … process_singleton_posix.cc:335 Socket path too long`, 9 sur 9 en échec au lancement (`r3/e2e-essai-tmpdir.txt`). C'est une
  contrainte du poste, pas un défaut.

  Je n'ai pas relancé sous `/tmp`, pour respecter la consigne. Le build de la copie passe (`r3/build.txt`, code 0).

  Le rejeu de la reprise 2 (9 sur 9, `reprise2/e2e.txt`) reste le seul [V] de l'auteur. Le risque est faible :
  - les finitions ne changent aucun fichier d'écran ;
  - la règle ne vise que le transport `webdav` ;
  - le seul e2e qui modifie une connexion synchronisée (`connectors.spec.ts:291`) porte sur un tableur local, que la règle ne touche
    pas (`previousRemote` et `remote` nuls ; sonde F-1 c).
- **I-6 — processus étranger.** Pendant cette relecture, un autre processus faisait tourner la suite complète :
  - commande `vitest run --maxWorkers=3` dans `/dev/shm/cfta-suite`, clone de `wt-cfta` ;
  - sortie dans `…/scratchpad/cfta/suite-complete.txt`.

  Je ne l'ai pas lancé et je n'y ai pas touché. Il a pu ralentir mes passages, sans effet sur leurs résultats, qui sont tous déterministes
  et rejoués « sain » d'abord.

---

## Les quatre mineurs de la relecture 2 [V]

| Mineur | Reprise | Constat |
|---|---|---|
| 1. genre changé par `connectors.update` | règle dans `update` (l. 1038-1044), dans les deux sens, si une synchronisation est appliquée ou si un lien existe ; refus `VALIDATION` dans la transaction ; essais T-7, T-7 b, T-7 c | **traité.** Sans la règle (état exact de `bac3e17d`, défaut R2-a) : T-7 et T-7 b rouges. Changements légitimes acceptés : nom seul, forme rangée renvoyée telle quelle comme le fait le formulaire, autre fichier WebDAV, autre fichier local, source jamais synchronisée (F-1 a, F-1 b, F-1 c, T-7 c, F-4). Refus sans effet de bord : révision, Journal (`events`) et clé inchangés (F-3) |
| 2. `state` et valeurs d'un conflit retirés de la trace sans essai | T-1 e (statut `opened` → `closed`, transition vérifiée d'abord à l'analyse), T-1 d (conflit tranché « source ») | **traité.** I2-S1 rend T-1 e rouge (« expected [ { from: 'À faire', … } ] to deeply equal [ null ] »). I2-S3 rend T-1 d rouge (`{ local: true, distant: true }`). Variantes rouges aussi : `state` partiel, `result` seul, `project` seul |
| 3. identifiant de clé | T-4 f : `kid` = `HMAC-SHA-256(clé, « project-os/link-key-id »)` tronqué à 8 ; aucune base ne contient le début de la clé | **traité.** I2-S2 (`key.slice(0, 8)`) et la variante `key.slice(8, 16)` rendent T-4 f rouge |
| 4. W-3 c (tableur local) sans défaut nommé | D-W3e (= I2-6) nommé dans le tableau des essais | **traité.** I2-6 est rouge sur les trois W-3 c « fichier », et eux seuls (l'agenda entrant a déjà deux choix). La variante V-6b (« Prendre la valeur du fichier » retiré) est rouge sur les mêmes trois cas |

## Défauts joués [V] (`r3/defauts-brut.txt`, outils `r3/outils/injecter.py` et `r3/outils/jouer.sh`)

**Méthode.** Les défauts sont écrits de nouveau par cette relecture (motifs propres, une occurrence exigée) et injectés dans la copie
seulement. Chacun lance `npx vitest run --reporter=verbose` sur les trois fichiers d'essais de la tranche et sur la sonde
`sonde-f2-cfta.test.ts` (51 cas). Après chacun, `git checkout -- src`, puis `git diff --quiet -- src`.

Résultat : aucune « RESTAURATION MANQUÉE », aucune « injection impossible ». Sain : **51 sur 51**, soit les 44 cas de la tranche et les
7 sondes.

| Défaut | Contenu | Cas rouges |
|---|---|---|
| **R2-a** | `service.ts` remis à `bac3e17d` (règle du genre absente) | **T-7, T-7 b** (+ sonde F-3) |
| **I2-S1** | trace : `state: r.state` | **T-1 e** |
| **I2-S2** | `linkKeyId = (key) => key.slice(0, 8)` | **T-4 f** |
| **I2-S3** | trace : `project`, `file`, `result` gardés pour un conflit | **T-1 d** |
| **I2-6** | options d'un conflit : `['file', 'ignore']` pour tous | **W-3 c (tableur local, tableur WebDAV, agenda CalDAV)** |
| V-S1b | trace : `state` gardé sans ses étapes | T-1 e |
| V-S2b | `kid` = `key.slice(8, 16)` | T-4 f |
| V-S3b | trace : `result` seul gardé pour un conflit | T-1 d (`distant: true`) |
| V-S3c | trace : `project` seul gardé pour un conflit | T-1 d (`local: true`) |
| V-7b | règle sans condition (genre figé même sans synchronisation) | T-7 c (+ sonde F-4) |
| V-7c | règle dans le sens source → fichier seulement | T-7 b |
| V-7d | règle dans le sens fichier → source seulement | T-7 (+ sonde F-3) |
| V-7e / V-7f / V-7g | condition réduite à « appliquée », ou à « lien » ; tout changement de genre | aucun : équivalents dans les états atteignables (I-1) |
| V-6b | « Prendre la valeur du fichier » retiré des choix d'un fichier | W-3 c ×3 (les mêmes) |

**Chaque essai ajouté par la reprise 2 est rouge avec au moins un défaut, et sur ses seuls cas** :

| Essai | Défauts |
|---|---|
| T-1 d | I2-S3, V-S3b, V-S3c |
| T-1 e | I2-S1, V-S1b |
| T-4 f | I2-S2, V-S2b |
| T-7 | R2-a, V-7d |
| T-7 b | R2-a, V-7c |
| T-7 c | V-7b |
| W-3 c (tableur local) | I2-6, V-6b |

Je n'ai pas rejoué les 42 défauts nommés de l'auteur. Ceux de la reprise 2 ont le contenu de mes rejeux (D-T1g = I2-S3, D-T1h = I2-S1,
D-T4i = I2-S2, D-W3e = I2-6, D-T7 ≈ R2-a, D-T7b ≈ V-7b), et leurs résultats concordent avec `reprise2/defauts-tableau.md`.

## Sondes de cette relecture (`r3/sondes/sonde-f2-cfta.test.ts`, vertes sur le code de la tranche)

| Sonde | Contenu | Rouge avec |
|---|---|---|
| F-1 a | source synchronisée : nom seul, puis forme rangée renvoyée (`remote`, `spreadsheet`) → acceptés ; changement distant suivant → `update`, sans problème | — (garde contre une règle trop large) |
| F-1 b | fichier WebDAV synchronisé → autre fichier WebDAV → accepté ; analyse `unchanged` | — |
| F-1 c | tableur local synchronisé → autre fichier local → accepté | — |
| F-2 a | source synchronisée → `remote` WebDAV seul → refusé, genre `rest` | — (refusé aussi sans la règle) |
| F-2 b | source synchronisée → genre `caldav` → refusé, genre `rest` | — (idem) |
| F-3 | refus du genre : révision, nombre d'événements du Journal et clé de comparaison inchangés | R2-a, V-7d |
| F-4 | source analysée (clé tirée), jamais synchronisée → fichier WebDAV accepté ; base en clair, `hmac1:note de réunion` comparé comme une valeur, analyse suivante `unchanged` | V-7b |

## Vérifications exécutées [V] (copie de sonde, 2026-10-25)

| Commande | Résultat | Fichier |
|---|---|---|
| `npm run typecheck` | code 0 | `r3/controles.txt` |
| `npm run lint:boundaries` | code 0, « Frontières d'architecture : conformes. » | `r3/controles.txt` |
| `npm run lint:overlaps` | code 0, « aucun chevauchement trouvé » ; 225 signes, **identiques** à ceux de la relecture 2 (comparaison ligne à ligne) | `r3/controles.txt` |
| essais `connectors*`, `acces-fuites*`, `vault*`, `*secret*`, `appvault`, `audit-identity-vault`, `recovery-fields*` de `tests/{unit,integration,unit-web}` (liste `r3/essais-liste.txt`, identique à `r2/voisins-liste.txt`) | **61 fichiers, 813 verts**, code 0 | `r3/voisins.txt` |
| essais de la tranche et sondes, sains | **51 sur 51** (T 30, U 5, W 9, sondes 7) | `r3/sain.txt` |
| 17 passages de défauts (sain compris) | ci-dessus | `r3/defauts-brut.txt` |
| `node scripts/build.mjs` | code 0 | `r3/build.txt` |
| `node scripts/run-e2e.mjs` des sept spécifications des connecteurs, sous le `TMPDIR` imposé | non concluant : chemin du socket trop long (I-5) | `r3/e2e-essai-tmpdir.txt` |

Non rejoués : e2e (I-5), suite complète, Windows, trousseau réel du système.

## Fichiers et attribution [V]

- `git diff --stat b7d2645b..HEAD` : douze fichiers, tous de CF-Ta, comme à la relecture 2. La reprise 2 n'en ajoute aucun.
- Sortie **vide** de `git diff --stat b7d2645b..HEAD` sur les chemins suivants : `docs/CONTRACTS.md`, `docs/STATUS.md`,
  `docs/chantiers/**`, `docs/DECISIONS.md`, `*migrations*`, `src/core/access/catalog.ts`, `tests/unit/access.test.ts`,
  `src/backend/modules/sync/**`, `package.json` et `tests/helpers/**`.
- Table « ordre de passage » du registre (l. 581 et suivantes, à `6878e434`) : aucun fichier de la tranche n'y figure.
  - Les `service.ts` cités sont ceux de `providers` et d'`access`.
  - `labels.ts` est celui du Studio.
  - Les deux essais de la zone CF cités (`connectors-portees`, `connectors-station`) ne sont pas touchés.
- Contrat `src/core/contracts/api/connectors.ts` : non changé par la reprise 2. Le refus nouveau de `update` est écrit dans la ligne
  proposée du journal des contrats et dans le « Changement visible ».
- Commits titrés `cf-CF-Ta : …` ; la branche `cfta-build` n'a pas d'amont : rien n'est poussé.

## Code relu [V, lecture]

- **Règle** (`service.ts:1038-1044`) :
  - placée dans la transaction de `update`, après `requireRev`, le contrôle du retrait, `assertWritable` et les règles de l'agenda et du
    type ; avant la règle d'usage et l'`UPDATE` : un refus n'écrit rien ;
  - `isSourceKind` couvre `SOURCE_REMOTE_KINDS` (`rest`, `carddav`, `git`, `ldap`, `feed`) ;
  - pour un tableur local, `remoteOf` rend `null` des deux côtés : la règle ne s'applique pas ;
  - le message ne cite aucune valeur.
- **Essais** :
  - T-7 vérifie le refus, le genre resté `rest`, l'état inchangé (bases et nombre de traces) et l'analyse suivante (`unchanged`, sans
    problème) ;
  - T-7 b vérifie qu'aucune clé n'est créée ;
  - T-1 d lit la ligne `connector_syncs` entière ;
  - T-1 e vérifie d'abord la transition à l'analyse : la relecture 2 avait montré qu'un essai sans transition passait à vide ;
  - T-4 f calcule le `kid` attendu de la clé lue au coffre.

## Points que je n'ai pas vérifiés [O]

- e2e des connecteurs sur le code des finitions (I-5).
- Limites (i) à (viii) de la fiche : inchangées, lues seulement.
- Suite complète, Windows, trousseau réel.

## Pour la suite (non bloquant)

1. Corriger la répartition des cas (défaut 1) et, au besoin, les deux inexactitudes de l'I-4.
2. À l'intégration (coordination) : fusion depuis la base commune `b7d2645b`, jamais la différence à deux points avec la branche CF
   (I-1 de la relecture 2) ; journal des contrats et ligne STATUS UC-39, comme proposés dans l'entrée `cf-CF-Ta` ; DT-4.
3. e2e des connecteurs rejoués sur le produit assemblé. Rien n'est « terminé » avant l'intégration.

## Nettoyage [V]

- Copie de sonde `…/scratchpad/cfta/sonde-f2` retirée ; son `node_modules` local (liens, `.vite` et `.vite-temp` de la copie) est
  retiré avec elle.
- Aucun dossier `pos-e2e-run-*` laissé sous `…/scratchpad/cfta/tmp` ; aucun processus de la sonde en cours.
- `wt-cfta` : `git status` vide, tête `c739dbd2`.
- Dépôt principal : `git status` vide ; `node_modules/.vite` et `.vite-temp` inchangés ; 293 entrées visibles dans `node_modules`.
