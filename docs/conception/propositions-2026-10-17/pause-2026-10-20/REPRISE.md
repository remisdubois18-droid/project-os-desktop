# Reprise après la pause du 2026-10-20 — session UC08 (`claude/chantier-uc08-visibilite`)

La fiche `../uc08-visibilite.md` est en cours de révision (v17, tour 3) : cette note est écrite ici, pas dans la fiche.
Pause demandée par le propriétaire par la coordination vers 16 h 30 (UTC) ; rien n'a été perdu (voir « Sauvegardé »).

## 1. Tranches : état exact

| Tranche | État | Dernier commit | Remarque |
|---|---|---|---|
| `uc08-E2-b` | **fait, livré** (relecture hostile approuvée, finitions faites) | `5be81fe9` (tiré de `6c03a99c`) | Attend l'intégration par la coordination. Suite complète : 5 375 réussis, 10 échecs d'environnement connus. Titre de commit sans identifiant `uc08-E2-b` (poussé avant O-20, non réécrit). |
| `uc08-FRR` | **fait, livré** (relecture tour 1 refusée, 2 majeurs ; tour 2 approuvée ; finition X7 = essai B11) | `93c63c87` (tiré de `90da5ace`) | Suite complète de l'assemblage (E2-b + FRR + fusion `f959094f`) : 5 427 réussis, 10 échecs d'environnement connus ; typecheck, lint:boundaries, lint:overlaps propres. Limites à faire acter : `rapports/rev-frr2.md` (mineurs 1 et 3). |
| Fiche v17 | **à moitié** : tour 3 écrit (4 majeurs et 9 mineurs du tour 2 traités) ; l'application de UC08-E1-LIRE (tranche **LIRE**) était en cours quand l'agent a été arrêté | `b85c3639` (PAUSE) | **Pas relue** au tour 3 (dernier tour permis). Vérifier que la section LIRE (fiche §1.8, « LIRE » vers l. 847, §8) est complète, et que les marques `RÉSULTAT_SUITE_FRR` et `E2B_HASH` du §9 sont remplacées (valeurs ci-dessus). |
| `uc08-RO-1s` | non commencée (déclarée prête par la coordination et par la fiche) | — | À ne lancer qu'après la relecture du tour 3. RO-1s doit garder `EXTRACTION_SEND` (importé par E2-b). |
| Autres (REGEN, RJ, LIRE, FIP-a, RO-2, T1a, T1b, T1c, T1g-n, T1g-e, FIP-b, T2a, T2b) | non commencées | — | Ordre et conditions : fiche §3.2 et §3.3. |

## 2. À faire à la reprise, dans l'ordre

