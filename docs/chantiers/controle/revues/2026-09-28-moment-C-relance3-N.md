# Revue indépendante — chantier N (Extensions exécutables), relance 3

Relecteur indépendant, lecture seule sur le dépôt principal. Moment C ciblé (procédure `docs/chantiers/controle/PROCEDURE.md`).

- Tête examinée : `origin/claude/chantier-n-extensions-code` = **`e9030c8`**. C'est toujours la dernière tête au moment
  du rapport : aucun commit de compte rendu n'est arrivé après.
- Tête précédente revue : `2bbf24a`.
- Commits de la relance 3 : `adab696` (fusion de la coordination `21af024`), `5f95998` (accusé de réception),
  `e9030c8` (corrections).
- Code modifié par N depuis `5f95998` : 10 fichiers, +185/−19.
- Base de coordination :
  - N a été construit sur `21af024` ;
  - pendant la revue, la coordination a avancé à **`d705e04`** (intégration de M) ;
  - les contrôles de chevauchement et la fusion à blanc ont été faits sur **`d705e04`** ;
  - en fin de revue, la coordination a encore avancé à `fa2a2db` (moment A des missions 2). Ce commit ne touche aucun
    fichier de N, ni `main.ts`. Avec lui : `git merge-tree` sans conflit (arbre `429eac5`) et
    `check-overlaps --chantier N` conclut « aucun chevauchement trouvé » (code 0). Les tests n'ont pas été rejoués sur
    cet arbre.
- Copies de travail, toutes supprimées à la fin :
  - `scratchpad/revue-n3` : tête de N ;
  - `scratchpad/revue-n3-fusion` : fusion à blanc ;
  - `/tmp/revue-n3-ubuntu` : essai non root (voir « Commandes et résultats »).

## Verdict

**À corriger avant intégration.**

- **R2-N-1 : corrigé pour le cas visé, avec son test**. Ce test échoue si l'on annule la correction.
- Un chemin voisin reste ouvert : **R3-N-1**, démontré par l'essai W1.
  1. La version 1 est une extension à code non signée, avec des accords.
  2. Une version **déclarative** (sans code) est signée par une clé neuve K. Elle ne présente et ne traite aucun
     accord.
  3. Une version à code signée par K arrive ensuite : elle garde les accords sans reconfirmation. Le nouveau code lit
     une décision du projet voisin.

  Le cas relève de la même famille que R2-N-1 : aucune identité commune avec le consentement, et aucune
  reconfirmation. La correction est courte et ne touche pas la migration.
- **R2-N-3 : appliqué comme décidé**. Un paquet identique garde les accords. Test présent, qui échoue si l'on annule la
  correction.
- **Mineurs R2-N-2, R2-N-4, R2-N-5, R2-N-6 et R2-N-7 : corrigés**.
  - R2-N-2, R2-N-4 et R2-N-7 ont chacun un test qui échoue si l'on annule la correction.
  - R2-N-5 est vérifié par lecture et par une reproduction de la condition dans Node ; aucun test ne peut produire le
    message en cause depuis le Worker.
  - R2-N-6 est couvert par l'e2e non root.
- **Migration `extensions.0002_code` inchangée** : empreinte `878118cc…88ca` vérifiée.
- **Isolation** : aucune régression. Le seul changement ajoute un contrôle plus strict ; `src/main/main.ts` n'est pas
  modifié par N.
- **Aucun chevauchement** et **aucun conflit** avec la coordination `d705e04`.
- Tests :
  - `npm run check` : vert ;
  - `npm run verify` : vert (866 tests, 54 e2e) ;
  - parcours positif de l'hôte isolé, avec l'utilisateur non root `ubuntu` : 2 réussis, sur la tête de N et sur la
    fusion à blanc ;
  - fusion à blanc avec `d705e04` : `check` vert (968 tests) et e2e complets (57 réussis).
- Bilan : **0 bloquant, 1 à corriger (R3-N-1), 3 mineurs (R3-N-2 à R3-N-4)**.

## Bloquant

Aucun.

## À corriger

### R3-N-1 — Accords repris sans identité commune par un détour : version déclarative signée par une clé neuve, puis version à code signée par la même clé (démontré)

