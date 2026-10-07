# Suivi local de la reprise sous Windows (orchestration Devin)

Tenu par la coordination (orchestrateur) de la reprise locale demandée dans `docs/PROMPT_REPRISE_PARALLELE_DEVIN.md`.
Actualisé après chaque livraison, revue ou intégration. Fichier de la coordination ; les fiches des chantiers, `LIVRAISONS.md`,
`ECARTS.md`, `QUESTIONS.md` et le registre gardent leurs règles propres.

- Clone principal : `C:\Users\utilisateur\Documents\devin\project-os-desktop`, branche d'assemblage `devin/preparation-locale`.
- Worktrees des agents : `C:\Users\utilisateur\Documents\devin\project-os-wt\<mission>` (un dossier et une branche `devin/...` par mission).
- Rien n'est poussé sur GitHub ; aucune tâche planifiée ; aucune installation remplacée.

**Dernière mise à jour : 2026-10-07 ~19:30Z** — K-L1a relue et fusionnée (`216eead6`, `verify` d'assemblage en cours) ; N-0008 puis M-0005 confiées à l'agent d'exécution.

## Agents réellement actifs et limites

| Agent | Rôle | Session | État |
|---|---|---|---|
| Orchestrateur | coordination : inventaire, contrats, arbitrages R-42, revue des diffs, intégration, `verify` d'assemblage, registres | cette session Devin | actif |
| Agent d'exécution | exécute la mission qui lui est confiée, endossant le rôle du chantier concerné (fiche, fichiers attribués) | agent d'appui unique de cette session Devin (pas d'identifiant de session distinct) ; worktree `project-os-wt\agent-1` | actif : N-0008 puis M-0005 |
| Relecteur indépendant en lecture seule | revue MC90 (lecture du dépôt, sans exécution) | sous-agent ponctuel, terminé | terminé |

**Limite du parallélisme** : cet environnement Devin ne fournit qu'**un seul agent d'exécution** en plus de l'orchestrateur.
Une seule mission de réalisation avance donc à la fois ; l'orchestrateur travaille en parallèle sur l'inventaire, la revue et
l'intégration. Les sessions Claude Cloud `session_...` des fiches ne sont **pas accessibles** depuis Devin : aucune n'est
réutilisée ; chaque rôle est repris à partir de sa fiche, de sa branche et de son journal. La revue d'une mission est faite
par l'orchestrateur, qui n'en est pas l'auteur.

## Tableau par chantier

États : `en cours`, `en attente` (prêt, attend un agent ou une dépendance), `bloqué` (décision ou défaut), `terminé` (pour la tâche citée, pas pour le chantier).

| Chantier | Agent responsable | Tâche | État | Dépendance | Résultat des tests |
|---|---|---|---|---|---|
| COORD | Orchestrateur | Intégration MC90 (suites MC88/MC89 de G, U, N, K, L, M) | terminé (`933bcd08`) | — | `verify` sur `72aa21a` : 2 910 réussis, 72 ignorés ; e2e 105 réussis, 1 ignoré ; sortie 0 |
| COORD | Orchestrateur | Préparation locale commitée (lanceurs, assertion IMAP, `ELECTRON_RUN_AS_NODE`) | terminé (`b5e79d4c`) | — | couvert par le `verify` ci-dessus (même contenu) |
| COORD | Orchestrateur | Remettre `STATUS.md` à jour (en-tête arrêté à MC75) | en attente | après la vague 1 | — |
| K | Agent d'exécution (rôle K) | **K-L1a** : retrait générique robuste face aux déclencheurs `BEFORE DELETE` (MC88-N-2, MC88-M-1), tête de L1 de la mission 4 (R-48) | **terminé, intégré et vérifié** (`b261857` → fusion `216eead6`) | — | `verify` d'assemblage (19:29Z → 19:44Z) : 2 912 réussis, 72 ignorés ; e2e 105 réussis, 1 ignoré ; sortie 0. Worktree : typecheck, frontières OK ; 6 fichiers / 71 essais réussis ; mutations 3/3 détectées ; `check-overlaps --chantier K` (moment C) : aucun chevauchement |
| K | — | Mission 4 (R-48) : reste de L1 (point), puis L2 à L7 | en attente | moment A/B de chaque lot ; L5 et L7 par moment B | — |
| N | Agent d'exécution (rôle N) | `extensions.0008` : rétablir `extension_{grants,runs,calls}_no_delete` (MC88-N-1b) | **en cours** (branche `devin/n-extensions-0008`) | K-L1a intégré ✔ | à venir |
| M | Agent d'exécution (rôle M) | `connectors.0005` : rétablir `connector_syncs_no_delete` ; essai statique « aucun DELETE FROM connector_syncs hors retrait » (proposition MC90) | en attente (après N, même agent ; branche `devin/m-connectors-0005`) | K-L1a intégré ✔ | — |
| L | — | aucune demande ouverte (MC88-L-6/L-7, MC89-L-5..L-9 notés ou faits) | terminé (MC90) | — | tests ciblés 14/14 ; `verify` MC90 vert |
| U | — | aucune demande ouverte | terminé (MC90) | — | tests ciblés 13/13 ; `verify` MC90 vert |
| G | — | aucune relance | terminé (MC90) | — | `verify` MC90 vert |
| S | — | Lot suivant du guide : arrivée sur « Mon travail », charte et icônes (demande MC75) | en attente | priorité basse ; captures à refaire | — |
| O, P, R | — | aucune demande ouverte depuis MC74 (« intégration constatée ») ; P : restes P-1 à P-3, LK6-1 de 2026-09-30 à vérifier | en attente (vérification de l'inventaire) | — | — |
| Q | — | chasse aux anomalies sur l'assemblage Windows | en attente | après K-L1a | — |
| CTRL | Orchestrateur (procédure) | contrôle des chevauchements à chaque moment A/B/C | en continu | — | `check-overlaps --chantier K` (moment A de K-L1a) : aucun chevauchement, sortie 0 |
| A à F, H, I, J | — | clos | — | — | — |

## Travaux restants (inventaire vérifié)

| ID | Résultat attendu | Propriétaire | Fichiers | État du code | Branche | Dépendances | Tests | Critère de clôture |
|---|---|---|---|---|---|---|---|---|
| MC88-N-2 / M-1 (K-L1a) | une archive antérieure aux déclarations des tables propres au poste se charge (point, `sync.join`) ; toute erreur du retrait est nommée | K | `src/backend/modules/sync/station.ts`, `tests/integration/sync-retrait-declencheurs.test.ts` | défaut présent à l'assemblage (`DELETE FROM` sans levée des déclencheurs) | `devin/k-retrait-declencheurs` | — | nouveaux essais E1/E2 + mutations ; essais station de M et N | revue + `verify` d'assemblage verts |
| MC88-N-1b | défense « aucune suppression » rétablie sur les tables d'exécution de N | N | `src/backend/modules/extensions/migrations.ts` (migration nouvelle seulement) | déclencheurs retirés par `0007` | — | K-L1a | `extensions-station` | revue + `verify` |
| MC90 (proposition) / symétrie MC88-N-1 | idem pour `connector_syncs` | M | `src/backend/modules/connectors/migrations.ts` (migration nouvelle), essai statique | déclencheur retiré par `0004` | — | K-L1a | `connectors-station` | revue + `verify` |
| R-48 mission 4 L1–L7 | réplication partielle par projet (point, poste, droits, réunions, noyau, preuve) | K (L5 : COORD/R/F ; L7 : Q) | voir fiche K (plan v4) | L0 intégré | — | L1a | par lot | moments C successifs |
| MC75 (S) | guide aligné sur l'arrivée « Mon travail » et la charte | S | `docs/guide/**` | guide antérieur | — | — | `verifier-guide.mjs` | revue |
| STATUS.md | en-tête et lignes à jour depuis MC75 | COORD | `docs/STATUS.md` | en retard | — | — | — | relecture |

## Décisions et validations humaines restantes (non bloquantes pour la vague 1)

- EC-01 / EC-18 : installateur Windows vérifié, signature et diffusion (R-24, R-47) — propriétaire.
- EC-02 : ouverture et modification dans Word, Excel, PowerPoint — propriétaire (recette humaine).
- Micro physique, moteur de transcription réel, fournisseurs réels — propriétaire.
- MC68-K-5 : confirmation du brouillon partagé lisible par les lecteurs du projet (fonctionnement actuel gardé).
- Heure de la recette de nuit proposée (03:30) : **aucune tâche planifiée créée** sans votre demande.

## Choix réversibles de la coordination (R-42), pris pendant la reprise locale

- 2026-10-07 : la proposition de K (lever puis recréer les déclencheurs `BEFORE DELETE` pendant le retrait générique, dans la seule copie de préparation) est **adoptée** ; en conséquence, les déclencheurs retirés par `extensions.0007` et `connectors.0004` seront rétablis par des migrations nouvelles de N et de M après l'intégration de K-L1a (migrations figées non modifiées).
- 2026-10-07 : fichiers de préparation commités sur `devin/preparation-locale` (`b5e79d4c`) pour être disponibles dans les worktrees.

## Journal des mises à jour

- 2026-10-07 ~18:45Z : MC90 intégré et vérifié (`933bcd08`).
- 2026-10-07 ~19:05Z : préparation commitée (`b5e79d4c`) ; moment A de K-L1a (`check-overlaps --chantier K` : aucun chevauchement) ; K-L1a confiée à l'agent d'exécution.
- 2026-10-07 ~19:30Z : K-L1a livrée (`b261857`) ; diff relu par l'orchestrateur (textes des déclencheurs conformes aux migrations figées, seuls les `BEFORE DELETE` levés, erreur nommée et transaction annulée) : **levée** ; fusion `216eead6` ; `verify` lancé. Vérifié avant de rétablir les déclencheurs : aucun chemin du produit ne supprime dans `connector_syncs` ni dans les tables d'exécution de N (seuls `sync/station.ts` et, pour d'autres tables, `sync/contents.ts`) ; `connector_links` est supprimé par le service et reste sans déclencheur. N-0008 et M-0005 confiées (moment A : même périmètre que MC88, fichiers propres, adaptation d'une ligne du test de K annoncée dans les fiches).
