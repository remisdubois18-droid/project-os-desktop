# Revue indépendante — chantier N (Extensions exécutables), relance 4

Relecteur indépendant, en lecture seule sur le dépôt principal. Moment C ciblé (procédure
`docs/chantiers/controle/PROCEDURE.md`).

## Contexte de la revue

- **Tête examinée** : `origin/claude/chantier-n-extensions-code` = **`5a44bba`**. C'est toujours la dernière tête au
  moment du rapport : aucun commit de compte rendu n'est arrivé après.
- **Tête revue précédemment** : `e9030c8`.
- **Commits de la relance 4** :
  - `275052a` : fusion de la coordination `55974b3`. Son arbre (`c1c46c1`) est identique à la fusion automatique
    `e9030c8` + `55974b3` : N n'a rien résolu à la main ;
  - `bae80ba` : accusé de réception ;
  - `5a44bba` : corrections.
- **Code de N modifié** depuis `275052a` : 5 fichiers (`src`, `tests`), +60/−15, plus la fiche.
- **Coordination** :
  - pendant la revue : `origin/claude/cool-curie-c6snmd` = **`2295ec4`** ;
  - depuis `55974b3`, elle ne change que `REGISTRE_RESPONSABILITES.md` et `LIVRAISONS.md`.
  - en fin de revue, elle a avancé à **`affc8ba`** (publication de la revue R3 de L). Ce commit ne change que 3
    documents de revue, et aucun fichier de N ni `main.ts`. Avec lui, `git merge-tree` reste sans conflit
    (arbre `96996c4`). Les tests n'ont pas été rejoués sur cet arbre.
- **Copies de travail**, toutes supprimées à la fin :
  - `scratchpad/revue-n4` : tête de N ;
  - `/tmp/revue-n4-ubuntu` : tête de N avec `n1-main-wiring.patch` appliqué, pour le parcours non root.

## Verdict

**N peut être intégré en l'état.** Bilan : **0 bloquant, 0 à corriger, 3 mineurs (R4-N-1 à R4-N-3)**.

- **R3-N-1 est corrigé**, et son test échoue si l'on annule la correction.
  - Correction : les accords en vigueur sont examinés quel que soit le paquet. Une version sans code les retire tous,
    trace le motif « version sans code : accords retirés », arrête les exécutions et émet le constat
    `grants_dropped` de niveau « attention ».
  - Test : le chemin W1 (non signée → déclarative signée K → code signé K) n'a plus aucun accord à la version 3 ; un
    nouvel accord explicite est exigé.
  - Le W1 de la relance 3 échoue désormais sur l'assertion qui décrivait le défaut. Il est adapté dans le fichier
    d'essais R4.
- **Autres chemins cherchés : aucun accord repris sans identité commune.** Essais : versions sans code
  intercalées, même clé, désactivation puis réactivation, désinstallation, rétrogradation, perte de signature, clé
  non approuvée, installation interrompue, `grants` ou `keepGrants` sur un paquet sans code.
  - Seule exception, **R4-N-1** : un accord donné par le propriétaire **pendant** l'installation échappe au retrait.
  - Démontré par injection. Aucun tiers ne peut le déclencher. Le défaut existait déjà pour la reconfirmation.
- **Mineurs R3-N-2, R3-N-3 et R3-N-4 : corrigés.**
- **Destination de création hors de l'espace** : `refuseInsideDirectory` est appliqué et testé. Le test échoue si
  l'on annule le contrôle. `paths.ts` n'est pas modifié.
- **Migration `extensions.0002_code` inchangée** : empreinte `878118cc…88ca` vérifiée.
- **Isolation** : `src/main/extension-host/**` n'a pas changé ; `main.ts` n'est pas modifié par N ; le patch N-1
  s'applique.
- **Aucun chevauchement** et **aucun conflit** avec la coordination `2295ec4`.
- **Tests** :
  - `check` vert : 1013 tests ;
  - `verify` vert : 57 e2e ;
  - parcours non root : 2 réussis.

## Bloquant

Aucun.

## À corriger

Aucun.

## Mineurs

### R4-N-1 — Un accord donné pendant l'installation échappe au retrait, puis est repris par le code signé K (démontré par injection ; atteignable par l'interface : lu)