- **Où** :
  - `src/backend/modules/extensions/service.ts:390` :
    `const existingGrants = row && manifest.execution ? … : []`. Pour un paquet **sans `execution`**, les accords en
    vigueur ne sont ni présentés, ni reconduits, ni retirés. `grantsNeedReconfirmation` vaut donc `false` et
    `dropped` est vide (`:570`). Les accords restent en vigueur sous une version déclarative signée par K ;
  - `service.ts:394-398` : la version suivante, signée par K, compare sa clé à celle de la version **en service**
    (déclarative, K). `sameKey` est vrai et les accords sont gardés ;
  - `checkSignature` (`service.ts:456-462`) ne voit aucun changement d'éditeur. La version 1 n'étant pas signée, rien
    n'est à comparer.
- **Preuve** (essai W1, `essais-2026-09-28-relance3-N.test.ts.txt`) :
  1. Installation de la version 1.0.0 à code, non signée, avec l'accord `data.read` « tout l'espace ».
  2. Inspection de la version 2.0.0 déclarative (une méthode, aucune `execution`), signée par une clé **neuve** K
     (« Éditeur inconnu ») :
     - résultat : `{"sig":"valid","need":false,"existing":0,"findings":[["info","upgrade"],["info","signature"]],"installable":true}` ;
     - après installation, l'accord « tout l'espace » est toujours en vigueur.
  3. Inspection de la version 3.0.0 à code signée par K :
     - résultat : `{"sig":"valid","need":false,"existing":["tout l’espace"],"findings":[["info","upgrade"],["info","signature"],["info","code"]]}` ;
     - installation avec `grants: []` et sans `keepGrants` : l'accord est gardé ;
     - le nouveau code lit la décision du projet voisin : `{"ok":true,"data":{"id":<décision voisine>,…}}`.
  4. Témoin W1b : la même chaîne **sans** l'étape déclarative donne `grantsNeedReconfirmation: true`. La correction
     R2-N-1 est donc bien en place ; c'est l'étape déclarative qui la contourne.
- **Pourquoi c'est un écart** :
  - La lettre de la demande R2-N-1 est respectée à l'étape 3 : la version en service est signée valide, avec la même
    clé.
  - Son intention ne l'est pas. L'accord a été donné sous une version **sans identité**, et la clé K n'a jamais été
    rattachée à ce consentement. R-29 (« aucune élévation silencieuse ») et la décision de la coordination (« aucune
    identité à comparer ⇒ reconfirmation ») ne sont pas tenues.
  - Aucune des deux inspections n'émet d'avertissement ; les constats sont tous de niveau « info ».
  - Le coût pour un tiers se réduit à faire installer deux paquets au lieu d'un.
- **Correction suggérée**, sans changer la migration :
  - traiter les accords en vigueur quel que soit `manifest.execution` ;
  - pour un paquet **sans code**, les retirer et les tracer (par exemple « version sans code : accords retirés »),
    avec `stopRuns`. Autre possibilité : appliquer la même règle de reconfirmation, mais l'interface devrait alors
    afficher le bloc « Reconduire » pour un paquet déclaratif ;
  - ajouter le test « non signée (accord) → déclarative signée K → code signé K : reconfirmation exigée » ;
  - ajouter une phrase à l'ADR-N3 (b) ;
  - avertir dans l'inspection, par un constat de niveau « attention » : l'interface n'affiche le bloc d'accord que pour
    un paquet à code (`InstallDialog.tsx:272`).
- **Faisabilité vérifiée** par une esquisse locale de 2 lignes, annulée ensuite :
  - calculer `existingGrants` sans condition ;
  - écrire `grantsNeedReconfirmation = existingGrants.length > 0 && (!manifest.execution || (!identicalPackage && !sameKey))`.

  Résultat sur les 6 fichiers `extensions*` et les essais R3 : 116 réussis. Le seul échec est W1, sur son assertion
  qui décrit le défaut. Aucun test existant ne casse et la migration n'est pas touchée.

## Mineurs

