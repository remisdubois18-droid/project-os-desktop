# Relecture 2 (adverse : sécurité, code, essais, contrats) — construction `cf-CF-Ta` après la reprise 1, session CF (UC-39), 2026-10-25

Objets relus :
- le code et les essais de la tranche : `git -C …/scratchpad/wt-cfta diff b7d2645b..HEAD` (cinq commits `cf-CF-Ta : …`, de `b0d718d2` à
  `bac3e17d` ; douze fichiers, +1 156 / −87). Voir l'information I-1 sur la commande de la consigne ;
- `…/scratchpad/cfta/construction.md`, `…/scratchpad/cfta/reprise-1.md`, `…/scratchpad/cfta/defauts-injectes.md` et
  `…/scratchpad/cfta/relecture-1.md` ;
- la fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md` : détail de construction de CF-Ta (l. 4527-4806), §2.20,
  ligne CF-Ta du §3.5, entrée `cf-CF-Ta` de « Livraisons à intégrer », dernière annexe (relecture 3 de la vague 3 et ses deux mineurs) ;
- la table « ordre de passage » du registre, à `b7d2645b` et à la tête actuelle de la branche CF (`6878e434`).

Cette relecture n'a modifié ni l'arbre `wt-cfta` (`git status` vide, tête `bac3e17d` avant et après) ni le dépôt principal (`git status`
vide ; `node_modules/.vite` du 2026-10-20 12:28:16 et `.vite-temp` du 2026-10-24 22:32:56, inchangés avant et après). Tout a été joué
dans une copie de sonde `…/scratchpad/cfta/sonde-r2` : `git archive HEAD` de `wt-cfta`, `node_modules` en dossier de 295 liens vers les
paquets du dépôt principal, sans `.vite` ni `.vite-temp`. La copie est retirée. Les résultats sont sous `…/scratchpad/cfta/r2/`.

**Verdict : approuvée**

Aucun bloquant, aucun majeur, aucun essai incapable d'échouer. Le majeur de la relecture 1 (clé présente qui n'est pas celle des liens)
est corrigé. Les six mineurs de la relecture 1 sont repris, ainsi que les deux mineurs de la relecture 3 de la vague 3. Les 36 défauts
nommés, rejoués dans la sonde, sont rouges chacun sur exactement ses cas. Les e2e des connecteurs passent (9 sur 9), et D-W3d les rend
rouges.

Il reste **quatre mineurs**, à reprendre dans une finition ou à écrire en limite avant l'intégration :
1. un chemin de l'API, qui n'est pas offert à l'écran, mène à une comparaison silencieuse sur un fichier WebDAV ;
2. deux éléments retenus de la trace n'ont pas d'essai ;
3. aucun essai ne vérifie que l'identifiant de clé ne dévoile rien de la clé ;
4. un cas d'essai n'a pas de défaut nommé.

Compte : **bloquants 0, majeurs 0, mineurs 4, essais incapables d'échouer 0** (plus sept informations, qui ne comptent pas).

---

## Défauts

### 1. Mineur — genre changé par `connectors.update` : une source synchronisée devenue fichier WebDAV lit ses bases `hmac1:` comme des valeurs

**Faits du code [V, lecture].**
- `update` (`service.ts:997`) refuse un changement de transport (l. 1010). Pour un agenda, il refuse un changement de sens ou de type
  d'une connexion déjà synchronisée (l. 1022).
- En revanche, rien n'empêche de changer `remote.kind` entre un genre de source (`rest`) et un genre de fichier (`webdav`), puisque les
  deux sont sur le transport `webdav`. La règle d'usage et `validate` jugent la forme nouvelle, pas le passage d'une forme à l'autre.
- Les liens restent, avec leurs bases en `hmac1:<kid>:…`.
- Pour un fichier WebDAV, `isSource` est faux : ni `linkFingerprint`, ni la garde du planificateur, qui ne vaut que pour le mode
  `incoming`.
- Le planificateur retrouve le lien par l'objet (`linkByItem`, `spreadsheet.ts:526`) quand la cellule de référence vaut l'identifiant
  distant. Il compare alors la valeur à l'empreinte : « changé » des deux côtés, donc conflit.

**Sonde R2-a [V]** (`…/cfta/r2/sondes/sonde-r2-cfta.test.ts`, résultats `…/cfta/r2/sondes-sain.txt` et `…/cfta/r2/sonde-r2a-tete.txt`).
Déroulé :
1. une source REST est synchronisée ;
2. `connectors.update` lui donne `remote: { kind: 'webdav', … }` et un tableur (`idColumn: 'Référence'`, titre maître `file`) ;
3. le fichier WebDAV porte la ligne `1` avec un titre changé : le changement vient du fichier seul.

| Code | `update` | Analyse |
|---|---|---|
| tête (`src` de la tranche remis à `b7d2645b`) | accepté | `update`, titre `to_project` |
| tranche (`bac3e17d`) | accepté | **`conflict`**, titre `conflict`, sans problème ni refus |

C'est une régression sur un genre hors portée, WebDAV, dont les bases commencent par `hmac1:`. C'est aussi la comparaison silencieuse
« tout a changé » que D-CF-12 et le §2.20 écartent (« Hors des sources, le marqueur n'est jamais lu »). Le tableau « Changement visible »
ne le dit pas, et aucune limite non plus.

**Pourquoi mineur et non majeur** (le défaut 1 de la relecture 1 était majeur) :
- le chemin n'est pas offert par l'écran : le formulaire de modification masque le choix de l'emplacement et du genre
  (`ConnectionForm.tsx:269`, `!existing && …`) ;
- il suppose une source déjà synchronisée, ce qu'aucune entrée de la version ne permet ;
- rien n'est écrit sans un choix : un conflit non tranché ne s'applique pas.

Le défaut 1 de la relecture 1, lui, passait par des opérations ordinaires du coffre, offertes à l'écran.

**Reprise proposée [P]** : dans `update` (fichier de CF-Ta), refuser le passage entre un genre de source et un autre genre dès qu'une
synchronisation est appliquée ou qu'un lien existe. Ce serait la règle déjà écrite pour l'agenda, par exemple « Le genre d'une
connexion déjà synchronisée ne change pas : créez une nouvelle connexion. ». Ajouter un essai (R2-a, attendu : refus) et un défaut
nommé. À défaut, écrire une limite (viii) et l'inscrire comme condition de la première entrée de source activable.

### 2. Mineur (essais manquants, sécurité) — trace d'une source : `state` et changements d'un conflit retenus sans essai

`withheldRows` (`service.ts:479-493`) met `state: null` (l. 487). Il vide aussi `project`, `file` et `result` de **chaque** changement. Le contrat
le promet (commentaire de `valuesWithheld`, reprise 1). Mais aucun des 25 cas T ne produit une ligne dont `state` est rempli : aucun ne
change un statut dans l'outil. Aucun non plus ne trace un conflit tranché.

`state` vaut `{ from, to, steps }`. Ce sont les libellés de la méthode pour le statut visé, que donne le statut reçu par la
correspondance de valeurs : « l'enregistrement a été fermé dans l'outil ».

Défauts inventés [V, `…/cfta/r2/defauts-brut.txt`, `defauts-brut-2.txt`] :

| Défaut | Contenu | 38 cas de la tranche | Sonde proposée |
|---|---|---|---|
| **I2-S1** | `state: r.state` gardé dans la trace | **38 verts** | R2-c (statut `opened → closed` puis application ; `getSync` : `state` nul) **rouge** |
| **I2-S3** | `project`, `file`, `result` gardés pour un changement `conflict` | **38 verts** | R2-b (conflit titre local / titre distant, tranché « source » ; ni l'une ni l'autre valeur dans la ligne `connector_syncs`) **rouge** |

R2-b et R2-c sont verts sur le code de la tranche. D-T1a, D-T1b-titre et D-T1e rendent aussi R2-b rouge.

Ma première version de R2-c (deux créations) restait verte avec I2-S1 : aucune transition n'était prévue. Le comparateur l'a marquée
« ÉCART ». La version gardée change le statut dans l'outil et vérifie d'abord que l'analyse montre bien la transition.

**Reprise** : ajouter R2-b et R2-c (ou équivalents) au fichier `connectors-valeurs-recues.test.ts`, et nommer I2-S1 et I2-S3.

### 3. Mineur (essai manquant, sécurité) — rien ne vérifie que l'identifiant de clé ne dévoile rien de la clé

Le `kid` est rangé dans chaque base, donc dans l'espace et dans ses sauvegardes. La fiche le définit comme
`HMAC(clé, « project-os/link-key-id »)` tronqué à huit caractères (point 4 f). Les essais vérifient seulement trois choses :
- la forme (`hmac1:[…]{8}:[…]{43}`, T-2) ;
- qu'une autre clé donne un autre identifiant (T-5 e, T-5 f) ;
- que la clé a 43 caractères (T-4 e).

**Défaut inventé I2-S2** : `linkKeyId = (key) => key.slice(0, 8)`. Les huit premiers caractères de la clé sont alors écrits en clair dans
`connector_links.base`, soit 48 bits sur 256. Résultat : **38 verts**. La sonde R2-d (le `kid` vaut l'HMAC attendu et ne contient pas le
début de la clé) est rouge.

L'effet pratique est faible : 208 bits restent secrets. Mais la règle « la clé est rangée au coffre, jamais dans l'espace » serait
rompue en silence.

**Reprise** : ajouter R2-d (ou un cas U ou T équivalent) et nommer le défaut.

### 4. Mineur (critère (4) du §3.5, documentation) — W-3 c (tableur local) n'a toujours pas de défaut nommé

Le critère (4) demande que chaque essai soit « rouge avec son défaut nommé ». Un échec au chargement, faute d'export, ne compte pas.
Pour W-3 c (tableur local) :
- à la tête, il est rouge seulement faute d'export ;
- aucun des 36 défauts nommés ne le rend rouge (tableau ci-dessous) ;
- la relecture 1 l'avait noté en information I2, et la reprise ne l'a pas traité ;
- le tableau des essais de la fiche (ligne W-3 c) et le « Terminé » laissent croire le contraire.

Il **peut** échouer : le défaut inventé **I2-6** (« un fichier ne propose que deux choix », options du tableur réduites à `file` et
`ignore`) le rend rouge, avec W-3 c (tableur WebDAV) et W-3 c (agenda CalDAV), et eux seuls. Ce n'est donc pas un essai incapable
d'échouer.

C'est aussi le **seul** contrôle des trois choix d'un tableur local. L'e2e `connectors.spec.ts` ne coche que « Prendre la valeur du
fichier » (l. 117, 221, 234) et ne vérifie l'absence de « Garder la valeur de Project OS » que pour l'agenda entrant (l. 112).

**Reprise** : nommer ce défaut (par exemple D-W3e) dans le tableau des essais, avec ses trois cas.

---

## Informations (sans effet sur le verdict)

- **I-1 — commande de la consigne et tête de la branche CF.** `claude/chantier-cf-connecteurs` a avancé à `6878e434` : intégrations de
  coordination, stu-T6, fiche SD v18.6, CH-113. `git diff claude/chantier-cf-connecteurs..HEAD` (deux points) montre donc, en plus de
  la tranche, l'inverse de dix fichiers étrangers :
  - `docs/STATUS.md`, `docs/chantiers/**`, `REGISTRE_RESPONSABILITES.md`, `sync-documents.md`, `REP-20261025-POINT-0158.md` ;
  - `studio/packs.ts`, `contracts/api/studio.ts`, `PackDialogs.tsx`, `stu-partage-import.*`.

  La tranche **ne les touche pas** : `git diff b7d2645b..HEAD` (base commune) porte douze fichiers, tous de CF-Ta. Aucun fichier de
  CF-Ta n'a changé entre `b7d2645b` et `6878e434` : l'intégration ne devrait pas se heurter à un conflit sur ces fichiers.

  Table « ordre de passage » relue à `6878e434` (l. 581-613), CH-113 compris : aucun fichier de CF-Ta n'y figure.
  `features/studio/labels.ts`, qui y est, est un autre fichier que `features/connectors/labels.ts`.

  **Pour la coordination** : intégrer par fusion depuis la base commune, jamais en appliquant la différence à deux points.
- **I-2 — avertissements des lignes (I2-S4)**. Le défaut « `warnings: r.warnings` dans la trace » laisse les 38 cas et les sondes verts.
  Pour une source, aucun avertissement de ligne du planificateur ne cite une valeur reçue [lecture] :
  - le rapprochement par le titre (l. 1042) n'a pas lieu en mode `incoming` ;
  - les décisions `link` (l. 835, 840) ne sont pas permises à une source ;
  - les alertes de règles sont des textes de la méthode.

  Le retrait est donc une défense en profondeur. Un essai serait bienvenu, sans être exigé.
- **I-3 — défauts inventés que les essais voient** :
  - I2-5 (état du coffre jugé seulement si la lecture a réussi) : rouge sur T-5 (bearer), T-5 c et T-5 d, comme prévu ;
  - I2-S7 (clé de 4 octets au lieu de 32) : rouge sur T-4 e seul, comme prévu.
- **I-4 — limites (ii) et (iii) inchangées.** `file_before` et `file_after` d'une source sont une SHA-256 sans clé de la forme canonique.
  La limite (ii) est écrite. La clé de la connexion est pourtant en main à ce moment : la suggestion I1 de la relecture 1 vaut toujours.
- **I-5 — retrait avec un coffre verrouillé** (I4 de la relecture 1) : la clé de comparaison reste orpheline au coffre. Pas de
  désarchivage d'une connexion (vérifié : aucune méthode), donc pas d'impasse.
- **I-6 — texte proposé pour le guide.** Il ne parle ni de « clé absente » ni de « clé qui n'est pas celle des liens », dont la sortie
  (CF-Tb) n'existe pas encore. C'est acceptable tant qu'aucune source n'est activable : la note dit « à publier quand une entrée de
  source deviendra activable ».
- **I-7 — incident de cette relecture.** Mon premier jeu de défauts écrivait ses résultats sous un chemin relatif faux. Pour l'arrêter,
  j'ai lancé `pkill -f "vitest run"`, qui a aussi visé tout processus `vitest run` du poste à cet instant (vers 02 h 45 UTC). Si une
  autre session faisait tourner vitest à ce moment, son passage a pu être interrompu ; je ne peux pas le vérifier.

  Côté sonde : `src` restauré (`git checkout -- src`, `git diff --quiet` vrai), puis jeu complet rejoué depuis le début avec un chemin
  absolu. `wt-cfta` et le dépôt principal n'ont pas été touchés.

---

## Défauts joués [V] (`…/cfta/r2/defauts-brut.txt`, `…/cfta/r2/defauts-brut-2.txt`, tableau `…/cfta/r2/defauts-tableau.md`)

Méthode, dans la sonde seulement :
- injection par les outils de la reprise 1 (`…/cfta/reprise1/outils/defauts.py`, 36 défauts nommés) ou par ceux de cette relecture
  (`…/cfta/r2/outils/inventes.py`) ;
- `npx vitest run` des trois fichiers d'essais de la tranche, puis des sondes R2-b, R2-c et R2-d ;
- restauration par `git checkout -- src`, puis contrôle `git diff --quiet -- src` (outil `…/cfta/r2/outils/jouer.sh`, comparaison
  `…/cfta/r2/outils/comparer.py`).

Résultat : aucune « RESTAURATION MANQUÉE », aucune « injection impossible ». Code sain : 38 sur 38 ; sondes R2-b, R2-c et R2-d vertes.

**Défauts nommés rejoués : les 36**, chacun rouge sur **exactement** les cas que la reprise 1 attend (tableau complet dans
`defauts-tableau.md`) :
- les 30 de la construction : D-T1a à D-W3d, D-U3b, D-T6, D-T6b compris ;
- les 6 de la reprise 1 :

| Défaut | Cas rouges constatés |
|---|---|
| D-T1e | T-1 c |
| D-T1f | T-1 b |
| D-T2b | T-2 b |
| D-T4h | T-4 e, T-5 e, T-5 f |
| D-T5f | T-5 e, T-5 f |
| D-W1b | W-1 b |

Pour D-W3d, l'e2e est rejoué aussi :
1. défaut injecté, puis `node scripts/build.mjs` et `node scripts/run-e2e.mjs tests/e2e/connectors-webdav.spec.ts` : **rouge**
   (`locator.check` « Prendre la valeur du fichier » introuvable, 30 s ; `…/cfta/r2/e2e-D-W3d.txt`) ;
2. restauré, reconstruit : vert (`…/cfta/r2/e2e-restaure.txt`).

**Défauts inventés (7, dont 5 de sécurité)** :

| Défaut | Contenu | Cas de la tranche rouges | Sonde rouge |
|---|---|---|---|
| I2-S1 (sécurité) | trace : `state` gardé | **aucun (38 verts)** | R2-c |
| I2-S2 (sécurité) | `kid` = 8 premiers caractères de la clé | **aucun (38 verts)** | R2-d |
| I2-S3 (sécurité) | trace : valeurs d'un conflit gardées | **aucun (38 verts)** | R2-b |
| I2-S4 (sécurité) | trace : avertissements des lignes gardés | aucun (38 verts) | — (I-2) |
| I2-S7 (sécurité) | clé de 4 octets | T-4 e | — |
| I2-5 | état du coffre jugé seulement sur lecture réussie | T-5 (bearer), T-5 c, T-5 d | — |
| I2-6 | un fichier ne propose que deux choix | W-3 c ×3 (tableur local, tableur WebDAV, agenda CalDAV) | — |

À cela s'ajoute un état réel, qui n'est pas un défaut injecté : R2-a (défaut 1), rouge sur le code de la tranche et vert à la tête.

**Chaque essai de la tranche peut échouer.** Les 38 cas sont rouges avec au moins un défaut, nommé ou inventé. W-3 c (tableur local)
ne l'est qu'avec I2-6 (défaut 4).

## Vérifications exécutées [V] (sonde, 2026-10-25)

| Commande | Résultat | Fichier |
|---|---|---|
| `npm run typecheck` | code 0 | `r2/controles.txt` |
| `npm run lint:boundaries` | code 0, « Frontières d'architecture : conformes. » | `r2/controles.txt` |
| `npm run lint:overlaps` | code 0, « aucun chevauchement trouvé » | `r2/overlaps.txt` |
| essais de la tranche (`TMPDIR=…/cfta/tmp`) | **38 sur 38** (T 25, U 5, W 8) | `r2/sain.txt` |
| voisins (`tests/{unit,integration,unit-web}/{connectors,acces-fuites,vault,secret,appvault,audit-identity-vault,recovery-fields,providers-secret-confinement}*`, `TMPDIR=…/cfta/tmp`) | **61 fichiers, 807 verts** | `r2/voisins.txt`, liste `r2/voisins-liste.txt` |
| `node scripts/build.mjs` | code 0 | `r2/build.txt` |
| `node scripts/run-e2e.mjs` des sept spécifications des connecteurs (`connectors`, `connectors-webdav`, `connectors-lignes-signalees`, `connectors-sources`, `connectors-rapprochement`, `connectors-equipe-bandeau`, `connectors-mail`), TMPDIR par défaut | **9 sur 9** | `r2/e2e.txt` |
| D-W3d sur `connectors-webdav.spec.ts`, puis restauré | rouge, puis vert | `r2/e2e-D-W3d.txt`, `r2/e2e-restaure.txt` |
| sondes de la relecture (`r2/sondes/sonde-r2-cfta.test.ts`) | R2-b, R2-c, R2-d verts ; **R2-a rouge** (vert à la tête) | `r2/sondes-sain.txt`, `r2/sonde-r2a-tete.txt`, `r2/defauts-brut-2.txt` |

Non rejoués : la suite complète (la construction l'a jouée, hors des fichiers changés par la reprise ; résultats connus de
`suite-complete.txt`), Windows, un vrai trousseau du système.

## Ce que j'ai vérifié [V]

**Fichiers et attribution.**
- Douze fichiers depuis la base commune `b7d2645b`, tous attribués à CF-Ta. Neuf sont dans la puce « Fichiers attribués » (l. 5002-5006)
  et trois sous CF1a (`spreadsheet.ts`, `service.ts`, `connectors-usage-guard-commun.ts`), plus la fiche.
- `git diff --stat b7d2645b HEAD` est **vide** sur `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`, `docs/DECISIONS.md`,
  `src/core/access/**`, `tests/unit/access.test.ts`, `src/backend/modules/sync/**`, `package.json`, `tests/helpers/**` et
  `connectors/migrations.ts`.
- Table d'ordre de passage : I-1.
- Les cinq commits sont titrés `cf-CF-Ta : …`. La branche `cfta-build` n'a pas d'amont (`git branch -vv`) : rien n'est poussé.

**Reprise du majeur de la relecture 1.**
- Contrôle e de `linkFingerprint` (`service.ts:462-469`) : toute base `hmac1:` qui ne commence pas par `hmac1:<kid(clé)>:` est
  refusée, avec `linkKeyMissing` et `linkKeyMismatch`, avant toute comparaison. Une base sans identifiant (forme du tour 3) est
  refusée de même.
- T-5 e et T-5 f emploient le `VaultManager` du produit (`migrateSecrets`, `forget`). D-T5f et D-T4h les rendent rouges.
- Le `kid` est séparé des empreintes de valeur : le texte comparé contient toujours `\u0000`, l'étiquette du `kid` jamais.
- Autres opérations du coffre relues, aucune ne mène à une comparaison silencieuse [lecture de `vault.ts:759-990`] :
  - `declare` d'un autre fichier → `linkKeyMismatch` ;
  - `create` avec ou sans `migratePlaintext` → clé recopiée, ou absente puis `linkKeyMissing` ;
  - `revokeRisk` (`migrate` écrase, `delete` efface) → `linkKeyMismatch` ou `linkKeyMissing` ;
  - `lock` → `vaultLocked`.

**Valeurs reçues** (trace, base, Journal, erreurs, sauvegardes, équipe).
- Les trois écritures de `connector_links` sont relues : `set` du planificateur et `fromItem` en empreinte pour une source ; agenda
  hors source.
- Les deux traces (`insertSync` de l’application réussie, l. 1648-1668 ; `recordFailure`, l. 1941-1960) passent par `withheldRows`.
- Le Journal ne porte que des comptes, le libellé, les SHA-256 (limite (ii)) et la cause.
- Pour une source, la cause d'un échec d'écriture se lit « Ligne N : … » ; les messages du noyau relus ne citent pas de valeur (limite
  (i), non exhaustive).
- Avertissements du haut de l'analyse d'une source : textes fixes, nombre de valeurs coupées, avis d'origine.
- L'empreinte d'application (SHA-256 de l'analyse montrée) n'est rangée nulle part.
- Les tables des connecteurs sont propres au poste : `recovery-fields.ts:68`, `realign.ts` (tables de poste recopiées telles quelles).
  `backup/anonymize.ts` ne réécrit pas `connector_links`.
- Trous d'essai : défauts 2 et 3, I-2.

**Clé.**
- `randomBytes(32)` ; nom `connectors/<id>.link-key` ; effacée au retrait ; jamais sérialisée (gardée dans une fermeture).
- Aucune méthode `vault.*` ne rend une valeur. `migrateSecrets` masque les noms des entrées non migrées (`maskSecretKey`).
- Propre à la connexion : T-4 b, D-T4d ; copies locales d'un espace : limite (vii).

**Hors portée.**
- T-6, T-6 b, T-6 c ×3, U-3 b, W-3 c ×4 et les e2e du tableur local, de WebDAV, de l'agenda entrant et du XLSX sont verts.
- D-U3b, D-T6, D-T6b, D-W2c et D-W3d sont rouges sur leurs cas.
- Seul trou trouvé : défaut 1, par l'API.

**Mineurs de la relecture 3 de la vague 3.**
1. W-3 c porte le tableur WebDAV et l'agenda CalDAV ; D-W3d est rouge sur eux seuls, et sur l'e2e WebDAV. Le « Terminé » nomme le
   rejeu des e2e.
2. Le « Changement visible » est limité aux lignes, aux conflits et à l'historique. `SyncPanel.tsx`, l. 100 et 130 à `b7d2645b`
   (l. 101 et 131 après la tranche), est écrit en limite (iv). Le texte du guide ne cite aucun code.

**Contrat.**
- Un seul ajout : `valuesWithheld?: true`. Le reste du changement de `contracts/api/connectors.ts` est fait de commentaires (`base`
  d'une source, contenu d'une trace retenue).
- Le refus de l'analyse d'une source (`VALIDATION` avec `vaultUnavailable`, `vaultLocked`, `linkKeyMissing`, `linkKeyUnreadable`,
  `linkKeyMismatch`) est dit dans la ligne proposée du journal des contrats.
- `SyncRowView` (propriété `incoming` devenue `peer`) est un composant de l'écran, pas un contrat.
- Aucun contrat changé sans le dire.

## Points que je n'ai pas vérifiés [O]

- Limite (vii), deux copies locales d'un espace : lue seulement, comme la reprise.
- Recherche exhaustive des messages d'erreur du noyau qui pourraient citer une valeur reçue (limite (i)).
- Suite complète, Windows, trousseau réel du système.

## Pour la suite (non bloquant pour le verdict)

1. Défaut 1 : refus du changement de genre source ↔ fichier d'une connexion synchronisée dans `update`, avec un essai (R2-a, attendu :
   refus) et un défaut nommé. À défaut, une limite (viii) liée à la première entrée de source activable.
2. Défauts 2 et 3 : essais R2-b, R2-c et R2-d (ou équivalents) dans les fichiers de la tranche ; défauts nommés I2-S1, I2-S3 et I2-S2.
3. Défaut 4 : nommer I2-6 (W-3 c ×3) dans le tableau des essais de la fiche.
4. Coordination : intégration par fusion depuis `b7d2645b` (I-1) ; journal des contrats, ligne STATUS UC-39 et DT-4 comme proposés
   dans l'entrée `cf-CF-Ta`. Rien n'est « terminé » avant l'intégration sur le produit assemblé.

## Nettoyage [V]

- Copie de sonde `…/scratchpad/cfta/sonde-r2` retirée (`node_modules` en liens ; `.vite` local à la sonde, retiré avec elle).
- Sondes gardées sous `…/cfta/r2/sondes/`, outils sous `…/cfta/r2/outils/` (`jouer.sh`, `inventes.py`, `comparer.py`).
- `wt-cfta` : `git status` vide, tête `bac3e17d`.
- Dépôt principal : `git status` vide ; `node_modules/.vite` et `.vite-temp` inchangés.
