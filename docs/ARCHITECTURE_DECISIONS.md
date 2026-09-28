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

- Date : 2026-09-26 · Statut : SQLite **confirmé par le propriétaire le 2026-09-27** (R-08 ; auparavant « Proposée ») ; le dossier par espace reste la copie locale de chaque poste, la synchronisation d'équipe (R-03) est à concevoir (`docs/conception/COLLABORATION.md`)
- Décision : un espace est un dossier (manifeste JSON + `workspace.sqlite` + `files/`) ; accès SQLite par le module
  intégré de Node/Electron derrière un port `Db` d'une dizaine de méthodes.
- Alternatives : `better-sqlite3` (MIT, mature, module natif à recompiler pour chaque version d'Electron) ;
  fichiers JSON (pas de transactions ni d'intégrité référentielle) ; base serveur (exclue par D-01).
- Conséquences : aucune compilation native, construction simple sous Windows et en Cloud ; l'API `node:sqlite` est
  signalée « en développement actif » par Node : risque maîtrisé par le port `Db` (bascule vers `better-sqlite3` en
  un fichier).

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
  coordination au moment C ; implémenté, intégré `3af58a1`). Détail : `docs/chantiers/K-collaboration.md`, ADR-K1.
- Décision : mode individuel inchangé (aucun compte, contrôle inactif) ; passage explicite en espace d'équipe, le
  compte du propriétaire reprend l'identifiant du profil du poste et reçoit un rôle copié du préréglage
  « Administrateur » ; compte = entité de l'espace, jamais supprimé ; en équipe, l'auteur de l'historique est le compte
  choisi sur le poste (choix propre au poste, jamais répliqué) ; aucun mot de passe, jeton ni empreinte dans l'espace ;
  retour au mode individuel conservant comptes, rôles et historique.
- Limites écrites : **aucune authentification locale** (quiconque accède aux fichiers ou choisit un compte sur le poste
  contourne le contrôle local) ; l'autorité réelle viendra du point de synchronisation (lot C3). Rattachement des
  ressources de charge aux comptes : proposition, R-12 ouverte.

## ADR-0011 — Permissions : catalogue déduit, portées, décision par union, refus par défaut (chantier K, ADR-K2)

- Date : 2026-09-28 · Statut : **Acceptée** (implémentée, intégrée `3af58a1`). Détail : fiche K, ADR-K2 ; RC-03.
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
- **Mise à jour (relances 1 à 3 intégrées `4c7b629`, moment C du 2026-09-28)** : anti-élévation (on n'accorde que ce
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

- Date : 2026-09-28 · Statut : **Acceptée en partie** : squelette intégré le 2026-09-28 (`367ac74`, mission 2 de K) ;
  réplication (lots C3 à C5) non faite. Détail : fiche K, ADR-K3.
- Mise à jour du 2026-09-28 (mission 2 de K) : capture de l'appel d'API validé à `record()`, rejoué par le dispatcher
  sous le compte auteur (les jeux de modifications SQLite sont écartés : ils contournent les transitions et le contrôle
  d'accès, K-9) ; horodatage logique hybride dans `src/core/sync/` ; point dans un processus séparé
  (`src/backend/sync-server/`), jeton de 24 caractères au moins dans le coffre du poste ; **HTTPS toujours exigé hors de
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

- Date : 2026-09-28 · Statut : **Acceptée** (implémentée, intégrée `20772a3`). Détail : `docs/chantiers/L-formats.md`.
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
  à son intégration ; implémentés, intégrés `e716b89`). Détail : `docs/chantiers/M-fournisseurs.md`, ADR-M1 à M6.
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
  à son intégration ; implémentés, intégrés `ecedcf3`). Détail : `docs/chantiers/N-extensions-code.md`, ADR-N1 à N5.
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
- Mise à jour du 2026-09-28 (mission 2 de N, ADR-N6, intégrée `27098fa`) : lot X3, partie 1 : écritures en propositions de
  création par `proposals.create` (source « extension » fixée par le courtier ; aucune modification ni suppression) ;
  `files.choose` par le dialogue du système (le code ne désigne aucun chemin ; pseudo-fichiers, espace ouvert et espaces
  récents refusés) ; `network.hosts` : HTTPS, adresse résolue contrôlée à la connexion (`addresses.ts`, fichier unique),
  aucun mandataire ni identifiant de l'application, réseau local seulement sur accord explicite par origine ; durée
  d'exécution suspendue pendant le choix d'un fichier ; plafond des accords par la politique (`scopeContains` de K).

## ADR-0018 — Enregistrements et transcription selon R-31 (chantier M, ADR-M7 à M10)

- Date : 2026-09-28 · Statut : **Acceptée** (choix techniques réversibles du chantier M, consignés par la coordination
  à son intégration ; implémentés, intégrés `f523345`). Détail : `docs/chantiers/M-fournisseurs.md`, ADR-M7 à M10.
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
