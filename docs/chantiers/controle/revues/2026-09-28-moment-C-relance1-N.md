# Revue R1 du chantier N (relance 1, LIV-20260928-0915-N) — 2026-09-28

Relecteur indépendant, lecture seule. Tête examinée : `origin/claude/chantier-n-extensions-code` = `4f8d22e`
(commits `6912676` et `4f8d22e`) ; base de coordination `origin/claude/cool-curie-c6snmd` = `8b98a64` (base commune
`1bf81ba`). N n'étant pas intégré, tout le diff a été revu : `git diff origin/claude/cool-curie-c6snmd...origin/claude/chantier-n-extensions-code`
(41 fichiers, +4285 / −51).

## Verdict

**Aucun chevauchement trouvé.** CH-35 est résolu dans le code : N utilise le modèle de portée de K en lecture seule,
sans en recopier ni en modifier le code. Il reste à la coordination de clore l'entrée au registre : le script
`check-overlaps` affiche encore « chevauchement à résoudre » pour cette seule raison (entrée CH-35 « connu, non résolu »).
N ne modifie que ses fichiers attribués. **Aucun contournement de l'isolation trouvé.** **Aucun bloquant.** Il reste
**3 points à corriger**, tous démontrés par un essai, et 8 mineurs.

## Vérifications exécutées (résultats vérifiés)

