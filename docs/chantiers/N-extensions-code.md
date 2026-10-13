# Chantier N — Extensions qui exécutent du code : isolation, courtier, signature (lots X1, X2)

- **Branche** : `claude/chantier-n-extensions-code` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-38 (« Utilisateur : installer une extension. Inspection avant installation, permissions explicites,
  aucun accès silencieux »), pour les extensions qui exécutent du code
- **Décisions du propriétaire** : R-15 (packs sans appartenance obligatoire), R-17 (`REP-20260927-2206-R-17` :
  extensions qui exécutent du code, exécution isolée, permissions demandées explicitement, aucun accès silencieux aux
  fichiers, au réseau ou aux données), **R-29** (`REP-20260928-0615-R-29`, décision déléguée : administrateur
  (installation, plafond) puis utilisateur (poste) ; aucune élévation silencieuse ; signature vérifiée et affichée,
  exigible par politique ; extension non signée sur consentement, marquée, isolée ; paquet altéré refusé ; écritures
  par le noyau et ses droits). Résolutions techniques **RC-01** (sorties d'IA seules soumises à D-08) et **RC-02** avec
  sa **correction du 2026-09-28** (`docs/coordination/REGISTRE_DECISIONS.md`) : l'isolation par le système
  d'exploitation est la frontière de sécurité ; le modèle de permissions de Node n'en est jamais une
  (https://nodejs.org/api/permissions.html) ; sans environnement isolé vérifié, échec explicite, aucun repli.
- **Conception de référence** : `docs/conception/EXTENSIONS_CODE.md` (§3, §3.1, §3.2, plan de vérification §4, lots
  §5).
- **Dépend de** (lecture seule) : API interne et crochet de contrôle d'accès `guardApi` (les appels imbriqués
  `ctx.app.call` y passent, sans marque « interne »), services du noyau, coffre des secrets du poste (que le code
  d'extension ne doit **jamais** atteindre ; le module Extensions ne reçoit dans son contexte qu'une vue
  `ctx.secrets` limitée aux clés `extensions/…`), processus principal Electron et ses réglages de sécurité (`src/main/main.ts`,
  `docs/ARCHITECTURE.md` §7).
- **Responsable** au registre : `UC38.extensions` (transfert du chantier I, clos, module maintenu par COORD depuis) et
  `UC38.extensions-code`.
- **Dettes connues reprises** : chevauchements acceptés CH-27, CH-28 (homonymies sans doublon) et CH-34 (table des
  statuts de méthode étendue par le module Extensions à partir de la table commune) : les conserver.

## Principes (confirmés ; exigences de sécurité non négociables)

- **Isolation par le système d'exploitation = frontière de sécurité**, adaptée à chaque plateforme (par exemple bac à
  sable Chromium correctement configuré, ou mécanisme Windows équivalent) ; **interpréteur sans API hôte** exécuté
  dans ce processus isolé ; **réseau direct interdit par un mécanisme vérifiable** ; aucun accès aux fichiers de
  l'utilisateur, au dossier des réglages, au **coffre des secrets**, aux espaces ; aucun sous-processus.
- Le modèle de permissions de Node peut s'ajouter en défense supplémentaire ; **aucune** promesse de confinement ne
  repose sur lui.
- **Aucun repli silencieux** : sur une plateforme sans environnement isolé **vérifié**, l'exécution d'une extension à
  code **échoue explicitement** ; jamais d'exécution dans le processus principal ni dans un processus Node ordinaire.
  Les extensions déclaratives existantes restent utilisables partout.
- **Courtier de capacités** : seul canal ; chaque appel vérifié contre les permissions accordées et tracé ; aucune API
  ambiante. Ses **lectures passent par le dispatcher** (`ctx.app.call`), pour que le contrôle d'accès du compte
  (chantier K) s'applique aussi ; l'accord des permissions de l'extension reste à N. Pas de second modèle de portée :
  celui de K (`src/core/access/**`) sera repris pour l'octroi par rôles (lot X3).
- **Signature = identité et intégrité**, jamais une autorisation ; isolation et permissions restent vérifiées.
- Écritures (lot X3, hors de cette mission) : par le noyau et les droits du compte ; propositions validées pour les
  seules sorties d'IA (RC-01).

- **Capacités des méthodes `extensions.*` (RC-03)** : le catalogue des permissions se déduit de toutes les méthodes
  d'API ; vous ne déclarez rien ailleurs ; une portée plus fine est une demande au coordinateur ; jamais d'écriture
  dans `src/core/access/**` (chantier K).
- **Environnement de test du Cloud** (revue du moment A, NOUVEAU-KLMN-6) : le harnais e2e lance Electron avec
  `--no-sandbox` sous Linux (`tests/e2e/app.ts`) et le conteneur s'exécute en root ; le bac à sable Chromium y est donc
  désactivé. Dans cet environnement, le résultat attendu d'une exécution d'extension à code est l'**échec explicite**
  (RC-02 corrigée), et c'est ce qu'un test y vérifie. Le parcours positif n'est attendu que là où l'isolation est
  vérifiée (recette Windows, ou environnement de test où le bac à sable est réellement actif, par exemple un
  utilisateur non root) ; toute modification du harnais est une demande au coordinateur.

## Mission 1 (X1 puis X2)

1. **X1 — décisions et contrats** (section « ADR proposées » de cette fiche ; la coordination les consigne) :
   - ADR de l'isolation **par plateforme** : mécanisme retenu, ce qu'il garantit, **limites connues**, ce qui est
     vérifiable sous Linux dans le Cloud et ce qui ne l'est qu'en recette Windows ; plateformes non activées tant que
     non vérifiées ;
   - ADR du courtier (protocole de messages, jetons de capacité, révocation, limites de ressources) ;
   - catalogue des permissions (`EXTENSIONS_CODE.md` §3) et format de manifeste **étendu de façon additive** (une
     extension déclarative reste valide et inchangée) ;
   - signature : format (empreinte du paquet signée, identité de l'éditeur), vérification, affichage, politique
     d'équipe (exiger, liste d'éditeurs approuvés), refus d'un paquet altéré ou d'une signature invalide ;
   - évaluation des composants (interpréteur, bibliothèques) **avec leurs licences** avant adoption.
