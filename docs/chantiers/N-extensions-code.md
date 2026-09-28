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

## Fichiers attribués (seuls modifiables)

- Module Extensions (transfert) : `src/core/contracts/api/extensions.ts`, `src/core/extensions/**`,
  `src/backend/modules/extensions/**`, `src/renderer/features/extensions/**`
- `src/main/extension-host/**` (nouveau : création et confinement du processus isolé ; son branchement dans le
  processus principal est une demande au coordinateur)
- `tests/unit/extensions*.test.ts`, `tests/integration/extensions*.test.ts`,
  `tests/integration/extension-active-content.test.ts`, `tests/e2e/extensions*.spec.ts`,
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

## ADR proposées

(à rédiger par le chantier)

## Journal

### 2026-09-28T07:48Z — LIV-20260928-0746-N reçu

- Message de lancement reçu (session du chantier N, branche `claude/chantier-n-extensions-code`).
- Base vérifiée : `origin/claude/cool-curie-c6snmd` = `ecc747c` ; la branche du chantier part exactement de ce commit
  (`git log` : `ecc747c`, `b3df3d5`, `bf719de`).
- Reste à faire : lecture des documents de référence, lot X1 (ADR), lot X2 (exécution isolée en lecture).
