# Relecture 1 (adverse : sécurité, code, essais, contrats) — construction `cf-CF-Ta`, session CF (UC-39), 2026-10-25

Objets relus :
- `git -C …/scratchpad/wt-cfta diff claude/chantier-cf-connecteurs..HEAD` (`b7d2645b..6879064f`, trois commits `cf-CF-Ta : …`, douze
  fichiers, +954 / −74) ;
- `…/scratchpad/cfta/construction.md` et `…/scratchpad/cfta/defauts-injectes.md` ;
- la fiche : détail de construction de CF-Ta, §2.20, ligne CF-Ta du §3.5, entrée `cf-CF-Ta` de « Livraisons à intégrer », dernière
  annexe (relecture 3 de la vague 3 : deux mineurs à reprendre).

Cette relecture ne modifie ni l'arbre `wt-cfta` (`git status` vide, tête `6879064f` avant et après) ni le dépôt principal (`git status`
vide, `node_modules/.vite` et `.vite-temp` du dépôt principal inchangés : dates du 2026-10-20 et du 2026-10-24 22 h 32, avant et après).
Tout a été joué dans une copie de sonde `…/scratchpad/cfta/sonde-r1` (`git archive HEAD` de `wt-cfta`, `node_modules` en dossier de
295 liens vers les paquets du dépôt principal, sans `.vite` ni `.vite-temp`), retirée ensuite. Résultats sous `…/scratchpad/cfta/r1/`.

**Verdict : refusée**

Un défaut majeur : un état du coffre que la fiche ne traite pas — **clé de comparaison présente, mais qui n'est pas celle des liens** —
mène à la comparaison silencieuse que D-CF-12 et le §2.20 interdisent (« tout a changé », vu en conflits, sans refus ni sortie). Il
s'atteint par des opérations ordinaires du coffre du produit (création du coffre applicatif, migration guidée, retrait de la
déclaration), essayées ici avec le `VaultManager` réel.

Le reste tient : aucune valeur reçue d'une source n'est restée en clair dans la trace ni dans la base des liens, sur les chemins relus et
essayés ; la clé n'est ni exposée ni commune ; les genres hors portée (tableur local, WebDAV, ICS, CalDAV, valeur `hmac1:…` comprise)
gardent le comportement de la tête ; aucun fichier hors attribution ; les deux mineurs de la relecture 3 sont repris ; les 14 défauts
nommés rejoués sont rouges chacun sur exactement ses cas. Six mineurs, dont quatre trous d'essais : des défauts plausibles, dont trois
touchent la sécurité, qu'aucun des 32 cas ne voit.

Compte : **bloquants 0, majeurs 1, mineurs 6, essais incapables d'échouer 0** (plus sept informations, qui ne comptent pas).

---

## Défauts

### 1. Majeur (motif du refus) — clé présente mais qui n'est pas celle des liens : comparaison silencieuse, aucun refus, aucune sortie

**Faits du code [V, lecture].**
- `linkFingerprint` (`service.ts:423-453`) ne juge que la **présence** de la clé (`secrets.get`, l. 433). Si une clé est là, elle est
  employée telle quelle (l. 451-452).
- Une base en empreinte (`hmac1:` + 43 caractères) ne dit pas sous quelle clé elle a été calculée. Rien ne permet donc de voir qu'elle
  vient d'une autre clé.
- Le planificateur compare alors `fingerprint(champ, valeur)` à la base (`spreadsheet.ts`, `changedSince`). Avec une autre clé, les
  deux côtés sont « changés » sur **chaque champ où Project OS et la source diffèrent** : conflit. Les champs égaux sont rebasés en
  silence sous la nouvelle clé.

C'est exactement ce que le §2.20 écarte : « comparer une valeur à une empreinte donnerait toujours « différent » : tout champ relié serait
vu changé des deux côtés, donc en conflit » ; « **Jamais** une comparaison silencieuse qui verrait « tout a changé » ». Le tableau
« Changement visible » et le point (4) du §2.20 énumèrent cinq états du coffre ; celui-ci n'y est pas. Le « Terminé » (« chaque état du
coffre … essayé ») est donc rempli sur une liste incomplète.

