# Revue indépendante — relance 2 du chantier M (Fournisseurs), moment C — 2026-09-28

- **Relue** : branche `origin/claude/chantier-m-fournisseurs`, tête `3ccf5bb` (commits de relance `d366ad3` pour le
  code et les tests, `3ccf5bb` pour la fiche ; fusion de la coordination `9b383ff` ← `cc752ce`).
- **Diff relu** : `git diff 98c46ee..3ccf5bb`, dont 22 fichiers modifiés par `d366ad3` (+410 / −107). Le reste du
  diff provient de la fusion de `cc752ce` : documents de coordination. `git diff cc752ce 3ccf5bb` ne contient que des
  fichiers de l'attribution de M.
- **Assemblage de référence** : `origin/claude/cool-curie-c6snmd` `336c731`.
- **Mode** : lecture seule.
  - Arbre temporaire `scratchpad/rev-M2` (tête `3ccf5bb`) : créé, puis supprimé (`git worktree remove`).
  - Aucun fichier du dépôt modifié. `git status` de l'arbre principal : vide.
  - Sondes publiées à côté de ce rapport par la coordination : `essais-2026-09-28-relance2-M.test.ts.txt`.

## VERDICT : R1-M-1 et R1-M-2 corrigés et démontrés ; aucun bloquant, rien « à corriger » ; aucun chevauchement

- **R1-M-1** (sécurité) : **corrigé**.
  - Le secret est lié, dans la valeur du coffre, à son origine et, pour WebDAV, à son identifiant.
  - À chaque usage, un secret lié ailleurs n'est **jamais envoyé** (tous les points d'envoi réseau de M passent par
    `secretOf` ou `secretFor`).
  - Reproduit sur deux applications, donc deux coffres, sur le même espace. Scénarios rejoués : changement d'hôte, du
    seul port, https→http, http→https, de l'identifiant ; restauration d'une sauvegarde à une autre adresse ; valeurs
    du coffre au format d'avant la relance. Dans tous les cas, **aucune requête n'est partie avec un secret**
    (serveurs simulés qui enregistrent les en-têtes).
- **R1-M-2** : **corrigé**.
  - Le serveur simulé reçoit `Bearer <jeton>` sur PROPFIND, GET et PUT.
  - Le jeton est absent de l'espace, de la sauvegarde, de l'export et de l'historique.
- **Mineurs R1-M-3 à R1-M-12** : traités.
  - Restent trois lacunes de test ou de précision, sans effet démontré sur le produit (R2-M-1 à R2-M-3).
  - Restent aussi des observations mineures (R2-M-4 à R2-M-7).
- **Chevauchements** : aucun.
  - `check-overlaps --chantier M`, lancé depuis l'assemblage `336c731` : « aucun chevauchement trouvé », avec CH-36 « à
    examiner » (corrigé sur la branche).
  - Aucun fichier de M n'est modifié par K (`3125df3`), L (`7af3f22`) ni N (`2bbf24a`).
  - Fusion à blanc sans conflit avec l'assemblage et avec chacun de K, L et N.
- **Recommandation** : M est intégrable en l'état. R2-M-1 à R2-M-3 sont à confier à une mission ultérieure, ou à
  consigner en limites.

## Vérifications exécutées (faits)