**Où**

- Les accords à retirer sont figés au moment de l'analyse, au début de `install` :
  - `service.ts:553` : `const a = await this.analyze(p.path)` ;
  - `service.ts:579-583` : `dropped` est calculé sur `inspection.existingGrants`.
- La transaction finale ne retire que ces identifiants (`service.ts:705`, `revokeGrantRows(… dropped.map(…))`).
- Entre les deux, l'installation attend : import des méthodes (`studio.importPack`, `:615`), import des modèles,
  contrôles des accords.
- Pendant cette attente, un accord donné par `extensions.grant` à la version **en service** n'est donc ni retiré ni
  soumis à reconfirmation.

**Preuve** (essai X12, `essais-2026-09-28-relance4-N.test.ts.txt`)

1. Installation de la version 1.0.0 : à code, non signée, avec un accord « projet P1 ».
2. Installation de la version 2.0.0 : déclarative, signée par une clé neuve K. Pendant l'appel à `studio.importPack`,
   l'essai injecte `extensions.grant` « tout l'espace » pour la version 1.
3. Après l'installation de la version 2, l'accord « tout l'espace » est toujours en vigueur (`afterV2`).
4. La version 3.0.0 à code, signée K, affiche `need3: false`, `granted3: [true]` et `existing3: ["tout l’espace"]`.
   Elle est installée avec `grants: []` : le code lit la décision du projet voisin (`read: true`).

L'essai X13 montre le même défaut sur une mise à jour à code non signée à reconfirmer, avec `keepGrants: []` :
l'accord injecté pendant l'installation reste en vigueur.

**Portée**

- Aucun tiers ne peut déclencher ce chemin : il faut que le propriétaire accorde lui-même une permission pendant
  l'installation.
- Par l'interface, ce n'est possible (lu, non essayé) que si l'on ferme le dialogue pendant l'installation. Le
  dialogue se ferme avec Échap, le fond ou « Annuler » (`Modal`, `InstallDialog.tsx:218-222`), et l'appel se poursuit
  pendant qu'on ouvre le panneau d'accord.
- La règle « une version sans code retire **tous** les accords » n'est pas tenue dans ce cas. Ce chemin existait déjà
  pour la reconfirmation (relance 2) : ce n'est pas une régression de la relance 4.

**Correction suggérée** (quelques lignes, migration inchangée)

- Dans la transaction finale, relire les accords en vigueur :
  `const now = this.grantRows(id).filter((g) => g.revoked_at === null)`.
- Pour un paquet sans code, les retirer tous. Si une reconfirmation est exigée, retirer tous ceux qui ne sont pas dans
  `keep`.
- Calculer `grantsKept` et `stopRuns` sur cette même liste.
- Autre possibilité : refuser `extensions.grant` pendant l'installation de la même extension.

### R4-N-2 — `keepGrants` accepté puis ignoré pour un paquet sans code ; contrat muet sur ce cas (démontré, lu)

**Où**

- `service.ts:573-575` : `keepGrants` est seulement vérifié contre `existingGrants`.
- `service.ts:579-580` : pour un paquet sans code, tout est retiré.

**Preuve**

- Essai X4 : l'installation d'une version déclarative avec `keepGrants` égal à tous les accords existants est
  **acceptée**, et 0 accord reste en vigueur.