| Commande ou essai | Résultat |
|---|---|
| `npx vitest run tests/unit/extensions-code.test.ts tests/unit/extensions.test.ts tests/integration/extensions-code.test.ts tests/integration/extensions-formats.test.ts` | 4 fichiers, **59 tests réussis** |
| `npm run typecheck` | vert |
| `node scripts/check-boundaries.mjs` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --chantier N` | 0 bloquant nouveau, 0 « à examiner » ; 1 bloquant **connu** au registre (CH-35) ; verdict du script « chevauchement à résoudre », dû à cette seule entrée |
| `git merge-tree --write-tree` base `8b98a64` + N | sans conflit |
| `git apply --check gen/n1-main-wiring.patch` sur la tête de N | applicable (`src/main/main.ts` identique sur la base et sur N : `de830f1`) |
| Mesure Electron 44, en root sous xvfb, avec `ELECTRON_DISABLE_SANDBOX=1` et sans option | Electron ajoute lui-même `--no-sandbox` : `app.commandLine.hasSwitch('no-sandbox') === true`, donc `platformStatus` refuse l'exécution |
| Essais de la revue E1 à E6 (fichiers temporaires, retirés de l'arbre ; copies publiées à côté de ce rapport : `essais-2026-09-28-relance1-N*.test.ts.txt`, à renommer en `.test.ts` pour les rejouer) | voir les constats |

**Non exécuté** (consigne ou hors de portée) :
- e2e, dont `tests/e2e/extensions-host.spec.ts` avec un utilisateur non root (N-3) ;
- suite vitest complète ;
- mesure `mnt` et mode setuid.

## Bloquant

Aucun.

## À corriger

### R1-N-1 — Mode équipe : un objet absent et un objet hors portée se distinguent, et le message du contrôle d'accès de K atteint le code isolé

- **Où** :
  - `src/backend/modules/extensions/broker.ts:200-211` : `items.get` lit l'objet par `app.call` **avant** de contrôler la portée de l'extension ;
  - `broker.ts:141-146` : tout `FORBIDDEN` est rendu au code avec `e.message`, le texte de K ;
  - `broker.ts:174-181` : `reachable` est vrai pour tout projet sous une portée « objet », ou « type » sans projet. `items.list` atteint donc K pour un projet que l'accord ne couvre pas. Ce dernier point est relevé à la lecture ; le mécanisme est le même que celui démontré ci-dessous.
- **Preuve (essai E1)** : module `access` réel, mode équipe. Le compte « Bob » a un rôle limité au projet P1 et le droit `extensions.run`. L'extension a un accord `data.read` de portée « objets de type action du projet P1 ». Réponses rendues au code isolé :
  - `items.get(objet absent)` → `forbidden` : « … sur l'espace (élément introuvable …) — accordée seulement sur le projet « Projet accordé » » ;
  - `items.get(décision du projet P2)` → `forbidden` : « … sur le projet « Projet SECRET voisin » (type « decision ») — accordée seulement sur le projet « Projet accordé » » ;
  - `items.get(décision du projet P1)` → `unavailable`.

  Le code isolé apprend donc l'existence de l'objet, le nom du projet, le type de l'objet et la portée des rôles du compte, tous hors de l'accord de l'extension. Cela contredit l'ADR-N2 (fiche:272) et le compte rendu de la relance (fiche:457) : « même réponse … l'existence n'est pas révélée ». Le test `tests/integration/extensions-code.test.ts:302` fige le « rendu tel quel », ce qui contredit aussi fiche:263. En mode individuel, la réponse est bien identique : le test de N est exact dans ce seul mode.
- **Correction suggérée** :
  - contrôler la portée de l'extension **avant** l'appel dès que la cible est connue (`projects.get`, `items.list`). Pour les portées « objet » et « type » sans projet, ne pas interroger K pour un projet sans rapport avec l'accord ;
  - pour `items.get`, convertir `FORBIDDEN` comme `NOT_FOUND` en `unavailable`, avec le même message ;
  - ne jamais transmettre au code isolé le texte de K, qui reste tracé dans `extension_calls.message` ;
  - ajouter un test avec le module `access` réel en mode équipe.

  Effet secondaire : chaque sonde du code crée aujourd'hui un événement `access.denied` par identifiant ; le contrôle préalable l'évite aussi.

### R1-N-2 — La désinstallation ne retire pas les accords ; une réinstallation les retrouve sans nouvel accord

- **Où** :
  - `src/backend/modules/extensions/service.ts:885-905` : `uninstall` arrête les exécutions et change l'état, mais ne retire aucun accord ;
  - `service.ts:442-454` : `granted` compte les accords non retirés d'une extension, même désinstallée ;
  - `InstallDialog.tsx` : le libellé « déjà accordée pour une version précédente » s'affiche sans la portée.
- **Preuve (essai E3)** :
  1. Accord `data.read` sur « tout l'espace », puis désinstallation : l'accord reste en vigueur (`revokedAt: null`).
  2. Inspection d'un **autre** paquet non signé, même identifiant, version 2.0.0, code différent : `granted: true`, constats `upgrade`, `reinstall_uninstalled`, `unsigned`, `code`.
  3. Installation avec `grants: []` et le seul consentement « non signée » : le nouveau code lit la décision du projet voisin (`ok: true`).
- **Correction suggérée** :
  - retirer et tracer les accords à la désinstallation ;
  - ou, à la réinstallation, exiger leur reconfirmation explicite, portée affichée et refus possible.

  Même question pour une mise à jour **non signée** : faute d'identité à comparer, on peut aussi exiger une reconfirmation. Cette mise à jour est aujourd'hui voulue par l'ADR-N3 (« elle s'exécute avec les permissions déjà accordées »). À trancher au titre de R-29 (« aucune élévation silencieuse ») : voir les demandes.

### R1-N-3 — Même version, contenu différent : installation annoncée et tracée, mais l'ancien code reste en service

- **Où** :
  - `service.ts:537` : `INSERT OR IGNORE INTO extension_versions` conserve la ligne existante (manifeste, empreinte, archive, signature) ;
  - `service.ts:626` et `:632` : l'événement `extensions.installed` porte le `checksum` et la `signature` du **nouveau** paquet ;
  - `service.ts:1035-1063` : `loadCode` lit l'ancienne ligne.
- **Preuve (essai E6)** :
  1. Version 1.0.0 installée avec le code `return "ANCIEN";`.
  2. Nouveau paquet 1.0.0 avec le code `return "NOUVEAU";` : mode `reinstall`, installable ; installation réussie (0 ajout, 0 inchangé).
  3. L'historique cite l'empreinte `4bc30e4d…` du nouveau paquet.
  4. À l'exécution, le code transmis est `return "ANCIEN";`.

  L'historique affirme donc une installation qui n'a pas eu lieu (traçabilité). Il n'y a pas d'élévation : c'est l'ancien code, déjà consenti, qui s'exécute.
- **Correction suggérée** : pour une extension à code, deux solutions possibles :
  - refuser par un constat bloquant nommé une archive de même version dont l'empreinte diffère de la version installée (« changez le numéro de version ») ;
  - ou enregistrer réellement la nouvelle version.

  Dans les deux cas, l'événement doit décrire ce qui est effectivement en service.

## Mineurs

- **R1-N-4 — Exécution restée « running » après la fermeture de l'espace.**
  - Où : `service.ts:1175` ; `finishRun` ne trace rien quand la session est fermée, et rien ne rattrape l'exécution à l'ouverture suivante.
  - Preuve (essai E2) : l'espace est fermé pendant une exécution ; après réouverture, `activity.runs[0]` vaut `{ outcome: 'running', endedAt: null }`, sans événement `extensions.run_failed`.
  - Correction : dans `onSessionOpen` du module, clore les exécutions `running` avec l'issue « arrêtée : espace fermé ou application interrompue pendant l'exécution », tracée.
- **R1-N-5 — Sonde et bac à sable setuid (hypothèse non mesurée).**
  - L'ADR-N1, limite 2 (fiche:229-231), présente le binaire `chrome-sandbox` setuid comme une alternative.
  - D'après la lecture du bac à sable setuid de Chromium, il ne crée que des espaces de noms PID et réseau, pas d'espace utilisateur. Le contrôle « Espace de noms utilisateur distinct » (`src/main/extension-host/probe.ts:99-103`) échouerait donc, avec un échec explicite, sur les postes où les espaces de noms utilisateur non privilégiés sont restreints (ex. AppArmor sous Ubuntu 24.04).
  - Le résultat reste sûr (échec fermé), mais l'ADR est inexacte.
  - Correction : mesurer, puis soit prendre en charge ce mode explicitement (contrôles pid, net, seccomp et racine, sans `user`), soit écrire qu'il ne l'est pas.
- **R1-N-6 — Session commune à toutes les exécutions.**
  - L'ADR-N1 (fiche:194) annonce une « session en mémoire propre à l'exécution ».
  - Le code utilise une seule partition, `pos-extension-host`, pour toutes les exécutions et toutes les extensions (`src/main/extension-host/host.ts:25`, `:69`).
  - Risque faible : origines opaques `data:` et `blob:`, stockage retiré, cache désactivé.
  - Correction : une partition par exécution, ou corriger l'ADR.
- **R1-N-7 — Limite du résultat inatteignable.**
  - L'ADR-N2 (fiche:256) fixe le résultat final à 256 Kio au plus.
  - Or tout message entrant, y compris `done`, est borné à 64 Kio (`host.ts:220`), et `text.length` compte des unités UTF-16, pas des octets.
  - Conséquence : un résultat entre 64 et 256 Kio est arrêté comme « Message trop volumineux ».
  - Correction : aligner l'ADR sur le code, ou borner le message `done` par sa propre limite, mesurée en octets.
- **R1-N-8 — Un durcissement de la politique de signature ne touche pas les exécutions en cours.**
  - `setPolicy` (`service.ts:472`) n'arrête pas les exécutions en cours, alors que le retrait d'un accord le fait.
  - Correction : appeler `stopRuns` pour les extensions devenues non conformes.
- **R1-N-9 — Lacunes des tests.**
  - (a) Réseau et fichiers (`tests/security/extensions/reseau.js`, `fichiers.js`) : 9 voies sur 10 échouent seulement parce que l'API est retirée du Worker (`TypeError`). Seule `import()` éprouve la coupure au niveau de la session (webRequest, mandataire, CSP), et `blockedRequests()` (`host.ts:313`) n'est vérifié nulle part. Ajouter des essais qui passent au-delà du retrait des API (plusieurs schémas par `import()`, module `blob:`), et vérifier `blockedRequests(pid) > 0`.
  - (b) Le plafond global de 4 exécutions simultanées n'est pas testé.
  - (c) Pour DOTX, seul le manifeste est testé (`tests/integration/extensions-formats.test.ts:58-71`). L'essai E5 de la revue (vrai `.dotx` importé, partagé par `extensions.create` sous `templates/gabarit_dotx.dotx`, puis inspecté et installé) **fonctionne** : il faut l'ajouter aux tests.
  - (d) Le refus nommé de `extensions.create` pour un format non pris en charge n'est pas testé.
- **R1-N-10 — Accord illisible affiché avec la portée la plus large.**
  - Un accord illisible s'affiche « tout l'espace » (`service.ts:933` : repli sur `{ kind: 'workspace' }`).
  - Le courtier, lui, le traite comme une absence de portée (`broker.ts:164`).
  - Correction : afficher « portée illisible » au lieu de la portée la plus large.
- **R1-N-11 — Fiche non mise à jour.**
  - N-1 à N-4 restent `en attente d'une réponse` avec « Réponse en vigueur : aucune » (fiche:129-181), alors que `docs/coordination/QUESTIONS.md` les marque `répondue` (REP-20260928-0900-N-1 à N-4).
  - Le texte de N-4 n'a pas été mis à jour : il ne mentionne ni `grant.scope = accessScopeSchema` de K, ni le format JSON `AccessScope` de `extension_grants.scope`.

