# Suivi local de la reprise sous Windows (orchestration Devin)

Tenu par la coordination (orchestrateur) de la reprise locale demandée dans `docs/PROMPT_REPRISE_PARALLELE_DEVIN.md`.
Actualisé après chaque livraison, revue ou intégration. Fichier de la coordination ; les fiches des chantiers, `LIVRAISONS.md`,
`ECARTS.md`, `QUESTIONS.md` et le registre gardent leurs règles propres.

- Clone principal : `C:\Users\utilisateur\Documents\devin\project-os-desktop`, branche d'assemblage `devin/preparation-locale`.
- Worktree de l'agent d'exécution : `C:\Users\utilisateur\Documents\devin\project-os-wt\k-retrait` (une branche `devin/...` par mission ; le renommage en `agent-1` a échoué : fichiers verrouillés sous Windows).
- Rapports de passage hors dépôt : `C:\Users\utilisateur\Documents\devin\project-os-wt\rapports\`.
- Rien n'est poussé sur GitHub ; aucune tâche planifiée ; aucune installation remplacée.

**Dernière mise à jour : 2026-10-07 vers 19:55Z** — vague 1 terminée et vérifiée (MC91) ; vague 2 parallèle lancée : sessions CLI K (L1), S (guide), CTRL (revue) + agent de recette Windows (rôle Q) + agent d'inventaire (O/P/R).

## Agents réellement actifs et limites

| Agent | Rôle | Session | État |
|---|---|---|---|
| Orchestrateur | coordination : inventaire, contrats, arbitrages R-42, revue des diffs, intégration, `verify` d'assemblage, registres | cette session Devin | actif |
| Agent d'exécution | exécute la mission confiée en endossant le rôle du chantier (fiche, fichiers attribués) | agent d'appui unique de cette session Devin (pas d'identifiant de session distinct) | **actif : recette Windows, rôle Q** |
| Relecteur indépendant en lecture seule | revue MC90 (lecture du dépôt, sans exécution) | sous-agent ponctuel | terminé |
| Sessions CLI Q, S, CTRL du lanceur `launch-project-os-devin.ps1` | inventaire en lecture seule (première vague du lanceur) | **lancées hors de cette session**, vers 19:37Z puis 19:40Z ; worktrees `project-os-wt\{q,s,ctrl}-afef7f9ea98c` ; journaux sous `.git/devin-parallel/` | **terminées sans rapport** : 1er lancement bloqué à la connexion (choix de connexion interactif) ; 2e lancement connecté, puis arrêté au premier outil qui demandait une confirmation (« rejected a tool call that requires confirmation… non-interactive mode ») |

**Limite du parallélisme** : cet environnement Devin ne fournit qu'**un seul agent d'exécution** en plus de l'orchestrateur.
Une seule mission de réalisation ou de recette avance à la fois ; l'orchestrateur travaille en parallèle (inventaire, revue,
intégration, documents). Les sessions Claude Cloud `session_...` des fiches ne sont **pas accessibles** depuis Devin ; chaque
rôle est repris à partir de sa fiche, de sa branche et de son journal. La revue d'un lot est faite par l'orchestrateur, qui
n'en est pas l'auteur. Une recette Electron et un `verify` ne tournent jamais en même temps (charge du poste, délais).

## Tableau par chantier

États : `en cours`, `en attente` (prêt, attend un agent ou une dépendance), `bloqué` (décision ou défaut), `terminé` (pour la tâche citée, pas pour le chantier).

| Chantier | Agent responsable | Tâche | État | Dépendance | Résultat des tests |
|---|---|---|---|---|---|
| COORD | Orchestrateur | MC90 : suites MC88/MC89 de G, U, N, K, L, M | terminé (`933bcd08`) | — | `verify` sur `72aa21a` : 2 910 réussis, 72 ignorés ; e2e 105/1 ignoré ; sortie 0 |
| COORD | Orchestrateur | Préparation locale commitée (lanceurs, assertion IMAP, `ELECTRON_RUN_AS_NODE`) | terminé (`b5e79d4c`) | — | contenu couvert par les `verify` suivants |
| COORD | Orchestrateur | MC91 : intégration K-L1a, N-0008, M-0005 | **terminé** (`afef7f9e`) | — | `verify` sur `afef7f9e` : **2 915 réussis, 72 ignorés ; e2e 105 réussis, 1 ignoré ; sortie 0** |
| COORD | Orchestrateur | Remettre `STATUS.md` à jour (en-tête arrêté à MC75) | en cours | — | — |
| K | Agent d'exécution (rôle K) | **K-L1a** : retrait générique robuste face aux déclencheurs `BEFORE DELETE` (MC88-N-2, M-1), tête de L1 de la mission 4 | **terminé, intégré, vérifié** (`b261857` → `216eead6`) | — | worktree : 71 essais ciblés ; mutations 3/3 ; `verify` sur `216eead6` : 2 912 réussis ; e2e 105 ; sortie 0 |
| K | Session CLI externe (rôle K) | Mission 4 (R-48) : reste de L1, puis L2 à L7 | **en cours** — L1 confiée (mission bornée dans `revue-vague2.json`) | L5 et L7 par moment B | à venir |
| Q | Agent de fond (rôle Q) | Recette automatisable sous Windows de `afef7f9e` | **en cours** | — | à venir (`project-os-wt\rapports\q-afef7f9e\rapport.txt`) |
| N | Agent d'exécution (rôle N) | `extensions.0008` : `extension_{grants,runs,calls}_no_delete` rétablis (MC88-N-1b) | **terminé, intégré, vérifié** (`8af6ecb` → `042c0fec`) | K-L1a ✔ | 51 essais ciblés ; mutation détectée ; `verify` sur `afef7f9e` vert |
| M | Agent d'exécution (rôle M) | `connectors.0005` : `connector_syncs_no_delete` rétabli ; essai statique | **terminé, intégré, vérifié** (`2b1b425` → `afef7f9e`) | K-L1a ✔ | 46 essais ciblés ; mutations 2/2 ; `verify` sur `afef7f9e` vert |
| P | — | Reste écrit dans la fiche : « recette Windows » (parcours avec coffre réel) | en attente du passage Q ci-dessus | — | `team-setup.spec.ts` sans coffre : réussi dans chaque `verify` |
| L, U, G | — | aucune demande ouverte | terminé (MC90) | — | `verify` verts |
| S | Session CLI externe (rôle S) | Alignement du guide : « Mon travail », charte, icônes (MC75) | **en cours** | — | à venir |
| O, P, R | Agent d'inventaire | vérification des restes écrits dans les fiches (P : recette Windows ; O : pré-câblage `hosting.*` ; R : questions R-1 à R-6) et écarts EC-61, EC-23 | **en cours** | — | à venir (`project-os-wt\rapports\inventaire-opr.txt`) |
| CTRL | Session CLI externe + orchestrateur (procédure) | revue indépendante des livraisons ; contrôle des chevauchements à chaque moment A/B/C | **en cours** | — | MC91 : K, N, M « aucun chevauchement trouvé » |
| A à F, H, I, J | — | clos | — | — | — |

## Travaux restants (inventaire vérifié)

| ID | Résultat attendu | Propriétaire | Fichiers | État du code | Branche | Dépendances | Tests | Critère de clôture |
|---|---|---|---|---|---|---|---|---|
| Recette Windows automatisable | parcours de Q et de P (coffre réel) exécutés sur l'assemblage, échecs triés | Q (exécution), COORD (tri) | aucun (constat) | — | — | — | `tests/qualite/**`, `team-setup`, `extensions-panels-droit` | rapport relu, échecs attribués |
| R-48 mission 4 L1 (reste) à L7 | réplication partielle par projet (point, poste, droits, réunions, noyau, preuve) | K (L5 : COORD/R/F ; L7 : Q) | voir fiche K (plan v4) | L0 et L1a intégrés | — | moments A/B | par lot | moments C successifs |
| MC75 (S) | guide aligné sur l'arrivée « Mon travail » et la charte | S | `docs/guide/**` | guide antérieur | — | — | `verifier-guide.mjs` | revue |
| STATUS.md | en-tête et lignes à jour depuis MC75 | COORD | `docs/STATUS.md` | en retard | — | — | — | relecture |

## Décisions et validations humaines restantes (non bloquantes pour les vagues en cours)

- EC-01 / EC-18 : installateur Windows vérifié, signature et diffusion (R-24, R-47) — propriétaire.
- EC-02 : ouverture et modification dans Word, Excel, PowerPoint — propriétaire (recette humaine).
- Micro physique, moteur de transcription réel, fournisseurs réels — propriétaire.
- MC68-K-5 : confirmation du brouillon partagé lisible par les lecteurs du projet (fonctionnement actuel gardé).
- Heure de la recette de nuit proposée (03:30) : **aucune tâche planifiée créée** sans votre demande.

## Choix réversibles de la coordination (R-42), pris pendant la reprise locale

- 2026-10-07 : proposition de K (lever puis recréer les déclencheurs `BEFORE DELETE` pendant le retrait générique, dans la seule copie de préparation) **adoptée** ; déclencheurs de N et M rétablis par `extensions.0008` et `connectors.0005` (migrations figées intactes). Fait (MC91).
- 2026-10-07 : fichiers de préparation commités sur `devin/preparation-locale` (`b5e79d4c`) pour être disponibles dans les worktrees.

## Journal des mises à jour

- 2026-10-07 vers 18:45Z : MC90 intégré et vérifié (`933bcd08`).
- 2026-10-07 vers 18:55Z : préparation commitée (`b5e79d4c`) ; moment A de K-L1a (`check-overlaps --chantier K` : aucun chevauchement) ; K-L1a confiée à l'agent d'exécution.
- 2026-10-07 vers 19:05Z : K-L1a livrée (`b261857`), relue (**levée**), fusionnée (`216eead6`) ; vérifié avant de rétablir les déclencheurs qu'aucun chemin du produit ne supprime dans `connector_syncs` ni dans les tables d'exécution de N ; N-0008 et M-0005 confiées.
- 2026-10-07 vers 19:22Z : `verify` sur `216eead6` vert (2 912 réussis ; e2e 105).
- 2026-10-07 vers 19:25Z : N et M livrées, relues (**levées**), fusionnées (`042c0fec`, `afef7f9e`).
- 2026-10-07 vers 19:40Z : `verify` sur `afef7f9e` vert (2 915 réussis ; e2e 105) ; MC91 consigné (revue, `LIVRAISONS.md`) ; vague 2 lancée (recette Windows, rôle Q).
- 2026-10-07 vers 19:45Z : constaté dans le clone, sans action de cette session : `launch-project-os-devin.ps1` et `docs/DEVIN_MULTI_AGENTS.md` (nouveaux, non suivis) et `tools/devin-local.ps1` modifié (`-RepoPath`, dossier Git propre à un worktree) ; conservés tels quels, non commités par l'orchestrateur. Sessions Q/S/CTRL de ce lanceur terminées sans rapport (voir « Agents »).
- 2026-10-07 vers 19:55Z : approbation du propriétaire pour le parallélisme maximal et le mode `dangerous` (approbation de tous les outils) ; `launch-project-os-devin.ps1` complété du mode et commité avec les autres fichiers de préparation externe (`c09a7842`) ; moments A : `check-overlaps --chantier K` et `--chantier S` → aucun chevauchement ; revue `.git/devin-local/revue-vague2.json` (base `afef7f9e`, missions bornées) ; sessions K, S, CTRL lancées (`-PreparerDependances`) ; agent de recette (rôle Q) et agent d'inventaire O/P/R lancés en fond.
- Correction : les heures « ~19:30Z » et « 19:29Z → 19:44Z » des versions précédentes de ce fichier étaient approximatives et fausses ; remplacées par les heures ci-dessus (fin des sorties de vérification).
