# Registre des décisions d'architecture (ADR)

Statuts : **Proposée** (hypothèse de travail de la coordination, réversible, en attente de votre arbitrage) ·
**Acceptée** (confirmée par vous) · **Remplacée**. Une ADR « Proposée » n'est pas une décision de l'utilisateur
(`CLAUDE.md`, `DECISIONS.md`). Toutes les ADR ci-dessous sont **proposées** au 2026-09-26.

---

## ADR-0001 — Stack desktop : Electron + TypeScript + React

- Date : 2026-09-26 · Statut : **Confirmée par le propriétaire le 2026-09-27** (R-08 ; auparavant « Proposée », arbitrage A1)
- Contexte : logiciel installable sur PC Windows, hors ligne, interface pilotée par la configuration (Studio),
  nombreux composants de visualisation (Kanban, planning, calendrier), extensions, collaboration future possible,
  développement par plusieurs sessions Cloud Linux qui doivent pouvoir exécuter et tester l'application.
- Décision proposée : Electron (MIT) pour le shell, TypeScript partout, React (MIT) pour l'interface,
  noyau métier en TypeScript pur sans dépendance au shell.
- Alternatives examinées :

| Critère | Electron + TS | Tauri 2 + Rust + TS | .NET (WPF/WinUI/Avalonia) |
|---|---|---|---|
| Fonctionnement hors ligne sur Windows | Oui | Oui (WebView2 requis) | Oui |
| Taille installée / mémoire | ~110 Mo installateur, 150-300 Mo RAM | ~10 Mo, RAM plus faible | Moyenne |
| Un seul langage (noyau, interface, extensions, futur serveur) | Oui | Non (Rust + TS) | C# (interface web exclue) |
| Rendu identique Cloud Linux / Windows (tests représentatifs) | Oui (Chromium embarqué) | Non (WebKitGTK ≠ WebView2) | WPF non exécutable sous Linux |
| Tests de bout en bout outillés | Playwright officiel | tauri-driver, moins mature | Spécifiques |
| Composants open source (planning, calendrier, docx) | Très nombreux, licences permissives | Idem côté interface | Souvent commerciaux |
| Base locale sans compilation native | `node:sqlite` intégré | plugin Rust | Microsoft.Data.Sqlite |

- Conséquences : taille et mémoire plus élevées que Tauri ; durcissement de sécurité obligatoire (réalisé,
  `ARCHITECTURE.md` §7). **Coût de réversibilité** : le noyau `src/core` et l'interface React sont réutilisables avec
  Tauri ; `src/backend` (Node) devrait être réécrit en Rust ou exécuté en processus annexe ; un passage à .NET
  imposerait une réécriture complète. Le coût croît à chaque vague : arbitrage souhaité avant la vague 4.
- Preuve : tranche 1 construite, empaquetée et vérifiée par e2e (sources et application empaquetée Linux).

## ADR-0002 — Persistance : SQLite intégré (`node:sqlite`), un dossier par espace

- Date : 2026-09-26 · Statut : SQLite **confirmé par le propriétaire le 2026-09-27** (R-08 ; auparavant « Proposée ») ; le dossier par espace reste la copie locale de chaque poste, la synchronisation d'équipe (R-03) est à concevoir (`git show 934b5fc74:docs/conception/COLLABORATION.md`)
- Décision : un espace est un dossier (manifeste JSON + `workspace.sqlite` + `files/`) ; accès SQLite par le module
  intégré de Node/Electron derrière un port `Db` d'une dizaine de méthodes.