## Demandes au coordinateur

1. **CH-35** : le clore au registre. Il est résolu dans le code (voir « Vérifié sans constat ») ; sans clôture, `check-overlaps` restera « chevauchement à résoudre ».
2. **N-1** (branchement dans `src/main/main.ts`, par la coordination) : appliquer `gen/n1-main-wiring.patch` à l'intégration ; il s'applique sur la tête de N.
   - Effet voulu : `dispose()` à la fermeture de la fenêtre principale supprime le dossier du préchargement, donc toute exécution ultérieure échoue explicitement.
   - Le rendre visible dans le message, ou recréer le dossier à la demande.
3. **N-2** : consigner les ADR N1 à N5 en y reportant les corrections R1-N-5, R1-N-6 et R1-N-7, ainsi que l'écart de la demande 5 ci-dessous.
4. **N-3** : rejouer `tests/e2e/extensions-host.spec.ts` avec `POS_E2E_SANDBOX_USER=ubuntu` sur la fusion d'essai (arbre et `TMPDIR` lisibles par cet utilisateur).
   - C'est la **seule** preuve du parcours positif et de la sonde durcie : comparaison de `Seccomp_filters`, espaces pid, user et net, racine `chroot`.
   - Cette revue ne l'a pas rejoué.
5. **Écart à accepter (nouveau, N-5 proposé)** : le point 2 de la relance demandait un espace `mnt` distinct. N a mesuré que Chromium n'en crée pas et contrôle à la place la racine de fichiers (`/proc/<pid>/root`, `chroot`).
   - Ce choix est cohérent avec la conception du bac à sable Chromium (espaces utilisateur, PID et réseau ; fichiers par `chroot`), vérifiée ici par lecture seulement.
   - À confirmer par le rejeu N-3. N ne l'a pas posé en question (fiche:481 : « Aucune nouvelle »).