- **R3-N-2 — Commentaires du contrat restés sur l'ancienne règle** (lu).
  - `src/core/contracts/api/extensions.ts:266-270` dit : « paquet non signé : aucune identité à comparer … Une mise à
    jour signée par la même clé les garde ». La règle est désormais la suivante :
    - identité commune avec la **version en service** ;
    - première signature soumise à reconfirmation ;
    - paquet identique : accords gardés.
  - `:122` (`granted`) : « vrai si un accord en vigueur existe déjà ». Il vaut désormais `false` dès qu'une
    reconfirmation est exigée (`service.ts:402`).
  - `:351` (`keepGrants`) : « mise à jour non signée ». Il s'applique aussi à une première signature.
  - Ces commentaires servent de texte au contrat à inscrire dans `docs/CONTRACTS.md` (demande 5 de la revue R2).
- **R3-N-3 — Motif « réinstallation non signée » inatteignable pour une extension à code** (lu, et mutation M8 sans
  effet).
  - Où : `service.ts:698`.
  - Raisonnement :
    - une réinstallation porte la même version ;
    - un contenu différent est refusé (`version_content_changed`) ;
    - un contenu identique garde les accords (R2-N-3) ;
    - après une désinstallation, il n'y a plus d'accord.
  - La branche ne s'exécute donc jamais, et aucun test ne la couvre : remplacer ce motif par un autre ne fait échouer
    aucun test.
  - Sans risque. À retirer ou à garder comme défense, au choix de N.
- **R3-N-4 — Texte de l'interface : « autre clé »** (lu).
  - `InstallDialog.tsx:142` cite « non signé, première signature ou autre clé ».
  - Une autre clé face à une version en service signée valide est refusée (`publisher_changed`). Ce cas ne s'affiche
    donc que si la signature enregistrée n'est pas valide (W2, simulé en base).
  - Sans conséquence. Signalé pour exactitude.

## Vérifié sans constat

### Point 1 — R2-N-1, première signature

- **Code** (`service.ts:394-402`) :
  - `inService` n'est cherchée que si l'extension n'est pas désinstallée ;
  - `sameKey` exige une version en service signée valide **et** la même empreinte que le paquet ;
  - `grantsNeedReconfirmation = existingGrants.length > 0 && !identicalPackage && !sameKey` ;
  - `permissionRequests[].granted` passe à faux quand une reconfirmation est exigée.
- **Motif tracé** : « mise à jour signée sans identité commune avec la version installée : accord non reconfirmé ».
- **Texte de l'interface** : « Ce paquet n'a aucune identité commune avec la version installée … ».
- **V4 rejoué tel quel** : il **échoue désormais sur l'assertion qui décrivait le défaut** (`expected true to be false`) :
  - inspection : `need: true` ;
  - après installation, aucun accord en vigueur ;
  - le nouveau code est refusé (`permission`).
- **Mutations**, chacune testée sur les 4 fichiers `extensions*`, soit 104 tests :
  - M1 (retour à l'ancienne règle : toute signature valide dispense) : 1 test échoue, « non signée puis PREMIÈRE
    signature » ;
  - M2 (`granted` non remis à faux) : ce même test échoue.

### Point 2 — R2-N-3, paquet identique

- **Code** : `identicalPackage = inService?.sha256 === archive.checksum`. C'est l'empreinte de l'archive entière, et
  une extension désinstallée est exclue.
- **V7 rejoué** : accords gardés (`[["tout l’espace",null]]`), `need: false`.
- **Mutation M3** (paquet identique non pris en compte) : le test « réinstallation du paquet IDENTIQUE » échoue.

### Point 3 — Mineurs de la revue R2

- **R2-N-2** :
  - `stopRuns` est appelé après la transaction dès qu'un accord est retiré (`service.ts:704`) ;
  - V9 rejoué : `stopped` ;
  - mutation M4 : le test « accords non reconduits pendant une exécution » échoue ;
  - ADR-N2 mise à jour.
- **R2-N-4** :
  - `permission_new` n'apparaît plus après une désinstallation, et son texte est reformulé (« sans accord en vigueur…
    les appels qui en dépendent sont refusés ») ;
  - « déjà installée » est remplacé après une désinstallation ; V8 rejoué : « a déjà été installée dans cet espace
    (extension désinstallée depuis) » ;
  - « déjà accordée » n'est plus affiché quand une reconfirmation est exigée (`granted: false`) ;
  - mutations M5 et M6 : le test « après désinstallation » échoue ;
  - e2e du bloc « Reconduire » ajouté (`tests/e2e/extensions-code.spec.ts:104-118`) : portée affichée, reconduction,
    accord gardé. Exécuté dans `npm run verify` (voir les chiffres).
