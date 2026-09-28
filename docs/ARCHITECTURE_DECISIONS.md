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