1. Fusionner `origin/claude/cool-curie-c6snmd` (tête `ea004c74` au moment de la pause) dans la branche.
2. Terminer dans la fiche l'application de UC08-E1-LIRE (tranche LIRE : fichiers, place dans la file de `access/service.ts` après FRR, demande C-3, essais rouges et gardes, mutations, essais existants rendus rouges). Une sonde inachevée de l'agent est gardée dans `sonde-E1-access-service.patch` (25 lignes dans `access/service.ts`, à relire, pas à appliquer telle quelle).
3. Remplacer les marques du §9 (E2-b : `5be81fe9` ; FRR : `93c63c87` et la suite ci-dessus).
4. Appliquer les messages de la coordination non encore appliqués (point 5).
5. Relecture hostile d'architecte, tour 3 (Opus 5.5 xhigh), dernier tour permis. Si elle n'approuve pas : en parler au propriétaire, ne pas relancer un quatrième tour sans son accord.
6. Construire ensuite, chacune avec sa relecture hostile : RO-1s, puis REGEN (après l'attribution C-3 de `documents/service.ts`), LIRE, RJ (après `sd-T1c`), FIP-a, RO-2… selon la fiche.

## 3. Agents arrêtés et ce qu'ils avaient produit

- **Auteur de la fiche** (Opus 5.5 xhigh) : arrêté par l'interruption pendant l'application de UC08-E1-LIRE. Produit : la fiche v17 tour 3 (commitée en `b85c3639`), ses sondes du tour 3 (`sondes-t3/`), son compte rendu (`rapports/auteur-v17.md`) et la sonde inachevée `sonde-E1-access-service.patch`.
- **Constructeurs d'E2-b et de FRR** et **relecteurs** (E2-b, FRR tours 1 et 2, fiche tours 1 et 2) : terminés avant la pause ; rapports dans `rapports/`. Leurs arbres (`.claude/worktrees/agent-*`) sont propres et leurs commits sont sur la branche.
- Aucun workflow, aucune tâche en arrière-plan en cours.

## 4. Relectures hostiles

- Fiche v17 : tour 1 non approuvé (1 bloquant, 2 majeurs, 9 mineurs : `rapports/relecture-t1.md`) ; tour 2 non approuvé (0 bloquant, 4 majeurs, 9 mineurs : `rapports/relecture-t2.md`) ; **tour 3 non lancé**.
- E2-b : approuvée, 4 mineurs, tous traités (`rapports/rev-e2b.md`).
- FRR : tour 1 non approuvé (`rapports/rev-frr.md`), tour 2 approuvé, 3 mineurs (`rapports/rev-frr2.md`) ; mineur 2 traité (essai B11), mineurs 1 et 3 = documentation et limites à faire acter par la coordination.

## 5. Questions au propriétaire

**Aucune question en attente.** La question sur Zoé citée par la coordination n'a pas été annulée : elle a reçu sa réponse avant l'interruption, inscrite dans `docs/DECISIONS.md` (section UC08) :

- **UC08-DESIGNE-LIT** — question : « Zoé est désignée responsable de l'action « Commander les matériaux », mais ses droits ne lui permettent pas d'ouvrir cette action (elle ne lit que les réunions). Aujourd'hui, si elle modifie l'état de l'action, le logiciel lui renvoie l'action entière, description comprise : elle lit ce qu'elle ne devrait pas lire. Que faire en première version ? » Options : « Il faut pouvoir la lire (Recommandé) » ; « Modifier sans lire ». Réponse : « Il faut pouvoir la lire (Recommandé) ».
- **UC08-E1-LIRE** (Q-E1, Wil, même famille) — réponse : « Lire pour modifier (Recommandé) ».

Décisions de la session le 2026-10-20 (toutes dans `docs/DECISIONS.md`, section UC08) : UC08-RJ-TOUS, UC08-TEST-ASSIST, UC08-TRANSCRIRE, UC08-MOI-PARTIEL, UC08-RELIRE-DOC, UC08-REGEN, UC08-RO-IMPORT, UC08-DESIGNE-LIT, UC08-E1-LIRE, UC08-SIMPLIFIER (première version simplifiée : lecture seule du compte partiel, seule exception l'action désignée et lisible ; le reste reporté, fiche §3.6).

## 6. Messages de la coordination reçus et pas encore appliqués

- `c08a1ac9` (passage du 2026-10-20, 15 h 57) : **en partie appliqué** — fusion faite (`f959094f`) ; C-3, C-21, O-21, O-20 et les corrections de renvois transmis à l'auteur et repris dans le tour 3 (à vérifier à la relecture) ; E2-b et FRR lancées et livrées ; **RO-1s non lancée**.
- `e6403753` (« reste du point 52 de CF (CH-105) et UC40/UC41 à AP ») : **non reçu ni lu par la session**, à lire à la reprise.

## Sauvegardé

Tout est commité et poussé : fiche (`b85c3639`), cette note, rapports, sondes. Rien n'a été perdu. Seuls restent hors dépôt les journaux bruts des suites complètes (dans le dossier temporaire de session) ; leurs résultats chiffrés sont recopiés ci-dessus.
