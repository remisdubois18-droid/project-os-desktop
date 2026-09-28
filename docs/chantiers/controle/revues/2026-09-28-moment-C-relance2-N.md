# Revue R2 du chantier N (relance 2, LIV-20260928-1035-N) — 2026-09-28

Relecteur indépendant, en lecture seule. Tête examinée : `origin/claude/chantier-n-extensions-code` = `2bbf24a`
(commits `e5b8e7d`, `0e7b8ec`, `2bbf24a`). Diff revu : `git diff 4f8d22e..2bbf24a` (côté code : 12 fichiers). Base de
coordination : `origin/claude/cool-curie-c6snmd` = `336c731` (base commune avec N : `6b29264`).

## Verdict

- **R1-N-1 : corrigé**, démontré par l'essai E1 rejoué et par trois variantes (V1 à V3).
- **R1-N-3 : corrigé** (E6 rejoué : refus nommé `version_content_changed`).
- **R1-N-2 : corrigé pour les trois cas de la décision**. Un cas voisin reste ouvert : une extension installée **non
  signée** qui reçoit une mise à jour signée par **n'importe quelle clé** garde ses accords sans reconfirmation
  (**R2-N-1**, démontré par V4).
- Mineurs R1-N-4 à R1-N-11 : corrigés, avec quelques restes (R2-N-2 à R2-N-7).
- **Isolation : aucune régression**, aucune option qui affaiblisse le bac à sable.
- **Aucun chevauchement** : le script le confirme avec le registre de la coordination. Tous les fichiers modifiés sont
  attribués à N ; `src/main/main.ts` est intact.
- Bilan : **aucun bloquant**, **1 point à corriger**, 6 mineurs.

## Vérifications exécutées (résultats vérifiés)