- Essai X5 : pour le même paquet, `grants` est **refusé** (`VALIDATION`, « n'exécute pas de code »). Les deux
  paramètres ne suivent donc pas la même règle.

**Contrat** (`extensions.ts:269-275` et `:356`)

- Le texte ne dit pas que `grantsNeedReconfirmation` vaut toujours `false` pour un paquet sans code.
- Il ne dit pas non plus que `keepGrants` y est ignoré.
- L'interface n'envoie pas `keepGrants` pour un paquet déclaratif (`InstallDialog.tsx:204`) : aucune conséquence
  aujourd'hui.

**À faire** : refuser `keepGrants` non vide pour un paquet sans code, ou l'écrire dans le contrat. Ce texte sert de
base à `docs/CONTRACTS.md`.

### R4-N-3 — Deux comportements du correctif sans test de N (démontré par mutation)

Deux mutations ne font échouer aucun des 110 tests des 5 fichiers `extensions*` de N :

- **M4** : `stopRuns` n'est plus appelé pour un paquet sans code. L'essai X3 du relecteur échoue, lui (exécution non
  arrêtée, attente de 20 s).
- **M5** : `grantsNeedReconfirmation` n'exige plus un paquet à code. Le W1 adapté du relecteur échoue.

Le code est juste : X3 et le W1 adapté réussissent sur `5a44bba`. Il manque seulement des tests. Deux ajouts
suffisent :

- `expect(v2.grantsNeedReconfirmation).toBe(false)` dans le test R3-N-1 ;
- un test « version sans code installée pendant une exécution : exécution arrêtée ».

## Vérifié sans constat

### 1. R3-N-1 : correction réelle, test qui échoue sans elle

**Code** (`service.ts`)

- `:391` : les accords en vigueur sont calculés **quel que soit** `manifest.execution`. Une extension désinstallée
  est exclue ; tous ses accords sont déjà retirés (`:973`).
- `:392-398` : constat `grants_dropped` de niveau **`warning`** (« attention »), avec le nombre d'accords retirés.
- `:406` : `grantsNeedReconfirmation` n'est vrai que pour un paquet à code.
- `:579-583` : un paquet sans code retire **tous** les accords.
- `:709` : motif tracé « version sans code : accords retirés ».
- `:717` : `stopRuns` est appelé avec ce motif.
- L'interface affiche le constat dans la liste des constats, triée « attention » avant « information »
  (`InstallDialog.tsx:21-53`).

**Test de N** (`extensions-code.test.ts:545`) :

- enchaînement non signée (accord) → déclarative signée K → code signé K ;
- le test vérifie : le constat « attention », les accords retirés avec leur motif, aucun accord existant pour la
  version 3, `granted: false`, et une lecture refusée (`permission`).

**Essais R3 rejoués** (fichier sans modification) : **8 réussis, 1 échoué**.

- L'échec est **W1**, sur sa première assertion, qui décrivait le défaut : `expect(i2.existingGrants).toEqual([])`
  reçoit maintenant 1 accord.
- Sorties de W1 :
  - étape 2 : `{"sig":"valid","need":false,"existing":1,"findings":[["warning","grants_dropped"],["info","upgrade"],["info","signature"]]}` ;
  - pendant la version déclarative : `[]` ;
  - étape 3 : `{"need":false,"existing":[],"findings":[…,["warning","permission_new"]]}` ;
  - lecture : `{"ok":false,"error":{"code":"permission",…}}`.
- **Assertions adaptées** dans « W1 (adapté) » du fichier R4 : à l'étape 2, 1 accord existant et le constat
  `grants_dropped` en « attention » ; après l'étape 2, aucun accord ; à l'étape 3, `existingGrants: []` et
  `granted: [false]` ; lecture refusée.
- La « reconfirmation exigée » de la demande prend la forme d'un **nouvel accord explicite** : les accords sont
  retirés dès la version sans code, il n'y a donc plus rien à reconduire à la version 3. C'est conforme à la
  correction demandée (« paquet sans code → accords RETIRÉS »).
- W2 à W8 réussissent, sans changement par rapport à la relance 3.

**Mutations** (`gen/revue-r4-N-mutations.py`, 5 fichiers `extensions*` de N, 110 tests)

| Mutation | Tests en échec |
|---|---|
| M1 : retour à la règle R3 (accords examinés seulement pour un paquet à code) | 1 : le test R3-N-1 |
| M2 : aucun retrait pour un paquet sans code | 1 : le test R3-N-1 |
| M3 : pas de constat `grants_dropped` | 1 : le test R3-N-1 |
| M6 : ancien motif tracé | 1 : le test R3-N-1 |
| M7 : `refuseInsideDirectory` retiré | 1 : le test de destination |
| M8 : désinstallée non exclue | aucun ; mutation équivalente, puisque la désinstallation retire déjà tous les accords (`:973`) |
| M4, M5 | aucun : voir R4-N-3 |

**ADR-N3 (b)** : phrase ajoutée dans `docs/chantiers/N-extensions-code.md:326-331`.

**Migration `extensions.0002_code` inchangée** :

- `migrations.ts` n'a pas changé ;
- `MIGRATIONS_FINGERPRINTS_OUT=…/gen/revue-r4-N-fp.json npx vitest run tests/unit/migrations-frozen.test.ts` :
  **21 réussis** (19 à la relance 3 ; les 2 de plus sont les migrations de K et M venues de la coordination) ;
- `extensions.0002_code` = `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca`, identique à l'empreinte
  attendue.

### 2. Autres chemins cherchés : aucun accord repris sans identité commune

Hors R4-N-1, qui demande une action concurrente du propriétaire :

| Essai | Chemin | Résultat |
|---|---|---|
| X1 | Deux versions sans code intercalées (non signée, puis signée K), puis code signé K | aucun accord ; pas de constat `grants_dropped` trompeur à la 2ᵉ ; lecture refusée |
| X2 | Signée K (2 accords), puis déclarative signée K (même clé) | les 2 accords sont retirés, avec 2 événements `extensions.permission_revoked` au motif « version sans code : accords retirés » |
| X3 | Version sans code installée **pendant** une exécution | exécution `stopped`, motif « version sans code » |
| X4 | Sans code avec `keepGrants` | accepté, 0 accord gardé (R4-N-2) |
| X5 | Sans code avec `grants` | refus `VALIDATION` avant toute écriture ; l'accord de la version 1 reste en vigueur |
| X6 | `extensions.grant` sur une version en service sans code | refus « n'exécute pas de code » |
| X7 | Désactivée : paquet sans code | refus `disabled` |
| X7 | Réactivée, puis sans code | accords retirés |
| X8 | Désinstallée, puis sans code | aucun accord, pas de constat `grants_dropped` |
| X9 | Signée K (accord), puis déclarative **non signée** | refus `publisher_changed` |
| X10 | Déclarative signée par une clé **non approuvée** | refusée ; l'accord de la version en service reste en place (hors champ, comme W3) |
| X11 | Installation sans code **interrompue** (panne de `studio.importPack`), puis code signé K | accord et version en service inchangés, puis `grantsNeedReconfirmation: true` |
| W5 (R3) | Rétrogradation | refus `downgrade` |
| W4 (R3) | Paquet identique après désinstallation | aucun accord retrouvé |
| W3 (R3) | Clé retirée des éditeurs approuvés | refus `publisher_not_approved` |

**Lu dans le code**

- Une version en service sans code ne peut pas recevoir d'accord (`checkGrant`, `service.ts:1049-1050`).
- Une rétrogradation est bloquante (`plan.ts:70`) : aucune version plus ancienne ne redevient la version en service.
- `current_version` et les retraits changent dans la **même** transaction finale (`service.ts:664-715`).
- Conséquence : l'état « version sans code en service avec des accords » ne peut naître que par R4-N-1.

### 3. Mineurs de la relance 3

- **R3-N-2** : commentaires du contrat alignés.
  - `granted` (`extensions.ts:122-125`) : repris sans reconfirmation si le paquet est identique ou signé par la même
    clé, sinon faux.
  - `grantsNeedReconfirmation` (`:269-275`) : règle d'identité complète, paquet sans code compris.
  - `keepGrants` (`:356`) : aligné.
  - Reste une précision, voir R4-N-2.
- **R3-N-3** : branche « réinstallation non signée » retirée (`service.ts:707-711`). Il reste trois motifs, tous
  atteignables :
  - sans code : X2 et le test R3-N-1 ;
  - signé : test « première signature » ;
  - non signé : V6 et le test R2-N-2.
- **R3-N-4** : texte corrigé (`InstallDialog.tsx:142`) : « paquet non signé, ou première signature d'une extension
  installée non signée ». Il est exact pour les cas atteignables. La signature enregistrée invalide (W2) n'est
  atteignable qu'en modifiant la base à la main.

### 4. Destination de création hors de l'espace

- `service.ts:1346` : `refuseInsideDirectory(this.s.info.directory, target, 'Le fichier de l’extension')`. L'appel
  est placé avant tout contrôle d'existence et avant toute écriture.
- Il utilise la règle commune de la coordination : chemins réels, liens résolus, casse ignorée sous Windows.
- `src/backend/util/paths.ts` **n'est pas modifié par N** : blob `6e02dd2`, identique à la coordination.
- **Test** (`extensions-formats.test.ts:101`) :
  - la cible est dans le dossier de l'espace réellement ouvert (`workspacesDir/source`, qui existe) ;
  - le test attend le refus `VALIDATION` « en dehors du dossier de l'espace » et vérifie qu'aucun fichier n'est créé ;
  - mutation M7 : ce test échoue.
- **Autres écritures du module** : uniquement dans le dossier temporaire (`:246`, `:1149`, et l'export des modèles
  vers `tmp`, `:1388`) ou dans le stockage interne (`storeArchive`). L'écriture finale (`:1499`) vise la cible
  contrôlée.

### 5. Isolation

- `src/main/extension-host/**` : **aucun changement** depuis `e9030c8` (`git diff` vide). Les fixtures de l'hôte et
  `extensions-host.spec.ts` n'ont pas changé non plus.
- `webPreferences` est inchangé (`host.ts:146-151`) : `sandbox: true`, `contextIsolation: true`,
  `nodeIntegration*: false`, `webSecurity: true`.
- `src/main/main.ts` :
  - N ne le modifie pas ;
  - sur `5a44bba`, c'est le blob `067be56`, identique à la coordination `55974b3` et `2295ec4` ;
  - le changement depuis `e9030c8` vient de la fusion de la coordination (M).
- `git apply --check gen/n1-main-wiring.patch` : **code 0** sur la tête de N. Le patch a été appliqué pour de bon dans
  `/tmp/revue-n4-ubuntu`.

### 6. Attribution et chevauchements

- `git diff --name-only origin/claude/cool-curie-c6snmd...5a44bba` : **43 fichiers**, les mêmes qu'à la relance 3.
  - **0 hors des fichiers attribués** à N par sa fiche (§ « Fichiers attribués »), vérifié par script ;
  - la relance 4 ne touche que 6 fichiers de N.
- `REGISTRE_RESPONSABILITES.md` : non modifié par N.
- `node scripts/controle/check-overlaps.mjs --chantier N` (assemblage `2295ec4`) a été lancé deux fois : avec le
  registre de la branche N, puis avec celui de la coordination `2295ec4`, copié temporairement.
  - Résultat identique : 0 bloquant nouveau, 0 bloquant connu, 1 point « à examiner » (CH-35, « corrigé sur
    branche ») ;
  - **« aucun chevauchement trouvé »**, code 0.
- `lint:overlaps` dans `npm run check` : « aucun chevauchement trouvé ».

### 7. Fusion à blanc

- `git merge-tree --write-tree origin/claude/cool-curie-c6snmd (2295ec4) 5a44bba` : **sans conflit**, arbre
  `65c4504`.
  - Il ne diffère de la tête de N que par `REGISTRE_RESPONSABILITES.md` et `LIVRAISONS.md`.
  - Les tests de la tête de N valent donc pour le code de la fusion.
- Également sans conflit avec les branches en cours :
  - K `d5b96ea` : arbre `3c95661` ;
  - L `702f4e2` : arbre `6484ab2` ;
  - M `55f52b6` : arbre `41bd5b8`.

## Commandes et résultats

Toutes les commandes sont lancées dans la copie `revue-n4`, tête `5a44bba`, sauf mention contraire.

| Commande | Résultat |
|---|---|
| `MIGRATIONS_FINGERPRINTS_OUT=…/gen/revue-r4-N-fp.json npx vitest run tests/unit/migrations-frozen.test.ts` | 21 réussis ; `extensions.0002_code` = `878118cc…88ca` |
| Essais R3 W1 à W8 (fichier de la relance 3, sans modification) | 8 réussis, 1 échoué : W1, sur l'assertion qui décrivait le défaut (`gen/revue-r4-N-essais-r3.log`) |
| Essais R4 : W1 adapté et X1 à X13 (`essais-2026-09-28-relance4-N.test.ts.txt`) | **14 réussis** ; X12 et X13 décrivent le constat R4-N-1 (`gen/revue-r4-N-essais-r4.log`) |
| 5 fichiers `extensions*` de N (référence avant mutations) | 110 réussis |
| Mutations M1 à M8 (`gen/revue-r4-N-mutations.out`) | M1, M2, M3, M6, M7 : 1 échec chacune, sur le test attendu. M4, M5 : aucun échec (R4-N-3), mais X3 et le W1 adapté échouent. M8 : équivalente |
| `npm run check` | code 0 en 75 s : typecheck vert ; « Frontières d'architecture : conformes » ; « aucun chevauchement trouvé » ; **93 fichiers réussis, 1 ignoré ; 1013 tests réussis, 4 ignorés** |
| `npm run verify` (xvfb, `scripts/run-e2e.mjs`) | code 0 en 345 s. Partie `check` identique à la ligne précédente (1013 réussis, 4 ignorés). e2e : **57 réussis, 1 ignoré** (4,6 min). Le test ignoré est le parcours non root, ignoré en root. `extensions-code.spec.ts`, `extensions.spec.ts` (création depuis l’espace comprise) et le test root de `extensions-host.spec.ts` réussissent |
| `POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (copie `/tmp/revue-n4-ubuntu`, tête `5a44bba` avec `n1-main-wiring.patch` appliqué) | **2 réussis** (19,1 s), code 0. Ce parcours couvre la sonde positive, la suite de sécurité avec le bac à sable actif et les limites. Le harnais construit son propre processus principal (`tests/fixtures/extensions/host-harness`) : le patch appliqué ne change pas ce parcours |
| `node scripts/controle/check-overlaps.mjs --chantier N` (registre de N, puis de `2295ec4`) | « aucun chevauchement trouvé », code 0 ; CH-35 « à examiner » |
| `git merge-tree --write-tree` (coordination `2295ec4` + N ; K, L et M + N) | sans conflit (4 fois) |
| `git apply --check gen/n1-main-wiring.patch` | code 0 |

Le compte rendu de N annonce 1013 tests et 57 e2e : **recompté et confirmé** (1013 réussis, 4 ignorés ; 57 e2e réussis, 1 ignoré). Pour le parcours non root, N l’a lancé avec l’utilisateur `tester` ; ici, avec `ubuntu` : 2 réussis.

## Non vérifié

- Windows et macOS : plateformes non activées.
- R4-N-1 par l'interface (fermer le dialogue pendant une installation longue, puis accorder) : vu seulement à la
  lecture de `Modal` et d'`InstallDialog`. Il est démontré au niveau de l'API, par injection dans `app.call`.
- Fusion à blanc : aucun test n'a été lancé sur l'arbre `65c4504` lui-même. Il ne diffère de la tête de N que par deux
  documents de coordination.
- L'hôte isolé n'a été éprouvé que par son harnais, patch appliqué, et pas dans l'application assemblée lancée à la
  main.

## Demandes au coordinateur

1. **Intégration possible** :
   - figer `extensions.0002_code` à `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca` ;
   - appliquer `gen/n1-main-wiring.patch` (`git apply --check` : code 0) ;
   - passer CH-35 à « résolu » après l'intégration vérifiée ;
   - rejouer le parcours non root (N-3) sur la fusion réelle, patch appliqué, depuis une copie hors de
     `/tmp/claude-0` ;
   - demande 7 de la revue R2 (RC-03) : toujours ouverte.
2. **R4-N-1** : pour les trois mineurs, choisir entre deux options :
   - une relance courte (recalcul des retraits dans la transaction finale, refus de `keepGrants` pour un paquet sans
     code, deux tests) ;
   - une consignation comme écarts connus, à reprendre après l'intégration.

   Le cas R4-N-1 n'est pas exploitable par un tiers : il demande une action concurrente du propriétaire.
3. **`docs/CONTRACTS.md`** (demande 5 de la revue R2) : reprendre le texte du contrat de `extensions.ts`, en y ajoutant
   la précision de R4-N-2 : paquet sans code, `grantsNeedReconfirmation` faux, `keepGrants` sans effet ou refusé.

---

Rapport de l'agent de revue indépendant (lecture seule). Copies de travail supprimées. Essais dans
`gen/essais-2026-09-28-relance4-N.test.ts.txt` ; journaux dans `gen/revue-r4-N-*`.