1. **Tests ciblés sur `3ccf5bb`** (vitest seulement, pas d'e2e) : **12 fichiers, 211 réussis, 1 ignoré**, code de
   sortie 0.
   - Fichiers : `tests/unit/providers`, `connectors`, `connectors-policy`, `secrets`, `migrations-frozen` et
     `formats-matrix` ; `tests/integration/providers`, `providers-simulated`, `connectors`, `connectors-webdav`,
     `connectors-formats` et `secrets-context`.
   - Le test ignoré est attendu : `migrations-frozen.test.ts:85`, `skipIf(!MIGRATIONS_FINGERPRINTS_OUT)`.
   - Journal : `gen/r2m-vitest.log`.
2. **Contrôles statiques** :
   - `npm run typecheck` : conforme (code 0, `gen/r2m-typecheck.log`) ;
   - `node scripts/check-boundaries.mjs` : « Frontières d'architecture : conformes. »
3. **`node scripts/controle/check-overlaps.mjs --chantier M`** :
   - **dans l'arbre de M** (registre de sa branche, CH-36 « à résoudre ») : 0 bloquant nouveau, 1 bloquant connu (CH-36),
     0 à examiner, 0 information. Verdict « chevauchement à résoudre » (`gen/r2m-overlaps.log`) ;
   - **dans l'arbre de l'assemblage** `336c731` (registre à jour, CH-36 « corrigé sur branche ») : 0 bloquant nouveau,
     0 bloquant connu, 1 à examiner (CH-36), 0 information. Verdict « **aucun chevauchement trouvé** » ;
   - la fiche rapporte un verdict « vérification incomplète », lié à l'absence des branches A à H dans son environnement
     (R1-M-8 : sortie exacte rapportée, environnement différent ; aucune action).
4. **Sondes** (`essais-2026-09-28-relance2-M.test.ts.txt`) : **20 sur 20 réussies**. Montage :
   - poste A : `BackendApp` avec un `MemorySecretStore` inspectable ;
   - poste B : `env.makeApp()`, donc un autre coffre ;
   - même dossier d'espace ;
   - deux serveurs WebDAV simulés et deux serveurs d'assistants simulés (ports différents), qui enregistrent les en-têtes.
5. **Mutations** (fichier rétabli après chaque essai) :
   - **liaison neutralisée** (`secret-binding.ts:38`, condition d'origine et d'identifiant remplacée par `false`) :
     3 tests du dépôt échouent, dont les deux « R1-M-1 » (fournisseur et WebDAV). **La correction est bien prouvée.**
   - **relecture sans ETag retirée** avant l'écriture (`remote.ts:107`) : le test « R1-M-5 » échoue. **Prouvé.**
   - **remise en état sans ETag jamais faite** (`remote.ts:125`, condition forcée à vrai) : **les 76 tests connecteurs
     réussissent** (voir R2-M-1).
   - **identifiant WebDAV retiré de la liaison** (`connectors/service.ts:301`, `:307`, `:345`) : **les 76 tests
     connecteurs réussissent** ; la sonde S1e échoue (voir R2-M-2).
6. **Migrations** : `providers.0001_init` et `connectors.0002_transport_politique`, inchangées depuis la mission 1.
   - `git log` des deux fichiers : `917b778` et `a7c16f9` seulement ;
   - `git diff 98c46ee..3ccf5bb` : vide ;
   - `connectors.0001_init` est inchangée depuis `57ec3b9` (J), et son empreinte est figée.

## Bloquant

Aucun.

## À corriger

Aucun.

## Mineurs

### R2-M-1 — Remise en état sans ETag : la branche « fichier inchangé → version précédente remise » n'est pas testée

**Où** : `src/backend/modules/connectors/remote.ts:121-138` (`remoteRestore`, relecture ajoutée par R1-M-4).

**Preuve** :
- **Mutation** : `if (true)` à la place de la comparaison (`remote.ts:125`), c'est-à-dire ne jamais remettre en état
  sans ETag. Résultat : `connectors-webdav`, `connectors` et `connectors-formats` passent tous (**76 sur 76**). Le seul
  test sans ETag de la remise en état (`connectors-webdav.test.ts:532`, « R1-M-4 ») ne couvre que la branche négative.
- **Le code fonctionne** (sonde S6, serveur sans ETag) :
  - le projet est modifié pendant le PUT ;
  - requêtes : `GET, GET, PUT, GET, GET, GET, PUT, GET, PUT` ;
  - le fichier distant est égal à la version précédente, et le message est « rien n'a été modifié ».

**Résidu cosmétique de R1-M-5** : le titre de `connectors-webdav.test.ts:251` dit encore « modification concurrente
détectée ». Ce test n'en fait aucune ; le chemin est désormais prouvé par le test de la ligne 516.

**Correction** :
- ajouter le cas positif (la sonde S6 convient) ;
- renommer le titre de la ligne 251 (par exemple « relecture avant écriture, fichier inchangé : écrit »).

### R2-M-2 — Liaison à l'identifiant WebDAV : prouvée seulement par un test unitaire de la fonction pure

**Où** : `src/backend/modules/connectors/service.ts:301`, `:307` et `:345`. L'identifiant y est passé à
`readBoundSecret` et à `bindSecret`.

**Preuve** :
- **Mutation** : `''` à la place de `remote.username ?? ''` aux trois endroits. Résultat : **76 sur 76** tests connecteurs
  réussis.
  - `tests/unit/providers.test.ts:269` ne teste que `readBoundSecret` ;
  - le test m2 (`connectors-webdav.test.ts:443`) couvre l'effacement sur le **même** poste, pas la liaison.
- **Le code fonctionne** (sonde S1e) : le poste B change l'identifiant `alice → bob` ; le poste A obtient
  `hasSecret: false, secretToReEnter: true`, et aucun en-tête `Authorization` n'est reçu. Sous la mutation, S1e échoue.

**Effet si la liaison régressait** : le mot de passe d'alice partirait vers le **même** serveur pour le compte bob. Il
n'y a pas de fuite vers un autre hôte.

**Correction** : ajouter le cas « identifiant changé sur un autre poste » au test « R1-M-1 » de
`connectors-webdav.test.ts:475`.

### R2-M-3 — « Tracé » : côté connecteur, le refus « secret lié à une autre adresse » n'est conservé nulle part

**Où** :
- `connectors/service.ts:1015` : `applyRemote` lève une erreur avant `recordFailure` ;
- `service.ts:360-372` : `testRemote` n'est pas conservé ;
- `run` rend `sync: null`.

**Preuve (sonde S8)** :
- le poste B change le serveur ; sur A, le test de connexion, `connectors.run` et `connectors.apply` sont refusés ;
- ensuite, seul l'événement `updated` du poste B figure dans l'historique ; `connectors.syncs` rend `[]` ;
- **côté fournisseur**, le refus est conservé : l'étape « Clé » figure dans le dernier test (`provider_tests`,
  sonde S5a).

