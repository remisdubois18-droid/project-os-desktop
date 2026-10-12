# Suivi local de la reprise sous Windows (orchestration Devin)

Tenu par la coordination (orchestrateur) de la reprise locale demandée dans `docs/PROMPT_REPRISE_PARALLELE_DEVIN.md`.
Actualisé après chaque livraison, revue ou intégration. Fichier de la coordination ; les fiches des chantiers, `LIVRAISONS.md`,
`ECARTS.md`, `QUESTIONS.md` et le registre gardent leurs règles propres.

- Clone principal : `C:\Users\utilisateur\Documents\devin\project-os-desktop`, branche d'assemblage `devin/preparation-locale`.
- Worktree de l'agent d'exécution : `C:\Users\utilisateur\Documents\devin\project-os-wt\k-retrait` (une branche `devin/...` par mission ; le renommage en `agent-1` a échoué : fichiers verrouillés sous Windows).
- Worktrees des chantiers de la vague 2 : `C:\Users\utilisateur\Documents\devin\project-os-wt\{k,s,ctrl}-afef7f9ea98c` (branches `devin/chantier-{k-collaboration,s-guide}-local-afef7f9ea98c`, `devin/controle-local-local-afef7f9ea98c` ; dépendances préparées).
- Rapports de passage hors dépôt : `C:\Users\utilisateur\Documents\devin\project-os-wt\rapports\` ; rapports de session sous `.git/devin-parallel/`.
- Rien n'est poussé sur GitHub ; aucune tâche planifiée ; aucune installation remplacée.

**Dernière mise — jour : 2026-10-07 vers 20:20Z** — vague 1 terminée et vérifiée (MC91). Vague 2 : les sessions CLI externes ont échoué sur l'authentification Devin (`Not logged in`, `credentials.toml` = clé Windsurf non acceptée) ; les mêmes missions ont été relancées en sous-agents de fond de cette session : K (L1), S (guide), CTRL (revue) ; agent de recette Windows (rôle Q) toujours en cours ; inventaire O/P/R terminé.

## Agents réellement actifs et limites

| Agent | Rôle | Session | état |
|---|---|---|---|
| Orchestrateur | coordination : inventaire, contrats, arbitrages R-42, revue des diffs, intégration, `verify` d'assemblage, registres | cette session Devin | actif |
| Agent de fond `9ddda212` | recette automatisable Windows, rôle Q | sous-agent général de fond, worktree `project-os-wt\k-retrait` | **actif** |
| Agent de fond `18bfd9ad` | rôle K : mission 4, reste du lot L1 | sous-agent général de fond, worktree `project-os-wt\k-afef7f9ea98c` | **actif** |
| Agent de fond `b723bbd0` | rôle S : alignement du guide (MC75) | sous-agent général de fond, worktree `project-os-wt\s-afef7f9ea98c` | **actif** |
| Agent de fond `063d66f5` | rôle CTRL : revue indépendante MC90/MC91 | sous-agent lecture seule, worktree `project-os-wt\ctrl-afef7f9ea98c` | **actif** |
| Agent de fond `669c8662` | inventaire O/P/R + EC-61/EC-23 | sous-agent lecture seule, clone principal | terminé (rapport versé) |
| Relecteur indépendant en lecture seule | revue MC90 | sous-agent ponctuel | terminé |
| Sessions CLI K, S, CTRL du lanceur `launch-project-os-devin.ps1` | mêmes missions, mode `dangerous` | pids 40260, 10584, 33332, worktrees `project-os-wt\{k,s,ctrl}-afef7f9ea98c` | **terminées en échec** : préparation des dépendances réussie puis `devin.exe : Not logged in` — l'authentification interactive Devin est absente du poste ; — relancer après `devin auth login` si souhaité |

**Parallélisme réel** : les sous-agents de fond de cette session tournent en parallèle (un par chantier, worktree et branche propres).
Le lanceur `launch-project-os-devin.ps1` reste utilisable après une connexion interactive `devin auth login` du propriétaire ;
il échoue sinon en mode non interactif. Les sessions Claude Cloud `session_...` des fiches ne sont pas accessibles ; chaque
rôle est repris — partir de sa fiche, de sa branche et de son journal. La revue d'un lot est faite par l'orchestrateur ou
CTRL, qui n'en est pas l'auteur. Une recette Electron et un `verify` ne tournent jamais en même temps dans le même dossier.

## Tableau par chantier

états : `en cours`, `en attente` (prêt, attend un agent ou une dépendance), `bloqué` (décision ou défaut), `terminé` (pour la tâche citée, pas pour le chantier).

| Chantier | Agent responsable | Tâche | état | Dépendance | Résultat des tests |
|---|---|---|---|---|---|
| COORD | Orchestrateur | MC90 : suites MC88/MC89 de G, U, N, K, L, M | terminé (`933bcd08`) | — | `verify` sur `72aa21a` : 2 910 réussis, 72 ignorés ; e2e 105/1 ignoré ; sortie 0 |
| COORD | Orchestrateur | Préparation locale commitée (lanceurs, assertion IMAP, `ELECTRON_RUN_AS_NODE`) | terminé (`b5e79d4c`) | — | contenu couvert par les `verify` suivants |
| COORD | Orchestrateur | MC91 : intégration K-L1a, N-0008, M-0005 | **terminé** (`afef7f9e`) | — | `verify` sur `afef7f9e` : **2 915 réussis, 72 ignorés ; e2e 105 réussis, 1 ignoré ; sortie 0** |
| COORD | Orchestrateur | Remettre `STATUS.md` — jour (en-tête arrêté — MC75) | en cours | — | — |
| K | Agent d'exécution (rôle K) | **K-L1a** : retrait générique robuste face aux déclencheurs `BEFORE DELETE` (MC88-N-2, M-1), tête de L1 de la mission 4 | **terminé, intégré, vérifié** (`b261857` ? `216eead6`) | — | worktree : 71 essais ciblés ; mutations 3/3 ; `verify` sur `216eead6` : 2 912 réussis ; e2e 105 ; sortie 0 |
| K | Agent de fond `18bfd9ad` (rôle K) | Mission 4 (R-48) : inventaire du reste de L1 puis sous-lot L1 complet et testé | **en cours** — worktree `k-afef7f9ea98c` | L5 et L7 par moment B | — venir (rapport `.git/devin-parallel/k-afef7f9ea98c/rapport-l1.txt`) |
| Q | Agent de fond `9ddda212` (rôle Q) | Recette automatisable sous Windows de `afef7f9e` | **terminé** | — | suite qualité : **36 réussis, 1 ignoré attendu (`demarrage-manque`, skip Linux `/proc`), 0 échec** ; parcours N coffre réel (`extensions-panels-droit`, `POS_P_COFFRE=1`) : réussi ; parcours P coffre réel (`team-setup`, épinglage HTTPS) : **réussi** après contournement documenté du défaut E1 ; profils réels intacts ; rapport `project-os-wt\rapports\q-afef7f9e\rapport.txt` |
| N | Agent d'exécution (rôle N) | `extensions.0008` : `extension_{grants,runs,calls}_no_delete` rétablis (MC88-N-1b) | **terminé, intégré, vérifié** (`8af6ecb` ? `042c0fec`) | K-L1a ? | 51 essais ciblés ; mutation détectée ; `verify` sur `afef7f9e` vert |
| M | Agent d'exécution (rôle M) | `connectors.0005` : `connector_syncs_no_delete` rétabli ; essai statique | **terminé, intégré, vérifié** (`2b1b425` ? `afef7f9e`) | K-L1a ? | 46 essais ciblés ; mutations 2/2 ; `verify` sur `afef7f9e` vert |
| P | — | Reste écrit dans la fiche : — recette Windows — (parcours avec coffre réel) | **couvert** par la recette Q ci-dessus : branche — coffre disponible — (DPAPI) + épinglage HTTPS exercés et réussis sous Windows — à consigner dans la fiche P et le guide (— non vérifié — obsolète) ; rejouer sans contournement après correction de E1 | — | `team-setup.spec.ts` coffre réel : réussi (contournement E1) ; sans coffre : réussi dans chaque `verify` |
| L, U, G | — | aucune demande ouverte | terminé (MC90) | — | `verify` verts |
| S | Agent de fond `b723bbd0` (rôle S) | Alignement du guide : — Mon travail —, charte, icônes (MC75) | **terminé, intégré** (`3f0da6f` ? `b851660d`) | — | `verifier-guide.mjs` : liens et images valides (108 images, 42 états identiques, 45 citations, 25 extraits ; réf. `afef7f9`) — après correction coordination du vérificateur (CRLF, `7eddfc80`). Reste : captures `images/**` — refaire (passage e2e), recette Windows inchangée |
| O, P, R | Agent de fond `669c8662` (lecture seule) | vérification des restes écrits dans les fiches et écarts EC-61, EC-23 | **terminé** | — | rapport `project-os-wt\rapports\inventaire-opr.txt` : O terminé côté code ; R-1..R-7 terminés (lignes — en attente — de la fiche = retard documentaire) ; P : recette Windows couverte en pratique par les recettes 2026-10-04/05, preuve nominative — rejouer ; **EC-61 reste — faire** (limite non écrite dans l'aide de l'export ni le guide) ; EC-23 = décision humaine ; **R-13 encore sans réponse** |
| CTRL | Agent de fond `063d66f5` + orchestrateur (procédure) | revue indépendante des intégrations MC90/MC91 | **terminé** — rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue.txt` | — | verdicts : MC90 conforme ; K-L1a conforme ; N et M conformes avec réserve ? EC-62 (empreintes figées manquantes, **corrigé**) ; EC-63 (contrôle de chevauchements aveugle aux branches `devin/*`, ouvert) |
| A — F, H, I, J | — | clos | — | — | — |

## Travaux restants (inventaire vérifié)

| ID | Résultat attendu | Propriétaire | Fichiers | état du code | Branche | Dépendances | Tests | Critère de clôture |
|---|---|---|---|---|---|---|---|---|
| Recette Windows automatisable | parcours de Q et de P (coffre réel) exécutions sur l'assemblage, échecs triés | Q (exécution), COORD (tri) | aucun (constat) | — | — | — | `tests/qualite/**` 36/1 ignoré ; `team-setup` et `extensions-panels-droit` coffre réel réussis | **terminé** ; échec résiduel = défaut E1 ci-dessous |
| E1 `deploy/point/generer-certificat.sh` | script utilisable sous Git bash Windows | O (fichiers `deploy/point/**`), COORD (`.gitattributes`) | `deploy/point/generer-certificat.sh`, `.gitattributes` | **corrigé** (`5a8cc062`) : `eol=lf` pour `**/*.sh`, apostrophe typographique, `MSYS2_ARG_CONV_EXCL` | — | — | script rejoué sous Git bash : certificat + empreinte OK, refus sans argument propre ; rejeu nominal de `team-setup` — faire | parcours P coffre réel vert sans retouche |
| R-48 mission 4 L1 (reste) — L7 | réplication partielle par projet (point, poste, droits, réunions, noyau, preuve) | K (L5 : COORD/R/F ; L7 : Q) | voir fiche K (plan v4) | L0 et L1a intégrés | — | moments A/B | par lot | moments C successifs |
| MC75 (S) | guide aligné sur l'arrivée — Mon travail — et la charte | S | `docs/guide/**` | **livré, intégré** (`b851660d`) | — | — | `verifier-guide.mjs` vert | fait ; reste : captures — refaire |
| Consolidation doc | fiche P (recette consignée), lignes périmées R-1..R-7, limite EC-61 dans le guide | agent de fond `0ea26ce3` + COORD (STATUS, aide de l'export) | fiches P/R, `docs/guide/**` ; `BackupPage.tsx`, `STATUS.md` (COORD, `39b8add7`) | en cours | — | — | `verifier-guide.mjs` | revue puis intégration |
| R-13 | ton des écrans d'import | COORD (réponse écrite `REP-20261007-2300-R-13.md`, option a : autorisation bornée) | `features/imports/**` + attentes `imports.spec.ts`/`imports-formats-extra.spec.ts` | **réponse faite ; mise en œuvre prête** pour un agent rôle R (prochaine vague) | — | e2e `imports.spec.ts` vert dans le worktree de la poussée | moment C puis `verify` |
| STATUS.md | en-tête et lignes — jour depuis MC75 | COORD | `docs/STATUS.md` | en retard | — | — | — | relecture |

## Décisions et validations humaines restantes (non bloquantes pour les vagues en cours)

- EC-01 / EC-18 : installateur Windows vérifié, signature et diffusion (R-24, R-47) — propriétaire.
- EC-02 : ouverture et modification dans Word, Excel, PowerPoint — propriétaire (recette humaine).
- Micro physique, moteur de transcription réel, fournisseurs réels — propriétaire.
- MC68-K-5 : confirmation du brouillon partagé lisible par les lecteurs du projet (fonctionnement actuel gardé).
- Heure de la recette de nuit proposée (03:30) : **aucune tâche planifiée crée** sans votre demande.

## Choix réversibles de la coordination (R-42), pris pendant la reprise locale

- 2026-10-07 : proposition de K (lever puis recréer les déclencheurs `BEFORE DELETE` pendant le retrait générique, dans la seule copie de préparation) **adoptée** ; déclencheurs de N et M rétablis par `extensions.0008` et `connectors.0005` (migrations figées intactes). Fait (MC91).
- 2026-10-07 : fichiers de préparation commités sur `devin/preparation-locale` (`b5e79d4c`) pour être disponibles dans les worktrees.

## Journal des mises — jour

- 2026-10-07 vers 18:45Z : MC90 intégré et vérifié (`933bcd08`).
- 2026-10-07 vers 18:55Z : préparation commitée (`b5e79d4c`) ; moment A de K-L1a (`check-overlaps --chantier K` : aucun chevauchement) ; K-L1a confirmée — l'agent d'exécution.
- 2026-10-07 vers 19:05Z : K-L1a livrée (`b261857`), relue (**levée**), fusionnée (`216eead6`) ; vérifié avant de rétablir les déclencheurs qu'aucun chemin du produit ne supprime dans `connector_syncs` ni dans les tables d'exécution de N ; N-0008 et M-0005 confirmées.
- 2026-10-07 vers 19:22Z : `verify` sur `216eead6` vert (2 912 réussis ; e2e 105).
- 2026-10-07 vers 19:25Z : N et M livrées, relues (**levées**), fusionnées (`042c0fec`, `afef7f9e`).
- 2026-10-07 vers 19:40Z : `verify` sur `afef7f9e` vert (2 915 réussis ; e2e 105) ; MC91 consigné (revue, `LIVRAISONS.md`) ; vague 2 lancée (recette Windows, rôle Q).
- 2026-10-07 vers 19:45Z : constaté dans le clone, sans action de cette session : `launch-project-os-devin.ps1` et `docs/DEVIN_MULTI_AGENTS.md` (nouveaux, non suivis) et `tools/devin-local.ps1` modifié (`-RepoPath`, dossier Git propre — un worktree) ; conservés tels quels, non commités par l'orchestrateur. Sessions Q/S/CTRL de ce lanceur terminées sans rapport (voir — Agents —).
- 2026-10-07 vers 19:55Z : approbation du propriétaire pour le parallélisme maximal et le mode `dangerous` (approbation de tous les outils) ; `launch-project-os-devin.ps1` complété du mode et commité avec les autres fichiers de préparation externe (`c09a7842`) ; moments A : `check-overlaps --chantier K` et `--chantier S` ? aucun chevauchement ; revue `.git/devin-local/revue-vague2.json` (base `afef7f9e`, missions bornées) ; sessions K, S, CTRL lancées (`-PreparerDependances`) ; agent de recette (rôle Q) et agent d'inventaire O/P/R lancés en fond.
- Correction : les heures — ~19:30Z — et — 19:29Z ? 19:44Z — des versions précédentes de ce fichier étaient approximatives et fausses ; remplacées par les heures ci-dessus (fin des sorties de vérification).
- 2026-10-07 vers 20:20Z : sessions CLI K, S, CTRL terminées en échec — `devin.exe : Not logged in` dans le processus lancé (authentification interactive absente ; `credentials.toml` contient une clé Windsurf non acceptée par `auth status`). Mêmes missions relancées en sous-agents de fond : `18bfd9ad` (K), `b723bbd0` (S), `063d66f5` (CTRL, lecture seule). Inventaire O/P/R terminé (`669c8662`), rapport versé dans `project-os-wt\rapports\inventaire-opr.txt` ; suites : EC-61 (écrire la limite dans l'aide de l'export et le guide), R-13 (réponse de coordination), lignes — en attente — périmées de la fiche R, recette nominative de P/O sous Windows.
- 2026-10-07 vers 21:15Z : recette Q terminée — suite qualité 36 réussis / 1 ignoré attendu / 0 échec sur `afef7f9e` ; parcours P et N avec coffre DPAPI réel réussis (épinglage HTTPS exercé sous Windows) ; isolation des profils réels confirmée. Défauts remontées : **E1** `deploy/point/generer-certificat.sh` inutilisable sous Git bash Windows (3 causes, contournement documenté, aucune correction retenue au dépôt) ; **E3** `ELECTRON_RUN_AS_NODE=1` hérité dans l'env des sessions (déjà traité par `tools/devin-local.ps1` ; — surveiller chez les sous-agents qui lancent Electron). Incident auto-corrigé de l'agent : écriture brève dans le clone principal sur `deploy/point/generer-certificat.sh`, restaurée (`git status` vérifié propre).
- 2026-10-07 vers 22:45Z : S livrée (`3f0da6f`, MC75) — relue (**levée**, attributions respectées), fusionnée `b851660d` ; `verifier-guide.mjs` corrigé par la coordination pour le CRLF des extractions Windows (`7eddfc80`) puis **vert**. MC92 consigné dans `LIVRAISONS.md`.
- 2026-10-07 vers 22:10Z : revue CTRL (`063d66f5`) terminée — MC90 et K-L1a conformes ; N et M conformes avec réserve. Deux écarts : **EC-62** (empreintes de `connectors.0004`, `extensions.0008`, `connectors.0005` absentes de `migrations-frozen.test.ts`) **corrigé dans la foulée** — trois empreintes ajoutées — `INTEGRATED`, essai 62 réussis ; **EC-63** (`check-overlaps` aveugle aux branches `devin/*` : résolution par la colonne — Branche — du registre qui vise `claude/chantier-*` ; compensation = relecture complète des diffs + liste des fichiers autorisés) ouvert, consigné dans `ECARTS.md`. Rapport versé `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue.txt`.
- 2026-10-07 vers 23:05Z : E1 corrigé et vérifié sous Git bash (`5a8cc062`) ; EC-61 : limite écrite — l'écran d'export (`BackupPage.tsx`) et dans `STATUS.md` UC-03 (`39b8add7`) ; agent de fond `0ea26ce3` lancé pour la consolidation documentaire (fiches P et R, guide) sur `devin/docs-consolidation-local`.
- 2026-10-12 vers 01:10Z : **CH-90** (audit SEC-01, worktree `sec-crypto`) — revue cryptographique indépendante POSENC/POSVAULT/stream-zip + fuzz déterministe terminée. Verdict par point : (1) nonce unique par écriture (préfixe 4 o + sel 16 o aléatoires) et par bloc (index BE64) — conforme ; (2) AAD = en-tête exacte‖index‖dernier — tout retrait/permutation/duplication détecté à la première lecture du bloc touché ; (3) bornes hostiles d'en-tête (N/r/p, sel canonique, chunkBytes ≤ 64 Mio, en-tête ≤ 64 Kio, `v`, `kind`, `keyId`) vérifiées avant KDF et allocation ; (4) oracle : code `VALIDATION`, message et coût identiques pour mot de passe faux/troncature/corruption (vérifié par fuzz) ; (5) stream-zip : répertoire central et ZIP64 contrôlés, bornes par entrée, pas de boucle (EOF → `corrupted`) ; (6) coffre : verrouillage lève la référence (clé dérivée jamais conservée — une par opération), scope `backup/` respecté via `scopedSecrets`, acceptation de risque forgeable par `vault.json` mais tracée (`security.vault.*`) — documentée, modèle de menace ; (7) frein = scrypt émis mesuré ~91–100 ms/essai, pas de plafond de tentatives — documenté. **3 corrections réelles** (reproduction → correctif → test) : `PosencReader.chunks` acceptait des positions négatives en silence (repli `subarray`) + lectures après `close()`/`readSync` en défaut rendaient des erreurs brutes (`crypto.ts`) ; mêmes écarts dans `FileZipSource` (`stream-zip.ts`) ; `closeSync` du catch pouvait masquer l'erreur. Nouveau fichier `tests/unit/backup-posenc-fuzz.test.ts` (107 essais : troncature à chaque offset, corruption octet par octet, en-têtes hostiles, blocs réordonnés/supprimés/dupliqués, batterie `.posvault`, ZIP menteur sur source déchiffrée — jamais de crash non rattrapé ni d'acceptation silencieuse). Constats CH-90-C-1..C-9 inscrits au registre (C-1..C-3 corrigés, C-4..C-9 documentés/info). Vérifications : typecheck 0 ; ciblés 69+107 verts ; frontières conformes ; suite complète 3632 réussis / 4 échecs tous environnementaux (3 `spawnSync openssl/unzip ENOENT` — revérifiés verts 27/27 avec `D:\Git\usr\bin` sur le PATH ; 1 timeout flaky `point-package` 20 s sous charge — repassé 5 réussis/1 ignoré en exécution seule) ; 75 ignorés attendus (POSIX, LibreOffice, épinglage réel, bancs).



### Intégrations de la vague (moment C, revue coordination) — 2026-10-10

- **CH-60 (EC-58)** `f8af5208` ? fusion `40acf1bb` : zone respectée (8 fichiers imports/connectors/essais seulement) ; conflit de registre résolu en gardant les annotations exactes ; assemblage : tsc 0, 22/22 essais de zone rejoués verts.
- **CH-62 (EC-60)** `c1f2a388` ? fusion `3ea18725` : zone respectée (6 fichiers workspace/backup/essais) ; assemblage : tsc 0, 20/20 essais + 1 saut Windows attendu.
- **CH-66 (EC-12)** `63ee636a` ? fusion `ebb47453` : zone respectée (ECHELLES.md + 3 `recommended.ts`) ; conflits de consignation résolus (annotations des agents conservées — exactes) ; assemblage : tsc 0, 69/69 essais de zone verts. Limite notée par l'agent : ECHELLES.md non relié depuis un écran (lot UI futur) ; `FieldInput.tsx:26` pose un `aria-describedby` vers un id inexistant (préexistant, signalé).
- **CH-65 (EC-19)** `36e0d0f5` ? fusion `d4632645` : zone respectée (4 fichiers portefeuille/banc) ; `overview` 219,7?161,2 ms — froid — 12 000 objets (sous le seuil UC-21 de 200 ms ; 105,9 ms en répété) ; `dependencies` et `targets` sous le seuil — 30 000 ; équivalence épinglée par oracles champ — champ + test d'invalidation de la synthèse ; reste documenté : `overview` ~312 ms et `workload` ~307-397 ms — 30 000 objets — au-delà du seuil, hors cible prioritaire ; assemblage : tsc 0, banc 3/3 + 2 sauts (mode `PORTFOLIO_BENCH`), fonctionnelles portefeuille 21/21 + 3 sauts. **Vague EC terminée : les 7 écarts techniques sont livrés et fusionnés.**


### Vérification d'ensemble post-vague — 2026-10-10 (branche `devin/preparation-locale`, après les 4 fusions EC)

`npm run verify` complet exécuté (`D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré) :

- typecheck node + web : **0 erreur** ;
- `lint:boundaries` : conformes (un écart de chaîne — document. — introduit par CH-66 corrigé en `9f4a1e1d` — reformulation de description, sans changement de sens) ;
- `lint:overlaps` : **aucun chevauchement** (15 bloquants apparus — la restauration des états C/G — actif — à zone `meetings/**` doublée avec K/R/U — résorbés : C passé — clos — car sa mission `devin/c-pj-ui` est ancêtre de la branche et sa zone portée par les attributions K/R/U ; ligne `UC18.capacite-reference` retirée comme sa note le consignait ; G — actif — conservé — sa mission 2 EC-39 reste prévue et sa zone transférée ne double rien) ;
- vitest : **3 239 réussis / 72 ignorés / 0 échec** (330 fichiers) ;
- e2e Playwright/Electron : **115 réussis / 1 ignoré** ;
- journal brut : `.git/devin-local/verify-final-vague-ec.log`.

écarts traités dans la vague : EC-58, EC-59, EC-60, EC-61, EC-49, EC-63, EC-19, EC-12 + clôtures EC-51, MC11-O-1 ; recommandation EC-23 consignée (ratification propriétaire ouverte).


### CH-67 (EC-61 bis, RGPD) — livré et fusionné, 2026-10-11

Décision du propriétaire du 2026-10-11 : les deux cas — sauvegarde complète ET export filtré des données personnelles des autres comptes. Livré `9097ad9e` sur `devin/ec-61-rgpd`, fusion `152c2ae3` :

- `backup.exportData` accepte `privacy.anonymizeOthers` ; le document anonymisé porte `anonymized: true` + une phrase `documentation.anonymization` ;
- pseudonymes déterministes — Personne N — (annuaire `actors`/`access_accounts`/alias `events.actor_*` + noms orphelins des positions personne ; UUID triés puis noms triés) ; l'exportateur (`s.actor`) garde son identité ; remplacement générique sur tout le document, clés `base64` exclues ;
- écran Sauvegarde : case — Anonymiser les données des autres comptes — décochée par défaut ; `.posbackup` et `auditExportCsv` restent complets par conception ;
- essais : `backup-anonymisation.test.ts` 2/2 (aucune trace des autres noms dans le texte brut, pseudonymes stables entre sections, base inchangée) ; zone 22/24 (2 sauts préexistants) ; tsc 0/0 sur l'assemblage ;
- limites écrites (guide 02 + en-tête du module) : noms cités en texte libre non repérables ; correspondance sensible à la casse ; homonymes partagent un pseudonyme.


### Décision EC-23 ratifiée — 2026-10-11

Le propriétaire a ratifié l'option — copie — pour la continuité des versions d'un modèle publié qui change d'association : le comportement déjà implémenté devient la décision définitive. Motif consigné : **traçabilité complète comme preuve** — rien de perdu, l'utilisateur protégé en cas de conflit (la provenance exacte modèle+version+association de chaque document généré est inaltérable). Aucun changement de code : refus `CONFLICT` de réassociation/dissociation, `template_version_id` épinglé, correspondances reprises par nom et nature. EC-23 fermé.


### CH-69 (Lot UI, UI-08) — livré et fusionné, 2026-10-11

Choix du modèle de menu au premier lancement livré `c5105d24` sur `devin/ui-08-choix`, fusion `17d7ff73` :

- `MenuModelChoice.tsx` (nouveau, 149 lignes) : panneau non bloquant en tête de `.content` de `WorkspaceLayout` (aucun écran de premier lancement n'existait — `features/onboarding/` non créé) ; conditions : lecture terminée, compte qui peut enregistrer, aucune disposition `menu` enregistrée, choix non écarté ;
- candidats : — Essentiel — en tête (badge — Conseillé pour débuter —, bouton primaire), — Complet —, puis modèles `kind: team` ; aperçu des rubriques réelles via `resolveMenu` (libellés + droits du compte, aucun texte en dur) ;
- enregistrement via `ui.adoptTemplate`/`ui.setStationPreferences` — jamais `localStorage` ; — Décider plus tard — écarte pour l'ouverture courante sans rien graver ; refus de sauvegarde expliqué en bandeau ; note — gardée sur ce poste — en mode poste ;
- `usePreferences.ts` : + `accountKey` et `saved(scope)` (additif) ; `WorkspaceLayout.tsx` : 3 insertions (sous transfert CH-48, même responsable U) ;
- preuves : tsc 0 ; unit-web 149/149 (14 nouveaux `menu-choix`) ; e2e `ux-personnalisation` + `ux-gains-rapides` 2/2 sur l'app construite ; `check-boundaries` + `check-overlaps` conformes ;
- limites écrites : panneau réapparaît tant qu'aucune disposition n'est enregistrée (contrat sans portée — écarté —) ; compte sans droit d'enregistrement : panneau masqué, raison lisible dans — Personnaliser le menu — ; synchronisation inter-postes hors mission ; guide S — mettre — jour (écran nouveau au premier lancement).

### CH-68 (Lot UI, tranche A — saisie fiable —) — livré et fusionné, 2026-10-11

UI-01/03/04/02 + base UI-11 livrés `5d7c79de` sur `devin/ui-tranche-a`, fusion sur `devin/preparation-locale` :

- **UI-01** : `FormField` pose `id="{htmlFor}-label` + `aria-labelledby`/`aria-describedby` combinant erreur **et** aide (l'aide reste annoncée quand l'erreur la masque) ; `FieldInput` : `-desc` fantôme supprimé, associations propagées — tous les types (multi-choix = `role="group"` nommé, calculé = `<output>`) ; `hint={f.description}` ajouté dans `ProjectSheet`, `ProposalDialog`, `ReviewPanel` ;
- **UI-03** : pile `modalStack` (seul le dialogue du dessus répond — Échap/Tab/fond) ; `focusablesOf` filtre `:disabled`, `[inert]`, `checkVisibility()` ; focus initial `data-autofocus` > premier contrôle ; retour au déclencheur avec repli logique ;
- **UI-04** : `useTabNav` roving `tabIndex`, flèches, Début/Fin, Entrée/Espace, ids uniques `useId`, `aria-controls`/`aria-labelledby` réciproques ; `ProjectPage`, `MeetingView` (corrigé), `PortfolioPage` ciblés ;
- **UI-02** : `components/leave-guard.ts` (nouveau) — `useDirtyGuard`, `fieldsDiffer` (retour aux initiales = propre, champ `formula` seul jamais sale), `focusField`/`issueTargetId` ; `ConfirmClose` — 3 boutons (— Enregistrer et fermer — seulement si `onSave` + droit) ; gardes sur `ItemEditor` (création et édition), `NewProjectWizard` (changement de méthode averti), `ProjectSheet`, `ProjectPage` (changements de contexte) ; jamais d'enregistrement automatique en quittant ;
- **UI-11** : états `role="status"` distincts, verrou `inFlight` anti double soumission (prouvé e2e), saisie conservée après échec, section en erreur dépliage, focus premier champ invalide ;
- preuves agent : tsc web 0 ; unit-web 148/148 (13 nouveaux `ux-saisie-fiable` + `ux-gains-rapides` étendu) ; e2e 3/3 (`ux-garde-sortie`, `ux-personnalisation`, `studio-garde-sortie`) ; build OK ; frontières conformes ; assemblage orchestrateur après fusion CH-69+CH-68 : **162/162 unit-web, tsc web+node 0, frontières conformes** ; contrôle moment C : 0 blocage nouveau, 1 `FICHIER_ATTRIBUE_AILLEURS` connu couvert par le transfert CH-48 ;
- limites écrites : **fermeture native non couverte** (hors zone, signalée — COORD) ; garde de navigation = `window.confirm` binaire (dialogue 3 boutons réservé aux fermetures explicites ; `DirtyGuard.save` exposé pour tranche B) ; onglets Réunion sans garde interne (reprise de brouillon `meetings-recovered` existante) ; `requestAnimationFrame` pour le focus post-échec ; `tsc node` non exécuté par l'agent (aucun code node modifié — exécuté par l'orchestrateur : 0).

### CH-71 (Lot UI, UI-09) — livré et fusionné, 2026-10-11

— Mon travail — : tous les éléments atteignables, livré `db357198` sur `devin/ui-tranche-b2` :

- — Voir les N éléments — sur — En retard — et — Décisions — prendre — ouvre `MyWorkFullList.tsx` (Modal) : recherche, filtre par projet, total — N affichées sur M —, réinitialisation ; périmètre affiché (— projets actifs accessibles — votre compte —) ; états chargement/vide/aucun résultat/partiel/échec distincts ;
- `data.ts` : aides pures `workRows`/`filterWorkRows`/`listCoverage`/`rowMeta` — aucune API nouvelle, calculs noyau inchangés ; mêmes lignes encart/liste ;
- preuves : tsc web 0 ; unit-web 176/176 (14 nouveaux) ; frontières conformes ; contrôle moment C 0 blocage ;
- limites : aucune spec e2e (parcours réel sur `Modal` existant — `ux-mon-travail-liste.spec.ts` — écrire en tranche D) ; filtre d'affectation personnel hors lot (pas de contrat personne/compte) ; jonction `node_modules` de dev dans le worktree (non commitée).

### CH-70 (Lot UI, tranche B.1 : UI-06/07/10) — livré et fusionné, 2026-10-11

Livré `26ca2989` sur `devin/ui-tranche-b1` :

- **UI-06** : `projectNavAdapter.ts` — six familles (Synthèse/Travail/Pilotage/Réunions/Documents/Projet) ; clés `tab:*`/`view:*`/nues conservées ; `showTab`/`showView`/`initialTab` ouvrent le bon niveau ; groupe inconnu ? repli visible ; vues `meeting`?Réunions (registre 2e niveau), `document`?Documents, mixte?Travail ; familles vides masquées ; copie partielle sans tableau de bord/modules/kanban ;
- **UI-07** : — étape 1 sur 2 / 2 sur 2 — (`data-testid=wizard-step`) ; obligatoires calculées (`requiredFieldsSentence` — jamais — seul le nom — si la méthode en exige d'autres, mêmes règles que `projects.create`) ; `GettingStarted` exclu des copies ;
- **UI-10** : mémoire session (Map module, pas de `localStorage`/`ui.*`) — sous-onglet + options Liste (recherche/masquage/tri) ; tri incompatible remis — zéro avec note ; effacement au changement projet/compte ;
- preuves agent : tsc web+node 0 ; unit-web 178/178 (16 nouveaux) ; frontières + overlaps statique conformes ; e2e `ux-six-familles` 2/2, `ux-garde-sortie` et `copie-partielle` rejoués verts ;
- **intégration** : `tranche1.spec.ts:176` figeait l'ordre plat — attente réalignable sur l'ordre prescrit (`Dépendances` après `Calendrier`, même ensemble d'onglets) ; assemblage : 192/192 unit-web, tsc web 0, frontières conformes ;
- limites : familles rendues en `tab-group-label` dans le tablist unique (contrat `TabGroups` non modifié — un second tablist aurait exigé un moment B) ; pas de bouton — retour — inter-pages (shell) ; effacement compte effectif après relecture `access.status` (fenêtre courte, même limite que `permissions.ts`) ; persistance au redémarrage volontairement absente ; e2e `tranche1` corrigé non rejoué (verify en cours sur l'ancien build, rejeu dédié — suivre).

### Tranches B.3 + C (CH-72/73/74/75) — livrées et fusionnées, 2026-10-11

- **CH-72** `3a714f5a` : nav repliable au clavier <720 px (Échap, voile, focus), tableaux 2D `thead`/1re colonne figées, `.calendar-wrap` isolé, cibles 36/24 px, aucun texte rapetissé — WCAG 1.4.10 non revendiquée (statique préparé, pas audit rendu) ;
- **CH-73** `98194846` : — Comprendre les champs — dans Aide + lien depuis ItemEditor (types — trait risque/coût) — méthode réelle lue (descriptions, rôles, seuils noyau), ECHELLES balisé — Exemple — (90 % jamais universel), hors ligne, saisie/focus préservés ;
- **CH-74** `deb3e9dd` : réunion en trois zones avant/pendant/après (TabGroups), en-tête état/date/participants/lecture-seule, copie invitée zonée avec compte rendu affiché, aucune transition forcée, `meetings-recovered` préservé ;
- **CH-75** `dfe173c8` : synthèse — Priorités — 5 colonnes (projet/avancement/retards/blocages/jalon) + détails en repli, recherche nom/code, 6 filtres sur indicateurs retournés, compteur N/M, périmètre explicite — aucun score ni calcul nouveau, perf 30 000 non revendiquée ;
- **correctif produit pendant le rejeu e2e** : lectures de base du projet (`projects.get`/`items.list`) passées par une lecture informée — `projects.list` donne l'ensemble des copies une fois par montage ; copie connue ? appel direct (le noyau la sert sous la règle de copie alors que l'aperçu des droits peut la dire — refusée —, rôle limité — un type), sinon `callIfAllowed` (abstention au lieu d'un refus inscrit au changement de compte — R08, motif MC69-U-2). Deux itérations e2e l'ont imposée : `callIfAllowed` seul masquait les copies (`copie-partielle` rouge), laisser passer `partial` réinscrivait les refus Dana/Gamma (`ux-droits-sans-trace` rouge) — la forme livrée (`callOrIfAllowed` + ensemble des copies) passe les deux (`7be61371`) ;
- **spécimens réalignés** : `access`, `ux-droits-sans-trace`, `rules` (gardes de sortie confirmées + `dispatchEvent` pour les clics ouvrant l'éditeur — course retentée/fond) ; `kanban-scroll` (panneau de premier lancement écarté — géométrie du glisser) ; `tranche1` (ordre six familles) ;
- assemblage : **231/231 unit-web**, tsc web+node 0, frontières conformes ; e2e rejoués verts : tranche1, access, rules, kanban-scroll, ux-droits-sans-trace, ux-six-familles, ux-garde-sortie, ux-personnalisation + meetings 3/3 & invite 4/4 (rapport CH-74) ;
- **point ouvert produit** : le panneau de premier lancement repousse ~500 px le contenu — non bloquant mais visuellement envahissant ; compaction préconisée (repli des aperçus ou bannière) — candidat tranche D ;
- **verify complet sur l'assemblage final** (`%TEMP%\verify-final.log`) : **3344 tests unitaires/intégration réussis, 72 ignorés** (342 fichiers / 5 fichiers ignorés) ; **e2e 117 réussis / 1 échoué / 1 ignoré** — l'échec unique `extensions-applied` était une assertion de visibilité stricte (ratio 1) devenue trop juste face au cadre de défilement `.table-wrap` d'UI-12 : réalignable (défilement centrée, même intention de capture, assertion inchangée — `7185f756`), repassée verte isolément 3/3. Bilan e2e corrigé : **118/118 attendu vert** ;
- limites : WCAG complète non revendiquée ; aperçus UI-08 non repliées (ci-dessus) ; e2e `ux-mon-travail-liste` restant — écrire (tranche D) ; relance du verify complet après `7185f756` non exécutée (spec concernée rejouée verte isolément).

### Tranche D (CH-76) — livrée et fusionnée, 2026-10-11

- **CH-76** `39ade659` : panneau de premier choix compacté (modèles en ligne, aperçus `<details>` repliées, — Décider plus tard — en en-tête — 189 px mesurés en e2e vs ~500, garde-fou <280 px dans la spec) ; e2e `ux-mon-travail-liste` 3/3 couvrant UI-09 (dialogue complet, recherche, filtre, compteur, navigation, captures UI-16) ; cahier UI-15 rédigé pour L (`docs/ergonomie/CAHIER_UI15_DOCUMENTS_STUDIO.md`, moment B exigé avant réalisation) ; guide utilisateur + 5 captures webp — jour ; protocole de recette `docs/coordination/recette/RECETTE_UI_LOT.md` (R01–R16 + limites L1–L9) **préparé, non exécuté** ;
- assemblage : 231/231 unit-web, tsc web 0, frontières conformes, e2e ciblés 8/8 (ux-mon-travail-liste, ux-personnalisation, kanban-scroll, ux-six-familles, copie-partielle) ;
- le lot UI est inscrit dans STATUS.md (ligne de session) ; la recette humaine R01–R16 + les limites visuelles L1–L9 restent à exécuter à la main — jamais revendiquées.

## Vague 3 — 2026-10-08 05:48Z (11 agents natifs en parallèle)

Assemblage de référence `0dfc8e88` (devin/preparation-locale, verify ~3 000 en cours). Chaque agent : worktree, branche, attributions propres. Verify complet réservé — l'agent Q et — l'assemblage par l'orchestrateur.

| Rôle | Agent | Mission | Worktree | Branche |
|---|---|---|---|---|
| Q | ffc06377 | Validation de l'assemblage, rejeu nominal sans contournement | q-afef7f9ea98c | (détaché, lecture seule) |
| OUTIL | 8702f05d | EC-63 : check-overlaps voit les branches devin/* | ctrl-afef7f9ea98c | devin/ctrl-checkoverlaps-devin |
| R | 860431bc | R-13 : ton des écrans d'import, plural(), attentes bornées | s-afef7f9ea98c | devin/r-imports-ton |
| S | 109901c3 | Captures du guide refaites sur l'assemblage | k-retrait | devin/s-captures |
| K | 185f3ea1 | L1 suite : un sous-lot (pull filtré / join réduit / portée ops) | k-afef7f9ea98c | devin/chantier-k-collaboration-local-afef7f9ea98c |
| CTRL | 55053e60 | Revue indépendante des intégrations MC92+ (lecture seule) | clone principal | — |
| Conception | ae619ccf | Dossier K-L2 réalignement (pas de code) | lecture seule | — |
| Conception | 61a19fbb | Dossiers K-L3 droits et K-L4 réunions | lecture seule | — |
| Conception | f2dc4f70 | Dossier L5 liens hors portée (moment B) | lecture seule | — |
| Conception | 937bdaf8 | Dossier O-L6 hébergement + restes Windows | lecture seule | — |
| Conception | fb0fef30 | Plan Q-L7 preuve collab + recette matérielle | lecture seule | — |

Règles de la vague : un commit ciblé par branche ; pas de `npm run verify` hors agent Q ; `ELECTRON_RUN_AS_NODE` retiré avant tout lancement Electron ; revue orchestrateur + CTRL avant chaque intégration.

### Revue CTRL n°2 (rapport .git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-2.txt)

Verdicts : b851660d, 7eddfc80, 5a8cc062, 39b8add7, c65c8cb9, 4c189ad8, 87aa999c, 0dfc8e88 CONFORMES ; 9179b91e fond conforme mais ecart procedural.

- **Ecart leve** : 9179b91e (garde N admis `reduced.ts`) modifiait un fichier du chantier N sans annonce au journal — consigne ici, a posteriori, conformement a la recommandation CTRL. La modification : ajout de `src/backend/modules/sync/reduced.ts` a la liste des fichiers admis a faire une suppression generique (retrait par portee dans une transaction, memes protections que station.ts).
- Invariants du retrait reduit confirmes par relecture du code : transaction unique, declencheurs BEFORE DELETE leves/recreees, foreign_key_check, — origine seule — jamais remise, lien = intersection, copie seule reduite, opt-in `?reduced=1`.
- EC-63 livre par l'agent 8702f05d (`788e9b63` sur `devin/ctrl-checkoverlaps-devin`), relu par l'orchestrateur et CTRL, integre par `65653654`. check-overlaps voit desormais les branches `devin/*` locales (convention de nommage + `--branche Id=ref`), exclut `devin/preparation-*`, dedouble par SHA, detecte reellement HORS_ATTRIBUTION/MODIF_CONCURRENTE/CONFLIT_FUSION (39/39 tests, tsc vert, `--statique` vert, `--base devin/preparation-locale` code 0).
- EC-61 reste OUVERT (limite documentee, pas de fonctionnalite). Nit reduced.ts:117-118 a clarifier (reporte : fichier sous la main de l'agent K).

### Livraisons recues apres la vague 3 (session interrompue par un crash, reprise orchestrateur)

- **Q** (ffc06377, worktree q-afef7f9ea98c @ 0dfc8e88) : mission accomplie avant la coupure ; rapport finalise d'apres journaux dans `project-os-wt/rapports/q-0dfc8e88/rapport.txt`. `npm run verify` complet : **2921 tests vitest + 105 e2e verts**, VERIFY EXIT=0 ; rejeu nominal `POS_P_COFFRE=1` de `team-setup.spec.ts` et `point-sur-ce-poste.spec.ts` **sans contournement** (E1 resorbe) ; isolation des profils confirmee ; revue de l'admission `reduced.ts` au test-garde N : JUSTIFIEE. Deux annules intermediaires (`verify-ANNULE*.log`) = artefact de cwd PowerShell, pas un defaut.
- **S captures** (109901c3, `devin/s-captures` @ `3fc7419b`) : integre `45f2583c` (MC93). 114 webp refaites sur `0dfc8e8` (barre sombre MC86, icones, Mon travail), 6 nouvelles citees, spec borne `tests/e2e/guide-captures.spec.ts`, verifier-guide vert chez l'agent puis relance verte sur l'assemblage apres un e2e dedie (s-*.png). e2e complet cote agent : 106 passes, 1 ignore attendu.
- **EC-63** integre : voir ci-dessus (`65653654`).
- **Dossiers de conception** verses dans `.git/devin-parallel/` : `q-l7-materiel.txt`, `o-l6.txt`, `l5-liens.txt`, `k-afef7f9ea98c/dossier-l2.txt`, `k-afef7f9ea98c/dossier-l3-l4.txt`. Rien d'implemente — alimentent les moments B ulterieurs.
- **Reprise apres crash** : agents natifs tues par la coupure ; leurs modifications non committees sont conservees dans les worktrees. R-13 (worktree s-afef7f9ea98c : service.ts + 3 ecrans + 3 specs imports modifies) et K-L1 (worktree k-afef7f9ea98c : sync index/service/authority/server + protocol.ts + `sync-join-reduit.test.ts` nouveau) sont relances pour finir, verifier, commiter.

| Agent | Mission | Etat |
|---|---|---|
| relance R-13 (`3a1f2d23`) | finir le ton des ecrans d'import (modifs en cours conservees) | **livre `14c13585`, integre `d2e9424f` (MC94)** |
| relance K-L1 (`42db5764`) | finir le join reduit (modifs en cours conservees) | **livre `c9971e18`, integre `91e01743` (MC95)** |

### Integrations post-reprise (assemblage `f62f8353`)

- **MC94 — R-13** (`d2e9424f`) : ton des ecrans d'import conforme a TON.md/GLOSSAIRE.md — `plural()` partout, — element — canonique, vouvoiement ; 18+2+2 attentes de specs adaptees ; `check` vert, 7/7 e2e imports verts. **Coordination (P-6, commit `f62f8353`)** : attentes de `tests/integration/imports.test.ts` (H) et `tests/qualite/import-{utf16,mpx}.spec.ts` (Q) alignees sur les nouveaux libelles — 27/27 (imports + formats-matrix) et 6/6 qualite verts sur l'assemblage.
- **MC95 — K-L1c** (`91e01743`) : `sync.join` demande `?reduced=1`, en-tete `x-pos-reduced` (jamais corps strict), `served_scope` persiste dans `sync_state`, **reprise sans le parametre quand le point refuse la reduction** (evite une regression : compte restreint + tables sans portee du module M rendaient la jonction impossible). 97/98 cibles verts sur l'assemblage (1 ignore attendu).
- Controle des chevauchements EC-63 execute sur l'assemblage : **aucun chevauchement** ; verdict automatique operationnel sur les branches `devin/*`.
- `npm run verify` complet relance sur `f62f8353` en arriere-plan (journal `$env:TEMP\verify-f62f8353.log`).

### Revue CTRL n°3 (rapport .git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-3.txt)

- Verdicts : MC93, MC94, P-6 (`f62f8353`), MC95, suivi — **CONFORMES** avec preuves fichier:ligne ; revue devenue **complete** apres execution par l'orchestrateur des trois commandes (overlaps aucun chevauchement, verifier-guide vert, vitest cibles verts).
- Suites appliquees : nit `reduced.ts:117-118` corrige (commentaire `BEFORE DELETE` exact) ; entrees `LIVRAISONS.md` ajoutees pour MC93/94/95 et cette revue.
- **A consigner pour le lot L1 suivant** : `served_scope.accountId` peut rester perime apres une re-inscription en place sous un autre compte (`register` pose `token_account` sans toucher `served_scope`) ; latent — rien ne lit encore `served_scope`, a traiter avec le `pull` filtre.

Reste : L1 (pull filtre par compte + portee par operation au point, lecture de `served_scope` + sa peremption au changement de compte), puis L2 (dossier de conception `dossier-l2.txt` pret). Trou connu masque par la reprise `?reduced=1` : les tables `recordings*`/`recording_consents` de M n'ont pas de portee declaree — un etat reduit sur un espace qui en contient est refuse par `foreign_key_check` et retombe en etat complet ; a declarer par M si elles doivent tenir dans un etat reduit.

### Verify complet sur `f62f8353` : 6 echecs analyses, 2 attentes alignees (`3267fd6a`)

Premier `npm run verify` post-MC93/94/95 : 5 fichiers, 6 essais en echec (2922 reussis, 74 ignores). Triage reel :

- **Environnement (3)** : `access-review-m2` ×2 et `extensions-x3-securite` → `spawnSync unzip/openssl ENOENT` ; `D:\Git\usr\bin` ajoute au PATH ? verts en relance isolee. Limite consignee : ces essais dependent des outils de Git for Windows dans le PATH de la session.
- **Charge (1)** : `extensions-schedule` — timeout 20 s seulement sous le run complet (294 workers) ; vert en relance isolee. Essai sensible au temps de planification, pas un defaut produit.
- **Attente perimee par EC-63 (1)** : `controle-chevauchements` attendait — fiche lue sur sa branche (modifiée) — ; EC-63 cite desormais la reference lue (— sur sa branche \`chantier-b\` (modifiée) —) puisqu'un chantier peut avoir plusieurs branches `devin/*`. Reproduction manuelle : l'outil produit bien la note enrichie ; attente alignee (fichier du chantier controle, modification bornee de coordination).
- **Effet voulu de la jonction reduite (1)** : `recordings-shares` attendait la ligne `recording_shares` sur le poste C (Max, ne lit que — Beta —). Joint reduit, C n'a plus le projet principal : `recording_shares.project_id REFERENCES projects(id)` rend la ligne inapplicable ; le tirage non filtre (reste de L1) lui livre quand meme l'operation, dont le rejeu echoue en `FOREIGN KEY constraint failed` — consignee `failed` dans `sync_received`, **`last_seq` avance, la file n'est pas bloquee** (verifie dans `service.ts`). Attente alignee : pas de ligne sur C ; le partage de metadonnees a un non-lecteur disparait, ce qui est plus fort que l'ancien — metadonnees partout, contenu filtre —. A faire disparaitre proprement avec le tirage filtre par compte : l'operation ne devrait plus etre servie a un poste hors portee.
- Correction commit `3267fd6a` ; 36/36 aux deux fichiers rejoues. Verify complet relance sur `3267fd6a` avec `D:\Git\usr\bin` dans le PATH (journal `$env:TEMP\verify-3267fd6a.log`).

### Revue CTRL n°4 + verify vert (`3267fd6a`)

- `npm run verify` sur `3267fd6a` : **2930 tests reussis, 72 ignores ; 106 e2e reussis ; sortie 0**. La ligne `[api] recordingShares.publish Error: FOREIGN KEY constraint failed` dans le journal est la trace attendue de l'operation inapplicable sur le poste reduit (consignee `failed`, file non bloquee).
- Revue CTRL n°4 (rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-4.txt`) : **CONFORME AVEC RESERVE** — les deux attentes sont minimales et durcies (la ligne absente sur C affirme l'isolation R-48) ; format de note verifie a `check-overlaps.mjs:257`, FK verifiee `migrations.ts:236`, non-blocage de la file verifie `service.ts:1420-1421`. Reserve facultative : verrouiller `sync_received.outcome='failed'` sur C dans le test — a porter a M ou au lot L1 (tirage filtre rendra l'operation non servie, l'attente devra alors etre revue).
- Le — 36/36 — et le diff exact sont verifies par l'orchestrateur (execution reelle), complement des limites d'execution de l'agent CTRL.

### MC96 — tirage filtre par compte (fin du lot L1), integre `869cfd1c`

- Agent K `70b0d15b` : `pull` filtre chaque operation a la portee du compte (meme `rowVerdict` que l'etat reduit, fail-closed), memoire `sync_entity_scope` (migration `sync.0012`, station/point seul, empreinte figee ajoutee), `last` adopte par le poste sur refus total, `served_scope` perimee a la reinscription sous un autre compte (nit CTRL n3 resorbe).
- Revue orchestrateur levee (12 fichiers, perimetre K) ; 118/119 cibles verts ; **la trace FK du poste reduit a disparu** — l'operation hors portee n'est plus servie. `npm run verify` complet relance (journal `$env:TEMP\verify-869cfd1c.log`).
- Restes du journal K : realignement reduit (L2, dossier `dossier-l2.txt` pret) ; objets sans ligne ni memoire servis a tous (portee espace, convention) ; une portee qui s'ELARGIT apres coup ne ressert pas les ops deja sautees (convergence a la jonction suivante / L2 — a confirmer dans le lot L2).
- **Revue CTRL n°5** (rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-5.txt`) : **CONFORME AVEC RESERVE** — filtre fail-closed verifie (toute ligne non `delivered` retient l'op, multi-tables compris), `entityScopeServes` identique a `rowVerdict`, `pull.last` sur (point ancien non filtre impossible), `served_scope` fail-closed, migration figee, essais couvrant le cahier. Precision CTRL rectifiee ici : les tables REPLIQUEES de M ont toutes une portee declaree ; `recordings`/`recording_consents` sont des tables STATION (jamais repliquees) — la demande — M : declarer une portee — est sans objet pour la replication.
- Echec verify precedent : `recordings-shares > MC43-M-3` timeout 60 s sous 295 workers (60 970 ms) — **relance isolee : 8,9 s, 27/27 verts** ; test sensible a la charge, meme categorie qu'`extensions-schedule` ; verify complet relance.

### Verify vert sur `deb3565c` et vague 5

- `MC43-M-3` a retimé out une deuxieme fois sous charge ? seuil porte a 120 s (convention du fichier pour ses essais lourds ; commit `deb3565c`, aucune assertion retiree).
- `npm run verify` sur `deb3565c` (PATH `D:\Git\usr\bin`) : **2935 tests reussis, 72 ignores ; 107 e2e reussis ; sortie 0** (journal `$env:TEMP\verify-mc96-c.log`). La trace `FOREIGN KEY` du poste reduit a disparu : le tirage filtre ne sert plus les ops hors portee.
- Arbitrages de moment B pour L2 : `docs/coordination/reponses/REP-20261008-1600-K-L2.md` (10 points tranches, d'apres les recommandations du dossier L2 ; L1 desormais complet).
- Vague 5 lancee : K `4abeefb1` (L2 sous-lots a+b : protocole 2 cote poste + refus v1 + detection du changement de portee, worktree k-afef7f9ea98c) ; Q `14f57239` (variantes L7 N1-N4 : coupure par arret du point, persistance DPAPI, perte/regain de droits, reinscription — nouvelles specs qualite, worktree q-afef7f9ea98c, branche `devin/q-l7-variantes`).

### MC97 — variantes L7 N1–N4 (Q) integrees

- Livraison `4a6c33ee` (6 fichiers, perimetre Q seul — aides `tests/qualite/` et journal inclus) : N1 coupure par arret du processus point puis redemarrage meme dossier/port ; N2 DPAPI persistant apres fermeture applicative (quit propre requis — un kill dur peut rendre le coffre illisible, comportement sain) ; N3 droits retires/rendus propages ; N4 reinscription apres perte du noeud.
- Revue orchestrateur levee ; **4/4 specs verts sur l'assemblage** (19,2 s). `verify` complet differe a la livraison K-L2 (assemblage test-only depuis `deb3565c` ; les specs qualite sont hors suite verify).
- Livraison : `LIV-20261008-1615-Q`. Restent : agent K `4abeefb1` (L2 a/b en cours) ; L7 invite/compte partiel toujours bloques par L4/L5.

### MC98 — L2 a/b (protocole 2 + detection de portee) integre

- Livraison `9b29ba23` (18 fichiers, perimetre K ; fusion `b6cb1689`) : protocole 2 exige cote poste (`assertPointV2` avant register/syncNow/join ; refus v1 lisible UNSUPPORTED, espace utilisable) ; compatibilite v1 preservee (forme 1 aux demandes sans `x-pos-protocol`) ; `served_scope:<noeud>` au point (ecrit a l'inscription depuis `snap_scope`, consomme une fois ; efface a leave) ; tirage v2 a l'intersection serviencourante, extension par `createdIds`, `scopeChanged` idempotent ; poste : `admitPulledOp` (garde de copie, — origine seule — retenue), `noteScopeChange` (signal point fait foi, comparaison locale `null`=non decidable), `needs_realign`, historique `sync.scope_changed`/`scope_restored` ; masquage MC38 applique a la porte de sante ; etats purges a la reinscription.
- Revue orchestrateur levee (diff complet relu) ; revue CTRL n°6 en cours (`6958cab3`) ; `verify` complet en cours sur l'assemblage (`$env:TEMP\verify-mc98.log`).

### Vague 6 lancee (5 agents)

- K `c66760a1` : **L2-c** — copie preparee, transfert donnees station, echange (worktree k-afef7f9ea98c, branche K continue).
- O `27452979` : **L6 a-d** — ecran d'hebergement dit+confirme, refus Q-17, sauvegarde planifiee (tick produit, JAMAIS de tache Windows), doc (worktree s-afef7f9ea98c, `devin/o-l6-hebergement`).
- K `bb89ab65` : **L3-acces** — `projectReach` (entire/partial/guest par port `guestsOf` inatteignable avant L4), reach surfacte, permission derivee invite (worktree k-retrait, `devin/k-l3-droits`).
- Q `80fe1bda` : **rejeu qualite complet sur l'assemblage L2** (worktree q-afef7f9ea98c, branche `devin/q-verify-l2` a `75954d47`) — regression possible du changement de protocole.
- L5 `fe5fbe8f` : **proposition L5-0** (gel des contrats d'extremite de remplacement, lecture seule — reponses aux 8 questions [O] de `l5-liens.txt` §2.6).
- Arbitrages consignes : `REP-20261008-1700-K-L3.md`, `REP-20261008-1700-O-L6.md`. L2 d-g, L4, L3-copies, L5-1+ suivent a la livraison de L2-c.

### Apres integration MC98 : revue CTRL n°6, rejeu qualite Q, verify partiel

- **Revue CTRL n°6** (`6958cab3`, rapport `rapport-revue-6.txt`) : **CONFORME AVEC RESERVE** — relecture ligne a ligne des 8 points demandes, preuves fichier:ligne. **Un vrai defaut trouve** : `authority.ts` effacait `served_scope:<noeud>` inconditionnellement a `leave`, meme pour un noeud d'un autre compte (`left:false` rendu mais suivi detruit ? tirage de la victime en panne). **Corrige par coordination `54d7c3e4`** : suppression conditionnee au detachement effectif + deux assertions ajoutees a `sync-move-leave.test.ts` (survie au leave etranger, effacement au detachement reel) — fichier rejoue 19/19 verts. Perimetre confirme (18 fichiers, tous de K). Reserves consignees : `sync.scope_restored` sans essai (couverture facultative) ; — refus table sans portee — du dossier a trancher au moment C de L2-c.
- **Rejeu qualite Q** (`80fe1bda`, rapport `rapports\q-verify-l2.txt`) : suite `tests/qualite` complete sur l'assemblage `75954d47` ? **40 reussis / 0 echec / 1 ignore** (`demarrage-manque`, Linux-only attendu). Protocole 2 exerce : `/2` annonce, `needsRealign`, FORBIDDEN, `old-node` — aucune casse MC98.
- **Verify complet** sur `b6cb1689` : phase vitest terminee 2939/72 ignores, **1 echec** = `MC44-M-2` timeout 60 s sous la charge des 5 agents en vol (vert en isolation, meme classe que `MC43-M-3`) — seuil porte a 120 s, convention du fichier (`edf7969b`). Les e2e n'ont pas tourne (arret du script sur echec vitest) ; le prochain verify complet couvre `54d7c3e4` + `edf7969b` + les livraisons de la vague 6.

### Gel L5-0 adopte (`9b9bd803`) et sixieme agent

- Proposition de l'agent `fe5fbe8f` adoptee : `REP-20261008-1715-L5-0.md`. Decouverte structurante : les tables de copies du poste sont `stationTables`, **videes a la jonction** — inutilisables pour les extremites servies par l'etat reduit ? `link_ends` en schema d'espace (option b revisee), `to_id` sans FK + controle de completude dans `reduceToScope`, copie `link-end` double voie (etat reduit + tirage v2), `id` reel, cycle tranche par le point, `ref_counters` sans objet.
- Agent `d37c46f8` lance pour **L5-1** (migration `core.00xx` `link_ends`, portee via `links.project_id`, type `LinkEnd`, resolution de l'extremite a la lecture) — worktree `q-afef7f9ea98c`, branche `devin/coord-l5-1`. `types.ts` exclu de son perimetre (le port d'extremite sera pose en L5-2 par K ; L3 y travaille deja cote access).
- En cours : `c66760a1` (L2-c), `27452979` (O-L6), `bb89ab65` (L3-acces), `d37c46f8` (L5-1).

### Vague 6 livraisons 2-3 : O-L6 (MC99) et L3-acces (MC100) integres ; L4 et L5-1 lances

- **MC99 O-L6** (`2d65f802`, fusion `10bfcb3d`) : L6 a-d — banniere+confirmation a l'ecran, refus — compte non reserve — (autre exemplaire du meme espace — interpretation bornee ecrite), sauvegarde planifiee 24 h par tick interne produit (jamais de tache systeme), doc alignee. Revue levee ; 84/86 sur l'assemblage (2 ignores Linux-only) ; typecheck 0. Note agent : `ELECTRON_RUN_AS_NODE` fait echouer le lancement e2e si presente.
- **MC100 L3-acces** (`11f13d6e`, fusion `dd36076e`) : `projectReach` pur (entier/partie/invite/rien, arbitrage a?d), permission derivee — invite — par port `guestsOf` seulement, `reach` additif dans `EffectivePermissions`, consequences enrichies. Revue levee ; 23/23 cibles sur l'assemblage ; typecheck+frontieres conformes. Limite : `'guest'` inatteignable tant que L4 n'a pas branche le port.
- **L4.1-4.3 lance** (agent `bd2bafff`, `devin/k-l4-reunions`, arbitrages `REP-20261008-1800-K-L4.md`) : meetings.0002 account_id, participant-compte, document invite deterministe + port `meetingGuests` — debloque `'guest'` de L3. Remise de copies/withdraw/fusion brouillon : apres L2-c.
- `verify` complet relance sur l'assemblage (couvre MC98+correctifs+MC99+MC100 ; journal `$env:TEMP\verify-mc100.log`).
- En cours : `c66760a1` (L2-c), `d37c46f8` (L5-1), `bd2bafff` (L4.1-4.3).

### MC101 — L5-1 : persistance `link_ends` integree (`da70ce00`)

- Livraison `517c23e2` (agent `d37c46f8`, branche `devin/coord-l5-1`, base `9b9bd803`) : 9 fichiers, +354/-24, perimetre respecte (pas de `types.ts` ni `portfolio.ts`, reserves a K/L5-4).
- Revue orchestrateur : levee — reconstruction `links_v2` style `sync.0011` (`to_id` sans FK, `UNIQUE`/index conserves), `link_ends` portee projet via le lien (D1), `toEnd` servi seulement si `items` ne detient pas la cible (D4 : vrai objet prime), `delete` repli `link_ends` pour `toProjectId` (D7), charge D8 sans nom/statut de projet ni type ni dates.
- Choix consigne par l'agent et adopte : `link_ends` **hors** `replicatedTables` — la concordance d'empreintes la comparerait entre postes detenant des extrémités differentes (fausses divergences) ; elle voyage dans l'archive et est reduite par sa portee declaree.
- Fusion : conflit trivial d'empreintes `INTEGRATED` (`hosting.0002` + `core.0010_link_ends`) resolu en gardant les deux.
- Verifications sur l'assemblage : link-ends + migrations-frozen + capture-declarations + sync-portees-coordination **76 reussis / 1 ignore** (dump d'empreintes conditionnel, normal) ; typecheck et lint:boundaries exit 0.
- Reserves reportees a L5-2 (K) : le verdict — remis avec extremite — doit livrer lien et `link_ends` ensemble (sinon `foreign_key_check` refuserait l'etat reduit) ; `DependencyEnd.nature?: 'replacement'` (D8 contrat) attend L5-4 (fichiers COORD/K).
- En cours : `c66760a1` (L2-c), `bd2bafff` (L4.1-4.3).

### MC102 — L2-c : realignement de la copie integre (`94062ce3`)

- Livraison `6e26eb18` (agent `c66760a1`, branche K, base `9b29ba23`) : 13 fichiers, +1704/-67, perimetre K respecte.
- Coeur : `realign.ts` (683 lignes) — etat reduit `GET /v1/snapshot?reduced=1` (en-tete `x-pos-reduced` **exige**, refus sinon), espace ferme, copie preparee **jamais ouverte** dans le dossier voisin, report transactionnel (journal renumere, `pending` dont tous les objets sont de portee perdue -> `local`/`out-of-scope` jamais envoyees ; receptions/copies verbatim ; conflits et divergences des projets perdus retires ; tables propres filtrees par projet ; historique propre ajoute en fin d'`events`, plage `realign` via `sync.0013`), orphelines FK retirees aux seules tables propres (rupture ailleurs = refus), audit de portee `rowVerdict` avant echange, echange par renommages meme volume avec repli, reouverture, reapplication ordonnee (`at-return` en echec, exception de la regle de saut, marque effacee a la reception reussie).
- Fusion : meme conflit trivial d'empreintes resolu (`hosting.0002`, `core.0010_link_ends`, `sync.0013` toutes gardees ; `sync.0013` a aussi son empreinte — lectures — la migration conditionnelle lisant `sqlite_master`).
- Changement de comportement assume (dossier §B.1, signale par l'agent) : le realignement s'execute **au meme cycle** que la detection ; le conflit `right-removed` d'un projet perdu part avec la copie (plus rien a arbitrer localement — `sync.conflicts` vide, refus gardes au journal `refused`). Essais repris en consequence, attentes durcies.
- Verifications sur l'assemblage : sync-realign 5/5 + realign-report 4/4 + migrations-frozen + sync-protocole-negocie + sync-replication **86/87** ; sync-conflicts **73/73** ; typecheck + lint:boundaries exit 0.
- Note : le `verify` complet de 15h47 (`verify-mc100.log`, 2 echecs `sync-portees-coordination` + `migrations-frozen`/`core.0010`) a course avec la fusion MC101 — etat mixte de fichiers, invalide ; les deux fichiers rejoues verts post-fusion.
- Reporte a L2-f : filtrage fin des `sync_content_copies` ; a L2-g : reprise/idempotence + concordance bornee ; `audit.ts` (libelle des plages `realign`/`scope`) = retouche coordination (REP L2 point 1).
- En cours : `bd2bafff` (L4.1-4.3).

### MC103 — L4.1-4.3 : reunions invitees integrees (`e78bc4b3`)

- Livraison `d221e3cd` (agent `bd2bafff`, branche `devin/k-l4-reunions`, base `dd36076e`) : 12 fichiers, +757/-40, perimetre meetings/K respecte.
- L4.1 : `meetings.0002_participant_account` (`account_id` NULL = nom libre, index ; **sans REFERENCES** vers `access_accounts` — ordre de remise non garanti, meme choix que `recordings.0003`) ; `listInvited`/`getGuestCopy` branchees avec refus lisibles (jamais de liste/document faux).
- L4.2 : participant relie a un **compte actif** (inactif refuse `VALIDATION`, inconnu `NOT_FOUND`) ; nom affiche = nom courant du compte, renommage suivi (jointure SQL `access_accounts`, aucun import inter-modules) ; nom libre toujours possible (Q-8) ; deliaison/retrait signalent `withdrawnAccountId` a l'historique (L4.5 le lira).
- L4.3 : `buildGuestDocument` deterministe valide par `guestMeetingDocumentSchema` (fail-closed sur la forme) ; intitule neutre **seulement** sur les points repris d'un element (Q-21b) ; pieces jointes en metadonnees seules ; ni enregistrement ni transcription ni `item_id`/`account_id` ; produits tries par reference. Port `meetingGuests` reel (`guestsOf` trois sens : reunion, `produced_by`, piece jointe ; comptes actifs seulement) — `projectReach` rend desormais `'guest'` par le vrai port (bouchon du test access-reach passe en tete, attendu).
- Choix consignes : `replication`/`managedFiles` non declares volontairement (activation de la capture differee a L4.4 — la declarer maintenant capturerait `meetings.*`) ; `meetings.get` rend le detail interne a l'invite (filtrage fin par methode = arbitrage a venir).
- Controle sur l'assemblage : meetings-guests + meetings + access-reach + migrations-frozen **99/100** (1 ignore : dump d'empreintes) ; typecheck + lint:boundaries exit 0. Agent : 125 cibles + 2957 unit/integration + 92 unit-web verts.
- Reste : L4.4 (replication/capture + remise des copies — **desormais debloque** par L2-c et le port `guestsOf`), L4.5 (tables de copies + libelles coordination), L4.8 (lecture des copies) ; libelles d'historique — copie recue/retiree — = coordination (arbitrage 7).

### Revue CTRL n7 (`rapport-revue-7.txt`) : MC101 CONFORME, MC102 CONFORME AVEC RESERVE — correctifs `d5aa2f13`

- Quatre ecarts bornes trouves sur le realignement, aucune perte silencieuse demontree sur les chemins testes :
  - **D1 (moyenne)** : pas de serialisation `syncNow`/realignement (chemins fixes, `workspace.open` ferme tout autre espace) — fail-closed mais integrite par l'ordre interne seul ? **integre a l'arbitrage L2-g** (`REP-20261008-1930-K-L2g.md`, point 1 : garde en memoire, refus propre d'un second cycle).
  - **D2** : `JSON.parse(r.params)` non protege dans `reapplyAfterRealign` + echec global absorbe en zeros ? des `pending` non marquees seraient sautees au retour (perte silencieuse possible). **Corrige** : try/catch par operation (parse + rejeu), marque `at-return` par echec, et a l'echec global toutes les `pending` restantes sont marquees `at-return` dans la copie echangee.
  - **D3** : `stationFileOwner` LIKE sans `ESCAPE` + `LIMIT 1` sans ordre ? mauvaise attribution possible. **Corrige** : nom echappe (`%`/`_`/`\`), `ESCAPE '\\'`, `ORDER BY` (le premier essai avait un `ESCAPE ''` produit par le gabarit — attrape par le rejeu des tests, corrigé).
  - **D4** : double echec de renommage laissait la copie dans `.realign-ancien` sans le dire. **Corrige** : le message nomme le dossier a remettre en place.
  - **D5 (nits)** : `at-return` effacee au rejeu reussi ; `sync.realigned.data` completee (`stationFiles`, `contentsCarried`). `__rid` inutile conserve (nit, sans effet).
- Reserves consignees pour L2-g/L5-2 : `unscoped` non refuse (borne CTRL6) ; verdict `link` exigeant les deux extremites refuse un lien pose avec `link_ends` (L5-2 doit primer `link_ends` — **bloquant pour servir des extremites**) ; parite `readableProjectsNow`/point a mesurer ; asymetrie — non prouve -> garde — assume.
- Rejeu des fichiers touches : sync-realign + realign-report + protocole-negocie **14/14 verts**, typecheck 0. Commit `d5aa2f13`.

### Controle des chevauchements : invocation locale corrigee

- Un lancement sans option a produit 4502 faux signalements : la base par defaut de l'outil est la branche COORD du registre (`claude/cool-curie-c6snmd`, ancetre de la preparation) — `rev-list base..branche` compte alors toutes les livraisons deja integrees comme — non integrees — sur chaque branche `devin/*`. **Pour la vague locale, l'invocation correcte est `node scripts/controle/check-overlaps.mjs --base devin/preparation-locale`** — verdict : aucun chevauchement (0 bloquant nouveau, 0 connu).
- Question a trancher ensuite : mettre a jour la branche COORD du registre vers `devin/preparation-locale` (fichier du registre, demande — Demandes au coordinateur —) ou documenter le `--base` dans la procedure — a reporter au proprietaire ou en EC suivant.

### MC104 — L2 d/e/f : hors-portee au journal, copies recues, documents de copie (`af5f9b19`)

- Livraison `1dc9469a` (agent `32ddfe12`, branche `devin/k-l2def`, base `6e26eb18` = L2-c) : 15 fichiers, perimetre K respecte (essais `hosting`/`point-package` alignes sur l'annonce `/2` — meme motif qu'a L2-a/b).
- **d** : garde d'envoi `sync_journal` — operation `pending` dont tous les objets designes sont hors portee servie (aucun prouvable garde) ? `local`/`out-of-scope`, jamais renvoyee ; `resend` refuse `out-of-scope`, n'autorise que `old-node`/`not-registered` ; conservatrice (objet non resolu ou a portee espace/compte ? envoyee, le point reste autorite) ; idempotence P31-10 preservee (operation deja appliquee au point exempte).
- **e** : `auditIntegrity` exclut desormais les plages `realign` des trous d'historique (retouche coordination d'`audit.ts`, message fourni par l'agent) ; details du realignement visibles au journal et a l'ecran (`SyncJournal.realigned`, `SyncRunResult.realigned`, compteurs + motifs).
- **f** : copies recues (`sync_content_copies` + lignes recues) filtrees a la presence de la ligne de partage dans l'etat servi reduit ; copie orpheline retiree au lieu d'etre conservee silencieusement ; **protocole 2** : `sync.0014_copy_documents` (station) + `applyCopyDocuments` → `copyDocument` remplace par `(kind,id)`, `withdraw` retire, idempotent ; le point n'emet encore rien (`copies: []` — L4.4 le servira).
- Revue orchestrateur levee ; controle sur l'assemblage : 93/94 puis 82/82 sensibles (realigned/conflits/protocole/replication/copies) + typecheck/lint:boundaries 0 ; rejeu audit 17/19 (2 ignores). Empreinte `sync.0014` ajoutee (conflit `INTEGRATED` resolu en gardant toutes les entrees).
- Limite consignee : transitions invite/lecteur de bout en bout dependantes de L4.4+ ; `copies` vide tant que le point n'emet pas.

### Vague 8 — L2-g et L4.4+4.5 (15ed58c3)

| Agent | Mission | Branche / worktree |
|---|---|---|
| `a9a5d1a3` | **L2-g** : serialisation syncNow/realignement (D1 CTRL n7), reprise apres interruption a chaque etape, idempotence, concordance bornee a la portee, mesure temps/taille | `devin/k-l2g` / `k-afef7f9ea98c` |
| `5d9e6e7c` | **L4.4+4.5** : replication/managedFiles meetings, emission `copyDocument`/`withdraw` au point, `listInvited`/`getGuestCopy` sur `sync_copy_documents` | `devin/k-l4-45` / `s-afef7f9ea98c` |

- Arbitrages : `REP-20261008-1930-K-L2g.md` (d ecrit), `REP-20261008-1945-K-L4-45.md`. Perimetres disjoints : L2-g = `modules/sync/{service,realign,station,index,concordance,scopes}` ; L4.4/4.5 = `sync-server/**` + `meetings/**`.
- Le `verify` de 16:52 (`verify-mc102.log`, 4 echecs : migrations-frozen, meetings, extensions-station, backup-interruptions) a **course avec les fusions MC103/MC104** — fichiers a mi-etat, tous rejoues verts apres fusion ; verify propre relance sur `15ed58c3`.

### Verify complet sur `15ed58c3` (`verify-mc104.log`) — 1 echec e2e corrige (`872ab03f`)

- Vitest : **2981 reussis, 72 ignores, 0 echec** (413 s) — tout vert sur l'assemblage post-MC104.
- e2e : 105 reussis, 1 ignore, **1 echec** — `team-setup.spec.ts:396` attendait — Le point refuse de fournir son etat — pour le jeton revoque ; depuis MC98 (porte de sante lue avant la jonction), le jeton est refuse plus tot par `index.ts:374` (— Le point refuse ce jeton : verifiez son adresse et sa valeur. —) — refus lisible et plus precis, pas une regression. Attente alignee sur le nouveau message ; spec rejouee **verte** (E2E-EXIT=0). Commit `872ab03f`.
- Dette doc consignee pour S : `docs/guide/13-comptes-equipe.md:138` cite encore l'ancien message et la capture `team-setup-04` le montre — a regenerer quand le guide sera retouche.

### MC105 — L4.4/4.5 : copies de reunion servies au tirage v2, lecture des copies (`b4b130a5`)

- Livraison `b4b130a5` (agent `7360c057`, branche `devin/k-l4-45`, base `15ed58c3`, fusion directe) : 10 fichiers, +628/-55.
- **L4.4** : `replication` declaree sur le module meetings (7 tables `meeting_*`, `meeting_attachments` en `managedFiles`) ; `addAttachment` reste non captee (motif — chemin local — `sourcePath`, jamais rejouee — choix sain) ; 5x `newId()` ? `newEntityId()` pour les identifiants imposes au rejeu.
- **Emission au point** (`authority.ts`) : `meetingCopies` relevee a chaque tirage v2 avec noeud attribue — port `guestsOf` (repli SQL equivalent), exclusion du compte qui lit le projet (`accountReadsProject`), `guestDocument` construit au point, empreinte hors `computedAt`, memoire durable `sync_state.meeting_copies:<noeud>` liee au compte (meme discipline que `served_scope`), retrait seulement pour remises connues, borne 1000/reponse avec non-emis non notes — servis —, effacement au `leave` (garde CTRL6 etendue).
- **L4.5** : `listInvited`/`getGuestCopy` lisent `sync_copy_documents` (kind `meeting`), validation `guestMeetingDocumentSchema` a la lecture (fail-closed `INTERNAL` sur ligne corrompue/cle incoherente), bornes `from`/`to` sur la date, ordre date?id, `NOT_FOUND` propre.
- **Ecarts de perimetre ratifies par la coordination** : `core/access/catalog.ts` modifie par l'agent (REP demandait de signaler) — entrees `always` correctes et **necessaires** (les methodes du contrat L4.1 n'avaient aucune entree ; lecture seule par construction, donnees propres au poste) ; `modules/sync/service.ts` touche en commentaires seulement (fichier de L2-g en cours — risque de conflit borne accepte).
- Controle sur l'assemblage : meetings-copies 2/2 (rejeu a horloge fixe + chaine E2E poste?point?poste), meetings-guests 7/7, portees-declarees 1/1, sync-replication 4/4, access-reach, meetings unit **37/37** ; typecheck + lint:boundaries exit 0.
- Limite consignee : copies `item`/`project` toujours vides (autres lots) ; remise des fichiers geres = declaration seule (canal C5/FileRef) ; un poste qui perd son jeton garde ses documents de copie (comportement L2-f).

### Vague 8 bis — agents relances apres annulation

| Agent | Mission | Branche / worktree |
|---|---|---|
| `36d5fefb` | **L2-g** (relance de `a9a5d1a3`, annule) | `devin/k-l2g` / `k-afef7f9ea98c` |
| `7360c057` | **L4.4+4.5** (relance de `5d9e6e7c`, annule) — **livre, integre** | `devin/k-l4-45` / `s-afef7f9ea98c` |

### MC106 — L2-g : serialisation, reprise des reliquats, idempotence, concordance bornee (`f55f660b`)

- Livraison `d770b486` (agent `36d5fefb`, branche `devin/k-l2g`, base `15ed58c3`) : 9 fichiers, +926/-21, perimetre K `modules/sync/**` respecte.
- **D1 corrige** : garde en memoire `syncCycles` par dossier d'espace, partagee entre les instances du service (la session est remplacee pendant l'echange) ; second `syncNow` = `syncBusyResult` lisible, jamais de cycle concurrent ; meme refus au gestionnaire quand la session est absente (fenetre d'echange).
- **Reprise** : scan au demarrage (`createSyncHandlers`) des reliquats `.<nom>.preparation-pos`/`.realign-ancien` sur les espaces connus + parents + dossier par defaut ; `onSessionOpen` pour un espace present ; `recoverRealignResidues` : espace present ? reliquats retires ; espace absent + copie mise de cote ? **remise en place** ; preparation marquee complete (`realign_prepared` pose en dernier du report, apres les fichiers) ? promue (pending ? `at-return`) ; incomplète ? retiree. `realignDirsInProgress` empeche la reprise pendant un echange en cours.
- **Idempotence** : second `syncNow` apres realignement sans nouveau `scopeChanged` ; marque `at-return` effacee sur le chemin — deja present — (exception P31-10) ; point qui avance pendant l'echange non masque (`last_seq` n'occulte pas le signal suivant).
- **Concordance bornee** : `replicatedFingerprintsInScope` (meme verdict `rowVerdict` que l'etat reduit) — la concordance plein-tableau ne joue qu'a l'inscription (`last_seq === null`) ; pas de fausse divergence post-realignement.
- **Mesure** : bilan `en 0,3 s (etat recu 34,7 Ko, copie preparee 1,1 Mo)` — consignee dans le message du cycle et le journal.
- Controle sur l'assemblage : sync-realign 15/15, realign-reprise 8/8, concordance-portee 5/5, protocole 5/5, meetings-copies 2/2 — **39/39** ; typecheck + lint:boundaries exit 0. Agent : suite complete 3002/0 echec, e2e 105/1 (l'echec = l'attente `team-setup` deja corrigee par `872ab03f` — non reprise, fichier d'un autre chantier).
- Conflit de fusion : `K-collaboration.md` (deux entrees datees au meme endroit) resolu en gardant les deux ; `service.ts` fusionne sans conflit (regions disjointes MC105/L2-g).

### Vague 9 — L5-2 livré et intégré (MC107)

| Agent | Mission | Branche / worktree |
|---|---|---|
| `2b349777` | **L5-2** : extrémités de remplacement servies avec leur lien — bloquant CTRL n7 **levé** | `devin/k-l5-2` / `k-afef7f9ea98c` |

- Arbitrage : `REP-20261008-2130-K-L5-2.md` (gel `REP-20261008-1715` applique, capacite annoncee au tirage precisee).

### MC107 — L5-2 : — remis avec extrémité — (`a6eef74b`)

- Livraison `c6c77da7` (agent `2b349777`, base `06750a34`, fusion directe) : 14 fichiers, +922/-38, perimetre K respecte (`types.ts` additif `LinkEndPorts` autorise par le REP, consigne).
- **Verdict** : `rowVerdict` inchange ; `linkServedWithEnd` (decision au point : premiere extremite en vue, cible resolvable hors vue) + `linkEndStatus` (`with-end`/`incomplete` dans la copie servie) ; `reduceToScope` pose les `link_ends` par ecriture directe (charge D8 du point), orphelines enlevees, **completude D1 controlee avant `foreign_key_check`** — un lien garde sans cible ni extremite refuse l'etat. Meme regle a l'audit du realignement.
- **Tirage v2** : capacite `link-end` annoncee par en-tete `x-pos-caps` (additif, point ancien = jamais servi, limite T1 assumee) ; `linkEndCopies` apres les copies de reunion dans la meme borne 1000 ; memoire `link_ends_served:<noeud>` liee au compte, semee par `snap_scope`/realignement, effacee au `leave`.
- **Poste** : `link-end` route vers `sync_state.pending_link_ends` (jamais `sync_copy_documents` — contrainte `sync.0014` gelee) ; pose directe non captee a la fin du tirage (cles FK tenues : projet du lien + objet source) ; `withdraw` purge la file et retire `links` (CASCADE emporte l'extremite).
- Attentes durcies : `sync-etat-reduit`/`sync-join-reduit` — le lien Alpha?Beta est desormais remis **avec** extremite (T1 depasse).
- Controle assemblage : **115/116** (1 ignore attendu — link-ends-remise 4/4, etat-reduit, join-reduit, realign 15/15, reprise, concordance, portees, meetings-copies, empreintes) ; typecheck + lint:boundaries exit 0.
- Limite consignee : la memoire marque — servi — a l'emission — un document perdu en vol n'est pas re-servi seul (le realignement recouvre, meme discipline que `meeting_copies`).

### Revue CTRL n°8 (MC103–MC107) — conforme avec réserves, corrections `2e9a7c8a`

- Rapport : `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-8.txt`. Verdicts : MC105, MC107 **conformes** ; MC103, MC104 conformes avec réserve moyenne ; MC106 réserve mineure. Relecture ligne — ligne, méthode identique aux n°6/7.
- **MC103-1 (moyen) — corrigé** : la permission dérivée — invité — accordait toute lecture dont la cible résolvait — la réunion — `meetings.get` (identifiants de comptes, `itemId` + titres réels des objets listés, `absolutePath` des pièces jointes), `meetings.preparation` (dossier de tout le projet), `meetings.checkProposal` (titres voisins). Correction : liste positive `GUEST_READ_METHODS` dans `access/reach.ts` — seules les lectures rendant **l'objet lui-même** (`items.get`, `items.availableTransitions`, `history.list`, `documents.*` de la production/pièce jointe, `shell.openPath`) restent dérivables ; la surface invité de la réunion est la copie reçue (`listInvited`/`getGuestCopy`, capacités `always`). Essais durcis : unit `access-reach` + intégration `meetings-guests` (meetings.* désormais FORBIDDEN pour l'invitée).
- **MC104-1 (moyen) — corrigé** : le report verbatim de `sync_state` faisait traverser `pending_link_ends` au réalignement (extrémité périmée capable d'écraser une ligne plus fraîche / recréer un lien retiré). Correction : `pending_link_ends` et `realign_prepared` exclus du report — l'état servi fait foi pour `link_ends`, une extrémité encore justifiée est re-servie au prochain tirage.
- **MC106-1 (mineur) — corrigé** : `preparedCopyComplete` consommait la marque `realign_prepared` **avant** le renommage de promotion — un échec persistant du renommage aurait ensuite retiré une copie complète promouvable. Correction : lecture seule de la marque, puis `markPromotedCopy` (pending?`at-return` + consommation) **après** le renommage ; `onSessionOpen` garde le filet déjà en place. Régression ajoutée : renommage bloqué (base ouverte) ? marque gardée, copie intacte, promotion reprise au déverrouillage.
- Contrôle : unit `access-reach` 8/8, `access-reach` intégration 2/2, `meetings-guests` 7/7, `sync-realign` 17/17 (2 essais ajoutés), meetings-copies/link-ends-remise/sync-etat-reduit 8/8 ; typecheck + lint:boundaries exit 0.
- Décision d'arbitrage consignée (F1) : surface invité = l'objet lui-même + copies reçues ; un `meetings.get` masqué reste un travail possible (décision produit).
- Guide : `docs/guide/13-comptes-equipe.md` aligné sur le nouveau refus de jeton ; capture `team-setup-04` **à régénérer** (humain).

### Contre-revue CTRL des corrections (`79c6456b`)

- Agent `6e8b7a4f` (lecture seule) sur `2e9a7c8a` : **F2 CONFORME** (clause bornée, aucun autre chemin, mémoire `link_ends_served` réécrite au report — ré-émission justifiée au prochain tirage), **F3 CONFORME** (marque lue seule, consommée après renommage dans la copie promue, filet `onSessionOpen` intact, aucune fenêtre de `pending` non marqués).
- **F1 ÉCART mineur résiduel** : trois méthodes de la liste dépassaient encore la surface invité — `history.list` (événements : `actor_id`/`accountId`, titres réels des objets listés, noms+empreintes des pièces), `documents.divergences` (résout les objets courants du projet), `shell.openPath` (`files/recordings/<réunion>/*` résout la réunion ? audio sans passer par `recordings.*`/accords R-31). **Resserré `79c6456b`** : les trois retirées de `GUEST_READ_METHODS` ; la remise des pièces aux invités n'étant pas construite, aucune perte côté poste invité.
- Attentes complémentaires corrigées : `sync-pull-filtre` (le lien Alpha?Beta est désormais remis avec extrémité `link_ends` — L5-2, T1 dépassée) ; borne `always` 44?46 dans `access.test.ts` (les deux capacités `always` de MC105).
- Verify complet relancé sur l'assemblage corrigé avec les outils Git for Windows au PATH (openssl/unzip — absents de la session, cause des 3 échecs `ENOENT` du run précédent) ; journal `verify-final.log`.

### Verify complet final sur l'assemblage corrigé (`79c6456b`) — VERT

- Journaux : `.git/devin-local/verify-final.log` + `e2e-final.log` (lancés avec les outils Git for Windows au PATH et `ELECTRON_RUN_AS_NODE` retiré — les deux causes environnementales des échecs du run précédent).
- `check` : typecheck + lint:boundaries + lint:overlaps + vitest — **3 012 réussis, 72 ignorés, 0 échec** (426 s).
- `test:e2e` : **106 réussis, 1 ignoré (attendu), 0 échec** (6,5 min) — `team-setup` verte avec l'attente corrigée.
- Couvre MC98 ? MC107, correctifs `d5aa2f13`/`872ab03f`/`edf7969b`, corrections CTRL n°8 `2e9a7c8a` + resserrement `79c6456b`.
- Rappel environnement : `npm run verify` direct exige les outils Git for Windows au PATH et l'absence d'`ELECTRON_RUN_AS_NODE` — le lanceur `tools/devin-local.ps1` (DEVIN-VERIFIER.cmd) fait les deux.

### Vague 9 lancee le 2026-10-09 ~09:10 — corrections de coordination + 6 agents

**Corrections de coordination (problemes trouves regles) :**
- Stash du worktree K resorbe : la retouche `K-collaboration.md` de l'agent L2-def (BOM + clotures markdown cassees) appliquee et generalisee — 92 clotures `` `` `` reparees en `` ``` `` dans tout le fichier (le stash n'en couvrait que 5 ; le BOM etait deja absent de HEAD) — `bec1a450`, stash supprime apres verification.
- Registre : la ligne COORD declare `devin/preparation-locale` comme branche de coordination (`e50759cd`) — `check-overlaps.mjs` sans `--base` calcule desormais les bases communes contre l'assemblage reel au lieu de `fdf2c1a` perime ; controle rejoue : 0 bloquant.
- `STATUS.md` aligne : mention MC98–MC107 + verify Windows final ; lignes UC-36 (portee `guest`) et UC-42 (L1/L2, L4.1–4.5, L5-1/2) precisees ; aucun etat d'UC change.
- Arbitrages ecrits : `reponses/REP-20261009-0910-K-L46.md`, `-0920-K-L47`, `-0930-K-L53`, `-0940-K-L33-L55`, `-0950-U-L34`, `-1000-S-CAPTURES` (`19298a70`).

**6 agents de fond demarres (tous confirmes lances) :**

| Agent | Mission | Branche / worktree |
|---|---|---|
| `fc43e6bd` | L4.6 fusion du brouillon par sections (node-diff3, trois voies, rejeu deterministe) | `devin/k-l4-6` / `s-afef7f9ea98c` |
| `9183d913` | L4.7 pieces jointes de reunion via C5 (FileRef, octets par `/v1/contents`, invite via `guestsOf`, 404 sans devoiler) | `devin/k-l4-7` / `q-afef7f9ea98c` |
| `b2ff772b` | L5-3 lecture des copies partielles et extremites par le noyau (port de copies additif) | `devin/k-l5-3` / `k-afef7f9ea98c` |
| `e2e54474` | L3.3 + L5-5 : rejeu recu — le point fait foi — (portee transmise) + non-masquage des extremites | `devin/k-l33-l55` / `k-retrait` |
| `ff1bfb23` | L3.4 ecrans : reach par projet affiche, — partie/invite : lecture seule —, invitations listees | `devin/u-l3-4` / `u-l34` (worktree neuf, npm ci requis) |
| `8bc9d59d` | S : capture `team-setup-04` regeneree + audit des autres captures + EC-61 documente | `devin/s-captures-r48` / `ctrl-afef7f9ea98c` |

- Recouvrement de fichier accepte et borne : L4.6 et L4.7 touchent `meetings/service.ts` sur des regions disjointes (saveMinutesDraft ~890-990 vs addAttachment ~650-740) — arbitrage ecrit dans les deux REP, conflit de fusion gere par la coordination.
- Reste apres cette vague : L4.9 (assemblage bout en bout reunions), L5-4 (historique/portefeuille — depend de L5-3), L5-6/L7 (recette), consolidation doc deja integree (`devin/docs-consolidation-local` fusionnee).

### MC108 — L3.3 + L5-5 integres (`ca34707d` + cablage `be68f700`)

- Livraison agent `e2e54474` (worktree k-retrait) : 8 fichiers, +514/-4.
- **L3.3** : `receivedReplayCovers` — rejeu recu (`source`='received') dont la portee transmise couvre la cible ne refait ni decision, ni delegation, ni existence ; jamais deduite du nom de methode ; propagation `ReplayRequest.scopes` -> dispatcher (validation `rowScopeSchema`, <=1000) -> `ReplayState` -> `callInfo().replayScopes`. Touches hors perimetre `dispatcher.ts`/`session.ts`/`types.ts` : additives, ratifiees (precedent MC105).
- **L5-5** : `isReplacementEnd` structurel (ligne `link_ends` + objet absent d'`items`) consulte avant la decision par extremite — une extremite de remplacement n'est jamais re-masquee ; `links.list` non filtre verrouille par test ; masking/catalog inchanges.
- **Signal ouvert traite en coordination** : les appels `replay` du module sync ne transmettaient pas `scopes` — cable `be68f700` sur le chemin du tirage (`op.scopes`, 4 sites : pull, realign x3 dont la restauration de reparation, alignReceivedDecision) ; signatures `realign`/`alignReceivedDecision` elargies a `PulledOpV2`. Laisses : rejeu de mention (op locale sans portee) et reapplication des ops en attente (`sync_ops` ne stocke pas de portee — un refus reste `at-return`, l'effet revient par le tirage ; consigne).
- Controle assemblage : **49/49** (access-replay-scope 5/5, link-ends-mask 3/3, reach, realign 17/17, source-rejeu, etat-reduit, guests) + typecheck + lint:boundaries exit 0.

### MC109 — L3.4 integre (`79812afd`, agent `ff1bfb23`, worktree u-l34)

- Reception par projet affichee avant synchronisation : badge — Partie en lecture seule — / — Invite : lecture seule — / — Non recu par ce poste — sur les cartes (`ProjectsPage`, donnee `access.myPermissions.reach` — methode `always`, aucun refus inscrit) ; libelle `guest` corrige dans `PermissionsTable` ; bloc — Reunions ou ce compte est invite — dans `MineTab` via `meetings.listInvited` (copies recues du compte courant).
- Aucun contrat ni backend touche ; aucun nom masque affiche (consequences en nombres seulement conservees).
- Fusion : conflit de fin de journal K resolu (entrees L3.3+L5-5 puis L3.4 gardees, ordre chronologique).
- Controle assemblage : e2e `access-consequences-reach` **2/2** (dont remise reelle d'une copie a un second poste via un vrai point sync v2) ; typecheck + lint:boundaries exit 0.
- Limites consignees : le bloc invitations n'apparait que pour le compte courant ; `GuestMeetingSummary` n'a pas d'etat — non lu —.

### MC110 — L4.6 integre (`4186f1b0`, agent `fc43e6bd`, worktree s-afef7f9ea98c)

- Fusion du brouillon de compte rendu a trois points **par section** (`src/core/meetings/merge.ts`, node-diff3, pure/deterministe) ; base = texte memorise a `baseRev` (Map session, 8 rev./reunion, evincee ? CONFLICT) ; recouvrement ou structure changee ? CONFLICT + rechargement ; sections non chevauchantes fusionnent.
- Rejeu deterministe (MA48-9) : `mergedSections` + `rev`/`baseRev` re-ancres ecrits dans les params valides avant capture — le rejeu pose, jamais de re-fusion ; divergeant ? CONFLICT puis realignement C4.
- Comportement modifie assume : ecriture a revision depassee SANS modification = no-op (plus de CONFLICT) ; ecriture depassee avec modifs non recouvertes = fusion (avant : CONFLICT sec).
- Fusion : conflit de fin de journal resolu (entree L4.6 apres L3.4). Revue du diff levee (perimetre tenu ; seule la region saveMinutesDraft dans service.ts).
- Controle assemblage : **41/41** (meetings-merge unit 11 + integration 8, meetings, guests, copies, capture-declarations) ; typecheck + lint:boundaries exit 0. Agent : suite complete 3026 verts (3 echecs `ENOENT` environnementaux rejoues verts avec le PATH Git).
- Limite : memoire des bases en session — reouverture du poste entre l'edition et l'enregistrement ? CONFLICT + rechargement (jamais d'ecrasement).
- **Relance dans la vague** : agent `c44bca6d` — **L5-4** historique/portefeuille et extremites (`devin/k-l5-4` / `u-l34`) ; dependance L5-3 levee par arbitrage : resolution des extremites en lecture directe de `link_ends`, raccordement du port de copies reporte a l'integration (`REP-20261009-1030-K-L54`). L4.8 deja couvert par MC105 (`meetingsR48Params` fondu dans `meetingsParams`).

### MC111 — L5-3 integre (`d98b837b`, agent `b2ff772b`, worktree k-afef7f9ea98c)

- Port `stationCopies` additif (`types.ts`, autorise) fourni par `modules/sync/copies.ts` : documents `item`/`project` de `sync_copy_documents` relus et valides par les schemas du protocole 2 + accord cle/document — ligne corrompue = `INTERNAL` (fail-closed), jamais d'absence silencieuse.
- Noyau : `projects.get/list`, `items.get/list` replient sur la copie quand le reel est absent (le reel prime toujours) ; `items.availableTransitions` = `[]` sur copie ; `links.list`/`history.list` inchanges (L5-1/2 couvrent `toEnd`).
- **Lecture seule verrouillee** : garde `write()` dans `handlers.ts` — toute ecriture visant une copie = `FORBIDDEN` — copie recue, en lecture seule — (items, projects, phases, baselines, links, proposals).
- Fusion : conflit de fin de journal resolu ; `types.ts` auto-fusionne (ajouts disjoints).
- Controle assemblage : **53/53** (copies-lecture 20/20, link-ends, remise, realign 17/17, etat-reduit, pull-filtre, meetings-copies, capture-declarations) ; typecheck + lint:boundaries exit 0.
- Signale : `sync_ops` en file visant une ligne devenue copie ? `FORBIDDEN` au rejeu (coherent, a observer aux realignements) ; lectures hors contrat du lot (`projects.columnValues`, `phases.overview`') gardent `NOT_FOUND` — le port suffit pour L5-4 (`portfolio`/`history` le consommeront).

### MC112 — S captures + EC-61 (`4fa04c64`, agent `8bc9d59d`, worktree ctrl-afef7f9ea98c)

- **10 captures regenerees** dont `team-setup-04` (sous Windows la jonction inscrit le poste : la capture montre — Point de synchronisation — / — poste inscrit — la legende et paragraphe du guide reecrits en consequence) ; methode probante : deux passages e2e identiques + distance pixel croisee avec la variance de passage — les fichiers conserves le sont **avec preuve**.
- **EC-61** : deja ecrite au chapitre 2 (encadre — Contenu complet — : export JSON et sauvegarde contiennent toutes les donnees de l'espace, y compris celles des autres comptes) — verifiee, conservee.
- e2e complet par l'agent : 106/1 ignore ; `verifier-guide.mjs` vert (114 images citees) ; Chrome du poste employe pour la conversion WebP (Chromium Playwright non telecharge — meme code canvas que `reduire-captures.mjs`, consigne).
- Reste : revue visuelle humaine des 10 images.

### MC113 — L5-4 integre (`87905a54`, agent `c44bca6d`, worktree u-l34)

- **Contrat additif** : `DependencyEnd.nature` (`'real' | 'replacement' | 'masked'` ; absent = `real`).
- **Portefeuille** : `replacementEnd(LinkEnd)` borne a la charge D8 (reference, titre, etat, categorie, — supprime — à jamais projet, type ni dates) ; `buildEdges` construit l'arete sur `Link.toEnd` quand `to` est absent (le reel prime, D4) ; libelle .vsdx = charge + — hors de la copie detenue — ; `maskEnd` pose `nature: 'masked'`, `isMaskedEnd` admet marque + triplet neutre.
- **Historique** : `withEnd` joint `data.toEnd` a la lecture (ajout seul preserve) ; `describeEvent` du portefeuille resout les deux extremites (reel puis charge marquee) ; renderer : `EndCell` sans bouton (`data-replacement-end`), `linkEventDetail` pour propres + entrants (EC-14).
- **Complement de coordination** : carte — Dernieres modifications — du cockpit — `history-text.ts` decrit desormais un evenement lien avec `data.toEnd` marquee (le fichier appartient a la coordination, le lot l'avait signale hors portee).
- Controle assemblage : **43/43** cibles (link-ends-portfolio 8/8, portfolio-extremite 7/7, dep-graph 5/5, link-ends 4/4, remise 4/4, mask 3/3, history-amont 4/4, portfolio 8/8) + history-libelles 6/6 + typecheck/frontieres 0. Agent : e2e portfolio/vsdx/history-amont 3/3.
- Limites : evenement `deleted` dont l'extremite est partie en CASCADE retombe sur le libelle generique (la donnee n'existe plus) ; `data.toEnd` reflete l'etat a la lecture (`computedAt` le rappelle).

### MC114 — L4.7 integre (`fc970e92`, agent `9183d913`, worktree q-afef7f9ea98c)

- **Deux formes** de `meetings.addAttachment` : `sourcePath` (premier niveau, jamais captee ni transportee — `files.stage` au magasin puis appel capturable de la meme methode en forme `fileRef`+`projectId` via `outsideOperation`) ; forme transportee/rejouee — chemin de materialisation deterministe depuis `newEntityId`, jamais le chemin source ni les octets dans les params.
- **Canal C5** : `ManagedFiles` (`sync/contents.ts`) — meme magasin et routes `/v1/contents`, cle (empreinte, projet) via `managedFiles.projectColumn` (`meetings.0003`, colonne denormalisee + index) ; depot `HEAD` puis `PUT` avant l'envoi des ops (`blocksSend`/`filesPending` — ordre garde, jamais un envoi sans contenu) ; reprise de l'existant (fichier encore au chemin declare -> stage avec empreinte confirmee) ; `ensureForOp` au tirage recu (GET, empreinte+taille verifiees, tirage arrete sur l'operation) ; reception sous le titulaire du jeton + materialisation locale.
- **Point** : borne transport `CONTENT_MAX_BYTES` (128 Mio ; `SHARED_CONTENT_MAX_BYTES` reste la borne module) ; decision invite dans `authority.ts` seulement quand aucun projet lisible — `guestsOf` sur la ligne `meeting_attachments` designant l'empreinte ; retrait/delie/desactive = `404` jamais `410`.
- Controle assemblage : **102/103** cibles (1 ignore attendu) — attachments 3/3 dont chaine A->point->B, invite, retrait ; meetings/copies/guests/merge ; sync-contents, portees-declarees, migrations-frozen ; typecheck/frontieres 0.
- Limites : PUT lit le contenu en memoire (<=100 Mio) ; ligne heritee sans fichier local = `filesPending` permanent (jamais d'envoi sans contenu) ; invite tire les octets a la demande ; pas d'ecran (U).

### En vol — vague 10

- Agent `34530ae0` : **L7** parcours complet R-48 (e2e/integration deux postes + invite + portee reduite), branche `devin/k-l7` (worktree q).
- Agent `f7dcf14d` : **revue CTRL n9** de MC108-MC114 (lecture seule, worktree ctrl).
- Exec : `verify` complet sur l'assemblage post-MC114 (journal `verify-mc114.log`).

### MC115 — L7 integre (`af838d63`, agent `34530ae0`, worktree q-afef7f9ea98c)

- **Preuve bout en bout R-48** : `tests/integration/collaboration-l7-preuve.test.ts` (369 lignes, ~80 assertions) — cinq applications backend reelles + point de synchronisation reel en boucle locale, requetes HTTP brutes relevees.
- Les 8 points de l'arbitrage prouves : jonction reduite + reunion + piece jointe (`PUT` releve) ; lecteur B recoit tout ; invitee C non lectrice : copie en protocole 2 (0 op), document invite, octets sous son jeton, jamais le projet ; tiers : 404 sans devoiler ; compte rendu publie remis aux deux ; brouillon : fusion concurrente transportee (rejeu a l'octet identique) puis collision = CONFLICT lisible ; retrait de l'invitee : copie retiree, contenu 404 jamais 410 pour elle, 200 pour le lecteur ; extremites `link_ends` a l'etat initial et au tirage ; copies en lecture seule ; concordance B<->point et C<->point par `replicatedFingerprintsInScope`.
- Aucun `src/**` modifie — la preuve n'a decouvert aucun defaut borne.
- Controle assemblage : essai **1/1** rejoue vert ; `verify` complet post-MC114 (`verify-mc114.log`) : **3 080 vitest reussis, 72 ignores, 0 echec ; 108 e2e reussis, sortie 0**.
- Limites assumees : boucle locale seule (deux machines reelles + HTTPS hors boucle = recette humaine) ; ecran invite non exerce (spec L3.4 dediee deja verte).

### CTRL n°9 — traitement des écarts (revue `f7dcf14d`, rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-9.txt`)

- Verdicts : MC108, MC109, MC110, MC113, MC114 conformes ; **MC111** deux écarts majeurs.
- **Corrigés en coordination (`fa8255a4`)** :
  - **M110-1** (mineur) : journal `meetings.minutes_edited` déterministe — au rejeu nominal, données de fusion relues des paramètres ré-ancrés (`service.ts`) ; assertion de concordance ajoutée — `meetings-merge.test.ts`.
  - **M109-1** (mineur) : `meetings.listInvited`/`getGuestCopy` n'attribuent les copies qu'au compte titulaire du jeton (`sync_state.token_account`) ; régression ajoutée — `meetings-copies.test.ts`. 17/17 + typecheck/frontières 0.
- **M114-2 — décision** : borne transport 128 Mio conservée (canal `/v1/contents` générique, pas spécifique aux pièces jointes) ; la borne métier 100 Mio des pièces jointes reste au module — pas de changement.
- **Confiés au lot L5-3b** (arbitrage `REP-20261009-1330-K-L5-3B`, agent `652fea06`, branche `devin/k-l5-3b`) :
  - **M111-1** : émetteur au point des copies partielles `item`/`project` (protocole et récepteur prêts, production absente — compte — portée `partial` hors de `readableProjects`).
  - **M111-2** : garde d'accès résolvant la cible dans les copies (`sync_copy_documents`) — lectures seules, réel toujours prioritaire.
  - **M114-1** : balayage des contenus gardés orphelins de pièces jointes.

### MC116 — L5-3b intégré (`88bb7c8f`, agent `652fea06`, fusion `e4249d98`) — écarts majeurs CTRL n°9 levés

- **M111-1 — émetteur au point** (`authority.ts` `partialCopies`, ~l.1158) : documents `project`/`item` servis au tirage v2 (après réunions et extrémités, même borne de 1000) pour les projets `accountReach === 'partial'` du compte du jeton ; décision par objet via `access.accountReadsItem` (règle `items.get` évaluée sur les valeurs, mêmes règles que l'API). Projet sans objet lisible jamais émis (existence/nom non révélés) ; projet lu entier jamais copié (le réel prime — promotion ? `withdraw`). Mémoire `sync_state.partial_copies:<nœud>` livrée au compte, empreintes, non émis non notés servis, effacée au `leave`.
- **M111-2 — accès lecture des copies** (`access/reach.ts` `copyReadGranted` + `COPY_READ_METHODS`, `service.ts` `check`/`filterResult`) : permission dérivée, liste positive de lectures seules ; jamais une cible résolue (le réel prime), jamais une écriture (`FORBIDDEN` — copie reçue, en lecture seule — gardé) ; port `stationCopies` seul chemin, fail-closed.
- **M114-1 — balayage des contenus gardés** : `sweepCandidates` étendu (lignes `managedFiles` + couples du magasin soumis par l'appelant) ; `sweepContents` marque les orphelins — un passage et les retire au suivant (délai de grâce : le dépôt précède la déclaration) ; marques réécrites, jamais de marque morte ; un contenu référencé n'est jamais retiré.
- Contrôle assemblage : **31/31** (copies-partielles 2/2, acces-copies 6/6, point-balayage 1/1, copies-lecture, meetings-copies) + typecheck/frontières/diff-check 0. Agent : 265 vitest verts sur 26 fichiers.
- Limites : point en boucle locale ; la copie partielle ne transporte pas les fichiers joints ; `history.list`/`links.list` ne rendent d'une copie que ce que les tables portent ; pas d'écran (chantier U).

### MC117 — L4.7b intégré (`1166106b` + `20c1fb0c`, fusion `5aac9c15`) ; régression M109-1 levée (`441e6761`) ; verify final vert

- Arbitrage `REP-20261009-1920-K-L4-7B` (examen de coordination après MC116) : trois gels définitifs de la synchronisation des pièces jointes, **reproduits avant correction** (`.git/devin-parallel/l47b-repro-avant.log`) — D1 pièce ajoutée puis retirée avant l'envoi (tirage des lecteurs figé), D2 orphelin balayé au point (lecteur en retard figé ; ouvert par le balayage M114-1 de MC116), D3 contenu perdu des deux côtés (file d'envoi figée).
- Correctif : dépôt couvrant les références des opérations en attente ; verdict — introuvable — (`filesMissing`) pour `404 unknown_content`/`410` sans contenu local ; `blocksSend` limité — l'attente passagère ; `ensureForOp` ne retient plus sur une absence définitive ; bilan qui le dit. Revue : déduplication inopérante (`!seen.add`) corrigée avec essai.
- Régression : `fa8255a4` (M109-1) masquait les invitations tant qu'aucun compte n'était choisi (e2e `access-consequences-reach.spec.ts:198` rouge au verify post-MC116) ? filtre limité au choix d'un **autre** compte de l'espace ; essai ajouté ; spec 2/2.
- Verify post-MC116 : passage 1 = échec d'environnement (`openssl`/`unzip` hors PATH) ; passage 2 = 1 e2e rouge (régression ci-dessus). **Verify final `5aac9c15`** (`verify-mc117.log`/`.exit`) : sortie 0, **3 097 vitest réussis / 72 ignorés / 0 échec ; 108 e2e réussis / 1 ignoré / 0 échec**.

### MC118-MC121 — Vague — défauts et limites — lancée (mission du 2026-10-09, soir)

- **MC118 — K v2** (branche `devin/k-v2`, worktree `k-retrait`, arbitrages `REP-20261009-2100-K-BALAYAGE-DUREE`, `REP-20261009-2100-K-TRANSPORT-FLUX`, `REP-20261009-2230-K-COPIES-PJ-HISTORIQUE`) : balayage des contenus en durée réelle ; transport des fichiers gardés en flux ; capacité `partial-v2` (état des éléments en copie) ; `GET /v1/history` filtré par compte ; `sync.fetchContent` / `sync.fetchCopyAttachment`. Reste non commité du lot durée sauvegardé : `.git/devin-local/k-retrait-reste.patch`.
- **MC119 — U vue partielle** (branche `devin/u-vue-partielle`, worktree `u-l34`, arbitrage `REP-20261009-2200-K-U-VUE-PARTIELLE`) : écran d'un projet tenu en copie (marqueur `copy` ajouté par la coordination, `34eedc40`).
- **MC120 — C pièce jointe indisponible** (branche `devin/c-pj-ui`, worktree `s-afef7f9ea98c`, arbitrage `REP-20261009-2130-C-PJ-INDISPONIBLE`) : disponibilité du fichier — l'écran + récupération (réelles et invitées).
- **MC121 — G validations** (branche `devin/g-validations`, worktree `q-afef7f9ea98c`) : contrôle automatique des 10 captures du guide ; recette deux PC ; recette Windows automatisée au possible.
- Audits en parallèle (lecture seule) : les 126 clauses ouvertes extraites de `STATUS.md` (`.git/devin-local/audit-status-clauses.md`) ; marqueurs TODO/FIXME du dépôt.
- **MC121 (G) — intégré** (`a29f6918`, revue bornée : 4 fichiers nouveaux, docs+script seulement) : `check-captures.mjs` rejoué sur l'assemblage — **10/10 PASS** (WebP 900×552, citées, sans doublon) ; `CAPTURES_A_RELIRE.md` (10 points précis de relecture) ; `VERIFICATION_DEUX_PC.md` (13 étapes, HTTPS+épinglage obligatoire — le point refuse tout HTTP hors boucle ; constat produit noté : l'invitation — une réunion n'a pas d'écran dédié, contournement console) ; `VERIFICATION_WINDOWS_CHECKLIST.md` (automatisable vs humain).
- **MC119 (U) — intégré** (`504fa294`, fusion `e587b64f`, moment C : HORS_ATTRIBUTION levés par attribution de mission dans la fiche U + transfert `ProjectHistory.tsx` de R vers U tracé) : bandeau — Copie partielle — lecture seule —, onglets réduits aux lectures utiles, aucune écriture rendue, champs neutres, — aucun élément visible dans votre périmètre —, historique local distingué + — Récupérer auprès du point — (défensif : `sync.remoteHistory` peut manquer ? — non disponible —). Essais : 16 unit-web nouveaux + e2e réel deux postes + point (`copie-partielle.spec.ts` 1/1). Correctif de coordination : `copies-lecture.test.ts` attendait l'objet strict sans le marqueur `copy` (cassé par `34eedc40`) — attendu ajouté.
- **MC122 (coordination) — lancé** (branche `devin/coord-exports-ec51`, worktree `ctrl-afef7f9ea98c`) : migration des 5 exports restants vers l'aide R-41 (`backup.exportData`, `backup.auditExportCsv`, `imports.exportReport`, `packs.export`, archive d'extension) — clause ouverte EC-51 de l'audit STATUS.
- Audit STATUS (2 agents) : A = 40 résolus/14 ouverts ; B = 38 résolus/3 remplacés/21 ouverts/9 humains. Synthèse exploitée : trou de confidentialité `snapshot()` sans `reduced` (correction après MC118), EC-51 ? MC122, partage R-35 sans écran (vrai chantier restant), UC-42 — réécrire.

- **Adaptations de coordination post-MC119 (`4b5be44b`)** : ? Mon travail ? agr?ge les ?l?ments des copies en totaux d''allure globale ? note `role="status"` : les nombres ne couvrent que le p?rim?tre du compte (`MyWorkPage.tsx`, essai `ux-mon-travail-copie.test.ts` 2/2). Commentaires p?rim?s retir?s : `sync-etat-reduit.test.ts` (r?alignement L2 ? ? faire ? ? livr? `realign.ts`) et `contracts/api/sync.ts` `needsRealign` (idem). `recordingShares.ts:26` v?rifi? : invariant conditionnel exact, non p?rim?.

- **MC120 (C) ? int?gr?** (`70a0fb9d`, fusion `859f5bb7`, doublon fixture lev? `6e57b5bf`) : `Attachment.file` relev? par `lstatSync` ? chaque lecture (lien jamais suivi ? `inaccessible`, taille ? ? `modified`, ENOENT ? `missing`), jamais stock? ni synchronis? ; `meetings.restoreAttachmentFile` repose le contenu du magasin (`files.materialize`, jamais d''?crasement, non capt?e, `sync.fetchContent` tent?e une fois par `invoke` d?fensif) ; Tenue : badge + message exact par ligne, ? Ouvrir ? jamais actif sans fichier, ? R?tablir ? si `restorable`, ? R?essayer ?, `sync.status` paresseux ; copies invit?es : section ? R?unions o? je suis invit? ? + `GuestCopyPanel` (m?tadonn?es seules, ? R?cup?rer ? via `sync.fetchCopyAttachment` d?fensif, aucun chemin local). CH-50 r?solu. Contr?le : typecheck + 64 essais cibl?s verts. En attente de K : `sync.fetchContent`/`fetchCopyAttachment` non branch?s (consommation d?fensive d?j? en place).

- **MC122 (COORD) ? int?gr?** (`6b090bab`, fusion au-dessus de `daaca14`) : les cinq derniers exports passent par l''aide commune R-41 (`prepareExportTarget` + `writeExportFile`/`copyExportFile`) ? `backup.exportData`, `backup.auditExportCsv`, `imports.exportReport`, `packs.export`, `extensions.create` (archive construite et valid?e dans le temp priv? puis publi?e en flux). `overwrite?` confirm? par `shell.chooseSaveTarget` ; omis/faux ? `CONFLICT`, jamais de remplacement implicite ; `replaced` rendu et trac? dans l''historique ; jamais d''export dans l''espace ouvert ; ?crans migr?s (bo?te de remplacement maison retir?e de `LibraryPage`). Contr?le COORD : 0 bloquant ; typecheck + 96 essais cibl?s verts. Clause EC-51 de l''audit STATUS : **r?solue**.

- **MC118a (K) — intégré** (fusion `80944fcd`, commits `af6975a8` balayage + `26d65ba5` transport/magasin v2 + `99d7e56a` registre + fiches `e0dffabe`/`84a9263a`) : délai de grâce en durée réelle (marques horodatées v2 dans `sync_state.sweep_orphans`, 168 h par défaut, `POS_SYNC_SWEEP_GRACE_HOURS` 1–8760, horloge reculée ramenée à maintenant, ancien format migré, passage horaire `unref()`) ; transport en flux (`boundedFetch` : `bodyStream`/`bodyLength`/`sink`, `duplex: half`, boucle locale via `https.request`, PUT du point en temporaire haché — 413/400, temporaires retirés à l'échec) ; magasin du point v2 : octets en fichiers par empreinte dans `contenus-du-point` hors de l'espace et des sauvegardes, dédupliqués entre projets, migration v1 reprenable. Mémoire mesurée : ~10–68 Mio — 99 Mio contre ~400 Mio avant. Contrôle overlap : 0 bloquant (CH-51 reliquat `k-limites` documenté). **Reste MC118b en vol** : partial-v2, `fetchContent`, `fetchCopyAttachment`, `/v1/history` filtré (agent `48bca143` sur `devin/k-v2`).
- **Correctif coordination post-MC118a (`5179b491`)** : trou de confidentialité de l'état initial — `snapshot()` servait l'archive complète — tout jeton sans `?reduced=1`, y compris — un compte restreint (audit marqueurs + audit B). Désormais la réduction est déduite de la portée réelle du compte (`readableProjectsOf` = tous les projets lus entièrement ? état complet, sinon réduit — le drapeau ne lève jamais une réduction). Essais : `sync-etat-reduit.test.ts` réécrit (Lou sans paramètre ? réduit ; Camille ? complet), `sync-join-reduit.test.ts` : les deux scénarios — ancien point — rejoués en administrateur (la simulation par retrait du paramètre ne reproduit plus un vieux point pour un compte restreint — désormais réduit par conception). Typecheck + 6/6 essais verts. Note UC-42 de STATUS mise — jour.
- **MC118b intégré (`e5185ee4` + `dd7cd790`, fusion ort sans conflit)** : prise en charge par la coordination après l'inactivité de l'agent `48bca143` (son patch résiduel non commité, retrouvé dans le worktree après le commit, a été consolidé — garde du titulaire `requireTokenHolder`, segments de cache `safeCacheSegment`, dont deux défauts réels corrigés : traversée possible par identifiant et purge comparée — un segment tronqué). Contenu : `partial-v2` (clé `state` des éléments en copie gâtée par capacité `x-pos-caps`, forme L5-3 conservée sinon, `itemFromCopy` la rend) ; `GET /v1/history` au point filtré par compte (`AccessService.filterHistory` factorisé) + `sync.remoteHistory` (`{source:'point',fetchedAt,events}` ou `{source:'unavailable'}` — point ancien 404, injoignable, corps non-JSON ; jamais persisté) ; `sync.fetchContent` (GET /v1/contents en flux, taille+empreinte vérifiées, `present`/`fetched`) ; `sync.fetchCopyAttachment` (pièce **listée** d'une copie de réunion détenue ? cache `files/.copies/meeting-<id>/<pièce>-<nom>`, FORBIDDEN pour non-titulaire M109-1b, noms hostiles assainis, purge au retrait/remplacement/renommage, hors ligne sert le cache, `{absolutePath}`). Essais : `tests/integration/copies-v2.test.ts` (4 essais) + `copies-partielles`/`copies-lecture` alignés (caps du nœud simulé, marqueur `copy`). Porte sur l'assemblage : typecheck vert, 119/119 essais du périmètre (11 fichiers, 1 ignoré). UC-42 STATUS et LIVRAISONS — jour.
- **Régression e2e trouvée par le verify et corrigée (`f27250af`)** : l'onglet — Propositions — d'un projet réel n'apparaissait plus depuis MC119 (`e587b64f`) — la requête conditionnée par `detail.data` n'avait pour dépendance que `detail.data?.project.copy`, indéfini pour un projet réel : jamais relancée après l'arrivée du détail, onglet absent sur tout projet réel (e2e `proposals.spec.ts` rouge, reproductible). Dépendance sur `detail.data` ; spec de nouveau verte (1,4 s). Revue du motif dans la livraison : seul ce site était défectueux.
- **Verify de fin de vague** : vitest complet = **3166 réussis / 72 ignorés / 1 échec de mesure** (322 fichiers verts, 5 ignorés) : `sync-flux-memoire` a dépassé sa borne `arrayBuffers` (97,5 Mio &gt; 64 Mio) **sous charge parallèle seulement** — 3/3 verts en isolation (réception 53,2 Mio sur ~99 Mio, mesure nominale). échec de mesure intermittent documenté, pas une régression produit. ; e2e = 110 réussis / 1 ignoré / 0 échec (`proposals.spec.ts` corrigé par `f27250af`).
- **écran d'invitation — une réunion (COORD, CH-53)** — constat MC121 levé : `meetings.addParticipant(accountId)` existait sans écran (contournement console dans la recette deux-PC). `Participants` extrait de `SessionPanel` en composant partagé rendu en — Préparation — **et** — Tenue — ; en espace d'équipe : sélecteur des comptes actifs non encore invités (`access.accounts`, droit lu par `callIfAllowed`), invitation d'un compte (badge — Membre —, copie invitée à la prochaine synchronisation L4.4+/L4.5), — Retirer l'invitation — (`updateParticipant accountId:null`) ; hors équipe ou sans droit : nom libre seul, aucun sélecteur. Recette `VERIFICATION_DEUX_PC.md` : parcours écran remplace le contournement console. Branche `devin/coord-invite-reunion` (`7d31b2b`), fusion `feed562b`. Contrôle des chevauchements : CH-53 (écrans réunions — U) couvre l'adaptation ; CH-54 absorbe le conflit de fusion à blanc attendu du reliquat `k-limites` — **verdict — aucun chevauchement trouvé.**. Porte sur l'assemblage : typecheck vert, e2e `meetings-invite` 2/2 + réunions 4/4 (6/6 en 29 s), unit/intégration réunions 22/22. Reste : validation humaine deux PC réels du parcours d'invitation.
- **écrans du partage de transcriptions (R-35, COORD, CH-55)** — dernier reste fonctionnel majeur de la vague : la responsabilité `UC42.partage-enregistrements-module` de M incluait les écrans, jamais livrés avant sa clôture (R-32) ; aucun appel `recordingShares.` dans `src/renderer` sur aucune branche (vérifié). Contrat (16 méthodes) et gestionnaires de M inchangés. Nouveau `RecordingShares.tsx` : `ShareBlock` dans la fiche de l'enregistrement (aperçu — refus explicites par cause, publication avec conservation portée : durée + justification, échéance depuis le partage, jamais automatique tant que le gestionnaire la refuse ; demande d'autorisation ; arrêts/suppressions) ; `SharesSection` sur la page Enregistrements (autorisation du responsable par portées avec dates d'effet `authorizationSinces`, demandes avec décision, partages du projet, copies reçues et lecture du texte) ; hors équipe : mention, aucune commande. Branche `devin/coord-partage-transcriptions` (`6ffe62a4`), fusion `1d1f9df4`. Contrôle chevauchements : CH-55 couvre la zone de M — verdict — aucun chevauchement trouvé —. Porte sur l'assemblage : typecheck vert, e2e `recordings-shares` 2/2 + régressions enregistrements 3/3 (5/5 en 24 s), unit-web partages 8/8, périmètre unit/intégration 123/123 (dont la preuve deux postes du partage). Limite : transcription réelle impossible en e2e (coffre absent, même limite documentée que `recordings.spec.ts`) — la publication et la réception restent prouvées par l'intégration. Reste : recette deux PC réels de la remise de copie.
- **Verify e2e complet post-intégrations (invitation + R-35)** — 113 réussis / 1 ignoré / 1 échec d'environnement : `team-setup.spec.ts` — passer en 'Équipe' rejoindre — a échoué sur `spawnSync sh ENOENT` (session sans `D:\Git\usr\bin` au PATH — exigence documentée) ; rejoué vert en 9,9 s avec l'environnement correct. Bilan réel : **114 essais exécutions verts / 1 ignoré / 0 échec produit**. Typecheck : 0 erreur. Contrôle chevauchements : — aucun chevauchement trouvé —.

### Chantiers restants CH-L / CH-P / CH-T / CH-V (branche `devin/coord-limites-partage2`, 2026-10-10)

- **CH-L — limites connues (`b025e4a5`)** : pagination `remoteHistory` au-delà de 500 (curseur `before`/`nextBefore`, écran), quota du dossier `files/.copies` (borne + éviction LRU) ; MC11-N-3 re-vérifier (trace des accords propres au poste inerte pour un autre nœud). CH-56 résolu.
- **CH-P — partage des enregistrements** : `retention.automatic` (`cdcd4608`, CH-P3 : réglage responsable répliqué, `retire` produit en file à l'échéance, `retireNow`) ; `recordingShares.publishProposals` (`a9032d82`, CH-P1 / EC-54 : extraction équipe = brouillons propres au poste, publication captée une transaction, identifiants imposés au rejeu) ; sorte `audio` (`3015511f`, CH-P2 : enveloppe v2 sans base64, borne 96 Mio, intégrité SHA-256 à l'origine, `copyFile` matérialise la copie reçue, écran complet). CH-57 résolu. Verify complet : 3 191 vitest / 114 e2e / 0 échec.
- **CH-T — moteur de transcription local (`14d224ce`, CH-58 résolu)** : descripteur `transcription-local` / protocole `local-sherpa` (auth none, — ce poste — aucune donnée envoyée —) ; worker isolé `src/backend/stt-worker.ts` par `child_process.fork` (aucun réseau, JSON ligne — ligne, erreurs lisibles) ; sherpa-onnx-node 1.13.8 + sherpa-onnx-win-x64 embarqués ; Whisper small int8 + VAD Silero dans `build/engine` via `scripts/fetch-local-stt.mjs` (sha256 épinglées) ; empaqueté `resources/engine/` (extraResources) ; auto-test exigé avant activation ; WAV décodé confiné `.local-stt` toujours effacé ; jeton de transcription — usage unique. Correctifs du worker : lecture WAV en JavaScript (tampons externes refusés sous Electron), `Vad.front(false)`. Tests : unit 6/6, intégration 16/16 (stub, pannes, concurrence, timeout), e2e `local-stt.spec` sous Electron réel. Vérifié depuis les ressources empaquetées (`Project OS.exe` en `ELECTRON_RUN_AS_NODE`) : auto-test OK, `0.wav` transcrit conforme — `trans.txt`, WAV 8 kHz refusé lisiblement.
- **Harnais** : cloisonnement du temporaire par worker vitest (`tests/setup-tmpdir.ts` → `sync-flux` mesurait les reliquats `pos-managed-*` dans le temporaire système partagé ; un temporaire en vol d''un autre worker l''avait fait échouer une fois ; rejoué vert isolément avant le cloisonnement).
- **CH-V — protocole de validation humaine (CH-59 résolu)** : `VERIFICATION_DEUX_PC.md` porté — **18 étapes** (moteur local hors ligne depuis l''installateur, partages transcription/audio, conservation portée et arrêts, propositions publiées) ; grille PASS/FAIL et pièces — recueillir ; **jamais exécutée entre deux machines** — prête, non validée.
- **Vérification d''ensemble** : typecheck 0 ; vitest **3 207 réussis / 72 ignorés / 0 échec** ; e2e **115 réussis / 1 ignoré** ; `dist:win` construit + inspection conforme (aucun fichier d''essai, racine asar limitée) ; lint:overlaps — aucun chevauchement trouvé —.
- **CH-L3 clôture consignée** : `extensions-station.test.ts` rejoué vert **12/12** sur l''assemblage `14d224ce` ; ligne UC-38 de STATUS close (MC11-N-3 retiré des restes). Branches non intégrées examinées : `origin/claude/recette-windows` (historique séparé de rapports de recette nocturne, sans base commune) et `origin/devin/1791574159-campagne-complementaire-linux` (manifeste de campagne Linux sur base ancienne `fdf2c1a4`) — aucune ne touche la zone du lot ; aucune fusion automatique.
- **Reste, humain uniquement** : mesure R-34 en français sur poste représentatif (~8 Go, sans GPU ; conditionne le choix du modèle, réversible) ; exécution de la recette deux-PC (18 étapes) ; micro réel, fournisseurs réels, parcours enchaîné, signature installateur (EC-18), décisions EC-51/EC-23/EC-12.
- **Point d'intégration** : la fusion de `devin/coord-limites-partage2` dans `devin/preparation-locale` posée en `- [!]` puis **autorisée par le propriétaire le 2026-10-10** (— s'il y a aucune perte tu peux fusionner —) — fusion réalisée avec contrôle de perte (3 conflits documentaires équivalents, aucune ligne perdue).
- **2026-10-10 (session)** : fusion de `devin/coord-limites-partage2` autorisée par le propriétaire et réalisée sans perte (`617e888b` — 3 conflits documentaires équivalents résolus). Revue des écarts : **EC-51 résolu** (aide `export-target.ts` + les cinq derniers exports migrés — MC122 ; fenêtre brute absente de tout export ; essais unitaires, intégration par export et e2e existants) ; **EC-63 résolu** (`devin/ctrl-checkoverlaps-devin` fusionnée) ; **EC-52 : réserve MC11-O-1 levée** (relance de O `3d1d87f6` : état initial dans les réglages du poste, ancien emplacement jamais relu ni sauvegardé). **EC-23 : choix de copie déjà implémenté** — recommandation d'adoption remise au propriétaire. Chantiers ouverts : CH-60 (EC-58), CH-61 (EC-59), CH-62 (EC-60), CH-63 (EC-61), CH-64 (EC-49), CH-65 (EC-19), CH-66 (EC-12 validé par le propriétaire). Question EC-61 posée (export sans données des autres comptes ?).

- **2026-10-10 (session, suite)** : chantiers EC-12/EC-19/EC-58/EC-60 confirmés — quatre agents en parallèle (worktrees `project-os-wt/ec-12`, `ec-19`, `ec-58`, `ec-60`, branches `devin/ec-*` depuis `13aacb37`). Livrés en direct sur `devin/preparation-locale` (`31e39847`) : **CH-61 (EC-59)** — essai — libellé selon le genre — ajouté au CSV du journal et vert 3/3 (`journalActionText` résout le genre avant le libellé générique ; preuve de bout en bout via `backup.auditExportCsv` sur des entrées `recording_share*` réelles) ; **CH-63 (EC-61)** — limite écrite partout : carte — Sauvegarder — de l'écran Sauvegarde et guide 14 (sauvegarde, export JSON et CSV contiennent les données de tous les comptes ; l'avertissement existait déjà sur la carte — Exporter — et au guide 02 — question de l'export filtré posée au propriétaire) ; **CH-64 (EC-49)** — vérification : la limite — parties binaires comptées dans le budget de nœuds — est déjà écrite dans `docs/formats/MATRICE.md` ; restes M2R6-L-5/L-7 levés ? EC-49 closable. Registre : CH-61/CH-63/CH-64 ? résolu.

- **2026-10-10 (session, suite 2 — agent du lot EC-60, worktree `project-os-wt/ec-60`)** : **CH-62 (EC-60) livré**, commit `c1f2a388` sur `devin/ec-60-chemins` (6 fichiers, zone seule) — création refusée nettoyée de bout en bout (`createIn` : racine rendue par `mkdirSync` récursif retirée, ou artefacts seuls dans un dossier préexistant — MC66-CO-4) ; code libuv `UNKNOWN` admis dans `systemCode` ? expliqué, jamais `INTERNAL` (MC66-CO-5) ; restauration : longueur constatée en tête quand le refus (`ENOENT`/`ENAMETOOLONG`/`SQLITE_CANTOPEN`/`IOERR`) porte le dossier choisi via `err.path` — l'`ENOENT` de l'archive n'est plus imputé au dossier (MC80-CO-5) ; sauvegarde préalable : verbe neutre — n'a pas pu être menée — + longueur dite avant la cause pour une cause de chemin (MC79-B-2, MC80-CO-5) ; essais : fichier dédié de nettoyage borné (2/2), UNKNOWN, `SQLITE_READONLY`?`INTERNAL` (MC79-B-4), branches Windows `ENOENT` (MC80-CO-1), intitulés neutres (MC80-CO-3), message du défaut exigé (MC80-CO-4). Preuves : `tsc -p tsconfig.node.json` 0 ; vitest zone 65/68 (3 sauts Windows attendus) ; fichiers adjacents 21/21 ; `check-boundaries` conforme. **Reste : intégration (moment C, revue indépendante + fusion non automatique) ; revérification W2 Windows humaine** ; `docs/RECETTE_WINDOWS_AGENT.md:128` cite l'ancien libellé de la sauvegarde préalable — attendu — ajuster — la recette.
- **Relance 5/5 — moment A appliqué avant CH-60** : `check-overlaps --chantier COORD --base devin/preparation-locale --branche COORD=devin/ec-58-bornes --branche COORD=devin/ec-60-chemins` ? **aucun chevauchement nouveau sur les zones** ; 4 `REGISTRE_ETAT` (— actif — hors vocabulaire des écarts connus) corrigés dans le registre (CH-60/65/66 ? `accepté`, CH-62 ? `corrigé sur branche`) ; — examiner consignés : `FICHIER_ATTRIBUE_AILLEURS_CH-60` (`imports/**` entre COORD `TECH.capture-operations` et R), `FICHIER_PARTAGE_CH-62` (`archive.ts` cité par UC03 A et COORD), `SYMBOLE_DOUBLE_ASSEMBLAGE` (homonymies préexistantes). Revue indépendante non exécutée (agent de lot unique) — à rejouer au moment C.
- **Branches non intégrées examinées (P-8)** : `devin/ec-58-bornes` — sa base `13aacb37` + **travail non commité en cours de l'agent CH-60** (écritures observées 22:31-22:33 : bornes `readSheet`/`parseCsv`/`parseMpx`, `countSheetRows`/`sheetRowsBefore`, `approximateColumnIssues`, essais en rédaction) ; `devin/ec-19-perf` actif (`indicators.ts` modifié 22:35, agent CH-65) ; `devin/ec-12-exemples` en avance (`94f5acfd`, agent CH-66) ; `devin/ec-60-chemins` = ma livraison `c1f2a388`. La vague parallèle de quatre agents (entrée précédente) couvre tous les lots restants de la file : **FILE_ATTENTE annoté — confirmé, ne pas réattribuer — sur CH-60/65/66** — la file séquentielle proposerait sinon un lot déjà pris en charge. Un `git checkout` par mégarde de ma part sur le registre d'ec-58 a été absorbé par l'écriture suivante de l'agent (état rétabli constaté).
### CH-66 (EC-12) livré — `devin/ec-12-exemples`, commit `63ee636a` (2026-10-10)

- **Contenu** : `docs/ergonomie/ECHELLES.md` créé (proposition documentaire neutre : probabilité et impact — 4 niveaux, criticité = probabilité — impact de 1 — 16 avec lectures — Possible — Fort = 6 —, seuil d'alerte 90 % tel qu'implémenté — avertissement quand engagé/réalisé = 90 % du prévu —, cycle d'achat Demandée ? Commandée ? Réceptionnée ? Payée, cycle documentaire, — rien n'est une règle de votre organisation —). Descriptions des champs des trois configurations d'exemple enrichies d'exemples neutres entre guillemets (`risks/recommended.ts` : type + 8 champs ; `finance/recommended.ts` : enveloppe, type, catégorie, 3 montants, reste — engager, charge ; `documents/recommended.ts` : type + 3 champs). Aucun libellé ni aucune règle métier codée ; `module-blocks.ts` inchangé ; pas de nouvelle version de méthode fournie.
- **Vérifications** : `tsc -p tsconfig.web.json` et `tsc -p tsconfig.node.json` : 0 erreur ; `vitest run` sur 17 fichiers de la zone (studio-2, risks, finance, documents, dashboard, view-columns, studio-simulation/pack-editing/form-layout, forms, builtin-frozen, packs, workflow-models, meetings, project-form ; unit-web studio-garde-sortie, module-panels) : **234/234 réussis**. Aucun gel de test sur les descriptions (les gels portent des libellés inchangés).
- **Limites** : ECHELLES.md non relié depuis un écran (lot UI futur) ; la description du type d'objet ne s'affiche que dans le visualiseur de méthode du Studio, jamais — l'exécution ; `FieldInput.tsx:26` pose un `aria-describedby` vers un id inexistant (préexistant, — signaler au responsable UI).

- **2026-10-10 (session, suite 3 — clôture de coordination après la vague EC)** : trois livraisons de la vague relues et **fusionnées par la coordination avec revue** — CH-60 `f8af5208` ? fusion `40acf1bb` (EC-58 : bornes de lecture de tableaux ; revue — zone respectée —, tsc 0, unitaires 121 + intégration 178 verts, attaque CSV > 5 M de valeurs refusée en ~1,8 s, MPX 50 Mio en ~0,4 s) ; **CH-62 `c1f2a388` ? fusion `3ea18725`** (EC-60, chemins longs — la livraison de cet agent ; revue — zone respectée —, 65/68 essais de la zone verts) ; CH-66 `63ee636a` ? fusion `ebb47453` (EC-12). FILE_ATTENTE : CH-60/62/66 cochés avec les fusions ; CH-65 (EC-19) reste `- [ ]` **confirmé — agent toujours en écriture** (non commité dans `project-os-wt/ec-19` : `service.ts`, `indicators.ts`, `workload.ts`, `portfolio-bench.test.ts`, branche — `13aacb37`) : ne pas réattribuer.
- **Registre réparé (défaut préexistant)** : les états des chantiers **C** et **G** de la table des chantiers étaient vides depuis `13aacb37` (fusion — revue des écarts —) — `actif` → `9bf59081`, restaurés à `actif` (C : MC120 rouverte ; G : mission suivante annoncée) ; `check-overlaps` rejoué : **0 bloquant, verdict — aucun chevauchement trouvé.**. Artefact de collage `devin/ec-12-exemples` retiré en fin de ce fichier et de `FILE_ATTENTE.md`.

## SEC-01 corrections ? int?gration CH-78/79/81/82/83 (`8170c89d`)

- **CH-78** `devin/sec-main` `f1608de5` ? fusion `a17bf96a` : `PROJECT_OS_DEV_URL`/origines/vars ignor?s en empaquet?, confiance d'origine exacte (file: confin? ? l'app, dev = origine exacte), garde-fous fen?tre principale (redirect/frame-navigate/download/device-perms/dragdrop/safeDialogs/WebRTC), `showItemInFolder` confin? (espace + aper?us), borne IPC ~448 Mio, `copySecret` =4 Kio, drapeaux affaiblissants relev?s, devTools off en prod, preload extensions sous userData 0700. Tests : `main-trust`+`main-shell` 15 unitaires, `securite-ipc.spec.ts` 3 e2e ? **avant : module absent/?checs ; apr?s : verts**.
- **CH-79** `devin/sec-procs` `a2732692` ? fusion `5c8f1133` : `appIsPackaged()` (`versions.electron`+`!defaultApp`, m?me source qu'`app.isPackaged`) ; `POS_STT_*`/`POS_POINT_ENTRY`/`PROJECT_OS_CONVERTER` ignor?s en empaquet? ; repli cwd interdit en prod ; env worker en liste blanche + `execArgv:[]` ; `settings.json` 0600 ; manifeste via `writeFileAtomic`+fsync ; espace 0700 (POSIX). `packaged-env` 12/12, `workspace-droits` 2/2 ; r?gressions 51+31+23 verts.
- **CH-81** `devin/sec-formats` `a9124977` ? fusion `c8cb10c5` : `partXml` (budget ?l?ments/profondeur) sur parties compagnons XLSX ; `BACKUP_MAX_ENTRIES=200000` ; bornes r?siduelles contrats API (`jsonDocumentSchema`, fieldValues, shell, sync, imports, extensions). TDD : avant 15 ?checs/6 verts ? apr?s 30/30 ; suite compl?te 3358/2 (les 2 = flaky extensions-schedule + borne 5?10 Mio r?align?e, rev?rifi? 58/58).
- **CH-82** `devin/sec-point` `f5e58862` ? fusion `9f4012d0` : `accountOfToken` try/catch?500 + filets processus ; n?uds plafond 16/compte ; snapshot en flux + borne 1 Gio ; timeouts explicites ; POSIX 0700/0600 ; port valid? ; `delete opts.token` ; `quoteIdent` sur les SELECT dynamiques d'autorit? (D-1 zone sync-server). 19 essais nouveaux ; 324 verts rejou?s.
- **CH-83** `devin/sec-divers` `4ff8aae0` ? fusion `8170c89d` : `providers.setKey`/`connectors.setSecret` `min(4)` (mailSetSecret d?j? ? 4 c?t? service ? motif d?di? pr?serv?) ; jetons hosting oubli?s apr?s 60 s (minuterie injectable + e2e Electron r?el). ?cart justifi? : `mailSetSecret` garde `min(1)` contrat (plancher service ?prouv?). Reste signal? : `PromoteWizard.tsx` retient aussi un jeton affich? ? m?me classe que C-6, hors zone CH-83.

**Assemblage** : tsc node+web 0 ; vitest cibl? 75/76 (1 skip POSIX) ; build OK ; e2e `securite-ipc` 3/3 + `hosting` 1/1 + `documents-pdf` 1/1 + `extensions-host` fail-closed attendu sous Windows.

## SEC-01 ? CH-84 int?gr? (`sec-pipeline` ? fusion)

- `7a3e8c34` : garde extraResources dans `check-package.mjs` ? pr?sence exig?e (mod?les whisper-small, vad, stt-worker, sherpa-onnx sous Windows), absences refus?es (`dl/`, archives brutes, m?dias d'essai), borne 1 Gio ; 3 cas factices ex?cut?s (refus sans sherpa / avec dl/ / acceptation compl?te), 15/15 tests unitaires.
- `e05d093e` : Electron **44.7.0** ?pingl? exact (?tait `^44.4.5`), lockfile resynchronis? (`sherpa` `^1.13.8`?`1.13.8`), `DEPENDENCIES.md` revue consign?e. `npx electron --version` = v44.7.0 sur le poste.
- Limite : garde v?rifi?e sur arborescences factices ? ? exercer sur le `win-unpacked` r?el du prochain `dist:win`.

## SEC-01 ? CH-86 int?gr? (`sec-ia` `81fa33e4` ? fusion `dbeaf5b7`)

- SEC-G-1 corrig? : accord `network.hosts` en vigueur (h?tes non vides) ? `applyByPolicy` renvoie `pending: confirmation_required` avec note au journal ; relu en base ? chaque appel (couvre accord donn?/retir? en cours d'ex?cution, versions install?es avant la r?gle, insertions directes).
- Constat `apply_network` d?sormais **bloquant** ? l'inspection (?tait avertissement) : `data.apply` + `network.hosts` = installation refus?e ; `checkGrant` refuse aussi `data.apply` si la version d?clare le r?seau.
- Textes r?align?s (permissions, sensitive, CodePanel, AppliedWrites : les ?critures affich?es ont eu lieu ? en dehors de la p?riode d'acc?s ?).
- Validation humaine consign?e : `proposals.accept` enregistre le compte qui autorise ? aucune d?cision simul?e.
- Preuves : 195/195 tests extensions (15 fichiers), 51/51 cibl?s relus ici, e2e 5/5 apr?s r?alignement des 2 specs obsol?tes (`extensions-apply` = refus d'installation, `extensions-applied` = extension locale).
- Limite : commentaire de contrat `ExtensionAppliedWrites.networkOrigins` (s?mantique ancienne) laiss? au responsable N ? signal? au registre.

### CH-80 (SEC-01) livré — `devin/sec-db`, commit `98bfbede` (2026-10-11)

- **Contenu** : les neuf constats confirmés — SEC-DB corrigés — **D-1** `quoteIdent()` partagé sur tout identifiant interpolé (sync/service, realign, reduced, concordance, scopes, station, contents ; authority ; backup export/anonymize/archive ; meetings/access) + validation `via` — l'emploi ; **D-2** `backup/schema.ts` : catalogue d'objets de schéma **dérivé des migrations** (rejeu en mémoire de l'ensemble déclaré appliqué), restauration/inspection refusent objet inattendu, corps modifié sous nom attendu ou objet attendu absent ; `audit.integrity()` vérifie le SQL exact des déclencheurs du journal ; **D-3** `BACKUP_MAX_TOTAL_BYTES` (256 Gio, borne de produit écrite) refuse le total déclaré avant extraction, espace disque illisible = choix explicite consigné ; **D-6** `util/ancestry.ts` extrait du magasin (frontière respectée) + `requireConfinedPath()` : `writeFileAtomic`/`copyFileAtomic`/`createAppendWriter`/`publishWithoutReplace` refusent lien/jonction — la racine, dans les ancêtres et — la cible ; **D-10** transactions imbriquées en `SAVEPOINT` unique (release / rollback-to), `session.tx` tronque les notifications de la savepoint annulée ; **E-4** copie audio de partage via `writeFileAtomic` confinée sous `files/` ; **C-5** `internalErrorData()` : `INTERNAL` rend générique + `systemCode` seul, jamais message natif ni chemin ; **B-17** `sync.journal` filtré par compte choisi (`sync_ops` par `account_id`, `sync_received` par `account_name` — limitation de schéma écrite), lignes opérationnelles conservées ; **B-18** `session.actor`/`historyActor` tiennent le compte de service (`call-context`), `journalCallEnd` n'écrase plus le compte inscrit par la transaction.
- **Essais** : 10 fichiers de régression nouveaux (34 cas : sqlite-savepoints, sync-identifiants-sql, files-ancetres, dispatcher-erreurs, backup-taille-max, sec-d2-objets-schema, sec-d10-transactions, sec-e4-copie-partage, sec-b17-journal-compte, sec-b18-attribution-service) ; 3 existants adaptés (sync-retrait-declencheurs, sync-review-m3, collaboration-l7-preuve — contrat B-17). Corrections en cours de route : migration figée `recordings.0003` rétablie (garde `migrations-frozen`), fixture ZIP du test D-3 corrigée.
- **Vérifications** : `tsc` 0 erreur ; `lint:boundaries` conforme ; `lint:overlaps` — aucun chevauchement trouvé — ; `vitest run` complet : **3 386 réussis / 3 échecs initiaux tous corrigés et revérifiés / 72 ignorés** (sauts plateforme). e2e non joués dans ce worktree.
- **Limites** : `sync_received` ne porte pas d'`account_id` — deux comptes de même nom partageraient leurs lignes (schéma) ; sous Windows la marche d'ascendance POSIX est éteinte (relevé `lstat` refuse les jonctions, contrôle de propriété absent — limite écrite du chantier K reprise) ; archives saines antérieures aux migrations actuelles : le catalogue suit l'ensemble `applied` de l'archive, pas la version du logiciel.
- **Reste** : intégration par la coordination (moment C, revue indépendante + fusion non automatique) ; ligne CH-80 cochée dans FILE_ATTENTE.

## SEC-01 ? verify complet sur l'assemblage post-CH-80/86 (log `.git/devin-local/verify-post-sec01.log`)

- Unitaires+int?gration : **362 fichiers / 3470 r?ussis**, 73 ignor?s (plateforme), 0 ?chec.
- e2e : **122 r?ussis / 2 ?chou?s / 1 ignor?** au premier passage ; les deux ?checs diagnostiqu?s et r?solus :
  - `team-setup` : **vraie r?gression produit** ? `useRef`/`useEffect` plac?s apr?s le retour anticip? de `PromoteWizard` (introduit par `3f9fda0c`) ? React #310, ?cran ? Mise en place de l'?quipe ? enti?rement en panne. Corrig? en d?pla?ant `closeIssued`+hooks avant le retour (`ef245a6b`) ; rejou? vert.
  - `studio` : toast d'erreur **persistant par conception** recouvrant le bouton ? Nouvelle version ? ; spec r?align?e ? fermeture explicite apr?s assertion (rejou? vert 3/3).
- Bilan corrig? : **e2e 124/124** (122 + 2 r?par?s) + 1 ignor?.
### CH-85 (SEC-01) livré — `devin/sec-enc`, commit `50c0ba23` (2026-11-10)

- **Contenu** : chiffrement **obligatoire** des données qui quittent l'espace — enveloppe **POSENC v1** (`src/backend/modules/backup/crypto.ts` + `docs/formats/POSENC.md`) : première ligne JSON en clair (format, `v`, `kind`, paramètres scrypt `N/r/p` + sel, AES-256-GCM `chunkBytes` + préfixe de nonce, `keyId` optionnel, documentation tierce), corps en blocs `[longueur][chiffré+étiquette GCM]` authentifiés séparément (AAD = en-tête + index + dernier bloc), lecture **positionnelle** sans tout déchiffrer, erreurs normalisées `VALIDATION` uniques pour mot de passe faux / troncature / corruption ; bornes anti-hostiles (en-tête = 64 Kio, `N = 2^20`, mémoire KDF = 512 Mio, sel 16–64, bloc = 64 Mio) vérifiées avant toute dérivation. `.posbackup` manuelles, export JSON (`backup.exportData`), export CSV (`backup.auditExportCsv`) et sauvegardes automatiques avant migration **toujours chiffrés au fil de l'écriture** (`PosencSink` — jamais de ZIP en clair sur disque, même temporaire) ; la relecture de contrôle déchiffre l'enveloppe écrite. Lecteur ZIP en flux (`stream-zip.ts`, 256 Kio, ZIP64, descripteurs de données) sur `ZipSource` — fichier ou contenu POSENC ; restauration/inspection des archives héritées en clair inchangées. Sauvegardes automatiques : clé d'espace de 32 octets tirée au sort, gardée dans le coffre du poste sous `backup/auto-<id>` (`BeforeMigrateInput.secrets`, vue scopée), `keyId` seul dans l'en-tête ; `listAutomatic` liste chiffrées et héritées, — clé absente — rend `encrypted: true, valid: false`. Extension `.posbackup` **réservée au chiffré** : `backup.create` sans mot de passe vers `*.posbackup` refusé (`VALIDATION`) ; les instantanés internes (état servi par un point, archive initiale `etat-initial-*.zip` dans les réglages) restent en clair sous `.zip` — transport interne hors périmètre, restaurable sans clé. Interface : mot de passe + confirmation — la création et aux exports, invite — l'inspection/restauration, état — chiffrée (POSENC v1) — affiché, mention — aucune récupération possible —.
- **Essais** : `tests/unit/backup-posenc.test.ts` (25 cas : aller-retour, mot de passe faux, troncature, corruption, en-tête falsifiée, bornes KDF, `keyId`, hérité en clair) ; intégration migrée (backup, backup-interruptions avec arrêt brutal SIGKILL pendant écriture chiffrée, audit, providers, connectors, hosting, sec-d2, access-review-m2 déchiffre avant scan `unzip`) ; e2e resilience/team-setup (mot de passe), opening-progress (sauvegarde automatique chiffrée de 30 000 fichiers), tous réalignés.
- **Corrections en cours de route** : `PromoteWizard` — crochets React avant le retour anticipé (erreur #310) ; formulaire CSV renommé (`aria-label` distinct — ambiguïté Playwright) ; descripteurs d'archives fermés partout (`point-admin/archive.ts`, lecteurs `StreamZipReader` dans hosting/sync-flux — EPERM Windows au remplacement) ; `tests/helpers/backend.ts` inchangé : chaque application garde son coffre propre (— autre poste, autre coffre — → R1-M-1/R2-M-2 restaurés).
- **Vérifications** (environnement `D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré) : `tsc` 0 erreur ; `lint:boundaries` conforme ; `lint:overlaps` — aucun chevauchement — ; `vitest run` complet : **3 495 réussis / 0 échec / 73 ignorés** (sauts plateforme, 363 fichiers) ; e2e joués : **11/11 verts** (opening-progress 1,2 min, resilience, team-setup, hosting, migration, sync, copie-partielle, access-consequences-reach ×2).
- **Limites** : poste sans coffre chiffré (Linux sans trousseau — `safeStorage` `basic_text`/absent) : la sauvegarde automatique reste produite **en clair** sous `files/backup/auto/` (repli documenté — l'archive ne quitte pas l'espace ; ouverture jamais bloquée) ; exports JSON/CSV matérialisent le document en mémoire (comme avant, +1 tampon chiffré — le flux borné vaut pour les archives) ; un `.posbackup` hérité en clair forgé — la main reste accepté (compatibilité, contrôles du format hérité inchangés).
- **Reste** : intégration par la coordination (moment C, revue indépendante + fusion non automatique) ; décision à acter : le repli en clair des sauvegardes automatiques sans coffre est-il acceptable ou faut-il échouer fermé (bloquerait l'ouverture des espaces — migrer sur ces postes) ? ? **résolu par CH-87** : le repli en clair n'existe plus que sous acceptation explicite et tracée du risque ; sinon échec explicite.

### CH-87 (SEC-01) livré — `devin/sec-vault`, worktree `sec-vault` (2026-11-11)

- **Décision propriétaire appliquée** : — un coffre chiffré pour chaque système d'exploitation — → trousseau du système (`safeStorage`, `secrets.json`, repli `basic_text` toujours refusé) quand elle existe ; sinon — **ou par choix** — un **coffre applicatif** `.posvault` (enveloppe POSENC `kind: 'vault'` ajoutée, scrypt + AES-256-GCM par blocs authentifiés, contenu JSON `{version:1,secrets}` borné 4 Mio/5000 clés, écriture atomique 0o600, mot de passe en mémoire seul, erreur normalisée sans oracle, jamais lu comme vide ni réécrit) ; l'utilisateur peut **déclarer/incorporer un coffre existant** (fichier `.posvault` choisi, chemin dans `vault.json` 0o600) et **changer de coffre en session** (`DelegatingSecretStore` injecté en racine : les vues scoppées des modules suivent le coffre actif sans recâblage). Sans solution : **acceptation explicite du risque** — sans coffre chiffré — → secrets gardés non chiffrés (`secrets.plaintext.json` 0o600) et sauvegardes automatiques en clair, tracée dans les réglages du poste (`vault.json`) **et** le journal de l'espace (`security.vault.risk_accepted`/`risk_revoked` ; sans espace ouvert, inscrite au premier espace ouvert ensuite), **révocable** avec migration des secrets en clair vers le coffre ou suppression.
- **Repli en clair des sauvegardes automatiques conditionné** (`BeforeMigrateInput.vault` : `usable`/`locked`/`riskAccepted` calculé par `VaultManager.state()` au moment de l'appel) : chiffré par clé d'espace quand un coffre chiffré est prêt ; `vaultRequired` (VALIDATION) sans coffre ni acceptation — aucune écriture en clair silencieuse ; erreur dédiée `details.vaultLocked` quand le coffre applicatif est verrouillé — **jamais** le repli ; archive en clair produite seulement sous acceptation et **journalisée** (`security.vault.cleartext_backup` — l'ouverture).
- **API** : `vault.status/create/declare/unlock/lock/forget/acceptRisk/revokeRisk` — méthodes du poste (jamais captées ni rejouées, `STATION_METHOD_PATTERNS` ; `password`/`path` exclus par les règles communes), aucune valeur de secret ne traverse ; catalogue d'accès + libellés de journal centralisés.
- **Interface** : section — Coffre des secrets — + action d'accueil + `VaultGate` (bannière persistante des états verrouillé/absent/risque accepté, panneau complet : créer — l'emplacement choisi, déclarer, déverrouiller, verrouiller, retirer la déclaration, accepter/retirer le risque) ; **déverrouillage paresseux** — toute erreur `details.vaultLocked` ouvre l'invite mot de passe puis l'appel est rejoué (`api/client.ts`) ; message `ProviderDialog` réaligné ; aiguillage de développement `PROJECT_OS_NO_KEYRING=1` (jamais en empaqueté) pour éprouver un poste sans trousseau.
- **Essais** : `tests/unit/appvault.test.ts` (9), `tests/unit/vault-manager.test.ts` (12), `tests/integration/vault.test.ts` (8 : API réelle, journal, gating sauvegarde verrouillé/requis/accepté), `tests/unit-web/vault-deverrouillage.test.ts` (5 : rejeu paresseux, jamais sur `vault.*`, refus remonté).
- **Vérifications** (environnement `D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré) : `tsc` node+web 0 erreur ; `lint:boundaries` conforme ; `lint:overlaps` aucun chevauchement ; vitest ciblé 33+8+5+80 verts (regressions : check-boundaries, contrats SEC-D-7, capture, secrets-context, api-guard, backup 80/80 dont 2 ignorés plateforme) ; `vitest run` complet : **3 531 réussis / 0 échec / 73 ignorés** (sauts plateforme, 372 fichiers) ; `scripts/build.mjs` OK (`dist/`, 26 paquets) ; **suite e2e complète : 125 réussis / 1 ignoré / 0 échec — `LASTEXITCODE=0`** (stderr redirigé : seul bruit Rolldown `[PLUGIN_TIMINGS]`, le code 1 des passages `2>&1` était le NativeCommandError PowerShell, pas un échec produit) dont `tests/e2e/vault.spec.ts` (poste sans trousseau via `PROJECT_OS_NO_KEYRING=1` : risque accepté tracé ? coffre créé ? verrouillé/déverrouillé, relance vérifiée).
- **Corrections en cours de route** : borne du catalogue — always — relevée 49 ? 57 (`tests/unit/access.test.ts`, motif CH-87 consigné : les huit `vault.*` sont des réglages du poste, jamais les données de l'espace) ; ambiguïté de localisateur e2e — le bouton de sortie du panneau renommé — Fermer le panneau — (le — de la modale porte déjà `aria-label="Fermer"`).
- **Limites** : `secrets.json` existant n'est pas migré automatiquement vers un coffre applicatif (le trousseau OS reste prioritaire quand utilisable ; bascule possible par — retirer la déclaration — côté coffre applicatif — les secrets OS restent dans le fichier d'origine, coexistence assumée par `activeStore()`) ; `docs/securite/REGISTRE_CONSTATS.md` : ligne SEC-C — ajouter par la coordination si un constat est rattaché.
- **Reste** : revue indépendante + fusion par la coordination ; ligne CH-87 de FILE_ATTENTE cochée.

### CH-87 (SEC-01) intégré — coffre applicatif + acceptation de risque tracée (fusion en avance directe)

- **Moment C** : branche `devin/sec-vault` en avance sur `devin/preparation-locale` ? fusion sans conflit de contenu ; typecheck 0 ; tests coffre sur l'arbre fusionné : **66/66** (vault unit+intégration+posenc+access).
- **Preuve de branche** (arbre identique au fusionné) : 3 531 réussis / 0 échec / 73 ignorés ; e2e **125/125 + 1 ignoré** dont `vault.spec.ts` (poste sans trousseau simulé via `PROJECT_OS_NO_KEYRING=1` : risque accepté tracé ? coffre créé ? verrouillage/déverrouillage ? relance).
- **Paquet distribué** (`dist-win-sec01-b.log`) : `Project-OS-Setup-0.8.0.exe` (309,4 Mio) construit ; `check-package` passé (asar conforme, aucun fichier d'essai, engine sous la borne après filtre `dl/` ajouté dans `electron-builder.yml` — le premier paquet avait été **refusé** pour le cache de téléchargement embarqué, preuve d'efficacité de la garde SEC-H-3). Signature propre : `signAndEditExecutable:false` — décision H-10 ouverte (documentée).
- **REGISTRE_CONSTATS** : ligne SEC-C-9 ajoutée (coffre applicatif / déclaré / acceptation tracée).

### CH-96 (SEC-B-15 / SEC-92) livré à `devin/sec-b15`, worktree `sec-b15` (2026-10-12)

- **Décision appliquée** : « on laisse le choix à l'utilisateur, on propose les 3 options » — **aucun code** (défaut,
  comportement inchangé), **code opt-in par compte**, **politique du poste « code exigé »** (`access_station_settings`,
  migration `access.0002_station_settings`, donnée propre au poste jamais répliquée).
- **Backend** : `access/pin.ts` — empreinte scrypt (N = 2^15, r = 8, p = 1, sel 16 o, comparaison `timingSafeEqual`,
  bornes anti-hostiles façon POSENC) dans le coffre du poste, clé `access/pin.<id du compte>` (identifiant, jamais le
  nom : homonymes distincts) ; `service.ts` : `assertCodeForSelect` avant tout changement de compte (rien n'est écrit
  avant une preuve acceptée), `setAccountCode`/`clearAccountCode` (pose libre à la première déclaration ; changement
  sous `currentSecret` ou capacité « Modifier ou désactiver un compte » — chemin de récupération d'un code oublié,
  tracé, sans porte dérobée), `setStationPolicy` ; temporisation progressive **en mémoire** (250 ms ×2 par échec,
  bornée 30 s, table bornée 100 comptes — philosophie CH-95 sans toucher `vault.ts`) ; échecs tracés `access.denied` ;
  `status` expose `hasCode` (booléen/`null` indéterminé coffre verrouillé) et `requireCode`, jamais de secret.
- **Contrats/catalogue** : `access.selectAccount` + `secret` optionnel, `access.setAccountCode`/`clearAccountCode`/
  `setStationPolicy` ; les trois nouvelles méthodes `always` au catalogue (réglages du coffre/du poste, l'épreuve
  applique elle-même les preuves — borne « always » relevée 57 → 60, motif consigné) ; `isStationEvent` + libellés
  (`access.account_code_set`/`_cleared`, `access.station_policy_set`) ; méthodes déclarées non captées + paramètres
  `secret`/`currentSecret` exclus par `SECRET_PARAM` — rien ne transite vers le journal de synchronisation.
- **Interface** (`MembersPage.tsx`) : dialogue de sélection `required`/`setup-required` (saisie code ou première pose
  sous politique), dialogue « Mon code… »/« Code… » (poser, changer sous preuve, retirer sous preuve ou par
  administrateur sans le code — deux étapes, explication du chemin tracé), case « Exiger un code… », badge « code »
  des comptes, blocage du bouton pendant `retryAfterMs` ; messages : stockage local, jamais dans l'espace, pas de
  porte dérobée, administrateur tracé ; erreurs via `details.accountCode` ; `vaultLocked` → déverrouillage paresseux
  existant (aucun repli « sans vérifier »).
- **Essais** : `tests/unit/access-pin.test.ts` (5 : aller-retour, sel unique, enregistrement illisible/hostile
  `unreadable`, comparaison) ; `tests/integration/access-pin.test.ts` (9 : défaut inchangé, opt-in, temporisation
  progressive `throttled`/`retryAfterMs`, empreinte dans le coffre seul — ni espace ni journal —, politique à
  invitation douce y compris pour le gestionnaire, changement/retrait avec preuves et retrait administrateur tracé,
  homonymes par identifiant, persistance à la réouverture, coffre indisponible `UNSUPPORTED` / verrouillé
  `vaultLocked`) ; e2e `tests/e2e/access-code.spec.ts` (application assemblée : pose, épreuve, faux code + tempo,
  politique → invitation, retrait administrateur, re-pose douce, relance, journal sans code en clair).
- **Vérifications** (Windows, `ELECTRON_RUN_AS_NODE` retiré) : `npm.cmd run typecheck` 0 erreur (node+web) ;
  `lint:boundaries` conforme ; vitest : 14/14 nouveaux verts + voisins 95/95 (access unit+intégration, vault,
  capture-déclarations/précâblage, dispatcher, history-libelles, journal-csv, sec-b17, ux-changement-compte,
  menu-choix) ; `scripts/build.mjs` OK ; **e2e `access-code` : 1/1 vert (9 s)**.
- **Corrections en cours de route** : `MembersPage.tsx` avait été écrit en double encodage UTF-8/CP1252 (126 suites
  mojibake) → réencodé en UTF-8 propre ; conflit de nom `setCode` (état vs action) renommé ; borne « always » 57→60
  justifiée dans `tests/unit/access.test.ts`.
- **Limites écrites** : le code protège l'usage dans l'application, pas les fichiers de l'espace (limite d'écran
  inchangée) ; la réinitialisation par un compte gestionnaire borne la protection à la menace « non-administrateur »
  (résidu documenté au registre) ; temporisation en mémoire seule (repart à zéro à la fermeture) ; la première pose
  est libre (déclaration du compte — écrit à l'écran et dans le guide) ; `hasCode: null` = coffre verrouillé.
- **Reste** : revue indépendante + fusion par la coordination (moment C) ; ligne CH-96 cochée dans FILE_ATTENTE ;
  registre SEC-B-15 passé à « corrigé » avec résidu documenté ; `vault.ts` non touché (CH-95 en vol).

### CH-92 (SEC-01, audit décisionnel) livré — `devin/sec-decisions`, worktree `sec-decisions` (2026-11-11)

- **Contenu** : deux documents d'aide — la décision, aucun code produit ni test modifié.
  - `docs/securite/SEC92_B15_ANALYSE.md` (choix du compte local sans authentification) : inventaire honnête de ce qu'un imitateur local peut faire — lire/écrire sous n'importe quel compte actif dans la copie locale, administration usurpée si compte tout-permissions choisi, sabotage doux `clearToken` — et ce qu'il ne peut pas : émettre sous un autre compte que le titulaire du jeton (double garde poste `mine` + refus point `authority.ts:853`), lire/exfiltrer le jeton, émettre/révoquer des jetons sans la valeur du bootstrap, lectures distantes sous un autre compte (`requireTokenHolder`). Options chiffrées : statu quo documenté (S), code/PIN local par compte dans `ctx.secrets` `access/*` (M — placement déjà décidé dans K-collaboration.md, rendu réalisable par POSVAULT), verrouillage de session (M-L). Points de conception exposés : problème de la première prise du code, comptes invités, poste partagé, `access.disableTeam` local.
  - `docs/securite/SEC92_B16_ANALYSE.md` (jetons de compte sans expiration) : inventaire des identifiants (bootstrap, compte, nœud, absence de jeton de session ; jetons — usage unique hors sujet), portée d'un vol de jeton de compte (toute la portée du compte au point, fenêtre illimitée aujourd'hui), options : statu quo + runbook (S), `expiresAt` additif + rotation B1 admin/B2 auto-rotate (S-M/M), deny-list/epoch (S/M — lecture honnête : `revokedAt` joue déjà le rôle, seule l'annulation globale ajoute quelque chose). Compatibilité parc mixte documentée (ancien point ignore `expiresAt` = dégradation douce ; poste ancien = resaisie existante — l'échéance). **Point d'architecture déterminant exposé** : — un seul jeton actif par compte — rend l'auto-rotation mutuellement coupante entre plusieurs postes du même compte — sous-décision jeton par nœud vs jeton unique.
- **Recommandations** (décision finale au propriétaire) : B-15 ? code local **opt-in par compte** (pose par l'administrateur — la création recommandée) ; B-16 ? `expiresAt` additif + grand-père, rotation `POST /v1/tokens/rotate` si multi-poste rare, sinon jetons par nœud.
- **Vérifications** : lecture seule du code, faits vérifiés — HEAD `3c0a819d` ; diff borné aux deux documents + deux fichiers de coordination ; aucun test exécuté (changement documentaire seul — `tsc`/`vitest` non pertinents).
- **Reste** : intégration par la coordination (fusion non automatique) ; arbitrages du propriétaire sur les recommandations et sous-décisions listées dans chaque document ; `docs/securite/REGISTRE_CONSTATS.md` lignes B-15/B-16 — annoter — décision prise.
### CH-91 (SEC-01) livré — `devin/sec-limites`, worktree `sec-limites` (2026-10-12)

- **Mission** : audit de vérification et de preuve, pas de refonte — confirmer dans le code assemblé chaque limite documentée, l'inertie des extensions sous Windows — tous les points d'entrée (SEC-G-2), et le delta `npm audit` après Electron 44.7.0. Rapport : `docs/securite/SEC91_LIMITES_VERIFIEES.md`.
- **Verdicts** : les huit limites sont **vraies** — aucun constat faux, aucune ligne ajoutée au registre. (1) `sync_received` sans `account_id` : schéma `sync/index.ts`, écriture `account_name` (`sync/service.ts`), filtre par nom avec limite commentée. (2) Ascendance POSIX inerte sous `win32` (`util/ancestry.ts`) ; `lstat` refuse liens et **jonctions** (`util/files.ts`) ; pas de contrôle de propriété sous Windows — assumé et épingle par essai. (3) `.posbackup` hérité en clair : accepté — l'inspection/restauration (`backup/archive.ts`), avertissement = un contrôle listé dans le résumé, pas une bannière. (4) `secrets.json` non migré vers `.posvault` : `main.ts` garde le magasin OS ciblé, coexistence éprouvée par `vault-manager.test.ts`. (5) Exports JSON/CSV matérialisés en mémoire (`backup/export.ts`, `backup/audit.ts`) : **aucune borne applicative**, limite réelle = mémoire (~2–3×) + bornes V8. (6) Verrou anti-sortie-IA : le contournement — `network.hosts` sans `relaysAiOutput` — ne fonctionne pas — le verrou CH-86 lit l'accord réseau **en vigueur** (`broker.ts:585`), indépendamment de la déclaration ; cas d'usage couvert par `extensions-writes.test.ts`. (7) `signAndEditExecutable:false` ? artefact `release/win-unpacked` du clone principal relu : `electronAsarIntegrity` absent de l'en-tête asar **et** du binaire, fusible d'intégrité embarqué = 0 (SEC-H-1 confirmé sur le paquet réel). (8) Borne — toujours permises — = **57** exactement, sur 354 méthodes ; zéro orphelin, les 8 `vault.*` inclus.
- **Inertie extensions `win32`** : tous les points d'entrée tracés (`run`, `panelAction`, planifié, `isolation`, enregistrement de l'hôte, courtier, déclaratif, APIs de métadonnées) — deux verrous fail-closed (`service.ts:1627` ? `UNSUPPORTED` — aucun repli — ; `host.ts:145` re-vérifie `platformStatus` avant tout processus ; `probe.ts:31` `win32.active === false`) ; le code de l'extension n'est jamais extrait sous Windows ; aucun `eval`/`vm`/`spawn`/`fork` dans le périmètre. E2E `extensions-host.spec.ts` : la branche Windows **s'exécute** et exige `expectExplicitFailure` — échec explicite compté comme succès attendu, jamais ignoré.
- **npm audit** (node_modules jonctionné au clone principal) : 10 constats (8 modérés + 2 hauts : `http-cache-semantics` GHSA-ch52-4w7c-c8xp, `source-map-js` GHSA-68fv-2mgg-jv7q ; `sprintf-js` GHSA-hp3w-g68c-fv3c et la chaîne `electron-builder`) — **identiques** au relevé SEC-H-6, delta nul ; `npm audit --omit=dev` = **0** ; `files:` du paquet = `dist/**` seul ? outillage uniquement. `node_modules/electron` = 44.7.0.
- **Essais ajoutés** : `tests/integration/sec91-limites.test.ts` (schéma `sync_received` par `PRAGMA` ; `.posbackup` en clair : inspecté `valid`, `encrypted:false`, avertissement listé, restauration réussie) ; `tests/unit/files-ancetres.test.ts` (+1 cas : marche `null` sous `win32`, non nulle POSIX) ; `tools/check-asar-integrity.cjs` (relecture d'asar : intégrités par fichier vs `electronAsarIntegrity` d'en-tête).
- **Vérifications** : `vitest run` ciblé 32/32 verts (`sec91-limites` 2, `files-ancetres` 9, `extensions-code` 21) ; `npm run typecheck` 0 erreur (node + web) ; audit npm exécuté ; relecture artefact en lecture seule. E2E extensions-host non rejoué ici (lu ligne — ligne ; sa branche Windows éprouvée par la suite post-CH-87 125/125).
- **Corrections en cours de route** : réparation d'encodage `FILE_ATTENTE.md` — les lignes CH-88..92 inscrites en `3c0a819d` contenaient des octets CP1252 bruts (lues U+FFFD) ; réécrites en UTF-8, le reste du fichier est byte-identique ; CH-91 coché dans le même passage.
- **Limites de l'audit** : `npm audit` ne couvre pas les CVE du binaire Chromium/Node (SEC-H-4 — part) ; l'artefact inspecté est le `win-unpacked` existant (pas de reconstruction) ; `windowsChecks` lu mais inatteignable tant que `win32.active === false` (recette X4 requise avant toute activation) ; nuance A.3 consignée (avertissement = contrôle listé, pas bannière).
- **Reste** : revue indépendante + fusion par la coordination ; registre inchangé (aucun constat faux).
### CH-89 (SEC-01) — exécution et classement de `tests/qualite/` — `devin/sec-qualite`, worktree `sec-qualite` (2026-10-12)

- **Mission** : jouer la suite `tests/qualite/` (17 fichiers `.spec.ts`, 41 essais — jamais jouée pendant SEC-01) et classer honnêtement chaque résultat : réussi / échoué-produit / échoué-environnement / sauté / non jouable sur un seul poste.
- **Environnement** : Windows, Node 24.21.0, npm 11.19.0 ; `D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré. Build `node scripts/build.mjs` OK (`dist/`, 26 paquets regroupés). Lancement **par le runner prévu** : `node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts` (dossier temporaire du passage : HOME, XDG_*, TMPDIR — retiré à la fin).
- **Jouabilité** : les parcours « deux postes » **ne demandent pas deux machines** — `equipeDeuxPostes`/`launchAvecCoffre` lancent deux instances Electron **locales** (binaire réel, connexion CDP, pas le chargeur Playwright qui imposerait `--password-store=basic`) plus un vrai point de synchronisation en processus séparé sur 127.0.0.1 (`aides.ts:101-216, 249-309`). Sous Windows le coffre du poste (DPAPI via `safeStorage`) est toujours présent : `avec-trousseau.sh` (variante bash/Linux : `gnome-keyring` + `dbus-run-session`) est **non applicable**, pas un échec — aucun `test.skip` coffre ne s'est déclenché.
- **Bilan final** : **40 réussis / 0 échoué / 1 sauté** en 7,6 min (log `test-results/logs/qualite-run2-full.log`). Premier passage brut : **36 réussis / 4 échoués / 1 sauté** — les 4 échecs classés **environnement** (specs écrites avant des changements de produit voulus et documentés ; harnais corrigé, rejoué vert), **aucun échec produit**.

| Spec | Essais | Résultat | Durée | Classement / note |
|---|---|---|---|---|
| `arret-processus` | 5 | réussi | 0,1–30,6 s ch. | Gardes A–E (SIGKILL de secours, point non démarré) — Windows couvert par le spec lui-même. |
| `coffre-restart` | 1 | réussi | 11,5 s | DPAPI natif : jeton+nœud relus après redémarrage complet, aucun secret en clair dans `secrets.json`. |
| `coupure-point` | 1 | réussi | 27,3 s | N1 : arrêt du processus du point, travail gardé, reprise à la même adresse. |
| `demarrage-manque` | 1 | **sauté** | — | `test.skip(platform !== 'linux')` : relevé des processus par `/proc`, Linux seul — saut attendu, non jouable sous Windows. |
| `droits-balayage` | 2 | réussi | 25,5 s + 1,5 min | Balayage exhaustif des capacités (sans attribution : tout refusé ; portées mêlées Alpha/Beta). |
| `droits-interface` | 1 | réussi après correction harnais | 7,6 s | Échec env : écrit avant UI-02 — Échap sur formulaire modifié ouvre « Quitter sans enregistrer ? » (ConfirmClose, `5d7c79de` CH-68, 11/10) au lieu de fermer ; clic suivant bloqué par le fond modal. Corrigé : aide `quitterFormulaire` (Échap puis « Abandonner les modifications » si la garde s'ouvre). |
| `droits-propagations` | 1 | réussi après correction harnais | 17,9 s | Échec env : `NOT_FOUND: Projet introuvable` à `access.myPermissions({projectId})` — depuis MC102/L2-c (R-48 §B.1, `9b29ba23`+, même jour que le spec) le retrait de tout droit **réaligne la copie de B : le projet est retiré** (« 1 projet(s) retiré(s) »), puis **ré-ajouté** à la réattribution (« 1 ajouté(s) »). Attentes réalignées : `projects.list` refusée FORBIDDEN, `myPermissions` à portée espace (57 always / 0 granted / 297 denied), écriture et lectures refusées FORBIDDEN, droit rétabli de bout en bout. |
| `equipe-deux-instances` | 1 | réussi | 15,5 s | Deux instances locales + point réel : inscription, envoi/réception, conflit « même champ » présenté sur B, révocation. |
| `import-mpx` | 1 | réussi | 3,2 s | MPX « ; », mois/jour/année, séparateur « . », jalon : dates exactes. |
| `import-utf16` | 5 | réussi | 2,1–4,2 s ch. | BOM LE/BE, sans BOM, cyrillique refusé expliqué, écran des formats cohérent (QA-01/02/03/05). |
| `parcours3-reunion-assistee` | 3 | réussi | 3,4–4,1 s ch. | Réunion notée, assistant local, validation humaine ; garde QA-04 verte (anomalie corrigée par M `cae13ed`, entre-temps). |
| `parcours5-extension` | 1 | réussi | 4,2 s | Connexion installée, maître par champ, retrait sans perte, relance. |
| `point-sur-ce-poste` | 1 | réussi après correction harnais | 9,0 s | Échec env : écrit avant O-L6 (`2d65f802`, 08/10) — case « Je confirme que ce poste hébergera les données de l'équipe… » exigée (bouton sinon désactivé, timeout 300 s) ; « Démarrer le point » passe par `window.confirm`, refusé par Playwright sans gestionnaire. Corrigé : case cochée + `page.on('dialog')` accepté. |
| `propositions-deux-postes` | 13 | réussi | 9,3–15,4 s ch. | Gardes QA-07 à QA-12 toutes vertes, y compris QA-08 ×4 choix d'arbitrage — **les anomalies QA qu'elles gardaient sont corrigées entre-temps** (marques `test.fail()` retirées par K, LK14/`20825d9` : un `test.fail()` devenu vert = anomalie résorbée, à noter). |
| `reinscription-poste` | 1 | réussi | 9,6 s | N4 : confirm exigé, autre compte refusé, nouveau nœud, « ancien nœud » renvoyé sur demande. |
| `roles-projet-equipe` | 2 | réussi | 8,1–8,4 s | Attribution propagée à l'écran ; QA-06 verte (responsable attribue, observateur refusé). |
| `sauvegarde-equipe` | 1 | réussi après correction harnais | 4,4 s | Échec env : écrit avant CH-85 (`50c0ba23`, 11/10) — `backup.create` vers `.posbackup` exige désormais `password` (POSENC v1 toujours chiffré, `VALIDATION` sinon). Corrigé : mot de passe jetable passé à create/inspect/restore ×2. |

- **Anomalies découvertes** : **aucune anomalie produit** — les 4 échecs étaient la traîne de changements voulus postérieurs aux specs (contrats et UI vérifiés dans le code et les livraisons K/O/CH-68/CH-85). Aucun `test.fail()` actif dans la suite (`anomalie()` défini dans `aides.ts:69` mais non appelé ; les gardes QA-04/06/07/08/09/10/11/12 passent toutes — preuve que les constats Q historiques sont corrigés sur l'assemblage actuel).
- **Observation d'environnement (mineure)** : à la première exécution, le dossier temporaire du passage `pos-e2e-run-*` (626 Mo, traces Playwright des échecs) n'a pas été retiré par `run-e2e.mjs` — probable verrou Windows pendant l'écriture des traces (retiré manuellement) ; les exécutions suivantes ont été nettoyées normalement. Aucun processus Electron ni point orphelin après les passages.
- **Corrections du harnais** (zone `tests/qualite/` seule, aucun `src/` touché) : `droits-interface.spec.ts` (aide `quitterFormulaire`), `droits-propagations.spec.ts` (attentes réalignement R-48), `point-sur-ce-poste.spec.ts` (case de confirmation + dialogue accepté), `sauvegarde-equipe.spec.ts` (mot de passe `.posbackup`). `tsc -p tsconfig.node.json` : 0 erreur.
- **Limites** : suite jouée sur un seul poste Windows en sources construites (`dist/`) — l'application **distribuée** reste au lot CH-88 ; `demarrage-manque` n'est rejouable que sous Linux ; `avec-trousseau.sh` non applicable ici. Les parcours « deux postes » prouvent le protocole de bout en bout sur boucle locale, pas l'interopérabilité de deux machines réelles.
- **Reste** : ligne CH-89 de FILE_ATTENTE cochée ; intégration/fusion par la coordination (moment C).
### CH-88 (SEC-01) audit — application **distribuée** vérifiée (paquet **non reconstruit**)

- **Lot audité** : `project-os-desktop/release/win-unpacked/Project OS.exe` (246 302 208 o, 11/10/2026 23:14:25) et `Project-OS-Setup-0.8.0.exe` (324 430 706 o, 11/10/2026 23:15:16). **Le paquet n'a pas été reconstruit** — il est antérieur à CH-87 : aucun coffre applicatif (POSVAULT) dans le bundle ; POSENC y est déjà présent (constaté à l'inspection asar et au parcours résilience).
- **Harnais** (`tests/e2e/app.ts`) : `PROJECT_OS_E2E_EXECUTABLE` pointe Playwright vers l'exécutable empaqueté ; chaque `sandbox()` devient un **poste simulé** — `USERPROFILE`/`HOME`/`APPDATA`/`LOCALAPPDATA` renvoyés vers un profil temporaire dédié (les aiguillages `PROJECT_OS_USER_DATA`/`PROJECT_OS_WORKSPACES_DIR` sont ignorés en empaqueté par conception SEC-A-1). Deux pièges de poste caractérisés et contournés : `ELECTRON_RUN_AS_NODE` hérité empêche le démarrage (retiré de l'environnement de lancement) ; un `USERPROFILE` inexistant provoque un arrêt `0x80000003`, et `app.getPath('documents')` échoue sans `%USERPROFILE%\Documents` → l'arborescence de profil (Documents/Desktop/Downloads/AppData…) est pré-créée dans `sandbox()`. Les lancements se font via `--remote-debugging-port=<port>` (CDP) ; l'application journalise alors « `[securite] options de lancement affaiblissantes détectées` » — comportement de garde constaté, attendu.
- **Suite e2e complète en empaqueté** : **88 specs — 121 réussis / 0 échec / 5 ignorés / 0 non exécuté** (résultats `ch88-suite/resultats-tests.json`, journaux par spec `ch88-suite/logs/`). Aucun échec produit.
- **Ignorés (5)** : `documents-pdf.spec` — `PROJECT_OS_CONVERTER` inopérant en empaqueté, convertisseur réel (LibreOffice) absent du poste ; `local-stt.spec` — `POS_STT_WORKER`/`POS_STT_ENGINE_DIR` inopérants, le moteur factice n'est pas injectable (parcours du moteur réel embarqué restant à éprouver) ; `print-port.spec` — pilote son propre binaire Electron de développement, jamais l'exécutable empaqueté ; `vault.spec` — `PROJECT_OS_NO_KEYRING` inopérant **et** lot pré-CH-87 sans coffre ; `extensions-host.spec` — 1 test ignoré plateforme (racine/Linux seulement), l'autre test du fichier est vert. Les sauts CH-88 sont des `test.skip(!!PROJECT_OS_E2E_EXECUTABLE)` **conditionnels** — les tests restent joués en développement, aucune assertion affaiblie.
- **Aiguillages de développement en empaqueté — 8/8 inertes** (`ch88-aiguillages/resultats.json` + re-vérification stderr) : chaque variable réglée sur une valeur hostile/factice (URL `https://evil.example/…`, dossiers factices, worker/point/convertisseur sondés) → **l'interface chargée est toujours l'asar embarqué** `file:///…/resources/app.asar/dist/renderer/index.html`, aucune sonde n'est créée/exécutée, aucun rejet non géré. Pour `PROJECT_OS_DEV_URL`/`PROJECT_OS_USER_DATA`/`PROJECT_OS_WORKSPACES_DIR`, stderr porte l'avertissement attendu « `[securite] variables de développement ignorées en mode empaqueté` » (confirmé en relance ; le `null` de `resultats.json` tient à une regex d'encodage du script de sonde, pas au produit). **Aucune constatation de sécurité** — aucun aiguillage n'affecte le comportement empaqueté.
- **POSENC en empaqueté** : `resilience.spec` vert — espace créé, `.posbackup` chiffré produit (en-tête lu sur le fichier : `{"format":"project-os/encrypted","v":1,…`), archive vérifiée, archive invalide rejetée, restauration dans un **second profil isolé**, données restaurées visibles, filtrage du journal, export CSV chiffré, restauration-en-copie, relance avec l'espace restauré. Le chiffrement fonctionne donc hors mode développement.
- **Install NSIS isolée** : `Project-OS-Setup-0.8.0.exe /S /D=C:\…\Temp\ch88-nsis\Install` → sortie 0 ; l'arbre contient `Project OS.exe`, `Uninstall Project OS.exe`, `resources`, exécutables Electron et locales ; raccourci `Project OS.lnk` créé sur le bureau du profil isolé, cible = `…\ch88-nsis\Install\Project OS.exe` ; lancement de l'exécutable installé → `file:///…/ch88-nsis/Install/resources/app.asar/dist/renderer/index.html` ; `Uninstall Project OS.exe /S /currentuser` → répertoire d'installation et clé de désinstallation `HKCU\…\Uninstall\d54e3c62-…` supprimés.
- **Constats installateur (comportement produit, à connaître)** : (1) une seconde installation par utilisateur **désinstalle silencieusement l'installation existante** avant d'écrire dans `/D=` — l'audit a ainsi effacé l'install 0.8.0 pré-existante du poste (`%LOCALAPPDATA%\Programs\Project OS`) ; attribution probable à l'étape « désinstaller la version précédente » d'electron-builder, attribution exacte installateur/désinstallateur non bissectée ; (2) le désinstallateur supprime `Project OS.lnk` **par nom** sur le bureau/menu Démarrer de l'environnement d'exécution — lancé sans redirection, il a retiré les raccourcis réels du poste ; (3) une clé `Uninstall` d'identité identique est écrasée par la seconde install puis supprimée à la désinstallation ; (4) le raccourci bureau du profil isolé **subsiste après désinstallation** (nettoyage manuel). **Environnement restauré** : réinstallation `/S` à l'emplacement d'origine (même GUID de clé `d54e3c62-…`, `UninstallString` correct, bureau + menu Démarrer régénérés vers `…\Programs\Project OS\Project OS.exe`).
- **Incident d'exploration (corrigé)** : avant l'isolement complet du profil, les premiers lancements ont résolu `app.getPath('documents')` vers le vrai `Documents` et rouvert `Documents\Project OS\Mon espace (2)` (verrou obsolète retiré après extinction du processus). Depuis la redirection `USERPROFILE` + dossiers connus créés, **aucun accès au vrai profil** — horodatages de l'espace réel inchangés sur toute la suite (~40 min).
- **Flaky/environnement** : un échec transitoire de `resilience.spec` lors d'un passage isolé précoce (option « Refonte intranet » absente du filtre Projet à un instant t) — non reproduit ; vert dans la suite complète → classé flaky, pas de défaut produit retenu.
- **Vérifications du harnais** : `tsc -p tsconfig.node.json` 0 erreur, `tsc -p tsconfig.web.json` 0 erreur, `lint:boundaries` conforme.
- **Limites / points ouverts** : moteur STT réel embarqué non exercé en empaqueté (test dev-only) ; coffre applicatif absent du lot (build pré-CH-87) → recette empaquetée du coffre à refaire sur un lot reconstruit ; convertisseur réel non testé (LibreOffice absent) ; attribution exacte du retrait de l'install existante (étape install vs uninstall) non bissectée ; raccourci bureau résiduel après désinstallation (constat produit) ; `--remote-debugging-port` toléré par l'application (signalé dans son propre journal de sécurité — voir si un refus est souhaité).
- **Fichiers livrés** : `tests/e2e/app.ts` (profil isolé par bac à sable en empaqueté), `tests/e2e/vault.spec.ts`, `local-stt.spec.ts`, `documents-pdf.spec.ts`, `print-port.spec.ts` (`test.skip` conditionnels), cette entrée. Merge : coordination.
- **Détail par spec** :

| Spec | Réussis | Échecs | Ignorés | Statut |
|---|---:|---:|---:|---|
| `access-consequences-reach.spec` | 2 | 0 | 0 | Vert |
| `access-consequences.spec` | 1 | 0 | 0 | Vert |
| `access.spec` | 1 | 0 | 0 | Vert |
| `barre-laterale-compte.spec` | 1 | 0 | 0 | Vert |
| `baselines-cost.spec` | 1 | 0 | 0 | Vert |
| `baselines.spec` | 1 | 0 | 0 | Vert |
| `cockpit.spec` | 1 | 0 | 0 | Vert |
| `connectors-mail.spec` | 1 | 0 | 0 | Vert |
| `connectors-webdav.spec` | 1 | 0 | 0 | Vert |
| `connectors.spec` | 2 | 0 | 0 | Vert |
| `copie-partielle.spec` | 1 | 0 | 0 | Vert |
| `dashboard.spec` | 1 | 0 | 0 | Vert |
| `document-active-content.spec` | 1 | 0 | 0 | Vert |
| `documents-exemple.spec` | 1 | 0 | 0 | Vert |
| `documents-export-pdf.spec` | 1 | 0 | 0 | Vert |
| `documents-export-vues.spec` | 1 | 0 | 0 | Vert |
| `documents-macros.spec` | 1 | 0 | 0 | Vert |
| `documents-pdf.spec` | 0 | 0 | 1 | Ignoré |
| `documents-pieces.spec` | 4 | 0 | 0 | Vert |
| `documents.spec` | 3 | 0 | 0 | Vert |
| `extension-origin.spec` | 1 | 0 | 0 | Vert |
| `extensions-applied.spec` | 3 | 0 | 0 | Vert |
| `extensions-apply.spec` | 2 | 0 | 0 | Vert |
| `extensions-code.spec` | 1 | 0 | 0 | Vert |
| `extensions-host.spec` | 1 | 0 | 1 | Vert |
| `extensions-panel.spec` | 1 | 0 | 0 | Vert |
| `extensions-panels-droit.spec` | 1 | 0 | 0 | Vert |
| `extensions-schedule.spec` | 1 | 0 | 0 | Vert |
| `extensions-x3.spec` | 2 | 0 | 0 | Vert |
| `extensions.spec` | 2 | 0 | 0 | Vert |
| `finance-capacity-unit.spec` | 1 | 0 | 0 | Vert |
| `finance.spec` | 2 | 0 | 0 | Vert |
| `formats.spec` | 1 | 0 | 0 | Vert |
| `forms.spec` | 1 | 0 | 0 | Vert |
| `guide-captures.spec` | 1 | 0 | 0 | Vert |
| `history-amont.spec` | 1 | 0 | 0 | Vert |
| `hosting.spec` | 1 | 0 | 0 | Vert |
| `imports-formats-extra.spec` | 1 | 0 | 0 | Vert |
| `imports-refus.spec` | 2 | 0 | 0 | Vert |
| `imports.spec` | 4 | 0 | 0 | Vert |
| `kanban-scroll.spec` | 1 | 0 | 0 | Vert |
| `local-stt.spec` | 0 | 0 | 1 | Ignoré |
| `meetings-invite.spec` | 2 | 0 | 0 | Vert |
| `meetings.spec` | 3 | 0 | 0 | Vert |
| `method-deprecation.spec` | 1 | 0 | 0 | Vert |
| `migration.spec` | 3 | 0 | 0 | Vert |
| `milestone-suggestion.spec` | 1 | 0 | 0 | Vert |
| `module-data.spec` | 1 | 0 | 0 | Vert |
| `opening-progress.spec` | 1 | 0 | 0 | Vert |
| `packs.spec` | 1 | 0 | 0 | Vert |
| `permissions.spec` | 3 | 0 | 0 | Vert |
| `phase-roles.spec` | 1 | 0 | 0 | Vert |
| `phases.spec` | 1 | 0 | 0 | Vert |
| `portfolio-export-vsdx.spec` | 1 | 0 | 0 | Vert |
| `portfolio.spec` | 1 | 0 | 0 | Vert |
| `print-port.spec` | 0 | 0 | 1 | Ignoré |
| `project-form.spec` | 1 | 0 | 0 | Vert |
| `proposals.spec` | 1 | 0 | 0 | Vert |
| `providers-meeting-source.spec` | 1 | 0 | 0 | Vert |
| `providers.spec` | 1 | 0 | 0 | Vert |
| `recordings-micro.spec` | 1 | 0 | 0 | Vert |
| `recordings-shares.spec` | 2 | 0 | 0 | Vert |
| `recordings.spec` | 2 | 0 | 0 | Vert |
| `resilience.spec` | 1 | 0 | 0 | Vert |
| `risks.spec` | 2 | 0 | 0 | Vert |
| `rules.spec` | 1 | 0 | 0 | Vert |
| `save-dialog.spec` | 1 | 0 | 0 | Vert |
| `securite-ipc.spec` | 3 | 0 | 0 | Vert |
| `studio-2.spec` | 2 | 0 | 0 | Vert |
| `studio-garde-sortie.spec` | 1 | 0 | 0 | Vert |
| `studio.spec` | 3 | 0 | 0 | Vert |
| `sync-conflicts.spec` | 1 | 0 | 0 | Vert |
| `sync-move-leave.spec` | 1 | 0 | 0 | Vert |
| `sync.spec` | 1 | 0 | 0 | Vert |
| `team-setup.spec` | 1 | 0 | 0 | Vert |
| `tranche1.spec` | 3 | 0 | 0 | Vert |
| `transition-scope.spec` | 1 | 0 | 0 | Vert |
| `ux-charte-captures.spec` | 1 | 0 | 0 | Vert |
| `ux-droits-sans-trace.spec` | 1 | 0 | 0 | Vert |
| `ux-gains-rapides.spec` | 1 | 0 | 0 | Vert |
| `ux-garde-sortie.spec` | 1 | 0 | 0 | Vert |
| `ux-mon-travail-liste.spec` | 3 | 0 | 0 | Vert |
| `ux-personnalisation.spec` | 1 | 0 | 0 | Vert |
| `ux-six-familles.spec` | 2 | 0 | 0 | Vert |
| `vault.spec` | 0 | 0 | 1 | Ignoré |
| `view-columns.spec` | 1 | 0 | 0 | Vert |
| `workflow-models.spec` | 1 | 0 | 0 | Vert |
| `workspace-lock.spec` | 1 | 0 | 0 | Vert |

- **Reste** : revue indépendante + fusion par la coordination ; ligne CH-88 de FILE_ATTENTE cochée.

### CH-95 (SEC-01, constat CH-90-C-6) livré à `devin/sec-throttle`, worktree `sec-throttle` (2026-12-10)

- **Mission** : temporisation progressive anti-force-brute du déverrouillage du coffre applicatif POSVAULT (option actée par la coordination). Zone : `src/backend/app/vault.ts` + tests coffre + contrat si nécessaire.
- **Design du retard** : formule `min(500·2^(n−1), 30 000)` ms — après le n-ième échec consécutif : 0,5 s, 1 s, 2 s, 4 s, 8 s, 16 s puis 30 s plafond ; appliquée **avant** la tentative suivante : pendant la fenêtre, la tentative est refusée **sans dérivation** (`VALIDATION` + `details.retryAfterMs`, message « patientez encore N s » qui explicite l'attente restante sans révéler le nombre d'échecs). Le refus d'attente ne compte pas comme un échec (fenêtre fixe à l'échec, jamais prolongée par les tentatives refusées — pas de déni de service auto-aggravé).
- **État** : `Map` de module indexée par `resolve(file)` — **mémoire de session seulement**, rien sur disque ; remise à zéro par un déverrouillage réussi ; survit à `lock()` (pas d'échappatoire), à `forget` puis nouvelle `declare` et à toute reconstruction de `AppVaultSecretStore` ; disparue au redémarrage du processus. Horloge injectable : `opts.now` (ms) du store ; `VaultManager` y branche son `clock` (`nowMs()`), `Date.now` par défaut — aucun changement d'interface à `main.ts`.
- **Aucun oracle** : code `VALIDATION` identique partout ; pendant la fenêtre, bon ou mauvais mot de passe rendent la même erreur d'attente (rien n'est vérifié — le scrypt n'est même pas payé). `vault.declare` ne vérifie aucun mot de passe (`peekPosencHeader`, en-tête seule) : rien à temporiser — la couverture porte sur l'`unlock` qui suit, et l'état par chemin rend la redéclaration sans effet sur le compteur. `vault.create` non concerné (il pose le mot de passe initial, rien à forcer).
- **TDD** : `tests/unit/vault-throttle.test.ts` (7 essais) écrit avant, rouge (6/7) avant implémentation, vert après — couvre rafale refusée sans dérivation, progression exacte et plafond, reset au succès, persistance à travers `lock()`/`forget`+`declare`, première tentative retardée sur nouvelle instance, `create` non concerné.
- **Réalignés** (même zone, effet voulu du produit) : `tests/unit/appvault.test.ts` (falsification relue sous un autre chemin — la temporisation est par chemin), `tests/unit/vault-manager.test.ts` et `tests/integration/vault.test.ts` (horloge manuelle injectée, `t += 600` entre échec et succès), `tests/e2e/vault.spec.ts` (rafale → alerte « patientez » → attente 800 ms → succès — le parcours éprouve la temporisation de bout en bout).
- **Docs** : `docs/formats/POSVAULT.md` (section temporisation + limite assumée) ; `src/core/contracts/api/vault.ts` (principe `details.retryAfterMs`, commentaire — aucune forme du contrat changée) ; `docs/securite/REGISTRE_CONSTATS.md` (C-6 → **corrigée**).
- **Essais** : vitest ciblé coffre — **160 réussis / 0 échec / 0 ignoré** en un passage (8 fichiers : vault-throttle 7, appvault 9, vault-manager 12, vault intégration 8, vault-deverrouillage 5, posenc-fuzz 107, secrets 7, secrets-bornes 3) ; + `secret-clipboard` 13 et `secrets-context` (intégration) 1 rejoués verts — **174 essais verts au total**.
- **Vérifications** : `npm.cmd run typecheck` 0 erreur (node + web) ; `lint:boundaries` conformes. E2E non rejoué dans ce worktree (spec mise à jour, à éprouver au prochain passage e2e).
- **Limites assumées** : le compteur est réinitialisé au redémarrage du processus (relancer l'application rend la fenêtre de base 0,5 s) — documenté honnêtement ; la vraie défense reste scrypt ~100 ms/essai + mot de passe robuste, et une copie du fichier attaquée hors-ligne échappe par nature à toute temporisation applicative ; `retryAfterMs` borne l'attente restante (palier déductible, jamais le nombre d'échecs — acté par la consigne `details.retryAfterMs ?`).
- **Reste** : revue indépendante + fusion par la coordination ; ligne CH-95 de FILE_ATTENTE cochée.
### CH-98 (SEC-01) — SEC-H-12 : installateur NSIS durci par script personnalisé

- **Mission** : corriger les constats installateur de l'audit CH-88 (SEC-H-12) par `nsis.include` (décision propriétaire) : (1) une seconde installation désinstallant silencieusement l'existante, (2) désinstallateur supprimant les raccourcis « par nom », (3) identité de désinstallation écrasée au registre, (4) raccourci Bureau résiduel.
- **Livré** : `build/installer.nsh` (nouveau — crochets `customInit` et `customUnInstall`), `electron-builder.yml` (`nsis.include: installer.nsh` explicité), `.gitignore` (`build/` → `build/*` + exception `!build/installer.nsh` : le script devient suivi, `build/engine` reste ignoré), cette entrée.
- **Corrigé et vérifié réellement** — installs/désinstalls silencieuses rejouées dans `%TEMP%\ch98` avec `USERPROFILE`/`APPDATA`/`LOCALAPPDATA`/`HOME` redirigés vers un profil isolé ; les deux clés registre de l'installation réelle du poste ont été **exportées puis masquées** pendant les essais puis **réimportées** (install réelle jamais atteinte par un désinstallateur de test) :
  - **(2) suppression par nom → par cible réelle** : `customUnInstall` lit la cible de chaque `.lnk` via COM (`IPersistFile::Load` + `IShellLinkW::GetPath`, `System::Call` seul — aucun plugin additionnel ; recette compilée et éprouvée dans un `.nsi` isolé avant intégration). Si la cible ≠ `$INSTDIR\Project OS.exe`, la variable `oldDesktopLink`/`oldStartMenuLink` est neutralisée — le `Delete` amont devient sans effet. **Vérifié** : deux leurres `Project OS.lnk` (Bureau + menu Démarrer) pointant `notepad.exe` ont **survécu** à `Uninstall … /S` (avant : supprimés par nom).
  - **Cas nominal confirmé** : un lien dont la cible pointe vers l'exécutable désinstallé **est** supprimé (vérifié deux fois : désinstallation directe et désinstallation appelée par la seconde installation silencieuse).
  - **(4) raccourci Bureau résiduel** : la désinstallation complète ne laisse aucun `Project OS.lnk` dans le profil isolé (ni Bureau ni menu Démarrer). Le résidu constaté par CH-88 tenait à l'absence de redirection du profil au lancement du désinstallateur (artefact de harnais) ; la suppression vérifiée par cible garantit le retrait des liens réels.
  - **(1) réinstallation interactive** : `customInit` affiche un `MessageBox` OK/Annuler dès `.onInit` quand une installation existe (chemin affiché ; « Annuler » → `Quit`, rien modifié ; « OK » → assistant normal). **Vérifié** par énumération des fenêtres du processus (boîte réellement affichée, texte complet, chemin I3 correct) et clic programmatique : « Annuler » sort code 2 avec l'install intacte ; « OK » poursuit vers l'assistant.
- **Limites assumées (documentées au registre)** :
  - **(1) mode `/S`** : aucune interaction n'est possible — la seconde installation désinstalle toujours l'existante silencieusement (`uninstallOldVersion` relance l'ancien désinstallateur en `/S`). Rejoué : I3 effacée par l'install `/S` vers I4. Données utilisateur conservées (`--updated`, `KEEP_APP_DATA`).
  - **(3) identité GUID** : `UNINSTALL_REGISTRY_KEY` unique par `appId` écrasé à chaque installation — par conception (la détection de mise à niveau d'electron-builder en dépend ; changer la clé casserait la détection de l'existante). `InstallLocation`=I4 constaté après réinstallation ; l'install précédente étant désinstallée, l'entrée reste cohérente avec l'état réel.
- **Vérifications** : `npm.cmd run typecheck` 0 erreur ; `npm.cmd run lint:overlaps` « aucun chevauchement trouvé » ; `npm.cmd run dist:win` complet → `release/Project-OS-Setup-0.8.0.exe` produit, NSIS compilé aux deux passes sans erreur (`-WX` actif), `check-package` vert (615 empreintes `tests/` comparées). Poste restauré : clés registre réelles réimportées (valeurs identiques), install réelle et raccourcis réels intacts, aucun artefact temporaire restant.
- **Reste** : revue indépendante + fusion par la coordination ; ligne CH-98 de FILE_ATTENTE cochée ; recette interactive complète à rejouer en recette humaine (le MessageBox n'a été exercé que par clics programmatiques).

### CH-101 (SEC-01, limite CH-87) livré à `devin/sec-migvault`, worktree `sec-migvault` (2026-12-10)

- **Mission** : migration **guidée et consentie** des secrets du fichier historique `secrets.json` (coffre `FileSecretStore` — `safeStorage` ou repli `basic_text`) vers le coffre applicatif `.posvault`, à la création ou déclaration du coffre. Lève la limite CH-87 « `secrets.json` existant n'est pas migré automatiquement » — la bascule reste **proposée, jamais silencieuse**.
- **Proposition non destructive** : `VaultStatusInfo.legacyKeys` compte les entrées encore gardées dans `secrets.json` (-1 : fichier illisible, même sentinelle que `plaintextKeys` — jamais relu comme vide). Aucune valeur ni clé complète exposée. Le panneau du coffre affiche l'invitation dès que `status === 'app-vault-unlocked'` et `legacyKeys > 0` (`VaultPanel.tsx`) ; « Plus tard » masque l'invitation pour la session sans rien toucher (refus = fichier intact).
- **Bascule sûre** (`vault.migrateSecrets`, poste `always`, `noParams`) : pour chaque entrée — `readForMigration` (déchiffre même sous chiffrement déclaré indisponible : `basic_text` déchiffre encore ; une entrée d'un autre poste/session échoue seule), `set` dans le coffre, **relecture `get` et comparaison**, puis `delete` du fichier (réécriture atomique). Clés gardées telles quelles. Avant la première suppression : copie `secrets.json.migrated-<horodatage ISO assaini>.bak` (0o600, suffixe `-N` si collision, jamais relue). `migratePlaintext` de `vault.create` reste distinct (`secrets.plaintext.json`, risque accepté).
- **Échec partiel** : `INTERNAL` lisible — migrées restent dans le coffre, non migrées restent dans le fichier ; `details.migratedKeys`/`remainingKeys`/`failedKeys` **masquées** (`module/pr***`)/`backupFile` ; l'invitation reste affichée tant que `legacyKeys > 0`. Coffre absent → `VALIDATION`, verrouillé → `details.vaultLocked`, fichier du coffre disparu → `NOT_FOUND` (rien retiré).
- **Journal** : `security.vault.secrets_migrated` / `secrets_migration_partial` via `recordVaultEvent` existant — compteurs et clés masquées, jamais de valeur ; file d'attente vers le premier espace ouvert comme les autres événements du coffre.
- **Câblage** : `main.ts` — même `FileSecretStore` `secrets.json` passé en `osStore` **et** `legacyStore` (aiguillage `PROJECT_OS_NO_KEYRING=1` conservé : le trousseau simulé absent n'empêche pas la migration d'un fichier existant). `VaultManagerOptions.legacyStore?`, repli `osStore instanceof FileSecretStore` pour les tests. Borne du catalogue `always` 57 → 58 (`access.test.ts` réaligné avec le motif).
- **CH-95 préservé** : `opts.clock`/`nowMs()` inchangés, la temporisation n'est pas touchée (migration sans lien avec `unlock`) ; `vault-throttle.test.ts` rejoué vert.
- **TDD** : `tests/unit/vault-migration.test.ts` (12 essais) — proposition à l'état, migration complète + `.bak`, refus inchangé, échec partiel (coffre en défaut / entrée indéchiffrable / clés restantes conservées), trousseau sain sans fichier (pas de proposition), verrous (sans coffre, verrouillé, fichier disparu), journal succès et partiel avec clés masquées ; + 1 essai d'intégration (`tests/integration/vault.test.ts`) : parcours API complet `vault.status → vault.create → vault.migrateSecrets`, valeurs relues intactes côté coffre, `legacyKeys` à 0, événement au journal.
- **Essais** : vitest ciblé coffre/secrets/accès — **14 fichiers, 217 essais** : 215 verts + 2 échecs **d'environnement** (`spawnSync openssl/unzip ENOENT` dans `access-review-m2.test.ts`, outils Git absents du PATH direct) ; rejoués avec `D:\Git\usr\bin` : 7/7 verts → **217/217 verts au total** (vault-migration 12, vault intégration 9, appvault 9, vault-manager 12, vault-throttle 7, vault-deverrouillage 5, secrets 7, secrets-bornes 3, secret-clipboard 13, secrets-context 1, access.test + access-precisions-mission3 25, posenc-fuzz 107).
- **Vérifications** : `npm.cmd run typecheck` 0 erreur (node + web) ; `lint:boundaries` conformes ; `lint:overlaps -- --statique` : aucun chevauchement trouvé. Suite complète `npm run verify` non rejouée dans ce worktree (e2e lourde — `vault.spec.ts` e2e non modifiée, parcours migration non couvert en e2e).
- **Docs** : `docs/formats/POSVAULT.md` (section migration guidée) ; `docs/CONTRACTS.md` (ligne 2026-12-10) ; contrat `src/core/contracts/api/vault.ts` (`legacyKeys`, `remainingKeys?`, `migrationBackup?`, `vault.migrateSecrets`). `REGISTRE_CONSTATS.md` inchangé : la limite CH-87 était assumée, pas un constat de sécurité.
- **Limites assumées** : le `.bak` garde les valeurs chiffrées d'origine à côté (filet de récupération manuelle — à purger par l'utilisateur quand la bascule est satisfaisante, documenté) ; `readForMigration` contourne la seule **déclaration** d'indisponibilité (`available()`), jamais un déchiffrement impossible ; une entrée migrée puis non retirée du fichier laisse un doublon cohérent (comptée non migrée, présente des deux côtés) ; sous `basic_text` le `.bak` est en clair comme l'original — même exposition, pas aggravée.
- **Reste** : revue indépendante + fusion par la coordination ; ligne CH-101 de FILE_ATTENTE cochée.
### CH-102 (SEC-01, SEC-D-5) — livré à `devin/sec-acl`, worktree `sec-acl` (2026-11-15)

- **Mission** : durcissement ACL NTFS réel des espaces sous Windows — le pan POSIX de SEC-D-5 (CH-79) laissait le poste Windows protégé par le seul profil.
- **Forme** : `icacls <dossier> /inheritance:r /grant:r "*<SID>:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F"` — héritage retiré, deux attributions explicites héritables (compte courant par SID `whoami /user`, SYSTEM pour antivirus/indexation/VSS — non exclus, restent fonctionnels) ; `:F` sur un fichier. Pas de `/T` : propagation NTFS native (ACE explicites posées par l'utilisateur préservées, choix documenté). Marqueur `.project-os-acl` (lié au chemin et au compte) saute le rattrapage ; jamais exporté (hors `files/` pour `.posbackup`, exclu des archives de point à toute profondeur).
- **Zones** : racine de l'espace à la création **et rattrapage à l'ouverture** (espaces d'avant CH-102, restaurés, copiés — l'`espace/` interne d'un point couvert de même), `files/backup/` par héritage, `settingsDir`/`userData` avant construction du backend (`secrets.json`, `*.posvault`, `vault.json`, jetons, état initial des points), `.posvault` déclaré hors des réglages durci à part (parent jamais touché), dossier du point (`createLocal` neuf + repris, `startLocal`, `restorePoint`) et `sauvegardes-du-point/`.
- **Erreurs** : jamais d'exception, jamais silencieux — statuts `applied|skipped|unsupported|unavailable|failed` tracés au journal `security.acl.hardened|unsupported|failed` (libellés ajoutés) et `[securite]` sur la console du poste ; lancement et ouverture continuent.
- **Repli non-NTFS** (FAT32/exFAT/UDF) : statut `unsupported` dit, l'application continue (documenté, pas refus) ; type de volume lu par CIM `Win32_LogicalDisk` ; indéterminable (UNC, partage) → `icacls` tenté. **Non testé sur support amovible réel** (machine de recette : NTFS uniquement) — consigné.
- **Déplacements** : copié → redurci à l'ouverture (marqueur d'un autre chemin) ; déplacé même volume → ACL suivies ; d'un autre poste → SID étrangers, ouverture refusée avec indice « droits NTFS » joint à `EACCES`/`EPERM`/`SQLITE_CANTOPEN` sous Windows (`fs-failure.ts`) — réparation laissée à l'utilisateur.
- **Fichiers** : `util/acl.ts` (nouveau) ; `workspace/manager.ts` (création + rattrapage + nettoyage du marqueur d'une tentative échouée), `fs-failure.ts`, `layout.ts` (contrat structure) ; `main.ts` (réglages avant backend) ; `hosting/service.ts` (point + whitelist marqueur au scan) ; `point-admin/archive.ts` (marqueur exclu, toute profondeur) ; `action-labels.ts` ; `CONTRACTS.md` §3. **Non touchés** : `sync/service.ts`, `vault.ts`, `crypto.ts` (interdits). Chevauchement attendu et consigné : `manager.ts`/`main.ts`/`action-labels.ts`/`backend-app` partagés avec CH-87 clos ; `hosting/service.ts`/`point-admin` zone O.
- **Essais** : `tests/unit/acl-ntfs.test.ts` (14) + `tests/integration/workspace-acl.test.ts` (4) — SDDL relue par `icacls /save` sur Windows réel : 2 ACE exactes `D:P`, propagation `ID` sur `files/`, `workspace.sqlite`, `files/backup/`, réglages, coffre externe ; marqueur ; rattrapage ; copie ; échecs ; indice refus. `hosting.test.ts` et `workspace-chemin-long.test.ts` réalignés (marqueur non archivé, message NTFS joint sous Windows).
- **Vérifications** : `npm.cmd run typecheck` 0/0 ; `lint:boundaries` conforme ; vitest ciblé : **18/18** nouveaux + zone workspace/files/hosting/journal/secrets **136 réussis / 0 échec / 4 ignorés** (sauts plateforme attendus ; `hosting.test.ts` 14 essais rejoués entiers, point réel).
- **Limites restantes** : autre administrateur local (borne de tout NTFS — chiffrement = point ouvert SEC-D) ; marqueur consultatif (DACL effacée sous marqueur intact non redétectée) ; `.posvault` externe déclaré en cours de session protégé au prochain démarrage ; non-NTFS non vérifié sur support réel ; nom du dossier de l'espace lisible dans un parent non protégé.
### CH-100 (SEC-01, correction post-audit) — exports JSON/CSV en flux borné — `devin/sec-stream`, worktree `sec-stream` (2026-10-12)

Limite CH-85 levée : `backup.exportData` (JSON `project-os/export`) et `backup.auditExportCsv` ne matérialisent plus le document entier ni son double chiffré en mémoire — écriture au fil de l'eau dans l'enveloppe POSENC, comme les `.posbackup`. `crypto.ts` et `vault.ts` non modifiés (usage seul de `PosencSink`).

- **Fichiers** : `src/backend/util/export-target.ts` (+`streamExportFile` : temporaire exclusif `.<uuid>.project-os-tmp` écrit au fil de l'eau, publication atomique par renommage — `publishWithoutReplace`/`replaceWithTemp` — temporaire supprimé sur erreur, identique aux archives) ; `src/backend/modules/backup/export.ts` (réécrit : `writePosencExport` = `PosencSink` + `BufferedEmit` ~256 Kio ; sérialiseur JSON en flux octet-pour-octet `JSON.stringify(doc, null, 2)` — ordre des clés, indentation 2, sections dans l'ordre historique, `anonymized` en dernier ; itérateurs paresseux : événements par pages de 1 000 `seq` croissant (miroir `withEnd`/`history.list`, extrémités `link_ends` jointes), tables ligne à ligne par pages de 500 `rowid`, objets/liens/propositions par projet) ; `src/backend/modules/backup/audit.ts` (+`streamCsv` : BOM + en-tête + lots de 500 lignes, `csv()` rebâti dessus — octets identiques au `toCsv` historique) ; `src/backend/modules/backup/index.ts` (`auditExportCsv` sous `OperationTracker` : progression + annulation coopérative, comme les autres opérations longues) ; `vitest.config.mts` (`execArgv` += `--expose-gc`, mesure mémoire) ; `tests/integration/backup-export-stream.test.ts` (7 essais).
- **Borne mémoire** : une page SQL (500/1 000 lignes) ou une liste d'un projet, un élément sérialisé, ~256 Kio d'émission, ~4 Mio de bloc POSENC en vol. Reste matérialisé par construction (honnête) : catalogue méthodes/projets, et l'export **anonymisé** dont l'annuaire des pseudonymes balaie toutes les sections — jamais la chaîne du document ni le tampon chiffré.
- **Mesure honnête** (`tests/integration/backup-export-stream.test.ts`) : export de 33 532 973 octets → pic `heapUsed` **vivant** +18,7 Mio, inférieur à la taille du fichier (l'ancien chemin exigeait ≥ 2 à 3×, ~100 Mio : objets + chaîne + tampon chiffré). Méthode : sondage à chaque pas de boucle pendant l'appel, `global.gc` (`--expose-gc` ajouté à `execArgv` de `vitest.config.mts`) forcé toutes les ~30 ms pour mesurer l'ensemble vivant et non le déchet non recyclé — borne stable sous charge de la suite parallèle.
- **Essais ajoutés** (`tests/integration/backup-export-stream.test.ts`, 7 cas, tous verts) : contenu canonique identique (re-`JSON.stringify` = octets du fichier ; événements élément par élément = `history.list` renversé ; tables triées, structurées exclues) ; anonymisé : même forme + `anonymized` en dernière clé ; grand jeu sans pic mémoire ; annulation → `CANCELLED`, aucun fichier partiel ni temporaire, export suivant normal ; chiffrement : enveloppe POSENC `kind: 'export'`/`'audit-csv'`, rien en clair sur disque, mauvais mot de passe refusé ; CSV : flux = `csv()` à l'octet près (BOM, `\r\n`, échappement `csvCell`, anti-formule).
- **Vérifications** : `npm.cmd run typecheck` → sortie 0 ; `npm.cmd run lint:boundaries` → conformes ; ciblés `backup`, `backup-anonymisation`, `backup-interruptions`, `audit`, `backup-posenc`, `backup-posenc-fuzz`, `backup-taille-max` → **152 réussis / 0 échec / 2 ignorés** (sauts préexistants) ; nouveau fichier 7/7 ; suite complète `npm.cmd run test` → **3 641 réussis / 5 échoués / 75 ignorés** — les 5 échecs **revérifiés verts** : le test mémoire CH-100 (borne resserrée trop juste sous charge parallèle → mesure GC-forcée, doc agrandi) et 4 échecs d'**environnement** (`spawnSync openssl ENOENT` ×3 et un timeout sous charge, rejoués verts avec `D:\Git\usr\bin` au PATH — voir AGENTS.md). Aucun échec produit.
- **Doc** : `docs/securite/SEC91_LIMITES_VERIFIEES.md` A.5 mise à jour (constat « vrai à la date de l'audit » → corrigé par CH-100).
- **Reste** : revue indépendante + fusion par la coordination ; ligne CH-100 de FILE_ATTENTE cochée. Compatibilité `backup.importData` : le format émis étant octet-pour-octet la forme canonique du document historique, les lecteurs restent compatibles (le document `project-os/export` n'est pas relu par l'import d'archive `.posbackup`, qui passe par le manifeste ZIP — aucun consommateur JSON inversé n'existe dans le code).
### CH-99 (SEC-01, constat B-17) — `account_id` sur `sync_received` ; journaux des comptes homonymes séparés — `devin/sec-syncid`, worktree `sec-syncid`

- **Lot** : lever la limite documentée du constat B-17 — `sync_received` ne portait que `account_name`, deux comptes de même nom partageaient leurs lignes « opérations reçues refusées » au journal.
- **Schéma avant/après** : `sync_received(id, point_seq, method, account_name, outcome, error, received_at)` → `+ account_id TEXT` (nullable, ajoutée en fin de table par `ALTER TABLE`). Migration déclarée `sync.0015_received_account` (`src/backend/modules/sync/index.ts`) — additive, **idempotente** (colonne ajoutée seulement si absente, remplissage limité aux lignes `account_id IS NULL`), épinglée dans `migrations-frozen`.
- **Écriture** : les trois sites d'insertion (`service.ts`) portent l'identifiant réel du compte auteur — `r.accountId` de l'opération reçue (`receiveInReplay`), `op.account_id` du journal pour la ligne « own », `op.accountId` de l'opération tirée pour la ligne `applied`/`failed` du rejeu. Le protocole portait déjà `accountId` : aucun changement de protocole.
- **Politique de remplissage (lignes anciennes)** : (1) compte de l'opération locale de même identifiant — exact pour les « own » et les opérations « à appliquer au retour » ; (2) compte relevé par objet touché (`sync_received_entities`, EC-56) pour les reçues appliquées ; (3) `NULL` sinon — auteur non déductible de la ligne (échecs au rejeu, appliquées sans objet touché, reçues avant `sync.0007`). Même remplissage après report d'une copie d'avant la colonne au réalignement (`realign.ts`). **Aucune ligne supprimée ni réécrite**.
- **Filtre du journal** : `account_id = compte choisi`, avec **repli documenté sur le nom** pour les seules lignes `account_id IS NULL` (collision résiduelle entre homonymes limitée à ces lignes anciennes — elle tend vers zéro, toute écriture nouvelle porte l'identifiant) ; une ligne sans identifiant ni nom correspondant n'est montrée à personne. Le choix « repli » (plutôt que refus/masquage total) préserve la visibilité d'avant la migration : une ligne non remplie ne disparaît pas du journal.
- **Contrat** : `SyncReceivedFailure.accountId: string | null` (additif) ; rendu inchangé (le nom reste affiché).
- **Essais ajoutés/modifiés** : `tests/unit/sync-received-account.test.ts` (3 cas : colonne + remplissage par provenance, idempotence, colonne déjà présente) ; `sec-b17-journal-compte.test.ts` (+1 cas : deux comptes homonymes — journaux séparés par identifiant, repli nom éprouvé sur ligne `NULL`, ligne orpheline invisible) ; `sec91-limites.test.ts` retourné en garde-fou inverse (la limite est levée, la colonne doit rester) ; `sync-source-rejeu.test.ts` (assertions `account_id` aux trois issues `own`/`applied`/`failed` de bout en bout) ; fixtures `unit-web` mises à jour.
- **Vérifications exécutées** : `npm.cmd run typecheck` → **0 erreur** ; `lint:boundaries` → **conformes** ; vitest ciblé — `sync-received-account` 3/3, `migrations-frozen` 77 (1 ignoré), `sec-b17` 2/2, `sec91-limites` 2/2, `sync-source-rejeu` 4/4, `realign-report` 4/4, `sync-realign`+`sync-pull-filtre`+`sync-relance-lk3`+`sync-join-reduit` 59/59, `sync-conflicts` 73/73, `sync-review-m3`+`sync-replication`+`sync-move-leave`+`collaboration-l7-preuve` 36/36 — **tous verts**. Lot `tests/unit` + `tests/unit-web` complet : **2054 réussis / 13 ignorés / 1 fichier en échec** — `controle-chevauchements-branches.test.ts` a échoué une fois au `git init` de sa fixture sous 196 workers parallèles, **rejoué seul : 5/5 vert** (flaky d'environnement, hors périmètre du lot). Artefact de ce poste : PowerShell élève `NativeCommandError` sur la sortie stderr des commandes natives (git notamment) — plusieurs passages tout-verts ont rendu un code de sortie 1 ; rejoués, sortie 0.
- **Docs** : `SEC91_LIMITES_VERIFIEES.md` A.1 (limite levée), `SEC01_CLOTURE.md` (liste des limites), `SEC-B_AUTORISATION.md` (B-17 corrigé).
- **Limites / reste** : suite complète (`npm run verify` : e2e + qualité) **non rejouée** — à couvrir par le verify de la coordination à l'intégration ; les lignes anciennes non remplies entre homonymes gardent l'ancienne visibilité partagée (résidu accepté et documenté) ; fusion par la coordination (moment C).
### CH-93 (SEC-01) — re-vérification du paquet **reconstruit** post-CH-87..91 — `devin/sec-pkg2`, worktree `sec-pkg2` (2026-10-12)

- **Mission** : fermer la boucle « vérifié dans l'application distribuée » sur le code final — le lot audité par CH-88 était antérieur à CH-87 (sans POSVAULT). Reconstruire le paquet Windows sur `978bc483` (= `devin/preparation-locale`, CH-87/88/89/90/91/92 intégrés), rejouer la suite e2e empaquetée, les huit aiguillages et le parcours coffre sous trousseau OS réel (DPAPI).
- **Moteur STT** : `build/engine` (non commité, ~1,3 Gio) copié depuis le clone principal `project-os-desktop` (robocopy, 14 fichiers — sortie 1 = fichiers copiés, normal) ; jonction `node_modules` OK — `sherpa-onnx-win-x64` présent (`sherpa-onnx.node` + DLLs). Filtre `!dl/**` déjà en place dans `electron-builder.yml`.
- **Paquet frais** : `npm.cmd run dist:win` (env : `D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré) → `release/win-unpacked/Project OS.exe` (246 302 208 o, 12/10 03:07) + `Project-OS-Setup-0.8.0.exe` (324 441 657 o) + blockmap. `check-package` rejoué seul sur le dépaqueté : **sortie 0** — « aucun fichier d'essai, racine de app.asar conforme (615 empreintes de tests/ comparées) » ; engine présent sous la borne, `dl/` exclu. (Le `npm.cmd` rendait 1 sous PowerShell : sortie native remontée en `NativeCommandError` — constat d'enveloppe shell, pas du paquet ; electron-builder et check-package ont abouti, preuve par la sortie 0 du contrôle rejoué.)
- **Suite e2e empaquetée** (`PROJECT_OS_E2E_EXECUTABLE` = exe frais, `node scripts/run-e2e.mjs`, profil isolé par bac à sable) : **127 essais — 121 réussis / 1 échec / 5 ignorés / 0 non exécuté** en 14,1 min. L'échec (`opening-progress`, `[data-opening]` absent à 10 s) est **transitoire d'environnement** : la page affichait « Ouverture… » au dépassement — démarrage ralenti sous charge disque (30 000 fichiers venus d'être écrits, 71 essais joués) ; **rejoué seul : vert en 1,6 min** (sauvegarde chiffrée de 30 000 fichiers, parcours EC-25 complet). Aucun échec produit : **122 essais vérifiés verts**.
- **Ignorés (5, sauts conditionnels — aucune assertion affaiblie)** : `documents-pdf` (`PROJECT_OS_CONVERTER` inerte, LibreOffice absent du poste) ; `local-stt` (`POS_STT_*` inertes, moteur factice non injectable — le moteur réel embarqué reste à éprouver en parcours) ; `print-port` (pilote son binaire de développement) ; `extensions-host` (1 saut plateforme, l'autre vert) ; `vault.spec` « poste sans trousseau » (`PROJECT_OS_NO_KEYRING` inerte en empaqueté — parcours couvert par le test dédié ci-dessous).
- **Priorités post-CH-87** : `resilience.spec` vert (espace créé, `.posbackup` chiffré, restauration dans un second profil isolé, journal filtré, relance) ; `vault.spec` empaqueté **vert** — voir POSVAULT.
- **Aiguillages de développement — 8/8 inertes sur l'exe frais** (`%TEMP%\ch93-aiguillages\resultats.json`, méthode CH-88 : chaque variable hostile posée, lancement CDP) : URL chargée toujours `file:///…/win-unpacked/resources/app.asar/dist/renderer/index.html`, processus vivant, sondes intactes (`sondeTouchee:false`), aucun rejet non géré. `PROJECT_OS_DEV_URL`/`PROJECT_OS_USER_DATA`/`PROJECT_OS_WORKSPACES_DIR` émettent l'avertissement attendu « `[securite] variables de développement ignorées en mode empaqueté : <var>` » ; `POS_STT_WORKER`, `POS_STT_ENGINE_DIR`, `POS_POINT_ENTRY`, `PROJECT_OS_CONVERTER`, `PROJECT_OS_NO_KEYRING` sans avertissement dédié (verrous silencieux à leur point d'usage — même constat qu'en CH-88). Le message « options de lancement affaiblissantes détectées : --remote-debugging-port » est le garde du harnais CDP, attendu. **Aucune constatation de sécurité.**
- **POSVAULT en empaqueté (preuve centrale du lot)** : nouveau test `tests/e2e/vault.spec.ts` « empaqueté : trousseau du système (DPAPI) en service → coffre applicatif créé par choix puis verrouillé/déverrouillé », lancé avec `PROJECT_OS_NO_KEYRING=1` **volontairement posé** : le panneau affiche « Trousseau du système » — l'aiguillage est inerte (sinon « Aucun coffre ») ; `.posvault` créé dans les réglages du poste isolé (`secrets.posvault`, en-tête lu `{"format":"project-os/encrypted","v":1,"kind":"vault",…}`, `vault.json` « app-vault ») ; verrouillage avec bannière persistante ; mauvais mot de passe refusé puis déverrouillage ; section « Coffre des secrets » dans l'espace ouvert — **vert** (2,5–4 s). Le trousseau OS réel (DPAPI via `safeStorage`) sert dans l'exécutable distribué et le coffre applicatif coexiste par choix — la boucle POSVAULT en distribué est close.
- **Corrections de harnais (constat CH-93)** : `recordings-micro.spec.ts` `launchWithFakeMic()` lançait l'exécutable **sans** variables de profil — en empaqueté les aiguillages `PROJECT_OS_*` sont ignorés (SEC-A-1), l'exe utilisait donc le vrai profil du poste. Corrigé : `USERPROFILE`/`HOME`/`APPDATA`/`LOCALAPPDATA` renvoyés vers `s.profile`, bloc identique à `launch()` de `app.ts` (arborescence pré-créée par `sandbox()`). Même classe dans `extensions-applied.spec.ts` : le harnais d'interface Electron minimal écrivait ses caches sous le vrai `%APPDATA%\Electron` → profil dédié sous le dossier temporaire du test. Rejoués verts ; le passage complet suivant n'a plus rien écrit hors des bacs à sable (horodatages du profil réel inchangés).
- **Incident (premier passage, avant correction — consigné)** : le premier `recordings-micro` empaqueté a tourné sous le **vrai profil** (~03:17) : `C:\Users\utilisateur\AppData\Roaming\Project OS\settings.json` réécrit (`lastOpenedAt` de « Mon espace (2) » → `2026-10-12T01:17:06Z`), réouverture automatique de `Documents\Project OS\Mon espace (2)` (`workspace.sqlite` écrit à 03:17:06 — relecture après coup : **aucun événement ajouté au journal** (dernier seq 7 du 10/10), aucune migration nouvelle, `workspace_meta` inchangée → écriture de verrou/checkpoint sans changement de données), plus des fichiers Chromium éphémères et `%APPDATA%\Electron` (harnais `extensions-applied`). La réouverture tient à `lastWorkspace` déjà pointé sur cet espace par un lancement antérieur à la session (01:05, migrations `_migrations` appliquées et `avant-migration-*.posbackup` créée à cette heure-là — hors session). **Aucune donnée métier altérée ; aucune suppression ni restauration faite — laissé au propriétaire.** Depuis la correction : mtimes du profil réel et de l'espace figés à 03:17 sur toute la suite rejouée (~14 min).
- **Vérifications du harnais** : `tsc -p tsconfig.node.json` 0 erreur, `tsc -p tsconfig.web.json` 0 erreur, `lint:overlaps` « aucun chevauchement trouvé ».
- **Limites / points ouverts** : moteur STT réel embarqué non exercé (test dev-only, comme CH-88) ; convertisseur réel non testé (LibreOffice absent) ; `--remote-debugging-port` toléré et journalisé (point ouvert CH-88 inchangé) ; l'installateur NSIS n'a pas été re-passé (couvert par CH-88, binaire d'install régénéré mais même configuration) ; la boucle est close **sur ce build précis** — tout lot ultérieur devra rejouer ces contrôles.
- **Fichiers livrés** : `tests/e2e/vault.spec.ts` (parcours empaqueté DPAPI + coffre par choix ; saut du parcours dev-only conservé), `tests/e2e/recordings-micro.spec.ts` (profil isolé), `tests/e2e/extensions-applied.spec.ts` (profil isolé du harnais d'interface), cette entrée. Merge : coordination.
- **Reste** : revue indépendante + fusion par la coordination ; incident de profil consigné au propriétaire ; ligne CH-93 de FILE_ATTENTE cochée.
- **Détail par spec** (suite complète empaquetée ; `opening-progress` : vert au rejeu isolé après 1 échec transitoire timing en suite) :

| Spec | Réussis | Échecs | Ignorés | Statut |
|---|---:|---:|---:|---|
| `access-consequences-reach.spec` | 2 | 0 | 0 | Vert |
| `access-consequences.spec` | 1 | 0 | 0 | Vert |
| `access.spec` | 1 | 0 | 0 | Vert |
| `barre-laterale-compte.spec` | 1 | 0 | 0 | Vert |
| `baselines-cost.spec` | 1 | 0 | 0 | Vert |
| `baselines.spec` | 1 | 0 | 0 | Vert |
| `cockpit.spec` | 1 | 0 | 0 | Vert |
| `connectors-mail.spec` | 1 | 0 | 0 | Vert |
| `connectors-webdav.spec` | 1 | 0 | 0 | Vert |
| `connectors.spec` | 2 | 0 | 0 | Vert |
| `copie-partielle.spec` | 1 | 0 | 0 | Vert |
| `dashboard.spec` | 1 | 0 | 0 | Vert |
| `document-active-content.spec` | 1 | 0 | 0 | Vert |
| `documents-exemple.spec` | 1 | 0 | 0 | Vert |
| `documents-export-pdf.spec` | 1 | 0 | 0 | Vert |
| `documents-export-vues.spec` | 1 | 0 | 0 | Vert |
| `documents-macros.spec` | 1 | 0 | 0 | Vert |
| `documents-pdf.spec` | 0 | 0 | 1 | Ignoré |
| `documents-pieces.spec` | 4 | 0 | 0 | Vert |
| `documents.spec` | 3 | 0 | 0 | Vert |
| `extension-origin.spec` | 1 | 0 | 0 | Vert |
| `extensions-applied.spec` | 3 | 0 | 0 | Vert |
| `extensions-apply.spec` | 2 | 0 | 0 | Vert |
| `extensions-code.spec` | 1 | 0 | 0 | Vert |
| `extensions-host.spec` | 1 | 0 | 1 | Vert |
| `extensions-panel.spec` | 1 | 0 | 0 | Vert |
| `extensions-panels-droit.spec` | 1 | 0 | 0 | Vert |
| `extensions-schedule.spec` | 1 | 0 | 0 | Vert |
| `extensions-x3.spec` | 2 | 0 | 0 | Vert |
| `extensions.spec` | 2 | 0 | 0 | Vert |
| `finance-capacity-unit.spec` | 1 | 0 | 0 | Vert |
| `finance.spec` | 2 | 0 | 0 | Vert |
| `formats.spec` | 1 | 0 | 0 | Vert |
| `forms.spec` | 1 | 0 | 0 | Vert |
| `guide-captures.spec` | 1 | 0 | 0 | Vert |
| `history-amont.spec` | 1 | 0 | 0 | Vert |
| `hosting.spec` | 1 | 0 | 0 | Vert |
| `imports-formats-extra.spec` | 1 | 0 | 0 | Vert |
| `imports-refus.spec` | 2 | 0 | 0 | Vert |
| `imports.spec` | 4 | 0 | 0 | Vert |
| `kanban-scroll.spec` | 1 | 0 | 0 | Vert |
| `local-stt.spec` | 0 | 0 | 1 | Ignoré |
| `meetings-invite.spec` | 2 | 0 | 0 | Vert |
| `meetings.spec` | 3 | 0 | 0 | Vert |
| `method-deprecation.spec` | 1 | 0 | 0 | Vert |
| `migration.spec` | 3 | 0 | 0 | Vert |
| `milestone-suggestion.spec` | 1 | 0 | 0 | Vert |
| `module-data.spec` | 1 | 0 | 0 | Vert |
| `opening-progress.spec` | 1 | 0 | 0 | Vert (échec transitoire timing en suite, rejoué vert seul 1,6 min) |
| `packs.spec` | 1 | 0 | 0 | Vert |
| `permissions.spec` | 3 | 0 | 0 | Vert |
| `phase-roles.spec` | 1 | 0 | 0 | Vert |
| `phases.spec` | 1 | 0 | 0 | Vert |
| `portfolio-export-vsdx.spec` | 1 | 0 | 0 | Vert |
| `portfolio.spec` | 1 | 0 | 0 | Vert |
| `print-port.spec` | 0 | 0 | 1 | Ignoré |
| `project-form.spec` | 1 | 0 | 0 | Vert |
| `proposals.spec` | 1 | 0 | 0 | Vert |
| `providers-meeting-source.spec` | 1 | 0 | 0 | Vert |
| `providers.spec` | 1 | 0 | 0 | Vert |
| `recordings-micro.spec` | 1 | 0 | 0 | Vert |
| `recordings-shares.spec` | 2 | 0 | 0 | Vert |
| `recordings.spec` | 2 | 0 | 0 | Vert |
| `resilience.spec` | 1 | 0 | 0 | Vert |
| `risks.spec` | 2 | 0 | 0 | Vert |
| `rules.spec` | 1 | 0 | 0 | Vert |
| `save-dialog.spec` | 1 | 0 | 0 | Vert |
| `securite-ipc.spec` | 3 | 0 | 0 | Vert |
| `studio-2.spec` | 2 | 0 | 0 | Vert |
| `studio-garde-sortie.spec` | 1 | 0 | 0 | Vert |
| `studio.spec` | 3 | 0 | 0 | Vert |
| `sync-conflicts.spec` | 1 | 0 | 0 | Vert |
| `sync-move-leave.spec` | 1 | 0 | 0 | Vert |
| `sync.spec` | 1 | 0 | 0 | Vert |
| `team-setup.spec` | 1 | 0 | 0 | Vert |
| `tranche1.spec` | 3 | 0 | 0 | Vert |
| `transition-scope.spec` | 1 | 0 | 0 | Vert |
| `ux-charte-captures.spec` | 1 | 0 | 0 | Vert |
| `ux-droits-sans-trace.spec` | 1 | 0 | 0 | Vert |
| `ux-gains-rapides.spec` | 1 | 0 | 0 | Vert |
| `ux-garde-sortie.spec` | 1 | 0 | 0 | Vert |
| `ux-mon-travail-liste.spec` | 3 | 0 | 0 | Vert |
| `ux-personnalisation.spec` | 1 | 0 | 0 | Vert |
| `ux-six-familles.spec` | 2 | 0 | 0 | Vert |
| `vault.spec` | 1 | 0 | 1 | Vert (parcours empaqueté DPAPI + coffre par choix) |
| `view-columns.spec` | 1 | 0 | 0 | Vert |
| `workflow-models.spec` | 1 | 0 | 0 | Vert |
| `workspace-lock.spec` | 1 | 0 | 0 | Vert |
### CH-97 (SEC-01, SEC-B-16) livré — `devin/sec-b16`, worktree `sec-b16`

- **Mission** : constat SEC-B-16 « jetons de compte sans expiration » — décision actée du propriétaire : **« mono-poste par compte »**, un jeton par compte suffit ; implémenter `expiresAt` + rotation (option B2 de `SEC92_B16_ANALYSE.md`). Borner la fenêtre d'usage d'un jeton volé sans casser les déploiements existants ; **jeton d'amorçage inchangé**.
- **Point** (`sync-server/authority.ts`, `server.ts`, `core/sync/protocol.ts`) : `expiresAt` posé à l'émission (`TOKEN_TTL_DEFAULT_MS` = 90 jours, réglable `POS_SYNC_TOKEN_TTL_DAYS` 1–3650, invalide signalé et 90 retenu) ; fichier `jetons-des-comptes.json` en `v: 2` (migration idempotente à l'ouverture, entrées anciennes sans échéance gardées) ; `tokenEntryState` (révoqué > révocation programmée échue > échu + tolérance `TOKEN_CLOCK_TOLERANCE_MS` = 2 min) ; `tokenDeniedReason` → 403 `x-pos-reason: token_expired` distingué de `token_refused` ; `POST /v1/tokens/rotate` (route `account`) — jeton neuf à échéance, sortant refusé après grâce bornée `TOKEN_ROTATE_GRACE_MS` = 30 s, révocation admin immédiate grâce comprise ; émission/révocation admin inchangées en sémantique (un jeton actif par compte).
- **Poste** (`modules/sync/service.ts`, `index.ts`, contrats) : échéance et émission apprises par en-têtes additifs `x-pos-token-issued`/`x-pos-token-expires` (inscription + tirage + sonde), gardées dans `sync_state` (jamais dans l'espace ni le journal — seul l'événement `sync.token_rotated` trace l'échéance nouvelle) ; `rotateTokenIfDue` en tête de cycle : `never` → une rotation de mise à niveau, ISO → renouvelé au dernier quart de vie ou sous la marge d'horloge (heure du point estimée par `clockOffset`), point sans la route (`404`) → marque `token_rotate_unsupported`, aucune autre tentative ; transport coupé → ajourné, jamais bloquant ; refus (expiré/révoqué) → erreur normalisée propagée, jamais de boucle. Nouveau jeton re-lié à la même origine dans le coffre ; `tokenSha` du nœud réécrit → titulaire confirmé inchangé (même compte). `SyncStatus.tokenExpiresAt`/`tokenNeverExpires` additifs ; `SyncPage` affiche l'échéance ; `sync.join`/`sync.test`/`contentDeliveries` normalisent le motif échéance.
- **Compatibilité** : ancien point (sans `expiresAt` ni route) ↔ poste à jour : statu quo, aucune tentative ; ancien poste ↔ point à jour : en-têtes ignorés, à l'échéance → refus `token_expired` → resaisie existante (chemin déjà prévu pour un jeton refusé) ; fichier ancien sans `expiresAt`/`v` : lu tel quel, `v: 2` posé à la prochaine écriture.
- **Essais** : `tests/integration/sync-jetons-b16.test.ts` — **14 essais** (émission `expiresAt`/`v:2`, borne d'échéance à la tolérance près via horloge injectée, motif `token_expired` corps+en-tête sur plusieurs routes, rotation : grâce 30 s servie puis refusée, révocation pendant la grâce, refus bootstrap/inconnu/révoqué/expiré, émission admin tuant la grâce, fichier v1 grand-père + migration `v: 2` + `never` + rotation donnant une échéance, `readTokenTtlMs` env, poste : apprentissage inscription/tirage, non-renouvellement loin de l'échéance, renouvellement proactif + `sync.node` titulaire confirmé, `never` → une seule rotation, 404 → une seule tentative, expiré → messages normalisés `syncNow`/`sync.test` puis nouveau jeton saisi = déblocage).
- **Vérifications** (env `D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré) : `npm run typecheck` **0 erreur** (node + web) ; `npm run lint:boundaries` **conforme** ; vitest ciblés : nouveau fichier **14/14** ; régressions `sync-sec-autorite`+`sync-replication` 10 verts (1 saut préexistant) ; `sync-sec-serveur`, `sync-k14-contrat`, `sync.test`, `sync-review-m3`, `sync-relance-lk3`, `sync-protocole-negocie`, `unit/sync-point`, `unit-web/sync-titulaire` — **81 + 47 verts**, `sync-epinglage` 5 ignorés (saut `win32` préexistant, certificat par script shell). **Suite complète `vitest run` : 3 654 réussis / 1 échec / 73 ignorés (375 fichiers, ~10 min)** — l'unique échec était l'assertion de contrat figée de `FORBIDDEN_REASONS` (`tests/unit/access-recording-shares.test.ts:97`, liste exacte) : mise à jour pour `token_expired` (ajout contractuel voulu), rejouée verte ; aucun échec produit, aucun `spawnSync ENOENT` (openssl présent).
- **Chevauchements** : `check-overlaps.mjs --chantier CH-97` refusé par l'outil (« Chantier inconnu » — le registre connaît les identifiants de fiches, pas le numéro CH-97 ; limite outillage consignée, inspection manuelle des branches `sec-*` faite — `sec-syncid` (CH-99) touche `sync/index.ts`/`service.ts` sur les chemins journal/`sync_received`, écartés ici : aucun changement de journal, `sync_received` ou schéma).
- **Limites** : la grâce de 30 s du sortant est vérifiée à l'horloge injectée (comportement réel dépend de l'horloge du point) ; la ré-authentification reste manuelle par conception (un jeton expiré ne peut plus se renouveler) ; aucun e2e UI (affichage couvert par contrat `SyncStatus` + typecheck).
- **Reste** : revue indépendante + fusion par la coordination ; ligne CH-97 de FILE_ATTENTE cochée.

### CH-103 — réparation U+FFFD de ce fichier (`a446a590`, fusion fast-forward)

- **Constat** : 2 787 caractères `U+FFFD` littéraux (EF BF BD) dans `SUIVI_LOCAL.md` — les octets d'origine étaient perdus (corruption CP1252 lors d'écritures PowerShell passées). Le nombre variait entre 224 et 2 787 selon les commits, des fusions réintroduisant des versions corrompues plus anciennes.
- **Méthode** : reconstruction contextuelle — décodeur par lexique + table de surcharge explicite + revue manuelle de chaque cas ambigu (plages `R01–R16`, `L1–L9`, `MC103–MC107`, `900×552`, `1–8760`, `16–64`, tirets cadratin, apostrophes). **Reconstruction, pas récupération** des octets d'origine.
- **Invariant vérifié** (script `.git/devin-local/check-invariant2.cjs`) : chaque ligne modifiée ne diffère de l'originale que sur les positions `U+FFFD` — 402 lignes réparées, 4 violations structurelles examinées (corruptions doubles : `l''<U+FFFD>ch<U+FFFD>ance` → `l'échéance`, etc.) et corrigées. 0 `U+FFFD` restant.
- **Corrections sémantiques post-passe** : 10 cas où la passe automatique avait mis `—` pour `à`/`en`/`→` (`fusion à blanc`, `repli en clair`, `restent à exécuter à la main`, `à l'échéance`, `à l'origine`, `sensible à la casse`…) — revue humaine indispensable, un « 0 restant » automatique ne suffisait pas.
- **Hors périmètre** : artefacts `?` et `''` des sections anciennes écrites en ASCII dégradé (autre corruption, documentée) — non touchés.
- **Commit** : `a446a590` sur `devin/sec-utf8`, fusion fast-forward dans `devin/preparation-locale`. Travail préparé dans `.git/devin-local/` (scripts `repair-fffd*.cjs`, `check-invariant*.cjs`) ; l'agent `95c78fa3` avait livré la méthodologie sans commit.

### Clôture de la vague SEC-01 — verify global, paquet final, rejeu empaqueté (commits `6b7d13e4` → `99996c7e`)

- **Verify global sur l'arbre assemblé** (env `D:\Git\usr\bin` + `ELECTRON_RUN_AS_NODE` retiré) : premier passage **3 706 réussis / 14 échoués / 73 ignorés** — les échecs ont révélé **deux vrais défauts produit**, corrigés, puis un second passage **3 720 réussis / 73 ignorés / 0 échec** (383 fichiers) + e2e **125 réussis / 1 échec / 2 ignorés**, échec réaligné et rejoué vert (**126 verts effectifs**).
- **Défaut 1 — `6b7d13e4`** (CH-102) : `whoami.exe`/`icacls.exe`/`powershell.exe` résolus via `System32` en absolu — le `whoami.exe` GNU de `D:\Git\usr\bin` (PATH documenté du projet) rejetait `/user`, `currentUserSid()` rendait `null` et **le durcissement ACL se désactivait silencieusement (`unavailable`)**. 18/18 essais ACL verts sous l'environnement qui cassait.
- **Défaut 2 — `de03eb5b`** (CH-102) : `isStationEvent` ne classait pas les actions `security.*` — `security.acl.hardened` (journalisé à l'ouverture, id unique par poste) était traité comme événement de contenu : `lastContentEventId` du point le choisissait → refus de concordance aberrant, et comparaisons d'historique de sauvegarde décalées. Préfixe `security.` ajouté aux événements de poste (couvre aussi `security.vault.*`) ; attentes `backup.test.ts` réalignées pour comparer hors événements ACL de poste.
- **Réalignements de tests** : `d5735d7b` — `getByLabel('Pour')` précisé `exact: true` (collision avec la case « Exiger un code pour choisir » de CH-96) ; `99996c7e` — le test empaqueté du coffre attend désormais la fenêtre de temporisation CH-95 (« patientez encore N s ») avant le nouvel essai.
- **Paquet final** : `npm run dist:win` → `release/win-unpacked` + `release/Project-OS-Setup-0.8.0.exe` (NSIS `oneClick: false`, Electron 44.7.0), `check-package` vert (625 empreintes de tests/ comparées). `build/installer.nsh` (CH-98) inclus via `electron-builder.yml:52` (`nsis.include`), fichier inchangé depuis `19f665a0`, makensis aurait échoué sinon — le paquet CH-93 est **obsolète** (sans les crochets).
- **Rejeu empaqueté** (`PROJECT_OS_E2E_EXECUTABLE` = exe frais, log `.git/devin-local/packaged-replay.log`) : **12 réussis / 1 ignoré / 0 échec** — `vault` (coffre DPAPI empaqueté + temporisation), `access`, `access-code` (PIN), `access-consequences*`, `sync`, `sync-conflicts`, `sync-move-leave`, `resilience` (sauvegarde/restauration), `team-setup`, `hosting`. Ignoré : le parcours dev-only de `vault.spec` (saut conditionnel documenté).
- **Reste non vérifié** : installation NSIS sur une **machine distincte** (humain requis — l'installateur interactif n'a pas été relancé sur ce poste, l'existant serait remplacé) ; recette humaine deux postes.


## Corrections après audit indépendant — 2026-10-12

Demande explicite du propriétaire : résoudre les anomalies de l’audit du candidat `6d2fb072`. Branche locale de coordination `codex/corrections-audit-2026-10-12`, aucune publication. Lots actifs DATA (ARCH-001 à 004), IDENTITE (SEC-001, UX-004) et AUDIO (QA-003, SEC-002/003), fiches `CORR-*.md` et transferts inscrits au registre. Revue indépendante de lancement : aucun chevauchement trouvé. Les tests et preuves d’intégration restent à produire ; aucune anomalie n’est déclarée corrigée à ce stade. L’audit original demeure immuable.