6. **N-4** : inscrire dans `docs/CONTRACTS.md` :
   - les 8 méthodes ;
   - la **dépendance de contrat** `extensions.grant.scope = accessScopeSchema` de K : toute évolution d'`AccessScope`, dont K reste seul responsable, touche `extensions.*` et les données de `extension_grants.scope` ;
   - le figeage de `extensions.0002_code` (liste `INTEGRATED` de `tests/unit/migrations-frozen.test.ts`) ;
   - les événements.

   Mettre à jour le texte de N-4 en conséquence (R1-N-11).
7. **Précisions de portée des méthodes de N pour K** (point 6 de la relance, RC-03), proposition à transmettre à K. Aujourd'hui, `grant`, `revoke`, `run`, `stop`, `activity`, `policy`, `setPolicy` et `isolation` relèvent tous de la règle par défaut (écriture, groupe `default`). Seuls `all` ou la capacité nommée les accordent (vérifié : `selectorCovers` exclut ces méthodes des sélecteurs `nature` et `group`). Il n'y a donc pas d'élévation, mais un « Observateur » ne voit ni l'état de l'isolation, ni la politique, ni l'activité. Proposition :

   | Méthode | Proposition |
   |---|---|
   | `extensions.isolation` | toujours permise (état du poste, aucune donnée) |
   | `extensions.policy` | lecture, espace |
   | `extensions.activity` | lecture, espace (les cibles tracées contiennent des identifiants de projets et d'objets) |
   | `extensions.grant`, `extensions.revoke`, `extensions.setPolicy` | administration (R-29 : plafond administrateur) |
   | `extensions.run`, `extensions.stop` | écriture |

   `extensions.get` et `extensions.list` sont déjà précisées en lecture.
8. **Décision R-29 à trancher** (R1-N-2) : les accords doivent-ils survivre à une désinstallation ? Une mise à jour **non signée** reprend-elle les accords sans reconfirmation ?

## Vérifié sans constat

- **CH-35 résolu dans le code.**
  - N importe `intersectScope`, `scopeCovers` et `EffectiveScope` (`broker.ts:16-17`), `scopeText` (`service.ts:56`), `accessScopeSchema` et `AccessScope` (contrat `extensions.ts:23`, UI `CodePanel.tsx:6`) depuis `src/core/access` et `src/core/contracts/api/access` : c'est de l'import, sans copie.
  - N ne modifie aucun fichier de K.
  - `GrantScopeFacts`, `scopeAllows`, `allowedTypes` et le `scopeText` propre à N sont absents du code. Seules restent les mentions historiques de la fiche, et un test unitaire (`tests/unit/extensions-code.test.ts:65`) vérifie cette absence.
  - `canonicalScope` (`service.ts:1443`) ne fait que normaliser la forme pour dédoublonner deux accords ; il n'y a aucune logique de couverture.
  - `reachable` et le filtre final par objet n'utilisent que `scopeCovers`.
  - La fiche du projet suit le comportement de K : une portée « type » ou « objet » ne couvre pas `projects.get`. C'est testé en intégration et dans le harnais.
  - Migration `extensions.0002_code` : `extension_grants.scope TEXT NOT NULL`, JSON `AccessScope`. Elle n'est pas encore figée (seule `extensions.0001_registry` figure dans `migrations-frozen`), ce qui est cohérent.
- **Isolation (lecture complète de `host.ts`, `probe.ts`, `sandbox-page.ts`)** :
  - Fenêtre : `sandbox`, `contextIsolation`, `nodeIntegration*: false`, `webSecurity`. Navigation, redirection, `window.open`, `webview`, permissions (y compris celles des périphériques) et téléchargements sont refusés.
  - Session : webRequest annule tout sauf la page `data:` exacte (cadre principal) et `blob:` ; mandataire injoignable ; WebRTC en `disable_non_proxied_udp` ; CSP `connect-src 'none'`, `frame-src 'none'`.
  - Canal : il passe par `wc.ipc`, propre à la page. Le canal principal `IPC_INVOKE_CHANNEL` refuse une origine `data:` (`src/main/main.ts:29-31`, `:159`). Aucun protocole personnalisé n'est déclaré.
  - Worker : les API sont retirées sur toute la chaîne de prototypes ; tout reste signalé par `remaining` bloque l'envoi du code. Le code n'est envoyé qu'après une sonde positive puis `worker-ready`.
  - Processus : il doit être dédié. À toute fin, il est détruit (`forcefullyCrashRenderer`, puis `destroy`).
  - Limites : durée, mémoire (relevé), débit, appels en attente et taille des messages sont appliqués.
  - Plafond global : il est contrôlé sans `await` entre le test et l'inscription (`host.ts:127-158`). Une seule exécution par extension (`service.ts:1089`).
  - Jeton : comparé en temps constant ; il reste lisible par le code, comme le dit l'ADR corrigée.
  - Courtier : fermé à la fin, à l'arrêt, au retrait d'un accord, à la désactivation et à la désinstallation. Changement de compte détecté par relevé toutes les 200 ms (`service.ts:1125`) et à chaque appel. Appels refusés comptés dans la limite.
  - Résultat : il n'est pas conservé en base ; l'interface l'affiche comme texte (React, sans HTML).
  - Chemins d'échappement cherchés sans résultat : `require`, `process`, IPC, preload, `postMessage` du Worker, appels imbriqués, portées voisines, rejeu de jeton.
- **Sonde Linux** :
  - Elle compare le processus isolé au processus principal : `Seccomp_filters` plus élevé, espaces pid, user et net distincts, racine différente de `/`.
  - Les options affaiblissantes (`--no-sandbox`, `--disable-seccomp-filter-sandbox`, `--disable-namespace-sandbox`, `--disable-setuid-sandbox`, `--single-process`, `--no-zygote`, `--in-process-gpu`, `--disable-gpu-sandbox`, `--disable-site-isolation-trials`) sont refusées avant toute création de processus, de même que root.
  - `ELECTRON_DISABLE_SANDBOX` est couvert : Electron le convertit en `--no-sandbox` (mesuré).
  - L'échec est explicite, sans repli.
- **Politique de signature et mises à jour** :
  - La politique est réappliquée à chaque exécution (`policyViolation`), avant l'hôte, et le refus est tracé (test).
  - Une mise à jour ne reçoit aucun accord automatique (`permission_new`). Un changement de clé est refusé (`publisher_changed`), comme une mise à jour non signée d'une version signée.
  - Signature Ed25519 sur les octets exacts de `extension.json`. Entrées en double refusées. Le nom d'éditeur n'est pas signé : seule l'empreinte fait foi, comme l'écrit l'ADR.
- **Retrait pendant un appel.** Après la lecture, `broker.ts:133` ne vérifie que l'existence d'un accord, pas sa portée. Mais `revoke` ferme toujours le courtier (`stopRuns`) avant la fin de l'appel : le résultat n'est pas transmis. L'essai E4 ne montre un défaut qu'en retirant l'accord directement en base, sans passer par `revoke`.
- **Chevauchements.**
  - Les 41 fichiers modifiés sont tous attribués ; `src/main/main.ts` n'est pas modifié.
  - L-1 passe par l'API `documents.*` (`importTemplate`, `exportTemplateFile`, `inspectFile`), sans dupliquer d'adaptateur.
  - Les relances de K (`b632831`) et de L (`9f2b0c1`) ne touchent ni `decision.ts` ni le contrat `documents`.
  - `fingerprintText` est retiré ; `formatFingerprint` est importé du noyau (`labels.ts:11`, `PolicyPanel.tsx:10`).
- **Affirmations du compte rendu.**
  - « 847 tests réussis, 4 ignorés » : plausible, non recompté. `vitest list` compte 792 cas avant développement des boucles et des `each` : sur 5 fichiers, 64 cas listés contre 112 exécutés.
  - « 54 e2e réussis, 1 ignoré » : non rejoué ; plausible (37 spécifications).
  - Les tests sont réels : courtier éprouvé par un double d'hôte déclaré comme tel, harnais Electron réel, 9 extensions malveillantes.
  - Demandes N-1 à N-4 : voir ci-dessus.

---

Rapport de l’agent de revue indépendant (session de coordination, lecture seule), publié tel quel par la coordination
le 2026-09-28 ; décision de la coordination : `../revue-2026-09-28-moment-C-relance1-KLMN.md`.