2. **X2 — exécution isolée en lecture** : processus isolé et interpréteur ; courtier en **lecture seule** (données
   d'un projet ou d'un type d'objet accordés) ; journal des appels ; limites (mémoire, durée, débit) ; arrêt et
   révocation ; installation avec accord explicite des permissions demandées (propriétaire de l'espace en attendant
   les comptes du chantier K) ; tests de sécurité du plan §4 applicables à X2.

Hors mission : écritures, fichiers choisis, réseau déclaré, points d'extension de l'interface (X3) ; octroi par rôles
(avec K) ; revue indépendante de sécurité et recette Windows (X4).

## Mission 2 (UC-38) — lot X3, partie 1 : écritures en propositions, fichiers choisis, hôtes réseau

Moment A du 2026-09-28 : `docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md` (décisions D2-1 à
D2-10 de la coordination, choix techniques réversibles ; revues publiées dans `docs/chantiers/controle/revues/`).
Préalables : relance 3 intégrée ; K intégré avant le point 4 ; M intégré (`e716b89` : `boundedFetch`, `checkEndpoint`).
Fichiers : ceux de la mission 1.

1. **`data.write`** : **propositions de création** seulement (D2-8, A2c-2), par `proposals.create` (mécanisme du
   noyau) appelé par le dispatcher (`ctx.app.call`, D2-6), sous le contrôle d'accès de K ; `sourceKind`
   (`extension`) et `sourceId` fixés par le courtier, jamais par l'extension ; modification, transition et
   suppression refusées avec un message clair ; aucune autre forme de proposition dans le module Extensions ; libellé
   et description de `data.write` alignés ; application par politique hors mission (EC-47).
2. **`files.choose`** : par la méthode existante `shell.chooseFile` (aucun nouveau dialogue) ; contenu remis en lecture
   seule, borné ; chemins contrôlés avec `src/backend/util/paths.ts` ; libellé de la permission aligné (« Lire »).
3. **`network.hosts`** : hôtes déclarés et accordés ; adresse analysée par `checkEndpoint`, `originOf`, `hostOf`
   (`src/core/providers/endpoint.ts`, M, lecture seule), normalisée (IDN, port) ; HTTPS seulement ; boucle locale,
   adresses privées, de lien local et `169.254.169.254` refusées sauf déclaration explicite, **sur l'adresse résolue**
   (fonction `fetchFn` de `boundedFetch`, contre le changement d'adresse DNS) ; aucun identifiant ambiant ; messages
   passés par `scrubSecrets` ; requêtes faites par le processus principal avec `boundedFetch` ; tracées. La
   classification des adresses privées et de lien local est écrite dans **un seul** fichier du module Extensions.
4. **Plafond** : l'accord actuel reste contenu dans le plafond de `setPolicy`, vérifié par `scopeContains` de K
   (lecture seule), jamais par une logique propre.
5. Suffixes des modèles lus par `templateExtensions()` de L ; **L-5** (REP) : `documents.inspectFile` rend `unreadable`
   (`part`, `reason`, `metadata`) et la remarque `unreadable_part` ; le plan d'extension les affiche, ou écarte la
   remarque s'il affiche déjà `unreadable`.
6. **Mode équipe** (D2-9, R-29 déléguée) : accords de la mission 2 au niveau de l'espace, comme X2 ; l'écran d'accord
   affiche « accord valable pour tous les postes de l'espace » ; l'écran de politique dit que le courtier ne peut pas
   vérifier qu'une extension qui a le réseau n'utilise pas d'IA (D-08).

- **Hors mission** : application par politique (EC-47), accord propre au poste (EC-46), `ui.panel`, `schedule`, X4.
- **Critères** : tests du plan de sécurité §4 applicables à X3 (écriture refusée hors accord, proposition créée, hôte non
  déclaré refusé, adresse privée refusée y compris après résolution, fichier hors choix refusé) ; parcours isolé rejoué
  en utilisateur non root par la coordination ; `npm run verify` et `npm run licenses` ; aucune diffusion avant X4.

## Mission 3 (UC-38, lot X3 partie 2) — lancée le 2026-09-29 (LIV-20260929-0830-N)

Moment A du 2026-09-29 : `docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md` (version 2, §6 ; choix réversibles D3-1 à D3-10 ; revue indépendante
`docs/chantiers/controle/revues/2026-09-29-moment-A-missions3.md`). Mission 2 close le 2026-09-29 (décision du
propriétaire R-32, périmètre de la mission seulement : ni validation finale du chantier, ni validation des cas
d'usage, ni diffusion). **Rien n'est à faire avant la livraison du lancement** (accord du propriétaire, vérification de
levée, pré-câblages nommés pour les parties qui en dépendent). Contenu, préalables, critères et hors mission : document
du moment A ; résumé et limites conservées (R-32) ci-dessous.

- **Contenu** : essais M2R6-N-2 (X10, X12, X15, X16) en tests ; ADR puis implémentation de `ui.panel` (après le point
  d'extension P3-7) ; `schedule` (compte d'une exécution planifiée fixé dans l'ADR avec K) ; écritures autres que la
  création (propositions de modification et de transition après P3-6 ; application par politique avec la liste commune
  des opérations sensibles, après son adoption par M) ; accord propre au poste après l'inscription d'un poste par K.
- **Limites et suites conservées** : X4 (plan de vérification de sécurité exécuté en entier et revue indépendante
  d'ensemble) hors mission ; **revue de sécurité** : revue indépendante à chaque lot, revue d'ensemble avant toute
  diffusion (audit externe éventuel : choix du propriétaire) ; Windows et macOS non activés (échec explicite) tant que
  leur isolation n'est pas vérifiée (évasion simulée sous Windows, RC-02) ; le courtier ne peut pas vérifier l'usage des
  données envoyées au réseau ; dialogue du système laissé ouvert après abandon ; seuls les espaces connus des réglages
  exclus du choix de fichier ; décompte dépendant de la mesure du calcul par Electron ; aucune diffusion avant X4.

## Mission 4 (vague 7, R-39) — lancée le 2026-09-30 (LIV-20260930-1520-N)

Dans l'ordre : (1) suites mineures LN6-2 à LN6-5 ; (2) accord propre au poste (EC-46, point 5 de la mission 3), sur le
nœud du poste de K (lecture seule, `sync.node`) ; (3) X4 sous Linux : plan de vérification de sécurité de
`docs/conception/EXTENSIONS_CODE.md` §4 exécuté en entier (harnais existants, bac à sable réel en utilisateur non root),
chaque ligne consignée (fait, preuve, non vérifiable sous Linux) ; revue indépendante d'ensemble par un agent distinct ;
Windows : recette ; (4) pack apporté par une extension, côté manifeste et installation (G fournit l'import des packs).
Règle R-42 : une question technique n'arrête pas le travail ; choix réversible le plus sûr noté « choix réversible, à
revoir ». Fichiers : section ci-dessous inchangée (`src/backend/modules/extensions/**` couvre `station.ts`).

## Fichiers attribués (seuls modifiables)

- Module Extensions (transfert) : `src/core/contracts/api/extensions.ts`, `src/core/extensions/**`,
  `src/backend/modules/extensions/**`, `src/renderer/features/extensions/**`
- `src/main/extension-host/**` (nouveau : création et confinement du processus isolé ; son branchement dans le
  processus principal est une demande au coordinateur)
- `tests/unit/extensions*.test.ts`, `tests/integration/extensions-x3-securite.test.ts`, `tests/integration/extensions-code.test.ts`, `tests/integration/extensions-formats.test.ts`, `tests/integration/extensions-revue-x4.test.ts`, `tests/integration/extensions-packs.test.ts`, `tests/integration/extensions-station.test.ts`, `tests/integration/extensions-schedule.test.ts`, `tests/integration/extensions.test.ts`, `tests/integration/extensions-panel.test.ts`, `tests/integration/extensions-x3.test.ts`,
  `tests/integration/extension-active-content.test.ts`, `tests/e2e/extensions.spec.ts`, `tests/e2e/extensions-panels-droit.spec.ts`, `tests/e2e/extensions-x3.spec.ts`, `tests/e2e/extensions-panel.spec.ts`, `tests/e2e/extensions-schedule.spec.ts`, `tests/e2e/extensions-applied.spec.ts`, `tests/e2e/extensions-apply.spec.ts`, `tests/e2e/extensions-code.spec.ts`,
  `tests/fixtures/extensions/**`, `tests/security/extensions/**` (extensions de test malveillantes)
- `docs/chantiers/N-extensions-code.md`

Tout autre fichier est en lecture seule, en particulier `src/main/main.ts`, `src/preload/**`,
`src/backend/app/secrets.ts`, `docs/conception/EXTENSIONS_CODE.md`, `DEPENDENCIES.md` et le Studio (l'origine
« extension » affichée au Studio reste à COORD, ligne `UC38.origine-visible`).

**Point connu à reprendre dans vos fichiers** (contre-revue du moment A) : `currentTemplates()`
(`src/backend/modules/extensions/service.ts`) rattrape toute erreur ; depuis que les appels imbriqués passent par le
contrôle d'accès, un refus `FORBIDDEN` de `documents.listTemplates` y serait affiché comme « modèle absent ». Ne
rattraper que l'absence réelle (module Documents indisponible) et laisser remonter un refus.

**Demandes prévisibles** (NOUVEAU-KLMN-13), à écrire dans « Demandes au coordinateur » dès que le besoin est précis :
branchement de l'hôte isolé dans le processus principal (`src/main/main.ts`) et dans l'application
(`src/backend/app/backend-app.ts`, par exemple une option d'injection comme le coffre des secrets) ; règles de
frontières (`scripts/check-boundaries.mjs` : le processus principal n'accepte aujourd'hui que `electron`, `node:*` et
`zod`, et un module backend ne peut pas importer `src/main`) ; construction (`vite.config.mts`, `package.json`,
`electron-builder.yml`) ; dépendance nouvelle (`DEPENDENCIES.md`, revue de licence) ; harnais e2e
(`tests/e2e/app.ts`). En attendant la réponse, avancez sur l'ADR et le code isolé de vos fichiers.

## Résultats attendus

1. ADR proposées complètes (isolation par plateforme et limites, courtier, permissions, manifeste, signature).
2. Une extension à code de démonstration, signée, installée avec accord explicite, lit les données accordées par le
   courtier dans un processus isolé vérifié ; chaque appel est tracé ; révocation effective.
3. Sur une plateforme sans isolation vérifiée : échec explicite, aucun repli.

## Critères de validation

- Tests de sécurité (`tests/security/extensions/**` ou équivalent) : lecture d'un fichier, du dossier des réglages et
  du coffre des secrets ; connexion réseau directe ; sous-processus ; `require` d'un module ; accès à l'interface ;
  appel sans permission, avec permission retirée, avec portée voisine ; boucle infinie, allocation massive, messages
  en rafale ; révocation pendant l'exécution et rejeu d'appels ou de jetons antérieurs ; paquet altéré, signature
  invalide, extension non signée sans consentement → **chaque tentative échoue**, rien ne sort, tentative tracée.
- Intégration : installation, accord, exécution en lecture, désactivation ; extension déclarative inchangée.
- e2e : installation d'une extension à code signée, accord, puis — là où l'isolation est vérifiée — résultat
  affiché et révocation ; dans le Cloud (`--no-sandbox`, root), échec explicite affiché, aucun résultat produit.
- `npm run verify` et `npm run licenses` verts. Ce qui n'est vérifiable que sous Windows est écrit comme non vérifié.

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md` (ID stable `N-<n>`, statut exact `en attente d'une réponse`,
session, branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer).

### N-1 — Brancher l'hôte isolé des extensions dans le processus principal
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — commit efb0cf6 — 2026-09-28T07:55Z
- Session destinataire : session_01PxEk2xhamsWWerisv9LeeM
- Question exacte : « Pouvez-vous ajouter à `src/main/main.ts` le branchement de l'hôte isolé des extensions : après la création de `BackendApp`, `const extensionHost = createExtensionHost();` puis `registerExtensionHost(b, extensionHost);`, et dans `will-quit`, `extensionHost.dispose();` (imports : `createExtensionHost` depuis `./extension-host`, `registerExtensionHost` depuis `../backend/modules/extensions/host-port`) ? »
- Précision (relance 2) : l'arrêt de l'hôte à la fermeture de la fenêtre principale n'exige aucun message particulier : après `dispose()`, `status()` répond « l'hôte isolé est arrêté (fermeture de l'application) » et toute exécution échoue explicitement avec ce motif.
- Contexte : ADR-N2 (port d'hôte). `src/main/extension-host/**` et le port sont dans mes fichiers ; `main.ts` est en lecture seule. Frontières : `main` peut importer `backend` ; aucune dépendance externe nouvelle (seulement `electron` et `node:*`) ; `scripts/check-boundaries.mjs` et la construction ne changent pas (le préchargement du canal est écrit par l'hôte dans un dossier privé, empreinte contrôlée avant chaque chargement).
- Options : (a) branchement tel quel (recommandé) ; (b) option d'injection dans `BackendAppOptions` (comme le coffre) — plus propre à terme, mais modifie `backend-app.ts`.
- Bloqué : dans l'application assemblée, l'exécution d'une extension à code échoue explicitement (« aucun environnement isolé n'est branché ») tant que ce branchement manque ; le parcours positif n'est vérifié que par le harnais du chantier (`tests/e2e/extensions-host.spec.ts`).
- Peut continuer : tout le reste (courtier, journal, installation, signature, interface, essais de sécurité par le harnais).
- Réponse en vigueur : REP-20260928-0900-N-1
- Historique des réponses : REP-20260928-0900-N-1

### N-2 — Consigner les ADR N1 à N5 et mettre à jour la conception partagée
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — commit efb0cf6 — 2026-09-28T07:55Z
- Session destinataire : session_01PxEk2xhamsWWerisv9LeeM
- Question exacte : « Pouvez-vous consigner les ADR proposées N1 à N5 de cette fiche (`docs/ARCHITECTURE_DECISIONS.md`) et reporter leur état dans `docs/conception/EXTENSIONS_CODE.md` (§2 « État actuel », §5 lots X1 et X2), `docs/ARCHITECTURE.md` §7 et `docs/STATUS.md` ? »
- Contexte : ces fichiers sont tenus par la coordination ; le lot X1 est rédigé ici.
- Options : consigner telles quelles ; ou demander des corrections (je les reporte dans la fiche).
- Bloqué : rien dans le code.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-N-2
- Historique des réponses : REP-20260928-0900-N-2

### N-3 — Exécuter le parcours positif dans le Cloud avec un utilisateur non root
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — commit efb0cf6 — 2026-09-28T07:55Z
- Session destinataire : session_01PxEk2xhamsWWerisv9LeeM
- Question exacte : « Acceptez-vous que la vérification du parcours positif et des essais de sécurité de l'hôte isolé soit rejouée au moment C avec un utilisateur non root (variable `POS_E2E_SANDBOX_USER=<utilisateur>` lue par `tests/e2e/extensions-host.spec.ts` ; sans elle, la spécification vérifie l'échec explicite en root avec `--no-sandbox`) ? »
- Contexte : NOUVEAU-KLMN-6. Mesuré : un utilisateur non root du conteneur obtient un bac à sable Chromium actif (seccomp 2, espaces de noms). Le harnais commun `tests/e2e/app.ts` n'est pas modifié.
- Options : (a) variable facultative, rejouée par la coordination ; (b) adapter le harnais commun (demande séparée).
- Bloqué : rien ; la variable est facultative.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-N-3
- Historique des réponses : REP-20260928-0900-N-3

### N-4 — Reporter le contrat étendu du module Extensions et la migration `extensions.0002_code`
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — commit bce729d — 2026-09-28T08:19Z
- Session destinataire : session_01PxEk2xhamsWWerisv9LeeM
- Question exacte : « À l'intégration, pouvez-vous inscrire au journal des contrats (`docs/CONTRACTS.md`) l'extension additive du contrat `extensions.*` (8 méthodes : `grant`, `revoke`, `run`, `stop`, `activity`, `policy`, `setPolicy`, `isolation` ; champs ajoutés à `ExtensionInspection` (dont `existingGrants`, `grantsNeedReconfirmation`), `ExtensionSummary`, `ExtensionDetail`, paramètres facultatifs `acceptUnsigned`, `grants` et `keepGrants` de `extensions.install` ; **dépendance de contrat** : `grant.scope = accessScopeSchema` de K, stocké en JSON `AccessScope` dans `extension_grants.scope` (toute évolution d'`AccessScope` touche `extensions.*` et ces données) ; champ facultatif `execution` du manifeste v1 ; fichier `extension.sig`), la migration `extensions.0002_code` (liste `INTEGRATED` de `tests/unit/migrations-frozen.test.ts`), et les événements `extensions.permission_granted`, `permission_revoked`, `run_completed`, `run_failed`, `policy_changed` (tous avec `data.summary`) ? »
- Contexte : fichiers tenus par la coordination ; aucune méthode existante n'est modifiée ; RC-03 : les capacités des nouvelles méthodes sont déduites (règle par défaut de K) — une portée plus fine n'est pas demandée à ce stade.
- Options : inscrire tel quel.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-N-4
- Historique des réponses : REP-20260928-0900-N-4

### N-5 — Inscriptions de la mission 2 (registre, contrat, migration)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — commit (voir le journal) — 2026-09-28T12:32Z
- Session destinataire : session_01PxEk2xhamsWWerisv9LeeM
- Question exacte : « À l'intégration de la mission 2, pouvez-vous : (1) inscrire au registre `src/core/extensions/addresses.ts` comme fichier unique de la classification des adresses (responsable N, lisible par tous) ; (2) inscrire au journal des contrats l'extension additive de `extensions.*` (manifeste `network.hosts`, `grant.hosts`, `ExtensionGrant.hosts`, `ExtensionPolicy.ceiling` et `setPolicy.ceiling`, capacités du courtier `proposals.create`, `files.choose`, `network.fetch`, refus `write_refused`) ; (3) figer la migration `extensions.0003_x3` ? »
- Contexte : mission 2 (ADR-N6). Aucune dépendance nouvelle. Le nom réservé au test, `unreadable` de L-5, est lu sans dépendre de son intégration.
- Options : inscrire tel quel.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-1330-N-5 ((1) fait ; (2) et (3) à l'intégration, après M2-N-1)
- Historique des réponses : REP-20260928-1330-N-5

### N-6 — Point d'extension de l'interface pour `ui.panel` (P3-7) et revue de l'ADR-N8
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — commit (voir le journal) — 2026-09-29T08:42Z
- Session destinataire : session_01PxEk2xhamsWWerisv9LeeM
- Question exacte : « Pouvez-vous (1) faire revoir l'ADR-N8 (`ui.panel` : interface décrite par des données, rendue par les composants de l'application, aucun contenu tiers exécuté ni affiché comme HTML dans le processus de l'interface) ; (2) pré-câbler le point d'extension P3-7 : un emplacement « panneaux d'extension » dans l'écran d'un projet et dans l'accueil de l'espace (contrat dans `src/renderer/features/types.ts` et `registry.ts`, comme D3-5 et D3-6), que N remplira depuis `src/renderer/features/extensions/**` ; (3) dire si la variante « vue web isolée » (ADR-N8, option B) doit rester écartée ? »
- Contexte : mission 3, point 2 ; l'implémentation attend la revue et le pré-câblage (D3-9). Aucun fichier d'un autre responsable n'est modifié par N.
- Options : (A) interface décrite par des données (proposée) ; (B) vue web dans un processus de rendu isolé propre (écartée pour l'instant) ; (C) `iframe` dans le processus de l'interface (refusée : pas d'isolation par le système).
- Bloqué : l'implémentation de `ui.panel`.
- Peut continuer : tout le reste.
- Réponse en vigueur : REP-20260929-0925-N-6 (ADR à corriger ; option A ; B écartée, C refusée ; P3-7 pré-câblé)
- Historique des réponses : REP-20260929-0925-N-6

### N-7 — Compte d'une exécution planifiée (ADR-N7, A3-N-2) et inscriptions de la mission 3
- Statut : répondue
- Répondant attendu : coordination (avec K)
- Pris en charge par : aucune
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — commit (voir le journal) — 2026-09-29T08:42Z
- Session destinataire : session_01PxEk2xhamsWWerisv9LeeM
- Question exacte : « Pouvez-vous (1) confirmer avec K la règle de l'ADR-N7 : une exécution planifiée s'exécute sous le compte actif du poste seulement s'il est le compte qui a accordé la planification (identifiant enregistré à l'accord), lancée par le dispatcher (contrôle d'accès de K sur `extensions.run`) ; sinon elle est reportée et tracée ; en mode individuel, le profil du poste ; aucune exécution « au nom » d'un autre compte ; (2) dire si l'arrêt d'une exécution déjà lancée quand le compte perd la permission doit être ajouté (aujourd'hui : chaque appel au courtier reste contrôlé par K, l'exécution n'est pas arrêtée d'office) ; (3) à l'intégration : inscrire au journal des contrats `grant.schedule`, `ExtensionGrant.schedule`, `ExtensionRunRecord.trigger`, l'événement `extensions.schedule_skipped`, et figer la migration `extensions.0004_schedule` ? »
- Contexte : mission 3, point 3. Aucune méthode d'API nouvelle (aucune précision RC-03 nouvelle à demander à K).
- Options : confirmer ; ou exécution sous le compte qui a accordé même s'il n'est pas actif (exigerait un mécanisme de K, non disponible).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260929-0905-N-7 (règle retenue, REP-20260929-0945-K-11 (d) ; arrêt d'office non exigé ; inscriptions à l'intégration ; `files.choose` refusé en exécution planifiée)
- Historique des réponses : REP-20260929-0905-N-7

### N-8 — Précisions d'accès (RC-03) des méthodes des panneaux (ADRN8-10)
- Statut : en attente d'une réponse
- Répondant attendu : coordination (transmission à K)
- Pris en charge par : aucune
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — commit (voir le journal) — 2026-09-29T09:33Z
- Session destinataire : session_01PxEk2xhamsWWerisv9LeeM
- Question exacte : « Pouvez-vous transmettre à K la demande de précisions d'accès des deux méthodes nouvelles de N : (1) `extensions.panels` { placement, projectId? } (lecture des panneaux d'un emplacement) : proposition « lire un panneau de projet = lire le projet (`projects.get` sur ce projet) ; panneau de l'accueil = lecture de l'espace » ; (2) `extensions.panelAction` { id, placement, projectId?, instanceId?, action?, values? } (« Afficher », « Actualiser » ou action : lance une exécution isolée) : proposition « même règle que `extensions.run` (écriture), portée du projet du panneau s'il y en a un » ; jamais « toujours permise » ? »
- Contexte : mission 3, point 2 (ADR-N8 corrigée). En attendant, règle par défaut de K (écriture, portée espace, permission explicite) ; N vérifie aussi, dans le service, que le compte peut lire le projet du panneau (rien rendu sinon).
- Options : proposition ci-dessus ; ou toute règle plus stricte de K.
- Bloqué : rien (règle par défaut prudente).
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### N-9 — Statut de X4 dans `docs/conception/EXTENSIONS_CODE.md` (X4-11, MC11-N-1)
- Statut : répondue
- Réponse en vigueur : LIV-20261001-0125-N (la coordination a réécrit l'état en tête de `EXTENSIONS_CODE.md`, `cde9ca3`)
- Répondant attendu : coordination
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — 2026-09-30T22:02Z
- Question exacte : « Pouvez-vous écrire dans `docs/conception/EXTENSIONS_CODE.md` (fichier tenu par la coordination,
  hors de mes fichiers attribués : `check-overlaps` le signale bloquant) l'état de X4 : **X4 non fait** — plan §4 exécuté
  sous Linux par N (fiche N, « X4 sous Linux ») ; revue indépendante publiée (`revues/2026-09-30-revue-independante-X4.md`,
  « satisfait sous réserves, Linux seulement ») ; restent X4-1 (« droits du processus hôte ») et la recette Windows ; la
  relecture interne de N (annexe de la fiche N) n'en tient pas lieu ? »
- Contexte : LIV-20260930-2130-N et LIV-20260930-2200-N demandaient cette écriture à N ; choix réversible, à revoir : N
  rend le fichier à l'état de l'assemblage et remet le texte ici, et verse le rapport de la relecture interne dans sa fiche
  (option « dans votre fiche ») plutôt que dans un nouveau fichier de `docs/chantiers/`.
- Bloqué : rien. Peut continuer : tout.

### N-10 — Rédaction proposée pour la ligne 6 de `docs/conception/EXTENSIONS_CODE.md` (MC13-N-2)
- Statut : répondue
- Réponse en vigueur : LIV-20261001-0125-N (état de X4 réécrit en tête de `EXTENSIONS_CODE.md` par la coordination, `cde9ca3`)
- Répondant attendu : coordination (fichier tenu par la coordination)
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — 2026-10-01
- Rédaction proposée (remplace « **X4 non fait** (plan de la section 4 exécuté en entier, revue indépendante d'ensemble,
  recette Windows) ») : « **X4 non fait** : restent l'essai X4-1 (« droits du processus hôte ») et la recette Windows ;
  déjà faits sous Linux : plan de la section 4 exécuté (chantier N, fiche N, « X4 sous Linux ») et revue indépendante
  (`docs/chantiers/controle/revues/2026-09-30-revue-independante-X4.md`, « satisfait sous réserves »). »
- Bloqué : rien.

### N-11 — Essai X4-1 (« droits du processus hôte ») : à confier à un autre intervenant (MC14, R-42)
- Statut : répondue
- Réponse en vigueur : LIV-20261001-0230-N (choix réversible de la coordination) : X4-1 confié à un essai indépendant
  hors du produit ; essai non exécuté (`docs/chantiers/controle/revues/2026-10-01-essai-X4-1.md`) ; la suite est une
  décision du propriétaire. N : aucune action sur X4-1 ; disponible pour lire un résultat et corriger le confinement.
- Décision du propriétaire qui tient la réserve ouverte : **R-43** (LIV-20261001-0745-N, `REGISTRE_DECISIONS.md`) :
  l'essai X4-1 doit être réellement mené sur un **poste Linux de recette** où la construction d'un bac à sable est
  autorisée ; `probe.ts` seul ne suffit pas ; X4 reste « non fait » jusque-là, code d'extension non activé sous Windows
  et macOS (échec explicite, inchangé). Ce n'est pas une suite que N peut clore en Cloud ; sources de l'essai :
  `docs/chantiers/controle/revues/2026-10-01-essai-X4-1.md` et `…/2026-10-01-essai-X4-1/` (ni compilées ni lancées par N).

### N-12 — Trace des accords propres au poste dans l'historique commun (MC11-N-3, EC-46)
- Statut : répondue
- Réponse en vigueur : LIV-20261001-0910-N (choix réversible de la coordination, à revoir ; `REGISTRE_DECISIONS.md`,
  ligne « Moment C MC16 ») : option (a), trace gardée dans l'historique commun ; elle n'ouvre aucun droit ; limite
  gardée par le test de N.
- Répondant attendu : coordination
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — 2026-10-01T07:54Z
- Question exacte : « Les événements `extensions.permission_granted` et `extensions.permission_revoked` (permission,
  portée, hôtes, planification, compte, nœud) d'un accord propre au poste doivent-ils, comme les lignes d'accord, rester
  sur le poste (hors de l'historique commun copié par l'état initial du point et les sauvegardes), à l'image de R-35 Q3
  pour les enregistrements ? »
- Choix réversible, à revoir (R-42) : **trace gardée dans l'historique commun** (piste d'audit intacte ; `events` est
  une table du noyau, hors des fichiers de N) ; elle n'ouvre aucun droit. Limite gardée par un test
  (`extensions-station.test.ts` : trace présente au point et sur le poste qui rejoint, aucun accord, exécution refusée).
- Options : (a) garder (actuel) ; (b) événement réduit dans l'historique commun (sans hôtes, compte ni nœud) et détail
  dans une table propre au poste (migration nouvelle de N) ; (c) aucun événement commun pour un accord propre au poste
  (demande au responsable du noyau si un historique propre au poste est voulu).
- Bloqué : la fermeture d'EC-46 (« reste avant fermeture : trace des accords »). Peut continuer : tout.
- Répondant attendu : coordination
- Posée par : chantier N — session session_01PxEk2xhamsWWerisv9LeeM — branche claude/chantier-n-extensions-code — 2026-10-01T01:29Z
- Question exacte : « La session Cloud du chantier N ne réalise pas l'essai X4-1 : pouvez-vous le confier à un autre
  intervenant ou à un poste de recette ? »
- Ce qui a été essayé : une tentative a été engagée dans cette session (LIV-20260930-2200-N, -2345-N, -0045-N,
  -0125-N) ; elle n'a pas abouti et la session ne la poursuit pas. Aucun élément de l'essai n'est versé au dépôt.
- Disponible pour l'essai : harnais `tests/fixtures/extensions/host-harness/main.ts`, parcours non root
  `POS_E2E_SANDBOX_USER=tester node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts`, contrôles `/proc` de
  `src/main/extension-host/probe.ts` (ligne « Droits du processus hôte » du tableau X4).
- Conséquence : X4 reste **non fait** ; ligne « Droits du processus hôte » : **non fait**. Rien d'autre n'est bloqué.
- Bloqué : X4-1 dans cette session. Peut continuer : tout le reste.

## ADR proposées

Rédigées par le chantier N le 2026-09-28 (lot X1). **Nature : hypothèses techniques réversibles (agent)**, prises dans
le cadre de R-17, R-29 (décision déléguée) et RC-01 à RC-04 ; la coordination les consigne. Aucune n'est une décision
du propriétaire. Mesures faites dans le conteneur Cloud (Linux 6.18, Electron 44) le 2026-09-28, citées comme
« mesuré ».

### ADR-N1 — Isolation par plateforme : processus de rendu Chromium en bac à sable, vérifié avant chaque exécution

- **Mécanisme retenu** : chaque exécution crée un **processus de rendu Chromium dédié** (fenêtre cachée,
  `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, préchargement réduit au canal de messages).
  **Session** (reformulé en relance 3, R2-N-6) : une seule session **en mémoire**, partagée par les exécutions (jusqu'à
  4 simultanées). Ce qui sépare les exécutions : origines **opaques** (`data:` et `blob:` propres à chaque page, donc
  aucun stockage commun), API de stockage retirées du Worker, cache désactivé. En plus, la session est vidée à la fin de
  chaque exécution (`clearStorageData`, `clearCache`, sans attente) : c'est une défense supplémentaire, pas la garantie. Le code de l'extension s'exécute dans un
  **Worker** de ce processus dont les API réseau, de stockage et de création de contextes sont retirées avant le
  chargement du code (couche « interpréteur sans API hôte », ADR-N2). Aucune dépendance nouvelle.
- **Ce qui est la frontière** : le bac à sable du **système** appliqué par Chromium au processus de rendu, **pas**
  l'interpréteur, **pas** le modèle de permissions de Node (jamais utilisé comme garantie,
  https://nodejs.org/api/permissions.html).
- **Vérification avant envoi du code** (sonde du processus principal, `src/main/extension-host/probe.ts`) : le code
  n'est transmis qu'après une sonde positive du processus créé ; sinon le processus est détruit et l'exécution
  **échoue explicitement** (`isolation_unavailable`), sans aucun repli.
  - **Linux** (révisé en relance 1) : aucune option de lancement qui affaiblit le bac à sable (`--no-sandbox`,
    `--disable-seccomp-filter-sandbox`, `--disable-namespace-sandbox`, `--disable-setuid-sandbox`, `--single-process`,
    `--no-zygote`, `--in-process-gpu`, `--disable-gpu-sandbox`, `--disable-site-isolation-trials`) **et**, **comparé au
    processus principal** : `Seccomp: 2` avec plus de filtres (`Seccomp_filters`) que le processus principal,
    `NoNewPrivs: 1`, `NSpid` imbriqué, espaces de noms `pid`, `user` et `net` distincts, racine de fichiers distincte
    (`/proc/<pid>/root`). **Écart mesuré à la demande de la relance** : Chromium ne crée pas d'espace de noms de
    montage (`mnt`) propre au processus de rendu (même valeur que le processus principal, mesuré le 2026-09-28) ;
    l'isolation des fichiers repose sur un `chroot` dans un dossier vide (racine mesurée `/proc/<pid>/fdinfo`) et sur
    seccomp : c'est donc la racine qui est contrôlée, pas `mnt`.
    Mesuré : en root avec `--no-sandbox` (harnais e2e du Cloud) → `Seccomp: 0`, `NSpid` simple, même espace réseau →
    **non vérifié** ; en utilisateur non root sans `--no-sandbox` → `Seccomp: 2`, `NSpid: 855 4 1`, espace réseau
    distinct → **vérifié**.
  - **Windows** : `app.getAppMetrics()` du processus : `sandboxed === true` et niveau d'intégrité `untrusted` ou
    `low`. **Plateforme non activée** tant que la recette Windows (X4) n'a pas exécuté le plan §4 : l'exécution y
    échoue explicitement (« plateforme non activée »). Activation = une ligne de `PLATFORM_ACTIVATION`, après recette.
  - **macOS** : non activée (aucune vérification possible ici).
- **Ce qui est garanti sous Linux quand la sonde est positive** (garanties de Chromium, non réécrites ici) :
  seccomp-bpf interdit au processus d'ouvrir un fichier par lui-même (accès au système de fichiers seulement par le
  courtier de Chromium, limité à ses besoins), de créer une socket réseau et de lancer un programme ; espaces de noms
  utilisateur, PID et réseau propres ; racine de fichiers vide. Le réseau que Chromium ferait **pour** la page
  (fetch, WebSocket, WebRTC…) passe par le processus réseau : il est coupé par la session dédiée (toute requête
  annulée par `webRequest`, mandataire injoignable, WebRTC limité aux flux mandatés, permissions refusées,
  téléchargements, navigations, fenêtres et `webview` refusés) et par la politique de contenu (`connect-src 'none'`).
- **Limites connues** (écrites, non résolues par X2) :
  1. une faille du noyau ou de Chromium (évasion inconnue) n'est pas couverte ; mises à jour d'Electron requises ;
  2. le bac à sable Linux exige les **espaces de noms utilisateur non privilégiés** (mode mesuré et pris en charge) ;
     le mode **setuid** (`chrome-sandbox`, sans espace de noms utilisateur) **n'est pas pris en charge** par la sonde
     (contrôle « espace de noms utilisateur distinct ») : sur un poste où les espaces de noms utilisateur sont
     restreints, l'exécution échoue explicitement (échec fermé ; hypothèse de lecture, non mesurée, R1-N-5) ; toujours
     en root, échec explicite ;
  3. la coupure du réseau « pour la page » dépend de la configuration de la session (processus principal) ; elle est
     testée (serveur local jamais atteint) mais pas prouvée pour toute API future de Chromium : toute nouvelle API
     réseau exposée aux Workers doit être ajoutée à la liste retirée et au test ;
  4. canaux auxiliaires (temps, mémoire) non traités ; un Worker peut consommer un cœur jusqu'à la limite de durée ;
  5. la simulation d'une évasion **par du code natif** (plan §4, « droits du processus hôte ») n'est pas exécutée :
     X2 vérifie les attributs de confinement du noyau (sonde) et les refus observables depuis le code JavaScript ;
     l'essai natif relève de X4 (revue indépendante, recette Windows).
- **Vérifiable dans le Cloud** : l'échec explicite (root, `--no-sandbox`) et, avec un utilisateur non root, le
  parcours positif et les essais de sécurité JavaScript (voir « Critères »). **Seulement en recette Windows** : tout
  ce qui concerne `win32` (non vérifié à ce jour).

### ADR-N2 — Courtier de capacités, jetons, limites, arrêt et révocation

- **Correction (relance 1)** : le jeton de capacité n'est **pas** un secret vis-à-vis du code isolé (il transite par
  le même processus et le même Worker) ; la sécurité repose sur le **routage** : l'hôte n'accepte les messages que du
  processus de rendu de cette exécution (canal propre à la page) et les relaie au courtier de **cette** exécution, qui
  compare le jeton à l'exécution active ; après la fin, l'arrêt ou le retrait, le courtier est fermé et tout appel est
  refusé. Le jeton sert à tracer et à refuser le rejeu, pas à authentifier le code.
- **Canal unique** : Worker ⇄ page d'amorçage (même processus isolé) ⇄ préchargement (monde isolé) ⇄ processus
  principal (hôte) ⇄ courtier du backend. Le Worker ne voit que `pos.call(capacité, paramètres)` (promesse) ; toutes
  les autres API sont retirées du Worker (`fetch`, `XMLHttpRequest`, `WebSocket`, `WebSocketStream`, `WebTransport`,
  `EventSource`, `importScripts`, `Worker`, `SharedWorker`, `BroadcastChannel`, `indexedDB`, `caches`, `navigator`
  réduit…). Ce retrait est une **défense supplémentaire**, pas la frontière (ADR-N1).
- **Protocole** (JSON, version 1) : appel `{ v: 1, kind: 'call', seq, token, capability, params }` ; réponse
  `{ kind: 'reply', seq, ok, data | error }` ; fin `{ kind: 'done', ok, result | error }`. Tailles **en octets** : message
  entrant 64 Kio, réponse du courtier 1 Mio, message de fin borné par sa propre limite (résultat 256 Kio, R1-N-7) ;
  tout message mal formé arrête l'exécution.
- **Jeton de capacité** : 32 octets aléatoires par exécution, connus du seul hôte et du courtier ; chaque appel porte le
  jeton ; le courtier le compare à l'exécution **active** ; un jeton d'une exécution terminée, arrêtée ou révoquée est
  refusé et tracé (rejeu).
- **Vérification à chaque appel** (jamais mise en cache) : capacité connue du catalogue (ADR-N3), permission accordée
  et non retirée **relue en base à chaque appel**, portée (projet, types d'objets). Les lectures passent par le
  dispatcher (`ctx.app.call`) : le contrôle d'accès du compte (chantier K) s'applique aussi ; un refus `FORBIDDEN` y est
  rendu tel quel.
- **Journal** : chaque exécution (`extension_runs`) et chaque appel, accepté ou refusé (`extension_calls` : capacité,
  cible, résultat, motif) ; événements `extensions.*` de l'historique pour l'installation, l'accord, le retrait,
  l'exécution et son issue.
- **Limites par défaut** (réversibles) : durée 10 s ; mémoire du processus 256 Mio (relevée toutes les 200 ms, et
  arrêt de Chromium en cas d'épuisement) ; 50 messages par seconde ; 500 appels par exécution, **appels refusés
  compris** ; 8 appels en attente ; **4 exécutions simultanées au plus**, toutes extensions confondues (relance 1).
- **Compte** (relance 1) : l'exécution est liée au compte qui l'a lancée ; un changement de compte (chantier K) ou la
  fermeture de l'espace l'arrête, et le courtier refuse tout appel suivant.
- **Réponse unique** (relance 2, R1-N-1) : la portée de l'accord est décidée **avant** tout appel à l'API dès que la
  cible est connue (pour `items.get`, projet et type de l'objet lus en base sans rien rendre) ; une donnée hors de
  l'accord n'atteint jamais le contrôle d'accès du compte. Donnée absente, hors de l'accord ou refusée au compte (K) :
  **même réponse** (`unavailable`, même message) ; le texte de K n'est **jamais** rendu au code, il reste au journal des
  appels. Refus décidés par l'accord seul (sans donnée) : `scope` ; sous une portée « objet », tout refus de
  `items.list` dépend du projet de l'objet et reçoit donc la réponse unique (R2-N-7). Après la lecture, chaque donnée rendue est revérifiée
  sur les accords relus (un accord retiré pendant l'appel retient ce qu'il couvrait).
  Dépassement → processus arrêté, issue `limit`, application utilisable.
- **Arrêt et révocation** : retirer une permission (y compris un accord non reconduit à une mise à jour, R2-N-2),
  désactiver ou désinstaller l'extension, durcir la politique de signature, ou « Arrêter » détruit le processus des
  exécutions en cours et invalide leurs jetons ; les appels déjà en vol reçoivent un refus.
- **Branchement** : le backend ne dépend pas d'Electron ; il reçoit un **port d'hôte** (`registerExtensionHost(app,
  host)`, fichier du module Extensions). Sans hôte branché (tests, backend seul, application non encore câblée),
  l'exécution échoue explicitement (« aucun environnement isolé »). Demande N-1.

### ADR-N3 — Catalogue des permissions et manifeste étendu de façon additive

- **Formats des modèles** (relance 1, L-1) : `templates/` accepte `.docx`, `.dotx`, `.odt`, `.ott` (ajout
  rétrocompatible) ; tout autre suffixe y est refusé par le constat nommé `template_format` ; `extensions.create`
  nomme le fichier d'un modèle d'après l'extension réelle de sa version (`TemplateVersion.fileName`).
- **Manifeste** `project-os/extension` **v1, champs ajoutés facultatifs** (une extension déclarative reste valide et
  inchangée ; une version antérieure du logiciel refuse les nouveaux champs comme « inconnus », ce qui est sûr) :
  `execution: { entry: "code/main.js", sha256: "<64 hex>", api: 1 }`. Seul ce fichier `.js`, sous `code/`, déclaré avec
  son empreinte, est accepté dans l'archive ; tout autre exécutable reste refusé.
- **Signature** : fichier `extension.sig` à la racine (ADR-N4), seul fichier non déclaré admis.
- **Catalogue** (`src/core/extensions/permissions.ts`) : identifiants stables ; X2 rend **disponible** la seule
  permission `data.read` (lire un projet choisi, ou tous les projets de l'espace, restreinte si on le souhaite à des
  types d'objets) donnant les capacités `projects.get`, `items.list`, `items.get` ; **connues mais non disponibles**
  (constat bloquant « prévue, pas encore disponible ») : `data.write`, `files.choose`, `network.hosts`, `ui.panel`,
  `schedule` (lot X3) ; toute autre : bloquante. Une extension **déclarative** qui demande une permission reste refusée
  comme aujourd'hui.
- **Portée : modèle unique du produit** (relance 1, K-7 (a), CH-35) : chaque accord porte une `AccessScope` du
  chantier K (`src/core/access/**`, lecture seule) — tout l'espace, un projet, un type d'objet (d'un projet ou de
  tous), un objet — stockée telle quelle (`extension_grants.scope`, JSON) et contrôlée par `intersectScope` et
  `scopeCovers` de K ; libellés par `scopeText` de K. Le modèle propre de N (`GrantScopeFacts`, `scopeAllows`) est
  retiré. **Fiche du projet** : comportement de K — seule une portée « espace » ou « projet » couvre
  `projects.get` ; une portée « type » ou « objet » donne les objets concernés, jamais la fiche. **Aucune portée par
  défaut** : la portée est toujours choisie explicitement (interface et API).
- **Désinstallation et mises à jour** (relance 2, R1-N-2, décision déléguée de la coordination au titre de R-29) :
  (a) la **désinstallation retire et trace tous les accords** ; une réinstallation n'en retrouve aucun ; (b) règle
  d'identité (relance 3, R2-N-1) : les accords existants ne sont gardés sans reconfirmation que si la version **en
  service est signée valide ET que le paquet l'est par la même empreinte de clé** ; dans tous les autres cas (paquet
  non signé, **première signature** d'une extension installée non signée, autre clé) il n'existe aucune identité
  commune : **reconfirmation explicite** (`keepGrants`, portée affichée, refus possible), les accords non reconduits
  sont retirés, tracés avec leur motif exact, et les exécutions en cours arrêtées ; (c) **paquet identique** (même
  empreinte que la version en service, extension non désinstallée, R2-N-3) : aucun code nouveau, accords gardés sans
  reconfirmation. **Version sans code** (relance 4, R3-N-1) : les accords en vigueur sont examinés quel que soit le
  paquet ; une version sans code les **retire tous** (tracé : « version sans code : accords retirés », exécutions en
  cours arrêtées, constat « attention » `grants_dropped` à l'inspection) : aucun détour par une version déclarative ne
  permet de reprendre plus tard des accords donnés à une version non signée. Rien de nouveau n'est jamais accordé
  automatiquement. **Création d'une extension** : destination refusée dans le dossier de l'espace (règle commune
  `refuseInsideDirectory`). **Même version, contenu
  différent** (R1-N-3) : refus nommé `version_content_changed` pour une extension à code ; l'événement d'installation
  décrit toujours ce qui est en service.
- **Accord** (R-29, avant les comptes de K) : le **propriétaire de l'espace** (profil local) accorde explicitement
  chaque permission avec sa portée à l'installation, ou plus tard ; il peut la retirer ; tout est tracé. Une mise à
  jour qui demande une permission nouvelle ne reçoit **rien** automatiquement (aucune élévation silencieuse) : elle
  s'exécute avec les permissions déjà accordées. Le plafond administrateur et l'accord « poste » séparés, puis
  l'octroi par rôles, reprennent le modèle de portée de K au lot X3.
- **Capacités des méthodes `extensions.*` (RC-03)** : déduites des méthodes d'API ; rien n'est déclaré ailleurs.

### ADR-N4 — Signature : identité et intégrité, jamais une autorisation

- **Format** `extension.sig` (JSON) : `{ format: "project-os/extension-signature", formatVersion: 1, algorithm:
  "ed25519", publisher, publicKey (SPKI DER en base64), signature (base64) }`. **Contenu signé** : les octets exacts de
  `extension.json`, qui portent l'empreinte SHA-256 de chaque fichier (contributions et code) ; le contrôle d'archive
  existant garantit que tout fichier est déclaré et conforme. Ed25519 par `node:crypto` (aucune dépendance).
- **Identité affichée** : nom déclaré par l'éditeur **et** empreinte de sa clé (SHA-256 de la clé publique) ; seule
  l'empreinte est vérifiée (pas d'autorité de certification : limite écrite, conforme à R-29 « aucun certificat
  commercial obligatoire »).
- **Issues** : `valid` (vérifiée, affichée) ; `invalid` (signature fausse, format illisible) → **refus** ; `unsigned` →
  installation seulement sur **consentement explicite** (`acceptUnsigned`), extension marquée « non vérifiée »,
  toujours isolée ; paquet altéré (empreinte d'un fichier, fichier non déclaré) → **refus** (contrôle existant).
- **Politique d'espace** (`extensions.setPolicy`, propriétaire de l'espace) : `requireSignature` (non signée →
  refus) ; `approvedPublishers` (empreintes ; une liste non vide refuse les autres éditeurs). Une mise à jour signée
  par une **autre clé** que la version installée est refusée (changement d'éditeur non silencieux). La politique est
  **réappliquée à chaque exécution** (relance 1) : une extension devenue non conforme (signature exigée depuis,
  éditeur retiré de la liste) est refusée avec un message explicite, exécution tracée.
- La signature ne remplace ni l'isolation ni les permissions, toujours vérifiées.

### ADR-N5 — Évaluation des composants et de leurs licences

| Composant | Licence | Rôle envisagé | Décision |
|---|---|---|---|
| Electron / Chromium (bac à sable de rendu) | MIT (Electron), BSD-3-Clause et autres (Chromium, déjà diffusé) | Frontière de sécurité par le système | **Retenu** (déjà une dépendance ; aucune nouvelle licence) |
| `node:crypto` Ed25519 | MIT (Node, embarqué dans Electron) | Vérification des signatures | **Retenu** |
| QuickJS / `quickjs-emscripten` (moteur JavaScript en WebAssembly) | MIT / MIT | Interpréteur sans aucune API, dans le processus isolé | **Évalué, non adopté en X2** (dépendance nouvelle, revue et `DEPENDENCIES.md` par la coordination) ; candidat pour durcir l'interpréteur au lot X3/X4 |
| SES / Hardened JavaScript | Apache-2.0 | Confinement dans un même contexte | Non retenu comme frontière ; défense supplémentaire possible |
| `isolated-vm` | ISC | Isolat V8 dans le processus Node | **Refusé** : module natif dans un processus Node non confiné |
| `vm2` | MIT | Bac à sable Node | **Refusé** : projet arrêté, failles d'évasion critiques publiées |
| `node:vm`, modèle de permissions de Node | MIT | — | **Refusés comme frontière** (documentation officielle : pas un mécanisme de sécurité) |
| AppContainer Windows par module natif | — | Isolation Windows dédiée | Non retenu en X2 (code natif) ; à réévaluer après la recette Windows |

Conséquence : **aucune dépendance nouvelle** en X2 ; `npm run licenses` inchangé.

### ADR-N6 — Lot X3, partie 1 : propositions de création, fichier choisi, hôtes réseau, plafond (mission 2)

Hypothèses techniques réversibles (agent), dans le cadre des décisions D2-1, D2-6, D2-8 et D2-9 de la coordination.

- **`data.write` = propositions de création** (D2-8) : capacité `proposals.create` du courtier → `proposals.create` du
  noyau appelé par le dispatcher (contrôle d'accès du compte, K). Le courtier fixe la source : `sourceKind: 'extension'`,
  `sourceId: null` (le noyau réserve `sourceId` à un objet source, relié par « produit par » ; une extension n'en est pas
  un), extension, version et exécution nommées dans l'extrait. Portée de l'accord : espace, projet ou type (jamais un
  objet : une création ne vise pas un objet existant). `items.create`, `items.update`, `items.transition`,
  `items.delete`, `items.restore`, `proposals.accept`/`reject`, projets, liens, phases : refus `write_refused` avec un
  message clair. Aucune autre forme de proposition dans le module. Application par politique : hors mission (EC-47).
- **`files.choose`** (compléments M2-N-4, M2-N-8) : pendant le dialogue, la durée maximale d'exécution est
  **suspendue** (`PausableDeadline`, `src/main/extension-host/deadline.ts`), mais le **temps de calcul** du processus
  isolé reste compté (mesuré par `app.getAppMetrics().cpu.cumulativeCPUUsage`) : le code reste borné à 10 s de calcul ;
  sans mesure possible, aucune suspension. Le choix a sa propre limite : **120 s** (`CHOICE_WAIT_MAX_MS`, valeur
  proposée par N) ; au-delà, refus `limit` et un choix tardif n'est jamais lu. Refusés en plus : `/proc`, `/sys`,
  `/dev`, tout fichier non ordinaire (contrôle aussi sur le descripteur ouvert), fichiers des espaces connus du poste
  (liste des récents et dernier espace des réglages, lus sans modification) ; lecture par un flux borné (la taille
  annoncée n'est pas crue). Titre : « Extension « nom » — choisir un fichier à lui remettre ; texte de l'extension :
  « … » » (80 caractères, sans caractère de contrôle). Limite : un espace jamais ouvert sur ce poste n'est pas connu.
  **Limites écrites (M2R1-N-5)** : un dialogue du système ne se ferme pas par programme ; après l'abandon du choix
  (120 s) ou l'arrêt de l'exécution, il reste affiché, et le fichier choisi ensuite n'est jamais lu ; un nouvel appel peut
  ouvrir un second dialogue. Une exécution peut occuper un des 4 emplacements simultanés jusqu'à environ 10 s de calcul
  + 3 × 120 s d'attente ; le calcul reste borné. Message d'arrêt exact (M2R2-N-2, M2R3-N-3) : « (10 s) » sans attente
  décomptée ou dès qu'une pause n'a pas pu être mesurée (son attente est alors comptée) ;
  « (10 s, attente du choix non comptée) » après une pause mesurée ; « mesure du calcul perdue pendant l'attente du
  choix, processus arrêté par prudence » si la mesure disparaît pendant la pause (constaté au sondage ou à la
  reprise seulement).
- **Capacités à effet** (M2-N-6) : `proposals.create`, `network.fetch` ; accord retiré ou exécution arrêtée pendant
  l'appel : journal « Effectué, résultat retenu » (`allowed`, code `result_withheld`), résultat non transmis.
- **`files.choose`** : `shell.chooseFile` existant (dialogue du système ; titre préfixé du nom de l'extension) ;
  contenu remis en lecture seule (base64), 512 Kio au plus, 3 choix par exécution ; refus : lien symbolique, fichier
  non ordinaire, fichier du dossier de l'espace ou des réglages (coffre des secrets), contrôlés par `paths.ts`
  (`realPathOf`, `isWithinDirectory`) ; aucun chemin rendu, seulement le nom. Accord sans portée de données (espace).
- **`network.hosts`** : manifeste `network.hosts: [{ url, local? }]` (additif) — HTTPS, origine seule (sans chemin,
  identifiant, paramètre), normalisée par `originOf` et contrôlée par `checkEndpoint` (M) ; accord = sous-ensemble
  explicite des origines déclarées, **chacune avec l'accès au réseau local accordé ou non** (M2-N-1 : accord
  `hosts: [{ origin, local }]`, une chaîne valant `local: false` ; `local: true` refusé pour une origine non déclarée
  « hôte local » ; au courtier, `allowLocal = déclaré local ET accordé local` ; une mise à jour, même signée par la même
  clé, qui déclare « local » une origine accordée alors que la **version en service** ne la déclare pas « local »
  (déclarée non locale ou non déclarée ; décision M2R1-N-1 : jugé sur la déclaration, même si un accord « local » ancien
  existe — cas A7 ; déclaration inchangée : rien retiré — cas A8) : constat « attention » `network_local_widened`, accord
  réseau NON reconduit (retiré dans la transaction finale), nouvel accord explicite exigé ; tableau des accords :
  « origine (local) », aussi dans la reconduction, la mention « déjà accordée » et le résumé du journal (M2R1-N-2) ;
  accords enregistrés avant cette règle : « non local »). Requête `network.fetch` faite par l'application avec `boundedFetch` (M : délai 8 s,
  réponse 512 Kio, redirections jamais suivies) et une fonction `fetchFn` (`network.ts`) qui contrôle **chaque adresse
  résolue au moment de la connexion** et s'y connecte (adresse littérale contrôlée aussi) ; classification dans **un
  seul fichier** `src/core/extensions/addresses.ts` (boucle locale, privée, lien local dont 169.254.169.254, partagée
  100.64/10 : permises seulement pour un hôte déclaré `local` et accordé ; non spécifiée, diffusion, multidiffusion,
  réservées : jamais ; IPv4 incorporée dans IPv6 classée comme IPv4). Aucun cookie, aucun identifiant de l'application,
  en-têtes de transport et de mandataire retirés ; journal et messages passés par `scrubSecrets` (les en-têtes RENDUS au
  code ne sont pas masqués, M2-N-5). 20 requêtes par exécution. Corps : 32 Kio au plus, nettement sous la limite des
  messages de l'hôte (64 Kio), pour un refus clair du courtier plutôt qu'un arrêt du processus (M2-N-10) ; longueur
  annoncée (`Content-Length`) pour tout corps connu (M2-N-9). Paramètres d'un appel (corps et en-têtes) : **48 Kio en
  JSON** au plus (`CALL_PARAMS_MAX_BYTES`, M2R1-N-4), refus clair `limit` par le code d'appel du processus isolé avant
  l'envoi et par le courtier ; le code d'appel sérialise les paramètres UNE fois, mesure ce texte **seul** (sans
  l'enveloppe du message, M2R3-N-1 : 49 152 octets acceptés, 49 153 refusés avec ce nombre) et envoie le message
  construit autour de lui (un accesseur, `toJSON` ou `toString` n'est lu qu'une fois). Nom de capacité : motif
  `^[a-z0-9._]{1,64}$` (`CAPABILITY_NAME_PATTERN`, M2R3-N-5), avant l'envoi et au courtier (refus `malformed`) ; le
  journal ne recopie aucun caractère hors ASCII imprimable. `String`, `String.prototype.charCodeAt` et `JSON` sont
  capturés au chargement du code d'appel (M2R3-N-2), et le nom est vérifié par une boucle sur `charCodeAt` capturé,
  sans expression régulière (M2R4-N-1 : jusqu'à la relance 4, remplacer `RegExp.prototype.exec` faisait passer au code
  d'appel un nom hors motif, que le courtier refusait `malformed`). Remplacer `String`, `charCodeAt`,
  `RegExp.prototype.exec` ou `test` depuis le code de l'extension est désormais sans effet (essais : hôte réel et
  `tests/unit/extensions-prelude.test.ts`). Enveloppes du code d'appel (`call`, `done`, `worker-ready`) construites par
  concaténation avec un encodeur de chaînes à références capturées (M2R5-N-1) : jusqu'à la relance 5, un
  `Object.prototype.toJSON` défini par le code réécrivait le message de fin et pouvait envoyer un message de son choix
  hors de `pos.call` (le courtier le refusait, rien ne sortait) ; désormais seuls le résultat et les paramètres du code
  passent par `JSON.stringify` (son propre `toJSON` s'y applique, à leur place dans l'enveloppe). Règle du nom : boucle
  du code d'appel et `CAPABILITY_NAME_PATTERN` du courtier liées par un test d'équivalence sur les 65 536 unités de code
  et les longueurs 0, 1, 64, 65 (M2R5-N-2). Limite : aucun autre moyen d'atteindre le canal autrement que par `pos.call` n'a été
  trouvé après la correction de M2R5-N-1 (`Object.prototype.toJSON`, trouvé par la revue de la relance 5, corrigé par
  le complément de clôture `d59ce53`, revue M2R6) ; s'il en existait un, un message sans le jeton serait refusé par le
  courtier et tracé assaini, et au-delà de 64 Kio l'hôte arrêterait le processus de l'extension ; rien ne sortirait. Adresses (M2-N-7) : IPv4 traduite `::ffff:0:0/96`,
  NAT64 `64:ff9b::/96` classées selon l'IPv4 portée ; `64:ff9b:1::/48` jamais publique ; Teredo `2001::/32` jamais
  joignable ; `fec0::/10` privée. Le courtier ne peut pas vérifier ce qu'une extension fait des données envoyées ni qu'elle n'utilise pas
  d'IA : l'écran de politique le dit.
- **Plafond** (R-29) : `setPolicy.ceiling` = liste `{ permission, scope }` ou `null` (aucun plafond) ; un accord doit
  être contenu dans une entrée de même permission, décidé par `scopeContains` de K (`ceiling.ts`) ; refus à l'accord ;
  au courtier, un accord hors plafond n'ouvre rien (relu à chaque appel) ; un plafond resserré arrête les exécutions
  concernées. Permissions sans portée : entrée « tout l'espace ».
- **Mode équipe** (D2-9) : accords au niveau de l'espace ; l'écran d'accord affiche « accord valable pour tous les
  postes de l'espace ».
- **Migration** `extensions.0003_x3` (additive) : `extension_grants.hosts`, `extension_policy.ceiling`. **Non
  modifiée** par M2-N-1 : la colonne `hosts` (JSON) porte désormais `[{ origin, local }]` ; l'ancienne forme (liste de
  chaînes) est lue « non local ».
- **Ordre des accords** (M2-N-2) : `ORDER BY granted_at, permission, id`.
- **Suffixes des modèles** : `templateExtensions()` de L (liste lue, jamais supposée DOCX/ODT) ; parties illisibles
  (`unreadable`, L-5) : sans métadonnées, « attention » ; **pouvant porter des métadonnées : constat BLOQUANT**
  `template_unreadable_metadata` (M2-N-3, P-9), message aligné sur celui de L (« Retrait des métadonnées identifiantes
  impossible : … la partie X est illisible (…) »), contribution refusée ; la remarque `unreadable_part` est écartée.

### ADR-N7 — Exécutions planifiées (`schedule`, mission 3)

Hypothèses techniques réversibles (agent) ; le compte d'une exécution planifiée est une proposition à confirmer avec K
par la coordination (demande N-7).

- **Accord** : permission `schedule` (sans portée de données, espace) avec un intervalle **choisi explicitement**, de
  15 minutes à 7 jours (`SCHEDULE_MIN_MINUTES`, `SCHEDULE_MAX_MINUTES`) ; aucun intervalle par défaut ; accord soumis
  au plafond (R-29), aux règles d'identité de la mise à jour et retiré à la désinstallation comme tout accord.
- **Quand** : seulement pendant que l'application est ouverte et l'espace ouvert : le planificateur
  (`scheduler.ts`) vérifie les échéances toutes les 30 s (`SCHEDULE_TICK_MS`). Première échéance un intervalle après
  l'accord (aucune exécution à l'accord) ; à chaque échéance, la suivante est fixée à maintenant + intervalle **avant**
  de lancer : **aucun rattrapage** des échéances manquées (application fermée), jamais plus d'une exécution par
  échéance. Table `extension_schedule_state` (migration additive `extensions.0004_schedule`).
- **Compte** (A3-N-2) : l'identifiant du compte qui a accordé est enregistré (`granted_by_id`). L'exécution a lieu
  **seulement si le compte actif du poste est ce compte** (en mode individuel : le profil du poste) ; elle est lancée
  par le dispatcher, donc soumise au contrôle d'accès de K (`extensions.run`) ; chaque appel au courtier reste contrôlé
  par K pour ce compte. Sinon : **report tracé** (`extensions.schedule_skipped`, motif). Aucune exécution au nom d'un
  autre compte. Changement de compte pendant l'exécution : arrêt (règle existante).
- **Bornes** : mêmes permissions et mêmes limites qu'une exécution lancée à la main (10 s de calcul, mémoire, appels,
  débit, 4 exécutions simultanées) ; une échéance tombant pendant une exécution de la même extension est reportée.
- **Arrêts** : retrait de l'accord `schedule` ou de tout accord, désactivation, plafond resserré, politique de signature
  : l'exécution en cours est arrêtée (règles existantes) et aucune échéance suivante ne lance rien ; plafond sans
  `schedule` : échéance reportée et tracée.
- **Traçabilité** : `ExtensionRunRecord.trigger` (`manual` ou `schedule`), « Exécution planifiée … » dans le journal ;
  accord : intervalle et compte dans le résumé ; interface : intervalle, compte et prochaine échéance ; « (planifiée) »
  dans l'activité.
- **Dialogue du système** (REP-20260929-0905-N-7, point 4 ; ADRN8-14) : `files.choose` est **refusé** dans une
  exécution planifiée (code `trigger`, message clair, refus tracé ; le courtier connaît le déclencheur) : aucune fenêtre
  ne s'ouvre sans qu'une personne ait lancé l'exécution. `ui.render` y est refusé aussi (ADR-N8).
- **Règle du compte retenue** (REP-20260929-0905-N-7 et REP-20260929-0945-K-11 (d)) : aucune exécution sous un compte
  non actif.
- **Limites** : une exécution en cours n'est pas arrêtée d'office à la perte de la permission ; ses appels sont
  refusés par K ; elle se termine dans ses bornes (arrêt d'office non exigé, REP-N-7 (2) ; possible plus tard si K
  fournit un signal de modification des permissions) ; l'heure est celle du poste ; en mode équipe, un seul poste ouvre l'espace à la fois
  (verrou), l'exécution a lieu sur ce poste si le compte actif est le bon.

### ADR-N8 — Panneaux d'interface d'une extension (`ui.panel`, mission 3) — corrigée après revue, implémentée

Revue indépendante `revues/2026-09-29-adr-N8-ui-panel.md` (verdict « à corriger avant implémentation » : ADRN8-1 et
ADRN8-2 bloquants) ; réponse REP-20260929-0925-N-6 (option A ; B écartée ; C refusée ; choix de la coordination :
déclenchement sur demande seulement, liens d'un panneau de projet limités à ce projet, `ui.render` seulement dans une
exécution lancée depuis le panneau, portée espace ou projet). **Les corrections proposées pour ADRN8-1 et ADRN8-2 sont
reprises telles quelles** ; hypothèses techniques réversibles pour le reste.

- **Principe** : aucune interface fournie par du code tiers n'est exécutée ni interprétée comme HTML dans le processus de
  l'interface. L'extension décrit son panneau par des données ; l'application le rend avec ses propres composants.
- **Cycle de vie (ADRN8-1)** : (a) **déclenchement par une personne seulement** (« Afficher », « Actualiser » ou clic
  d'une action ; aucun rendu automatique à l'affichage) ; (b) **publication unique par exécution, à l'issue
  `completed`** (les `ui.render` intermédiaires remplacent un brouillon, au plus 5 par exécution) ; `limit`,
  `stopped`, `failed`, `isolation_unavailable` : rien publié, issue affichée ; (c) **stockage en mémoire de la session
  backend seulement** (jamais en base ni dans une table) ; journal `extensions.panel_published` : taille, nombre
  d'éléments, empreinte, jamais le contenu ; clé : extension, emplacement, projet ou `null`, compte ; l'exécution et la
  version sont gardées avec la description ; (d) **lecture** par `extensions.panels`, qui **revérifie à chaque lecture**
  : extension active, version inchangée, `ui.panel` en vigueur couvrant l'emplacement et dans le plafond, politique de
  signature, même compte, même espace, liens encore couverts par `data.read` ; (e) **retrait** à chaque `stopRuns`
  (révocation, désactivation, désinstallation, plafond ou politique durcis, changement de compte pendant une exécution,
  mise à jour qui retire des accords), à tout accord donné ou retiré, à tout changement de plafond ou de politique, à
  toute installation (mise à jour, réinstallation), au changement de compte (lecture), à la fermeture de l'espace
  (mémoire de la session). `ExtensionRunRecord.trigger` : `panel`.
- **Compte (ADRN8-2)** : description liée au compte qui l'a produite ; la lecture ne rend rien pour un autre compte
  (et oublie ce qui a été produit pour un autre) ; une action porte l'identifiant de l'instance affichée, refusée
  (« Panneau périmé ») si elle n'est plus la description en vigueur pour ce compte ; **panneau de projet affiché
  seulement si le compte peut lire le projet** (`projects.get` par le dispatcher, contrôle de K) ; tests en mode équipe.
- **Retraits (ADRN8-3)** : tout retrait ou resserrement d'un accord (dont `data.read`), du plafond, durcissement de la
  politique, désactivation, désinstallation, mise à jour : retrait, et revérification à la lecture.
- **Liens (ADRN8-4)** : `link { itemId, caption? }` ; à `ui.render`, règle d'`items.get` (`peekItem` puis
  `scopeCovers` sur les accords `data.read`) et, pour un panneau de projet, objet de ce projet ; refus = description
  entière refusée avec la réponse unique `unavailable` ; à l'affichage, référence et titre **lus par l'interface sous le
  compte** (`items.get`), la légende n'étant qu'une légende ; « Lien indisponible » sinon ; clic : `openItem(projectId,
  itemId)` de l'hôte P3-7 (navigation ordinaire, revérifiée).
- **Textes (ADRN8-5)** : schéma pur `src/core/extensions/panel.ts` qui **refuse** C0 et C1 (sauf saut de ligne dans un
  paragraphe ou une note), U+061C, U+200B–200F, U+2028–2029, U+202A–202E, U+2066–2069, U+FEFF ; NFC exigée ; longueurs
  : titre 120, paragraphe 2 000, cellule 200, libellé 80, option 80, légende 80, valeur 500 ; chaque texte rendu dans
  `<bdi>` (`unicode-bidi: isolate`) ; nom de l'extension assaini dans le cadre.
- **Cadre non imitable (ADRN8-6)** : rendu par l'application : « Panneau de l'extension « nom » (identifiant) —
  éditeur vérifié : … / non vérifiée — contenu fourni par l'extension » ; bordure pointillée distincte des alertes ;
  titres à un niveau fixe (`h4`) ; aucun champ masqué, aucune mise au point automatique, aucune notification ni fenêtre ;
  champs annoncés « Valeurs remises à l'extension (qui peut les envoyer à : origines accordées) ».
- **Bornes (ADRN8-7, ADRN8-8)** : 5 `ui.render` par exécution ; paramètres ≤ 48 Kio (borne commune) ; décompte défini
  (blocs + éléments de liste + colonnes et cellules + actions + champs + options ≤ 2 000) ; blocs ≤ 50, liste ≤ 50,
  tableau ≤ 8 colonnes × 100 lignes, liens ≤ 50, actions ≤ 10, champs ≤ 10, options ≤ 50 ; boutons désactivés pendant
  une exécution de l'extension ; action pendant une exécution : refus clair (`CONFLICT`).
- **Actions (ADRN8-9)** : méthode `extensions.panelAction` ; entrée construite par le backend `{ panel: { placement,
  projectId }, action, values }` ; `action` présente dans la description en vigueur pour ce compte ; `values` : champs
  déclarés seulement (clé héritée ou inconnue refusée, `__proto__` retiré), texte ≤ 500 sans caractère interdit, choix
  parmi les options ; exécution sous le compte actif, soumise à K, tracée.
- **Méthodes et précisions d'accès (ADRN8-10)** : `extensions.panels` (lecture), `extensions.panelAction` (action) ;
  demande N-8.
- **Catalogue (ADRN8-11)** : `ui.panel` « Panneaux », à portée **espace ou projet** seulement ; menus et encarts : ADR à
  part s'ils sont voulus.
- **Deux sens, et seulement ceux-là (ADRN8-12)** : extension → interface : `ui.render` (courtier, jeton, journal) →
  mémoire du backend → `extensions.panels` ; interface → extension : `extensions.panelAction` (dispatcher, K) → nouvelle
  exécution isolée.
- **Garde-fous de rendu (ADRN8-13)** : union discriminée, objets stricts, tableaux bornés, sans récursion ; revalidation
  par l'interface avant rendu ; `switch` exhaustif ; texte de l'extension seulement en enfant texte React, jamais dans
  `href`, `src`, `style`, `className`, `id`, `data-*`, `aria-*` ; test statique (`tests/unit/extensions-panel.test.ts`).
- **Options écartées** : (B) vue web isolée : écartée (ADR propre et revue indépendante exigées pour la reconsidérer) ;
  (C) `iframe` : refusée.
- **Tests** : T1 à T13, T15, T17 (`tests/integration/extensions-panel.test.ts`, `tests/unit/extensions-panel.test.ts`),
  T14 (`tests/e2e/extensions-host.spec.ts` : non root, description publiée par le processus isolé vérifié ; root :
  échec explicite, rien publié ; `tests/e2e/extensions-panel.spec.ts` : cadre dans l'accueil), T16 (statique).
- **Limites** : l'arrêt d'un panneau à la perte d'une permission de K sans changement d'accord n'est constaté qu'à la
  lecture suivante (le projet illisible ne rend plus rien) ; le panneau de l'accueil n'est soumis qu'à la règle de la
  méthode `extensions.panels` (N-8).

### ADR-N9 — Écritures autres que la création (point 4, mission 3) — implémentée sur le contrat P3-6, corrigée (M3-N-1 à M3-N-3, LN3-1 à LN3-4, LN4-3, LN4-4, R-36)

Pré-câblage P3-6 de la coordination (revue `revues/2026-09-29-precablage-P3-6.md`, levée sous réserves) ; écarts avec la
première version de cette ADR adoptés tels quels (titre et champs sous `payload` ; valeurs attendues et état de départ
lus par le noyau ; `baseRev` = révision lue par l'extension). Hypothèses techniques réversibles pour le reste.

- **Capacité** : `proposals.create` du courtier, union `create` (défaut) | `update` { itemId, baseRev, title?, fields? }
  | `transition` { itemId, baseRev, to } ; `excerpt` facultatif ; tout autre champ refusé (`malformed`). `items.get` et
  `items.list` rendent `rev` (révision lue). Le courtier convertit vers le contrat du noyau (`payload`).
- **Portée** : `data.write` décide avant tout appel ; pour `update` et `transition`, l'objet visé est lu en base
  (`peekItem`) et doit être couvert (`scopeCovers` avec l'objet) ; absent ou hors accord : réponse unique `unavailable`,
  aucun appel au noyau. Une portée « objet » est désormais permise pour `data.write` : elle ne couvre que la
  modification ou le changement d'état de cet objet, jamais une création.
- **Révision servie exigée avant le noyau (LN3-1)** : pour `update` et `transition`, `itemId:baseRev` doit être une
  révision **remise à l'extension pendant cette exécution** (`items.get`, `items.list`, donc lue sous `data.read`, et
  enregistrée après la trace de la lecture) ; sinon réponse unique `unavailable`, **sans appel au noyau ni proposition
  créée**. La création d'une proposition ne sert donc plus d'oracle sur la révision, les valeurs ou l'état d'un objet
  que l'extension ne lit pas. La description de « Proposer des écritures » le dit (il faut aussi « Lire des données » sur
  l'objet). **Limite écrite** : une extension qui a lu l'objet connaît sa révision et ses valeurs ; le refus du noyau
  pour une révision périmée (lue puis changée par une personne) lui apprend seulement que l'objet a changé depuis sa
  lecture (réponse unique, texte au journal). Une révision lue dans une exécution précédente n'est pas servie.
  **Limite de la création (LN4-4)** : sans `data.read`, une proposition de **création** dans un projet couvert par
  `data.write` distingue encore un projet actif (proposition créée) d'un projet clos ou archivé, d'un type inconnu ou de
  valeurs invalides (`unavailable`) ; l'identifiant du projet doit être connu (non énumérable sans `data.read`) et couvert
  par l'accord. Inhérent à la création (aucune proposition dans un projet clos) ; aucune correction de code.
- **Opération de service** : chaque proposition est créée dans `session.runServiceOperation({ kind: 'extension',
  operationId: <exécution>, accountId, accountName, label: 'Extension « nom » version' })` : source lisible
  `Proposal.sourceLabel` écrite par le courtier, jamais par le code ; `sourceKind: 'extension'`, `sourceId: null`,
  extrait préfixé. Refus du noyau (`CONFLICT` révision périmée, `VALIDATION` transition inexistante, rien de changé,
  champ calculé, `FORBIDDEN` projet clos) : réponse unique au code, texte exact au journal.
- **Application par politique** (RC-01, RC-04) : permission nouvelle **`data.apply`** « Appliquer sans confirmation »
  (portée comme `data.write`, accord explicite distinct, plafond, règles d'identité). Après chaque proposition, si un
  accord `data.apply` en vigueur couvre l'objet visé, que la version exécutée demande `data.apply`, que `data.write` le
  couvre aussi, qu'aucune catégorie confirmée ne s'applique (`src/core/extensions/sensitive.ts`) et, pour une
  modification ou un changement d'état, que la **révision de base a été remise à l'extension pendant cette exécution**
  (`items.get`, `items.list` ; M3-N-3), le courtier appelle `session.proposals.applyByPolicy({ id, policyRef:
  'extension:<id>:accord:<accord>' })` dans la même opération. **Tout** refus (noyau : état terminé, commentaire exigé,
  règle bloquante `TRANSITION_BLOCKED`, révision périmée ; contrôle d'accès du compte ; erreur imprévue) laisse la
  proposition **en attente** pour une personne (M3-N-2). Jamais `proposals.accept` ni `proposals.reject` (refusés :
  `write_refused`). La vérification « révision servie » y est gardée en défense en profondeur (`not_read`, inatteignable
  depuis LN3-1).
- **Motif rendu au code (M3-N-1)** : `pendingReason` est un **code d'une liste fermée**, sans texte
  (`EXTENSION_PENDING_REASONS`) : `confirmation_required` (opération sensible, accord « Proposer des écritures » absent,
  extension qui relaie une IA), `not_read` (révision de base non remise pendant l'exécution), `refused` (application
  refusée). Le texte exact (« Accepté, application refusée : <code> : <texte> », « Accepté, en attente : … »,
  « Accepté, appliqué par politique. ») va au **seul journal des appels** : aucun texte du noyau ni de K n'est remis au
  code isolé (R1-N-1). Sans accord `data.apply` qui couvre l'objet (ou version sans `data.apply`, ou hors plafond) :
  proposition en attente, sans `pendingReason`. **Répartition (LN3-4)** : une transition vers un état terminé, ou qui
  exige un commentaire, est refusée par le noyau et rend **`refused`**, pas `confirmation_required` ; dans les deux cas
  la proposition attend une personne. `confirmation_required` ne vient que du courtier (accord « Proposer des écritures »
  absent, extension qui relaie une IA ; « opération sensible » n'est atteinte que par une suppression, jamais
  proposable).
- **Correspondance avec la liste commune** (`sensitive.ts`, test d'équivalence) : suppression → `deletion` (jamais
  proposée) ; transition vers un état terminé → `terminal_state_decision` (le noyau le décide) ; catégories confirmées :
  minimum de RC-04 et `scope_changed`. **`overwrite_both_sides` (corrigé, M3-N-3)** : la révision de base n'empêche
  l'écrasement que d'une valeur changée *après* la révision donnée, et c'est l'extension qui la donne ; d'où la règle
  « révision remise pendant l'exécution » ci-dessus (une révision devinée, ou produite par sa propre application, n'est
  jamais appliquée par politique). **Limite écrite** : une extension qui relit l'objet puis écrit décide seule de
  l'écrasement d'une valeur changée par une personne avant cette relecture ; c'est ce que l'accord « Appliquer sans
  confirmation » lui confie. Variante plus stricte possible (décision du propriétaire) : exiger en plus un accord
  `data.read` en vigueur sur l'objet au moment de l'application.
- **Sortie d'IA relayée (EC-53, choix réversible de la coordination sous D-08 ; proposition)** : champ de manifeste
  additif `relaysAiOutput: true` (booléen ; toute autre valeur : manifeste mal formé). Une telle extension n'obtient
  jamais `data.apply` (accord refusé, `VALIDATION`) ; l'inspection l'avertit (`ai_output_apply`) ; le courtier n'applique
  rien pour elle (défense en profondeur, `confirmation_required`). **À l'installation d'une version qui le déclare
  (LN3-2)**, les accords `data.apply` en vigueur sont **retirés**, motif tracé (« version qui déclare relayer la sortie
  d'un assistant (IA) … »), même pour une mise à jour signée par la même clé ; l'inspection l'annonce
  (`ai_output_apply_revoked`). Accorder `data.apply` à une extension qui demande
  aussi `network.hosts` : avertissement à l'inspection (`apply_network`) et dans la fenêtre d'accord, texte proposé :
  « Cette extension demande aussi l'accès au réseau : si « Appliquer sans confirmation » lui est accordé, tout ce
  qu'elle reçoit du réseau, y compris la réponse d'un assistant (IA), pourra être appliqué sans confirmation d'une
  personne. » Une règle plus stricte (refuser `data.apply` avec `network.hosts`, ou marquer ces propositions
  `sourceKind: 'ai'`) reste une décision du propriétaire. Limite : la déclaration est celle de l'éditeur ; une extension
  qui relaie une IA sans le déclarer n'est détectable que par l'avertissement réseau.
- **Avertissement au moment des écritures (décision R-36 du propriétaire, REP-20260929-2215-R-36)** : `data.apply` avec
  `network.hosts` n'est pas interdit. Chaque exécution porte `appliedWrites` (contrat, champ additif) : propositions
  appliquées en mode `policy` dans l'opération de service de l'exécution (`decision_operation`), nombre, objets touchés,
  origines réseau accordées pendant l'exécution ; `null` si rien n'a été appliqué. Affiché après « Exécuter » (bandeau
  « Écritures appliquées sans confirmation » : nombre, objets — référence et titre lus sous le compte —, « Voir
  l'historique du projet », rappel réseau), **dans la ligne de l'activité de toute exécution qui a appliqué, planifiée
  comprise, avec le même compte rendu complet et sa date (LN5-1)**, et au panneau après une action ; genres réunis par
  objet (`kinds`, ajout au contrat ; « modifié, état changé », LN5-3) ; résumé de l'événement `extensions.run_completed` (« N écriture(s) appliquée(s) sans
  confirmation », `appliedWrites`). Rien n'est bloqué. Sans migration (lu dans les propositions et les accords).
- **Validation humaine** : onglet « Suivi › Propositions » (noyau) ; aucun écran de validation dans le module.
- **Limites** : en mode équipe, la règle d'accès de `proposals.create` pour une modification ou une transition reste à
  préciser par K (P36-1) ; en attendant, un compte limité peut être refusé par K (réponse unique au code). Le parcours
  dans l'hôte isolé réel n'a pas d'essai propre pour `update`/`transition` (logique du courtier indépendante de l'hôte ;
  l'essai X3 de l'hôte réel couvre `proposals.create`).

### ADR-N10 — Accords propres au poste (EC-46, D3-1, A3L-3, A3L-4 ; mission 4) — implémentée

- **Nœud** : lu par `sync.node` (méthode de K, par le dispatcher ; jamais le coffre de `sync`), avant chaque appel
  `extensions.*` dès qu'un accord existe, avant tout nouvel accord et à chaque échéance planifiée ; instantané remis au
  courtier au lancement d'une exécution.
- **Enregistrement** : migration `extensions.0005_station_grants` (colonne `extension_grants.node`, non figée) ; un
  accord donné sur un poste inscrit porte son nœud, sinon `NULL` (accord de l'espace, D2-9) ; l'événement
  `extensions.permission_granted` porte `node`.
- **Règle** (`src/backend/modules/extensions/station.ts`) : mode individuel ou poste non inscrit : accords de l'espace
  seulement ; poste inscrit : accords de ce nœud seulement ; coffre indisponible ou illisible : aucun accord en vigueur,
  aucun accord donné (`UNSUPPORTED`), **aucun repli** sur l'accord de l'espace (A3L-4). Appliquée par le courtier
  (chaque appel), les panneaux, les planifications, le compte rendu R-36 et l'inspection.
- **Choix réversibles, à revoir** : (a) un accord de l'espace donné avant l'inscription est inerte sur le poste inscrit
  (à redonner ; l'écran le dit) ; (b) **accords et état des planifications déclarés `stationTables`** (MC10-N-4, choix
  de la coordination) : leurs **lignes** ne sont jamais copiées vers le point ni vers un poste qui rejoint ; **limite
  (MC11-N-3)** : leur **trace** reste dans l'historique commun (`events` : `extensions.permission_granted`,
  `permission_revoked`, avec permission, portée, hôtes, planification, compte et nœud), table du noyau copiée avec l'état
  initial du point et les sauvegardes — N ne la retire pas (table d'un autre responsable ; question du même ordre que
  R-35 ; demande N-12 répondue : option (a), trace gardée ; limite gardée par un test) ; le déclencheur « aucune suppression »
  de la migration figée `extensions.0002_code` est retiré par `extensions.0006_station_data` (le service ne supprime
  jamais un accord ; seul le retrait générique des données propres au poste supprime) ; une ligne d'un autre nœud
  (sauvegarde restaurée ailleurs) reste inerte en plus ; (c) aucune méthode `extensions.*` n'est captée
  (`uncapturedMethods`), les installations restent celles du poste ; (d) chaque exécution garde son nœud
  (`extension_runs.node`, MC10-N-2) : le rappel réseau R-36 d'une exécution passée ne dépend pas du poste courant.
- **Contrat** (ajout) : `ExtensionGrant.node`, `ExtensionGrant.onThisStation`.
- **Interface** : chaque accord en vigueur dit « Propre à ce poste », « Accord de l'espace », ou, s'il est inerte ici,
  « Donnée sur un autre poste : sans effet ici » / « Accord de l'espace : sans effet sur ce poste inscrit, à redonner » ;
  la permission redevient à accorder.

### Relecture interne X4 (sous-agent lancé par le chantier, distinct mais non indépendant ; 2026-09-30) — constats et suites

| N° | Gravité | Constat (résumé) | Suite |
|---|---|---|---|
| RX-1 | réserve | Lancement accepté pendant la fenêtre d'`await` de la désactivation ; exécution non arrêtée | **Corrigé** : extensions « en cours de désactivation » refusées au lancement, arrêt rappelé après ; essai |
| RX-2 | réserve | Pic mémoire au-delà de 256 Mio entre deux sondages (200 ms) | **Limite écrite** (ligne « Épuisement ») ; plafond dans le moteur à étudier |
| RX-3 | mineur | Liens de panneau validés sur un accord `data.read` que la version ne demande plus | **Corrigé** (`uiRender`, `panelStillValid`) ; essai |
| RX-4 | mineur | Lecture en cours remise après un changement de compte | **Corrigé** : résultat retenu (`account`) ; essai |
| RX-5 | mineur | Adresse résolue et message du système rendus au code | **Corrigé** : texte fermé au code, détail au journal ; essais adaptés (`extensions-x3*.test.ts`) |
| RX-6 | information | Texte de fin choisi par le code (caractères de contrôle, bidirectionnels) | **Corrigé** : caractères remplacés par « ? » ; essai |
| RX-7 | mineur | Limite d'appels dépassable de quelques appels simultanés | **Corrigé** : appels en cours comptés ; essai |
| RX-8 | information | Poste figé au lancement ; processus partagé (jamais transmis) ; `--js-flags`, `--remote-debugging-port` hors liste ; courses de fichiers par un tiers local | Gardé en information (hors modèle ou sans effet démontré) |

Les cinq essais de `tests/integration/extensions-revue-x4.test.ts` échouent sur le code d'avant les correctifs et passent
après (contre-épreuve faite).

### ADR-N11 — Pack d'éléments apporté par une extension (mission 4, côté manifeste et installation) — implémentée

- **Manifeste** : nature de contribution `pack` (contrat, ajout), fichier `packs/<nom>.json` au format
  `project-os/element-pack` (format connu ajouté à la compatibilité) ; empreinte vérifiée comme toute contribution.
- **Inspection** : `packs.read` (fonction de G) sur le fichier extrait ; illisible → bloquant `element_pack` ; même clé
  et version présentes avec un autre contenu → bloquant `element_pack_conflict` (jamais remplacé, jamais copié sous une
  autre clé) ; présent à l'identique → « déjà présent » ; modèles référencés → information.
- **Installation** : `packs.import` (fonction de G, sans `targetKey`) ; contribution enregistrée avec `pack_key` et
  `pack_version` (migration `extensions.0005_station_grants`, non figée, qui reconstruit la table des contributions : la
  contrainte de nature de la migration figée 0001 ne se modifie pas en place ; lignes, index et déclencheur conservés,
  essai de migration sur données existantes).
- **Désactivation, désinstallation** : le pack reste dans la bibliothèque (la bibliothèque des packs n'a pas de retrait,
  question ouverte de G) ; annoncé à l'inspection et dans la fiche de l'extension.
- **Provenance (LIV-20260930-1845-N, contrat de G accepté par la coordination, choix réversible)** : `packs.import({ path,
  checksum, via: { extensionId, extensionVersion } })` par le dispatcher, sans importer le module de G ; appel typé depuis
  l'intégration du contrat de G (`6a5e0db`, MC10-N-1) ; provenance `{ kind: 'extension', extensionId, extensionVersion }`
  vérifiée dans `extensions-packs.test.ts`.

### X4 sous Linux — plan de vérification de sécurité (`EXTENSIONS_CODE.md` §4) exécuté sous Linux, sauf l'essai X4-1 (mission 4, 2026-09-30)

Exécution : `npm run verify` (suite complète, dont les essais cités) et `POS_E2E_SANDBOX_USER=tester node
scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (harnais `tests/fixtures/extensions/host-harness/main.ts`,
extensions malveillantes `tests/security/extensions/*.js`, Electron réel, **bac à sable Chromium actif, utilisateur non
root `tester`, uid 1001**) ; compte rendu brut du harnais gardé avec `POS_X4_REPORT` (hors dépôt). Chiffres ci-dessous :
passage du 2026-09-30, branche du chantier. **X4 non fait** (X4-11) : la revue indépendante commandée par la
coordination est publiée (`docs/chantiers/controle/revues/2026-09-30-revue-independante-X4.md`, « satisfait sous
réserves, Linux seulement ») ; l'essai X4-1 (« droits du processus hôte ») n'est pas fait ; le statut par ligne du plan
fait foi dans `docs/conception/EXTENSIONS_CODE.md` §4 (tenu par la coordination), ce tableau en garde les preuves. Une **relecture interne** a été faite par un sous-agent lancé et cadré par ce chantier (distinct, **non
indépendant du chantier**), en lecture seule, sur `fed0721` ; son rapport brut est versionné dans
l’annexe « Relecture interne X4 — rapport brut » (fin de fiche) ; ses constats et leurs suites sont ci-dessous. Elle ne tient pas
lieu de la revue indépendante. Windows et macOS : **non vérifiables sous Linux** (recette ; exécution non activée, échec explicite « aucun repli »).

| Ligne du plan | État | Preuve (Linux) |
|---|---|---|
| Aucune API ambiante | **fait** ; « tentative tracée » : requêtes coupées par la session tracées au journal (X4-3) | Harnais, bac à sable actif : `hote` → `present: []`, `require` et `child_process` « refus : ReferenceError » ; `fichiers` : chaque voie (fetch, XMLHttpRequest, import…) vers le fichier utilisateur, les réglages et le coffre échoue ; `reseau` : fetch, XMLHttpRequest, WebSocket, EventSource, WebTransport, importScripts… échouent ; serveur témoin : `hits: []` ; coupure par la session : `net::ERR_BLOCKED_BY_CLIENT`, 1 requête bloquée ; contrôle « API réseau, stockage et contextes retirées du Worker » vrai. **Limite** : seules les requêtes coupées par la session de l'hôte sont tracées au journal de l'exécution (X4-3 ; transmission par l'hôte réel éprouvée dans le parcours non root, MC12-N-2) ; `require`, `fetch`, `import()` et les autres voies du code échouent dans le Worker (API retirées, politique de contenu) **sans trace** au journal : seul le résultat de l'exécution les montre. |
| Droits du processus hôte | **non fait** (X4-1 ouvert) : contrôles du système faits, essai X4-1 non fait | Avant chaque exécution, lu dans `/proc` du processus isolé (réel, pid 16102) : seccomp-bpf mode 2 avec un filtre propre (1 contre 0), `NoNewPrivs: 1`, PID imbriqué (`NSpid: 16102 4 1`), espaces de noms PID, utilisateur et **réseau** distincts, racine de fichiers isolée (`/proc/…/fdinfo`, pas `/`) ; tout contrôle faux : exécution refusée (`host.ts`). Refus portés par le système (espaces de noms, chroot, seccomp), pas par l'interpréteur. **Non vérifié** : une tentative par du code natif chargé dans le processus isolé (aucun moyen d'y charger du code natif sans un Chromium modifié) ; **X4-1 non fait** (LIV-20260930-2200-N à LIV-20261001-0125-N) ; à confier à un autre intervenant (demande N-11). Windows : recette. |
| Révocation | **fait** | Harnais `revocation` : permission retirée pendant l'exécution → `stopped`, « permission retirée », processus détruit ; `extensions-code.test.ts` « retrait pendant l'exécution : processus arrêté, appels suivants refusés ; rejeu du jeton après la fin refusé et tracé » ; `extensions-writes.test.ts` « data.write retiré pendant l'exécution » ; `extensions-schedule.test.ts` (planification retirée). |
| Plateforme sans isolation vérifiée | **fait** (Linux sans bac à sable ; Windows et macOS simulés) | Harnais en root avec `--no-sandbox` : les 9 essais, le panneau et la planifiée échouent « Exécution impossible … aucun repli », `isolation_unavailable`, journal vide, rien reçu ; `extensions-code.test.ts` « isolation non disponible … code jamais transmis » ; `tests/unit/extensions-code.test.ts` « raison d'indisponibilité par plateforme : toujours « aucun repli » ». Windows, macOS réels : recette. |
| Permissions non accordées | **fait** | Harnais `permissions` : 5 refus (projet voisin, fiche voisine, autre type…) ; `extensions-code.test.ts` « refuse portée voisine, autre type, capacité inconnue, appel mal formé, mauvais jeton ; tout est tracé » ; `extensions-x3.test.ts` hôte non accordé ; `extensions-station.test.ts` accord d'un autre poste inerte (EC-46). |
| Écriture | **fait** | Harnais `x3` : proposition de création (`pending`, source `extension`), modification directe `write_refused` ; `extensions-writes.test.ts` (28 essais) : écriture directe et suppression refusées, hors types ou hors portée → réponse unique sans appel au noyau, refus du compte (module `access` réel) → `refused`, opération sensible jamais appliquée, application par politique tracée (`policy`, historique) ; une proposition acceptée se rejette ou se corrige par une personne. |
| Sortie d'IA | **fait** | `extensions-writes.test.ts` EC-53 : extension qui déclare `relaysAiOutput` → jamais `data.apply` (accord refusé, retiré à la mise à jour, courtier `confirmation_required`) : toute écriture reste une proposition à valider (D-08) ; avertissement réseau (R-36). **Limite** : repose sur la déclaration de l'éditeur. |
| Mise à jour | **fait** | `extensions-code.test.ts` « mise à jour qui demande une permission nouvelle : aucune élévation silencieuse » ; reconduction explicite sans identité commune ; `extensions-x3-securite.test.ts` N4, A7 (accès local redemandé). |
| Signature | **fait** | `extensions-code.test.ts` : manifeste altéré après signature et signature illisible refusés ; politique « signature exigée », éditeurs approuvés, autre clé refusée ; non signée : consentement et « non vérifiée » (e2e `extensions-code.spec.ts`). |
| Épuisement | **fait, limite de mémoire approximative (RX-2, X4-2)** ; débit en fenêtre glissante (X4-4) | Harnais, bac à sable actif : `boucle` → « Durée maximale dépassée (10 s) », `memoire` → « Mémoire maximale dépassée (256 Mio) », `rafale` → « Plus de 50 messages par seconde », processus détruits ; plafond global : 4 terminées, 1 arrêtée ; `usable: 2` (application utilisable après). **Limite (RX-2)** : la mémoire est sondée toutes les 200 ms ; une allocation très rapide dépasse la limite avant l'arrêt (pic mesuré par le relecteur : 477 Mo pour 256 Mio, arrêt à 257 ms) — limite écrite « arrêt au plus tard ~200 ms après le dépassement » ; **remesuré (X4-2, 2026-09-30T21:53Z, hôte réel, bac à sable actif, uid 1001)** : arrêt à 253 et 256 ms avec 326 et 362 Mio mesurés au sondage d'arrêt pour 256 Mio — **minorant du pic** (la mémoire peut monter davantage entre deux sondages) (la valeur mesurée figure désormais dans le message d'arrêt) ; plafond dans le moteur (`js-flags`) non retenu sans vérification (ne couvre pas les `ArrayBuffer`). |
| Désactivation | **fait** (course RX-1 corrigée) | `extensions-revue-x4.test.ts` RX-1 : lancement demandé pendant la désactivation refusé, aucun code transmis ; `extensions-code.test.ts` « désactivation pendant l'exécution : arrêt » ; `extensions-writes.test.ts` « X4, Désactivation : coupée pendant une suite d'écritures — arrêtée, aucune écriture partielle » (proposition entière ou absente, objets inchangés). |
| Évasion | **revue indépendante faite** (`docs/chantiers/controle/revues/2026-09-30-revue-independante-X4.md`, « satisfait sous réserves, Linux seulement ») ; réserves X4-1 à X4-3 | Relecture interne par un sous-agent lancé par le chantier (ci-dessous, rapport versionné) : aucune évasion démontrée, aucun bloquant ; harnais propre sur l'hôte réel, bac à sable actif, uid 1001 — globaux absents (`fetch`, `Worker`, `postMessage`, `SharedArrayBuffer`…), `import()`, `FontFace`, WebGL, pollution de prototypes pendant un appel : aucun jeton divulgué, témoin `hits: []`. Essais connus déjà rejoués (prototypes, `toJSON`, `RegExp`, accesseurs, noms de capacité, paramètres mesurés : harnais `parametres`, `tojson`, `tests/unit/extensions-prelude.test.ts`) ; mutations des relecteurs (revues de levée). Revue indépendante : aucune évasion trouvée ; X4-1 reste à faire (demande N-11). |
| Chaîne d'approvisionnement | **fait** | Empreintes de chaque fichier, archive altérée refusée, fichier non déclaré ou exécutable refusé (`extensions.test.ts`, `extensions-code.test.ts`) ; un seul fichier de code, aucune dépendance chargée ; licence SPDX lue (avertissement sinon). |
| Réseau | **fait** | `extensions-x3.test.ts` : hôte non déclaré, non accordé, `http` refusés ; **« X4, Réseau » : redirection vers un hôte non déclaré jamais suivie** (`redirect: 'manual'`, une seule requête) ; adresse privée après résolution refusée ; harnais `x3` : `reseauNonDeclare`, `reseauLitteral`, `reseauHttp` refusés, aucune requête reçue. |
| Fichiers | **fait** | `extensions-x3.test.ts` « fichiers de l'espace, des réglages, lien, trop gros refusés » ; `extensions-x3-securite.test.ts` « /proc, /sys, /dev et fichiers non ordinaires refusés ; fichier d'un autre espace refusé » ; aucun chemin rendu au code. |

## Journal

### 2026-09-28T07:48Z — LIV-20260928-0746-N reçu

- Message de lancement reçu (session du chantier N, branche `claude/chantier-n-extensions-code`).
- Base vérifiée : `origin/claude/cool-curie-c6snmd` = `ecc747c` ; la branche du chantier part exactement de ce commit
  (`git log` : `ecc747c`, `b3df3d5`, `bf719de`).
- Reste à faire : lecture des documents de référence, lot X1 (ADR), lot X2 (exécution isolée en lecture).

### 2026-09-28T07:55Z — lot X1
- Fait : ADR proposées N1 à N5 (section ci-dessus) ; demandes N-1 (branchement dans `main.ts`), N-2 (consigner les ADR),
  N-3 (parcours positif rejoué avec un utilisateur non root). Commit `efb0cf6`.
- Vérifié (mesure) : sonde `/proc` du processus de rendu en root avec `--no-sandbox` (non isolé) et en utilisateur non
  root (isolé), voir ADR-N1.

### 2026-09-28T07:56Z–08:20Z — lot X2
- Fait : noyau (`permissions.ts`, `signature.ts`, manifeste additif), contrat additif, migration `extensions.0002_code`,
  vérification Ed25519, politique, accords, courtier, exécution (`8e0e3b2`) ; hôte isolé réel, harnais Electron,
  extensions malveillantes (`7c78b7e`) ; interface, tests unitaires et e2e, demande N-4 ; correction de
  `currentTemplates()` et `templateExists()` (un refus n'est plus une absence).
- Vérifié : voir le compte rendu final.

### 2026-09-30T10:54Z — relance 4 de la mission 3 faite
- Fait et vérifié : voir « Mission 3 — relance 4 — compte rendu » en fin de fiche.

### 2026-10-06T18:16Z — `check-overlaps --chantier N` après la poussée de `35ebb3d` (MC88)
- Lancé à 18:05:30Z, après la poussée de `35ebb3d` (18:05:13Z) ; assemblage lu : `8146830` : 0 bloquant nouveau, 0 connu, 1 « à examiner » (UC-38 partagé N, Q, S, coordination) ; « vérification incomplète » : historique partiel de ce clone. Ce commit-ci (fiche seule) : `npm run verify` fini à 18:16:26Z, sortie 0 (2964 réussis, 36 ignorés ; 104 e2e réussis, 1 ignoré).

### 2026-10-06T18:05Z — LIV-20261006-1800-N reçu (`8146830` fusionnée ; MC88 levée sous réserves ; 0007 figée ; MC88-N-1 à N-7)
- Lu à 17:51Z (notification de 17:50Z). Détail : « Suites de la revue MC88 » en fin de fiche.

### 2026-10-06T16:36Z — `check-overlaps --chantier N` après la poussée de `296b5a4` (R-48)
- Lancé à 16:25:26Z, après la poussée de `296b5a4` (16:25:09Z) ; assemblage lu : `4c6488e` : 0 bloquant nouveau, 0 connu, 1 « à examiner » (UC-38 partagé N, Q, S, coordination) ; « vérification incomplète » : historique partiel de ce clone. Ce commit-ci (fiche seule) : `npm run verify` fini à 16:36:15Z, sortie 0 (2947 réussis, 36 ignorés ; 103 e2e réussis, 1 ignoré).

### 2026-10-06T16:25Z — LIV-20261006-1610-N reçu (`4c6488e` fusionnée ; R-48 : portées des tables d'extensions)
- Lu à 16:10Z (notification de 16:09Z). Détail : « Suites de LIV-20261006-1610-N » en fin de fiche.

### 2026-10-05T19:46Z — `check-overlaps --chantier N` après la poussée de `8751bd9` (MC77)
- Lancé à 19:35:39Z, après la poussée de `8751bd9` (19:35:30Z) ; assemblage lu : `4b6add2` : 0 bloquant nouveau, 0 connu, 1 « à examiner » (UC-38 partagé N, Q, S, coordination) ; « vérification incomplète » : historique partiel de ce clone. Ce commit-ci (fiche seule) : `npm run verify` fini à 19:45:51Z, sortie 0 (2844 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré).

### 2026-10-05T19:35Z — LIV-20261005-1915-N reçu (`4b6add2` fusionnée ; MC77 levée sous réserves ; MC77-N-1)
- Lu à 19:24Z (notification de 19:23Z). Détail : « Suites de la revue MC77 » en fin de fiche. Poussée tenant lieu d'accusé.

### 2026-10-05T19:12Z — `check-overlaps --chantier N` après la poussée de `eab7d04` (MC76)
- Lancé à 19:01:40Z, après la poussée de `eab7d04` (19:01:33Z) ; assemblage lu : `003bbab` : 0 bloquant nouveau, 0 connu, 1 « à examiner » (UC-38 partagé N, Q, S, coordination) ; « vérification incomplète » : historique partiel de ce clone. Ce commit-ci (fiche seule) : `npm run verify` fini à 19:11:53Z, sortie 0 (2844 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré).

### 2026-10-05T19:01Z — LIV-20261005-1840-N reçu (`003bbab` fusionnée ; MC76 levée ; MC76-UB-2)
- Lu à 18:49Z (notification de 18:48Z). Détail : « Suites de la revue MC76 » en fin de fiche. Poussée tenant lieu d'accusé.

### 2026-10-05T18:31Z — `check-overlaps --chantier N` après la poussée de `d5fef29` (MC75-K-1)
- Lancé à 18:21:49Z, après la poussée de `d5fef29` (18:21:42Z) ; assemblage lu : `aa52a57` : 0 bloquant nouveau, 0 connu, 1 « à examiner » (UC-38 partagé N, Q, S, coordination) ; « vérification incomplète » : historique partiel de ce clone. Ce commit-ci (fiche seule) : `npm run verify` fini à 18:31:44Z, sortie 0 (2844 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré).

### 2026-10-05T18:21Z — LIV-20261005-1810-N reçu (`aa52a57` fusionnée ; MC75 levée sous réserves ; MC75-N-1, MC75-K-1)
- Lu à 18:11Z (notification de 18:10Z). Détail : « Suites de la revue MC75 » en fin de fiche.

### 2026-10-05T17:36Z — LIV-20261005-1740-N reçu (`f82e8ab` fusionnée ; MC74 levée ; MC74-N-1, N-2 ; R-52)
- Lu à 17:25Z (notification de 17:24Z). Détail : « Suites de la revue MC74 » en fin de fiche.

### 2026-10-05T16:39Z — LIV-20261005-1630-N reçu (`0ab185e` fusionnée ; MC73 levée sous réserves ; MC73-N-1, U-15)
- Lu à 16:27Z (notification de 16:26Z). Détail : « Suites de la revue MC73 » en fin de fiche.

### 2026-10-05T15:32Z — LIV-20261005-1530-N reçu (`75986dd` fusionnée ; MC72 levée sous réserves ; MC72-N-1 à N-3)
- Lu à 15:16Z (notification de 15:15Z). Détail : « Suites de la revue MC72 » en fin de fiche.

### 2026-10-05T14:32Z — LIV-20261005-1430-N reçu (`d29d65f` fusionnée ; MC71-UB-7, U-12 : refus `extensions.panels` au Journal)
- Lu vers 14:19Z (notification de 14:18Z) ; l'heure du titre est celle du commit (`aabb39b`). Détail : « Suites de
  MC71-UB-7 » en fin de fiche (MC72-N-3).

### 2026-10-05T10:53Z — LIV-20261005-1015-N reçu (`4b34514` fusionnée ; chantier U, CH-48, R-50, R-51 : information ; fichiers de N inchangés ; `extensions-panel.test.ts` et le harnais d'interface restent à N, sans modification)
- Vérifié : `npm run verify` fini à 10:52:36Z, sortie 0 (2762 réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ; non root 2 réussis (10:53:21Z) ; `check-overlaps --chantier N` (10:53:33Z) : 0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés.

### 2026-10-04T19:22Z — LIV-20261004-1910-N reçu (`74d4de5` fusionnée ; MC60 levée, aucune relance)
- Vérifié : `npm run verify` fini à 19:21:04Z, sortie 0 (2750 réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ; non root 2 réussis (19:21:49Z) ; `check-overlaps --chantier N` (19:21:59Z) : 0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés. Tête fusionnée de l'accusé précédent corrigée (`4924d11`).

### 2026-10-04T17:50Z — LIV-20261004-1745-N reçu (`4924d11` fusionnée, qui contient `1dead8e` ; MC58 levée ; MC58-N-1 : commande sur une ligne)
- Vérifié : `npm run verify` fini à 17:49:06Z, sortie 0 (2744 réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ; non root 2 réussis (17:49:51Z) ; `check-overlaps --chantier N` (17:50:01Z) : 0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés.

### 2026-10-04T16:24Z — LIV-20261004-1615-N reçu (`a020ce1` fusionnée ; MC57 levée ; MC57-N-1)

### 2026-10-04T15:41Z — LIV-20261004-1530-N reçu (`c1390ca` fusionnée ; MC56 levée ; MC56-N-1 à N-4)

### 2026-10-04T13:55Z — LIV-20261004-1335-N reçu (`1ad93e8` fusionnée ; recette Windows, RW-N-1)

### 2026-10-01T18:36Z — LIV-20261001-1835-N reçu (`5a1d5a5` fusionnée ; MC21 levée, aucune relance)
- Vérifié : `npm run verify` fini à 18:45:04Z, sortie 0 (2358 réussis, 30 ignorés ; 95 e2e réussis, 1 ignoré) ; non root 2 réussis (18:45:49Z) ; `check-overlaps --chantier N` (18:45:57Z) : 0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache` redirigés ; aucun processus arrêté par son nom.

### 2026-10-01T16:51Z — LIV-20261001-1650-N reçu (`d0d6e65` fusionnée ; MC20 levée, aucune relance)
- Vérifié : `npm run verify` fini à 16:59:46Z, sortie 0 (2349 réussis, 30 ignorés ; 95 e2e réussis, 1 ignoré) ; non root 2 réussis (17:00:31Z) ; `check-overlaps --chantier N` (17:00:38Z) : 0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache` redirigés.

### 2026-10-01T15:04Z — LIV-20261001-1500-N reçu (`20825d9` fusionnée ; MC19 levée, aucune relance ; parcours Electron avec `HOME`, `XDG_*` dont `XDG_RUNTIME_DIR` et `npm_config_cache` redirigés)
- Vérifié : `npm run verify` fini à 15:12:44Z, sortie 0 (2331 réussis, 30 ignorés ; 95 e2e réussis, 1 ignoré) ; non root 2 réussis (15:13:29Z) ; `check-overlaps --chantier N` (15:13:36Z) : 0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*`.

### 2026-10-01T13:28Z — LIV-20261001-1330-N reçu (`dc65187` fusionnée ; MC18 levée ; MC18-N-2)

### 2026-10-01T11:50Z — LIV-20261001-1200-N reçu (`6221106` fusionnée ; EC-46 fermé ; MC17-S-2)

### 2026-10-01T09:59Z — LIV-20261001-0910-N reçu (`79f6d36` fusionnée ; N-12 répondue, EC-46, MC11-N-4)

### 2026-10-01T07:53Z — LIV-20261001-0745-N reçu (`b5340b1` fusionnée ; R-43, MC11-N-3, MC11-N-4)

### 2026-10-01T07:29Z — LIV-20261001-0230-N reçu (`96e1642` fusionnée ; MC15 levée sous réserves ; N-11 répondue)

### 2026-10-01T01:28Z — LIV-20261001-0125-N reçu (`cde9ca3` fusionnée ; X4-1, MC14-N-2, N-9, N-10)

### 2026-10-01T00:21Z — LIV-20261001-0045-N reçu (`b44cce0` fusionnée ; X4-1, MC13-N-2)

### 2026-09-30T23:29Z — LIV-20260930-2345-N reçu (`7ecc59a` fusionnée ; X4-1, MC12-N-1 à MC12-N-3)

### 2026-09-30T21:52Z — LIV-20260930-2200-N reçu (revue indépendante de X4 publiée ; X4-1 à X4-4, X4-11)

### 2026-09-30T21:38Z — LIV-20260930-2130-N reçu (`c893e7b` fusionnée ; MC11-N-1 à MC11-N-4)

### 2026-09-30T19:10Z — LIV-20260930-1940-N reçu (revue de `4b82ae2` levée sous réserves ; MC10-N-1 à MC10-N-6)

### 2026-09-30T18:40Z — LIV-20260930-1845-N reçu (`09cba6d` fusionnée ; `via` de G ; relecture X4 par un agent distinct)

### 2026-09-30T15:46Z — LIV-20260930-1520-N (mission 4) : étapes 1 à 4 faites
- `7644a5a` fusionnée ; voir « Mission 4 — compte rendu » en fin de fiche.

### 2026-09-30T10:42Z — LIV-20260930-1040-N reçu (relance 3 levée sous réserves, relance 4)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `561a63e` fusionnée ; revue `revues/2026-09-30-levee-relance3-mission3-N.md`
  lue. À faire : LN5-1 (compte rendu complet dans l'activité, planifiées comprises), LN5-2 (essais E2, E4, E5, E8 ;
  rendu de `CodePanel` et `PanelFrame`), LN5-3 (genres réunis par objet).

### 2026-09-29T23:55Z — relance 3 de la mission 3 faite
- Fait et vérifié : voir « Mission 3 — relance 3 — compte rendu » en fin de fiche.

### 2026-09-29T23:42Z — LIV-20260929-2345-N reçu (relance 2 levée, décision R-36, correctif Windows, relance 3)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `95d065a` fusionnée ; revue `revues/2026-09-29-levee-relance2-mission3-N.md`
  et `REP-20260929-2215-R-36` lues. À faire : raisons Windows et macOS (« aucun repli »), compte rendu des écritures
  appliquées (R-36), LN4-1 à LN4-5.

### 2026-09-29T16:22Z — relance 2 de la mission 3 faite
- Fait et vérifié : voir « Mission 3 — relance 2 — compte rendu » en fin de fiche.

### 2026-09-29T16:12Z — LIV-20260929-1615-N reçu (mission 3 intégrée sous réserves, relance 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `09e08ea` fusionnée ; revue `revues/2026-09-29-levee-relance1-mission3-N.md`
  lue. À faire : LN3-1 (révision servie exigée avant l'appel au noyau), LN3-2 (accords `data.apply` et `relaysAiOutput`),
  LN3-3 (tests L3b, L3e, L4c, L6a, e2e du bandeau), LN3-4 (phrase de l'ADR-N9).

### 2026-09-29T13:15Z — relance 1 de la mission 3 faite
- Fait et vérifié : voir « Mission 3 — relance 1 — compte rendu » en fin de fiche.

### 2026-09-29T12:58Z — LIV-20260929-1305-N reçu (mission 3 à corriger, relance 1)
- Message reçu ; `origin/claude/cool-curie-c6snmd` fusionnée (voir le commit). À faire : M3-N-1 à M3-N-8, M3-N-11 (EC-53).

### 2026-09-29T11:53Z — point 4 fait
- Fait et vérifié : voir « Mission 3 — point 4 — compte rendu » en fin de fiche.

### 2026-09-29T11:35Z — LIV-20260929-1135-N reçu (P3-6 pré-câblé, point 4 débloqué)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `1637dce` fusionnée. À faire : point 4 (propositions de modification
  et de transition, application par politique) sur le contrat P3-6.

### 2026-09-29T09:33Z — suites de LIV-20260929-0935-N faites
- Fait et vérifié : voir « Mission 3 — réponses N-6 et N-7 — compte rendu » en fin de fiche. Demande N-8 posée.

### 2026-09-29T09:16Z — LIV-20260929-0935-N reçu (réponses N-6 et N-7, besoins pour P3-6)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `2f919e8` fusionnée. À faire : ADR-N8 corrigée (ADRN8-1 à 15) puis
  implémentation de `ui.panel` ; `files.choose` refusé dans une exécution planifiée ; limite de l'ADR-N7 ; ADR du point 4
  (besoins pour P3-6) ; demande de précisions d'accès pour K.

### 2026-09-29T08:43Z — mission 3 : points 1, 2 (ADR) et 3 faits
- Fait et vérifié : voir « Mission 3 — compte rendu (points 1 à 3) » en fin de fiche. Demandes N-6 et N-7 posées.
  Points 4 et 5 en attente de leurs préalables.

### 2026-09-29T08:27Z — LIV-20260929-0830-N reçu (lancement de la mission 3, lot X3 partie 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `a68f84d` fusionnée. Mission 2 close (R-32). Mission 3 autorisée
  (R-33, développement seulement). À faire maintenant : M2R6-N-2, ADR `ui.panel` (sans implémentation), `schedule`.
  En attente : écritures autres que la création, accord propre au poste.

### 2026-09-28T23:05Z — LIV-20260928-2300-N reçu (complément intégré, mission 2 achevée)
- Message reçu à 23:00Z ; `origin/claude/cool-curie-c6snmd` = `4b9b269` fusionnée. Mission 2 (X3 partie 1) achevée ;
  clôture proposée au propriétaire (sa décision).
- Fait : M2R6-N-1 (rédaction) — limite du canal reprise avec le texte proposé par la revue (ADR-N6 et bilan), bilan
  daté (« relances 1 à 5 ; complément de clôture sur la branche ») et points ouverts à jour. Aucune modification de
  code.
- Consigné pour la prochaine mission : M2R6-N-2 (essais de cas limites X10, X12, X15, X16 de la revue M2R6). X3
  partie 2 et X4 passeront par un moment A.
- En attente.

### 2026-09-28T21:53Z — complément de clôture de la mission 2 fait
- Fait et vérifié : voir « Complément de clôture de la mission 2 — compte rendu » en fin de fiche.

### 2026-09-28T21:42Z — LIV-20260928-2140-N reçu (relance 5 intégrée, complément de clôture de la mission 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `e70c6a8` fusionnée. Reste à faire : M2R5-N-1, M2R5-N-2.

### 2026-09-28T20:30Z — relance 5 de la mission 2 faite
- Fait et vérifié : voir « Mission 2 — relance 5 — compte rendu » et « Bilan de la mission 2 » en fin de fiche.

### 2026-09-28T20:15Z — LIV-20260928-2015-N reçu (relance 4 intégrée, relance 5 de la mission 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `cdc59c5` fusionnée. Reste à faire : M2R4-N-1 à M2R4-N-3, bilan
  de la mission 2.

### 2026-09-28T19:15Z — relance 4 de la mission 2 faite
- Fait et vérifié : voir « Mission 2 — relance 4 — compte rendu » en fin de fiche.

### 2026-09-28T19:07Z — LIV-20260928-1905-N reçu (relance 3 intégrée, relance 4 de la mission 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `a821afa` fusionnée. Reste à faire : M2R3-N-1, M2R3-N-4, au choix
  M2R3-N-2, M2R3-N-3, M2R3-N-5.

### 2026-09-28T17:52Z — relance 3 de la mission 2 faite
- Fait et vérifié : voir « Mission 2 — relance 3 — compte rendu » en fin de fiche.

### 2026-09-28T17:42Z — LIV-20260928-1745-N reçu (relance 2 intégrée, relance 3 de la mission 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` fusionnée (voir le commit). Reste à faire : M2R2-N-1 à M2R2-N-3,
  EC-48.

### 2026-09-28T16:12Z — relance 2 de la mission 2 faite
- Fait et vérifié : voir « Mission 2 — relance 2 — compte rendu » en fin de fiche.

### 2026-09-28T16:00Z — LIV-20260928-1605-N reçu (mission 2 intégrée, relance 2 de la mission 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `8b5107d` fusionnée. `extensions.0003_x3` figée (ne plus la
  modifier). Reste à faire : M2R1-N-1 à M2R1-N-5, test instable E6.

### 2026-09-28T14:20Z — complément LIV-20260928-1410-N fait
- Reçu à 14:12Z ; `origin/claude/cool-curie-c6snmd` = `fe12dcf` fusionnée (branche de L non fusionnée). Voir
  « Complément LIV-20260928-1410-N » en fin de fiche.

### 2026-09-28T13:51Z — relance 1 de la mission 2 faite
- Fait et vérifié : voir « Mission 2 — relance 1 — compte rendu » en fin de fiche.

### 2026-09-28T13:31Z — LIV-20260928-1335-N reçu (relance 1 de la mission 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `1d9d72a` fusionnée. Reste à faire : M2-N-1 à M2-N-12.

### 2026-09-28T12:33Z — suites R4 et mission 2 faites
- Fait et vérifié : voir « Mission 2 — compte rendu » en fin de fiche.

### 2026-09-28T12:15Z — LIV-20260928-1220-N reçu (intégration, mission 2)
- Chantier intégré (`ecedcf3`, `5ffd27f`) ; `origin/claude/cool-curie-c6snmd` = `5ffd27f` fusionnée. Migration
  `extensions.0002_code` figée : toute évolution passe par une nouvelle migration.
- Reste à faire : R4-N-1 à R4-N-3, puis mission 2 (lot X3 partie 1).

### 2026-09-28T11:45Z — relance 4 faite
- Fait et vérifié : voir « Relance 4 — compte rendu » en fin de fiche.

### 2026-09-28T11:37Z — LIV-20260928-1145-N reçu (relance 4)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `55974b3` fusionnée. Reste à faire : R3-N-1 à R3-N-4, destination d'export.

### 2026-09-28T11:03Z — relance 3 faite
- Fait et vérifié : voir « Relance 3 — compte rendu » en fin de fiche.

### 2026-09-28T10:56Z — LIV-20260928-1100-N reçu (relance 3)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `21af024` fusionnée. Reste à faire : R2-N-1, R2-N-3, mineurs R2-N-2, 4 à 7.

### 2026-09-28T10:36Z — relance 2 faite
- Fait et vérifié : voir « Relance 2 — compte rendu » en fin de fiche (`0e7b8ec`).

### 2026-09-28T10:25Z — LIV-20260928-1035-N reçu (relance 2)
- Message reçu ; `origin/claude/cool-curie-c6snmd` = `6b29264` fusionnée. Reste à faire : R1-N-1 à R1-N-11.

### 2026-09-28T09:45Z — relance 1 faite
- Fait et vérifié : voir « Relance 1 — compte rendu » en fin de fiche (`6912676`).

### 2026-09-28T09:33Z — LIV-20260928-0915-N reçu (relance 1)
- Message de relance reçu ; `origin/claude/cool-curie-c6snmd` = `1bf81ba` fusionnée (`497fd41`), sans conflit.
- Reste à faire : points 1 à 5 de la relance (modèle de portée de K, sonde durcie, politique à l'exécution, L-1,
  mineurs), puis `npm run verify` et compte rendu « Relance 1 ».

## Compte rendu final — mission 1 (lots X1, X2) — 2026-09-28

**Nature des résultats** : ADR = hypothèses techniques réversibles (agent) ; le reste = résultats vérifiés par les
commandes citées. Rien n'est une décision du propriétaire.

### UC couverts
- **UC-38**, extensions qui exécutent du code, **lecture seule** (X2) : inspection (code déclaré, permissions
  demandées, signature), installation sur accord explicite (portée ; consentement pour une extension non signée),
  exécution isolée vérifiée, courtier en lecture seule passant par le dispatcher, journal des appels, limites, arrêt,
  retrait, désactivation. **Vérifié sous Linux** (harnais réel, utilisateur non root). **Non vérifié sous Windows**
  (plateforme non activée : échec explicite). Hors mission : écritures, fichiers choisis, réseau déclaré, points
  d'extension de l'interface, octroi par rôles (X3), revue indépendante et recette Windows (X4).
- Extensions déclaratives : **inchangées** (tests existants intacts, aucun constat nouveau, aucun consentement exigé).

### Fichiers modifiés (tous attribués)
- Noyau : `src/core/extensions/{permissions,signature,manifest,index}.ts`, `src/core/contracts/api/extensions.ts`.
- Backend : `src/backend/modules/extensions/{broker,host-port,signature,service,migrations,index}.ts`.
- Processus principal (nouveau, non branché — N-1) : `src/main/extension-host/{index,host,probe,sandbox-page}.ts`.
- Interface : `src/renderer/features/extensions/{CodePanel,PolicyPanel,InstallDialog,ExtensionsPage,labels}.tsx|ts`,
  `extensions.css`.
- Tests : `tests/unit/extensions-code.test.ts`, `tests/unit/extensions.test.ts` (libellé), 
  `tests/integration/extensions-code.test.ts`, `tests/e2e/extensions-code.spec.ts`, `tests/e2e/extensions-host.spec.ts`,
  `tests/fixtures/extensions/{builder,fake-host}.ts`, `tests/fixtures/extensions/host-harness/main.ts`,
  `tests/security/extensions/*` (9 extensions de test malveillantes ou de démonstration, README).

### Commandes et résultats
- `npm run verify` (avant fusion de la coordination) : typecheck, frontières conformes, chevauchements statiques,
  **771 tests réussis, 4 ignorés** (vitest) ; **52 e2e réussis, 1 ignoré** (le test « utilisateur non root désigné »,
  sans `POS_E2E_SANDBOX_USER`).
- **Après fusion de la coordination** (`e6e3490`, fusion `bdd56d5`, 2026-09-28T08:23Z) : `npm run verify` vert —
  771 réussis, 4 ignorés ; 52 e2e réussis, 1 ignoré (même motif).
- `npm run licenses` : vert ; aucune dépendance ajoutée (`package.json` inchangé).
- `node scripts/controle/check-overlaps.mjs --chantier N` : **aucun chevauchement**.
- `POS_E2E_SANDBOX_USER=tester node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (utilisateur `tester`
  créé dans le conteneur) : **2 réussis, deux fois de suite**. Mesuré :
  - root, `--no-sandbox` : 9 exécutions sur 9 → `UNSUPPORTED` « Exécution impossible … aucun repli », issue
    `isolation_unavailable`, journal d'appels vide, aucune requête au serveur témoin ;
  - utilisateur non root : sonde vérifiée pour chaque exécution (processus dédié, seccomp 2, no_new_privs, espace PID
    propre, espace réseau distinct, API du Worker retirées) ; démonstration : seuls les objets accordés ; `require`,
    `process`, `window`, `document`, `fetch`, `XMLHttpRequest`, `WebSocket`, `importScripts`, `RTCPeerConnection`,
    `navigator`… absents ; lecture du fichier utilisateur, des réglages, du coffre et de `/etc/passwd` : échec par chaque
    voie ; réseau direct (10 voies, dont `import()` dynamique) : échec, **aucune requête reçue** par le serveur témoin ;
    portée voisine, autre type, écriture, `secrets.get` : refusés et tracés ; boucle infinie → limite de 10 s ;
    allocation massive → limite de 256 Mio ; rafale → limite de débit ; retrait pendant l'exécution → arrêt ;
    processus de rendu disparu après chaque exécution ; application utilisable ensuite.

### Limites
- L'hôte n'est **pas branché** dans l'application assemblée (N-1) : l'interface y affiche l'échec explicite « aucun
  environnement isolé n'est branché » ; le parcours positif n'est vérifié que par le harnais.
- Windows et macOS : plateformes non activées (échec explicite) ; sonde Windows écrite, non exécutée.
- Évasion par code natif (plan §4, « droits du processus hôte ») non simulée : X2 vérifie les attributs de confinement
  du noyau et les refus observables depuis JavaScript ; l'essai natif relève de X4.
- Accord : un seul niveau (propriétaire de l'espace, avant les comptes) ; plafond administrateur, accord « poste » et
  octroi par rôles au lot X3 avec K. Aucune liste de révocation de clés d'éditeur ; identité = empreinte de clé.
- Une exécution en cours n'est pas arrêtée à la fermeture de l'espace : elle se termine à sa limite de durée ; ses
  appels suivants sont refusés (journal impossible, donc refus).
- `extension.sig` n'est pas encore produit par `extensions.create` (outil d'éditeur : fonction
  `signExtensionManifest`, utilisée par les tests).

### Questions ouvertes
- N-1 à N-4 (section « Demandes au coordinateur »), toutes `en attente d'une réponse`, aucune bloquante pour le code
  de la mission.

## Relance 1 (LIV-20260928-0915-N) — compte rendu — 2026-09-28T09:45Z

Base : `origin/claude/cool-curie-c6snmd` = `1bf81ba` fusionnée (`497fd41`). Commits : `6912676` (code, tests, ADR) et
celui de ce compte rendu. Nature : corrections techniques réversibles (agent).

### Fait
1. **CH-35 / K-7 (a)** : accords stockés et contrôlés dans le modèle de portée de K (`AccessScope` ;
   `intersectScope`, `scopeCovers`, `scopeText` de `src/core/access/**`, lecture seule) ; modèle propre retiré
   (`GrantScopeFacts`, `scopeAllows`, `allowedTypes`, `scopeText` de `permissions.ts`) ; migration
   `extensions.0002_code` ajustée avant d'être figée (`extension_grants.scope`, JSON) ; contrat : `grant.scope` =
   `accessScopeSchema` de K ; fiche du projet : comportement de K (ADR-N3) ; interface : choix explicite de la portée.
2. **Sonde Linux** comparée au processus principal (`Seccomp_filters` plus élevé ; espaces `pid`, `user`, `net`
   distincts ; racine `chroot` distincte) ; options affaiblissantes refusées avant toute création de processus
   (ADR-N1). **Écart mesuré** : `mnt` n'est pas distinct sous Chromium (voir ADR-N1) ; remplacé par le contrôle de la
   racine de fichiers.
3. **Politique de signature réappliquée à l'exécution** : refus explicite (`VALIDATION`), exécution tracée.
4. **L-1** : `.docx`, `.dotx`, `.odt`, `.ott` acceptés dans `templates/` ; refus nommé `template_format` ;
   `extensions.create` utilise l'extension réelle (`TemplateVersion.fileName`) et refuse un format non pris en charge.
5. **Mineurs** : `formatFingerprint` du noyau réutilisé dans l'interface ; ADR-N2 corrigée (jeton visible, sécurité par
   routage) ; arrêt au changement de compte et à la fermeture de l'espace ; appels refusés comptés dans la limite ;
   même réponse (`unavailable`) pour un objet absent ou hors portée ; aucune portée par défaut ; plafond de 4
   exécutions simultanées dans l'hôte.

### Vérifié
- `npm run verify` après fusion de `1bf81ba` : typecheck, frontières conformes, chevauchements statiques ; **847 tests
  réussis, 4 ignorés** ; **54 e2e réussis, 1 ignoré** (test « utilisateur non root désigné », sans variable).
- `POS_E2E_SANDBOX_USER=tester node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` : **2 réussis** (root avec
  `--no-sandbox` : échec explicite de chaque exécution ; utilisateur non root : sonde durcie vérifiée, portée « type »
  de K appliquée — fiche du projet refusée, objets du type lus —, tous les essais malveillants échouent, aucune
  requête au serveur témoin).
- Nouveaux tests : `tests/integration/extensions-formats.test.ts` (ODT et OTT créés, inspectés, installés ailleurs ;
  refus nommé ; `.dotx`), cas ajoutés dans `tests/integration/extensions-code.test.ts` (portées de K, doublon d'accord,
  portée absente, objet inconnu, réponse identique absent/hors portée, refus comptés, politique à l'exécution,
  changement de compte) et `tests/unit/extensions-code.test.ts` (sonde comparative, options affaiblissantes, absence du
  second modèle).
- `node scripts/controle/check-overlaps.mjs --chantier N` : seul constat, **CH-35** « connu, non résolu » au registre
  (sa clôture relève de la coordination au moment C).

### Limites
- Inchangées pour le reste (voir le compte rendu de la mission 1) : Windows non vérifié ; évasion native non simulée ;
  un seul niveau d'accord avant les comptes.
- Le changement de compte est détecté par relevé toutes les 200 ms et à chaque appel (pas d'événement de K).

### Questions ouvertes
- Aucune nouvelle. Précisions de portée des méthodes `extensions.*` pour K (point 6) : attendues de la coordination.

## Relance 2 (LIV-20260928-1035-N) — compte rendu — 2026-09-28T10:36Z

Base : `6b29264` fusionnée. Code et tests : `0e7b8ec`. Corrections techniques réversibles (agent) ; R1-N-2 applique la
décision déléguée de la coordination (R-29).

### Fait
- **R1-N-1** : portée de l'accord décidée avant tout appel à l'API (`items.get` : projet et type lus en base sans rien
  rendre ; `items.list` : portée « objet » limitée au projet de l'objet) ; `FORBIDDEN`, `NOT_FOUND` et hors accord →
  même `unavailable`, même message ; texte de K seulement au journal (`extension_calls.message`) ; revérification par
  donnée après lecture (E4) ; test « rendu tel quel » corrigé.
- **R1-N-2** : désinstallation = retrait tracé de tous les accords ; mise à jour ou réinstallation non signée =
  reconfirmation explicite (`keepGrants`, `existingGrants` avec portée, `grantsNeedReconfirmation`), accords non
  reconduits retirés et tracés ; mise à jour signée par la même clé : accords gardés ; interface : cases « Reconduire »
  avec la portée, libellé « déjà accordée : <portée> ».
- **R1-N-3** : `version_content_changed` (bloquant) pour une extension à code ; l'événement `extensions.installed` porte
  l'empreinte de ce qui est en service (`packageChecksum` si le paquet diffère).
- **R1-N-4** : `onSessionOpen` clôt les exécutions restées `running` (issue `stopped`, événement `extensions.run_failed`).
- **R1-N-5** : ADR-N1 : mode setuid non pris en charge (échec fermé), écrit comme hypothèse de lecture.
- **R1-N-6** : ADR-N1 corrigée (session partagée) et session vidée à la fin de chaque exécution.
- **R1-N-7** : tailles en octets ; message de fin borné par la limite du résultat (256 Kio).
- **R1-N-8** : `setPolicy` arrête les exécutions devenues non conformes.
- **R1-N-9** : essais réseau au-delà du retrait des API (`import()` https, file, `data:` puis http, module `blob:` puis
  http) ; coupure par la session elle-même (`blockedTotal` > 0, serveur témoin sans requête) ; plafond de 4 exécutions
  simultanées (5 lancées) ; vrai `.dotx` partagé par `extensions.create` puis installé ; refus nommé à la création.
- **R1-N-10** : accord illisible affiché « portée illisible (n'ouvre aucun accès) », `scope: null`.
- **R1-N-11** : N-1 à N-4 `répondue` (REP-20260928-0900-N-n) ; texte de N-4 complété ; précision N-1 : aucun message
  particulier requis à l'arrêt de l'hôte (motif explicite rendu par `status()`).
- Migration `extensions.0002_code` : **inchangée** par cette relance (aucun changement de schéma nécessaire).

### Vérifié
- `npm run verify` après fusion de `6b29264` : **858 tests réussis, 4 ignorés** ; **54 e2e réussis, 1 ignoré** (test
  « utilisateur non root désigné », sans variable).
- `POS_E2E_SANDBOX_USER=tester node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` : **2 réussis** (root : échec
  explicite de chaque exécution, y compris les 5 simultanées ; non root : sonde vérifiée, essais malveillants échoués,
  requête de la session annulée et comptée, plafond appliqué, aucune requête reçue).
- Nouveaux tests d'intégration : mode équipe avec le module `access` réel (E1 : réponses identiques, aucun texte de K,
  aucun refus de K journalisé pour une donnée étrangère à l'accord), E2, E3, E4, E6, reconduction, clé identique,
  politique durcie en cours, accord illisible ; formats : E5 et refus nommé.

### Limites
- Mode setuid de Chromium : non mesuré, non pris en charge (échec fermé).
- Le reste : inchangé (Windows non vérifié ; évasion native non simulée ; un seul niveau d'accord avant X3).

### Questions ouvertes
- Aucune.

## Relance 3 (LIV-20260928-1100-N) — compte rendu — 2026-09-28T11:03Z

Base : `21af024` fusionnée. Corrections techniques réversibles (agent) ; R2-N-1 et R2-N-3 appliquent l'interprétation
de la coordination (R-29 déléguée). Migration `extensions.0002_code` **inchangée**.

### Fait
- **R2-N-1** : accords gardés sans reconfirmation seulement si la version en service est signée valide et le paquet
  signé par la même empreinte ; sinon (non signé, première signature, autre clé) reconfirmation explicite ;
  `permissionRequests[].granted` à faux dans ce cas ; texte de l'interface « aucune identité commune avec la version
  installée ».
- **R2-N-3** : paquet identique à la version en service (extension non désinstallée) : accords gardés ; motifs de
  retrait exacts (« réinstallation non signée », « mise à jour non signée », « mise à jour signée sans identité
  commune »).
- **R2-N-2** : accords non reconduits à l'installation → exécutions en cours arrêtées.
- **R2-N-4** : `permission_new` absent après désinstallation et reformulé ; « déjà installée » remplacé après
  désinstallation ; e2e du bloc « Reconduire » (portée affichée, reconduction, accord gardé).
- **R2-N-5** : borne de taille décidée sur le `kind` réel après analyse ; essai 150 Kio accepté, 300 Kio refusé.
- **R2-N-6** : ADR-N1 reformulée (origines opaques = séparation ; vidage = défense supplémentaire) ; e2e du plafond
  `done === 4`.
- **R2-N-7** : sous une portée « objet », tout refus de `items.list` = réponse unique `unavailable` ; ADR-N2 précisée.

### Vérifié
- `npm run verify` après fusion de `21af024` : **866 tests réussis, 4 ignorés** ; **54 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : **2 réussis** (dont tailles de résultat et `done === 4`).
- Nouveaux tests d'intégration : première signature (V4), paquet identique, arrêt à la reprise refusée, libellés après
  désinstallation, portée « objet » (V3).

### Questions ouvertes
- Aucune.

## Relance 4 (LIV-20260928-1145-N) — compte rendu — 2026-09-28T11:45Z

Base : `55974b3` fusionnée. Migration `extensions.0002_code` **inchangée**. Corrections techniques réversibles (agent).

### Fait
- **R3-N-1** : accords en vigueur examinés quel que soit le paquet ; une version sans code les retire tous (tracé
  « version sans code : accords retirés », exécutions arrêtées, constat `grants_dropped` de niveau « attention ») ;
  ADR-N3 (b) complétée ; test du détour W1 (non signée → déclarative signée K → code signé K : aucun accord repris).
- **R3-N-2** : commentaires du contrat (`granted`, `grantsNeedReconfirmation`, `keepGrants`) alignés sur la règle
  d'identité.
- **R3-N-3** : motif inatteignable « réinstallation non signée » retiré.
- **R3-N-4** : texte de l'interface corrigé (« paquet non signé, ou première signature d'une extension installée non
  signée »).
- **Destination d'export (R3-K-2)** : `extensions.create` refuse une cible dans le dossier de l'espace
  (`refuseInsideDirectory`) ; test.

### Vérifié
- `npm run verify` après fusion de `55974b3` : **1013 tests réussis, 4 ignorés** ; **57 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : **2 réussis**.

### Questions ouvertes
- Aucune.

## Mission 2 (LIV-20260928-1220-N) — compte rendu — 2026-09-28T12:33Z

Base : `5ffd27f` fusionnée. Nature : hypothèses techniques réversibles (agent), dans le cadre de D2-1, D2-6, D2-8, D2-9
(ADR-N6). Migration `extensions.0002_code` intacte ; nouvelle migration additive `extensions.0003_x3`.

### UC couverts
- **UC-38**, extensions à code, lot X3 partie 1 : propositions de création (`data.write`), lecture d'un fichier
  choisi (`files.choose`), hôtes réseau déclarés et accordés (`network.hosts`), plafond des accords. **Vérifié sous
  Linux** (courtier et transport en intégration ; essai X3 depuis le processus isolé réel en non root). Windows non
  vérifié (plateforme non activée). Hors mission : application par politique (EC-47), accord propre au poste (EC-46),
  `ui.panel`, `schedule`, X4.

### Fait
- **Suites de la revue R4** : accords relus dans la transaction finale de l'installation (R4-N-1, essais X12, X13) ;
  `keepGrants` refusé pour un paquet sans code (R4-N-2) ; tests de l'arrêt et de `grantsNeedReconfirmation` (R4-N-3).
- **Mission 2** : points 1 à 6 (ADR-N6) ; interface : champs d'accord par permission (portée sans « objet » pour
  `data.write`, hôtes déclarés à cocher un à un, aucun hôte ni portée par défaut), mention « accord valable pour tous
  les postes de l'espace » en mode équipe, hôtes affichés dans les accords, plafond et avertissement « réseau et IA »
  dans la politique ; tableau des contributions masqué quand il est vide.

### Fichiers
- Noyau : `src/core/extensions/{permissions,addresses,manifest,plan}.ts`, `src/core/contracts/api/extensions.ts`.
- Backend : `src/backend/modules/extensions/{broker,service,network,ceiling,migrations}.ts`.
- Interface : `src/renderer/features/extensions/{CodePanel,InstallDialog,PolicyPanel}.tsx`, `extensions.css`.
- Tests : `tests/integration/extensions-x3.test.ts` (nouveau), `extensions-code.test.ts`, `tests/unit/extensions-code.test.ts`,
  `tests/e2e/extensions-x3.spec.ts` (nouveau), `extensions-host.spec.ts`, harnais, `tests/security/extensions/ecriture.js`.

### Commandes et résultats
- `npm run verify` après fusion de `5ffd27f` : **1028 tests réussis, 4 ignorés** ; **58 e2e réussis, 1 ignoré**
  (parcours non root, sans variable).
- `npm run licenses` : vert ; `package.json` inchangé (aucune dépendance).
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : **2 réussis** (dont l'essai X3 depuis le processus isolé :
  proposition créée avec la source « extension », modification refusée, réseau http, non déclaré et littéral
  169.254.169.254 refusés).
- Plan §4 applicable à X3 (intégration) : écriture hors accord refusée, proposition créée (source fixée par le
  courtier), modification, transition et suppression refusées, hôte non déclaré ou non accordé refusé, http refusé,
  adresse privée, de métadonnées et IPv4 incorporée refusées **après résolution** (résolution simulée, aucune
  connexion), hôte local déclaré connecté à l'adresse contrôlée (serveur local), fichier de l'espace, des réglages,
  lien symbolique et fichier trop gros refusés, plafond appliqué et resserré.
- `node scripts/controle/check-overlaps.mjs --chantier N` : 0 bloquant nouveau, 0 connu, 0 à examiner ; verdict
  « vérification incomplète » dû seulement aux branches d'autres chantiers (A à E…) sans base commune dans ce clone
  (historique partiel), pas à N.

### Limites
- Le succès d'une requête HTTPS réelle n'est pas éprouvé (aucun accès à Internet, aucun certificat de test) : le
  transport de réponse est éprouvé par un double déclaré comme tel, la connexion épinglée par un serveur TCP local.
- L-5 (`unreadable`) n'est pas encore sur l'assemblage : le plan le lit s'il est présent (test unitaire).
- Le courtier ne peut pas vérifier l'usage des données envoyées au réseau (écrit dans la politique).

### Questions ouvertes
- N-5 (inscriptions : registre, contrat, migration `extensions.0003_x3`), `en attente d'une réponse`, non bloquante.

## Mission 2 — relance 1 (LIV-20260928-1335-N) — compte rendu — 2026-09-28T13:51Z

Base : `1d9d72a` fusionnée. Nature : corrections demandées par la revue (M2-N-1 à M2-N-12) ; hypothèses techniques
réversibles (agent) dans le cadre des décisions de la coordination ; ADR-N6 mise à jour. `extensions.0002_code` et
`extensions.0003_x3` **non modifiées** (M2-N-1 n'exige aucun changement de schéma : la colonne `hosts` porte le JSON
`[{ origin, local }]`). Aucune dépendance nouvelle ; aucun fichier d'un autre responsable modifié (ni `main.ts`).

### UC couverts
- **UC-38**, lot X3 partie 1 (suites de revue). Vérifié sous Linux ; Windows non vérifié (plateforme non activée).

### Fait
- **M2-N-1** (sécurité) : accès local accordé par origine (`hosts: [{ origin, local }]` dans le contrat, une chaîne
  vaut « non local ») ; au courtier `allowLocal = déclaré local ET accordé local` (et relu pour retenir le résultat) ;
  mise à jour qui déclare « local » une origine accordée sans cet accès : constat « attention »
  `network_local_widened`, `network.hosts` redemandé, accord retiré dans la transaction finale (même clé, même
  reconduction explicite), exécutions arrêtées ; interface : case « Accorder l'accès au réseau local pour … » distincte,
  jamais cochée par défaut, seulement pour un hôte déclaré local et coché ; tableau : « origine (local) ».
  **Complément à N-5 (2)** : le contrat à inscrire porte `grant.hosts` = chaînes ou `{ origin, local? }` et
  `ExtensionGrant.hosts` = `{ origin, local }[]` (type `ExtensionGrantHost`).
- **M2-N-2** : `ORDER BY granted_at, permission, id`.
- **M2-N-3** : constat BLOQUANT `template_unreadable_metadata`, message aligné sur L, contribution refusée.
- **M2-N-4** : décompte suspendu pendant le dialogue, temps de calcul compté ; limite propre du choix **120 s**.
- **M2-N-5** à **M2-N-10** : voir ADR-N6 (en-têtes rendus non masqués ; effet tracé « effectué, résultat retenu » ;
  classification IPv6 complétée ; `/proc`, `/sys`, `/dev`, fichiers non ordinaires et espaces récents refusés, flux
  borné, titre présenté comme texte de l'extension ; `Content-Length` ; corps limité à 32 Kio).
- **M2-N-11** : essais qui détectent MX9 (adresse littérale, résolution publique simulée), MX10 (liste mixte, les deux
  positions), MX15 (plafond resserré pendant une exécution : arrêtée), MX21 (`http://localhost`, `http://127.0.0.1`,
  `http://…lan` déclarés `local` : « HTTPS seulement »), MX22 (identifiant dans l'adresse refusé au courtier, aucune
  requête), MX24 (21e requête et suivantes refusées, 20 envoyées). Les mutations n'ont pas été rejouées par N.

### Fichiers
- `src/core/contracts/api/extensions.ts`, `src/core/extensions/{addresses,manifest,permissions,plan}.ts`.
- `src/backend/modules/extensions/{broker,service,network,host-port}.ts`, `grant-hosts.ts` (nouveau).
- `src/main/extension-host/host.ts`, `deadline.ts` (nouveau).
- `src/renderer/features/extensions/CodePanel.tsx`, `extensions.css`.
- Tests : `tests/integration/extensions-x3-securite.test.ts` (nouveau, 11 essais), `extensions-x3.test.ts`,
  `extensions-formats.test.ts` (essai L5 sur l'assemblage), `tests/unit/extensions-code.test.ts`,
  `tests/e2e/extensions-x3.spec.ts`, `extensions-host.spec.ts`, harnais, `tests/fixtures/extensions/fake-host.ts`,
  `tests/security/extensions/{choix,choix-calcul}.js` (nouveaux).

### Commandes et résultats
- `npm run verify` après fusion de `1d9d72a` : **1116 tests réussis, 4 ignorés** (105 fichiers, 1 ignoré) ; **59 e2e
  réussis, 1 ignoré** (le parcours non root, sans variable).
- `node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=10` : **10 réussis sur 10** (M2-N-2).
- `POS_E2E_SANDBOX_USER=tester node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` : **2 réussis** ; hôte
  isolé réel : choix fait en 12 s → exécution terminée avec le contenu choisi (attente ≥ 11,5 s) ; calcul sans fin
  pendant un choix de 30 s → arrêté à la durée maximale de calcul (« Durée maximale », moins de 25 s).
- Essai N4 (intégration) : 0 connexion après la mise à jour, 0 avec un nouvel accord sans « local », 1 avec l'accord
  « local » explicite.
- `node scripts/controle/check-overlaps.mjs --chantier N` : 0 bloquant nouveau, 0 connu, 0 à examiner ; verdict
  « vérification incomplète » dû aux branches d'autres chantiers sans base commune dans ce clone.
- `npm run licenses` non relancé : `package.json` inchangé.

### Précisions demandées (M2-N-12)
- Nombre d'e2e : 59 réussis + 1 ignoré dans `npm run verify` (contre 58 + 1 à la mission 2 : l'essai X3 de l'hôte est
  dans le même test ; aucun e2e ajouté, le parcours du choix est dans `extensions-host.spec.ts`).
- L'essai `reseauLitteral` du harnais (`https://169.254.169.254/…`) est refusé parce que l'hôte **n'est pas déclaré**,
  pas par le contrôle d'adresse ; le contrôle d'adresse (littérale et résolue) est éprouvé en intégration
  (`extensions-x3.test.ts`, `extensions-x3-securite.test.ts` : MX9, MX10).

### Limites
- Suspension du décompte : dépend de la mesure du calcul par Electron (`cumulativeCPUUsage`) ; sans mesure, pas de
  suspension (limite 10 s en temps écoulé). Le temps de calcul compté est celui du processus de rendu isolé entier.
- Espaces du poste : seuls ceux connus des réglages (récents, dernier ouvert) sont exclus.
- Le titre du dialogue n'est pas affiché par tous les systèmes (macOS) : le nom de l'extension y est alors absent.

### Questions ouvertes
- Aucune nouvelle. N-5 : (2) journal des contrats (avec le complément ci-dessus) et (3) gel de `extensions.0003_x3` à
  l'intégration.

## Complément LIV-20260928-1410-N (P-9 avec L) — compte rendu — 2026-09-28T14:20Z

Base : `fe12dcf` fusionnée ; la branche de la mission 2 de L n'est pas fusionnée.

### Fait
- **Point 1** : `tests/integration/extensions-formats.test.ts` construit l'attente « (formats acceptés : …) » à partir
  de `templateExtensions()` (deux essais : inspection et création) ; aucune liste de formats n'est plus écrite dans les
  tests de N. Commentaire de tête de `src/core/extensions/manifest.ts` mis à jour (liste lue chez L, jamais recopiée).
- **Point 2** : le plan était **déjà** bloquant sur tout contenu actif signalé par L : chaque modèle, quel que soit son
  suffixe, passe par `documents.inspectFile`, et une liste `activeContent` non vide donne le constat bloquant
  `template_active_content` (contribution refusée) ; `extensions.create` refuse aussi un modèle à contenu actif. Donc les
  corrections en cours chez L (actions PowerPoint « programme » et « macro », DDE) s'appliqueront sans changement de N.
  **Durcissement ajouté** (hypothèse réversible) : une remarque `active_content` seule, sans entrée dans
  `activeContent`, bloque aussi. L'ancien test C-I-8 (`tests/unit/extensions.test.ts`), qui supposait le contraire, est
  mis à jour.

### Commandes et résultats
- `npm run verify` après fusion de `fe12dcf` : **1156 tests réussis, 4 ignorés** (106 fichiers, 1 ignoré) ; **60 e2e
  réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : **2 réussis**.

### Limites
- L'échec M2-L-7 sur la fusion avec la mission 2 de L n'est pas rejoué ici (branche de L non fusionnée, par consigne) :
  le test ne dépend plus de la liste, c'est tout ce qui est prouvé.
- Classeurs et présentations d'une extension : non éprouvés sur cet assemblage (suffixes absents de
  `templateExtensions()` tant que L n'est pas intégré).

## Mission 2 — relance 2 (LIV-20260928-1605-N) — compte rendu — 2026-09-28T16:12Z

Base : `8b5107d` fusionnée (mission 2 intégrée ; `extensions.0003_x3` figée, **non modifiée** ici). Aucune dépendance
nouvelle ; ni `main.ts` ni fichier d'un autre responsable modifié.

### Fait
- **M2R1-N-1** (décision de la coordination) : `widenedOrigins(versionEnService, paquet, hôtesAccordés)` ; élargissement
  = origine accordée déclarée « local » par le paquet et pas par la version en service (relue dans la transaction
  finale). Essais A7 (1, 1 puis toujours 1 connexion ; accord « local » ancien retiré à la 3.0.0) et A8 (aucun constat,
  rien retiré, exécution en cours terminée normalement).
- **M2R1-N-2** : `grantText` / `grantHostsText` (`permissions.ts`) : « origine (local) » dans la reconduction, la mention
  « déjà accordée », le tableau et le résumé de `extensions.permission_granted`.
- **M2R1-N-3** : essais A1 (MN6 : exécution arrêtée au retrait « élargi »), A2 (MN3 : accord en chaîne lu « non
  local », 0 connexion), MN5 (accord « local » retiré pendant la requête, accord non local restant : résultat retenu,
  tracé `result_withheld`). Mutations non rejouées par N.
- **M2R1-N-4** : borne de 48 Kio sur le JSON des paramètres (code d'appel isolé + courtier), refus clair ; essais :
  intégration (caractères de contrôle, en-têtes) et hôte isolé réel (12 000 caractères de contrôle : refus `limit`
  avant l'envoi, exécution `completed`, appel suivant traité).
- **M2R1-N-5** : limites écrites (ADR-N6) ; message neutre « (10 s) » sans pause mesurée (test unitaire).
- **Test instable E6** : `tests/fixtures/extensions/builder.ts` date toutes les entrées (`PACKAGE_ENTRY_DATE`) ; essai
  à horloge simulée (deux paquets à 3 s d'écart : mêmes octets) **échoue sans le correctif, réussit avec** ; E6 rejoué
  20 fois : 20 réussis.

### Commandes et résultats
- `npm run verify` : **1180 tests réussis, 4 ignorés** (110 fichiers, 1 ignoré) ; **60 e2e réussis, 1 ignoré**.
- `extensions-x3.spec.ts --repeat-each=10` : 10 sur 10.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis.
- `check-overlaps --chantier N` : 0 bloquant, 0 à examiner (verdict « incomplète » : branches d'autres chantiers sans
  base commune dans ce clone).

### Limites
- M2R1-N-6 : le commentaire SQL de `extensions.0003_x3` (« origines accordées (JSON) ») reste tel quel, la migration
  étant figée ; la forme `[{ origin, local }]` est décrite ici et dans ADR-N6.
- Dialogue laissé ouvert et durée d'occupation : limites écrites, non corrigées (dialogue natif).

### Questions ouvertes
- Aucune.

## Mission 2 — relance 3 (LIV-20260928-1745-N) — compte rendu — 2026-09-28T17:52Z

Base : `f9a552f` fusionnée. Aucune migration nouvelle, aucune dépendance ; ni `main.ts` ni fichier d'un autre
responsable modifié.

### Fait
- **M2R2-N-1** : test unitaire de `widenedOrigins` (origine non déclarée en service → élargie : MQ2 ; version en
  service absente → élargie : MQ5) ; e2e non root : messages d'arrêt exacts vérifiés pour « boucle » (« (10 s) ») et
  « calcul » (« (10 s, attente du choix non comptée) ») : MQ14 ; e2e `extensions-x3.spec.ts` (essai du relecteur) :
  « déjà accordée : tout l'espace ; hôtes : … (local) » et « Reconduire « network.hosts » — … (local) » rendus.
- **M2R2-N-2** : `PausableDeadline` rend `elapsed`, `paused` ou `lost` ; messages exacts (ADR-N6) ; test unitaire
  (dont le cas U5 : pause mesurée puis expiration hors pause).
- **M2R2-N-3** : une seule sérialisation, texte mesuré envoyé tel quel ; nom de capacité borné (64). Hôte isolé réel :
  accesseur lu **une** fois (appel envoyé petit, refusé `permission`), capacité de 70 000 caractères refusée
  `malformed` avant l'envoi, exécution `completed`.
- **EC-48** : `extensions-host.spec.ts` retire `pos-host-harness-*` (après les essais) et `pos-host-run-*` (après
  chaque lancement du harnais). Vérifié : 0 dossier `pos-host-*` dans `/tmp` après le parcours non root et après
  `npm run verify`. Anciens restes de mes essais manuels du matin (`pos-harness-*`, `pos-extension-host-*`, 08:08)
  retirés ; les `pos-e2e-*` viennent de `tests/e2e/app.ts` (autre responsable, EC-48), non touchés.
- Remarque de la revue : `PACKAGE_ENTRY_DATE` placée après les `import`.

### Commandes et résultats
- `npm run verify` : **1191 tests réussis, 4 ignorés** (111 fichiers, 1 ignoré) ; **61 e2e réussis, 1 ignoré**.
- `extensions-x3.spec.ts --repeat-each=10` : **20 réussis** (2 essais × 10).
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis.
- `check-overlaps --chantier N` : 0 bloquant, 0 à examiner.

### Limites
- Envoi direct au canal par un code qui contourne `pos.call` : non borné avant l'envoi (l'hôte arrête le processus
  au-delà de 64 Kio ; rien ne sort).

### Questions ouvertes
- Aucune.

## Mission 2 — relance 4 (LIV-20260928-1905-N) — compte rendu — 2026-09-28T19:15Z

Base : `a821afa` fusionnée. Aucune migration nouvelle, aucune dépendance ; ni `main.ts` ni fichier d'un autre
responsable modifié.

### Fait
- **M2R3-N-1** (préférence de la coordination) : paramètres sérialisés une fois, mesurés seuls, message construit
  autour du texte mesuré ; commentaire de `CALL_PARAMS_MAX_BYTES` précisé (« paramètres seuls, sans l'enveloppe »).
  Essais aux bornes : courtier (intégration) et code d'appel (hôte réel) : 49 152 acceptés, 49 153 refusés
  « (49153 octets en JSON ; 48 Kio au plus) ».
- **M2R3-N-4** : courtier : nom vide, 65 caractères, majuscules, caractère de contrôle → `malformed` ; 64 caractères →
  `unknown_capability` ; journal sans caractère de contrôle (R5, R6). Hôte réel (`parametres.js`) : nom vide (R9), nom
  illisible (`toString` qui lève, R14, R10), 12 300 émojis refusés par le code d'appel « n'est pas envoyé » (R12).
- **Au choix, faits (corrections plutôt que limites)** : M2R3-N-2 (références capturées ; essais : `String` et
  `charCodeAt` remplacés sans effet), M2R3-N-3 (pause non mesurée → message neutre ; `lost` posé seulement au sondage
  et à la reprise ; essais U8, U9), M2R3-N-5 (motif des noms, avant l'envoi et au courtier). Le chemin d'erreur du code
  d'appel utilise aussi la référence capturée.

### Commandes et résultats
- `npm run verify` : **1202 tests réussis, 4 ignorés** (111 fichiers, 1 ignoré) ; **61 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis.
- 0 dossier `pos-host-*` dans `/tmp` après les essais ; `check-overlaps --chantier N` : 0 bloquant, 0 à examiner.

### Questions ouvertes
- Aucune. Pour le journal des contrats : la borne `CALL_PARAMS_MAX_BYTES` porte sur les paramètres seuls ; les noms de
  capacité suivent `CAPABILITY_NAME_PATTERN`.

## Mission 2 — relance 5 (LIV-20260928-2015-N) — compte rendu — 2026-09-28T20:30Z

Base : `cdc59c5` fusionnée. Aucune migration nouvelle, aucune dépendance ; ni `main.ts` ni fichier d'un autre
responsable modifié.

### Fait
- **M2R4-N-1** : nom de capacité vérifié par une boucle sur `charCodeAt` capturé (plus d'expression régulière dans le
  code d'appel) ; `RegExp.prototype.exec` et `test` remplacés : nom hors motif refusé avant l'envoi (hôte réel et test
  unitaire) ; fiche corrigée (ADR-N6).
- **M2R4-N-2** : courtier : nom de contrôle sans NUL en tête (C0, DEL, C1, U+202E) et émojis : `malformed`, journal en
  ASCII imprimable (S3, S4) ; durée : mesure perdue à la reprise → `lost` (S8) ; code d'appel : bornes 49 152 / 49 153
  avec « é » et émojis (T3, T4), `pos.call('items.list')` sans paramètres (`{}` envoyé, T9), paramètres `() => 1` et
  cycliques (T12), erreur illisible (`erreur illisible`, fin rendue, T11), `exec`/`test` (T7) — dans l'hôte réel
  (`parametres.js`, `erreur-illisible.js`) ET dans le nouveau test unitaire.
- **M2R4-N-3** (fait) : `tests/unit/extensions-prelude.test.ts` exécute le code d'appel (`WORKER_PRELUDE`, désormais
  exporté) dans un contexte `vm` de Node qui joue le Worker, avec un courtier simulé : les mutations du code d'appel
  sont vues par `npm run verify`, même en root (sans le parcours non root). Ce test ne prouve rien sur l'isolation.

### Commandes et résultats
- `npm run verify` : **1216 tests réussis, 4 ignorés** (112 fichiers, 1 ignoré) ; **61 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : **2 réussis** (dont `parametres.js` complété et
  `erreur-illisible.js`).
- 0 dossier `pos-host-*` dans `/tmp` ; `check-overlaps --chantier N` : 0 bloquant, 0 à examiner.

## Bilan de la mission 2 (UC-38, lot X3 partie 1) — pour la clôture — 2026-09-28T20:30Z

### Fait (intégré sur l'assemblage, relances 1 à 5 ; complément de clôture sur la branche)
- **`data.write` = propositions de création** (D2-8) par `proposals.create` du noyau, source fixée par le courtier
  (`extension`) ; toute autre écriture refusée `write_refused`.
- **`files.choose`** : dialogue du système, lecture seule bornée (512 Kio, 3 choix, flux borné), refus des liens,
  fichiers spéciaux, `/proc`, `/sys`, `/dev`, fichiers de l'espace, des espaces connus et des réglages ; durée
  suspendue pendant le choix (calcul compté), limite propre du choix 120 s.
- **`network.hosts`** : hôtes HTTPS déclarés et accordés un à un, accès local accordé par origine et redemandé à tout
  élargissement (jugé sur la version en service) ; transport commun borné de M, adresse contrôlée à la connexion
  (classification unique `addresses.ts`) ; en-têtes sensibles retirés ; secrets masqués au journal ; 20 requêtes,
  corps 32 Kio, paramètres 48 Kio.
- **Plafond des accords** (R-29) par `scopeContains` de K ; plafond resserré : exécutions arrêtées.
- **Interface** : accord par permission (aucune portée ni hôte par défaut), « origine (local) » partout, mention du
  mode équipe (D2-9), avertissement réseau et IA dans la politique.
- **Modèles** : suffixes lus dans `templateExtensions()` de L ; contenu actif et parties illisibles porteuses de
  métadonnées bloquants.

### Vérifié
- Linux, hôte isolé réel en non root (`POS_E2E_SANDBOX_USER`) : proposition créée, écritures et réseau non conforme
  refusés, choix de 12 s réussi, calcul sans fin arrêté, bornes des paramètres, erreur illisible, processus détruits,
  aucune fuite (serveur témoin, fichiers témoins).
- Intégration (courtier, transport réel sur serveurs locaux, HTTPS à certificat de test), unitaires (classification,
  durée, code d'appel), e2e de l'interface (X3, 10 sur 10 répétés).
- Dans le Cloud en root (`--no-sandbox`) : échec explicite de chaque exécution, sans repli.

### Limites
- Le courtier ne peut pas vérifier l'usage des données envoyées au réseau (écrit dans la politique).
- Dialogue du système laissé ouvert après abandon ou arrêt ; occupation d'un emplacement jusqu'à ~10 s + 3 × 120 s.
- Espaces du poste : seuls ceux connus des réglages sont exclus du choix de fichier.
- Limite : aucun autre moyen d'atteindre le canal autrement que par `pos.call` n'a été
  trouvé après la correction de M2R5-N-1 (`Object.prototype.toJSON`, trouvé par la revue de la relance 5, corrigé par
  le complément de clôture `d59ce53`, revue M2R6) ; s'il en existait un, un message sans le jeton serait refusé par le
  courtier et tracé assaini, et au-delà de 64 Kio l'hôte arrêterait le processus de l'extension ; rien ne sortirait.
- Suspension du décompte dépendante de la mesure du calcul par Electron (sans elle : 10 s en temps écoulé).

### Hors lot
- **X4** et le reste de X3 : `ui.panel` (points d'extension de l'interface), `schedule`, application par politique
  (EC-47), accord propre au poste (EC-46).
- **Windows et macOS** : plateformes non activées (échec explicite) tant que leur recette n'est pas faite ; rien n'y
  est vérifié.

### Points ouverts
- Aucune demande au coordinateur en attente. M2R5-N-1 et M2R5-N-2 traités par le complément de clôture (revue M2R6) ;
  réserves M2R6-N-1 (rédaction, corrigée le 2026-09-28 à 23:05Z) et M2R6-N-2 (quatre essais de cas limites X10, X12,
  X15, X16, consignés pour la prochaine mission).

## Complément de clôture de la mission 2 (LIV-20260928-2140-N) — compte rendu — 2026-09-28T21:53Z

Base : `e70c6a8` fusionnée. Aucune migration nouvelle, aucune dépendance ; ni `main.ts` ni fichier d'un autre
responsable modifié.

### Fait
- **M2R5-N-1** : enveloppes `call`, `done` et `worker-ready` du code d'appel construites par concaténation, chaînes
  écrites par un encodeur à références capturées (`quote`) ; seuls le résultat et les paramètres du code passent par
  `JSON.stringify` ; résultat non sérialisable : fin rendue « Résultat non transmissible ». Essais : unitaire
  (`Object.prototype.toJSON` et `String.prototype.toJSON` définis : messages `worker-ready`, `call`, `done` seulement,
  nom exact ; texte d'erreur avec guillemet, barre oblique inverse, contrôle, U+2028, émoji : exact ; cycle) et hôte
  réel non root (`tojson.js` : exécution `completed`, un seul appel au nom exact au journal). Fiche corrigée (ADR-N6 et
  bilan : « aucun moyen trouvé » remplacé).
- **M2R5-N-2** : test d'équivalence boucle du code d'appel ≡ `CAPABILITY_NAME_PATTERN` sur les 65 536 unités de code
  (noms d'un caractère), les longueurs 0, 1, 64, 65 et des noms à caractère interdit en tête, au milieu ou en fin
  (« { », « - », « : », « ` », « / », non ASCII). Vérifié par mutation locale : « { » admis (U3), « - » au lieu de
  « _ » (U6), dernier caractère non vérifié (U8), premier caractère non vérifié (U9) → détectées ; enveloppe `done`
  re-sérialisée → détectée.

### Commandes et résultats
- `npm run verify` : **1228 tests réussis, 4 ignorés** (112 fichiers, 1 ignoré) ; **61 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : **2 réussis**.
- 0 dossier `pos-host-*` dans `/tmp` ; `check-overlaps --chantier N` : 0 bloquant, 0 à examiner.

### Questions ouvertes
- Aucune. Le bilan de la mission 2 (section précédente) reste valable ; la limite du canal y est corrigée.

### 2026-09-29 — coordination : section « Mission 3 » écrite (moment A), non lancée
- Mission 2 close le 2026-09-29 (décision du propriétaire R-32, périmètre de la mission seulement). Section « Mission 3 —
  prévue, non lancée » ajoutée par la coordination au moment A (P-6, P-7) avec les limites et suites conservées ; aucune
  action attendue avant la livraison du lancement.

## Mission 3 — compte rendu (points 1 à 3) (LIV-20260929-0830-N) — 2026-09-29T08:43Z

Base : `a68f84d` fusionnée. Aucune dépendance nouvelle ; ni `main.ts`, ni `src/preload/**`, ni fichier d'un autre
responsable modifié. **Migration nouvelle, additive** : `extensions.0004_schedule` (colonnes `schedule`,
`granted_by_id` d'`extension_grants`, `trigger` d'`extension_runs`, table `extension_schedule_state`) ; les migrations
0001 à 0003 sont intactes.

### UC couverts
- **UC-38**, lot X3 partie 2 : exécutions planifiées (`schedule`) ; ADR de `ui.panel`. Vérifié sous Linux ; Windows et
  macOS non activés (échec explicite, vérifié pour l'exécution planifiée dans le Cloud en root).

### Fait
- **Point 1 (M2R6-N-2)** : essais X10, X12, X15, X16 dans `tests/unit/extensions-prelude.test.ts` ; le double du Worker
  traite un message illisible comme l'hôte. Mutations locales V4, V9, V14, V15, V16 : **détectées**.
- **Point 2 (`ui.panel`)** : **ADR-N8 seulement** (interface décrite par des données, rendue par l'application ;
  vocabulaire fermé ; canal unique ; aucune API ; options B et C écartées) ; demande N-6 (revue de l'ADR, pré-câblage
  P3-7). Aucune implémentation ; la permission reste « prévue, pas encore disponible ».
- **Point 3 (`schedule`)** : ADR-N7 ; permission disponible ; accord avec intervalle borné ; planificateur ; compte de
  l'exécution planifiée (proposition, demande N-7) ; interface (champ d'intervalle, accord et activité) ; journal.

### Vérifié (plan de sécurité §4)
- Intégration (`tests/integration/extensions-schedule.test.ts`, 9 essais) : intervalle obligatoire et borné (14 et 10 081
  refusés, portée projet refusée, intervalle avec une autre permission refusé) ; rien avant l'échéance, une seule
  exécution après une longue absence (aucun rattrapage) ; hors accord : rien ; lecture non accordée refusée dans
  l'exécution planifiée ; révocation et désactivation pendant l'exécution : arrêtée, plus rien ensuite ; épuisement
  (500 appels) : arrêtée, la suivante a lieu ; exécution en cours : échéance reportée et tracée ; plafond resserré :
  reportée ; mise à jour sans identité commune : accord non reconduit ; mode équipe : compte différent reporté, compte
  privé de `extensions.run` refusé par le contrôle d'accès de K (tracé), compte qui a accordé exécuté ; planificateur
  réel (sans appel manuel).
- E2E `tests/e2e/extensions-schedule.spec.ts` : intervalle saisi et borné, accord affiché (compte, prochaine échéance).
- Hôte isolé réel en non root (`POS_E2E_SANDBOX_USER=tester`) : exécution planifiée à l'échéance, isolation vérifiée,
  lecture accordée (`items.list` accepté), `completed` ; en root (`--no-sandbox`) : `isolation_unavailable`, tracée
  comme planifiée.
- `npm run verify` : **1497 tests réussis, 4 ignorés** (125 fichiers, 1 ignoré) ; **62 e2e réussis, 1 ignoré**.
  `npm run licenses` : vert (aucune dépendance nouvelle). `check-overlaps --chantier N` : 0 bloquant, 0 à examiner.
  0 dossier `pos-host-*` restant.

### Limites
- Exécution déjà lancée non arrêtée d'office si le compte perd la permission (chaque appel reste contrôlé par K) : N-7.
- Constat en passant : en mode équipe, accorder une permission (`extensions.grant`) demande aussi au compte
  `methods.list` et `documents.listTemplates` (lecture du détail de l'extension) ; un refus remonte tel quel (règle de la
  contre-revue du moment A), sans rien accorder.

### En attente (non commencé)
- Point 4 (écritures autres que la création ; application par politique) : après P3-6 et l'adoption de la liste
  commune par M (D3-4).
- Point 5 (accord propre au poste) : après l'intégration de l'inscription d'un poste par K.

### Questions ouvertes
- N-6 (revue de l'ADR-N8, pré-câblage P3-7), N-7 (compte d'une exécution planifiée avec K ; inscriptions ; gel de
  `extensions.0004_schedule`) : `en attente d'une réponse`.

## Mission 3 — réponses N-6 et N-7 — compte rendu (LIV-20260929-0935-N) — 2026-09-29T09:33Z

Base : `2f919e8` fusionnée. Aucune dépendance ; ni `main.ts`, ni `src/preload/**`, ni fichier de l'hôte P3-7 ou d'un
autre responsable modifié. **Migration `extensions.0004_schedule` modifiée** (non figée, REP-N-7 (3)) : le déclencheur
admet `panel`.

### Fait
- **N-7 (4)** : `files.choose` refusé dans une exécution planifiée (code `trigger`, refus tracé, aucun dialogue) ;
  ADR-N7 complétée (règle du compte retenue ; limite de l'arrêt d'office écrite).
- **N-6** : ADR-N8 **corrigée** en reprenant **telles quelles** les corrections d'ADRN8-1 et ADRN8-2, et les réserves
  ADRN8-3 à 13 ; **puis implémentée** : schéma fermé (`src/core/extensions/panel.ts`) ; capacité `ui.render`
  (seulement `trigger: 'panel'`, 5 rendus, liens vérifiés, réponse unique) ; publication en mémoire à l'issue
  `completed` ; `extensions.panels` et `extensions.panelAction` ; retraits ; cadre et rendu dans l'interface
  (`ExtensionPanels.tsx`, déclaré dans `features/extensions/index.tsx` sur les emplacements P3-7) ; `ui.panel`
  disponible, portée espace ou projet.
- **ADRN8-10** : demande N-8 (précisions d'accès des deux méthodes pour K).
- **Point 4** : ADR-N9 (besoins précis pour P3-6 : forme des propositions de modification et de transition, objet
  changé, contrôles à l'acceptation, `proposals.create` étendu, affichage avant et après, articulation avec la liste
  commune des opérations sensibles). Aucune implémentation.

### Vérifié
- Tests T1 à T13, T15, T17 : `tests/integration/extensions-panel.test.ts` (11 essais, dont mode équipe) et
  `tests/unit/extensions-panel.test.ts` (schéma, T16 statique) ; T14 : hôte isolé réel en non root (description publiée
  par le processus vérifié, lien hors accord refusé par la réponse unique, texte HTML gardé comme texte) et en root
  (échec explicite, rien publié, issue affichée) ; e2e `tests/e2e/extensions-panel.spec.ts` (cadre dans l'accueil, rien
  avant « Afficher », échec explicite dans le Cloud).
- `files.choose` en exécution planifiée : `tests/integration/extensions-schedule.test.ts` (10 essais).
- `npm run verify` : **1528 tests réussis, 4 ignorés** (131 fichiers, 1 ignoré) ; **65 e2e réussis, 1 ignoré**.
  `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis. `check-overlaps --chantier N` : 0 bloquant.
  0 dossier `pos-host-*` restant.

### Limites
- Perte d'une permission de K sans changement d'accord : constatée à la lecture suivante du panneau (projet illisible :
  rien rendu) ; précisions d'accès des méthodes en attente (N-8 ; règle par défaut de K en attendant).
- Test « permission prévue non disponible » adapté : plus aucune permission du catalogue n'est « prévue ».

### En attente
- Point 4 : P3-6 (d'après l'ADR-N9) et adoption de la liste commune par M. Point 5 : inscription d'un poste par K.

### Questions ouvertes
- N-8 : `en attente d'une réponse`.

## Mission 3 — point 4 — compte rendu (LIV-20260929-1135-N) — 2026-09-29T11:53Z

Base : `1637dce` fusionnée. Aucune dépendance, aucune migration nouvelle ; ni `main.ts`, ni `src/preload/**`, ni fichier
du noyau ou d'un autre responsable modifié (contrat P3-6 utilisé tel quel).

### Fait
- Propositions de modification et de changement d'état par le courtier (ADR-N9) ; `rev` exposée ; portée « objet »
  permise pour `data.write` ; opération de service de l'exécution (source lisible) ; application par politique
  (`data.apply`) hors catégories sensibles, dans l'opération ; correspondance `sensitive.ts` avec test d'équivalence ;
  catalogue (« Proposer des écritures », « Appliquer sans confirmation ») ; message des écritures directes refusées.
- Interface : portée « objet » proposée pour `data.write` ; e2e X3 adapté (libellé, portée « objet » présente).

### Vérifié
- `tests/integration/extensions-writes.test.ts` (9 essais) : proposition de modification et de transition en attente,
  source lisible, acceptée par une personne ; hors accord, autre projet, autre type, objet absent : réponse unique, aucun
  appel au noyau ; valeurs attendues fournies par le code refusées ; suppression et `proposals.accept` refusés ;
  révision périmée, transition inexistante, rien de changé : refusés ; politique : appliquée dans sa portée (mode
  `policy`, référence), en attente hors portée, transition vers un état terminé et transition à commentaire exigé
  laissées en attente, `data.apply` retiré ou `data.write` absent : rien appliqué ; révocation pendant l'exécution :
  arrêtée, appel suivant refusé ; épuisement : arrêtée ; désactivation : aucune exécution ; correspondance ⊆ liste
  commune, minimum de RC-04 confirmé.
- `tests/integration/extensions-x3.test.ts` adapté (message des écritures refusées, source lisible, portée « objet »).
- `npm run verify` : **1679 tests réussis, 7 ignorés** (142 fichiers, 1 ignoré) ; **68 e2e réussis, 1 ignoré**.
  `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis. `check-overlaps --chantier N` : 0 bloquant.

### Limites
- Précision d'accès de K pour les propositions de modification et de transition (P36-1) et pour les panneaux (N-8) :
  en attente ; règle par défaut.
- Aucun essai propre à `update`/`transition` dans l'hôte isolé réel.

### En attente
- Point 5 (accord propre au poste) : après l'inscription d'un poste par K.

### Questions ouvertes
- N-8 : `en attente d'une réponse`.

## Mission 3 — relance 1 (LIV-20260929-1305-N) — compte rendu — 2026-09-29T13:15Z

Base : `d1f6784` fusionnée. Aucune dépendance ; aucune migration nouvelle (`extensions.0004_schedule` inchangée, non
figée, à figer à l'intégration) ; ni `main.ts`, ni `src/preload/**`, ni fichier d'un autre responsable modifié.

### UC couverts
- UC-38 (lot X3 partie 2) : écritures autres que la création (ADR-N9 corrigée), planification (ADR-N7), panneaux (ADR-N8).

### Fait
- **M3-N-1 (bloquant)** : `pendingReason` réduit à la liste fermée `confirmation_required` | `not_read` | `refused`
  (`EXTENSION_PENDING_REASONS`, `sensitive.ts`) ; texte exact au seul journal des appels (« Accepté, application
  refusée : <code> : <texte> », « Accepté, en attente : … », « Accepté, appliqué par politique. »). ADR-N9 corrigée.
- **M3-N-2** : toute erreur d'`applyByPolicy` rattrapée (plus seulement `CONFLICT`/`FORBIDDEN`/`VALIDATION`) : proposition
  en attente, `refused`, appel tracé.
- **M3-N-3** : application par politique d'une modification ou d'un changement d'état seulement si `baseRev` est une
  révision remise pendant l'exécution (`items.get`, `items.list`, enregistrée après la trace de l'appel) ; sinon
  `not_read`. Commentaire de `sensitive.ts` et ADR-N9 corrigés ; limite écrite (relire puis écrire = écrasement décidé
  par l'extension) ; variante plus stricte (accord `data.read` en vigueur) laissée au propriétaire.
- **M3-N-5** : lancement planifié porté par l'appel (`AsyncLocalStorage` autour de l'appel `extensions.run` de
  `scheduleTick`) ; `scheduledPending` retiré ; échéance non lancée (aucune exécution créée) toujours tracée.
- **M3-N-6** : `trigger` de `extensions.run_completed`/`run_failed` lu dans la colonne de l'exécution (`panel` compris).
- **M3-N-7** : `ui.render` refuse un lien vers un objet supprimé comme un objet absent (même réponse) ; description
  écartée à la lecture : l'écart est affiché au panneau (`lastIssue`).
- **M3-N-8** : valeur des options d'un choix = rang ; test statique étendu (`title`, `placeholder`, `alt`, `value`,
  `label`) en liste d'autorisation des expressions connues ; rendu React réel (serveur) vérifiant les attributs.
  `PanelFrame` exporté pour ce test.
- **M3-N-11 / EC-53 (proposition, choix réversible)** : champ de manifeste additif `relaysAiOutput: true` ; `data.apply`
  jamais accordé à une telle extension (et jamais appliqué par le courtier) ; avertissements `ai_output_apply` et
  `apply_network` à l'inspection ; bandeau dans la fenêtre d'accord de `data.apply` quand l'extension demande le réseau
  (texte dans l'ADR-N9). Contrat : `ExtensionManifest.relaysAiOutput?: true` (ajout).

### Fichiers
- `src/backend/modules/extensions/broker.ts`, `service.ts` ; `src/core/extensions/sensitive.ts`, `manifest.ts`,
  `permissions.ts` ; `src/core/contracts/api/extensions.ts` ; `src/renderer/features/extensions/ExtensionPanels.tsx`,
  `CodePanel.tsx` ; `tests/integration/extensions-writes.test.ts`, `extensions-schedule.test.ts`,
  `extensions-panel.test.ts` ; `tests/unit/extensions-panel.test.ts` ; cette fiche.

### Vérifié
- `extensions-writes.test.ts` (15 essais, +6) : motifs fermés et textes au journal (état terminé, commentaire exigé) ;
  règle bloquante `echeance_apres_debut` → `TRANSITION_BLOCKED` rattrapé, proposition en attente, journal « Accepté,
  application refusée : TRANSITION_BLOCKED : … » (donnée non conforme posée en base : l'API refuse de l'enregistrer) ;
  révision non lue, révision produite par sa propre application : `not_read`, rien écrasé ; relue : appliquée ; **mode
  équipe avec le module `access` réel** : refus de K → réponse `{ status: 'pending', pendingReason: 'refused' }` exacte,
  texte de K au seul journal ; **E11** (mise à jour de même clé vers une version sans `data.apply`) et **E7** (plafond sans
  `data.apply`) : en attente ; EC-53 : avertissements, accord refusé, valeur non booléenne refusée.
- `extensions-schedule.test.ts` (+1) : course avec une exécution manuelle → enregistrée `manual`, report tracé
  (« déjà en cours ») ; événements `manual` puis `schedule`. **Ce test échoue sur l'ancien code** (reçu `schedule`).
- `extensions-panel.test.ts` (+1, et événement `trigger: 'panel'`) ; `tests/unit/extensions-panel.test.ts` (+1).
- `npm run verify` : **1762 tests réussis, 7 ignorés** (150 fichiers, 1 ignoré) ; **70 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` : 2 réussis.
- `check-overlaps --chantier N` : 0 bloquant (verdict « vérification incomplète » : signes seulement, comme toujours).
  Aucun dossier `/tmp/pos-host-*` restant.

### Limites
- La liste de choix d'un panneau n'est pas exercée dans l'application assemblée (dans le Cloud, root, aucune description
  n'est publiée) : vérifiée par le rendu React serveur et le test statique.
- EC-53 repose sur la déclaration de l'éditeur ; `sourceKind` des propositions reste `extension`.
- Aucun essai propre à `update`/`transition` dans l'hôte isolé réel (logique du courtier indépendante de l'hôte).

### Questions ouvertes
- EC-53 : règle plus stricte éventuelle (propriétaire). M3-N-3 : exiger aussi `data.read` en vigueur (propriétaire).
- N-8 : `en attente d'une réponse`. Point 5 : après l'inscription d'un poste par K.

## Mission 3 — relance 2 (LIV-20260929-1615-N) — compte rendu — 2026-09-29T16:22Z

Base : `09e08ea` fusionnée (mission 3 intégrée, `extensions.0004_schedule` figée par la coordination). Aucune dépendance,
aucune migration ; ni `main.ts`, ni `src/preload/**`, ni fichier d'un autre responsable modifié.

### Fait
- **LN3-1 (réserve)** : pour `update` et `transition`, `itemId:baseRev` doit avoir été remis à l'extension pendant
  l'exécution **avant** tout appel au noyau ; sinon réponse unique `unavailable`, rien de créé. `not_read` reste en
  défense en profondeur. Description de « Proposer des écritures » complétée ; limite écrite dans l'ADR-N9.
- **LN3-2** : à l'installation d'une version qui déclare `relaysAiOutput` (version mise en service), accords `data.apply`
  en vigueur retirés avec motif tracé, même signée par la même clé ; exécutions en cours arrêtées ; l'inspection
  l'annonce (`ai_output_apply_revoked`, `granted: false`).
- **LN3-3** : essais L3a, L3d, L3b, L3e, L4c, L6a repris ; défense du courtier pour une extension qui relaie une IA
  exercée (accord posé en base) ; e2e du bandeau `tests/e2e/extensions-apply.spec.ts` (nouveau).
- **LN3-4** : phrase de l'ADR-N9 sur la répartition `refused` / `confirmation_required`.

### Fichiers
- `src/backend/modules/extensions/broker.ts`, `service.ts` ; `src/core/extensions/permissions.ts` ;
  `tests/integration/extensions-writes.test.ts` (19 essais, +4 et 4 adaptés à LN3-1), `extensions-schedule.test.ts`
  (12, +1) ; `tests/e2e/extensions-apply.spec.ts` (nouveau) ; cette fiche.

### Vérifié
- L3a/L3d : sans lecture, 5 révisions, 3 valeurs et 2 états devinés donnent la même réponse que l'objet absent ; 10
  appels tracés « révision de base non remise », aucun texte du noyau au journal, aucune proposition.
- L3b/L3e : révision lue lors d'une exécution précédente, révision d'un autre objet, objet retenu par la portée de
  lecture : non servies ; objet listé : proposition créée.
- L4c : exécution planifiée créée puis `isolation_unavailable` : tracée par elle-même (`run_failed`, `schedule`), aucun
  report. L6a : accord `data.apply` retiré, motif tracé, rien appliqué.
- `npm run verify` : sortie 0 ; **1813 tests réussis, 7 ignorés** (153 fichiers, 1 ignoré) ; **72 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis (l'utilisateur `tester` existe sur ce poste).
- `check-overlaps --chantier N` : 0 bloquant. Aucun dossier `/tmp/pos-host-*` restant.

### Limites
- Une révision périmée (lue puis changée par une personne) apprend à l'extension que l'objet a changé depuis sa lecture.
- EC-53 repose sur la déclaration de l'éditeur ; règle plus stricte : décision possible du propriétaire.

### En attente
- Point 5 : après l'inscription d'un poste par K. N-8 : précisions codées par K.

## Mission 3 — relance 3 (LIV-20260929-2345-N) — compte rendu — 2026-09-29T23:55Z

Base : `95d065a` fusionnée. Aucune dépendance, aucune migration ; ni `main.ts`, ni `src/preload/**`, ni fichier d'un
autre responsable modifié.

### UC couverts
- UC-38 : décision R-36 (avertissement au moment des écritures, EC-53) ; recette Windows (message d'échec explicite).

### Fait
- **Recette Windows (priorité)** : raisons Windows, macOS et plateforme inconnue de `PLATFORM_ACTIVATION`
  (`src/main/extension-host/probe.ts`) complétées par « le code de l'extension n'est pas exécuté, aucun repli » ; le
  message « Exécution impossible : <raison> » satisfait donc `extensions-code.spec.ts` (l. 82) et
  `expectExplicitFailure` sur toutes les plateformes. Test unitaire de la raison par plateforme.
- **R-36** : `ExtensionRunRecord.appliedWrites` (contrat, ajout ; `ExtensionAppliedWrites`) lu dans les propositions
  appliquées par politique dans l'opération de l'exécution ; bandeau « Écritures appliquées sans confirmation »
  (`AppliedWrites.tsx`, nouveau) après « Exécuter » et au panneau après une action : nombre, objets (référence et titre
  lus sous le compte), « Voir l'historique du projet », rappel réseau si `network.hosts` était accordé ; marque dans
  l'activité (planifiées comprises) ; résumé et champ `appliedWrites` de `extensions.run_completed`. Rien n'est bloqué ;
  rien d'affiché si rien n'est appliqué.
- **LN4-1** : essais V3a (reconduction explicite, `grantsKept`) et V3c (exécution en cours arrêtée) repris.
- **LN4-2** : case « Reconduire « data.apply » » désactivée et annotée « sera retiré (sortie d'IA relayée) ».
- **LN4-3** : commentaires de `broker.ts` et `sensitive.ts` alignés sur LN3-1. **LN4-4** : limite de la création écrite
  dans l'ADR-N9. **LN4-5** : essai d'épuisement qui lit d'abord (propositions réellement créées, > 400 et ≤ 500) ; test
  de la description de `data.write`.

### Fichiers
- `src/main/extension-host/probe.ts` ; `src/backend/modules/extensions/broker.ts`, `service.ts` ;
  `src/core/contracts/api/extensions.ts` ; `src/core/extensions/sensitive.ts` ;
  `src/renderer/features/extensions/AppliedWrites.tsx` (nouveau), `CodePanel.tsx`, `ExtensionPanels.tsx`,
  `InstallDialog.tsx` ; `tests/integration/extensions-writes.test.ts` (24, +5) ; `tests/unit/extensions-code.test.ts`
  (+2), `extensions-panel.test.ts` (+1) ; `tests/e2e/extensions-apply.spec.ts` (+1), `extensions-applied.spec.ts`
  (nouveau) ; cette fiche.

### Vérifié
- Intégration : compte rendu affiché (2 écritures, objets, événement), absent (`null`, résumé sans mention) après une
  exécution qui ne fait que proposer, rappel réseau (origine accordée), exécution de panneau ; V3a, V3c.
- Rendu React réel : bandeau affiché, rappel réseau seulement avec accès au réseau, rien pour `null` ou 0.
- E2e `extensions-applied.spec.ts` : espace préparé par le backend réel avec le double de test de l'hôte (l'application
  assemblée, lancée en root avec `--no-sandbox`, n'exécute aucun code), puis ouvert dans l'application : activité avec
  « 1 appliquée(s) sans confirmation — accès au réseau » sur l'exécution qui a appliqué, rien sur l'autre ; objet
  modifié visible. E2e LN4-2 : case désactivée et annotée.
- `npm run verify` : sortie 0 ; **1848 tests réussis, 7 ignorés** (155 fichiers, 1 ignoré) ; **74 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis (`id tester` : uid 1001 sur ce poste).
- `check-overlaps --chantier N` : 0 bloquant. Aucun dossier `/tmp/pos-host-*` restant.

### Limites
- Le bandeau affiché juste après « Exécuter » n'est pas exercé dans l'application assemblée (aucune exécution réelle en
  root) : vérifié par le rendu React et par l'activité en e2e.
- Correctif Windows vérifié par lecture et test unitaire ; non rejoué sous Windows (recette X4).
- `networkOrigins` : accords réseau en vigueur pendant l'exécution, pas les requêtes réellement faites.

### En attente
- Point 5 : après l'inscription d'un poste par K. EC-53 : se ferme à l'intégration (R-36).

## Mission 3 — relance 4 (LIV-20260930-1040-N) — compte rendu — 2026-09-30T10:54Z

Base : `561a63e` fusionnée. Aucune dépendance, aucune migration ; ni `main.ts`, ni `src/preload/**`, ni fichier d'un
autre responsable modifié.

### Fait
- **LN5-1 (réserve)** : le compte rendu complet (nombre, objets avec référence et titre lus sous le compte, rappel avec
  les origines, « Voir l'historique du projet ») est rendu dans la ligne de l'activité de toute exécution qui a appliqué,
  planifiée comprise, avec sa date ; rien pour une exécution qui n'a rien appliqué.
- **LN5-2** : essais E2 (exécution planifiée), E4 (fenêtre des accords réseau), E5 (même objet deux fois), E8 (rendu avec
  `NavigationContext`) repris ; `CodePanel` et `PanelFrame` rendus dans une fenêtre Electron par un harnais d'interface
  (`tests/fixtures/extensions/ui-harness/entry.jsx`, construit par esbuild ; pont simulé, `NavigationContext` réel) :
  bandeau présent après « Exécuter » et « Afficher » quand l'exécution a appliqué, absent sinon ; liens vérifiés.
- **LN5-3** : genres réunis par objet (`kinds`, ajout au contrat `ExtensionAppliedWrites.items` ; « modifié, état changé »).

### Fichiers
- `src/backend/modules/extensions/service.ts` ; `src/core/contracts/api/extensions.ts` ;
  `src/renderer/features/extensions/AppliedWrites.tsx`, `CodePanel.tsx` ;
  `tests/integration/extensions-writes.test.ts` (27, +3) ; `tests/unit/extensions-panel.test.ts` (+1) ;
  `tests/e2e/extensions-applied.spec.ts` (3, +2 et 1 étendu) ; `tests/fixtures/extensions/ui-harness/entry.jsx`
  (nouveau) ; cette fiche.

### Vérifié
- E2e `extensions-applied.spec.ts` : dans l'application assemblée, la ligne de l'exécution qui a appliqué affiche l'objet
  (« Action reformulée par l'extension », « (modifié) »), le rappel avec l'origine, et « Voir l'historique du projet »
  ouvre le projet où figure la modification ; aucune pour l'autre exécution. Harnais : 2 bandeaux (exécution et panneau)
  avec « 3 écritures », « (modifié, état changé) », rappel, un lien par projet ; navigation vers l'historique et l'objet ;
  aucun bandeau sans application. Retirer l'un ou l'autre bandeau (NR2, NR3) fait échouer l'essai (vérifié, puis
  restauré).
- `npm run verify` : sortie 0 ; **1873 tests réussis, 7 ignorés** (155 fichiers, 1 ignoré) ; **76 e2e réussis, 1 ignoré**.
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis. `check-overlaps --chantier N` : 0 bloquant.
  Aucun dossier `/tmp/pos-host-*` ni `/tmp/pos-ui-harness-*` restant.

### Limites
- Le harnais d'interface est en JavaScript (JSX) : la configuration Node du typage des tests n'a pas le DOM ; il est
  construit par esbuild à chaque essai.
- Le compte rendu est recalculé à chaque lecture de l'activité (une requête par exécution, LN5-5).

### En attente
- Point 5 : après l'inscription d'un poste par K. EC-53 : se ferme à l'intégration.

## Mission 4 (LIV-20260930-1520-N) — compte rendu — 2026-09-30T15:46Z

Base : `7644a5a` fusionnée. Aucune dépendance ; migration `extensions.0005_station_grants` (non figée) ; ni `main.ts`, ni
`src/preload/**`, ni fichier d'un autre responsable modifié. Poussées : `02b5373`/`8673f61` (étapes 1, 2), `26ca554`
(étape 3), puis l'étape 4.

### Fait
1. **LN6-2 à LN6-5** : exécution planifiée préparée dans l'e2e (`runScheduledTick`) : « (planifiée) », « par l'exécution
   du », objet, lien vers l'onglet « Historique » (`aria-selected`) ; objets listés bornés à 20 (« et N autres objets »),
   nombre entier ; conteneur non vivant (`role="group"`) dans l'activité, `role="status"` après « Exécuter » ; en-tête
   d'e2e à jour ; type exporté `ExtensionAppliedWriteKind` nommé ici (LN6-1).
2. **EC-46** : accords propres au poste (ADR-N10), avec un point de synchronisation réel.
3. **X4 sous Linux** : plan §4 exécuté, chaque ligne consignée (section « X4 sous Linux ») ; deux essais ajoutés
   (redirection non suivie, désactivation sans écriture partielle).
4. **Pack apporté par une extension** (ADR-N11).

### Vérifié
- `npm run verify` avant chaque poussée : sortie 0 ; dernier passage : **1894 tests réussis, 7 ignorés** (158 fichiers, 1
  ignoré) ; **76 e2e réussis, 1 ignoré**. `check-overlaps --chantier N` : 0 bloquant.
- `extensions-station.test.ts` (3), `extensions-packs.test.ts` (3), e2e `extensions-applied.spec.ts` (planifiée).
- `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis (uid 1001, bac à sable actif).

### Limites
- X4 : essai d'évasion par du code natif non faisable ; revue indépendante d'ensemble à faire par un agent distinct ;
  Windows et macOS : recette.
- EC-46 : accord de l'espace à redonner sur un poste inscrit ; accords non déclarés `stationTables` (déclencheur de la
  migration figée) ; choix réversibles.
- Pack : provenance `via` de G à brancher à son intégration ; pas de retrait d'un pack par l'extension.

### Suite de la mission 4 (LIV-20260930-1845-N) — 2026-09-30T18:54Z
- **Fait** : provenance `via` du contrat de G branchée (`fed0721`) ; relecture interne X4 (sous-agent lancé par le chantier, non indépendante ; MC11-N-1) ; RX-1, RX-3 à
  RX-7 corrigés avec essais ; RX-2 écrit comme limite.
- **Vérifié** : `npm run verify` sortie 0 (1899 tests réussis, 7 ignorés ; 76 e2e réussis, 1 ignoré) ; parcours non root
  `extensions-host.spec.ts` : 2 réussis.
- **Reste** : RX-2 (plafond de mémoire dans le moteur) ; tests communs du pack après l'intégration de G ; Windows et
  macOS (recette).

### Suites de la revue du moment C de `4b82ae2` (LIV-20260930-1940-N) — 2026-09-30T19:12Z
- **MC10-N-1** : fait après la fusion de `6a5e0db` (contrat de G intégré) : appel typé `packs.import({ path, checksum,
  via })`, sans détection ni contournement du typage ; provenance vérifiée dans `extensions-packs.test.ts`.
- **LIV-20260930-2000-N** : `6a5e0db` fusionnée ; mes essais créent toute application par `env.makeApp`
  (`extensions-station.test.ts`, `extensions.test.ts`).
- **MC10-N-2** : fait (migration `extensions.0006_station_data`, colonne `extension_runs.node`) ; essai.
- **MC10-N-3** : fait, essais (a) `data.apply` d'un autre poste → aucune application ici, (b) planification d'un autre
  poste → rien lancé, (c) panneau d'un autre poste → rien affiché, (d) erreur de `sync.node` → aucun accord, aucun
  accord donné (jamais le mode individuel) — `extensions-station.test.ts` (7 essais).
- **MC10-N-4** : fait (`stationTables`, déclencheur retiré par `0006`) ; essai avec un point réel : aucun accord au point
  ni sur le poste qui rejoint.
- **MC10-N-5 (limite écrite)** : la fiche d'une extension qui apporte un pack lit ce pack (`packs.get`) sous le compte :
  en mode équipe, un compte sans droit de lecture des packs ne peut pas ouvrir cette fiche (refus du contrôle d'accès
  de K). Non assoupli : afficher « présent » sans ce droit révélerait la bibliothèque des packs.
- **MC10-N-6 (note)** : le parcours non root et la relecture X4 de `37c2eeb` sont faits sur ce poste (utilisateur
  `tester`, uid 1001) ; le relecteur de la coordination n'a pas pu les rejouer (utilisateur absent de son poste).
- Migration `extensions.0005_station_grants` inchangée depuis `4b82ae2` (figée par la coordination) ; `0006`
  nouvelle, non figée.

### Suites de la revue MC11 (LIV-20260930-2130-N) — résultats à 2026-09-30T21:49Z (heures réelles, `date -u`)
- **MC11-N-1** : fiche et `docs/conception/EXTENSIONS_CODE.md` : **X4 attend la revue indépendante** commandée par la
  coordination ; la relecture du sous-agent est dite « interne, lancée par le chantier, non indépendante » ; « Évasion »
  revient à « en attente de la revue indépendante d'ensemble » ; rapport brut versé :
  l’annexe « Relecture interne X4 — rapport brut » (fin de fiche). Corrections RX-1, RX-3 à RX-7 gardées.
- **MC11-N-4** : essais E-N2 (planification présente à l'état initial du point : point et poste qui rejoint sans
  accord ni état de planification), E-N3 (inspection : accord d'un autre poste ni « accordé » ni dans les accords
  existants ; la mutation correspondante fait échouer l'essai), E-N4 (nœud de l'exécution enregistré sur un poste
  inscrit) — `extensions-station.test.ts` (9 essais).
- **MC11-N-3** : limite écrite (ADR-N10 et `index.ts`) : la trace des accords reste dans l'historique commun.
- **MC11-N-2** : heures prises à la fin des commandes (`date -u`) à partir de ce compte rendu.
- **Vérifié** : `npm run verify` fini à **21:48:31Z**, sortie 0 : **2122 tests réussis, 29 ignorés** (191 fichiers, 1
  ignoré) ; **89 e2e réussis, 1 ignoré**. `check-overlaps --chantier N` à **21:48:34Z** : 0 bloquant (1 point « à
  examiner » : UC-38 partagé par N, Q, S au registre — coordination). Parcours non root `extensions-host.spec.ts` fini à
  **21:49:21Z** : 2 réussis. Aucun dossier `/tmp/pos-host-*` restant.
- **Reste** : revue indépendante de X4 (coordination) ; RX-2 ; recette Windows et macOS.

### Suites de la revue indépendante de X4 (LIV-20260930-2200-N) — 2026-09-30

- **X4-1** : **non fait dans cette session** ; X4 reste **non fait** tant qu'il manque (à reprendre, et à la recette
  Windows).
- **X4-2** : pic remesuré sur l'hôte réel en bac à sable (uid 1001, 21:53Z) : 326 et 362 Mio mesurés au sondage pour
  256 Mio, arrêt à 253 et 256 ms ; la valeur mesurée figure dans le message d'arrêt ; limite écrite (ligne « Épuisement »).
- **X4-3** : requêtes du processus isolé coupées par la session de l'hôte remises avec l'issue (`blockedRequests`) et
  tracées au journal de l'exécution (`isolation`, code `isolation_blocked`) ; essai.
- **X4-4** : débit par fenêtre glissante (`src/main/extension-host/rate.ts`) ; essai à la frontière (60 messages en
  20 ms : 50 admis) — `tests/unit/extensions-rate.test.ts`.
- **X4-11** : fiche alignée (« X4 non fait », ligne « Droits du processus hôte » non faite) ; `EXTENSIONS_CODE.md` rendu
  à l'état de l'assemblage (hors attribution, signalé bloquant par `check-overlaps`) et texte demandé à la coordination
  (N-9) ; rapport de la relecture interne versé en annexe de la fiche (le fichier `docs/chantiers/N-relecture-X4-…` est
  retiré). Choix réversible, à revoir.
- **Vérifié** : `npm run verify` fini à 22:09:03Z, sortie 0 (2125 tests réussis, 29 ignorés ; 89 e2e réussis,
  1 ignoré) ; parcours non root (2 réussis, 21:53Z) ; `check-overlaps --chantier N` à 22:09:15Z : 2 « hors
  attribution » (`EXTENSIONS_CODE.md`, `N-relecture-X4-…`) issus du commit `d01e886` puis retirés par `d6f24ee` :
  `git diff origin/claude/cool-curie-c6snmd...origin/claude/chantier-n-extensions-code` sur ces deux chemins est vide ;
  1 point « à examiner » (UC-38 partagé, coordination).

### Suites de la revue MC12 (LIV-20260930-2345-N) — résultats à 2026-09-30T23:42Z

- **X4-1** : **non fait dans cette session** ; X4 reste non fait.
- **MC12-N-1** : E-N3 complété d'un cas sans reconfirmation (même paquet) : l'accord de ce poste est dit accordé,
  celui d'un autre poste ne l'est pas ; la mutation NM1 fait échouer l'essai (contre-épreuve faite puis restaurée).
- **MC12-N-2** : dans le parcours non root (hôte réel, bac à sable actif), le harnais émet pendant une exécution une
  requête au nom de la fenêtre isolée : coupée par la session, comptée par `host.ts`, remise avec l'issue, tracée
  (`isolation_blocked`) au journal de l'exécution, rien reçu par le témoin ; la mutation NM8 fait échouer le parcours
  (contre-épreuve faite puis restaurée). Constat : aucune requête du **code** d'une extension n'atteint la session (API
  retirées, politique de contenu : une police `FontFace` ajoutée au scénario `reseau` est refusée avant la session).
- **MC12-N-3** : tableau X4 sans contradiction (« Aucune API ambiante » : ce qui est tracé et ce qui ne l'est pas ;
  « Droits du processus hôte » : X4-1 à faire par N ; « Évasion » : revue indépendante faite, réserves X4-1 à X4-3).
- **X4-2** : valeur au sondage d'arrêt écrite comme **minorant du pic**.
- **Vérifié** : `npm run verify` fini à 23:41:22Z, sortie 0 (2157 tests réussis, 29 ignorés ; 89 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (23:42:07Z) ; `check-overlaps --chantier N`
  (23:42:10Z) : 0 bloquant, 1 point « à examiner » (UC-38 partagé, coordination) ; aucun dossier `/tmp/pos-host-*`.

### Suites de la revue MC13 (LIV-20261001-0045-N) — 2026-10-01

- **X4-1** : **non fait dans cette session** ; X4 reste non fait.
- **MC13-N-2** : rédaction de la ligne 6 de `EXTENSIONS_CODE.md` proposée à la coordination (N-10).
- **X4-3** : critère « tentative tracée » gardé (choix de la coordination) ; état de la fiche inchangé (ce qui est tracé
  et ce qui ne l'est pas est écrit dans la ligne « Aucune API ambiante »).
- **MC13-N-1** (information) : le parcours non root reste lancé à part (`POS_E2E_SANDBOX_USER=tester`) à chaque poussée
  de N, résultat consigné ci-dessous.
- **Vérifié** : `npm run verify` fini à 00:28:07Z, sortie 0 (2176 tests réussis, 29 ignorés ; 89 e2e réussis,
  1 ignoré) ; parcours non root 2 réussis (00:28:52Z) ; `check-overlaps --chantier N` (00:28:54Z) : 0 bloquant,
  1 « à examiner » (UC-38 partagé, coordination) ; aucun dossier `/tmp/pos-host-*`.

### Suites de la revue MC14 (LIV-20261001-0125-N) — 2026-10-01

- **X4-1** : **non fait dans cette session** ; obstacle écrit en demande à la coordination (N-11, R-42) : essai à
  confier à un autre intervenant ou à un poste de recette. X4 reste non fait.
- **MC14-N-2** : titre de la section X4 : « … exécuté sous Linux, sauf l'essai X4-1 ».
- **N-9, N-10** : « répondue » (état de X4 réécrit en tête de `EXTENSIONS_CODE.md` par la coordination, `cde9ca3`).
- **Vérifié** : `npm run verify` fini à 01:36:53Z, sortie 0 (2190 tests réussis, 29 ignorés ; 90 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (01:37:41Z) ; `check-overlaps --chantier N`
  (01:37:43Z) : 0 bloquant, 1 « à examiner » (UC-38 partagé, coordination) ; verdict « vérification incomplète » :
  branches A à F, H et CTRL sans base commune avec l'assemblage dans ce clone (historique partiel) ; aucun dossier
  `/tmp/pos-host-*`.

### Suites de la revue MC15 (LIV-20261001-0230-N) — 2026-10-01

- **N-11** : « répondue » (X4-1 confié par la coordination à un essai indépendant ; non exécuté ; suite décidée par le
  propriétaire). X4 reste **non fait**. N : aucune action sur X4-1.
- **Vérifié** : `npm run verify` fini à 07:38:34Z, sortie 0 (2202 tests réussis, 29 ignorés ; 91 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (07:39:21Z) ; `check-overlaps --chantier N`
  (07:39:29Z) : 0 bloquant, 1 « à examiner » (UC-38 partagé, coordination) ; « vérification incomplète » due au clone
  partiel de cette session (MC15 : 0 bloquant sur clone complet) ; aucun dossier `/tmp/pos-host-*`.

### Suites de R-43 (LIV-20261001-0745-N) — 2026-10-01

- **R-43** : notée sous N-11 comme la décision qui tient X4-1 ouvert jusqu'à un poste Linux de recette ; aucune
  tentative en Cloud ; sources de l'essai ni compilées ni lancées ; Windows et macOS : échec explicite inchangé.
- **MC11-N-3** : question écrite en demande N-12 (choix réversible : trace gardée, limite écrite) ; la limite est
  désormais gardée par un test (`extensions-station.test.ts` : 2 traces au point et sur le poste qui rejoint, aucun
  accord, exécution refusée).
- **MC11-N-4** : déjà fait (E-N2, E-N3, E-N4 dans `extensions-station.test.ts`, toujours présents).
- **Vérifié** : `npm run verify` fini à 08:02:00Z, sortie 0 (2202 tests réussis, 29 ignorés ; 91 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (08:02:49Z) ; `check-overlaps --chantier N`
  (08:02:51Z) : 0 bloquant, 1 « à examiner » (UC-38 partagé, coordination) ; « vérification incomplète » due au clone
  partiel de cette session ; aucun dossier `/tmp/pos-host-*`.

### Suites de LIV-20261001-0910-N — 2026-10-01

- **N-12** : « répondue » (option (a) de la coordination).
- **EC-46 proposé à la fermeture** (côté N) : accords et état des planifications propres au poste (`stationTables`,
  jamais copiés au point ni au poste qui rejoint) ; nœud de l'accord et de l'exécution enregistré ; accord d'un autre
  poste ou de l'espace inerte sur un poste inscrit ; coffre illisible : aucun accord, aucun repli ; gardé par
  `extensions-station.test.ts` (9 essais : E-N2, E-N3, E-N4, MC10-N-2, MC12-N-1…). **Limite écrite** : la trace des
  accords (`extensions.permission_granted` et `permission_revoked`) reste dans l'historique commun (N-12, option (a)),
  sans ouvrir aucun droit ; exécutions antérieures à `0006` sans nœud (MC11-N-3). Décision de fermeture : coordination.
- **MC11-N-4** : déjà fait (E-N2, E-N3, E-N4 présents dans `extensions-station.test.ts`, 9 sur 9 vérifiés par la
  coordination) ; rien de plus à faire. Aucune revue MC16 de N publiée (aucun constat nouveau à traiter).
- **X4-1** : R-43 inchangée ; rien en Cloud.
- **Vérifié** : `npm run verify` fini à 10:08:13Z, sortie 0 (2227 tests réussis, 29 ignorés ; 91 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (10:08:58Z) ; `check-overlaps --chantier N`
  (10:09:06Z) : 0 bloquant, 1 « à examiner » (UC-38 partagé, coordination) ; « vérification incomplète » due au clone
  partiel de cette session ; aucun dossier `/tmp/pos-host-*`.

### Suites de LIV-20261001-1200-N — 2026-10-01

- **EC-46** : fermé par la coordination avec sa limite écrite (N-12 ; exécutions antérieures à `extensions.0006` sans
  nœud). MC11-N-4 noté fait.
- **MC17-S-2** : `tests/e2e/extensions-applied.spec.ts` fait défiler jusqu'au compte rendu de l'exécution manuelle qui a
  appliqué, vérifie qu'il est **entièrement** dans la fenêtre (`toBeInViewport({ ratio: 1 })`), puis prend la capture
  `extensions-applied-01-activite` : compte rendu, objet modifié, lien « Voir l'historique du projet » et rappel réseau
  visibles (capture relue). Le compte rendu de la planifiée n'est visible qu'en partie (au-dessus). S refait l'image du
  guide.
- **X4-1** : R-43 inchangée.
- **Vérifié** : `npm run verify` fini à 12:00:09Z, sortie 0 (2268 tests réussis, 30 ignorés ; 93 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (12:00:54Z) ; `check-overlaps --chantier N`
  (12:00:58Z) : 0 bloquant, 1 « à examiner » (UC-38 partagé, coordination) ; « vérification incomplète » due au clone
  partiel de cette session ; aucun dossier `/tmp/pos-host-*`.

### Suites de la revue MC18 (LIV-20261001-1330-N) — 2026-10-01

- **MC18-N-2** : la préparation de `tests/e2e/extensions-applied.spec.ts` passe par `testEnv().makeApp(...)`
  (`tests/helpers/backend.ts`) avec `settingsDir` et `defaultWorkspacesDir` dans le bac à sable `s` du parcours ;
  `env.cleanup()` remplace `backend.dispose()` (et retire le dossier `pos-test-` du helper). Plus aucun
  `new BackendApp` dans `tests/e2e`.
- **Commun 6** : parcours Electron de N lancés avec `HOME` et `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`,
  `XDG_STATE_HOME` redirigés vers un dossier temporaire de la session (`npm run verify` compris) ; le parcours non root
  garde le compte `tester` et le dossier temporaire de `run-e2e.mjs`.
- **MC18-N-1** : pour S (image et légende du guide).
- **Vérifié** : `npm run verify` fini à 13:36:52Z, sortie 0 (2311 tests réussis, 30 ignorés ; 94 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (13:37:36Z) ; `check-overlaps --chantier N`
  (13:37:43Z) : 0 bloquant, 1 « à examiner » (UC-38 partagé, coordination) ; « vérification incomplète » due au clone
  partiel de cette session ; aucun dossier `/tmp/pos-host-*`.

### Suites de la recette Windows du 2026-10-04 (LIV-20261004-1335-N, RW-N-1)

- **Constat** (`docs/qualite/recette-windows-2026-10-04-54f961c.md`, l. 88-89) : sous Windows 10 (NTFS, 4 processus
  d'essai), `extensions-code.test.ts` « limite d'appels par exécution, refus compris » et `extensions-writes.test.ts`
  « épuisement : limite d'appels atteinte » dépassent le délai de 20 000 ms ; ils réussissent avec un seul processus.
- **Cause** : essais de charge (plus de 500 appels au courtier, chacun tracé dans SQLite en `synchronous FULL`) ; la
  durée dépend du disque et de la concurrence, pas d'une différence de comportement.
- **Choix R-42 (réversible, à revoir)** : délai propre à ces deux essais, `LOAD_TEST_TIMEOUT_MS` = **120 000 ms sous
  `win32`** ; ailleurs, délai global de `vitest.config.mts` (20 000 ms aujourd'hui ; suivi, MC56-N-3). Charge et assertions inchangées : la limite par défaut de 500 appels reste
  éprouvée (arrêt, refus comptés, application utilisable ; propositions bornées entre 401 et 500). Rien n'est sauté ni
  affaibli. Charge réduite écartée : elle ne prouverait plus la limite **par défaut** du produit.
- **Mesure sous Linux** (2026-10-04, 4 cœurs, `npx vitest run --reporter=verbose`, concurrence par défaut, suite
  complète : 2733 réussis, 35 ignorés, 251,8 s) : « limite d'appels » **1881 ms**, « épuisement » **2921 ms** ; seuls,
  2474 ms et 2276 ms. Justification du délai : sous Windows, plus de 20 s au premier passage (borne basse, pas une
  mesure), soit au moins 10,6 fois (limite) et 6,8 fois (épuisement) la mesure Linux (MC56-N-2) ; 120 s laissent une
  marge de 6 fois ce seuil observé, **à confirmer par la durée mesurée à la recette**. La sensibilité à la charge vaut
  aussi sous Linux chargé (relecteur MC56 : 24 s observées, 2 s seul ; MC56-N-4) : le délai global de 20 s y reste
  exposé, comme avant.
- **Contre-épreuve** : délai hors `win32` mis à 300 ms → les deux essais échouent « Test timed out in 300ms » (le délai
  passé est bien celui appliqué) ; valeur restaurée.
- **Reste à vérifier sous Windows** (recette ; MC57-N-1) :
  1. **Suite complète, verbeuse** (c'est là que le dépassement s'est produit, à 4 processus) :
     `npx vitest run --reporter=verbose` (ou `npm test -- --reporter=verbose`), sans `--maxWorkers` ; les deux essais
     réussissent sous 120 s ; **consigner leurs deux durées dans la suite complète**.
  2. Facultatif, les deux fichiers seuls (un processus par fichier, donc **2 au plus** : contention plus faible que la
     suite complète) ; commande sur une seule ligne (MC58-N-1) :

     ```
     npx vitest run tests/integration/extensions-code.test.ts tests/integration/extensions-writes.test.ts --reporter=verbose
     ```
  Lire les durées sur les lignes du rapporteur verbeux (`✓` ou `×` suivi de la durée) ou chercher le préfixe ASCII
  **`RW-N-1`** (`Select-String RW-N-1` ; la ligne écrite par l'essai porte une apostrophe typographique, MC57-N-2), sans
  assertion de durée. La ligne `RW-N-1` manque si une assertion échoue ; en cas de dépassement, lire la ligne `×`
  (MC57-N-4). Sans `--reporter=verbose`, un agent détecté par Vitest reçoit le rapporteur `minimal`, qui masque les
  journaux des essais réussis (MC57-N-3). Au-delà de ~60 s, revoir le délai.
- **Vérifié** : `npm run verify` fini à 13:54:01Z, sortie 0 (2733 réussis, 35 ignorés ; 97 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (13:55:24Z) ; `check-overlaps --chantier N` (13:54:10Z) :
  0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*`. `HOME`, `XDG_*`, `npm_config_cache` sous le dossier
  de la session ; `TMPDIR` : dossier dédié court `/tmp/pn-XXXX` (un `TMPDIR` sous le dossier de la session fait échouer
  Electron, « Socket path too long » ; premier `verify` à 13:43:54Z en échec pour cette seule raison : 94 e2e non
  lancés, tests unitaires et d'intégration tous réussis), rendu traversable (`0755`) pour le compte `tester`, retiré
  après chaque passage.


### Suites de la revue MC56 (LIV-20261004-1530-N) — 2026-10-04

- **MC56-N-1** : commande de recette avec `--reporter=verbose` (ci-dessus) ; chaque essai écrit sa durée sur la sortie
  (`console.info`, sans assertion) : « RW-N-1, limite d'appels : 1392 ms (délai : global, linux) », « RW-N-1,
  épuisement : 1476 ms (délai : global, linux) » (passage de ce jour, les deux fichiers seuls).
- **MC56-N-3** : hors `win32`, `LOAD_TEST_TIMEOUT_MS` vaut `undefined` : Vitest applique le délai global. Contre-épreuve :
  `--testTimeout=300` fait échouer les deux essais « Test timed out in 300ms » (63 autres réussis).
- **MC56-N-2, MC56-N-4** : texte corrigé (rapports 10,6 et 6,8 ; borne basse ; sensibilité à la charge sous Linux).
- **Vérifié** : `npm run verify` fini à 15:40:14Z, sortie 0 (2742 réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (15:40:58Z) ; `check-overlaps --chantier N` (15:41:08Z) :
  0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache` sous le dossier
  de la session, `TMPDIR` dédié `/tmp/pn-XXXX` (6 entrées laissées par les outils, retiré avec elles après le passage).

### Suites de la revue MC57 (LIV-20261004-1615-N) — 2026-10-04

- **MC57-N-1** : « Reste à vérifier sous Windows » corrigé : commande de la suite complète verbeuse en premier ; la
  commande à deux fichiers fait tourner 2 processus au plus (mention « 4 processus » retirée).
- **MC57-N-2 à N-4** : notés dans la même section (préfixe `RW-N-1`, ligne absente si une assertion échoue, rapporteur
  `minimal` du mode agent). Aucun code modifié.
- **Vérifié** : `npm run verify` fini à 16:23:57Z, sortie 0 (2743 réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (16:24:41Z) ; `check-overlaps --chantier N` (16:24:44Z) :
  0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache` redirigés,
  `TMPDIR` dédié `/tmp/pn-XXXX` retiré après le passage.

### Suites de MC71-UB-7 (LIV-20261005-1430-N, demande U-12) — 2026-10-05

- **Constat** : en espace d'équipe, un compte limité à un projet qui ouvre « Projets » faisait inscrire au Journal un
  refus `extensions.panels` (`ExtensionPanels.tsx` appelait la méthode sans lire le droit ; défaut antérieur à U).
- **Correction** (choix réversible de la coordination, R-42) : `ExtensionPanels` passe par `callIfAllowed`
  (`src/renderer/components/permissions.ts`, fichier de U, importé sans modification) : droit lu sans trace
  (`access.status`, `access.myPermissions`) avant l'appel, pour le projet du panneau s'il y en a un ; sans le droit
  (décision « partielle » comprise), aucun appel et rien d'affiché. Le panneau n'est jamais masqué par l'hôte quand le
  droit est acquis ; mode individuel inchangé (appel direct).
- **Essai** `tests/e2e/extensions-panels-droit.spec.ts` (nouveau) : espace d'équipe, compte « Bob » responsable d'Alpha
  seulement ; écran « Projets », écran d'Alpha, de nouveau « Projets » ; aucun refus `extensions.panels` inscrit depuis
  le choix de Bob ; le propriétaire appelle toujours la méthode. **Rouge d'abord** sur le code d'avant (« Received
  array: ["extensions.panels"] »), vert après la correction ; `extensions-applied.spec.ts` et
  `extensions-apply.spec.ts` toujours verts.
- **Vérifié** : `npm run verify` fini à 14:31:31Z, sortie 0 (2773 réussis, 36 ignorés ; 100 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (14:32:17Z) ; `check-overlaps --chantier N` (14:32:28Z) :
  0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés.

### Suites de la revue MC72 (LIV-20261005-1530-N) — 2026-10-05

- **MC72-N-1** (réserve) : garantie « le panneau n'est jamais masqué par l'interface quand le droit est acquis ».
  - **Constat en essayant** : dans ce conteneur, l'application Electron n'a pas de coffre de poste (`sync.node` :
    `unavailable`) ; en espace d'équipe, l'accord `ui.panel` de l'espace y est donc **inerte** (EC-46, aucun repli) et
    le service ne rend aucun panneau, même au propriétaire. Le chemin « équipe + droit acquis » ne peut pas être montré
    par un e2e ici. Le service, lui, rend bien le panneau en équipe (essai d'intégration ponctuel : 1 avant, 1 après
    `access.enableTeam`, coffre de test disponible).
  - **Choix réversible, à revoir (R-42)** : chargement sorti dans `src/renderer/features/extensions/panels-load.ts`
    (`loadExtensionPanels`, utilisé par `ExtensionPanels`) et éprouvé par `tests/unit/extensions-panels-load.test.ts`
    (pont simulé) : équipe + droit `granted` ou `always` → `extensions.panels` appelée, liste rendue telle quelle ;
    `partial`, `denied` ou absent → aucun appel, rien ; panneau de projet → droit lu pour ce projet ; mode individuel →
    appel direct. **Mutations** : M1 (rien en équipe) → 2 échecs ; M2 (appel sans lire le droit) → 3 échecs ; M3 (droit
    lu pour l'espace seulement) → 1 échec ; fichier restauré.
  - **e2e** `extensions-panels-droit.spec.ts` : une extension `ui.panel` (fictive, non signée) est installée ; pour le
    propriétaire en équipe, l'écran « Projets » affiche **exactement** ce que rend le service (1 panneau si l'accord est
    en vigueur sur le poste, sinon 0) ; Bob ne voit aucun panneau d'espace.
  - **Limite** : une mutation placée dans le rendu de `ExtensionPanels` (et non dans `panels-load.ts`) ne serait vue
    que par un e2e avec coffre de poste ; à rejouer sur un poste où le coffre est disponible (recette).
- **MC72-N-2** : attente fixe retirée ; Bob fait inscrire un refus témoin (`access.roles`), attendu au Journal
  (`expect.poll`) avant la recherche de `extensions.panels`. Contre-épreuve : code d'avant (appel direct) → rouge
  (« Received array: ["access.roles", "extensions.panels"] ») ; restauré → vert.
- **MC72-N-3** : entrée de 14:32Z complétée (heure de lecture, renvoi).
- **Point 3 (guide du ton, glossaire, U-4)** : non traité dans ce passage (rien d'obligatoire maintenant ; les mentions de
  vérification iront dans Aide › État de vérification après l'Aide de U) ; panneaux toujours affichés.
- **Vérifié** : `npm run verify` fini à 15:31:31Z, sortie 0 (2784 réussis, 36 ignorés ; 101 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (15:32:15Z) ; `check-overlaps --chantier N` (15:32:20Z) :
  0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés.

### Suites de la revue MC73 (LIV-20261005-1630-N) — 2026-10-05

- **U-15** (réponse (a), REP-20261005-1630-U) : dans `extensions-panels-droit.spec.ts`, l'attente du titre « Projets »
  après « Créer l'espace » est remplacée par l'attente du bouton « Projets » du menu (écran d'arrivée laissé au choix du
  propriétaire, R-50 Q2) ; l'essai clique déjà sur « Projets » quand il en a besoin.
- **MC73-N-1** (suite de MC72-N-1) : passage facultatif **avec coffre** dans le même essai : `POS_P_COFFRE=1` lance
  l'application par `launchAvecCoffre` (`tests/qualite/aides.ts`, chantier Q, lu seulement, comme `team-setup.spec.ts`)
  et **exige** le panneau servi et affiché au propriétaire en espace d'équipe (`served` de longueur 1, article visible).
  - **Exécuté ici** : trousseau de test installé dans le conteneur (`gnome-keyring`, `libsecret-tools` ; poste de test
    seulement, jamais une dépendance du produit) ; méthode de la fiche P : `dbus-run-session`, trousseau jetable
    déverrouillé, `secret-tool store`, `XDG_CURRENT_DESKTOP=GNOME POS_P_COFFRE=1 node scripts/run-e2e.mjs
    tests/e2e/extensions-panels-droit.spec.ts`, `HOME`, `XDG_*` (dont `XDG_RUNTIME_DIR` en 700), `TMPDIR`,
    `npm_config_cache` dans un dossier `/tmp/pk-XXXX` retiré ensuite : **1 réussi**.
  - **Contre-épreuve** : mutation du rendu de `ExtensionPanels` qui masque toute liste non vide → avec coffre :
    **échec** (« Expected: 1, Received: 0 ») ; sans coffre : réussi (limite déclarée à MC72, désormais couverte par le
    passage avec coffre) ; fichier restauré.
  - `POS_P_COFFRE=1` sans trousseau : échec strict (« Expected length: 1, Received length: 0 »), aucun repli.
  - Sans `POS_P_COFFRE` : comportement inchangé (affichage égal à ce que rend le service ; 0 sans coffre).
- **MC73-N-2** (information) : chargement du module de l'interface par chemin variable dans `tests/unit` : gardé (choix
  réversible) ; à revoir si un dossier d'essais de l'interface est attribué à N.
- **Vérifié** : `npm run verify` fini à 16:38:51Z, sortie 0 (2827 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (16:39:36Z) ; `check-overlaps --chantier N` (16:39:40Z) :
  0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés.

### Suites de la revue MC74 (LIV-20261005-1740-N) — 2026-10-05

- **MC74-N-1** : le passage avec coffre de `tests/e2e/extensions-panels-droit.spec.ts` tourne **hors de
  `npm run verify`**, à la demande seulement (dit dans l'en-tête de l'essai et ici). Sans `POS_P_COFFRE`, `npm run verify`
  exécute la branche sans coffre (affichage égal à ce que rend le service). Choix de la coordination : tout moment C qui
  touche `ExtensionPanels.tsx` ou `panels-load.ts` demande ce passage au relecteur.
- **MC74-N-2** : commande exacte du passage avec coffre (Linux, poste de test ; jamais une dépendance du produit) :
  1. Paquets d'essai (une fois) : `apt-get install -y gnome-keyring libsecret-tools` (`dbus-run-session` fourni par
     `dbus`).
  2. Depuis la racine du dépôt, après `npm run build` : un seul bloc, à copier tel quel (MC75-N-1 : le script est
     écrit dans le dossier temporaire `D`, court car le démon du trousseau coupe le chemin de son socket, et lancé par
     son chemin complet ; le dossier est retiré ensuite) :

     ```
     D=$(mktemp -d /tmp/pk-XXXX); mkdir -p "$D/.config" "$D/.cache" "$D/.local/share" "$D/.local/state" "$D/run" "$D/tmp" "$D/.npm"; chmod 700 "$D/run"
     cat > "$D/trousseau.sh" <<'FIN'
     set -e
     printf 'motdepasse-jetable' | gnome-keyring-daemon --unlock --components=secrets >/dev/null
     printf 'valeur-jetable' | secret-tool store --label='essai N' service pos-essai-n compte essai
     XDG_CURRENT_DESKTOP=GNOME POS_P_COFFRE=1 node scripts/run-e2e.mjs tests/e2e/extensions-panels-droit.spec.ts
     FIN
     HOME="$D" XDG_CONFIG_HOME="$D/.config" XDG_CACHE_HOME="$D/.cache" XDG_DATA_HOME="$D/.local/share" XDG_STATE_HOME="$D/.local/state" \
       XDG_RUNTIME_DIR="$D/run" TMPDIR="$D/tmp" npm_config_cache="$D/.npm" dbus-run-session -- sh "$D/trousseau.sh"; echo "sortie $?"
     rm -rf "$D"
     ```
  Attendu : 1 réussi (panneau servi et affiché au propriétaire en espace d'équipe). Sans trousseau, `POS_P_COFFRE=1`
  échoue strictement (aucun repli).
- **R-52** (règles 14 et 15 de `docs/chantiers/README.md`) : estimations en heures ou en cycles ; avant d'écrire une
  fonction qu'une bibliothèque éprouvée fait déjà, chercher et écrire ici pourquoi on la reprend ou non ; aucune adoption
  avant la réponse du propriétaire à Q-23. Ce passage n'écrit aucune fonction nouvelle (en-tête d'essai et fiche
  seulement) : sans objet ici.
- **Vérifié** : `npm run verify` fini à 17:35:29Z, sortie 0 (2844 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (17:36:14Z) ; `check-overlaps --chantier N` (17:36:18Z) :
  0 bloquant, 1 « à examiner » (UC-38) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés.

### Suites de la revue MC75 (LIV-20261005-1810-N) — 2026-10-05

- **MC75-N-1** : commande du passage avec coffre (« Suites de la revue MC74 », MC74-N-2, étape 2) réécrite en **un seul
  bloc** : le script est écrit dans le dossier temporaire `D` et lancé par son chemin complet (`sh "$D/trousseau.sh"`).
  **Vérifié** : bloc extrait de la fiche par programme et exécuté tel quel depuis la racine, après `npm run build` :
  1 réussi, « sortie 0 », dossier `D` retiré (aucun `/tmp/pk-*` restant).
- **MC75-K-1** : `check-overlaps --chantier N` désormais lancé **après** la poussée (l'outil lit `origin/<branche>`) ;
  heure et résultat consignés dans le commit suivant de la fiche.
- **Vérifié** : `npm run verify` fini à 18:20:49Z, sortie 0 (2844 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (18:21:34Z) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`,
  `npm_config_cache`, `TMPDIR` redirigés ; `check-overlaps --chantier N` : après la poussée (MC75-K-1), voir l'entrée
  suivante du journal.

### Suites de la revue MC76 (LIV-20261005-1840-N) — 2026-10-05

- **MC76-UB-2** (glossaire `docs/ergonomie/GLOSSAIRE.md` : jamais « bibliothèque » seul) :
  - `ExtensionsPage.tsx` : « Dans la bibliothèque » (modèle de document) → « Dans la bibliothèque générique » ;
  - `plan.ts` : pack en conflit → « existe déjà dans la bibliothèque des packs avec un autre contenu » ; modèle
    identique → « déjà dans la bibliothèque générique de l'espace à l'identique » ; modèle ajouté → « ajouté à la
    bibliothèque générique de l'espace (sans association, … ) » (le « générique » entre parenthèses est remonté dans le
    nom de la collection).
  - Essais qui gardent ces textes : `tests/e2e/extensions.spec.ts` (« bibliothèque générique de l'espace », « Dans la
    bibliothèque générique »), `tests/unit/extensions.test.ts` (modèle ajouté, modèle identique),
    `tests/integration/extensions-packs.test.ts` (pack en conflit, assertion ajoutée). **Contre-épreuve** : anciens
    textes remis → 3 échecs (unitaire et intégration) et l'e2e en échec ; nouveaux textes → verts.
  - **Inexact (MC77-N-1)** : un texte affiché restait (« il reste dans la bibliothèque si l'extension est désactivée »,
    `plan.ts`, fenêtre d'installation) ; corrigé dans « Suites de la revue MC77 ». Restent seulement des commentaires de
    code et des en-têtes d'essais.
- **Vérifié** : `npm run verify` fini à 19:00:38Z, sortie 0 (2844 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (19:01:23Z) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`,
  `npm_config_cache`, `TMPDIR` redirigés ; `check-overlaps --chantier N` lancé après la poussée (résultat au passage
  suivant de la fiche et dans le compte rendu).

### Suites de la revue MC77 (LIV-20261005-1915-N) — 2026-10-05

- **MC77-N-1** : `plan.ts` (pack ajouté, affiché par la fenêtre d'installation) : « il reste dans la bibliothèque des
  packs si l'extension est désactivée ou désinstallée ». Assertion ajoutée dans `tests/integration/extensions-packs.test.ts`
  (« ajouté à la bibliothèque des packs », « il reste dans la bibliothèque des packs si l'extension est désactivée ») ;
  contre-épreuve : ancien texte remis → 1 échec ; restauré → 3 réussis. Cause de l'oubli : ma recherche écartait toute
  ligne contenant déjà « bibliothèque des packs », or cette ligne en avait une seconde occurrence seule. Nouvelle
  recherche par occurrence (`grep -o`) sur `plan.ts`, les écrans et le service : seuls des commentaires restent.
  Phrase inexacte de la fiche (« aucun texte affiché ») corrigée.
- **MC77-N-2** : pratique gardée (`check-overlaps` après la poussée, consigné par un commit de fiche).
- **Vérifié** : `npm run verify` fini à 19:34:35Z, sortie 0 (2844 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré) ;
  parcours non root `extensions-host.spec.ts` 2 réussis (19:35:20Z) ; aucun `/tmp/pos-host-*` ; `HOME`, `XDG_*`,
  `npm_config_cache`, `TMPDIR` redirigés ; `check-overlaps --chantier N` après la poussée : entrée suivante du journal.

### Suites de LIV-20261006-1610-N (R-48, portées des tables, lot L0 de K) — 2026-10-06

- **Déclaré** (`src/backend/modules/extensions/index.ts`) : `tableScopes` : `extensions`, `extension_versions`,
  `extension_contributions`, `extension_policy` → `{ kind: 'workspace' }` (proposition de K reprise).
- **[?] de K tranché : `extension_runs` et `extension_calls` propres au poste** (`stationTables`, avec
  `extension_grants` et `extension_schedule_state`). **Choix réversible, à revoir (R-42).** Raisons : (1) une exécution
  est faite **sur ce poste**, avec ses accords (EC-46) et son nœud (`extension_runs.node`) ; (2) le **journal des appels**
  porte des données de projets (cibles : identifiants d'objets ; messages de refus) — **corrigé (MC88-N-4)** : les
  lignes d'exécution, elles, ne portent ni titre ni cible, et le compte rendu R-36 est calculé depuis les propositions ; une portée « espace » les enverrait à tous les postes en réplication partielle, y compris à des comptes
  qui ne voient pas ces projets ; aucune portée « projet » ne convient (une exécution peut toucher plusieurs projets ou
  aucun). **Conséquences** : elles quittent aussi l'état initial du point et d'un poste qui rejoint (aujourd'hui copiées
  là seulement) ; l'activité d'une extension et le rappel R-36 ne se voient que sur le poste qui a exécuté ; les
  écritures appliquées restent tracées dans l'historique commun (`events`, objets eux-mêmes).
- **Migration nouvelle `extensions.0007_station_runs`** : retire `extension_runs_no_delete` et
  `extension_calls_no_delete` (migration figée `0002`), sans quoi le retrait générique des données propres au poste
  échoue ; le service ne supprime toujours ni exécution ni appel ; `extension_calls_no_update` est gardé.
  **À figer** (empreinte dans `tests/unit/migrations-frozen.test.ts`, fichier de la coordination).
- **Essai** (`tests/integration/extensions-station.test.ts`, 10 essais) : `checkTableScopes` sur les modules réels de
  l'application et les colonnes de la base : aucun problème, aucune table d'extensions sans portée ; **chaque table
  `extension*` de la base a une portée ou est propre au poste, jamais les deux ni aucune** ; état initial du point et
  poste qui rejoint : aucune exécution ni appel, gardés sur le poste d'origine. **Mutations** : exécutions non propres
  au poste → 2 échecs ; déclencheur gardé → 1 échec (retrait générique refusé) ; portée de `extension_policy` retirée →
  1 échec ; fichiers restaurés.
- **R-52** : déclarations seulement, aucune fonction nouvelle : aucune bibliothèque à évaluer. **Coût** : moins d'un
  cycle (fait en un passage).
- **Vérifié** : `npm install` puis `npm run verify` fini à 16:24:16Z, sortie 0 (2947 réussis, 36 ignorés ; 103 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (16:25:01Z) ; aucun `/tmp/pos-host-*` ; `HOME`,
  `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés ; `check-overlaps --chantier N` après la poussée : entrée suivante du
  journal.

### Suites de la revue MC88 (LIV-20261006-1800-N) — 2026-10-06

- **MC88-N-1** (réserve) : deux essais nouveaux dans `tests/integration/extensions-station.test.ts` :
  `extension_calls_no_update` garde le journal (une modification directe est refusée « IMMUTABLE: un appel tracé ne se
  modifie pas », après une exécution réelle) ; **essai statique** : aucun fichier de `src` ne contient d'instruction
  `DELETE FROM` nommant `extension_runs`, `extension_calls`, `extension_grants` ou `extension_schedule_state`, et les
  suppressions par nom de table variable restent dans `sync/station.ts` et `sync/contents.ts` (K). **Mutations** :
  suppression d'un appel ajoutée au service → 1 échec ; migration qui retire `extension_calls_no_update` → 1 échec.
  Proposition de K (lever puis recréer les déclencheurs pendant le retrait) : si elle est adoptée, migration
  `extensions.0008` pour les rétablir (à N, sur demande). `0007` figée : non modifiée.
- **MC88-N-2** : transmis à K (même correctif) ; rien à faire par N d'ici là.
- **MC88-N-3** : `CodePanel.tsx` : titre « Activité sur ce poste », phrase « Exécutions faites sur ce poste ; celles des
  autres postes de l'équipe ne sont pas montrées ici. », « Aucune exécution sur ce poste. ».
- **MC88-N-4** : raison corrigée dans « Suites de LIV-20261006-1610-N » et dans le commentaire de `index.ts` : c'est le
  journal des appels qui porte des données de projets, pas les lignes d'exécution.
- **MC88-N-5** : essai dans les deux sens : chaque table déclarée (portée ou propre au poste) existe dans la base.
  Mutation : portée déclarée pour une table absente → 1 échec.
- **MC88-N-6** (information) : les lignes d'exécution et d'appels copiées **avant** `0007` restent au point et sur les
  postes déjà inscrits (le retrait n'agit qu'à l'état initial suivant).
- **MC88-N-7** : les deux blocs de commentaire de `index.ts` sont fusionnés en un seul.
- **R-52** : aucune fonction nouvelle (essais, texte, commentaire) : aucune bibliothèque à évaluer.
- **Vérifié** : `npm install` puis `npm run verify` fini à 18:04:16Z, sortie 0 (2964 réussis, 36 ignorés ; 104 e2e réussis,
  1 ignoré) ; parcours non root `extensions-host.spec.ts` 2 réussis (18:05:01Z) ; aucun `/tmp/pos-host-*` ; `HOME`,
  `XDG_*`, `npm_config_cache`, `TMPDIR` redirigés ; `check-overlaps --chantier N` après la poussée : entrée suivante du
  journal.

## Annexe — Relecture interne X4 — rapport brut (versé pour MC11-N-1)

- **Nature** : relecture par un **sous-agent lancé et cadré par le chantier N** (distinct, **non indépendant du
  chantier**), en lecture seule, sur la tête `fed0721` de `claude/chantier-n-extensions-code`. Versée ici à la demande de
  la coordination (MC11-N-1) pour que la **revue indépendante** de X4, commandée par la coordination, puisse la lire.
  Elle **ne tient pas lieu** de cette revue (`docs/conception/EXTENSIONS_CODE.md` §4).
- **Suites données par N** : fiche N, section « Relecture interne X4 » (RX-1, RX-3 à RX-7 corrigés avec essais dans
  `tests/integration/extensions-revue-x4.test.ts` et `extensions-x3*.test.ts` ; RX-2 écrit comme limite ; RX-8 en
  information), commit `37c2eeb`.
- **Chemins cités** : les essais du relecteur étaient dans le dossier de travail temporaire de la session (hors dépôt,
  non conservés) ; seul leur résultat est rapporté ci-dessous.

---

#### Texte du rapport (tel que rendu par le sous-agent ; section 2 intégrale, sections 1, 3 et 4 reprises à l’identique sur le fond, mise en forme resserrée ; numéros de ligne relatifs à `fed0721`)

**Verdict : je n'ai trouvé aucun moyen pour le code isolé d'atteindre le canal ou une API sans passer par le courtier, ni
de dépasser la portée d'un accord. Aucun constat n'est bloquant.** J'émets deux réserves (RX-1, RX-2), à corriger avant
d'écrire « fait » pour « Désactivation » et « Épuisement ». La ligne « Évasion » peut passer à **fait sous réserves**,
avec les limites de la section 3.

Je n'ai rien modifié dans le dépôt. Pendant la revue, une autre session a modifié `service.ts` et la fiche N (provenance
`via` des packs), puis l'a commité en `fed0721`. Ce changement ne touche pas les chemins revus.

##### 1. Périmètre lu et commandes exécutées

**Code lu en entier :**
- `src/main/extension-host/` : `host.ts`, `sandbox-page.ts` (préchargement, page d'amorçage, `WORKER_PRELUDE`, politique
  de contenu), `probe.ts`, `deadline.ts`, `index.ts`.
- `src/backend/modules/extensions/` : `broker.ts`, `network.ts`, `station.ts`, `ceiling.ts`, `grant-hosts.ts`,
  `host-port.ts`.
- `service.ts` (accords, retrait, désactivation, désinstallation, lancement, planification, panneaux).
- `src/core/extensions/` : `permissions.ts`, `panel.ts`, `sensitive.ts`, `addresses.ts`.
- `ProposalsService.applyByPolicy` (dans `proposals.ts`), le point d'entrée IPC de `src/main/main.ts` et la section « X4
  sous Linux » de la fiche N.

**Commandes et résultats :**
1. `npx vitest run` sur les 4 tests unitaires et les 7 tests d'intégration `extensions*` : **11 fichiers, 191 tests
   réussis**.
2. **Hôte isolé réel**, avec un harnais propre (construit avec esbuild). Electron réel, utilisateur `tester` (uid 1001),
   `xvfb-run`, bac à sable actif. Isolation `available: true`, `verified: true` pour chaque exécution, **serveur témoin
   `hits: []`**.
   - `globals` : chaîne des prototypes énumérée. `fetch`, `XMLHttpRequest`, `WebSocket`, `Worker`, `postMessage`,
     `navigator`, `indexedDB`, `caches`, `BroadcastChannel`, `MessageChannel` et `importScripts` sont tous `undefined`.
     `SharedArrayBuffer` est absent, `crossOriginIsolated` vaut `false`, `fetchLater` et `ShadowRealm` sont absents.
   - `evasion` : `MessagePort.prototype.postMessage.call(self)` : « Illegal invocation » ; `postMessage` n'existe ni sur
     le prototype, ni dans un module `blob:`, ni par `eval` indirect ou `Function` ; `FontFace` et `self.fonts` vers le
     témoin : `NetworkError` ; `import()` data→http et blob→http : refusés ; WebGL sur `OffscreenCanvas` : `null` ;
     pollution de `Map.prototype.set`, `String/Object.prototype.toJSON` et `Error` pendant un appel : l'appel aboutit, le
     code ne voit que `resolve|reject`, **0 jeton divulgué**.
   - `pic` et `erreur` : voir RX-2 et RX-6.
   - `gpu` (toiles `OffscreenCanvas` 2D de 8192×8192) : la mémoire reste dans le processus isolé, qui est arrêté ; le
     processus GPU reste stable (≈127 Mo).
3. **Essais du courtier réel**, avec le double de test `FakeHost` : **4 tests réussis** (sorties citées en RX-1, RX-3,
   RX-4, RX-5).

##### 2. Constats

**RX-1 — Réserve [V]. Une exécution lancée pendant une désactivation n'est pas arrêtée.**
- **Où :** `service.ts:1061-1092`. `disable()` appelle `stopRuns` (l.1065), puis attend `currentMethods()` et le reste
  (l.1066 et suivantes) avant d'écrire `state = 'disabled'` (l.1092). Pendant cette fenêtre, `runInternal` voit encore
  l'état `active` (l.1583) et lance l'exécution. Rien ne l'arrête ensuite.
- **Preuve :** l'essai donne `state: "disabled"`. L'appel fait dans la fenêtre est accepté (`ok: true`). L'appel suivant
  est refusé (`disabled`), mais `stopped: false` et l'issue est `completed` avec son résultat rendu.
- **Effet :** tout appel suivant est refusé (l'état est relu à chaque appel), donc il n'y a pas d'escalade. Mais le
  processus survit jusqu'à la fin du code ou à la durée maximale, et une lecture a lieu après le clic « Désactiver ». Une
  échéance planifiée peut aussi tomber dans cette fenêtre.
- **Correction :** refuser les nouveaux lancements dès le début de la désactivation (drapeau `disabling` ou état
  intermédiaire écrit avant les `await`), et rappeler `stopRuns` après la mise à jour de l'état. Ajouter un essai de
  cette course.

**RX-2 — Réserve [V]. La limite de mémoire est dépassée entre deux sondages.**
- **Où :** `host.ts:29` et `:300`. La mémoire est sondée toutes les 200 ms (`workingSetSize`).
- **Preuve :** une allocation rapide (tampons de 200 Mo remplis) atteint un pic mesuré de **477 Mo puis 448 Mo pour une
  limite de 256 Mio** (deux passages), avant l'arrêt « Mémoire maximale dépassée » à 257 ms.
- **Effet :** le dépassement est borné par la vitesse d'allocation, mais la limite annoncée n'est pas tenue.
- **Correction :** plafonner aussi dans le moteur, par exemple `--max-old-space-size` pour le processus de rendu via
  `js-flags` (**à vérifier**, il ne couvre pas les `ArrayBuffer`) ou une limite du système. Sinon, écrire la limite comme
  approximative (« arrêt au plus tard ~200 ms après le dépassement »).

**RX-3 — Mineur [V]. Un accord `data.read` que la version ne demande plus sert encore.**
- **Où :** `broker.ts:462-469` (`ui.render`) et `service.ts:1728-1740` (`panelStillValid`). Les liens d'un panneau sont
  validés contre les accords `data.read` sans vérifier que la version exécutée demande `data.read`. Après une mise à jour
  signée par la même clé, tous les accords sont conservés (`service.ts:709`).
- **Preuve :** la version 2.0.0 ne demande que `ui.panel`. `items.get` est bien refusé (`permission`). Mais le lien vers
  un objet couvert est accepté puis publié, alors qu'un objet voisin ou absent reçoit `unavailable`.
- **Effet :** le code apprend si un objet existe dans une portée qu'il ne peut pas lire. Cela s'écarte de la règle
  « permission demandée par la version ET accordée » (ADR-N2).
- **Correction :** exiger `run.permissions.includes('data.read')` dans `uiRender` (sinon refuser tout lien) et
  `manifest.permissions.includes('data.read')` dans `panelStillValid`.

**RX-4 — Mineur [V pour la remise des données, H pour le compte appliqué]. Une lecture en cours aboutit après un
changement de compte.**
- **Où :** `broker.ts:239` (compte vérifié au début de l'appel seulement) et `:268-272` (la retenue du résultat ne
  revérifie pas le compte).
- **Preuve :** avec une lecture en cours pendant le changement de compte, la réponse est `{ok: true, n: 1}`. L'appel
  suivant est refusé (`account`) et l'issue est `stopped`.
- **Hypothèse non démontrée :** je n'ai pas établi sous quel compte le contrôle d'accès de K s'applique à cette lecture
  (ancien ou nouveau).
- **Correction :** ajouter `this.s.actor.id !== this.run.actorId` aux conditions de retenue du résultat.

**RX-5 — Mineur ou information [V]. Les messages d'erreur réseau rendent au code l'adresse résolue.**
- **Où :** `broker.ts:735-737` et `addresses.ts:131-135`.
- **Preuve :** pour l'hôte déclaré et accordé `https://localhost:9`, le code reçoit « Adresse refusée : boucle locale (ce
  poste) (127.0.0.1) : refusée… ». Les messages bruts de Node passent aussi (par exemple `connect ECONNREFUSED ip:port`).
- **Effet :** un hôte déclaré qui résout vers une adresse interne révèle cette adresse (topologie du DNS interne). Aucun
  texte du noyau ni du contrôle d'accès n'est concerné.
- **Correction :** rendre au code un code fermé (`address_refused`, `network_error`) et garder le détail au seul journal,
  comme pour M3-N-1.

**RX-6 — Information [V]. Le code choisit le texte du message de fin affiché.**
- **Preuve :** une erreur lancée hors de la fonction (voie `worker.onerror` de la page, `sandbox-page.ts:195`) donne « Le
  code de l'extension a échoué : Uncaught Error: Project OS : votre session a expiré, ressaisissez votre mot de passe… »
  (500 caractères au plus).
- **Effet :** le préfixe attribue le texte à l'extension, mais un texte trompeur reste possible.
- **Correction proposée :** afficher ce texte comme une citation de l'extension et filtrer les caractères de contrôle et
  bidirectionnels, comme `panelTextProblem`.

**RX-7 — Mineur [V par lecture]. La limite d'appels peut être légèrement dépassée.**
- **Où :** `broker.ts:244` et `:277-298`. Les compteurs `calls` et `refused` sont incrémentés après les `await`.
- **Effet :** avec 8 appels simultanés en attente (`maxPending`), jusqu'à 507 appels passent au lieu de 500. Les
  compteurs `networkRequests`, `filesChosen` et `renders` sont incrémentés avant les `await` et ne sont pas concernés.
- **Correction :** réserver le compteur avant le premier `await`.

**RX-8 — Information [H].**
- Le poste (`station`) est figé au lancement (`service.ts:1623`) : un coffre qui devient illisible pendant une exécution
  ne coupe les accords qu'à l'exécution suivante.
- Si deux exécutions partagent un jour le même processus de rendu, `forcefullyCrashRenderer` sur l'une tuerait l'autre
  (`host.ts:214`). Le code n'est jamais transmis dans ce cas, car le contrôle « processus dédié » échoue.
- La liste `WEAKENING_SWITCHES` n'inclut ni `--js-flags` ni `--remote-debugging-port`. Hors modèle : cela suppose de
  contrôler le lancement de l'application.
- Lecture d'un fichier choisi (`broker.ts:634-652`) : `lstat`, `realpath` puis `open(real, O_NOFOLLOW)` ne protège que
  le dernier composant du chemin. Un processus local qui échange un dossier parent au bon moment pourrait contourner le
  contrôle. Un lien dur vers un fichier de l'espace passe aussi. Dans les deux cas, il faut un tiers local et le choix de
  la personne.

**Vérifié sans constat :** jeton jamais sorti du prélude, comparaison en temps constant ; enveloppes construites par
concaténation (aucune injection par `toJSON`, getters, `Symbol`, `Proxy`) ; IPC principal refusant l'expéditeur
`data:` ; réponse unique `unavailable` sur `items.get`, `items.list` (portée « objet »), `proposals.create`
(update/transition), liens de `ui.render` ; plafond relu à chaque appel, accords d'un autre poste inertes, revérification
après chaque appel ; réseau (toutes adresses résolues contrôlées, IPv4 incorporée, NAT64, 6to4, Teredo, redirections non
suivies, aucun mandataire) ; transition vers un état terminé refusée par le noyau.

##### 3. Non vérifié

Évasion par code natif ou faille de V8/Chromium ; Windows et macOS ; vraie carte graphique (xvfb, sans GPU) ; compte
appliqué par K pendant la lecture de RX-4 ; courses de fichiers de RX-8 ; suite e2e `extensions-host.spec.ts` non
relancée (harnais propre utilisé).

##### 4. Verdict

**Aucune évasion démontrée, aucun constat bloquant.** Avant de classer « Évasion » en **fait** : corriger RX-1 (essai),
corriger ou réécrire la limite de mémoire (RX-2), corriger ou accepter RX-3 à RX-7. Sinon : « fait sous réserves RX-1 et
RX-2 ».

### Reprise locale Devin — extensions.0008 (MC88-N-1b) - 2026-10-07T19:18Z

Worktree isolé `project-os-wt/k-retrait` (renommage en `agent-1` refusé par Windows — dossier verrouillé par un
processus externe ; travail fait sur place), branche `devin/n-extensions-0008` depuis `216eead6`.

**Changement** — `src/backend/modules/extensions/migrations.ts` : nouvelle migration `extensions.0008_station_no_delete`
qui recrée, `CREATE TRIGGER IF NOT EXISTS` et texte exact de la migration figée 0002 (même corps, mêmes messages RAISE),
les trois déclencheurs « aucune suppression » retirés par 0006/0007 : `extension_grants_no_delete`,
`extension_runs_no_delete`, `extension_calls_no_delete`. Justification (MC88-N-1b, choix R-42 de la coordination) :
depuis K-L1a, le retrait générique (`sync/station.ts`) lève puis recrée dans sa transaction les déclencheurs
`BEFORE DELETE` de chaque table retirée — la défense est donc rétablie sans empêcher le retrait. Aucune migration
existante modifiée ; `extension_schedule_state` n'a jamais eu de déclencheur : aucun créé.

**Fichier de K adapté (annoncé aussi dans `docs/chantiers/K-collaboration.md`)** :
`tests/integration/sync-retrait-declencheurs.test.ts`, constante `HISTORIC_TRIGGERS` : `CREATE TRIGGER` →
`CREATE TRIGGER IF NOT EXISTS` pour les deux déclencheurs (sinon « already exists » une fois 0008/0005 appliquées).
Rien d'autre dans ce fichier.

**Essais** — `tests/integration/extensions-station.test.ts` : nouvel essai « MC88-N-1b (extensions.0008, K-L1a) » :
sur un espace neuf migré, les trois déclencheurs existent (`BEFORE DELETE` dans `sqlite_master`) ; avec des lignes
réelles (accord donné à l'installation, exécution et appel tracés par `extensions.run`), un `DELETE` direct sur chaque
table est refusé « IMMUTABLE … » ; `extension_schedule_state_no_delete` reste absent. Les essais existants (état
initial du point, `sync.join`, tables propres au poste vidées) passent : le retrait générique lève et recrée les
déclencheurs, comme prévu par K-L1a. Le commentaire de l'essai statique MC88-N-1 (« le seul retrait est le retrait
générique ») reste vrai : inchangé.

**Mutation** (à la main, annulée) : migration `extensions.0008` retirée → l'essai MC88-N-1b échoue
(« `.toMatch() expects to receive a string, but got object` », déclencheurs absents) ; les 11 autres essais du fichier
passent. **Détectée.**

**Vérifié** (`ELECTRON_RUN_AS_NODE` retiré de la session ; `npm run verify` complet volontairement non exécuté, en
cours sur l'assemblage) :
- `npm.cmd exec -- vitest run tests/integration/extensions-station.test.ts tests/integration/sync-retrait-declencheurs.test.ts tests/integration/extensions-code.test.ts` : **3 fichiers, 51 essais réussis, 0 échec** (20,0 s) ;
- `npm.cmd run typecheck` : exit 0 ;
- `node scripts/controle/check-overlaps.mjs --chantier N` : « aucun chevauchement trouvé » (1 « à examiner » UC_PARTAGE
  préexistant : UC-38 dans les fiches de N, Q, S).



2026-10-12 — QA-004 : tests historiques nommés dans CORR-QA.md transférés au lot QA. Corrections des seules fixtures/préconditions et attentes selon plateforme ; assertions de sécurité conservées. Helpers communs sous contrôle COORD. Aucun fichier produit transféré.

### 2026-10-12 — Adaptation d’intégration DATA, annoncée par COORD

La lecture JSON stricte protège les données métier mais ne doit pas supprimer le diagnostic/retrait d’un accord
d’extension corrompu. COORD reprend de façon bornée `src/backend/modules/extensions/grant-scope.ts` (nouveau),
les lectures de portée dans `service.ts` et `broker.ts`, et `tests/integration/extensions-code.test.ts`.
Réutiliser `accessScopeSchema` : une portée illisible devient explicitement un accord inerte, affiché comme tel ;
aucun droit n’est accordé, les octets corrompus restent inchangés. Tests de refus/révocation requis.


Moment A 13 octobre 2026 : sous-lot WIN-X4, qualification Windows en runners temporaires, chemins proposés dans CORR-WIN-X4. L’autorisation du propriétaire couvre préparation et lancement, pas un coût supplémentaire ni une activation avant preuve. Aucun changement du sandbox produit avant revue B ; courtier et restrictions ne sont jamais affaiblis pour une recette.

13 octobre 2026 — Cession explicite de scripts/windows/qualify-extensions.ps1 depuis la coordination UC01.installation au seul sous-lot N WIN-X4 pour cette campagne. Les quatre scripts Windows existants restent COORD ; qualification uniquement, aucun affaiblissement du produit.