**Écart avec la fiche** : « refus lisible, trace dans le test de connexion » n'est exact que pour les fournisseurs.
Rien n'est envoyé : ce n'est pas un défaut de sécurité.

**Correction** : préciser la fiche, ou tracer l'échec (`recordFailure` avec la cause) quand une application ou une
politique est refusée pour ce motif.

### R2-M-4 — Libellé du rappel « serveur changé » inexact hors du poste

**Où** : `src/core/connectors/policy.ts:69`.

**Preuve (sonde S7)** : `serverNotice` rend « Serveur changé depuis la dernière synchronisation : premier envoi de
données hors du poste vers le serveur nouveau.exemple… », alors que l'ancien serveur était déjà hors du poste.

**Correction** : « premier envoi vers ce serveur » quand l'origine a changé.

### R2-M-5 — Masquage « ... » (R1-M-3) : prudent, mais masque aussi des mots ordinaires venus d'un fournisseur

**Où** : `src/core/providers/transport.ts:122-125`, mode `keyLike`.

**Preuve (sonde S7)** :
- `« Rate limit reached for gpt-4o... Please retry. »` → `« Rate limit reached for •••• Please retry. »` ;
- `« Voir ../v1/models »` → `« Voir •••• »` ;
- les cas demandés sont bien masqués (`sk-...WxYz`, `sk-proj-...lWxYz`, `sk-p..WxYz`) ;
- une phrase « Réessayez... » reste intacte.

**Appréciation** : la sécurité est préservée, seule la lisibilité en souffre. La limite « masquage par motifs » est
déjà écrite dans la fiche. Aucune correction exigée.

### R2-M-6 — Mode d'authentification hors de la liaison (information)

**Preuve (sonde S1f)** :
- le poste B passe une connexion de `basic` à `bearer` ; l'origine est la même et l'identifiant `alice` est conservé
  (le formulaire le garde) ;
- le poste A obtient `hasSecret: true` et envoie `Bearer mot-d…` au **même** serveur (PROPFIND, GET).

**Appréciation** : pas de fuite vers un autre hôte, puisque le serveur a déjà ce secret. En option, lier aussi le mode
d'authentification dans `bindSecret`.

### R2-M-7 — Déchiffrements répétés à chaque affichage (efficacité)

**Où** :
- `providers/service.ts:251`, `:276`, `:277` : trois lectures déchiffrées du coffre par connexion à chaque `get` ou
  `list` ;
- `connectors/service.ts:470-471` : deux lectures.

Avant la relance, `keys()` suffisait (aucun déchiffrement).

**Correction (option)** : calculer `keyOf` et `boundSecret` une seule fois par résumé.

### Observations sans action