**Chemins qui y mènent, avec le coffre du produit.**

(a) Migration guidée [V, sonde R-a] :
1. une source est analysée sous le trousseau du poste (`secrets.json`) sans être appliquée : la clé A est tirée (règle d) ;
2. l'utilisateur crée le coffre applicatif (`vault.create`, CH-87). Le coffre actif est vide ;
3. il applique la synchronisation : la clé B est tirée dans le coffre applicatif, et les liens sont faits sous B ;
4. il accepte l'invitation du panneau du coffre à migrer `secrets.json` (`vault.migrateSecrets`). La copie fait `set` pour chaque entrée
   (`vault.ts:947`, écriture `payload.secrets[key] = value`, l. 384) : **A remplace B**, et B est perdue.

(b) Retrait de la déclaration [V, sonde R-b] : mêmes étapes 1 à 3, puis `vault.forget`. Le trousseau redevient actif ; il garde A.

(c) Deux copies locales d'un même espace [lecture, non essayé] : le produit connaît ce cas (`vault.ts:495`, « une autre copie locale
de l'espace portant les mêmes identifiants »). Les deux copies partagent `connectors/<id>.link-key` :
- le retrait de la connexion dans une copie efface la clé de l'autre (refus `linkKeyMissing`, impasse jusqu'à CF-Tb) ;
- une analyse dans une copie encore sans lien tire alors une clé nouvelle, sous laquelle l'autre copie compare ses liens : cas (a).

**Sonde [V]** (`…/cfta/r1/sondes/sonde-r1-coffre.test.ts`, résultat `…/cfta/r1/sonde-coffre.txt`). Montage :
- `VaultManager` réel ; trousseau = `FileSecretStore` d'essai ; branché par l'option `secrets` de `useGuardEnvironment`, comme dans
  `main.ts` ;
