Verdict : refusée

# Relecture adverse 1 de la construction CF1a (code, sécurité, essais), 2026-10-20

Objet : branche locale `cf1a-build` (`fe28be54`, trois commits sur `claude/chantier-cf-connecteurs` = `4cd5738a`), arbre
`…/scratchpad/wt-cf1a`. J'ai lu le diff entier depuis `4cd5738a` (31 fichiers, +2 643 −96), `construction.md`,
`defauts-injectes.md`, `scripts/defauts.py`, `defauts/resultats.jsonl`. J'ai aussi relu la fiche : §2.3 à §2.6, §2.18, le bloc CF1a du
§3.2, la ligne 1 du §3.5 et l'annexe « Relecture d'architecte de la v13, tour 3 ».

Mes sorties sont sous `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/relecture-1/`,
noté `…/relecture-1/` dans la suite.

**Motif du refus.**
- Il n'y a ni bloquant ni majeur.
- Il reste **un essai incapable d'échouer avec son défaut nommé** : le second cas de service de R-3 (défaut 1 ci-dessous). C'est
  le point (3) de la consigne : « rendre le cas capable d'échouer avec « forme canonique réduite à l'identifiant » ». Il n'est pas
  rempli : la construction a ajouté un essai unitaire, mais le cas de service reste vert avec ce défaut, et le même défaut placé dans
  le service échappe à tous les essais livrés.
- Sept mineurs suivent. Quatre défauts plausibles inventés passent tous les essais livrés (défauts 2 à 5) ; le défaut 6 en ajoute
  un cinquième.

Corriger le défaut 1 suffit à lever le refus. Le défaut 1 se corrige par une assertion de quelques lignes ; l'essai témoin I3 la
fournit.

---

## Défauts

### 1. Mineur (motif du refus) : R-3, second cas, toujours incapable d'échouer avec « forme canonique réduite à l'identifiant »

**Constat [V].**
- Le cas de service `tests/integration/connectors-rest.test.ts:172-182` (« colonne reliée changée entre analyse et application →
  `CONFLICT` ») ne voit pas la forme canonique. Le `CONFLICT` vient des lignes publiées, qui entrent dans l'empreinte
  d'application. C'est ce que disait la relecture du tour 3, et `construction.md` l'écrit lui-même (« le cas de service reste vert »).
- La construction prouve la forme canonique par un essai unitaire de `canonicalSource` (R-3 b), et donne au cas de service un autre
  défaut (« lecture réutilisée »).
- Mais le même défaut nommé, placé dans le **service**, n'est vu par aucun essai : les colonnes reliées ne sont pas transmises à
  la lecture (`service.ts:405`, `linked: []`). La forme canonique est alors réduite à l'identifiant, exactement le défaut nommé.

**Preuves** (sonde `sonde-r1`, retirée ensuite ; script `…/relecture-1/scripts/sonder.py`) :