- **Politiques enregistrées avant la relance** : sur une connexion WebDAV, elles deviennent « non à jour », car
  `scopeOf` empreinte désormais l'objet `remote`, sans le délai, au lieu du texte brut (`connectors/service.ts:318-323`).
  C'est le sens sûr, et aucune donnée n'existe : M n'est pas intégré.
- **Valeur du coffre au format ancien** : elle est affichée « saisi pour une autre adresse ou un autre identifiant ».
  Le libellé est approximatif pour ce cas, mais le comportement est sûr (sonde S3), et M n'est pas intégré.

## Demandes au coordinateur

1. **Décision d'intégration** : aucun bloquant et rien « à corriger ». R1-M-1 et R1-M-2 sont fermés.
   - Intégrer M, vérifié par `npm run verify` sur l'assemblage, e2e `providers.spec.ts` et `connectors-webdav.spec.ts`
     compris. Ces e2e n'ont pas été relancés ici ; ils couvrent désormais la clé exigeant une adresse et les badges
     « à ressaisir ».
   - Confier R2-M-1 à R2-M-3 à la mission suivante de M, ou les consigner en limites.
2. **Registre** (`REGISTRE_RESPONSABILITES.md`) :
   - CH-36 → « résolu » après l'intégration vérifiée ;
   - UC39, UC40 et UC41 : mettre à jour avec la tête `3ccf5bb` ;
   - **ajouter la ligne TECH demandée à la revue R1**, toujours absente de `336c731` : transport HTTP borné, masquage des
     secrets et **liaison d'un secret à son origine** (`src/core/providers/transport.ts`,
     `src/core/providers/secret-binding.ts`, `src/core/providers/endpoint.ts` `originOf`/`hostOf` ; responsable M). Un
     futur chantier réseau (points de synchronisation de K, CalDAV) doit réutiliser ces éléments sans les réécrire.
3. **M-3** : ajouter `providers.0001_init` et `connectors.0002_transport_politique` à `INTEGRATED`
   (`tests/unit/migrations-frozen.test.ts`) dans le commit d'intégration. Vérifié : aucune modification depuis `917b778`
   et `a7c16f9`.
4. **Formats (EC-45)** :
   - brancher `CONNECTORS_FORMATS` (`src/core/connectors/formats.ts`) dans `src/core/formats/declarations.ts`, puis
     régénérer la matrice. Vérifié : les 7 tests marqués, cités comme preuves, réussissent, dont les deux
     `formats:xlsx:export` de `tests/integration/connectors.test.ts:745` et `:787` ;
   - aligner `docs/conception/FORMATS.md:70`, qui dit encore « couvert F3 pour une feuille » alors que M déclare F2.