| Commande ou essai | Résultat |
|---|---|
| `npx vitest run tests/unit/extensions*.test.ts tests/integration/extensions*.test.ts tests/integration/access*.test.ts` (tête de N) | 6 fichiers, **113 tests réussis** |
| `npm run typecheck` (tête de N) | vert |
| `node scripts/check-boundaries.mjs` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --chantier N` (registre de la branche N) | 0 bloquant nouveau, 0 à examiner ; 1 bloquant connu (CH-35 « à résoudre ») ; verdict « chevauchement à résoudre ». Cause : le registre de N est antérieur à `3582841` |
| idem avec `--registre` = registre de la coordination `336c731` | 0 bloquant ; CH-35 « à examiner » (corrigé sur branche) ; **verdict « aucun chevauchement trouvé »** |
| `git merge-tree` coordination `336c731` + N, arbre posé dans le worktree temporaire | sans conflit ; typecheck vert ; frontières conformes ; tests ciblés + `migrations-frozen` : 7 fichiers, 131 réussis, 1 ignoré |
| `git merge-tree` K `3125df3` + N | sans conflit ; typecheck vert ; tests ciblés : 8 fichiers, 130 réussis |
| Empreinte des migrations (`MIGRATIONS_FINGERPRINTS_OUT`) | `extensions.0002_code` = `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca` ; `migrations.ts` identique à `4f8d22e` |
| `git apply --check gen/n1-main-wiring.patch` (tête de N) | applicable ; `src/main/main.ts` = blob `de830f1` sur la coordination, sur N et sur K |
| Essais E1 à E6 de la revue R1, **rejoués sans modification** | voir ci-dessous |
| Essais R2 V1 à V10 (`essais-2026-09-28-relance2-N.test.ts.txt`, publié à côté de ce rapport, à renommer en `.test.ts` sous `tests/integration/`) | 10 réussis. Leurs assertions décrivent le comportement observé ; celles de V4 décrivent le défaut R2-N-1 |

Essais de la revue R1, rejoués tels quels :
- **E1, E2, E3 et E4 échouent désormais sur les assertions qui décrivaient le défaut**, ce qui prouve la correction. Sorties :
  - E1 : `absent`, `hiddenSameProject` et `hiddenOtherProject` donnent tous trois `{ code: 'unavailable', message: 'Donnée introuvable ou hors du périmètre accordé : l’appel est refusé.' }` ;
  - E2 : `outcome: 'stopped'`, `endedAt` renseigné ;
  - E3 : accord retiré (`revokedAt` renseigné), `granted: false`, puis `permission` refusée ;
  - E4 : `permission` (« retiré pendant l'appel »).
- **E6** : inspection `["version_content_changed", "unsigned", "code", "permission_new"]`, `installable: false` ; l'installation est refusée.
- **E5** : réussi. `.docx` renommé et vrai `.dotx` : aucun constat, installables ; la création nomme le fichier `templates/gabarit_dotx.dotx`.
- Le seul ajustement a porté sur le typage : l'ancien fichier E4 lit `g.scope.projectId` alors que `scope` peut maintenant valoir `null` (R1-N-10). Il ne compile plus sous `tsc`, mais vitest l'exécute.

**Non exécuté** :
- e2e, dont `tests/e2e/extensions-host.spec.ts` (consigne : la coordination les rejoue) ;
- suite vitest complète ;
- hôte Electron réel : la condition de taille de R2-N-5 a été reproduite dans Node, sans Electron ;
- Windows.

## Bloquant

Aucun.

## À corriger

### R2-N-1 — Mise à jour signée d'une extension installée non signée : accords repris sans reconfirmation, quelle que soit la clé

- **Où** :
  - `src/backend/modules/extensions/service.ts:410` :
    `grantsNeedReconfirmation: existingGrants.length > 0 && signature.info.status !== 'valid'`. Toute signature
    valide dispense de la reconfirmation, même sans signature antérieure à comparer ;
  - `service.ts:445-452` : `publisher_changed` ne se déclenche que si la version installée était **signée** ;
  - pourtant, le contrat (`src/core/contracts/api/extensions.ts:265-270`), l'ADR-N3 (fiche:316-319) et le compte rendu
    (fiche:520) annoncent : « une mise à jour **signée par la même clé** garde les accords ».
- **Preuve (essai V4)** :
  1. Version 1.0.0 non signée installée, accord `data.read` sur « tout l'espace ».
  2. Paquet 2.0.0 au code différent, signé par une clé **neuve** (`publisherKey()`, éditeur « Éditeur inconnu »). Son
     inspection donne `signature: valid`, `grantsNeedReconfirmation: false` et `existingGrants: ["tout l’espace"]`. Les
     seuls constats sont `upgrade`, `signature` et `code`, tous de niveau « info » : aucun avertissement.
  3. Installation avec `grants: []`, sans `keepGrants` : l'accord reste en vigueur, et le nouveau code lit la décision
     du projet voisin (`{ ok: true, data: { id: <décision voisine> } }`).
- **Pourquoi c'est un écart** :
  - La décision de la coordination (R-29 déléguée, compte rendu du moment C des relances 1) ne garde les accords que
    pour une mise à jour « signée par la même clé ». Elle exige une reconfirmation quand il n'y a « aucune identité à
    comparer ». C'est exactement le cas ici : la version en service n'a pas d'identité.
  - N'importe qui peut créer une clé : signer un paquet quelconque suffit donc à éviter la reconfirmation qu'un paquet
    non signé déclencherait (R-29 : « aucune élévation silencieuse »).
  - La politique `approvedPublishers` ne protège que si elle est remplie ; elle est vide par défaut.
  - Aucun test ne couvre ce cas : les tests couvrent « non signée → non signée » et « même clé → même clé ».
- **Correction suggérée** :
  - exiger la reconfirmation sauf si la version en service est signée valide **et** a la même empreinte que le paquet,
    par exemple :
    `existingGrants.length > 0 && !(signature.info.status === 'valid' && before?.status === 'valid' && before.fingerprint === signature.info.fingerprint)` ;
  - ajouter un test « non signée → signée (première signature) » ;
  - adapter le texte de `InstallDialog.tsx`, aujourd'hui « Paquet non signé : aucune identité… », en « aucune identité
    commune avec la version installée ».

## Mineurs

- **R2-N-2 — Accords retirés par une mise à jour non signée : l'exécution en cours continue.**
  - Où : `service.ts:679`. `revokeGrantRows` n'arrête pas les exécutions, alors que `revoke` (après la transaction) et
    `uninstall` le font (`stopRuns`).
  - Preuve (essai V9) : une mise à jour non signée est installée pendant l'exécution. Le premier appel est accepté, le
    second refusé (`permission`), et l'exécution se termine « completed ». Les données restent protégées, car le
    courtier relit les accords.
  - Écart : ADR-N2 (fiche:286) dit que « retirer une permission … détruit le processus des exécutions en cours ».
  - Correction : appeler `stopRuns` quand des accords sont retirés, ou écrire l'exception dans l'ADR.
- **R2-N-3 — Réinstallation du paquet identique, non signé : les accords sont retirés sauf reconduction.**
  - Preuve (essai V7) : même empreinte, extension active. L'inspection donne `grantsNeedReconfirmation: true`. Après
    installation sans `keepGrants`, l'accord « tout l'espace » est retiré avec le motif « mise à jour non signée :
    accord non reconfirmé ».
  - Le résultat est sûr et conforme à l'ADR-N3 (b), qui étend la règle aux réinstallations. Il va cependant plus loin
    que la décision, qui visait les mises à jour, alors que le code est ici identique octet pour octet à celui qui a été
    consenti. Le motif tracé est inexact.
  - À trancher (voir les demandes). À défaut, corriger le motif : « réinstallation non signée ».
- **R2-N-4 — Libellés hérités devenus contradictoires ; aucun test d'interface de la reconduction.**
  - Constat `permission_new` (`service.ts:475-477`) et ADR-N3 (fiche:323-325) : « sans lui, elle s'exécute avec les
    permissions déjà accordées ». Ce texte s'affiche aussi après une désinstallation (E3 rejoué), alors que plus aucun
    accord n'existe.
  - Mise à jour non signée : `permissionRequests[].granted = true`, affiché « déjà accordée : <portée> », alors que
    l'accord sera retiré sans reconduction. Le bloc « Reconduire » est affiché à côté.
  - Même version, contenu différent **après** désinstallation (essai V8) : le refus dit « déjà installée ».
  - Le bloc « Reconduire » de `InstallDialog.tsx` n'est couvert par aucun test d'interface (`tests/e2e/extensions-code.spec.ts` inchangé).
- **R2-N-5 — Limite de taille d'un message décidée par un préfixe du texte (`src/main/extension-host/host.ts:231-234`).**
  - Mécanisme : `JSON.parse` garde la dernière clé en double. Un texte `{"kind":"done","kind":"call",…}` de 200 Kio
    passe donc la borne de 64 Kio et est traité comme un appel (`call`).
  - Reproduction dans Node, avec la condition exacte : 204 893 octets, `rejected: false`, `kind: 'call'`.
  - Portée : ce texte n'est pas productible depuis le Worker (le prélude sérialise des objets fixes). Seul un code qui
    a pris le contrôle du processus de rendu peut l'envoyer. L'effet reste borné : 257 Kio, 50 messages par seconde, et
    le courtier refuse les paramètres mal formés.
  - Correction : après l'analyse, si `bytes > maxMessageBytes && message.kind !== 'done'`, arrêter à la limite.
  - Aucun essai ne vérifie R1-N-7 (résultat de 64 à 256 Kio accepté, au-delà refusé). Ajouter un essai au harnais.
- **R2-N-6 — Session partagée : l'ADR promet plus que le code, et l'essai du plafond est trop large.**
  - ADR-N1 (fiche:196-198) : « vidée à la fin de chaque exécution … aucune donnée d'une exécution ne subsiste pour la
    suivante ». Or le vidage n'est pas attendu (`host.ts:186-187`, `void …`), et jusqu'à 4 exécutions partagent la
    session en même temps. L'affirmation ne tient que par les origines opaques : à reformuler.
  - L'e2e du plafond (`tests/e2e/extensions-host.spec.ts:139-142`) exige seulement `done ≤ 4` et un refus. Une
    exécution admise perturbée, par exemple par le vidage d'une autre, passerait inaperçue. Exiger `done === 4`.
- **R2-N-7 — Portée « objet » : le code `scope` dépend d'une donnée (`src/backend/modules/extensions/broker.ts:206-211`, `:225`).**
  - Preuve (essai V3) : accord sur un objet du projet P2, que le compte ne peut pas lire.
    - `items.list(P2)` interroge K et rend `unavailable` ;
    - `items.list(P1)` ou `items.list(<inexistant>)` rend `scope`.
  - Le code apprend donc le projet de l'objet accordé, même quand le compte ne peut pas le lire (il doit fournir
    l'identifiant du projet). L'impact est faible : l'objet est dans l'accord.
  - L'ADR (fiche:283, « Refus décidés par l'accord seul (sans donnée) : `scope` ») est inexacte pour ce cas.
  - Correction : répondre `unavailable` pour tout refus de `items.list` sous une portée « objet », ou corriger l'ADR.

## Demandes au coordinateur

1. **R2-N-1** :
   - confirmer l'interprétation de la décision R-29 (première signature d'une extension installée non signée = aucune
     identité à comparer, donc reconfirmation) ;
   - demander à N une correction courte avant l'intégration, avec son test ;
   - à défaut, consigner comme écart le « premier éditeur accepté sans reconfirmation ».
2. **R2-N-3** : trancher le cas de la réinstallation du paquet **identique** (même empreinte) non signé : reconfirmation
   (choix actuel de N, plus strict que la décision) ou accords gardés.
3. **CH-35** : le passer à « résolu » à l'intégration.
   - Avec le registre de la coordination (`336c731`), `check-overlaps --chantier N` conclut « aucun chevauchement
     trouvé ».
   - Le « chevauchement à résoudre » obtenu sur l'arbre de N vient seulement de son registre, antérieur à `3582841`.
4. **N-1** : appliquer `gen/n1-main-wiring.patch` à l'intégration.
   - Il s'applique : `main.ts` = `de830f1` sur la coordination, sur N et sur K.
   - Après `dispose()`, `status()` rend désormais un motif explicite (précision N-1 de la fiche).
5. **N-4 et `docs/CONTRACTS.md`** : inscrire en plus du texte de N-4 :
   - `ExtensionGrant.scope: AccessScope | null` (valeur `null` possible ; ce point manque au texte de N-4) ;
   - `ExtensionInspection.existingGrants` et `grantsNeedReconfirmation` ;
   - `extensions.install.keepGrants` ;
   - données d'événements : `extensions.installed.data.grantsKept` et `packageChecksum`,
     `extensions.permission_revoked.data.reason`, `extensions.run_failed` à l'ouverture (`runId`, `outcome: 'stopped'`).

   Figer `extensions.0002_code` dans `INTEGRATED` avec
   `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca` (forme inchangée depuis `4f8d22e`).
6. **N-3** : rejouer `tests/e2e/extensions-host.spec.ts` avec un utilisateur non root sur la fusion d'essai. C'est la
   seule preuve des points suivants, que cette revue n'a pas rejoués :
   - plafond de 4 exécutions simultanées ;
   - coupure par la session (`blockedTotal`) ;
   - essais `import()`.
7. **RC-03** (demande 7 de la revue R1, toujours ouverte) : aucune précision pour `extensions.grant`, `revoke`,
   `setPolicy`, `run`, `stop`, `activity`, `policy` et `isolation`, ni dans le catalogue de la coordination (`336c731`),
   ni dans celui de K (`3125df3`) ; elles relèvent toujours de la règle par défaut. R-29 : « l'administrateur autorise
   l'installation et fixe un plafond ». Transmettre à K la proposition de la revue R1 : `grant`, `revoke` et
   `setPolicy` en administration.

## Vérifié sans constat

- **R1-N-1** (`broker.ts:186-246`, `:150-156`) :
  - Contrôle avant l'API :
    - `items.get` lit seulement `project_id` et `type_key` en base (`peekItem`) et décide avant l'API ;
    - `projects.get` et `items.list` contrôlent la portée avant l'appel ;
    - toute `PosError` devient `unavailable`, avec un message unique ; une autre erreur donne un message constant.
  - **V1** (portée « type » du projet P1, compte Bob limité à P1) :
    - objet absent, type non couvert du même projet, décision et action du projet voisin : réponse identique ;
    - `items.list(P2)`, `items.list(<inexistant>)`, un type non couvert, `projects.get(P1)` et `projects.get(P2)`
      rendent `scope`, sans interroger K ;
    - `items.list(P1)` rend exactement les 2 actions ;
    - après 20 sondes répétées, **0 événement `access.denied`** créé.
  - **V2** (portée « objet », compte autorisé) :
    - l'objet est rendu ;
    - un voisin du même projet reçoit la même réponse qu'un objet absent ;
    - la liste de son projet ne contient que cet objet ;
    - projet étranger ou inexistant, et fiche du projet : `scope` ;
    - 0 `access.denied`.
  - **V3** (compte refusé) : même réponse que pour un objet absent. Le texte de K n'apparaît qu'au journal
    (`extension_calls.message`, « … [FORBIDDEN : Opération refusée : le compte « Bob » …] »). Les 2 `access.denied`
    créés correspondent à des appels couverts par l'accord.
  - Test avec le module `access` réel présent (`tests/integration/extensions-code.test.ts`, bloc « mode équipe… »).
  - E4 corrigé (`broker.ts:141-142`).
- **R1-N-2** :
  - **E3** : accords retirés et tracés à la désinstallation (motif « extension désinstallée ») ; `existingGrants: []` ;
    le nouveau code est refusé (`permission`).
  - **V5** : paquet signé K1, mise à jour signée K2 : refus `publisher_changed`.
  - **V6**, dans l'ordre :
    1. après désinstallation, la réinstallation du même paquet est acceptée, sans aucun accord ;
    2. un accord est donné ;
    3. une mise à jour non signée sans `keepGrants` le retire, avec le motif « non reconfirmé » ;
    4. l'événement porte `grantsKept: []`.
  - Même clé : accords gardés (test). `keepGrants` inconnu : refus `VALIDATION`.
- **R1-N-3** :
  - E6 : refus nommé ; un contenu identique ne déclenche aucun constat.
  - V8 : même comportement après désinstallation.
  - Extension déclarative (E5 : même version, modèle différent) : non bloquée, ce qui est hors du champ de R1-N-3.
    L'événement porte l'empreinte en service et `packageChecksum` (`service.ts:668-669`).
- **R1-N-4** :
  - E2 : exécution close à la réouverture (`stopped`, date de fin, motif).
  - V10 : un seul `extensions.run_failed`, sans doublon à une seconde ouverture.
  - Le verrou d'ouverture de l'espace garantit un seul ouvrant.
- **R1-N-5** : ADR-N1 (fiche:232-236).
- **R1-N-6** : ADR corrigée et vidage de la session à chaque fin (nuance : R2-N-6).
- **R1-N-7** : tailles comptées en octets ; résultat final revérifié (`host.ts:294-299`) (nuance : R2-N-5).
- **R1-N-8** : `setPolicy` arrête les exécutions devenues non conformes ; le test réussit.
- **R1-N-9** :
  - (a) essais `import()` et coupure par la session : e2e seulement, non rejoués ;
  - (b) plafond : e2e non root (nuance : R2-N-6) ;
  - (c) E5 intégré aux tests : réussit ;
  - (d) refus nommé : réussit (format simulé en base, ce que le test déclare).
- **R1-N-10** : `scope: null` ; « portée illisible (n'ouvre aucun accès) » ; le courtier n'ouvre rien ; test réussi.
- **R1-N-11** : N-1 à N-4 marquées « répondue » avec leur REP ; texte de N-4 complété.
- **ADR** N1 à N3 mises à jour, N4 et N5 inchangées (aucun changement requis).
- **Isolation** : le diff de `host.ts` se limite à :
  - l'indicateur `disposed` (refus explicite après `dispose()`) ;
  - les compteurs `blockedCount` et `blockedTotal()` ;
  - le vidage de la session ;
  - la limite de taille ;
  - `isolatedSessionForTests()`, accessible au seul processus principal et non exposée par IPC.

  Sans changement : `webPreferences`, filtre `webRequest`, mandataire, gestionnaires de permissions, CSP, `probe.ts`,
  `sandbox-page.ts` et `WEAKENING_SWITCHES`. La partition reste unique, comme l'ADR l'écrit désormais.
- **Attribution** :
  - 42 fichiers modifiés depuis la base `6b29264`, dont 12 fichiers de code et de tests dans la relance 2 ; tous sont
    attribués à N ;
  - `src/main/main.ts` n'est pas modifié ;
  - la relance 2 de K (`3125df3`) ne change ni `scopeCovers`, ni `intersectScope`, ni `scopeText`, ni `AccessScope`.
- **Compte rendu** : « 858 tests, 54 e2e » non recompté ; les comptes ciblés sont cohérents.

---

Rapport de l'agent de revue indépendant (lecture seule). Worktree temporaire `rev-N2` supprimé ; essais conservés dans
`gen/essais-2026-09-28-relance2-N.test.ts.txt`, journal dans `gen/r2-essais.log`.

---

Rapport de l’agent de revue indépendant (session de coordination, lecture seule), publié tel quel par la coordination
le 2026-09-28 ; décision de la coordination : `../revue-2026-09-28-moment-C-relance1-KLMN.md` (section « Relances 2 »).