- Alternatives : `better-sqlite3` (MIT, mature, module natif à recompiler pour chaque version d'Electron) ;
  fichiers JSON (pas de transactions ni d'intégrité référentielle) ; base serveur (exclue par D-01).
- Conséquences : aucune compilation native, construction simple sous Windows et en Cloud ; l'API `node:sqlite` est
  signalée « en développement actif » par Node : risque maîtrisé par le port `Db` (bascule vers `better-sqlite3` en
  un fichier).
- Révision du 2026-12-14 (D-315, constat SEC-01 de l'audit) : `node:sqlite` ne chiffre pas ; le port `Db` passe à
  `better-sqlite3-multiple-ciphers` (module N-API précompilé, embarqué dans `resources/sqlite`), base chiffrée par espace.
- Révision du 2026-12-15 (D-342, constat ARCH-02 de l'audit, US-014) : plus aucune trace de `node:sqlite` ; les erreurs du
  moteur gardent leur forme native (`code` = nom du code SQLite) et `npm run lint:boundaries` refuse `node:sqlite` dans `src/`.

## ADR-0003 — Métamodèle : types configurables + traits + rôles + conditions déclaratives

- Date : 2026-09-26 · Statut : **Proposée**
- Décision : les types d'objets, champs, états et transitions sont des données de méthode versionnées. Le noyau ne
  connaît que des capacités génériques : 4 catégories d'état, des traits (`action`, `decision`, `meeting`…), des rôles
  de champs (`start`, `due`, `date`…) et un petit langage de conditions sans exécution de code.
- Alternatives : types codés en dur (contraire à D-03/D-09) ; scripts JavaScript dans les méthodes (risque de sécurité,
  résultats non reproductibles, contraire à UC-11) ; tables SQL générées par type (migrations lourdes à chaque
  modification de méthode).
- Conséquences : un nouveau champ ne demande aucune migration ; les valeurs sont stockées en JSON et validées par le
  noyau. Les calculs (UC-11) étendront le langage de conditions en expressions déclaratives.

## ADR-0004 — API interne unique, validée, partagée par l'interface et les tests

- Date : 2026-09-26 · Statut : **Proposée**
- Décision : un seul canal IPC (`pos:invoke`) ; contrat par module (`src/core/contracts/api/*.ts`) avec schémas zod ;
  erreurs à codes stables ; notifications après validation des transactions.
- Conséquences : frontière de confiance unique (sécurité, futures permissions UC-36, extensions UC-38) ; les tests
  d'intégration appellent exactement la même API que l'interface ; un futur serveur de collaboration peut exposer
  le même contrat.

## ADR-0005 — Historique en ajout seul et propositions soumises à validation humaine

- Date : 2026-09-26 · Statut : **Proposée**
- Décision : table `events` protégée par déclencheurs SQL (ni modification ni suppression) ; chaque écriture et son
  événement sont dans la même transaction. Mécanisme générique de propositions (réunion, import, IA) : un objet
  officiel n'est créé qu'à l'acceptation explicite, avec provenance (`validatedBy`, `validatedAt`, `modified`).
- Conséquences : D-08 et UC-33/35/37 reposent sur le noyau, pas sur chaque module.
- Précision (2026-09-28, résolution technique RC-01, `coordination/REGISTRE_DECISIONS.md`) : le mécanisme de propositions
  est **disponible** ; il est **obligatoire pour les sorties d'IA** (D-08). Les écritures des connecteurs, imports,
  extensions et automatismes non IA sont autorisées par permission et politique explicites, exécutées par le noyau,
  tracées dans le même historique, réversibles quand c'est possible, opérations sensibles confirmées.

## ADR-0006 — Identifiants UUID v7 et références lisibles par projet

- Date : 2026-09-26 · Statut : **Proposée**
- Décision : identifiants générés localement, triables dans le temps (compatibles avec une fusion future, UC-42) ;
  référence lisible `<préfixe>-<n>` attribuée par projet et jamais réutilisée.

## ADR-0007 — Modules isolés et frontières vérifiées automatiquement

- Date : 2026-09-26 · Statut : **Proposée**
- Décision : chaque chantier possède un module backend (migrations `module.*`, API `module.*`), un module d'interface
  (`features/<module>`) et un fichier de contrat ; les registres sont pré-câblés par la coordination.
  `npm run lint:boundaries` interdit les dépendances entre modules et entre couches non autorisées.
- Conséquences : travail parallèle sans modification concurrente des mêmes fichiers.

## ADR-0008 — Journal SQLite en mode DELETE, synchronisation FULL

- Date : 2026-09-26 · Statut : **Proposée**
- Décision : privilégier la durabilité et la compatibilité avec les dossiers réseau plutôt que les performances
  d'écriture (non critiques à cette échelle). Le mode WAL reste possible plus tard pour un espace strictement local.
- Révision (2026-12-29, D-842) : journal en mode **TRUNCATE**. En DELETE, le retrait du journal n'était pas attendu sur le disque : une
  coupure de courant pouvait annuler les derniers gestes confirmés.

## ADR-0009 — Distribution provisoire : installateur NSIS par utilisateur, non signé

- Date : 2026-09-26 · Statut : **Proposée** (arbitrage A8)
- Décision : installation dans le profil utilisateur sans droits administrateur ; pas de signature de code ni de
  mise à jour automatique tant que la politique de distribution n'est pas décidée. Construction depuis le Cloud
  (Linux + Wine) ou depuis Windows ; vérification d'exécution sur un vrai Windows (`VERIFICATION_WINDOWS.md`).
- Conséquence : avertissement SmartScreen à l'installation.
- Suite (2026-09-28, R-24) : « Project OS » reste un nom provisoire de test ; le propriétaire choisira le nom définitif
  et tranchera la signature de l'installateur avant la diffusion ; aucun achat de certificat n'est lancé. Cette ADR
  reste proposée jusqu'à ce choix.

## ADR-0010 — Comptes et identité en espace d'équipe (chantier K, ADR-K1)

- Date : 2026-09-28 · Statut : **Acceptée** (choix technique réversible proposé par le chantier K, consigné par la
  coordination au moment C ; implémenté, intégré `93fd57f`). Détail : `git show 934b5fc74:docs/chantiers/K-collaboration.md`, ADR-K1.
- Décision : mode individuel inchangé (aucun compte, contrôle inactif) ; passage explicite en espace d'équipe, le
  compte du propriétaire reprend l'identifiant du profil du poste et reçoit un rôle copié du préréglage
  « Administrateur » ; compte = entité de l'espace, jamais supprimé ; en équipe, l'auteur de l'historique est le compte
  choisi sur le poste (choix propre au poste, jamais répliqué) ; aucun mot de passe, jeton ni empreinte dans l'espace ;
  retour au mode individuel conservant comptes, rôles et historique.
- Limites écrites : **aucune authentification locale** (quiconque accède aux fichiers ou choisit un compte sur le poste
  contourne le contrôle local) ; l'autorité réelle viendra du point de synchronisation (lot C3). Rattachement des
  ressources de charge aux comptes : proposition, R-12 ouverte.

## ADR-0011 — Permissions : catalogue déduit, portées, décision par union, refus par défaut (chantier K, ADR-K2)

- Date : 2026-09-28 · Statut : **Acceptée** (implémentée, intégrée `93fd57f`). Détail : fiche K, ADR-K2 ; RC-03.
- Décision : capacité = méthode d'API ; catalogue déduit ; précisions dans `src/core/access/**` seul ; règle par défaut
  (espace, écriture) ; permission = sélecteur (capacité, groupe, nature, toutes) × portée (espace, projet, type
  d'objet, objet) × règle facultative (`@moi`) ; rôle libre ; préréglages copiés ; attribution compte × rôle × (espace |
  projet) ; décision par union, refus par défaut, message qui dit ce qui manque ; point d'application `guardApi`
  (appels imbriqués compris) ; audit de chaque changement et de chaque refus ; anti-blocage de l'administration ;
  aperçu des permissions effectives. **Modèle de portée unique** (`intersectScope`, `scopeCovers`), repris par N (K-7).
- Précision consignée (revue du moment C) : « toutes les capacités » et le groupe `default` couvrent aussi les méthodes
  ajoutées plus tard (lecture de « permission explicite » de RC-03) ; le rôle administrateur créé au passage en équipe
  les reçoit donc d'office.
- Limites à corriger ou écrites : **élévation de privilèges** — la seule capacité de modifier un rôle ou d'attribuer un
  rôle permet aujourd'hui d'obtenir toute l'administration (revue du moment C, essais E1, E2) : à corriger en relance
  1 (on n'accorde que ce que l'on détient) ; cibles des identifiants propres à un module (crochet
  `resolveAccessTarget`, K-3) ; filtrage des listes (crochet `filterApiResult`, K-4) ; écritures des services au nom
  d'un connecteur, d'un import ou d'une extension (K-5, EC-44) ; `shell.openPath` et `shell.showItemInFolder` accordées
  par une lecture sur n'importe quelle portée.
- **Mise à jour (relances 1 à 3 intégrées `4f5f9b1`, moment C du 2026-09-28)** : anti-élévation (on n'accorde que ce
  que l'on détient) et administration toujours récupérable (le dernier détenteur de « toutes les capacités » ne peut
  ni se retirer ni se désactiver) ; cibles des identifiants propres aux modules (`resolveAccessTarget` : Documents par
  L, Réunions par la coordination, EC-43) ; filtrage des listes (`filterApiResult`) ; fichiers de l'espace contrôlés
  sur le chemin réel par la règle commune `relativeWithin` (`src/backend/util/paths.ts`) ; fichiers **sources** des
  méthodes qui copient un fichier choisi contrôlés comme des lectures ; historique d'un objet lisible pour une lecture
  limitée à un type, un objet ou `@moi` ; renommage d'un compte réservé à « toutes les capacités » seulement quand la
  règle `@moi` est en jeu (option (a)). Destinations d'export : refusées dans l'espace par une règle commune
  (`refuseInsideDirectory`, coordination, revue R3-K-2). Limites restantes : formes alternatives de chemin sous
  Windows (`\\localhost\C$\…`) et casse sous macOS classées hors de l'espace (R2-K-3) ; écritures des services au nom
  d'un connecteur, d'un import ou d'une extension (K-5, EC-44) ; tests des fichiers sources des 14 méthodes
  faits (mission 2 de K, `access-sources.test.ts`).

## ADR-0012 — Synchronisation : journal d'opérations propre au produit (chantier K, ADR-K3)

- Date : 2026-09-28 · Statut : **Acceptée en partie** : squelette intégré le 2026-09-28 (`88ffadc`, mission 2 de K) ;
  réplication (lots C3 à C5) non faite. Détail : fiche K, ADR-K3.
- Mise à jour du 2026-09-28 (mission 2 de K) : capture de l'appel d'API validé à `record()`, rejoué par le dispatcher
  sous le compte auteur (les jeux de modifications SQLite sont écartés : ils contournent les transitions et le contrôle
  d'accès, K-9) ; horodatage logique hybride dans `git show 6dc2c56e1^:src/core/sync` (retiré) ; point dans un processus séparé
  (`git show d6a61e2d8^:src/backend/sync-server` (retiré)), jeton de 24 caractères au moins dans le coffre du poste ; **HTTPS toujours exigé hors de
  la boucle locale** (décision de la coordination, M2-K-2) ; aucun identifiant de poste créé (proposition EC-46).
- Recommandation : journal d'opérations dérivé de l'historique, horodatage logique hybride, revalidation par
  l'autorité avec les mêmes services et la même décision d'accès, conflits présentés et arbitrés ; tables propres au
  poste jamais répliquées. Bibliothèques de réplication évaluées sur le papier, aucune adoptée (licences à vérifier).
  Hébergement : R-22 répondue le 2026-09-28 (choix de l'équipe, local ou cloud et exploitant ; aucun fournisseur
  imposé ; `conception/COLLABORATION.md` §3.1).

## ADR-0013 — Références lisibles créées hors ligne (chantier K, ADR-K4)

- Date : 2026-09-28 · Statut : **Proposée** (conception seulement). Détail : fiche K, ADR-K4.
- Recommandation : plages de numéros réservées par poste ; au-delà, référence provisoire marquée puis remplacée à la
  synchronisation (événement d'historique) ; l'identité reste l'UUID v7.

## ADR-0014 — Chiffrement de la copie locale (chantier K, ADR-K5)

- Date : 2026-09-28 · Statut : **Proposée** (conception seulement). Détail : fiche K, ADR-K5.
- Recommandation : s'appuyer sur le chiffrement du disque du poste ; clés et jetons dans le coffre du poste ; base
  chiffrée envisageable plus tard après revue de licence. Si la confidentialité devient une exigence, la décision
  revient au propriétaire.

## ADR-0015 — Formats : matrice prouvée par les tests, un adaptateur par dialecte (chantier L, ADR-L-1 à L-4)

- Date : 2026-09-28 · Statut : **Acceptée** (implémentée, intégrée `52659a8`). Détail : `git show 934b5fc74:docs/chantiers/L-formats.md`.
- Décision : une case « couverte » cite des tests portant la marque `formats:<format>:<opération>` ; matrice et écran
  produits par la même fonction ; matrice commitée comparée au rendu (`npm run formats:matrice`) ; emplacements ODF
  repérés par des signets (`pos:…`) ; règles d'emplacements et de sources réutilisées de `wordml.ts` et `sources.ts`,
  parcours XML propre à chaque dialecte, paquets par la couche commune `package.ts` ; fidélité F3 définie par une
  normalisation écrite en tête de `tests/unit/formats-bench.test.ts`.
- Limites : contrôle des preuves à renforcer (une marque dans un test désactivé ne doit pas suffire) et détection du
  contenu actif ODF à compléter (relance 1 de L) ; conservation des signets par LibreOffice et Word non vérifiée
  (recette).

## ADR-0016 — Fournisseurs et connecteurs réseau (chantier M, ADR-M1 à M6)

- Date : 2026-09-28 · Statut : **Acceptée** (choix techniques réversibles du chantier M, consignés par la coordination
  à son intégration ; implémentés, intégrés `9bb0309`). Détail : `git show 934b5fc74:docs/chantiers/M-fournisseurs.md`, ADR-M1 à M6.
- Décision : contrat « assistant » par protocole (compatible OpenAI, Anthropic, Gemini, Azure OpenAI), fournisseurs de
  R-27 décrits dans un catalogue, aucun modèle figé ; **un seul transport HTTP borné** (`boundedFetch`,
  `src/core/providers/transport.ts` : délai sur l'échange entier, taille bornée, redirections jamais suivies) et
  masquage des secrets (`scrubSecrets`), communs à tout client HTTP du produit (fonction `TECH.transport-http`) ; état
  d'un fournisseur ou d'un connecteur justifié par un test nommé, jamais « vérifié sur un compte réel » sans recette ;
  activation seulement après un test réussi du réglage courant et un accord explicite tracé ; envoi d'un assistant =
  aperçu exact confirmé, sorties en propositions (RC-01) ; transport WebDAV du moteur de synchronisation existant,
  application en deux temps et remise en état ; politique d'écriture RC-04 (confirmation par défaut, opérations
  sensibles toujours confirmées) ; secrets par la vue `ctx.secrets`, liés à l'origine (et à l'identifiant WebDAV) : un
  secret n'est jamais envoyé à une autre origine (relance 2, R1-M-1).
- Limites : serveur WebDAV sans ETag (fenêtre de concurrence réduite, remise en état sans condition) ; masquage par
  motifs ; coffre réel (`safeStorage`), serveurs et fournisseurs réels, Windows : non vérifiés.

## ADR-0017 — Extensions qui exécutent du code : isolation par la plateforme, courtier, signature (chantier N, ADR-N1 à N5)

- Date : 2026-09-28 · Statut : **Acceptée** (choix techniques réversibles du chantier N, consignés par la coordination
  à son intégration ; implémentés, intégrés `f28752b`). Détail : `git show 934b5fc74:docs/chantiers/N-extensions-code.md`, ADR-N1 à N5.
- Décision : chaque exécution dans un processus de rendu Chromium dédié, en bac à sable, **vérifié avant l'envoi du
  code** par une sonde comparée au processus principal (Linux : seccomp, espaces pid, user et net, racine de fichiers
  distincte ; options affaiblissantes et root refusés) ; échec explicite sans repli (RC-02) ; Windows et macOS non
  activés avant recette ; courtier de capacités (jeton par exécution, vérification à chaque appel, lectures par le
  dispatcher et le contrôle de K, réponse unique pour un objet absent ou hors portée, limites de durée, mémoire, débit,
  appels, exécutions simultanées) ; portée des accords = modèle de K (`AccessScope`, CH-35 résolu) ; accords retirés à
  la désinstallation ; à une mise à jour, gardés sans reconfirmation **seulement** si la version en service est signée
  valide avec la même empreinte de clé que le paquet, ou pour un paquet identique ; une première signature ou une
  version non signée exige une reconfirmation explicite ; une version sans code retire les accords (décisions de la
  coordination au titre de R-29, relances 2 à 4 ; revues R2-N-1, R3-N-1) ; manifeste étendu de façon additive ; signature Ed25519 (identité et intégrité, jamais une autorisation),
  politique d'espace réappliquée à chaque exécution ; aucune dépendance nouvelle (QuickJS évalué, non adopté ;
  `vm2`, `isolated-vm`, `node:vm` refusés comme frontière).
- Écart accepté (N-5) : Chromium ne crée pas d'espace de montage propre au processus de rendu ; la racine de fichiers
  est contrôlée à la place (mesuré ; rejoué par la coordination avec un utilisateur non root).
- Branchement : l'hôte isolé est branché dans `src/main/main.ts` par la coordination (N-1) et arrêté à la fermeture de
  la fenêtre principale et de l'application.
- Limites : évasion par code natif non essayée (lot X4) ; bac à sable setuid non pris en charge par la sonde ;
  Windows : non vérifié.
- Mise à jour du 2026-09-28 (mission 2 de N, ADR-N6, intégrée `cae2bcd`) : lot X3, partie 1 : écritures en propositions de
  création par `proposals.create` (source « extension » fixée par le courtier ; aucune modification ni suppression) ;
  `files.choose` par le dialogue du système (le code ne désigne aucun chemin ; pseudo-fichiers, espace ouvert et espaces
  récents refusés) ; `network.hosts` : HTTPS, adresse résolue contrôlée à la connexion (`addresses.ts`, fichier unique),
  aucun mandataire ni identifiant de l'application, réseau local seulement sur accord explicite par origine ; durée
  d'exécution suspendue pendant le choix d'un fichier ; plafond des accords par la politique (`scopeContains` de K).

## ADR-0018 — Enregistrements et transcription selon R-31 (chantier M, ADR-M7 à M10)

- Date : 2026-09-28 · Statut : **Acceptée** (choix techniques réversibles du chantier M, consignés par la coordination
  à son intégration ; implémentés, intégrés `911ff8a`). Détail : `git show 934b5fc74:docs/chantiers/M-fournisseurs.md`, ADR-M7 à M10.
- Décision : module `recordings` à tables propres (`recordings.0001_init`) ; audio copié sous `files/recordings/<réunion>/`
  par `copyFileAtomic` (flux, empreinte, taille maximale) ; accord d'enregistrement par réunion et accord d'envoi à
  chaque envoi, tracés ; l'envoi externe passe par `providers.transcribe` (dispatcher), qui exige un jeton d'accord à
  usage unique et à durée limitée, lié à l'enregistrement, à la réunion et au moteur ; aucun envoi tant que l'accord
  d'enregistrement est retiré (suite de R-31) ; conservation de l'audio et de la transcription en deux règles
  séparées, **sans durée par défaut**, appliquées explicitement avec aperçu et trace ; transcription effacée écrasée
  dans la base (effacement sécurisé de la coordination) ; extraction d'actions par l'assistant P5 en propositions du
  noyau (D2-6), textes longs découpés ; moteur local seulement « conçu ».
- Limites : capture du micro et panneau de réunion hors mission ; moteur local réel (mission 3, revue de licence) ;
  fichier audio supprimé par le système de fichiers (octets non écrasés) ; une sauvegarde déjà faite n'est pas modifiée ;
  méthodes `recordings.*` sous la règle d'accès par défaut jusqu'aux précisions de K (D2-10 révisée).

## ADR-0019 — Contrat de méthode au format 2 : lecteur unique, deux juges, deux accès (Studio, lot SM-13)

- Date : 2026-11-10 · Statut : **Proposée, provisoire jusqu'à SM-34** (ARB-R-11) : le format 2 reste révisable (SM-28) ; aucune
  version au format 2 n'est publiée dans un espace réel avant la livraison. Décisions du propriétaire appliquées : D-133,
  D-139 (Q-FORMAT, Q-VALIDATIONS, Q-RELAIS), D-145. Détail et preuves : `git show 934b5fc74:docs/chantiers/SM-13-STUDIO-CONTRAT-V2.md`.
- **Format** : `formatVersion` 2 du format « project-os/method », **facultatif**. `src/core/contracts/method-v2.ts` le bâtit
  **par extension** des pièces du format 1 (`.extend`, options des unions) : aucune pièce n'est recopiée, les messages des
  parties communes sont les mêmes. Le format 1 ne change ni de comportement ni de message ; `METHOD_FORMAT_VERSION` reste 1
  et veut dire « v1 » ; `METHOD_FORMAT_VERSION_MAX` (2) est le plus grand numéro lu. Membres neufs, tous facultatifs, objets
  stricts, aucune donnée de présentation : `projectCriticality`, `durationUnit` (`calendar` ou `work` ; absent : jours du
  calendrier), `deliverableCategories`, `deliverables`, `expectedMeetings`, `conditionalRules` ; étape : `color`, `points[]` ;
  sortie, clôture et point : `id`, `description`, `level`, `appliesByDefault` ; prérequis : `id`. Deux niveaux de point
  seulement (« pour information », « obligatoire ») ; une sortie et la clôture sont toujours « obligatoires » ; l'exception
  justifiée (`derogable`) reste un réglage de chaque point. `at_least` (rang de l'option, jamais traduit en `in`, ARB-I-13) et
  `point` n'existent que dans le « Si » d'une règle de la méthode. Un point n'est visé que par « est ajouté » ou « est retiré »,
  et jamais s'il est lu par une condition de règle (ARB-I-07 : ce dernier contrôle est celui de SM-24). **Aucune borne de
  taille dans un schéma** : les bornes vivent à l'écriture (`METHOD_WRITE_LIMITS`), une version enregistrée reste lisible.
  Le type `MethodDefinition` est un seul type structurel (forme du format 2, `formatVersion` 1 ou 2).
- **Lecteur unique** (`src/core/domain/method-reader.ts`, ARB-R-06, ARB-I-14) : seul endroit qui choisit le schéma et qui
  appelle `.safeParse` sur un schéma de méthode. (a) format de méthode et numéro entier supérieur au maximum lu : phrase unique,
  seule ; (b) numéro 2 : schéma v2 — une clé inconnue, à toute profondeur : phrase unique, seule ; toute autre faute : problèmes
  ordinaires ; (c) tout le reste (1, absent, 0, texte, autre format, entrée qui n'est pas un objet) : schéma v1, messages
  inchangés. **Clé inconnue** : clé qu'aucune forme admise à cet endroit ne connaît ; dans une union, une clé connue d'une
  autre option est une faute ordinaire. La réponse est demandée au schéma (clés signalées par zod, puis formes du schéma à ce
  chemin), jamais par un parcours de l'entrée. Phrase unique (ARB-I-24) : « Cette méthode a été créée par une version plus
  récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié. » ; elle va avec un marqueur stable
  (`unknownFormat`) que les appelants lisent, et avec une ligne au journal technique du poste (`METHOD_FORMAT_UNKNOWN` : code,
  méthode d'API, clé et version ; jamais au rejeu, jamais pour `methods.validate`, jamais pour une définition seulement mal formée).
- **Deux juges** : « tel que déclaré » (`validateMethodDefinition` : import, bibliothèque, fichier de méthode, fichier du projet,
  publication, méthodes fournies, configuration des risques et du budget, copie partielle) garde la définition telle qu'elle se
  déclare ; le juge d'un brouillon (`validateMethodDraft`, `readDraft` : `createDraft`, `updateDraft`, `methods.validate`,
  insertion depuis un pack) admet qu'un brouillon déclaré 1 porte un membre neuf, car un écran n'a pas à connaître le numéro de
  format. `method-validation.ts` ne garde que la cohérence croisée (identifiant en double tous genres confondus, références
  cassées, cibles d'effets ; messages par libellé, jamais par identifiant) et les bornes.
- **Forme minimale** (ARB-R-01, « la plus ancienne forme qui suffit ») : à l'écriture d'un brouillon et sur toute définition
  construite (document reçu, copie, nouvelle version), à l'appel local comme au rejeu (fonction pure). **Liste fermée** des
  membres retirés parce qu'égaux à l'absence : tableaux vides `deliverableCategories`, `deliverables`, `expectedMeetings`,
  `conditionalRules`, `points` vide d'une étape, `durationUnit: 'calendar'`. Puis `formatVersion` 2 s'il reste un membre neuf à
  une profondeur quelconque (demandé au schéma), sinon 1. Rien d'autre n'est touché. Une copie de v1 reste v1 ; une v1 importée
  « déclarée 2 » est gardée telle quelle, sa copie est une v1.
  **Remplacé pour l'écriture d'un brouillon** (STU-05, audit du 21/12/2026) : le numéro de format n'est plus le plus ancien qui
  suffit. Tout brouillon créé ou enregistré (page vide, copie, nouvelle version, assistant) est écrit au format 2 par
  `toFormat2` (`core/domain/method-convert.ts`), et un ancien brouillon encore au format 1 l'est à sa publication, pour qu'une
  méthode soit toujours signable (ADR-0030). La liste fermée des membres retirés ci-dessus vaut toujours. Restent telles quelles :
  les versions publiées, les méthodes importées et les méthodes fournies.
- **Deux accès** : la **définition stockée** sert l'API, le Studio, la copie, l'export, l'empreinte et la reconnaissance d'un
  import identique — jamais complétée de valeurs par défaut, jamais réécrite à la lecture ; à la lecture d'une version
  enregistrée, seul un numéro de format plus récent est refusé (aucune structure rejugée). Le **modèle interprété**
  (`interpretMethod`, `MethodService.model`) est réservé au moteur : valeurs par défaut du format 2 (une sortie v1 est un point
  « obligatoire » qui garde son exception et son décideur ; ni document, ni réunion, ni règle, ni criticité ; jours du
  calendrier) ; il porte la définition sans la copier, n'est jamais rendu par l'API. Aucun service du moteur ne le lit encore.
- **Identifiants** (`src/core/studio/ids.ts`, ARB-I-12) : opaques, tirés au hasard, jamais d'un libellé ; conformes à
  `KEY_PATTERN`, 64 signes au plus, préfixe de genre (`doc_`, `reu_`, `pt_`, `regle_`, `cat_`, `pre_`) ; uniques dans toute la
  méthode, tous genres confondus (le plus strict, relâchable sans casse jusqu'à SM-34).
- **Fichier de méthode** : enveloppe 1 pour une méthode au format 1 (octet pour octet comme avant), enveloppe 2 pour une méthode
  au format 2 (mêmes membres ; SM-18 l'étend) ; enveloppe et définition s'accordent ; un poste d'avant le Studio refuse
  l'enveloppe 2 par son message existant. **Fichier du projet** : reste au format 2 ; une méthode d'un format inconnu de ce
  poste y est refusée « version plus récente », une méthode seulement mal formée reste refusée comme avant, une méthode v2
  hors bornes est reprise « à vérifier ». **Aucune migration** : la définition est un texte JSON ; `core.0015` reste libre.
- **Ajouts réservés** (forme fixée ici, **inscrits par le lot qui les exécute**, un commit de contrat à la fois ; écart au plan
  §3.4 tranché au lancement, D-188) — tous portent un identifiant d'élément (`MethodElementIdSchema` de `method-v2.ts`) :

  | Ajout | Forme | Lot | Stockage | Inventaires à tenir par ce lot |
  |---|---|---|---|---|
  | `phases.decide.pointKey` | identifiant d'un point, facultatif (absent : sortie de l'étape) | SM-14 | `milestone_decisions.point_key` (migration de SM-14) | `api/core.ts` |
  | `items.create.methodElement`, `items.update.methodElement` | identifiant d'un document attendu, facultatif | SM-17 | `items.method_element` (migration de SM-17) | `api/core.ts`, `entities.ts`, `catalog.ts`, `access.test.ts`, `recovery-fields.ts`, `f3b-garde-inventaire` |
  | `projects.obligations` | lecture : obligations calculées d'un projet | SM-17 | aucun (calculé à la lecture) | les mêmes que ci-dessus |
  | `meetings.schedule.methodElement` | identifiant d'une réunion attendue, facultatif | SM-20 | colonne du module Réunions | `api/meetings.ts`, `meetings/index.ts` |
  | `studio.diff` | lecture : différences entre deux versions, par identifiant | SM-16 | aucun | `api/studio.ts`, `access.test.ts`, `recovery-fields.ts`, `f3b-garde-inventaire` |
  | champs de `MigrationPlan` pour les membres neufs | à écrire par SM-26 sur ce contrat | SM-26 | aucun | `entities.ts` |

- **R-ANCIEN** (déduite par lecture, non simulée) : mettre à jour le point d'abord, puis tous les postes. Un point ou un poste
  sans ce lot refuse toute opération qui porte une définition au format 2 (schéma v1 strict) et tient pour invalide un fichier
  du projet dont la méthode est au format 2 ; un poste d'avant le Studio refuse l'espace et le fichier par ses migrations.
- Limites : aucune règle d'exécution d'un membre neuf n'est portée ici (points multiples et niveaux : SM-14 ; criticité : SM-15 ;
  documents attendus : SM-17 ; réunions attendues : SM-20 ; règles de la méthode : SM-22 ; contrôles « à vérifier » : SM-24 ;
  changement de version : SM-26 ; jours de travail : SM-33) ; « validé avec réserves » n'est pas distingué de « accordé » dans
  `point.is` (révisable par SM-28) ; une version enregistrée d'un format plus récent bloque l'export complet et l'aperçu
  d'import d'un fichier de la même méthode (Demande L3 de la fiche).

## ADR-0020 — Points de validation : plusieurs par étape, deux niveaux, exception par point (Studio, lot SM-14)

- **Contexte** : le contrat de méthode au format 2 (ADR-0019) porte des points de validation et une couleur d'étape, mais le moteur
  ne lisait que la sortie d'étape et la clôture. Réponse du propriétaire (D-139 Q-VALIDATIONS) : « je vois pas trop la différence s'il
  est obligatoire et qu'il n'est pas présent il est forcément bloquant » → **deux niveaux seulement**.
- **Décision** : un point de validation d'étape a deux niveaux. **« Pour information »** n'arrête rien : ses prérequis sont évalués et
  montrés, jamais bloquants, il n'a pas d'exception justifiée. **« Obligatoire »** : la sortie de l'étape est refusée tant que le
  point n'est pas décidé (validé, validé avec réserves ou passé par exception justifiée ; « refusé » ne le satisfait pas) ; sa décision
  suit les règles d'une sortie, l'exception justifiée selon **le réglage du point**. L'exception de la **sortie** ne couvre que les
  prérequis de la sortie : un point obligatoire manquant ne se contourne jamais par elle. Les sorties et clôtures des méthodes
  existantes sont des points « obligatoires » qui gardent leur réglage : rien ne change pour un projet existant. « Bloquant » n'est
  plus un niveau : c'est la gravité d'un problème de contrôle.
- **Mécanisme** : `phases.decide` reçoit `pointKey` (facultatif ; absent : décision de la sortie, comme avant). L'état d'un point est sa
  **dernière** décision ; l'historique garde toutes les autres (table en ajout seul). Migration **`core.0015_decision_point_key`** :
  colonne facultative `milestone_decisions.point_key`, nulle pour l'existant, à sens unique. Le moteur lit les niveaux par le modèle
  interprété (`methods.model`), jamais par la forme stockée ; les fonctions pures sont dans `domain/phases.ts` (`pointState`,
  `missingRequiredPoints`, `evaluatePoint`). La vue `phases.overview` porte `points` et `missingPoints` (vides sans point) ;
  `canApprove` de la sortie est faux tant qu'un point obligatoire manque. Le service d'accès filtre `points[].checks` comme `checks`
  (un compte à lecture partielle ne lit ni titre ni nombre d'un élément qu'il ne lit pas).
- **Clôture** : le décideur attendu (`closure.deciderRole`) est lu pour information, comme celui d'une sortie : une clôture décidée par
  une autre personne est acceptée, la ligne du Journal le dit (seul changement de comportement des méthodes fournies qui déclarent
  un décideur de clôture : une phrase de plus).
- **Studio** : le panneau d'étape édite les points (`StepPoints.tsx` : ajouter, retirer, monter, descendre, niveau, description,
  prérequis par `MilestoneEditor`) et la couleur de l'étape, **toujours écrite avec son nom** (huit couleurs de départ génériques).
  Un point neuf est « obligatoire » par défaut [P, réversible]. Passer un point à « pour information » est refusé tant qu'un document
  obligatoire le demande ; la vérification le dit bloquant (`crossCheckV2`).
- **Limites** : « demandé » = décision et prérequis du point ; documents et réunions attendus s'y brancheront (SM-17, SM-20), les règles
  de la méthode qui ajoutent ou retirent un point (SM-22, `appliesByDefault`), le changement de version d'un projet qui a des points
  (SM-26). Un poste ou un point sans ce lot refuse `pointKey` (schéma strict) et l'espace par ses migrations : mettre à jour le point
  d'abord. `phases.decide` rejoué sur un autre poste enregistre l'heure du rejeu (comportement existant de la table).

## ADR-0021 — Documents attendus : documents nommés, catégories, « fourni » (Studio, lot SM-17)

- **Contexte** : le contrat de méthode au format 2 (ADR-0019) porte des documents attendus (`deliverables`, `deliverableCategories`),
  mais aucun service ne les lisait. Réponse du propriétaire (D-139 Q-FOURNI) : « Non, seul un document réussi » ; le Kanban ne fait
  jamais avancer le projet (D-66, D-69) ; la création du projet garde ses deux temps (ARB-R-05).
- **Décision** : les obligations se **calculent**, jamais stockées. `domain/obligations.ts` (pur) lit le modèle interprété et les
  éléments du projet. Un document est **fourni** quand un élément qui le porte (`items.method_element`) est dans un état de catégorie
  « fait » ; « Abandonné » et « Annulé », « Terminé » du Kanban et l'archivage d'une carte ne comptent jamais. Un document obligatoire
  est contrôlé **au point qui le demande**, sinon **à la sortie** de l'étape, ou **à la clôture** (`phase` nulle) ; une étape sans sortie
  ni point : rappel à l'écran seulement [P]. Les versions publiées gardent leur règle : une v1 n'a aucun document attendu.
- **Mécanisme** : un seul prérequis de plus, « Documents obligatoires fournis », de la forme d'un prérequis de la méthode : refus de
  passage, exception justifiée selon le réglage du point, historique (`checks` gardés avec la décision). Il déclare sa couverture
  (`kind: 'deliverables'`) : le filtre existant du service d'accès le recompte sur les éléments lus (phrase unique), sans toucher
  `access/service.ts`. Migration **`core.0016_item_method_element`** : colonne facultative, à sens unique. `items.create` reçoit
  `methodElement` (refusé si la méthode du projet ne demande pas ce document, ou avec une autre sorte d'élément) : « Créer ce document ».
- **Studio** : `StepDeliverables.tsx` (panneau d'étape et fin du projet) sur `studio/deliverable-editing.ts` ; « obligatoire » refusé sur
  un point « pour information » (ARB-I-08) ; retrait refusé si une règle de la méthode cite le document.
- **Limites** : une sorte d'élément sans cycle d'états ne peut jamais fournir un document ; rattacher un élément existant, les
  obligations nées de règles (SM-22), les réunions attendues (SM-20) et le changement de version d'un projet (SM-26) restent à faire.

## ADR-0022 — Fichier de méthode v2 : enveloppe complète, aperçu « Ce qui change », collisions par identité (Studio, lot SM-18)

- **Contexte** : le fichier de méthode (`project-os/method-pack`) ne portait que la définition. Depuis SM-11, l'identité d'une méthode
  (`method_uid`), sa filiation, la note de version et « À quels projets » sont des colonnes de la version, hors définition (leur
  place dans la définition changerait l'empreinte et ferait passer toute copie au format 2). Un export n'en emportait rien et un import
  n'avait ni aperçu de ce qui change, ni moyen de reconnaître une nouvelle version d'une méthode déjà présente.
- **Décision** : une méthode au format 2 s'exporte en **enveloppe 2** : `requires` (format de méthode, modules), `methodChecksum`
  (l'empreinte de la version stockée), `release` (date, note), `about.appliesTo`, `lineage` (identité, filiation), `dependencies`
  (modèles de documents par empreinte) et `checksum`, **l'empreinte de toute l'enveloppe** : une note ou un nom retouchés à la main sont
  refusés comme une définition retouchée (« Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. »).
  L'enveloppe 1 (méthode au format 1) est **inchangée à l'octet**. Le nom de la personne qui exporte reste `author` dans les deux, vide
  avec « Exporter sans mon nom » ; aucun texte ne promet « aucun nom ».
- **Import**, dans l'ordre : taille, JSON, garde d'entrée, version (enveloppe ou format de méthode plus récents : la phrase unique
  d'ARB-I-24), empreinte, définition par le lecteur, modules exigés (inconnus : « à vérifier », leur configuration est gardée),
  dépendances (modèle absent : « à vérifier » ; modèle présent avec une autre empreinte : bloquant, §22), collisions, zéro bloquant,
  aperçu « Ce qui change » (SM-16 : `diffMethods` contre la version précédente de la même méthode), écriture en **une transaction**.
  Un import refusé n'écrit rien ; il laisse une ligne au journal technique : `METHOD_FORMAT_UNKNOWN` (format plus récent) ou
  `METHOD_IMPORT_REFUSED` (autre refus de contenu), avec la seule méthode d'API.
- **Collisions** : même clé, même version, même contenu : rien ; autre contenu ou brouillon : refus, clé de remplacement proposée ;
  même clé, version absente, **même identité** : nouvelle version de la méthode existante ; **autre identité** : autre méthode, une autre
  clé est à choisir ; identité absente d'un côté : règle d'avant (par clé et version) ; identité déjà portée par une autre clé de
  l'espace : refus. `builtin.` et `pret.` : inchangé. Aucune version n'est jamais remplacée.
- **Écriture** : un fichier v1 (ou sans origine) s'écrit par `methods.importDefinition`, comme avant. Un fichier qui porte l'origine de la
  méthode s'écrit par un `INSERT` de `studio/packs.ts` qui pose identité, filiation, note et « À quels projets » : le déclencheur
  d'immuabilité interdit de les poser après l'insertion d'une version publiée, et `methods.importDefinition` ne les reçoit pas.
  **Locale, non répliquée** : l'écran le dit (« sur ce poste seulement ») ; une provenance facultative de `methods.importDefinition`
  (Demande D1 de SM-18) la remplacera.
- **Contrat** : aucune méthode d'API neuve. `PackPreview` reçoit des membres facultatifs (`envelope`, `note`, `appliesTo`,
  `carriesOrigin`, `collision`, `changes`, `previous`, `warnings`) ; l'identité ne sort jamais du serveur.
- **Limites** : un poste sans ce lot refuse l'enveloppe 2 par son message « version plus récente » (R-ANCIEN) et lit un fichier v1 comme
  avant ; un fichier v1 ne porte ni identité, ni note, ni « À quels projets » ; le modèle de document lui-même n'est pas transporté
  (SM-19) ; une identité portée par une autre clé de l'espace n'est pas renommable ici.

## ADR-0023 — Réunions attendues : « tenue », contrôle des présences en option (Studio, lot SM-20)

- **Contexte** : le contrat de méthode au format 2 (ADR-0019) porte des réunions attendues (`expectedMeetings`) que aucun service ne
  lisait. ARB-I-09 (réponse D-139 Q-FOURNI) : une réunion attendue compte quand elle a eu lieu (« tenue »), comme seul un document réussi
  compte. ARB-R-30 : le contrôle des présences devient une option de la méthode, active par défaut. D-195 : `obligations.ts` est la fonction
  unique des attendus.
- **Décision** : `domain/obligations.ts` est **étendu**, sans second parcours : `checkpointOf` (point cité, sortie, clôture, rappel) sert
  aux documents et aux réunions. Une réunion est **tenue** quand un élément de sorte « réunion » qui la porte (`items.method_element`, colonne
  de `core.0016` : **aucune migration**) est dans un état de catégorie « fait » ; « annulée », planifiée, supprimée, « Terminé » du Kanban et
  l'archivage ne comptent jamais. Un seul prérequis de plus, « Réunions obligatoires tenues », de la forme de « Documents obligatoires
  fournis » : refus, exception justifiée selon le point, historique ; couverture `kind: 'meetings'` pour la lecture partielle.
  `items.create` accepte l'identifiant d'une réunion attendue (sorte de trait « réunion »). Les versions publiées gardent leur règle.
- **Option des présences** [P] : `modules.meetings.attendanceCheck` (booléen) ; absente ou vraie : contrôle actif (`meetings/service.ts`
  `assertClosureAllowed`) ; fausse : une réunion se termine sans qualifier les présences. Bloc invalide : configuration par défaut, donc
  contrôle actif.
- **Studio** : `StepMeetings.tsx` sur `studio/meeting-editing.ts` ; case des présences dans le panneau de la première étape ;
  « Réunions à tenir » (`ExpectedMeetings.tsx`) dans l'étape et la clôture du projet.
- **Limites** : « Planifier cette réunion » crée l'élément sans l'ordre du jour type (`meetings.schedule` ne reçoit pas `methodElement` : Demande D1) ;
  une sorte « réunion » sans état « fait » ne peut jamais être tenue (contrôle à la publication : Demande D4) ; règles (SM-22) et changement de
  version d'un projet (SM-26) restent à faire.

## ADR-0024 — Modèle de document d'un document attendu, et modèles après copie de la méthode (Studio, lot SM-19)

- **Contexte** : un modèle documentaire est associé à une méthode (`method_key`) et à une sorte ; la génération refusait tout projet dont la
  méthode n'était pas exactement celle du modèle (`project.methodKey !== t.method_key`). Un projet passé à une copie de sa méthode
  (stu-T4) perdait donc ses modèles. Par ailleurs rien ne reliait un modèle à un document attendu (SM-17), et l'export (SM-18)
  prenait « la plus grande version » parmi tous les modèles d'une sorte sans critère entre modèles.
- **Décision (modèle hérité, ARB-E-06)** : un modèle associé à la méthode K sert aussi les projets dont la méthode descend de K par
  `derived_from_key` (parent direct ou ancêtre), si la sorte existe avec l'usage « document » dans la version du projet. C'est une
  **lecture** (`serving` du service, fonction pure `templateServes`) : aucun modèle copié, aucun effacé ; le document généré garde le
  modèle d'origine. Sans filiation, le refus est celui d'avant, mêmes phrases ; le sens est de l'origine vers la copie. L'écran de
  génération liste les modèles du projet (`documents.listTemplates { projectId }`) et dit « Modèle de la méthode d’origine « ‹nom› » ».
- **Décision (lien, ARB-R-16)** : le lien modèle ↔ document attendu est la table `document_template_links` du module Documents
  (migration `documents.0005`, sens unique, propre au poste) ; il n'entre jamais dans la définition (`method.ts`, `method-v2.ts`
  inchangés). La clé de méthode et la sorte doivent concorder ; un document attendu a au plus un modèle. Une méthode d'API neuve,
  `documents.setDeliverableTemplate`, et des membres facultatifs de `TemplateSummary` (`deliverables`, `inheritedFrom`).
- **Décision (transport, constat 2 de D-196)** : `PackDependency.deliverable` facultatif. **L'empreinte qui fait foi d'un modèle est
  celle de sa dernière version publiée**, à l'export comme à l'import (proposition réversible, à ratifier). Export : un document relié
  porte la dernière version du modèle relié ; sans lien, par sorte, le modèle publié en dernier (puis l'identifiant : ordre total).
  Import : égale à la dernière version d'un modèle de la sorte, rien ; à une version plus ancienne, « à vérifier » ; à aucune version
  publiée, bloquant ; un `deliverable` absent du fichier ou d'une autre sorte rend le fichier incohérent (bloquant). L'import n'écrit
  ni modèle ni lien. Un export sans lien reste identique à celui de SM-18.
- **Limites** : le lien n'est pas écrit par le relais entre postes (table propre au poste, Demande D5) ; l'aperçu d'import ne dit pas
  encore « modèles à rattacher » ; la présélection du modèle d'un document attendu à « Créer ce document » n'est pas faite ; le contrôle
  de corruption de modèle à la publication reste à SM-24.

## ADR-0025 — Règles de la méthode « Si… alors… » : évaluation calculée, contradiction, obligation née après coup (Studio, lot SM-22)

- **Contexte** : le contrat de méthode au format 2 (ADR-0019) porte des règles (`conditionalRules` : condition `when`, effets `then`) qu'aucun
  service n'évaluait. D-139 Q-RETROACTIF (ARB-I-26) : garder le passé, rappeler ensuite. ARB-I-07 : un point lu par une condition n'est jamais
  visé. ARB-I-25 : « obligatoire » l'emporte. D-195 : `obligations.ts` est la fonction unique des attendus ; D-199 : SM-22 la tient seule.
- **Décision** : `domain/obligations.ts` est étendu, sans second parcours : `resolveRules(model, contexte)` rend, pour chaque élément visé,
  l'effet cumulé des règles (obligatoire, facultatif, ajouté, retiré, depuis quand, quelles règles, contradiction) ; `deliverableObligations`,
  `meetingObligations` et leurs `…Statuses` reçoivent ce résultat en paramètre **facultatif** (sans lui, ou sans règle : résultat identique
  à celui d'avant). L'évaluation est **pure et en lecture** : elle n'écrit rien, ne change ni l'étape ni une décision, et ne lit que des
  réponses et des décisions enregistrées (aucune cascade). Les obligations ne sont **jamais stockées** : aucune migration.
- **Contexte de règles** : réponses du projet, décisions enregistrées (la dernière fait foi ; « accordé » = validé ou validé avec réserves),
  étape courante, et, pour dater, l'historique des réponses lu aux événements `project updated` (`fields.<clé>`) du journal en ajout seul ;
  la valeur d'origine se reconstruit à rebours depuis la valeur courante.
- **Contradiction** : « obligatoire » l'emporte sur « facultatif » (ARB-I-25) ; [P] « ajouté » l'emporte sur « retiré », un élément rendu
  obligatoire par une règle n'est jamais retiré par une autre ; l'écran du Studio le dit (`possibleContradictions`).
- **Obligation née après coup** : un élément rendu obligatoire par une règle **après** la décision de son point de contrôle d'origine
  (`décidé < depuis quand`) passe au **prochain point** : le premier point obligatoire de l'étape courante qui s'applique et n'est pas décidé,
  sinon sa sortie, sinon la clôture [P]. Le prérequis dit « manquant, devenu obligatoire le ‹date› ». Historique inconnu : aucune date,
  rien n'est déplacé.
- **Points** : une règle peut ajouter ou retirer un point d'étape (jamais une sortie d'étape ni la clôture, jamais « obligatoire ») ;
  `stepPoints` du moteur rend les points effectifs ; une décision déjà prise sur un point retiré reste dans l'historique.
- **(J)** : une règle impossible à évaluer n'a aucun effet et écrit une ligne `RULE_UNEVALUABLE` (méthode et nombre seulement, une fois par
  règle et par projet) au journal technique.
- **Studio** : `RulesEditor.tsx` et `RuleSentence.tsx` sur `studio/rule-editing.ts` et `studio/rule-templates.ts` (six modèles génériques),
  sous « Champs du projet » ; retirer une question lue par une règle est refusé à l'écran (`ProjectFieldsRules`).
- **Relance 1 (revue d'intégration g37)** : (1) le titre du projet est lu (`RuleContext.title`, passé par `PhaseService.ruleResolution`) ; sans titre
  donné, la règle qui le lit est impossible à évaluer (aucun effet) ; « Ajouter une condition » ne produit plus `title = ''` : première question
  à liste, sinon première question avec une valeur d'exemple de son type, sinon un point, sinon refus. (2) « Choisir un modèle » et « Dupliquer »
  passent par le contrôle d'édition (un point lu n'est jamais visé) ; le modèle « décision d'un point » ne propose pas un point déjà visé.
  (3) Une valeur de nombre ou de case est lue au type de la question (`coerceAnswer`) et écrite à ce type par l'éditeur ; une valeur de mauvais
  type est signalée (`ruleProblems`). (4) « Est ajouté » est « né après coup » comme « devient obligatoire » (`appliesSince`). (5) Un changement
  de version du projet (événement `project migrated`) date la règle ou l'élément absent de la version précédente (`versionChanges`) ; modèle
  précédent introuvable : l'instant du changement. (6) **Décision d'ORCH (réversible)** : « n'est pas » (`neq`) sur une réponse **absente** est
  **vrai**, comme pour les conditions de transition (une seule fonction d'évaluation, `evaluateCondition`) ; dit au guide. (7) La date
  « devenu obligatoire le » est le jour local.
- **Limites** : les écrans « Documents à fournir » et « Réunions à tenir » d'un projet calculent encore sans règles (Demande D4) ; le contrôle
  à la vérification d'un point lu puis visé relève de SM-24 ; une obligation devenue vraie par changement de version est datée de l'instant
  du changement (pas de la réponse qui l'a fait naître) ; une question rendue obligatoire est montrée mais ne bloque pas un passage (Demande D6).


## ADR-0026 — « Essayer ma méthode » par scénarios : un calcul pur qui lit `obligations.ts` (Studio, lot SM-23) — numéro proposé, ORCH le renumérote

- **Contexte** : l'essai d'avant (`trial.ts`) jouait des cartes en mémoire ; il ignorait étapes, points, documents et réunions attendus, et règles de la méthode (§21, parcours E10).
- **Décision [P, réversible]** : l'essai par scénarios est un **calcul pur** dans `core/studio/trial.ts` (`evaluateScenario`, `compareScenarios`) : un scénario = des réponses à la fiche du projet (`TrialScenario`), évalué comme un projet **vide, à sa première étape, sans décision ni date**. Les attendus viennent de `domain/obligations.ts` (`resolveRules`, `deliverableObligations`, `meetingObligations`, `pointApplies`), jamais recalculés (D-195). Les points ajoutés ou retirés par une règle de la méthode se lisent comme `PhaseService.stepPoints` du moteur ; la règle est répétée en trois lignes parce que le backend n'est pas importable par le noyau (Demande D2 de la fiche : la remonter dans le noyau).
- **Blocages** : dans un essai rien n'est fourni, tenu ni décidé ; tout point obligatoire qui s'applique, tout document obligatoire et toute réunion obligatoire contrôlés à un point, à une sortie ou à la clôture sont dits « Pour passer cette étape ». Un simple rappel (étape sans point) ne bloque jamais, comme le moteur.
- **Comparaison** : chaque scénario est comparé au premier ; seuls les écarts de présence (point, document, réunion) ou d'obligation (« obligatoire » contre « facultatif ») sont rendus, avec les règles de la méthode qui les expliquent. Trois scénarios au plus [P].
- **Écran** : `ScenarioCompare.tsx` (colonnes, régions nommées, recalcul synchrone par `useMemo`) dans la fenêtre « Essayer ma méthode », onglets « Scénarios » et « Cartes » ; l'essai des cartes est conservé. Une méthode sans étape, document ni réunion attendus n'a pas d'onglets (comportement d'avant). Aucun appel d'API, aucun stockage : prouvé par l'espion de pont (e2e) et `total_changes` (intégration).
- **Limites** : pas de décision ni de date (l'obligation née après coup ne se joue pas ici) ; prérequis propres à une étape non joués ; rien vu par une personne ni sous Windows.

## ADR-0027 — Assistant « Créer ma méthode » en 7 pages : définition construite par les fonctions d'édition (Studio, lot SM-25)

- **Statut** : proposé (numéro ADR-0027 : SM-23 a pris ADR-0026). **Date** : 2026-11-11.
- **Décision** : (1) `core/studio/wizard-model.ts` transforme les réponses (nom, « À quels projets », étapes, validations, documents, réunions, niveaux, modèles de règles) en `MethodDefinition` **sans nouvelle règle de construction** : il part de `buildGuidedDraft` puis appelle les fonctions d'édition livrées (`addStep`, `addPoint`, `addDeliverable`/`updateDeliverable`, `addMeeting`/`updateMeeting`, `setCriticality`, `ruleFromTemplate`/`addRule`) ; `minimalForm` rend la plus ancienne forme (v1 sans objet neuf, ARB-R-01). (2) La création est un **seul** `createDraft` avec `definition` et `appliesTo` (SM-11) : une erreur ne laisse aucun brouillon ; le client de l'assistant n'offre ni publication ni suppression. (3) L'assistant d'avant reste accessible sous « Préciser davantage », code et `phases: []` inchangés ; le client des deux assistants (`GUIDED_API`) vit dans `WizardPages.tsx`.
- **Propositions réversibles** : un point « obligatoire » par étape cochée, nom proposé « Validation de l’étape « ‹étape› » » ; un document ou une réunion est demandé pour le point de son étape, sinon pour sa sortie ; aucun niveau de criticité proposé d'office ; seuls les modèles « Criticité » et « Décision d’un point » sont offerts (les autres lisent une question que l'assistant ne crée pas) ; au moins une étape pour « Créer et essayer ma méthode ».
- **Étapes stables (relance 1)** : les validations, documents et réunions citent une étape par sa position ; `setStepsText` (`wizard-flow.ts`) réconcilie à chaque changement de la page 2 (lignes retrouvées par leur texte, renommage = même nombre de lignes changées, sinon retrait avec ce qui était rattaché, dit à l'écran) et décale les cibles des règles de la méthode.
- **Limites** : l'ouverture directe de l'essai à la création demande une retouche de `StudioPage.tsx` et `DraftEditor.tsx` (Demande D1) ; `CreatedMethod.tryNow` est déjà posé.

## ADR-0028 — Liste unique des contrôles avant publication : bloquants au noyau, « à vérifier » par la simulation (Studio, lot SM-24)

- **Contexte** : le plan (SM-24), TARGET §5.6 et le parcours E09 veulent une liste **unique** de problèmes, bloquants et « à vérifier ». Avant ce
  lot, les bloquants étaient les `Issue` de `validateMethodDefinition` / `validateMethodDraft` (+ la barre de publication) et les « à vérifier » les
  alertes `warning` de `simulateMethod` ; l'écran les réunit par `problemsFromReports`. Aucun contrôle ne regardait les étapes, les points,
  les documents ou les règles de la méthode comme un ensemble.
- **Décision** : (1) **Bloquants** : dans `crossCheck` / `crossCheckV2` (`domain/method-validation.ts`), un seul parcours des conditions
  (`conditionReads`, `domain/obligations.ts`) ; méthode vide (ARB-R-29), point lu puis visé (ARB-I-07, pas de cascade donc pas de cycle de règles),
  sorte sans état « fait » (ARB-I-08 (b)), point « pour information » qui demande un document ou une réunion qu'une règle peut rendre
  obligatoire (ARB-I-08 (c)). (2) **« À vérifier »** : `methodChecks` (`core/studio/milestone-editing.ts`), fonction pure en une passe, qui ne
  s'applique **qu'à une méthode portant au moins un objet neuf** (une v1 garde son comportement) ; elle réutilise `possibleContradictions`
  (SM-22) et `impossibleReasons` (`condition-analysis.ts`). (3) **Acheminement** : `milestoneProblems` les ajoute à ses résultats et la simulation les
  range déjà en alertes `warning` ; l'écran n'a rien à apprendre. (4) Un contrôle qui bloque la publication reste dans le noyau ; un contrôle qui
  ne bloque jamais reste hors de `validate`.
- **Seuil** : `STEP_COMPLEXITY_LIMIT` = 15 éléments par étape, valeur de départ [P], réglable.
- **Limites** : « point inaccessible » et « corruption de modèle » ne sont bloquants qu'avec deux correctifs hors du lot (barre de publication ;
  contrôle du service) : voir la fiche, Demandes DB et DC.

## ADR-0029 — Changer la version d’un projet : éléments restés derrière, décisions en ajout seul, obligation effective, comparaison (Studio, lot SM-26)

*(Numéro attribué par ORCH à l’intégration : ADR-0028 est pris par SM-24. Relance 1 : précisions ci-dessous, marquées « relance 1 ».)*

- **Contexte** : D-145 et Q-MIGRATION — avant « Passer à la version », les éléments NOUVEAUX restés derrière le projet (étape, document, réunion, point
  de validation) se tranchent un par un : « À compléter » ou « Non applicable : projet géré sous la version ‹x.y.z› », validé par le Responsable de
  projet, nom et date à l’historique ; la garde provisoire de SM-06 (ARB-I-05) n’était qu’un refus. D4 de SM-22 : les écrans « Documents à fournir » et
  « Réunions à tenir » calculaient sans les règles de la méthode, alors que le passage d’étape en tient compte.
- **Décision** :
  - *Liste.* `leftBehindOf(from, to, progression)` (pure, `domain/obligations.ts`) : une étape non passée placée avant l’étape en cours (ou à la suite
    quand plus aucune n’est en cours), un document, une réunion, un point neufs d’une étape déjà passée. Ce qui est devant le projet n’en fait pas partie.
    Le plan (`planMethodMigration`, quand le service donne la liste) n’est pas proposé tant qu’un élément n’est pas tranché ; il remplace la garde provisoire.
  - *Stockage.* Table `migration_resolutions` (migration `core.0017`, à sens unique, **ajout seul** : déclencheurs contre `UPDATE` et `DELETE`) : une ligne par
    décision (élément, décision, version d’origine, personne, date). La décision en vigueur est la dernière ligne d’une migration non annulée ; une reprise
    ajoute une ligne, la première n’est jamais effacée. La table est répliquée et portée par le fichier du projet (portée projet). **Les obligations ne
    sont toujours pas stockées** (ARB-R-05) : l’effet d’une décision est calculé à chaque lecture (`RuleResolution.leftBehind`).
  - *Effets.* « À compléter » : l’élément est attendu au PROCHAIN point (mécanisme « obligation née après coup » de SM-22, `nextCheckpoint`), rien n’est
    rouvert ; une étape « à compléter » passe à la décision de sortie de l’étape en cours (jamais rouverte ni rendue active, sauf R1 où elle devient
    l’étape en cours). « Non applicable » : l’élément ne s’applique pas à ce projet ; il compte comme fait à la clôture, dont le bilan porte, en lignes
    remplies, « Non applicable : projet géré sous la version ‹x.y.z› — validé par ‹nom› le ‹date› ».
  - *Qui valide.* [P] l’écriture est celle de `projects.migrate` (groupe « Projets » du catalogue : Responsable de projet, Administrateur) ; nom et date sont
    ceux de l’historique ; « repasser en À compléter » (`projects.resolveLeftBehind`) n’est accepté que de la personne qui a validé (comparaison des comptes).
  - *Retour arrière.* Les décisions sont écrites AVANT l’événement « migré » : le retour reste possible tant que rien d’autre n’est fait, identique y
    compris les dates prévues ; les lignes de la migration annulée sont gardées et ne comptent plus.
  - *Obligation effective (D4).* `phases.overview.expected` rend, pour chaque document et réunion attendus, l’obligation que lit le passage d’étape
    (`expectedObligationViews`, même fonction que le passage) et la date de naissance (changement de version ou règle) ; les deux écrans l’affichent et ne
    recalculent plus. Sans cette vue (réponse plus ancienne) : la méthode seule, comme avant.
  - *Impacts et comparaison.* `MigrationPlan.impacts` : phrases sur les documents et réunions qui deviennent obligatoires, facultatifs, apparaissent ou
    ne sont plus demandés pour ce projet (règles et réponses lues sur les deux versions) ; `domain/projects-compare.ts` (pur) et `ProjectsCompare.tsx` :
    deux projets, leurs attendus effectifs, et « ce qui change entre leurs versions » (SM-16) quand ils suivent la même méthode.
  - *Relance 1 (revue d'intégration g39).* [P], réversibles, décisions d'ORCH : (a) un élément déjà tranché (décision en vigueur) n'est jamais redemandé
    à un changement suivant ; une clé déjà tranchée envoyée dans `resolutions` est refusée (VALIDATION, rien écrit), la décision est reportée telle quelle
    — « la même personne » (D-145) ne se contourne plus ; (b) une étape « à compléter » rattrapée GARDE l'effet de sa décision pour ses documents et
    réunions : tout reste attendu jusqu'à fourniture (prochain point, puis clôture) ; (c) un élément EXISTANT qui devient obligatoire (ou applicable et
    obligatoire) à un changement alors que son point d'origine est déjà décidé est une obligation née après coup (par analogie avec Q-RETROACTIF) :
    datée du changement, demandée au prochain point, rien rouvert, dite dans « Ce qui change » avant le changement ; il n'a pas de tranche
    « non applicable » ; (d) « devenu obligatoire le » d'un élément repris en « à compléter » = date de la reprise ; (e) un projet sans ligne d'étape :
    « aucune ligne » vaut « toutes à venir » (la garde ne saute plus) ; (f) la colonne de compte de la table neuve s'appelle `decided_by_account_id`
    (comme `created_by_account_id`) et rejoint `ID_NOT_A_ROW` du contrôle du fichier du projet : sinon un fichier portant une décision était refusé ;
    (g) les décisions d'un même élément ont une date strictement croissante et un tri sans `rowid` (non répliqué).
  - *(J).* Un changement refusé écrit `MIGRATION_REFUSED` au journal technique (méthode d’API, clé@version, nombre) : jamais un libellé d’étape ou de document.
- **Contrats** : ajouts seulement (`MigrationPlan.leftBehind`, `toVerify`, `impacts` ; `projects.migrate` et `projects.migrationPlan` : `resolutions` ;
  `projects.resolutions`, `projects.resolveLeftBehind` ; `PhaseState.resolution` ; `PhaseOverview.expected`). Un logiciel plus ancien refuse les paramètres
  neufs (schéma strict) : mettre le point à jour d’abord, comme pour `toKey` (stu-C2).
- **Conséquences / limites** : les points de validation propres d’une étape rattrapée ne sont pas décidés après coup (Demande 1) ; le bilan montre les
  « non applicables » par des lignes de vérification, `ClosurePanel.tsx` n’étant pas modifié (Demande 2) ; « la même personne » est lue au compte (Demande 3) ;
  les essais SM-06 et SM-02 de la garde provisoire sont adaptés (elle est remplacée).

## ADR-0030 — Signature facultative du fichier de méthode : la clé et le jugement du fichier de projet, un membre `signature` de l’enveloppe 2 (Studio, lot SM-35) — numéro proposé, ORCH le renumérote

- **Statut** : proposé. **Date** : 2026-11-12. **Contexte** : le fichier de projet est signé par la clé du poste (F1B, Ed25519, `projectfile/signing-key`) ; un fichier de méthode (enveloppe 2, ADR-0022) voyage entre postes sans rien dire de son origine. Le plan SM-35 demande une signature **facultative**, sans second mécanisme.
- **Décision (proposée, réversible)** : (1) un membre facultatif `signature` de l’**enveloppe 2**, même forme que le fichier de projet, posé en dernier ; il couvre l’enveloppe entière sans lui-même (`signedMessage`, `checksum` compris) ; le `checksum` ne couvre pas le membre, donc un fichier signé et le même non signé ont le même code et la même empreinte de méthode ; un fichier sans membre est lu et écrit à l’octet comme avant. (2) L’enveloppe 1 reste inchangée et ne se signe pas (une méthode au format 1 : refus en français à l’export). (3) Export : case décochée par défaut, paramètre `sign` ; la clé est créée au premier geste qui signe (`ensureOwnSigner`). (4) Import et aperçu rejugent le fichier par `makeJudge` : non signé, de ce poste, reconnu, inconnu = importables et dits ; signature fausse ou personne qu’on ne reconnaît plus = refus en français, rien d’écrit, ligne `METHOD_IMPORT_REFUSED`. (5) Aucune écriture de reconnaissance depuis l’aperçu (Demande D4).
- **Exception d’isolement (à ratifier, Demande D1)** : les modules ne lisent que leurs clés du coffre (NOUVEAU-KLMN-10) ; la clé de signature vit sous `projectfile/`. `SHARED_SECRET_KEYS` (`backend-app.ts`) ouvre au module du Studio **cette seule clé entière** (`scopedSecrets(…, sharedKeys)`), utilisée par les seules fonctions de F1B ; un essai pose que rien d’autre n’est ouvert. *Autre* : un port de signature dans `ModuleContext`, ou deux méthodes d’API du module `projectfile` (plus étanche, mais touche l’API, le catalogue des droits et la réplication) — choix d’ORCH.
- **Conséquences / limites** : une installation plus ancienne refuse un fichier signé comme « mal formé » (schéma strict, comme tout membre ajouté) ; le domaine de signature est celui du fichier de projet (Demande D3) ; « Exporter sans mon nom » ne cache pas l’identifiant de l’ordinateur d’un fichier signé (dit à l’écran) ; reconnaître un signataire depuis un fichier de méthode reste à faire (Demande D4).