- source REST générique, `auth: 'none'` ;
- changement **distant seul** (titre renommé dans l'outil), puis analyse.

| Cas | Observé | Attendu (D-CF-12, §2.20) |
|---|---|---|
| R-0 témoin (étapes 2 à 4 sans l'analyse préalable 1) | `{"refused":false,"statuses":["update"],"directions":["to_project"]}` | idem — vert |
| R-a (migration guidée) | `{"refused":false,"statuses":["conflict"],"directions":["conflict"]}` | refus « clé », ou `to_project` — **rouge** |
| R-b (retrait de la déclaration) | `{"refused":false,"statuses":["conflict"],"directions":["conflict"]}` | idem — **rouge** |

**Effets.** Un conflit est inventé pour un changement que la source seule a fait, sans un mot sur sa cause. Comme aucun refus n'a lieu,
la sortie prévue (CF-Tb, « Réinitialiser la comparaison ») n'est jamais proposée. L'utilisateur croit que les deux côtés ont changé.

Ce n'est pas un bloquant :
- aucune source n'est activable ;
- rien n'est écrit sans un choix, car les conflits non tranchés ne s'appliquent pas.

C'est un majeur : c'est la règle même de la tranche (« chaque état du coffre a son issue, jamais une comparaison silencieuse »), sur des
opérations ordinaires du coffre, dans une tranche de sécurité, et sans aucun essai.

**Reprise attendue.**
1. Marquer chaque base en empreinte de l'identifiant de sa clé. Deux formes possibles :
   - `hmac1:<kid>:<mac>`, où `kid` = les huit premiers caractères base64url de `HMAC(clé, « project-os/link-key-id »)` : rien de la
     valeur, et le préfixe `hmac1:` lu par la garde du planificateur ne change pas ;
   - ou une entrée réservée de la base, recopiée par `fromItem`.
2. Dans `linkFingerprint`, une clé présente dont l'identifiant n'est pas celui des bases en empreinte est **refusée** comme une clé
   absente : `linkKeyMissing` (et par exemple `linkKeyMismatch`), avec la sortie CF-Tb.
3. Ajouter deux essais avec le `VaultManager` réel : T-5 e (migration guidée, R-a) et T-5 f (retrait de la déclaration, R-b).
4. Nommer le défaut « identifiant de clé non vérifié ».
5. Ajouter une ligne au tableau « Changement visible » et au point (4) du §2.20.

Variante partielle [P] : tirer la clé à la première **application** plutôt qu'à l'analyse.
- Elle ferme (a) et (b) : sans analyse qui tire une clé, rien n'est écrasé ; après `forget`, la clé est absente et les liens sont en
  empreinte, donc il y a refus.
- Elle ne ferme pas (c).
- Elle touche l'empreinte d'application.

### 2. Mineur (essai manquant, sécurité) — la trace d'une **mise à jour** d'une source n'est essayée par aucun cas

Pour une ligne reliée, la valeur côté Project OS (`ConnectorFieldChange.project`) est la valeur **reçue à la synchronisation
précédente**. `withheldRows` la vide (`service.ts:472`), mais aucun cas ne regarde la trace d'une mise à jour :
- T-1 n'a qu'une création, une ligne ignorée et une erreur, où `project` vaut `''` ;
- T-2 fait bien une mise à jour, mais ne lit que la base.

Défaut inventé **I-S3** (`project: c.project` gardé dans la trace) : **les 32 cas restent verts** (`…/cfta/r1/defauts-tableau.md`).

Essai proposé, R-d (vert sur le code, rouge avec I-S3) : une source synchronisée (`Ancien …-P`), puis renommée (`Nouveau …-Q`) ; la ligne
`connector_syncs` de la seconde application ne contient ni l'une ni l'autre.

### 3. Mineur (essai manquant, sécurité) — le tirage **au hasard** de la clé n'est essayé par aucun cas

Défaut inventé **I-S1** : la clé est `SHA-256(identifiant de la connexion)` au lieu de `randomBytes(32)`. L'identifiant est dans l'espace :
- la base devient calculable hors du coffre ;
- un champ à peu de valeurs (statut, option) s'y retrouve par essais.

Les **32 cas restent verts** : T-4 b ne voit que deux connexions distinctes, et T-5 compare la clé à elle-même.

Essai proposé, R-c : clé retirée avec les liens, puis tirée de nouveau ; elle doit avoir 43 caractères et être différente. R-c est vert
sur le code, rouge avec I-S1 (et avec D-T4d).

### 4. Mineur (essai manquant) — la cible dans le texte comparé n'est essayée par aucun cas

`comparisonText` met la cible avant la valeur pour qu'une même valeur n'ait pas la même empreinte dans deux champs (`values.ts:46-54`).
Les cas U calculent leur empreinte attendue avec cette même fonction, et ne voient donc rien d'un changement de sa forme ; seul U-2 garde
l'équivalence avec `sameValue`.

Défaut inventé **I-S4** (cible retirée du texte) : **32 verts**. La fuite qui en résulte est faible : l'égalité de deux champs se lit
dans la base.

Essai proposé, R-e : titre `a_faire` et statut `opened → a_faire` ; `base.title ≠ base.state`. R-e est vert sur le code, rouge avec I-S4.

### 5. Mineur (essais manquants, écran et trace d'échec) — « choix : source » de l'historique, et `valuesWithheld` de la trace d'échec

- Défaut **I-5** : `SyncDetailRows` dit toujours « choix : fichier » (`SyncHistory.tsx:97`). Résultat : **32 verts**, car W-1 n'a qu'un
  changement `to_project`. Or le point 6 de la fiche promet « choix : source ».
  Essai proposé, W-1 b (`…/cfta/r1/sondes/sonde-r1-historique.test.ts`), vert sur le code et rouge avec I-5.
- Défaut **I-6** : la trace d'échec d'une source perd `valuesWithheld` (`service.ts:1939`). Résultat : **32 verts**, car T-1 b ne lit pas
  `getSync`. Effet : l'historique montre l'échec comme une trace ordinaire, avec des valeurs vides, sans la phrase et avec « fichier ». Ce
  n'est pas une fuite : les lignes restent retenues.
  Reprise : une ligne dans T-1 b (`expect((await g.app.call('connectors.getSync', { id: rows[0].id })).valuesWithheld).toBe(true)`), et le
  défaut nommé.

### 6. Mineur (limite non écrite, valeurs reçues en clair) — correspondances de valeurs d'une source : configuration et Journal

Pour une source, l'analyse rend `valueChoices`, et l'éditeur des correspondances (`SyncPanel.tsx:371-400`) range le libellé **reçu**
(`v.raw`, l. 382) dans la configuration de la connexion (`connectors.update`). Il est donc gardé en clair à deux endroits :
- dans `connector_connections.config` ;
- dans le Journal, avec la configuration entière (`data: { …, config: cfg }`, `service.ts:1058`).

C'est hors de la lettre de D-CF-12 (trace des synchronisations, base des liens), et l'utilisateur le fait sciemment. Mais ce n'est écrit
ni en limite ni au « Hors de la question » du §2.20. La consigne de cette relecture cite pourtant les journaux.

L'écran y dit aussi « Libellés lus dans le fichier » (l. 400), phrase que la limite (iv) ne nomme pas.

Reprise : une limite (vi), ou une exclusion écrite (statuts, phases et options seulement, par choix de l'utilisateur), et la phrase
ajoutée à (iv).

### 7. Mineur (contrat changé sans le dire en entier) — sens de `ConnectorFieldChange.base` et contenu d'une trace retenue

- Le contrat dit « dernier état synchronisé (`null` = aucun) » (`contracts/api/connectors.ts:405`). Pour une source, l'**analyse** rend
  désormais `base: null` même après une synchronisation, avec le sens « non conservé ». Ni ce commentaire ni la ligne proposée du journal
  des contrats ne le disent : ils ne parlent que de la trace.
- Le commentaire de `valuesWithheld` (l. 551-556) et la ligne proposée omettent trois retraits de la trace d'une source :
  - `state: null` (dernier état du flux de travail) ;
  - les avertissements retirés ;
  - la note d'un changement `error` remplacée.

Reprise : une phrase au commentaire de `base`, et la ligne du journal complétée. Le changement reste additif.

---

## Informations (sans effet sur le verdict)

- **I1 — limite (ii)** : `file_before` et `file_after` d'une source sont une SHA-256 sans clé de la forme canonique ; le Journal les
  reprend (`fileBefore`, `fileAfter`). La clé de la connexion est déjà en main à ce moment : une `HMAC` coûterait une ligne. Suggestion,
  non exigée, car la limite est écrite.
- **I2 — W-3 c (tableur local)** : c'est le seul des 32 cas qu'aucun défaut nommé ne rend rouge sur le code. À la tête, il est rouge
  seulement par l'export manquant. Il peut échouer : par exemple, `peer === 'file' ? ['file', 'ignore'] : …` le rend rouge. Il n'est donc
  pas compté.
- **I3 — deux états du coffre non écrits, sans comparaison silencieuse** [lecture] : un fichier de coffre déclaré introuvable
  (`NOT_FOUND`) et un fichier qui n'est pas un coffre (`VALIDATION`) remontent tels quels (`service.ts:432-442`). Ils ne sont ni dans le
  tableau ni essayés.
- **I4 — retrait avec un coffre verrouillé** : les deux effacements sont dans le même `try` (`service.ts:1094-1099`). Si le coffre est
  verrouillé, la clé de comparaison reste orpheline au coffre. La connexion étant retirée, la clé ne sert plus ; c'est la même chose que
  pour le jeton à la tête.
- **I5 — historique** : `SyncHistory.tsx:94` affiche `« Identifiant distant « 2 » »`, avec des guillemets doublés. Cosmétique.
- **I6 — limite (i) relue en partie** [lecture] : aucun des messages suivants n'interpole une valeur reçue :
  - `items.create` et `items.update` : `Issue[]`, faits de libellés (`core/items.ts:133-350`, `domain/fields.ts:60-114`) ;
  - règles : message de la méthode ;
  - transitions : raisons ;
  - refus d'accès (`access/service.ts:781-818`).

  Le `where` d'`applySheet` vaut « Ligne N » pour une source (T-1 b le garde). L'appel `console.error` du répartiteur ne porte que les
  `INTERNAL` (`dispatcher.ts:291`), c'est-à-dire la même cause. Cette relecture n'est pas exhaustive.
- **I7 — copies d'équipe** : les tables des connecteurs sont propres au poste et ne sont jamais répliquées (`recovery-fields.ts:68`).
  Seuls les objets voyagent, et leurs valeurs sont hors de la question (§2.20). Les sauvegardes portent l'espace (trace retenue, base en
  empreinte), jamais le coffre.

---

## Défauts joués [V] (`…/cfta/r1/defauts-brut.txt`, tableau `…/cfta/r1/defauts-tableau.md`)

Méthode, dans la sonde seulement :
- injection par les outils de la construction (`…/cfta/outils/defauts.py`) ou par ceux de la relecture (`…/cfta/r1/outils/inventes.py`) ;
- `npx vitest run` des trois fichiers d'essais de la tranche, puis des essais proposés (`-t 'R-c|R-d|R-e|W-1 b'`) ;
- restauration par `git checkout -- src` dans le dépôt de la sonde, puis contrôle `git diff --quiet -- src`.

Résultat : aucune restauration manquée, aucune injection impossible. Code sain : 32 sur 32 et 4 sur 4 proposés (`defauts-sain.txt`).

**Défauts nommés rejoués (14)** : chacun est rouge sur exactement les cas que la construction attend.

| Défaut | Cas rouges constatés | Verdict |
|---|---|---|
| D-T1b-titre | T-1, T-1 b | exact |
| D-T1c | T-1 b | exact |
| D-T1d | T-1 | exact |
| D-T2a | T-2, T-3, T-4, T-4 b, T-5 (bearer), T-5 (none) | exact |
| D-T3a | T-3, T-5 ×2, U-1 a, U-1 b, U-2 | exact |
| D-T4d | T-4, T-4 b, T-4 c | exact |
| D-T4g | T-4 d | exact |
| D-T5 | T-5 ×2, T-5 c, T-5 d | exact |
| D-T5b | T-5 b1, T-5 b2 | exact |
| D-T5e | T-5 d | exact |
| D-U3b | T-6 c ×3, U-3 b | exact |
| D-T6b | T-6 b, T-6 c ×3 | exact |
| D-W3b | W-3 b | exact |
| D-W3d | W-3 c (tableur WebDAV), W-3 c (agenda CalDAV) | exact |

**Défauts inventés (6, dont quatre de sécurité)** :

| Défaut | Contenu | Cas de la tranche rouges | Essai proposé rouge |
|---|---|---|---|
| I-S1 (sécurité) | clé = SHA-256 de l'identifiant de la connexion | **aucun (32 verts)** | R-c |
| I-S2 (sécurité) | empreinte sans clé (SHA-256 du texte comparé) | T-4 b | — |
| I-S3 (sécurité) | trace d'une source qui garde `project` | **aucun (32 verts)** | R-d |
| I-S4 (sécurité) | texte comparé sans la cible | **aucun (32 verts)** | R-e |
| I-5 | historique « choix : fichier » pour une source | **aucun (32 verts)** | W-1 b |
| I-6 | trace d'échec sans `valuesWithheld` | **aucun (32 verts)** | — (ligne à ajouter à T-1 b) |

À cela s'ajoute un état réel, qui n'est pas un défaut injecté : la clé présente mais autre que celle des liens (défaut 1), rouge en R-a et
R-b sur le code de la tranche.

**À la tête** [V, `…/cfta/r1/tete.txt`] : fichiers `src` de la tranche remis à `b7d2645b`, essais de HEAD.
- 25 rouges et 7 verts (T-4 d, T-6, T-6 b, T-6 c ×3, U-3 b), comme le compte rendu ;
- restauré.

## Vérifications exécutées [V] (sonde, 2026-10-25)

| Commande | Résultat | Fichier |
|---|---|---|
| `npm run typecheck` | code 0 | `r1/controles.txt` |
| `npm run lint:boundaries` | code 0, « Frontières d'architecture : conformes. » | `r1/controles.txt` |
| `npm run lint:overlaps` | code 0, « aucun chevauchement trouvé » | `r1/controles.txt` |
| voisins (`TMPDIR=…/cfta/tmp npx vitest run`) | **61 fichiers, 801 verts** | `r1/voisins.txt`, liste `r1/voisins-liste.txt` |
| essais de la tranche | 32 sur 32 | `r1/defauts-sain.txt` |
| sondes de la relecture | R-0, R-c, R-d, R-e, W-1 b verts ; **R-a et R-b rouges** (défaut 1) | `r1/sonde-coffre.txt` |
| `node scripts/build.mjs` | code 0 | `r1/build.txt` |
| `node scripts/run-e2e.mjs` des sept spécifications des connecteurs, TMPDIR par défaut | **9 sur 9** | `r1/e2e.txt` |

Détail de deux lignes :
- **voisins** : `tests/{unit,integration,unit-web}/connectors*`, `acces-fuites*`, `vault*`, `secret*`, `appvault`,
  `audit-identity-vault`, `recovery-fields*`, `providers-secret-confinement`. C'est l'ensemble de la construction (59 fichiers) plus
  `secrets-context` et `vault-deverrouillage` ;
- **e2e** : `connectors`, `connectors-webdav`, `connectors-lignes-signalees`, `connectors-sources`, `connectors-rapprochement`,
  `connectors-equipe-bandeau`, `connectors-mail`.

Non rejoués : la suite complète, et un e2e avec un défaut injecté (D-W3d sur l'e2e est rejoué par la construction, `e2e-D-W3d.txt`, lu).

## Ce que j'ai vérifié [V]

**Fichiers et attribution.**
- Douze fichiers, tous attribués à CF-Ta par la fiche (puce « Fichiers attribués », plus `spreadsheet.ts`, `service.ts` et
  `connectors-usage-guard-commun.ts` sous CF1a). `git diff --numstat b7d2645b 8d2cc086` est conforme au compte rendu.
- Table « ordre de passage » du registre (l. 581-613) relue : aucun de ces fichiers n'y est. `connectors/labels.ts` est distinct de
  `studio/labels.ts`.
- `git diff --stat b7d2645b HEAD` est **vide** sur `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`, `docs/DECISIONS.md`, les
  migrations, `src/core/access/**`, `tests/unit/access.test.ts`, `package.json`, `tests/helpers/**`, `src/backend/modules/sync/**` et
  `access/service.ts`.
- Les titres des commits commencent par `cf-CF-Ta : …`. Rien n'est poussé : la branche `cfta-build` est locale.

**Valeurs reçues** (trace, base, Journal, erreurs, sauvegardes, équipe).
- Trace d'une application réussie et d'un échec : toutes les colonnes de `connector_syncs` sont relues (`insertSync`, `recordFailure`).
  `details` est retenu, `warnings` du haut faits de textes fixes ou de nombres pour une source, `file_name` = libellé du descripteur.
  Seul trou constaté : défaut 6 (configuration), hors trace.
- Base : les trois écritures de `connector_links` (`set`, `fromItem`, agenda) sont relues. Les deux premières passent par `fp` pour une
  source ; aucune décision (`link`, `restore_row`, `add`) n'écrit une base en clair.
- Journal : le résumé de l'application ne porte que des comptes et le libellé ; celui de l'échec porte la cause (I6).
- Équipe et sauvegardes : I7.

**Clé.**
- Nom `connectors/<id>.link-key`, accepté par `KEY_PATTERN`, dans la vue du module. Tirage `randomBytes(32)`.
- Elle n'est jamais sérialisée : seule une fonction est gardée dans `Analysis`, et `public` ne la porte pas.
- Aucune méthode `vault.*` ne rend une valeur (`catalog.ts:134-144`) ; `keys` ne rend que des noms.
- Elle est effacée au retrait. Elle est propre à la connexion, sauf dans le cas des copies locales d'un espace (défaut 1, chemin c).

**États du coffre.**
- Hors service, verrouillé (`bearer` et `none`), entrée indéchiffrable, fichier corrompu, clé absente avec liens en empreinte, clé absente
  sans lien : relus et essayés (T-4 à T-5 d).
- `NOT_FOUND` et fichier qui n'est pas un coffre : relus (I3).
- Clé autre que celle des liens : défaut 1.

**Hors portée.**
- T-6, T-6 b, T-6 c ×3 et U-3 b sont verts sur le code, et rouges par D-U3b, D-T6b et D-T6.
- W-3 c ×4 est vert ; D-W3d est rouge sur les deux cas WebDAV et CalDAV seulement.
- Les e2e du tableur local, du WebDAV, de l'agenda entrant et du XLSX sont verts.
- `syncPeer` et `isSource` font le même test (transport `webdav` et genre de `SOURCE_REMOTE_KINDS`).

**Mineurs de la relecture 3.**
1. W-3 c a bien quatre cas, et D-W3d est rouge sur exactement les deux ajoutés. Les e2e des connecteurs sont nommés au « Terminé » et
   rejoués.
2. Le « Changement visible » est restreint aux lignes, aux conflits et à l'historique. Les l. 100 et 130 de `SyncPanel.tsx` (numéros
   exacts à `b7d2645b`) sont écrites en limite (iv). Le texte du guide ne cite aucun code, et la note pour la coordination est à part.

**Contrat.** Un seul ajout, additif : `valuesWithheld?: true`. Le reste du contrat est inchangé. Le sens du champ est le défaut 7.

## Points que je n'ai pas vérifiés [O]

- Chemin (c) du défaut 1 (copies locales d'un espace) : lecture seulement, non essayé.
- La suite complète et un e2e avec un défaut : non rejoués par cette relecture.
- Une recherche exhaustive des messages qui pourraient citer une valeur reçue dans `connector_syncs.error` (limite (i)) : partielle (I6).
- Windows et un vrai trousseau du système : non essayés. Le trousseau est un `FileSecretStore` d'essai.

## Ce qu'il faut pour approuver

1. **Défaut 1** : identifiant de clé dans l'empreinte (ou un équivalent) et refus `linkKeyMissing` quand la clé présente n'est pas celle
   des liens ; essais T-5 e et T-5 f avec le `VaultManager` réel (R-a, R-b) ; défaut nommé ; tableau « Changement visible » et §2.20,
   point (4), complétés.
2. Défauts 2 à 5 : les essais R-d, R-c, R-e et W-1 b (ou équivalents) et la ligne de T-1 b, chacun avec son défaut nommé (I-S3, I-S1,
   I-S4, I-5, I-6) joué rouge sur ses cas.
3. Défauts 6 et 7 : limite écrite (ou exclusion), et commentaire du contrat et ligne du journal complétés.

## Nettoyage [V]

- Copie de sonde `…/scratchpad/cfta/sonde-r1` retirée après les essais : `node_modules` en liens, `.vite` local à la sonde.
- Les essais de sonde sont gardés sous `…/cfta/r1/sondes/`, et les outils sous `…/cfta/r1/outils/` (`jouer-r1.sh`, `inventes.py`,
  `comparer-r1.py`, `tete-r1.sh`).
- `wt-cfta` : `git status` vide, tête `6879064f`.
- Dépôt principal : `git status` vide, `node_modules/.vite*` inchangés.