| Défaut injecté | Essais livrés | Cas de service R-3 | Témoin I3 de la sonde |
|---|---|---|---|
| N3 : forme réduite dans `canonicalSource` (défaut nommé de la construction) | 1 rouge sur 65 (l'essai unitaire R-3 b seul) | **vert** | — |
| I3 : `linked: []` dans `sourceContext` (`service.ts:405`) | **105 verts sur 105** (6 fichiers) | **vert** | **rouge** : « colonne reliée changée: expected 'f778b45a…' not to be 'f778b45a…' » |

Sorties : `…/relecture-1/defauts/N3-R3-canonique-identifiant.txt` et
`…/relecture-1/defauts/I3-colonnes-reliees-non-transmises.txt`.

**Correction attendue.**
- Dans le cas de service de R-3 (ou un cas voisin du même fichier), exiger que `analysis.file.sha256`, l'empreinte publiée de la
  source :
  - **change** quand une colonne reliée change ;
  - **reste égale** quand seule une colonne non reliée change, ou quand l'ordre des pages change.
- C'est le cas I3 du témoin, `…/relecture-1/sonde-relecture-r1.test.ts`. Il est vert avec le code livré, et rouge avec le défaut
  dans `canonicalSource` comme avec le défaut dans le service.
- Consigner ensuite les deux rouges : N3 sur le cas de service, et I3.

### 2. Mineur : la boucle de lecture peut conclure une liste incomplète après la 50e page sans qu'aucun essai le voie

**Constat [V].**
- R-4 a éprouve `nextPage` seul. La boucle de l'essai unitaire (`drive`, `connectors-paging.test.ts:14-27`) est écrite dans l'essai,
  pas dans le moteur.
- Dans le moteur, le motif rendu par `nextPage` (51e page, ou total illisible) est traité par `rest.ts:90`. Aucun essai
  d'intégration n'atteint ce chemin.

Défaut inventé I1 : `if (step.kind === 'problem') break;`. La lecture s'arrête alors à 50 pages et conclut. Les enregistrements
reliés au-delà sont signalés « disparus », contre le §2.5 : « Liste incomplète (borne, échec en route) : rien n'est conclu,
aucune disparition déduite ».

**Preuve.**
- Essais livrés : 105 verts sur 105.
- Témoin I1 (120 tickets, 2 par page, ordre inversé après une première synchronisation) : rouge, `expected [] to deeply equal
  [ StringMatching /plus de 50 pages/ ]`.
- Sortie : `…/relecture-1/defauts/I1-51e-page-lue-comme-fin.txt`.

**Correction attendue.** Ajouter à `connectors-rest.test.ts` le cas I1 : plus de 50 pages lues par `readRest` → analyse refusée
avec le motif, aucune ligne `missing_in_file`. Nommer le défaut « motif de pagination lu comme la fin » et le jouer.

### 3. Mineur : une page dont tous les enregistrements sont écartés par `skipIf` peut arrêter la lecture sans qu'aucun essai le voie

**Constat [V].**
- `rest.ts:89` passe à `nextPage` `records: page.rows.length + page.skipped`. C'est juste. Mais seul l'essai unitaire de
  `recordsOfPage` emploie `skipIf`.
- Aucun essai d'intégration ne sert une demande de fusion (`pull_request`).

Défaut inventé I2 : `records: page.rows.length`. Une page faite seulement de demandes de fusion est lue comme une page vide : fin
de liste. Le cas est plausible avec GitHub (exemple du §2.4). Les tickets suivants ne sont pas créés, et des tickets reliés seraient
signalés disparus.

**Preuve.**
- Essais livrés : 105 verts sur 105.
- Témoin I2 : rouge, `expected [] to deeply equal [ [ 'create', 'Ticket 3' ], …(1) ]`.
- Sortie : `…/relecture-1/defauts/I2-page-ecartee-lue-vide.txt`.

**Correction attendue.** Ajouter le cas I2 (première page faite seulement de demandes de fusion, les tickets en page 2) et nommer
le défaut.

### 4. Mineur : « une seule attente » de quota par lecture, sans essai

**Constat [V].**
- Le §2.5 dit : « Une seule attente si elle tient en 10 s et dans le budget ».
- La règle « une seule » est dans `readRest` (`waited`, `rest.ts:74`), pas dans `rateDecision`. R-6 ne sert qu'un seul 429.

Défaut inventé I5 : `waited = true` retiré. La lecture attend à chaque 429, tant que le budget de temps le permet.

**Preuve.**
- Essais livrés : 105 verts.
- Témoin I5 (deux 429 `Retry-After: 1` de suite) : rouge, `promise resolved "{ …(7) }" instead of rejecting`.
- Sortie : `…/relecture-1/defauts/I5-attentes-repetees.txt`.

**Correction attendue.** Ajouter à R-6 le cas « deux 429 de suite → arrêt "de nouveau après une attente", deux requêtes ».

### 5. Mineur : la règle du doublon propre aux sources (§3.2, point 9) n'a aucun essai

**Constat [V].** Le §3.2, point 9, dit : « doublon refusé seulement pour la **même** source (même adresse de base, même
descripteur, mêmes valeurs ; l. 689-696 compare aujourd'hui l'adresse seule) ». Le code le fait (`service.ts:776`).

Défaut inventé I6b, sous une forme qui passe le contrôle de types : le refus par la seule adresse, comme à la tête. Deux projets
d'un même outil ne peuvent alors pas avoir chacun leur connexion.

**Preuve.**
- Contrôle de types : code 0.
- Essais livrés : 105 verts.
- Témoin I6 : rouge, `PosError: La connexion est incomplète ou invalide.` à la création pour l'autre projet.
- Sortie : `…/relecture-1/defauts/I6b-doublon-par-adresse-compile.txt`. La première forme, I6, ne passait pas le contrôle de types ;
  elle est gardée pour la trace et non comptée.

**Correction attendue.** Ajouter le cas I6 : même source refusée ; même adresse de base avec d'autres valeurs acceptée.

### 6. Mineur : R-5 b, « hausse du tas bornée » mesure le tas retenu après la lecture, pas le pic ; « corps brut libéré » n'est pas prouvé

**Constat [V].**
- `connectors-rest.test.ts:257-276` appelle `gc()` après l'analyse, puis lit `heapUsed`. C'est l'ensemble **retenu** une fois
  la lecture finie : une fuite le ferait monter, mais pas un corps gardé pendant la lecture.
- Le §2.3 dit : « Chaque page est convertie aussitôt en lignes normalisées ; le corps brut est libéré ». Le dépôt a déjà une mesure
  du pic (`peakHeapDuring`, `tests/integration/backup-export-stream.test.ts:58-79`).

Défaut inventé I4 : les corps JSON des pages sont gardés dans un tableau local jusqu'à la fin de `readRest`.

**Preuve.**
- Essais livrés : 105 verts (R-5 b compris).
- Témoin I4 (pic sondé pendant `readRest`, 10 pages de 1 Mio, meilleure de trois mesures) :
  - code livré : pics de 3,30 Mio et 3,28 Mio au mieux, sur deux passages (`…/relecture-1/temoin-code-livre.txt`) ;
  - avec le défaut : 11,28 Mio au mieux, rouge (`…/relecture-1/defauts/I4-corps-gardes.txt`).

**Correction attendue.**
- Mesurer le **pic** pendant la lecture (sondage avec `gc`, comme `peakHeapDuring`), avec la meilleure de trois mesures.
- Nommer et jouer le défaut « corps des pages gardés jusqu'à la fin ».
- Garder la mesure actuelle pour les fuites.

### 7. Mineur (sécurité de saisie, sans effet sur le service) : l'attribut HTML `pattern` rendu par `RestSourceFormView` est ignoré par le Chromium d'Electron pour les motifs des descripteurs d'essai

**Constat [V].**
- Le HTML compile `pattern` avec le drapeau `v`. Le schéma du descripteur (`descriptor.ts:46`) et la règle 6 (`descriptor.ts:210`)
  compilent les motifs avec `u` seulement. Un trait d'union final dans une classe (`[a-z0-9-]`) est permis en `u`, mais refusé
  en `v`. Le navigateur ignore alors le motif.
- Sondes :
  - `node` : `new RegExp('[a-z0-9-]*','v')` → « Invalid character class ».
  - Electron 44.7.0 (Chromium 152.0.7977.130, binaire de `…/cf1a/electron-dist`, somme vérifiée de nouveau) : `checkValidity()` de
    « ABC » vaut `true` pour `[a-z0-9-]*`, `[a-z0-9][a-z0-9.-]*` (descripteur générique) et `^[a-z0-9-]+$` (descripteur de R-11 d).
    Elle vaut `false` pour le témoin `[a-z0-9\-]*`. Sortie : `…/relecture-1/pattern-electron.txt` ; script :
    `…/relecture-1/scripts/pattern-electron/main.js`.
- R-11 d (`connectors-source-form.test.ts:104`) n'exige que la présence de l'attribut. Le service refuse toujours la valeur hors
  motif (règle 6) : rien n'est lu à tort. Seule la promesse d'écran du §3.2, point 11, « motif […] porté par l'attribut
  `pattern` », est vide pour ces motifs.

**Correction attendue.**
- Refuser dans le schéma un motif qui ne se compile pas aussi avec `v`, ou bien ne rendre l'attribut que s'il se compile avec `v`.
- Corriger les motifs des descripteurs d'essai (`[a-z0-9\-]`).
- Ajouter à R-10 le cas « motif invalide en `v` refusé ».

### 8. Mineur (documentation) : le corps de la fiche contredit ce qui est construit

**Constat [V, lecture].** Les corrections du tour 3 ne figurent que dans l'entrée « Livraisons à intégrer ». Le texte de
conception reste celui que la relecture du tour 3 a refusé :
- §2.3, l. 1227 : « L'analyse publiée, qui entre dans l'empreinte d'application ». Le quota et le nombre de pages en sont
  maintenant exclus (`service.ts:1355-1357`).
- Tableau du §3.2 :
  - R-3, l. 3180 : « forme canonique réduite → rouge sur le second » ;
  - R-5 a, l. 3183 : « analyse acceptée », sans le motif propre ni les 6 requêtes ;
  - R-5 b : sans « appels observés = requêtes reçues » ;
  - R-8, l. 3192 : « `run` applique », « jeton lisible ».
- « Terminé », l. 3220 : « chaque ligne […] rouge avec son défaut nommé », au lieu de « chaque défaut nommé de chaque ligne ».

**Correction attendue.**
- Reporter dans le §2.3, le §3.2 (point 9 et tableau) et « Terminé » les six corrections du tour 3, telles que construites.
- Ajouter les cas des défauts 1 à 7.
- Garder [P] jusqu'à la relecture qui les passe en [V]. Les fichiers interdits n'ont pas à être touchés.

---

## Informations (pas des défauts de CF1a)

- **Descripteurs fournis jamais validés à l'exécution**, à traiter dans CF1b :
  - `availableDescriptors` (`descriptor-source.ts:36-47`) prend `PROVIDED_DESCRIPTORS` tel quel, sans `parseDescriptor`. Aucun
    essai ne passe chaque descripteur fourni au schéma. La liste est vide en CF1a.
  - L'échange fusionne `{ ...auth, ...extra }` (`remote.ts:171`) : un en-tête fixe `authorization` d'un descripteur remplacerait
    l'authentification. Seul le schéma l'empêche.
  - CF1b devrait ajouter un essai « chaque descripteur fourni passe `parseDescriptor` ». Le descripteur générique des essais passe
    le schéma [V, cas I0 du témoin].
- **Motifs de descripteur et temps de calcul** (CF-S, descripteurs venus de l'espace) : `fullMatch` compile un motif fourni par le
  descripteur sur des valeurs saisies (500 caractères au plus). C'est sans risque tant que les descripteurs sont livrés ; à revoir
  quand l'espace pourra en apporter.
- **Modification d'une source par le formulaire** : chemin `existing` de `ConnectionForm.tsx`, l. 170-195. Le sens est gardé, mais
  les maîtres viennent du formulaire. Ce chemin n'est pas atteignable en CF1a ; il est à couvrir par l'e2e de CF1b, comme la
  création.
- **e2e** : avec le `TMPDIR` long imposé, les six e2e échouent au lancement (« Socket path too long » de Chromium,
  `…/relecture-1/e2e-tmpdir-long.txt`). C'est une limite de l'environnement, que la construction avait déjà notée. Avec
  `TMPDIR=/tmp/cf1ar`, retiré ensuite, les six e2e sont verts.
- **`npm run verify`** n'a pas été joué, ni par la construction, ni par moi. Le critère « Terminé » de la fiche l'exige :
  l'entrée « Livraisons » le dit, sans annoncer « terminé ».

---

## Ce que j'ai vérifié, et résultats

**Contrôles** (`TMPDIR=…/cf1a/tmp`, dans `wt-cf1a`, sans rien modifier) :
- `npm run typecheck` : code 0 (`…/relecture-1/typecheck.txt`) ;
- `npm run lint:boundaries` : « conformes », code 0 (`…/relecture-1/boundaries.txt`) ;
- `npm run lint:overlaps` : « aucun chevauchement trouvé », code 0 (`…/relecture-1/overlaps.txt`).

**Régressions.** Dans la sonde (`git worktree add` de `HEAD` sous `…/cf1a/sonde-r1`), `npx vitest run
tests/integration/connectors-*.test.ts tests/unit/connectors-*.test.ts tests/unit-web/connectors-*.test.ts
tests/integration/acces-fuites-*.test.ts` donne **40 fichiers, 481 essais verts** (`…/relecture-1/rejeu-connecteurs-acces.txt`).

Pour ne rien écrire dans le dépôt principal, le `node_modules` de la sonde était un dossier de liens sans `.vite`. Le cache de Vitest
est donc resté dans la sonde, et la date du cache du dépôt principal est inchangée.

**e2e (application assemblée).**
- `node scripts/build.mjs` : code 0.
- `node scripts/run-e2e.mjs` sur `connectors-sources`, `connectors`, `connectors-webdav` et `providers` : **6 sur 6 verts**
  (`…/relecture-1/e2e-vert.txt`).
- Electron : l'archive de `…/cf1a/electron-dl` a la somme SHA-256 `3ae7d5bd…555a`. Je l'ai recalculée : elle est identique à
  `node_modules/electron/checksums.json`. Le binaire désarchivé est identique à celui de l'archive (`10a14d05…6564`), et l'archive
  comme le dossier comptent 72 fichiers.

**Sécurité** [V, lecture, et essais rejoués] :
- **Requêtes `GET` seulement.** `readRest` et `probeRest` n'appellent que `exchange(…, 'GET', …)`. `applyRemote` rend la main
  avant tout `remotePut` pour une source, et `applyCore` refuserait encore (`CONFLICT`) tout contenu à écrire sans `expectContent`.
  R-1 exige `GET` quatre fois.
- **Adresses.** Toutes les adresses d'une source, première page comprise, diffèrent de `remote.url` et passent par
  `allowedUrl` avant l'envoi. La racine REST se termine par « / », et la comparaison porte sur le chemin après résolution de
  `..` et de `%2e%2e`. Les redirections ne sont jamais suivies (`transport.ts:86`).
- **Règle d'usage.**
  - `testRemote`, `setPolicy`, `analyseAny`, `run`, `analyseFull` et `applyAny` appellent `assertUsable` avant toute lecture.
  - `inspect` ne lit qu'un fichier local.
  - La règle et la lecture lisent le même `this.usage`.
- **Aucune entrée activable.**
  - Aucune entrée de `src/core/connectors/catalog/*.ts` ne porte de `descriptor`, et `PROVIDED_DESCRIPTORS` est vide.
  - `carddav`, `ldap`, `git` et `feed` ont `implemented: false`.
  - Ni le catalogue, ni `src/core/contracts`, ni une migration, ni `src/core/access/catalog.ts`, ni `docs/CONTRACTS.md`, ni
    `docs/STATUS.md`, ni le registre, ni `docs/DECISIONS.md` ne sont touchés : `git diff --stat 4cd5738a HEAD` sur ces chemins
    est vide.
- **Secret.** Les motifs de `statusProblem` ne reprennent ni corps ni en-tête. Le service masque toute erreur de lecture et de test
  (`scrub`).

**Défauts nommés rejoués par moi** : douze, tous rouges sur leur cas et pour la bonne raison. Le contrôle de types passe pour
chacun, sauf N9. N9 est le défaut de la construction : il remet le service de la tête, qui ne connaît pas `descriptorOf` ; Vitest
le joue quand même, et il est rouge comme annoncé.

| Défaut | Rouge constaté |
|---|---|
| N1 quota dans l'empreinte | `CONFLICT` sur « quota qui baisse », seul rouge |
| N2 borne de 5 000 absente | motif de `planSheetSync` au lieu de celui de la lecture |
| N2b (variante) borne contrôlée seulement en fin de lecture | 10 requêtes au lieu de 6 |
| N3 forme canonique réduite | R-3 b unitaire seul ; le cas de service reste vert (défaut 1) |
| N4 `authorization: Bearer <jeton>` dans le motif d'un 401 | « not to contain 'jeton-essai-4242' » |
| N4b (variante) jeton dans le seul motif du test | rouge sur la sonde du test |
| N5 garde de `run` absente | `reasons` à 2 éléments au lieu de `[SOURCE_MANUAL]` |
| N6 lecture par `exchangeTyped` | R-5 b rouge, avec 5 autres essais |
| N7 (variante étroite) seule une coupure « injoignable » lue comme la fin | R-7 f seul |
| N8 règle 6 absente | les 2 cas de version |
| N9 règle ouverte sans moteur | 30 rouges, dont R-1 et R-2 |
| N10 première synchronisation non signalée | 2 rouges, dont « première synchronisation sensible » |
| e2e R-12 choix rendu sans condition | « Expected −2, Received +3 » |

Sorties : `…/relecture-1/defauts/<id>.txt`, `…/relecture-1/defauts/resultats.jsonl`, `…/relecture-1/defauts-journal.txt` et
`…/relecture-1/defauts/E2E-R12-sans-condition.txt`.

**Corrections du tour 3, point par point.**
- (1) Faite : `quotaRemaining` et `pages` sont hors de l'empreinte (`service.ts:1355-1357`), et N1 est rouge.
- (2) Faite : le cas R-5 a s'arrête sur une borne propre à la lecture (6 requêtes), avant `planSheetSync`. N2 et N2b sont rouges.
- (3) **Incomplète** : voir le défaut 1.
- (4) Faite : R-8 appelle `readRest` et `probeRest` directement, et la garde de `run` est observée par `reasons`. N4, N4b et N5
  sont rouges.
- (5) Faite : « appels observés = requêtes reçues ». N6 est rouge.
- (6) Faite pour la livraison : 54 défauts joués, 54 lignes, toutes rouges, sans doublon (`…/cf1a/defauts/resultats.jsonl`, relu
  par script). Le texte de « Terminé » dans la fiche n'est pas reporté (défaut 8).

**Défauts inventés** (non nommés), avec un essai témoin vert sur le code livré et rouge avec le défaut :

| Défaut | Ce qu'il fait | Essais livrés | Témoin |
|---|---|---|---|
| I1 | motif de `nextPage` lu comme la fin | 105 verts | rouge |
| I2 | page écartée par `skipIf` lue comme vide | 105 verts | rouge |
| I3 | `linked: []` dans le service | 105 verts | rouge |
| I4 | corps des pages gardés | 105 verts | rouge |
| I5 | attentes répétées | 105 verts | rouge |
| I6b | doublon par adresse | 105 verts | rouge |

Le témoin `…/relecture-1/sonde-relecture-r1.test.ts` donne 7 verts sur 7 avec le code livré, deux passages
(`…/relecture-1/temoin-code-livre.txt`).

**Nettoyage.**
- La sonde `…/cf1a/sonde-r1` est retirée (`git worktree remove --force`, puis `prune`). `git worktree list` ne montre plus que le
  dépôt principal et `wt-cf1a`. `/tmp/cf1ar` est retiré.
- `wt-cf1a` est propre, à `fe28be54`. Je n'ai fait aucun commit et n'ai rien modifié dans `wt-cf1a`.
- `/home/user/project-os-desktop` n'a pas été touché, hors la métadonnée de l'arbre de sonde, ajoutée puis retirée comme la
  consigne le demandait.

## Points que je n'ai pas vérifiés [O]

- `npm run check` complet et `npm run verify` : la construction a joué `npm run check` (8 rouges d'environnement, identiques à la
  base) ; je ne l'ai pas rejoué.
- Les 42 autres défauts nommés de la construction : j'ai relu leurs sorties dans `resultats.jsonl`, sans les rejouer.
- Les en-têtes de quota réels de GitHub et de GitLab.