- **R2-N-5** :
  - après l'analyse, `bytes > maxMessageBytes && message?.kind !== 'done'` entraîne `limit` (`host.ts:246`) ;
  - reproduction de la condition dans Node avec les limites réelles :
    - texte `{"kind":"done","kind":"call",…}` de 200 Kio : refusé (`limit`, contrôle après l'analyse) ;
    - `done` de 150 Kio : accepté ;
    - `call` de 1 Kio : accepté ;
  - essai du harnais : 150 Kio accepté et 300 Kio refusé (`extensions-host.spec.ts:145-146`). Voir l'e2e non root.
- **R2-N-6** : ADR-N1 reformulée : les origines opaques font la séparation, le vidage de la session n'est qu'une défense
  supplémentaire. L'e2e exige `done === 4` (`extensions-host.spec.ts:142`).
- **R2-N-7** :
  - sous une portée « objet », tout refus de `items.list` reçoit `unavailable`, avec le message constant `UNAVAILABLE`
    (`broker.ts:67`) ;
  - V3 rejoué : les 5 réponses sont identiques, y compris la liste du projet de l'objet refusée au compte ;
  - W8 (portée « objet » mêlée à une portée « type », mode équipe) : les listes P2, P2 limitée aux actions, P1 limitée
    aux décisions et projet inexistant donnent la même réponse ; la liste P1 ne rend que l'action couverte ;
  - mutation M7 : le test « portée objet » échoue ;
  - ADR-N2 précisée.

### Point 4 — Migration

- `migrations.ts` n'a pas changé depuis `4f8d22e`.
- `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` : 19 réussis ;
  `extensions.0002_code` = `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca`, identique à
  l'empreinte attendue.

### Autres chemins cherchés : sans reprise d'accord

| Essai | Chemin | Résultat |
|---|---|---|
| V5 | Mise à jour signée par une **autre clé** (K1, puis K2) | refus `publisher_changed` |
| W2 | Version en service à signature enregistrée **invalide** (simulée en base), mise à jour signée | `need: true` |
| W3 | Clé **retirée des éditeurs approuvés**, mise à jour signée par cette clé | refus `publisher_not_approved` ; l'accord reste en place pour la version en service, ce qui est hors du champ du point |
| W4 | Signée K, **désinstallée puis réinstallée à l'identique** | aucun accord retrouvé, `granted: [false]` |
| V6 | Non signée, désinstallée puis réinstallée | aucun accord retrouvé |
| W5 | **Rétrogradation**, extension active ou désinstallée | refus `downgrade` dans les deux cas |
| W6 | Paquet identique d'une extension **désactivée** | refus `disabled` ; la réinstallation ne réactive rien |
| W7 | Témoin : mise à jour signée par la même clé | accords gardés, `granted: [true]` |

Interruption d'installation, lue dans le code : les accords ne sont retirés ou gardés qu'à la transaction finale. La
version en service (`current_version`) ne change qu'à ce moment. Une installation interrompue ne crée donc aucun
chemin.

### Rejeu des essais V1 à V10 (revue R2)

Fichier rejoué sans modification, sous un nom `.test.ts` : **9 réussis, 1 échoué**. L'échec est V4, voulu : son
assertion décrivait le défaut R2-N-1.

| Essai | Résultat |
|---|---|
| V1 | 0 `access.denied` créé |
| V2 | 0 `access.denied` créé |
| V3 | 5 réponses identiques (R2-N-7 corrigé) |
| V5 | `publisher_changed` |
| V6 | motifs « extension désinstallée », puis « mise à jour non signée : accord non reconfirmé » |
| V7 | accords gardés |
| V8 | nouveau message |
| V9 | `stopped` |
| V10 | un seul `run_failed` |

### Isolation

- Depuis `2bbf24a`, `src/main/extension-host/**` n'a changé que par `host.ts`, avec +5 lignes. C'est un contrôle
  supplémentaire, qui ne relâche rien.
- `webPreferences` est inchangé : `sandbox: true`, `contextIsolation: true`, `nodeIntegration*: false`,
  `webSecurity: true`.
- Sont aussi inchangés : `probe.ts`, `sandbox-page.ts` et `WEAKENING_SWITCHES`.
- `src/main/main.ts` :
  - aucun commit de N ; il vaut le blob `de830f1`, celui de la coordination `21af024` ;
  - la coordination `d705e04` l'a modifié (M : refus des permissions du navigateur), et la fusion à blanc garde sa
    version `067be56` ;
  - `gen/n1-main-wiring.patch` s'applique encore sur `d705e04` (`git apply --check` : code 0).

### Attribution et chevauchements

- `git diff --name-only origin/claude/cool-curie-c6snmd...origin/claude/chantier-n-extensions-code` : **43 fichiers**,
  tous dans les fichiers attribués à N par sa fiche (« Fichiers attribués »). Le seul nouveau fichier de la relance 3
  est `tests/security/extensions/resultat.js`, couvert par `tests/security/extensions/**`.
- La fusion `adab696` n'ajoute rien hors du périmètre de N. Les commits `5f95998` et `e9030c8` ne touchent que des
  fichiers de N.
- `check-overlaps --chantier N` (assemblage `d705e04`), avec le registre de la branche de N **et** avec celui de la
  coordination `d705e04` :
  - 0 bloquant nouveau, 0 bloquant connu ;
  - 1 point « à examiner » : CH-35, « corrigé sur branche » ;
  - **verdict « aucun chevauchement trouvé »** ; code de sortie 0.
- Dans `npm run check`, `lint:overlaps` conclut aussi « aucun chevauchement trouvé ».
- La branche de K (`9f89b97`) ne change ni `scopeCovers`, ni `intersectScope`, ni `scopeText`, ni `AccessScope`,
  qu'utilise N.

### Fusion à blanc

- `git merge-tree --write-tree origin/claude/cool-curie-c6snmd (d705e04) origin/claude/chantier-n-extensions-code` :
  **sans conflit** (arbre `f535c89`).
- Également sans conflit : `21af024` + N (arbre `fe6b629`), K `9f89b97` + N et L `7c0d97e` + N.
- Arbre de fusion avec `d705e04` (`f535c89`), posé dans une copie :
  - `npm run check` vert : 89 fichiers réussis, 1 ignoré ; 968 tests réussis, 4 ignorés ;
  - e2e complets : 57 réussis, 1 ignoré ;
  - parcours non root de l'hôte isolé : 2 réussis ;
  - essais R3 : 9 réussis, et le constat W1 est identique après la fusion.

## Commandes et résultats

| Commande (copie `revue-n3`, tête `e9030c8`, sauf mention) | Résultat |
|---|---|
| `MIGRATIONS_FINGERPRINTS_OUT=…/gen/fp-n3.json npx vitest run tests/unit/migrations-frozen.test.ts` | 19 réussis ; `extensions.0002_code` = `878118cc…88ca` |
| Essais V1 à V10 (`essais-2026-09-28-relance2-N`, sans modification) | 9 réussis, 1 échoué (V4, l'échec voulu) |
| Essais R3 W1 à W8 (`essais-2026-09-28-relance3-N.test.ts.txt`) | 9 réussis (W1 décrit le constat R3-N-1) |
| Mutations M1 à M8 (`gen/revue-r3n-mutations.py`, 4 fichiers `extensions*`, 104 tests) | M1 à M7 : 1 échec chacune, sur le test attendu ; M8 : aucun échec (R3-N-3) |
| `npm run check` | typecheck vert ; « Frontières d'architecture : conformes » ; « aucun chevauchement trouvé » ; **83 fichiers réussis, 1 ignoré ; 866 tests réussis, 4 ignorés** (1 min 34 s) |
| `npm run verify` (xvfb, `scripts/run-e2e.mjs`) | code 0 en 6 min 21 s : partie `check` identique à la ligne précédente (866 réussis, 4 ignorés) ; e2e : **54 réussis, 1 ignoré** (4,6 min). Le test ignoré est le parcours non root, ignoré en root. `extensions-code.spec.ts` réussit, bloc « Reconduire » compris |
| `POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` | Depuis `scratchpad/revue-n3` : 1 réussi, 1 échoué (« Compte rendu absent (statut 126) »). Cause : `/tmp/claude-0` revient en `drwx------` ; c'est l'environnement, pas le code. Rejoué depuis une copie temporaire `/tmp/revue-n3-ubuntu` (tête `e9030c8`, lisible par `ubuntu`) : **2 réussis** (18,9 s). Ce parcours couvre `done === 4`, les tailles 150 Kio acceptée et 300 Kio refusée, la coupure par la session et les essais `import()` |
| `node scripts/controle/check-overlaps.mjs --chantier N`, avec le registre de N puis celui de `d705e04` | « aucun chevauchement trouvé » (code 0), CH-35 « à examiner » |
| `git merge-tree` (coordination `d705e04` + N) | sans conflit |
| Fusion à blanc `d705e04` + N (arbre `f535c89`) : `npm run check`, `npm run test:e2e`, parcours non root, essais R3 | `check` : typecheck vert, frontières conformes, « aucun chevauchement trouvé », **89 fichiers réussis, 1 ignoré ; 968 tests réussis, 4 ignorés**. e2e : **57 réussis, 1 ignoré** (5,2 min). Parcours non root : **2 réussis** (20,2 s). Essais R3 : 9 réussis (W1 inchangé) |
| `git apply --check gen/n1-main-wiring.patch` (sur la fusion à blanc) | code 0 |

## Non vérifié

- Windows et macOS : plateformes non activées.
- Le détournement de R2-N-5 (clé `kind` en double) n'est pas productible depuis le Worker. Il n'a été vérifié que par
  lecture et par la reproduction de la condition dans Node, pas dans Electron.
- Fusion à blanc : elle n'inclut pas `gen/n1-main-wiring.patch`. L'hôte isolé n'a été éprouvé que par son harnais, pas
  dans l'application assemblée.
- Le compte rendu de N annonce 866 tests et 54 e2e : **recompté et confirmé** sur la tête de N.

## Demandes au coordinateur

1. **R3-N-1** : demander à N une correction courte, avec son test, avant l'intégration. Sans correction, consigner
   l'écart « accords repris par une version déclarative signée par une clé neuve ». La migration n'a pas à changer :
   les accords en vigueur sont retirés ou reconduits quand le paquet n'a pas de code.
2. **R3-N-2** : faire corriger les commentaires du contrat (`extensions.ts:122`, `:266-270`, `:351`) dans la même
   relance. Ils servent de texte à `docs/CONTRACTS.md` (demande 5 de la revue R2). Y ajouter la règle
   d'identité : version en service, première signature, paquet identique.
3. **Intégration** (inchangé depuis la revue R2) :
   - figer `extensions.0002_code` à `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca` ;
   - appliquer `gen/n1-main-wiring.patch`, qui s'applique encore sur `d705e04` après le changement de `main.ts` par M ;
   - passer CH-35 à « résolu » ;
   - demande 7 de la revue R2 (RC-03) : toujours ouverte.
4. **N-3** : le parcours positif non root a réussi sur la tête de N et sur la fusion à blanc avec `d705e04` (2 réussis
   chaque fois). Le rejouer sur la fusion d'intégration réelle, patch N-1 appliqué. Dans cet environnement, le lancer
   depuis une copie hors de `/tmp/claude-0`, qui revient en `drwx------`.

---

Rapport de l'agent de revue indépendant (lecture seule). Copies de travail supprimées ; essais dans
`gen/essais-2026-09-28-relance3-N.test.ts.txt` ; journaux dans `gen/r3-*.log` et `gen/revue-r3n-mutations.out`.