5. **M-4** (documentation partagée à l'intégration) :
   - `FOURNISSEURS.md` §3 : clé ou secret **lié à son origine** (et à l'identifiant WebDAV), « à ressaisir » sinon ;
   - `STATUS.md` : UC-39, UC-40, UC-41 ;
   - `ECARTS.md` : EC-41, EC-42 ;
   - `VERIFICATION_WINDOWS.md` : coffre du poste, et **ressaisie d'un secret après un changement d'adresse fait sur un
     autre poste ou après une restauration** (parcours à recetter).
6. **M-1 et M-2** (rappel) : libellés `provider`, `provider_run`, `secret_set`, `policy_set` ; transmission à K
   (EC-44, K-5) après l'intégration.

## Vérifié sans constat

- **R1-M-1 — scénario de la revue précédente, reproduit** (sonde S1a ; test du dépôt `connectors-webdav.test.ts:475`) :
  - le poste B change l'hôte (`127.0.0.1` → `localhost`) ;
  - sur A : `hasSecret: false, secretToReEnter: true` ;
  - test de connexion `ok: false` avec le message `SECRET_OTHER_ADDRESS` ;
  - l'analyse porte le problème ; `connectors.run` rend `applied: false` avec le même motif ;
  - `connectors.apply` avec l'empreinte d'avant le changement : refusé avec le même message ;
  - **0 requête** reçue par le serveur.
- **Fournisseur, même scénario** : `providers.test.ts:308` réussit ; `server.requests` est inchangé.
- **R1-M-1 — variantes** (sondes, toutes réussies) :
  - **port seul** (autre serveur, S1b et S5a) : 0 requête reçue par le nouveau serveur ;
  - **https → http**, rétrogradation (S1c et S5b) : aucun en-tête d'authentification reçu en clair ;
  - **http → https** (S1d et S5c) : refus avant tout envoi (0 requête) ;
  - **identifiant** `alice → bob` (S1e) : aucun `Authorization` ;
  - **chemin seul**, même origine (S5d) : la clé reste (conception assumée) ;
  - **retour à l'ancienne origine** sur B (S1g) : le secret de A redevient valable, ce qui est correct.
- **Restauration d'une sauvegarde à une autre adresse** :
  - connecteur (S2) : sauvegarde pointant sur le serveur 1, secret de A lié au serveur 2, politique `policy` en vigueur.
    Après restauration et ouverture : « à ressaisir » ; test, analyse et politique refusés ; **0 requête** au serveur 1 ;
  - fournisseur **activé** dans la sauvegarde (S5e) : `enabled: true, hasKey: false, keyToReEnter: true`, bloquant
    « Clé à ressaisir » ; `providers.preview` et `providers.run` sont refusés ; **0 requête**.
- **Valeurs anciennes du coffre** (format d'avant la relance ; S3 et S5f) :
  - valeurs essayées : secret brut, `123456`, `null`, `{"secret":"x"}`, `{"v":1,"origin":null,…}`, `"chaine"` ;
  - toujours « à ressaisir », jamais envoyées, ressaisie possible ;
  - `rawSecret` rend la valeur brute pour le masquage des messages, qui reste donc actif ;
  - aucune exception : `JSON.parse('null')` est protégé par `try`.
- **Points d'envoi** : tous les appels réseau de M passent par la liaison.
  - Connecteurs : `remoteProbe`, `remoteGet`, `remotePut` et `remoteRestore` reçoivent `secretOf` (`service.ts:366`,
    `:403`, `:1015`).
  - Fournisseurs : `sendHttp` reçoit `secretFor` (`providers/service.ts:472`, `:605`).
  - Les URL construites restent sur l'origine de `base_url` (`protocols.ts:140-152`).
  - Redirections jamais suivies.
- **Autres points de la liaison** :
  - `setKey` et `setSecret` refusent sans origine lisible (`providers.test.ts:330`) ;
  - une version inconnue (`v !== 1`) est refusée, c'est le sens sûr.
- **R1-M-2** : `connectors-webdav.test.ts:501` réussit. Sonde S4 :
  - `Bearer <jeton>` est reçu sur PROPFIND, GET et PUT ;
  - un jeton faux donne un refus lisible ;
  - le jeton et ses fragments de 10 caractères sont absents de l'historique, des synchronisations, de la liste, de
    l'export, de chaque entrée de la sauvegarde et des fichiers de l'espace ;
  - l'état « testé » du catalogue (`catalog.ts:61`, « … ou jeton ») est désormais justifié.
- **R1-M-3** : `providers.test.ts:259` réussit. `sk-...WxYz`, `sk-proj-Ab...WxYz` et `sk-p****WxYz` sont masqués ;
  « Réessayez... » est intact. Réserve de lisibilité : R2-M-5.
- **R1-M-4** : le commentaire et la limite sont corrigés (`remote.ts:10-14` et limites de la fiche). La branche
  négative est testée (`:532`). Réserve de test : R2-M-1.
- **R1-M-5** : le test de la ligne 516 exerce la relecture avant l'écriture ; la mutation le fait échouer.
- **R1-M-6** : `serverNotice`, fonction pure, est testée dans toutes ses branches (`providers.test.ts:280`). Le rappel
  « serveur changé » s'appuie sur l'origine conservée dans `details` de la dernière synchronisation appliquée
  (`service.ts:970`, `:1141`) ; test d'intégration à la ligne 546. Réserve de libellé : R2-M-4.
- **R1-M-7** : le champ « Délai maximal d'un échange (secondes) », de 1 à 600, est présent dans `ConnectionForm.tsx` ;
  le délai est exclu du périmètre de la politique (`service.ts:318-323`, test de la ligne 557).
- **R1-M-9** : la marque `formats:xlsx:export` figure dans les titres des tests `connectors.test.ts:745` (autres
  feuilles, styles, formules et textes partagés conservés) et `:787` (cellule à formule jamais remplacée). La preuve est
  citée dans `formats.ts:34`. Le rapport JSON de vitest le confirme : les 7 tests marqués des deux fichiers cités sont
  `passed`, aucun n'est ignoré. La marque est compatible avec le contrôleur de L (`proofTag`, titre d'un `it` réussi).
- **R1-M-10** : la limite m6 (pagination des listes de modèles) et la limite m5 sont écrites dans la fiche.
- **R1-M-11** :
  - `originOf` et `hostOf` sont uniques (`endpoint.ts:57-74`) ; il n'y a plus d'autre aide `new URL(...).origin/host`
    dans M ;
  - `fetch as never` est retiré (typecheck conforme) ;
  - l'indentation est corrigée.
- **R1-M-12** : M-1 à M-4 sont « répondue » dans la fiche, avec REP-20260928-0900-M-1 à M-4. Ces réponses existent dans
  `docs/coordination/reponses/` et `QUESTIONS.md`, lignes 251 à 254, de l'assemblage.
- **Attribution** :
  - les 22 fichiers de `d366ad3` et la fiche (`3ccf5bb`) sont tous dans « Fichiers attribués » de la fiche (lignes 84
    à 93) ;
  - `secrets.ts`, `src/core/imports/**`, `src/core/formats/**`, `docs/conception/FOURNISSEURS.md` et les registres ne
    sont pas touchés par M ; les documents de coordination présents dans le diff viennent de la fusion de `cc752ce`, à
    l'identique ;
  - les contrats `connectors.ts` et `providers.ts` (champs `secretToReEnter`, `keyToReEnter`) sont attribués à M.
- **Recouvrement** : aucun fichier touché par la relance 2 n'est modifié par K, L ou N depuis leur base commune.
  `git merge-tree` se fait sans conflit : M avec l'assemblage `336c731`, M avec K, M avec L, M avec N.

## Affirmations du compte rendu (fiche, « Relance 2 »)

| Affirmation | Constat |
|---|---|
| R1-M-1 : secret lié à l'adresse dans le coffre ; jamais envoyé ailleurs ; vaut aussi pour une sauvegarde restaurée | **vraie** (reproduit ; restauration vérifiée par sonde, non testée dans le dépôt) |
| « … trace dans le test de connexion » | **en partie** : vraie pour les fournisseurs ; rien n'est conservé côté connecteur (R2-M-3) |
| Tests à deux applications : aucune requête vers le nouvel hôte, aucun `Authorization` | **vraie** (mutation : les tests échouent sans la liaison) |
| Clé de fournisseur : adresse exigée avant l'enregistrement | **vraie** |
| R1-M-2 : jeton testé ; jeton absent de l'historique et de l'espace | **vraie** ; sauvegarde et export aussi (sonde) |
| R1-M-3, R1-M-5, R1-M-6, R1-M-7, R1-M-9, R1-M-11, R1-M-12 | **vraies** (réserves cosmétiques R2-M-4, R2-M-5) |
| R1-M-4 : remise en état sans ETag seulement si le fichier est inchangé ; « Test. » | **vraie** ; seule la branche négative est testée (R2-M-1) |
| R1-M-8 : sortie exacte de `check-overlaps` | **vraie dans son environnement** ; ici, verdict « aucun chevauchement trouvé » depuis l'assemblage |
| `npm run verify` : 917 tests et 54 e2e | non relancé (consigne : pas d'e2e) ; tests ciblés conformes |
| Migrations inchangées ; aucune dépendance ajoutée | **vraie** (migrations) ; licences non relancées |

## Non vérifié

- **Suite complète et e2e** : parcours e2e et `npm run verify` non relancés, selon la consigne.
- **Environnement réel** :
  - coffre réel (`safeStorage` sous Windows et Linux) ;
  - serveurs WebDAV et fournisseurs réels ;
  - fonctionnement derrière un proxy.
- **Liaison à une adresse https réelle** : un serveur TLS n'a pas été monté. Le cas http→https est prouvé par le refus
  avant tout envoi ; le cas https→http, par le serveur http qui ne reçoit rien.

---

Rapport de l’agent de revue indépendant (session de coordination, lecture seule), publié tel quel par la coordination
le 2026-09-28 ; décision de la coordination : `../revue-2026-09-28-moment-C-relance1-KLMN.md` (section « Relances 2 »).
