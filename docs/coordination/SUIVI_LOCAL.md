# Suivi local de la reprise sous Windows (orchestration Devin)

Tenu par la coordination (orchestrateur) de la reprise locale demandée dans `docs/PROMPT_REPRISE_PARALLELE_DEVIN.md`.
Actualisé après chaque livraison, revue ou intégration. Fichier de la coordination ; les fiches des chantiers, `LIVRAISONS.md`,
`ECARTS.md`, `QUESTIONS.md` et le registre gardent leurs règles propres.

- Clone principal : `C:\Users\utilisateur\Documents\devin\project-os-desktop`, branche d'assemblage `devin/preparation-locale`.
- Worktree de l'agent d'exécution : `C:\Users\utilisateur\Documents\devin\project-os-wt\k-retrait` (une branche `devin/...` par mission ; le renommage en `agent-1` a échoué : fichiers verrouillés sous Windows).
- Worktrees des chantiers de la vague 2 : `C:\Users\utilisateur\Documents\devin\project-os-wt\{k,s,ctrl}-afef7f9ea98c` (branches `devin/chantier-{k-collaboration,s-guide}-local-afef7f9ea98c`, `devin/controle-local-local-afef7f9ea98c` ; dépendances préparées).
- Rapports de passage hors dépôt : `C:\Users\utilisateur\Documents\devin\project-os-wt\rapports\` ; rapports de session sous `.git/devin-parallel/`.
- Rien n'est poussé sur GitHub ; aucune tâche planifiée ; aucune installation remplacée.

**Dernière mise à jour : 2026-10-07 vers 20:20Z** — vague 1 terminée et vérifiée (MC91). Vague 2 : les sessions CLI externes ont échoué sur l'authentification Devin (`Not logged in`, `credentials.toml` = clé Windsurf non acceptée) ; les mêmes missions ont été relancées en sous-agents de fond de cette session : K (L1), S (guide), CTRL (revue) ; agent de recette Windows (rôle Q) toujours en cours ; inventaire O/P/R terminé.

## Agents réellement actifs et limites

| Agent | Rôle | Session | État |
|---|---|---|---|
| Orchestrateur | coordination : inventaire, contrats, arbitrages R-42, revue des diffs, intégration, `verify` d'assemblage, registres | cette session Devin | actif |
| Agent de fond `9ddda212` | recette automatisable Windows, rôle Q | sous-agent général de fond, worktree `project-os-wt\k-retrait` | **actif** |
| Agent de fond `18bfd9ad` | rôle K : mission 4, reste du lot L1 | sous-agent général de fond, worktree `project-os-wt\k-afef7f9ea98c` | **actif** |
| Agent de fond `b723bbd0` | rôle S : alignement du guide (MC75) | sous-agent général de fond, worktree `project-os-wt\s-afef7f9ea98c` | **actif** |
| Agent de fond `063d66f5` | rôle CTRL : revue indépendante MC90/MC91 | sous-agent lecture seule, worktree `project-os-wt\ctrl-afef7f9ea98c` | **actif** |
| Agent de fond `669c8662` | inventaire O/P/R + EC-61/EC-23 | sous-agent lecture seule, clone principal | terminé (rapport versé) |
| Relecteur indépendant en lecture seule | revue MC90 | sous-agent ponctuel | terminé |
| Sessions CLI K, S, CTRL du lanceur `launch-project-os-devin.ps1` | mêmes missions, mode `dangerous` | pids 40260, 10584, 33332, worktrees `project-os-wt\{k,s,ctrl}-afef7f9ea98c` | **terminées en échec** : préparation des dépendances réussie puis `devin.exe : Not logged in` — l'authentification interactive Devin est absente du poste ; à relancer après `devin auth login` si souhaité |

**Parallélisme réel** : les sous-agents de fond de cette session tournent en parallèle (un par chantier, worktree et branche propres).
Le lanceur `launch-project-os-devin.ps1` reste utilisable après une connexion interactive `devin auth login` du propriétaire ;
il échoue sinon en mode non interactif. Les sessions Claude Cloud `session_...` des fiches ne sont pas accessibles ; chaque
rôle est repris à partir de sa fiche, de sa branche et de son journal. La revue d'un lot est faite par l'orchestrateur ou
CTRL, qui n'en est pas l'auteur. Une recette Electron et un `verify` ne tournent jamais en même temps dans le même dossier.

## Tableau par chantier

États : `en cours`, `en attente` (prêt, attend un agent ou une dépendance), `bloqué` (décision ou défaut), `terminé` (pour la tâche citée, pas pour le chantier).

| Chantier | Agent responsable | Tâche | État | Dépendance | Résultat des tests |
|---|---|---|---|---|---|
| COORD | Orchestrateur | MC90 : suites MC88/MC89 de G, U, N, K, L, M | terminé (`933bcd08`) | — | `verify` sur `72aa21a` : 2 910 réussis, 72 ignorés ; e2e 105/1 ignoré ; sortie 0 |
| COORD | Orchestrateur | Préparation locale commitée (lanceurs, assertion IMAP, `ELECTRON_RUN_AS_NODE`) | terminé (`b5e79d4c`) | — | contenu couvert par les `verify` suivants |
| COORD | Orchestrateur | MC91 : intégration K-L1a, N-0008, M-0005 | **terminé** (`afef7f9e`) | — | `verify` sur `afef7f9e` : **2 915 réussis, 72 ignorés ; e2e 105 réussis, 1 ignoré ; sortie 0** |
| COORD | Orchestrateur | Remettre `STATUS.md` à jour (en-tête arrêté à MC75) | en cours | — | — |
| K | Agent d'exécution (rôle K) | **K-L1a** : retrait générique robuste face aux déclencheurs `BEFORE DELETE` (MC88-N-2, M-1), tête de L1 de la mission 4 | **terminé, intégré, vérifié** (`b261857` → `216eead6`) | — | worktree : 71 essais ciblés ; mutations 3/3 ; `verify` sur `216eead6` : 2 912 réussis ; e2e 105 ; sortie 0 |
| K | Agent de fond `18bfd9ad` (rôle K) | Mission 4 (R-48) : inventaire du reste de L1 puis sous-lot L1 complet et testé | **en cours** — worktree `k-afef7f9ea98c` | L5 et L7 par moment B | à venir (rapport `.git/devin-parallel/k-afef7f9ea98c/rapport-l1.txt`) |
| Q | Agent de fond `9ddda212` (rôle Q) | Recette automatisable sous Windows de `afef7f9e` | **terminé** | — | suite qualité : **36 réussis, 1 ignoré attendu (`demarrage-manque`, skip Linux `/proc`), 0 échec** ; parcours N coffre réel (`extensions-panels-droit`, `POS_P_COFFRE=1`) : réussi ; parcours P coffre réel (`team-setup`, épinglage HTTPS) : **réussi** après contournement documenté du défaut E1 ; profils réels intacts ; rapport `project-os-wt\rapports\q-afef7f9e\rapport.txt` |
| N | Agent d'exécution (rôle N) | `extensions.0008` : `extension_{grants,runs,calls}_no_delete` rétablis (MC88-N-1b) | **terminé, intégré, vérifié** (`8af6ecb` → `042c0fec`) | K-L1a ✔ | 51 essais ciblés ; mutation détectée ; `verify` sur `afef7f9e` vert |
| M | Agent d'exécution (rôle M) | `connectors.0005` : `connector_syncs_no_delete` rétabli ; essai statique | **terminé, intégré, vérifié** (`2b1b425` → `afef7f9e`) | K-L1a ✔ | 46 essais ciblés ; mutations 2/2 ; `verify` sur `afef7f9e` vert |
| P | — | Reste écrit dans la fiche : « recette Windows » (parcours avec coffre réel) | **couvert** par la recette Q ci-dessus : branche « coffre disponible » (DPAPI) + épinglage HTTPS exercés et réussis sous Windows — à consigner dans la fiche P et le guide (« non vérifié » obsolète) ; rejouer sans contournement après correction de E1 | — | `team-setup.spec.ts` coffre réel : réussi (contournement E1) ; sans coffre : réussi dans chaque `verify` |
| L, U, G | — | aucune demande ouverte | terminé (MC90) | — | `verify` verts |
| S | Agent de fond `b723bbd0` (rôle S) | Alignement du guide : « Mon travail », charte, icônes (MC75) | **terminé, intégré** (`3f0da6f` → `b851660d`) | — | `verifier-guide.mjs` : liens et images valides (108 images, 42 états identiques, 45 citations, 25 extraits ; réf. `afef7f9`) — après correction coordination du vérificateur (CRLF, `7eddfc80`). Reste : captures `images/**` à refaire (passage e2e), recette Windows inchangée |
| O, P, R | Agent de fond `669c8662` (lecture seule) | vérification des restes écrits dans les fiches et écarts EC-61, EC-23 | **terminé** | — | rapport `project-os-wt\rapports\inventaire-opr.txt` : O terminé côté code ; R-1..R-7 terminés (lignes « en attente » de la fiche = retard documentaire) ; P : recette Windows couverte en pratique par les recettes 2026-10-04/05, preuve nominative à rejouer ; **EC-61 reste à faire** (limite non écrite dans l'aide de l'export ni le guide) ; EC-23 = décision humaine ; **R-13 encore sans réponse** |
| CTRL | Agent de fond `063d66f5` + orchestrateur (procédure) | revue indépendante des intégrations MC90/MC91 | **terminé** — rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue.txt` | — | verdicts : MC90 conforme ; K-L1a conforme ; N et M conformes avec réserve → EC-62 (empreintes figées manquantes, **corrigé**) ; EC-63 (contrôle de chevauchements aveugle aux branches `devin/*`, ouvert) |
| A à F, H, I, J | — | clos | — | — | — |

## Travaux restants (inventaire vérifié)

| ID | Résultat attendu | Propriétaire | Fichiers | État du code | Branche | Dépendances | Tests | Critère de clôture |
|---|---|---|---|---|---|---|---|---|
| Recette Windows automatisable | parcours de Q et de P (coffre réel) exécutés sur l'assemblage, échecs triés | Q (exécution), COORD (tri) | aucun (constat) | — | — | — | `tests/qualite/**` 36/1 ignoré ; `team-setup` et `extensions-panels-droit` coffre réel réussis | **terminé** ; échec résiduel = défaut E1 ci-dessous |
| E1 `deploy/point/generer-certificat.sh` | script utilisable sous Git bash Windows | O (fichiers `deploy/point/**`), COORD (`.gitattributes`) | `deploy/point/generer-certificat.sh`, `.gitattributes` | **corrigé** (`5a8cc062`) : `eol=lf` pour `**/*.sh`, apostrophe typographique, `MSYS2_ARG_CONV_EXCL` | — | — | script rejoué sous Git bash : certificat + empreinte OK, refus sans argument propre ; rejeu nominal de `team-setup` à faire | parcours P coffre réel vert sans retouche |
| R-48 mission 4 L1 (reste) à L7 | réplication partielle par projet (point, poste, droits, réunions, noyau, preuve) | K (L5 : COORD/R/F ; L7 : Q) | voir fiche K (plan v4) | L0 et L1a intégrés | — | moments A/B | par lot | moments C successifs |
| MC75 (S) | guide aligné sur l'arrivée « Mon travail » et la charte | S | `docs/guide/**` | **livré, intégré** (`b851660d`) | — | — | `verifier-guide.mjs` vert | fait ; reste : captures à refaire |
| Consolidation doc | fiche P (recette consignée), lignes périmées R-1..R-7, limite EC-61 dans le guide | agent de fond `0ea26ce3` + COORD (STATUS, aide de l'export) | fiches P/R, `docs/guide/**` ; `BackupPage.tsx`, `STATUS.md` (COORD, `39b8add7`) | en cours | — | — | `verifier-guide.mjs` | revue puis intégration |
| R-13 | ton des écrans d'import | COORD (réponse écrite `REP-20261007-2300-R-13.md`, option a : autorisation bornée) | `features/imports/**` + attentes `imports.spec.ts`/`imports-formats-extra.spec.ts` | **réponse faite ; mise en œuvre prête** pour un agent rôle R (prochaine vague) | — | e2e `imports.spec.ts` vert dans le worktree de la poussée | moment C puis `verify` |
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
- 2026-10-07 vers 20:20Z : sessions CLI K, S, CTRL terminées en échec — `devin.exe : Not logged in` dans le processus lancé (authentification interactive absente ; `credentials.toml` contient une clé Windsurf non acceptée par `auth status`). Mêmes missions relancées en sous-agents de fond : `18bfd9ad` (K), `b723bbd0` (S), `063d66f5` (CTRL, lecture seule). Inventaire O/P/R terminé (`669c8662`), rapport versé dans `project-os-wt\rapports\inventaire-opr.txt` ; suites : EC-61 (écrire la limite dans l'aide de l'export et le guide), R-13 (réponse de coordination), lignes « en attente » périmées de la fiche R, recette nominative de P/O sous Windows.
- 2026-10-07 vers 21:15Z : recette Q terminée — suite qualité 36 réussis / 1 ignoré attendu / 0 échec sur `afef7f9e` ; parcours P et N avec coffre DPAPI réel réussis (épinglage HTTPS exercé sous Windows) ; isolation des profils réels confirmée. Défauts remontés : **E1** `deploy/point/generer-certificat.sh` inutilisable sous Git bash Windows (3 causes, contournement documenté, aucune correction retenue au dépôt) ; **E3** `ELECTRON_RUN_AS_NODE=1` hérité dans l'env des sessions (déjà traité par `tools/devin-local.ps1` ; à surveiller chez les sous-agents qui lancent Electron). Incident auto-corrigé de l'agent : écriture brève dans le clone principal sur `deploy/point/generer-certificat.sh`, restaurée (`git status` vérifié propre).
- 2026-10-07 vers 22:45Z : S livrée (`3f0da6f`, MC75) — relue (**levée**, attributions respectées), fusionnée `b851660d` ; `verifier-guide.mjs` corrigé par la coordination pour le CRLF des extractions Windows (`7eddfc80`) puis **vert**. MC92 consigné dans `LIVRAISONS.md`.
- 2026-10-07 vers 22:10Z : revue CTRL (`063d66f5`) terminée — MC90 et K-L1a conformes ; N et M conformes avec réserve. Deux écarts : **EC-62** (empreintes de `connectors.0004`, `extensions.0008`, `connectors.0005` absentes de `migrations-frozen.test.ts`) **corrigé dans la foulée** — trois empreintes ajoutées à `INTEGRATED`, essai 62 réussis ; **EC-63** (`check-overlaps` aveugle aux branches `devin/*` : résolution par la colonne « Branche » du registre qui vise `claude/chantier-*` ; compensation = relecture complète des diffs + liste des fichiers autorisés) ouvert, consigné dans `ECARTS.md`. Rapport versé `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue.txt`.
- 2026-10-07 vers 23:05Z : E1 corrigé et vérifié sous Git bash (`5a8cc062`) ; EC-61 : limite écrite à l'écran d'export (`BackupPage.tsx`) et dans `STATUS.md` UC-03 (`39b8add7`) ; agent de fond `0ea26ce3` lancé pour la consolidation documentaire (fiches P et R, guide) sur `devin/docs-consolidation-local`.


### Intégrations de la vague (moment C, revue coordination) — 2026-10-10

- **CH-60 (EC-58)** `f8af5208` → fusion `40acf1bb` : zone respectée (8 fichiers imports/connectors/essais seulement) ; conflit de registre résolu en gardant les annotations exactes ; assemblage : tsc 0, 22/22 essais de zone rejoués verts.
- **CH-62 (EC-60)** `c1f2a388` → fusion `3ea18725` : zone respectée (6 fichiers workspace/backup/essais) ; assemblage : tsc 0, 20/20 essais + 1 saut Windows attendu.
- **CH-66 (EC-12)** `63ee636a` → fusion `ebb47453` : zone respectée (ECHELLES.md + 3 `recommended.ts`) ; conflits de consignation résolus (annotations des agents conservées — exactes) ; assemblage : tsc 0, 69/69 essais de zone verts. Limite notée par l'agent : ECHELLES.md non relié depuis un écran (lot UI futur) ; `FieldInput.tsx:26` pose un `aria-describedby` vers un id inexistant (préexistant, signalé).
- **CH-65 (EC-19)** `36e0d0f5` → fusion `d4632645` : zone respectée (4 fichiers portefeuille/banc) ; `overview` 219,7→161,2 ms à froid à 12 000 objets (sous le seuil UC-21 de 200 ms ; 105,9 ms en répété) ; `dependencies` et `targets` sous le seuil à 30 000 ; équivalence épinglée par oracles champ à champ + test d'invalidation de la synthèse ; reste documenté : `overview` ~312 ms et `workload` ~307-397 ms à 30 000 objets — au-delà du seuil, hors cible prioritaire ; assemblage : tsc 0, banc 3/3 + 2 sauts (mode `PORTFOLIO_BENCH`), fonctionnelles portefeuille 21/21 + 3 sauts. **Vague EC terminée : les 7 écarts techniques sont livrés et fusionnés.**


### Vérification d'ensemble post-vague — 2026-10-10 (branche `devin/preparation-locale`, après les 4 fusions EC)

`npm run verify` complet exécuté (`D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré) :

- typecheck node + web : **0 erreur** ;
- `lint:boundaries` : conformes (un écart de chaîne « document. » introduit par CH-66 corrigé en `9f4a1e1d` — reformulation de description, sans changement de sens) ;
- `lint:overlaps` : **aucun chevauchement** (15 bloquants apparus à la restauration des états C/G « actif » — zone `meetings/**` doublée avec K/R/U — résorbés : C passé « clos » car sa mission `devin/c-pj-ui` est ancêtre de la branche et sa zone portée par les attributions K/R/U ; ligne `UC18.capacite-reference` retirée comme sa note le consignait ; G « actif » conservé — sa mission 2 EC-39 reste prévue et sa zone transférée ne double rien) ;
- vitest : **3 239 réussis / 72 ignorés / 0 échec** (330 fichiers) ;
- e2e Playwright/Electron : **115 réussis / 1 ignoré** ;
- journal brut : `.git/devin-local/verify-final-vague-ec.log`.

Écarts traités dans la vague : EC-58, EC-59, EC-60, EC-61, EC-49, EC-63, EC-19, EC-12 + clôtures EC-51, MC11-O-1 ; recommandation EC-23 consignée (ratification propriétaire ouverte).


### CH-67 (EC-61 bis, RGPD) — livré et fusionné, 2026-10-11

Décision du propriétaire du 2026-10-11 : les deux cas — sauvegarde complète ET export filtré des données personnelles des autres comptes. Livré `9097ad9e` sur `devin/ec-61-rgpd`, fusion `152c2ae3` :

- `backup.exportData` accepte `privacy.anonymizeOthers` ; le document anonymisé porte `anonymized: true` + une phrase `documentation.anonymization` ;
- pseudonymes déterministes « Personne N » (annuaire `actors`/`access_accounts`/alias `events.actor_*` + noms orphelins des positions personne ; UUID triés puis noms triés) ; l'exportateur (`s.actor`) garde son identité ; remplacement générique sur tout le document, clés `base64` exclues ;
- écran Sauvegarde : case « Anonymiser les données des autres comptes » décochée par défaut ; `.posbackup` et `auditExportCsv` restent complets par conception ;
- essais : `backup-anonymisation.test.ts` 2/2 (aucune trace des autres noms dans le texte brut, pseudonymes stables entre sections, base inchangée) ; zone 22/24 (2 sauts préexistants) ; tsc 0/0 sur l'assemblage ;
- limites écrites (guide 02 + en-tête du module) : noms cités en texte libre non repérables ; correspondance sensible à la casse ; homonymes partagent un pseudonyme.


### Décision EC-23 ratifiée — 2026-10-11

Le propriétaire a ratifié l'option « copie » pour la continuité des versions d'un modèle publié qui change d'association : le comportement déjà implémenté devient la décision définitive. Motif consigné : **traçabilité complète comme preuve** — rien de perdu, l'utilisateur protégé en cas de conflit (la provenance exacte modèle+version+association de chaque document généré est inaltérable). Aucun changement de code : refus `CONFLICT` de réassociation/dissociation, `template_version_id` épinglé, correspondances reprises par nom et nature. EC-23 fermé.


### CH-69 (Lot UI, UI-08) — livré et fusionné, 2026-10-11

Choix du modèle de menu au premier lancement livré `c5105d24` sur `devin/ui-08-choix`, fusion `17d7ff73` :

- `MenuModelChoice.tsx` (nouveau, 149 lignes) : panneau non bloquant en tête de `.content` de `WorkspaceLayout` (aucun écran de premier lancement n'existait — `features/onboarding/` non créé) ; conditions : lecture terminée, compte qui peut enregistrer, aucune disposition `menu` enregistrée, choix non écarté ;
- candidats : « Essentiel » en tête (badge « Conseillé pour débuter », bouton primaire), « Complet », puis modèles `kind: team` ; aperçu des rubriques réelles via `resolveMenu` (libellés + droits du compte, aucun texte en dur) ;
- enregistrement via `ui.adoptTemplate`/`ui.setStationPreferences` — jamais `localStorage` ; « Décider plus tard » écarte pour l'ouverture courante sans rien graver ; refus de sauvegarde expliqué en bandeau ; note « gardée sur ce poste » en mode poste ;
- `usePreferences.ts` : + `accountKey` et `saved(scope)` (additif) ; `WorkspaceLayout.tsx` : 3 insertions (sous transfert CH-48, même responsable U) ;
- preuves : tsc 0 ; unit-web 149/149 (14 nouveaux `menu-choix`) ; e2e `ux-personnalisation` + `ux-gains-rapides` 2/2 sur l'app construite ; `check-boundaries` + `check-overlaps` conformes ;
- limites écrites : panneau réapparaît tant qu'aucune disposition n'est enregistrée (contrat sans portée « écarté ») ; compte sans droit d'enregistrement : panneau masqué, raison lisible dans « Personnaliser le menu » ; synchronisation inter-postes hors mission ; guide S à mettre à jour (écran nouveau au premier lancement).

### CH-68 (Lot UI, tranche A « saisie fiable ») — livré et fusionné, 2026-10-11

UI-01/03/04/02 + base UI-11 livrés `5d7c79de` sur `devin/ui-tranche-a`, fusion sur `devin/preparation-locale` :

- **UI-01** : `FormField` pose `id="{htmlFor}-label` + `aria-labelledby`/`aria-describedby` combinant erreur **et** aide (l'aide reste annoncée quand l'erreur la masque) ; `FieldInput` : `-desc` fantôme supprimé, associations propagées à tous les types (multi-choix = `role="group"` nommé, calculé = `<output>`) ; `hint={f.description}` ajouté dans `ProjectSheet`, `ProposalDialog`, `ReviewPanel` ;
- **UI-03** : pile `modalStack` (seul le dialogue du dessus répond à Échap/Tab/fond) ; `focusablesOf` filtre `:disabled`, `[inert]`, `checkVisibility()` ; focus initial `data-autofocus` > premier contrôle ; retour au déclencheur avec repli logique ;
- **UI-04** : `useTabNav` roving `tabIndex`, flèches, Début/Fin, Entrée/Espace, ids uniques `useId`, `aria-controls`/`aria-labelledby` réciproques ; `ProjectPage`, `MeetingView` (corrigé), `PortfolioPage` câblés ;
- **UI-02** : `components/leave-guard.ts` (nouveau) — `useDirtyGuard`, `fieldsDiffer` (retour aux initiales = propre, champ `formula` seul jamais sale), `focusField`/`issueTargetId` ; `ConfirmClose` à 3 boutons (« Enregistrer et fermer » seulement si `onSave` + droit) ; gardes sur `ItemEditor` (création et édition), `NewProjectWizard` (changement de méthode averti), `ProjectSheet`, `ProjectPage` (changements de contexte) ; jamais d'enregistrement automatique en quittant ;
- **UI-11** : états `role="status"` distincts, verrou `inFlight` anti double soumission (prouvé e2e), saisie conservée après échec, section en erreur dépliée, focus premier champ invalide ;
- preuves agent : tsc web 0 ; unit-web 148/148 (13 nouveaux `ux-saisie-fiable` + `ux-gains-rapides` étendu) ; e2e 3/3 (`ux-garde-sortie`, `ux-personnalisation`, `studio-garde-sortie`) ; build OK ; frontières conformes ; assemblage orchestrateur après fusion CH-69+CH-68 : **162/162 unit-web, tsc web+node 0, frontières conformes** ; contrôle moment C : 0 blocage nouveau, 1 `FICHIER_ATTRIBUE_AILLEURS` connu couvert par le transfert CH-48 ;
- limites écrites : **fermeture native non couverte** (hors zone, signalée à COORD) ; garde de navigation = `window.confirm` binaire (dialogue 3 boutons réservé aux fermetures explicites ; `DirtyGuard.save` exposé pour tranche B) ; onglets Réunion sans garde interne (reprise de brouillon `meetings-recovered` existante) ; `requestAnimationFrame` pour le focus post-échec ; `tsc node` non exécuté par l'agent (aucun code node modifié — exécuté par l'orchestrateur : 0).

### CH-71 (Lot UI, UI-09) — livré et fusionné, 2026-10-11

« Mon travail » : tous les éléments atteignables, livré `db357198` sur `devin/ui-tranche-b2` :

- « Voir les N éléments » sur « En retard » et « Décisions à prendre » ouvre `MyWorkFullList.tsx` (Modal) : recherche, filtre par projet, total « N affichés sur M », réinitialisation ; périmètre affiché (« projets actifs accessibles à votre compte ») ; états chargement/vide/aucun résultat/partiel/échec distincts ;
- `data.ts` : aides pures `workRows`/`filterWorkRows`/`listCoverage`/`rowMeta` — aucune API nouvelle, calculs noyau inchangés ; mêmes lignes encart/liste ;
- preuves : tsc web 0 ; unit-web 176/176 (14 nouveaux) ; frontières conformes ; contrôle moment C 0 blocage ;
- limites : aucune spec e2e (parcours réel sur `Modal` existant — `ux-mon-travail-liste.spec.ts` à écrire en tranche D) ; filtre d'affectation personnel hors lot (pas de contrat personne/compte) ; jonction `node_modules` de dev dans le worktree (non commitée).

### CH-70 (Lot UI, tranche B.1 : UI-06/07/10) — livré et fusionné, 2026-10-11

Livré `26ca2989` sur `devin/ui-tranche-b1` :

- **UI-06** : `projectNavAdapter.ts` — six familles (Synthèse/Travail/Pilotage/Réunions/Documents/Projet) ; clés `tab:*`/`view:*`/nues conservées ; `showTab`/`showView`/`initialTab` ouvrent le bon niveau ; groupe inconnu → repli visible ; vues `meeting`→Réunions (registre 2e niveau), `document`→Documents, mixte→Travail ; familles vides masquées ; copie partielle sans tableau de bord/modules/kanban ;
- **UI-07** : « Étape 1 sur 2 / 2 sur 2 » (`data-testid=wizard-step`) ; obligatoires calculés (`requiredFieldsSentence` — jamais « seul le nom » si la méthode en exige d'autres, mêmes règles que `projects.create`) ; `GettingStarted` exclu des copies ;
- **UI-10** : mémoire session (Map module, pas de `localStorage`/`ui.*`) — sous-onglet + options Liste (recherche/masquage/tri) ; tri incompatible remis à zéro avec note ; effacement au changement projet/compte ;
- preuves agent : tsc web+node 0 ; unit-web 178/178 (16 nouveaux) ; frontières + overlaps statique conformes ; e2e `ux-six-familles` 2/2, `ux-garde-sortie` et `copie-partielle` rejoués verts ;
- **intégration** : `tranche1.spec.ts:176` figeait l'ordre plat — attente réalignée sur l'ordre prescrit (`Dépendances` après `Calendrier`, même ensemble d'onglets) ; assemblage : 192/192 unit-web, tsc web 0, frontières conformes ;
- limites : familles rendues en `tab-group-label` dans le tablist unique (contrat `TabGroups` non modifié — un second tablist aurait exigé un moment B) ; pas de bouton « retour » inter-pages (shell) ; effacement compte effectif après relecture `access.status` (fenêtre courte, même limite que `permissions.ts`) ; persistance au redémarrage volontairement absente ; e2e `tranche1` corrigé non rejoué (verify en cours sur l'ancien build, rejeu dédié à suivre).

### Tranches B.3 + C (CH-72/73/74/75) — livrées et fusionnées, 2026-10-11

- **CH-72** `3a714f5a` : nav repliable au clavier <720 px (Échap, voile, focus), tableaux 2D `thead`/1re colonne figés, `.calendar-wrap` isolé, cibles 36/24 px, aucun texte rapetissé — WCAG 1.4.10 non revendiquée (statique préparé, pas audit rendu) ;
- **CH-73** `98194846` : « Comprendre les champs » dans Aide + lien depuis ItemEditor (types à trait risque/coût) — méthode réelle lue (descriptions, rôles, seuils noyau), ECHELLES balisé « Exemple » (90 % jamais universel), hors ligne, saisie/focus préservés ;
- **CH-74** `deb3e9dd` : réunion en trois zones avant/pendant/après (TabGroups), en-tête état/date/participants/lecture-seule, copie invitée zonée avec compte rendu affiché, aucune transition forcée, `meetings-recovered` préservé ;
- **CH-75** `dfe173c8` : synthèse « Priorités » 5 colonnes (projet/avancement/retards/blocages/jalon) + détails en repli, recherche nom/code, 6 filtres sur indicateurs retournés, compteur N/M, périmètre explicite — aucun score ni calcul nouveau, perf 30 000 non revendiquée ;
- **correctif produit pendant le rejeu e2e** : lectures de base du projet (`projects.get`/`items.list`) passées par une lecture informée — `projects.list` donne l'ensemble des copies une fois par montage ; copie connue → appel direct (le noyau la sert sous la règle de copie alors que l'aperçu des droits peut la dire « refusée », rôle limité à un type), sinon `callIfAllowed` (abstention au lieu d'un refus inscrit au changement de compte — R08, motif MC69-U-2). Deux itérations e2e l'ont imposée : `callIfAllowed` seul masquait les copies (`copie-partielle` rouge), laisser passer `partial` réinscrivait les refus Dana/Gamma (`ux-droits-sans-trace` rouge) — la forme livrée (`callOrIfAllowed` + ensemble des copies) passe les deux (`7be61371`) ;
- **spécimens réalignés** : `access`, `ux-droits-sans-trace`, `rules` (gardes de sortie confirmées + `dispatchEvent` pour les clics ouvrant l'éditeur — course retentée/fond) ; `kanban-scroll` (panneau de premier lancement écarté — géométrie du glisser) ; `tranche1` (ordre six familles) ;
- assemblage : **231/231 unit-web**, tsc web+node 0, frontières conformes ; e2e rejoués verts : tranche1, access, rules, kanban-scroll, ux-droits-sans-trace, ux-six-familles, ux-garde-sortie, ux-personnalisation + meetings 3/3 & invite 4/4 (rapport CH-74) ;
- **point ouvert produit** : le panneau de premier lancement repousse ~500 px le contenu — non bloquant mais visuellement envahissant ; compaction préconisée (repli des aperçus ou bannière) — candidat tranche D ;
- **verify complet sur l'assemblage final** (`%TEMP%\verify-final.log`) : **3344 tests unitaires/intégration réussis, 72 ignorés** (342 fichiers / 5 fichiers ignorés) ; **e2e 117 réussis / 1 échoué / 1 ignoré** — l'échec unique `extensions-applied` était une assertion de visibilité stricte (ratio 1) devenue trop juste face au cadre de défilement `.table-wrap` d'UI-12 : réalignée (défilement centré, même intention de capture, assertion inchangée — `7185f756`), repassée verte isolément 3/3. Bilan e2e corrigé : **118/118 attendu vert** ;
- limites : WCAG complète non revendiquée ; aperçus UI-08 non repliés (ci-dessus) ; e2e `ux-mon-travail-liste` restant à écrire (tranche D) ; relance du verify complet après `7185f756` non exécutée (spec concernée rejouée verte isolément).

### Tranche D (CH-76) — livrée et fusionnée, 2026-10-11

- **CH-76** `39ade659` : panneau de premier choix compacté (modèles en ligne, aperçus `<details>` repliés, « Décider plus tard » en en-tête — 189 px mesurés en e2e vs ~500, garde-fou <280 px dans la spec) ; e2e `ux-mon-travail-liste` 3/3 couvrant UI-09 (dialogue complet, recherche, filtre, compteur, navigation, captures UI-16) ; cahier UI-15 rédigé pour L (`docs/ergonomie/CAHIER_UI15_DOCUMENTS_STUDIO.md`, moment B exigé avant réalisation) ; guide utilisateur + 5 captures webp à jour ; protocole de recette `docs/coordination/recette/RECETTE_UI_LOT.md` (R01–R16 + limites L1–L9) **préparé, non exécuté** ;
- assemblage : 231/231 unit-web, tsc web 0, frontières conformes, e2e ciblés 8/8 (ux-mon-travail-liste, ux-personnalisation, kanban-scroll, ux-six-familles, copie-partielle) ;
- le lot UI est inscrit dans STATUS.md (ligne de session) ; la recette humaine R01–R16 + les limites visuelles L1–L9 restent à exécuter à la main — jamais revendiquées.

## Vague 3 — 2026-10-08 05:48Z (11 agents natifs en parallèle)

Assemblage de référence `0dfc8e88` (devin/preparation-locale, verify ~3 000 en cours). Chaque agent : worktree, branche, attributions propres. Verify complet réservé à l'agent Q et à l'assemblage par l'orchestrateur.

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

### Revue CTRL nº2 (rapport .git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-2.txt)

Verdicts : b851660d, 7eddfc80, 5a8cc062, 39b8add7, c65c8cb9, 4c189ad8, 87aa999c, 0dfc8e88 CONFORMES ; 9179b91e fond conforme mais ecart procedural.

- **Ecart leve** : 9179b91e (garde N admis `reduced.ts`) modifiait un fichier du chantier N sans annonce au journal — consigne ici, a posteriori, conformement a la recommandation CTRL. La modification : ajout de `src/backend/modules/sync/reduced.ts` a la liste des fichiers admis a faire une suppression generique (retrait par portee dans une transaction, memes protections que station.ts).
- Invariants du retrait reduit confirmes par relecture du code : transaction unique, declencheurs BEFORE DELETE leves/recreees, foreign_key_check, « origine seule » jamais remise, lien = intersection, copie seule reduite, opt-in `?reduced=1`.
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

- **MC94 — R-13** (`d2e9424f`) : ton des ecrans d'import conforme a TON.md/GLOSSAIRE.md — `plural()` partout, « element » canonique, vouvoiement ; 18+2+2 attentes de specs adaptees ; `check` vert, 7/7 e2e imports verts. **Coordination (P-6, commit `f62f8353`)** : attentes de `tests/integration/imports.test.ts` (H) et `tests/qualite/import-{utf16,mpx}.spec.ts` (Q) alignees sur les nouveaux libelles — 27/27 (imports + formats-matrix) et 6/6 qualite verts sur l'assemblage.
- **MC95 — K-L1c** (`91e01743`) : `sync.join` demande `?reduced=1`, en-tete `x-pos-reduced` (jamais corps strict), `served_scope` persiste dans `sync_state`, **reprise sans le parametre quand le point refuse la reduction** (evite une regression : compte restreint + tables sans portee du module M rendaient la jonction impossible). 97/98 cibles verts sur l'assemblage (1 ignore attendu).
- Controle des chevauchements EC-63 execute sur l'assemblage : **aucun chevauchement** ; verdict automatique operationnel sur les branches `devin/*`.
- `npm run verify` complet relance sur `f62f8353` en arriere-plan (journal `$env:TEMP\verify-f62f8353.log`).

### Revue CTRL nº3 (rapport .git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-3.txt)

- Verdicts : MC93, MC94, P-6 (`f62f8353`), MC95, suivi — **CONFORMES** avec preuves fichier:ligne ; revue devenue **complete** apres execution par l'orchestrateur des trois commandes (overlaps aucun chevauchement, verifier-guide vert, vitest cibles verts).
- Suites appliquees : nit `reduced.ts:117-118` corrige (commentaire `BEFORE DELETE` exact) ; entrees `LIVRAISONS.md` ajoutees pour MC93/94/95 et cette revue.
- **A consigner pour le lot L1 suivant** : `served_scope.accountId` peut rester perime apres une re-inscription en place sous un autre compte (`register` pose `token_account` sans toucher `served_scope`) ; latent — rien ne lit encore `served_scope`, a traiter avec le `pull` filtre.

Reste : L1 (pull filtre par compte + portee par operation au point, lecture de `served_scope` + sa peremption au changement de compte), puis L2 (dossier de conception `dossier-l2.txt` pret). Trou connu masque par la reprise `?reduced=1` : les tables `recordings*`/`recording_consents` de M n'ont pas de portee declaree — un etat reduit sur un espace qui en contient est refuse par `foreign_key_check` et retombe en etat complet ; a declarer par M si elles doivent tenir dans un etat reduit.

### Verify complet sur `f62f8353` : 6 echecs analyses, 2 attentes alignees (`3267fd6a`)

Premier `npm run verify` post-MC93/94/95 : 5 fichiers, 6 essais en echec (2922 reussis, 74 ignores). Triage reel :

- **Environnement (3)** : `access-review-m2` ×2 et `extensions-x3-securite` — `spawnSync unzip/openssl ENOENT` ; `D:\Git\usr\bin` ajoute au PATH → verts en relance isolee. Limite consignee : ces essais dependent des outils de Git for Windows dans le PATH de la session.
- **Charge (1)** : `extensions-schedule` — timeout 20 s seulement sous le run complet (294 workers) ; vert en relance isolee. Essai sensible au temps de planification, pas un defaut produit.
- **Attente perimee par EC-63 (1)** : `controle-chevauchements` attendait « fiche lue sur sa branche (modifiee…) » ; EC-63 cite desormais la reference lue (« …sur sa branche \`chantier-b\` (modifiee…) ») puisqu'un chantier peut avoir plusieurs branches `devin/*`. Reproduction manuelle : l'outil produit bien la note enrichie ; attente alignee (fichier du chantier controle, modification bornee de coordination).
- **Effet voulu de la jonction reduite (1)** : `recordings-shares` attendait la ligne `recording_shares` sur le poste C (Max, ne lit que « Beta »). Joint reduit, C n'a plus le projet principal : `recording_shares.project_id REFERENCES projects(id)` rend la ligne inapplicable ; le tirage non filtre (reste de L1) lui livre quand meme l'operation, dont le rejeu echoue en `FOREIGN KEY constraint failed` — consignee `failed` dans `sync_received`, **`last_seq` avance, la file n'est pas bloquee** (verifie dans `service.ts`). Attente alignee : pas de ligne sur C ; le partage de metadonnees a un non-lecteur disparait, ce qui est plus fort que l'ancien « metadonnees partout, contenu filtre ». A faire disparaitre proprement avec le tirage filtre par compte : l'operation ne devrait plus etre servie a un poste hors portee.
- Correction commit `3267fd6a` ; 36/36 aux deux fichiers rejoues. Verify complet relance sur `3267fd6a` avec `D:\Git\usr\bin` dans le PATH (journal `$env:TEMP\verify-3267fd6a.log`).

### Revue CTRL nº4 + verify vert (`3267fd6a`)

- `npm run verify` sur `3267fd6a` : **2930 tests reussis, 72 ignores ; 106 e2e reussis ; sortie 0**. La ligne `[api] recordingShares.publish Error: FOREIGN KEY constraint failed` dans le journal est la trace attendue de l'operation inapplicable sur le poste reduit (consignee `failed`, file non bloquee).
- Revue CTRL nº4 (rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-4.txt`) : **CONFORME AVEC RESERVE** — les deux attentes sont minimales et durcies (la ligne absente sur C affirme l'isolation R-48) ; format de note verifie a `check-overlaps.mjs:257`, FK verifiee `migrations.ts:236`, non-blocage de la file verifie `service.ts:1420-1421`. Reserve facultative : verrouiller `sync_received.outcome='failed'` sur C dans le test — a porter a M ou au lot L1 (tirage filtre rendra l'operation non servie, l'attente devra alors etre revue).
- Le « 36/36 » et le diff exact sont verifies par l'orchestrateur (execution reelle), complement des limites d'execution de l'agent CTRL.

### MC96 — tirage filtre par compte (fin du lot L1), integre `869cfd1c`

- Agent K `70b0d15b` : `pull` filtre chaque operation a la portee du compte (meme `rowVerdict` que l'etat reduit, fail-closed), memoire `sync_entity_scope` (migration `sync.0012`, station/point seul, empreinte figee ajoutee), `last` adopte par le poste sur refus total, `served_scope` perimee a la reinscription sous un autre compte (nit CTRL n3 resorbe).
- Revue orchestrateur levee (12 fichiers, perimetre K) ; 118/119 cibles verts ; **la trace FK du poste reduit a disparu** — l'operation hors portee n'est plus servie. `npm run verify` complet relance (journal `$env:TEMP\verify-869cfd1c.log`).
- Restes du journal K : realignement reduit (L2, dossier `dossier-l2.txt` pret) ; objets sans ligne ni memoire servis a tous (portee espace, convention) ; une portee qui s'ELARGIT apres coup ne ressert pas les ops deja sautees (convergence a la jonction suivante / L2 — a confirmer dans le lot L2).
- **Revue CTRL nº5** (rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-5.txt`) : **CONFORME AVEC RESERVE** — filtre fail-closed verifie (toute ligne non `delivered` retient l'op, multi-tables compris), `entityScopeServes` identique a `rowVerdict`, `pull.last` sur (point ancien non filtre impossible), `served_scope` fail-closed, migration figee, essais couvrant le cahier. Precision CTRL rectifiee ici : les tables REPLIQUEES de M ont toutes une portee declaree ; `recordings`/`recording_consents` sont des tables STATION (jamais repliquees) — la demande « M : declarer une portee » est sans objet pour la replication.
- Echec verify precedent : `recordings-shares > MC43-M-3` timeout 60 s sous 295 workers (60 970 ms) — **relance isolee : 8,9 s, 27/27 verts** ; test sensible a la charge, meme categorie qu'`extensions-schedule` ; verify complet relance.

### Verify vert sur `deb3565c` et vague 5

- `MC43-M-3` a retimé out une deuxieme fois sous charge → seuil porte a 120 s (convention du fichier pour ses essais lourds ; commit `deb3565c`, aucune assertion retiree).
- `npm run verify` sur `deb3565c` (PATH `D:\Git\usr\bin`) : **2935 tests reussis, 72 ignores ; 107 e2e reussis ; sortie 0** (journal `$env:TEMP\verify-mc96-c.log`). La trace `FOREIGN KEY` du poste reduit a disparu : le tirage filtre ne sert plus les ops hors portee.
- Arbitrages de moment B pour L2 : `docs/coordination/reponses/REP-20261008-1600-K-L2.md` (10 points tranches, d'apres les recommandations du dossier L2 ; L1 desormais complet).
- Vague 5 lancee : K `4abeefb1` (L2 sous-lots a+b : protocole 2 cote poste + refus v1 + detection du changement de portee, worktree k-afef7f9ea98c) ; Q `14f57239` (variantes L7 N1-N4 : coupure par arret du point, persistance DPAPI, perte/regain de droits, reinscription — nouvelles specs qualite, worktree q-afef7f9ea98c, branche `devin/q-l7-variantes`).

### MC97 — variantes L7 N1–N4 (Q) integrees

- Livraison `4a6c33ee` (6 fichiers, perimetre Q seul — aides `tests/qualite/` et journal inclus) : N1 coupure par arret du processus point puis redemarrage meme dossier/port ; N2 DPAPI persistant apres fermeture applicative (quit propre requis — un kill dur peut rendre le coffre illisible, comportement sain) ; N3 droits retires/rendus propages ; N4 reinscription apres perte du noeud.
- Revue orchestrateur levee ; **4/4 specs verts sur l'assemblage** (19,2 s). `verify` complet differe a la livraison K-L2 (assemblage test-only depuis `deb3565c` ; les specs qualite sont hors suite verify).
- Livraison : `LIV-20261008-1615-Q`. Restent : agent K `4abeefb1` (L2 a/b en cours) ; L7 invite/compte partiel toujours bloques par L4/L5.

### MC98 — L2 a/b (protocole 2 + detection de portee) integre

- Livraison `9b29ba23` (18 fichiers, perimetre K ; fusion `b6cb1689`) : protocole 2 exige cote poste (`assertPointV2` avant register/syncNow/join ; refus v1 lisible UNSUPPORTED, espace utilisable) ; compatibilite v1 preservee (forme 1 aux demandes sans `x-pos-protocol`) ; `served_scope:<noeud>` au point (ecrit a l'inscription depuis `snap_scope`, consomme une fois ; efface a leave) ; tirage v2 a l'intersection servie∩courante, extension par `createdIds`, `scopeChanged` idempotent ; poste : `admitPulledOp` (garde de copie, « origine seule » retenue), `noteScopeChange` (signal point fait foi, comparaison locale `null`=non decidable), `needs_realign`, historique `sync.scope_changed`/`scope_restored` ; masquage MC38 applique a la porte de sante ; etats purges a la reinscription.
- Revue orchestrateur levee (diff complet relu) ; revue CTRL nº6 en cours (`6958cab3`) ; `verify` complet en cours sur l'assemblage (`$env:TEMP\verify-mc98.log`).

### Vague 6 lancee (5 agents)

- K `c66760a1` : **L2-c** — copie preparee, transfert donnees station, echange (worktree k-afef7f9ea98c, branche K continue).
- O `27452979` : **L6 a-d** — ecran d'hebergement dit+confirme, refus Q-17, sauvegarde planifiee (tick produit, JAMAIS de tache Windows), doc (worktree s-afef7f9ea98c, `devin/o-l6-hebergement`).
- K `bb89ab65` : **L3-acces** — `projectReach` (entire/partial/guest par port `guestsOf` inatteignable avant L4), reach surfacte, permission derivee invite (worktree k-retrait, `devin/k-l3-droits`).
- Q `80fe1bda` : **rejeu qualite complet sur l'assemblage L2** (worktree q-afef7f9ea98c, branche `devin/q-verify-l2` a `75954d47`) — regression possible du changement de protocole.
- L5 `fe5fbe8f` : **proposition L5-0** (gel des contrats d'extremite de remplacement, lecture seule — reponses aux 8 questions [O] de `l5-liens.txt` §2.6).
- Arbitrages consignes : `REP-20261008-1700-K-L3.md`, `REP-20261008-1700-O-L6.md`. L2 d-g, L4, L3-copies, L5-1+ suivent a la livraison de L2-c.

### Apres integration MC98 : revue CTRL nº6, rejeu qualite Q, verify partiel

- **Revue CTRL nº6** (`6958cab3`, rapport `rapport-revue-6.txt`) : **CONFORME AVEC RESERVE** — relecture ligne a ligne des 8 points demandes, preuves fichier:ligne. **Un vrai defaut trouve** : `authority.ts` effacait `served_scope:<noeud>` inconditionnellement a `leave`, meme pour un noeud d'un autre compte (`left:false` rendu mais suivi detruit → tirage de la victime en panne). **Corrige par coordination `54d7c3e4`** : suppression conditionnee au detachement effectif + deux assertions ajoutees a `sync-move-leave.test.ts` (survie au leave etranger, effacement au detachement reel) — fichier rejoue 19/19 verts. Perimetre confirme (18 fichiers, tous de K). Reserves consignees : `sync.scope_restored` sans essai (couverture facultative) ; « refus table sans portee » du dossier a trancher au moment C de L2-c.
- **Rejeu qualite Q** (`80fe1bda`, rapport `rapports\q-verify-l2.txt`) : suite `tests/qualite` complete sur l'assemblage `75954d47` → **40 reussis / 0 echec / 1 ignore** (`demarrage-manque`, Linux-only attendu). Protocole 2 exerce : `/2` annonce, `needsRealign`, FORBIDDEN, `old-node` — aucune casse MC98.
- **Verify complet** sur `b6cb1689` : phase vitest terminee 2939/72 ignores, **1 echec** = `MC44-M-2` timeout 60 s sous la charge des 5 agents en vol (vert en isolation, meme classe que `MC43-M-3`) — seuil porte a 120 s, convention du fichier (`edf7969b`). Les e2e n'ont pas tourne (arret du script sur echec vitest) ; le prochain verify complet couvre `54d7c3e4` + `edf7969b` + les livraisons de la vague 6.

### Gel L5-0 adopte (`9b9bd803`) et sixieme agent

- Proposition de l'agent `fe5fbe8f` adoptee : `REP-20261008-1715-L5-0.md`. Decouverte structurante : les tables de copies du poste sont `stationTables`, **videes a la jonction** — inutilisables pour les extremites servies par l'etat reduit → `link_ends` en schema d'espace (option b revisee), `to_id` sans FK + controle de completude dans `reduceToScope`, copie `link-end` double voie (etat reduit + tirage v2), `id` reel, cycle tranche par le point, `ref_counters` sans objet.
- Agent `d37c46f8` lance pour **L5-1** (migration `core.00xx` `link_ends`, portee via `links.project_id`, type `LinkEnd`, resolution de l'extremite a la lecture) — worktree `q-afef7f9ea98c`, branche `devin/coord-l5-1`. `types.ts` exclu de son perimetre (le port d'extremite sera pose en L5-2 par K ; L3 y travaille deja cote access).
- En cours : `c66760a1` (L2-c), `27452979` (O-L6), `bb89ab65` (L3-acces), `d37c46f8` (L5-1).

### Vague 6 livraisons 2-3 : O-L6 (MC99) et L3-acces (MC100) integres ; L4 et L5-1 lances

- **MC99 O-L6** (`2d65f802`, fusion `10bfcb3d`) : L6 a-d — banniere+confirmation a l'ecran, refus « compte non reserve » (autre exemplaire du meme espace — interpretation bornee ecrite), sauvegarde planifiee 24 h par tick interne produit (jamais de tache systeme), doc alignee. Revue levee ; 84/86 sur l'assemblage (2 ignores Linux-only) ; typecheck 0. Note agent : `ELECTRON_RUN_AS_NODE` fait echouer le lancement e2e si presente.
- **MC100 L3-acces** (`11f13d6e`, fusion `dd36076e`) : `projectReach` pur (entier/partie/invite/rien, arbitrage a→d), permission derivee « invite » par port `guestsOf` seulement, `reach` additif dans `EffectivePermissions`, consequences enrichies. Revue levee ; 23/23 cibles sur l'assemblage ; typecheck+frontieres conformes. Limite : `'guest'` inatteignable tant que L4 n'a pas branche le port.
- **L4.1-4.3 lance** (agent `bd2bafff`, `devin/k-l4-reunions`, arbitrages `REP-20261008-1800-K-L4.md`) : meetings.0002 account_id, participant-compte, document invite deterministe + port `meetingGuests` — debloque `'guest'` de L3. Remise de copies/withdraw/fusion brouillon : apres L2-c.
- `verify` complet relance sur l'assemblage (couvre MC98+correctifs+MC99+MC100 ; journal `$env:TEMP\verify-mc100.log`).
- En cours : `c66760a1` (L2-c), `d37c46f8` (L5-1), `bd2bafff` (L4.1-4.3).

### MC101 — L5-1 : persistance `link_ends` integree (`da70ce00`)

- Livraison `517c23e2` (agent `d37c46f8`, branche `devin/coord-l5-1`, base `9b9bd803`) : 9 fichiers, +354/-24, perimetre respecte (pas de `types.ts` ni `portfolio.ts`, reserves a K/L5-4).
- Revue orchestrateur : levee — reconstruction `links_v2` style `sync.0011` (`to_id` sans FK, `UNIQUE`/index conserves), `link_ends` portee projet via le lien (D1), `toEnd` servi seulement si `items` ne detient pas la cible (D4 : vrai objet prime), `delete` repli `link_ends` pour `toProjectId` (D7), charge D8 sans nom/statut de projet ni type ni dates.
- Choix consigne par l'agent et adopte : `link_ends` **hors** `replicatedTables` — la concordance d'empreintes la comparerait entre postes detenant des extrémités differentes (fausses divergences) ; elle voyage dans l'archive et est reduite par sa portee declaree.
- Fusion : conflit trivial d'empreintes `INTEGRATED` (`hosting.0002` + `core.0010_link_ends`) resolu en gardant les deux.
- Verifications sur l'assemblage : link-ends + migrations-frozen + capture-declarations + sync-portees-coordination **76 reussis / 1 ignore** (dump d'empreintes conditionnel, normal) ; typecheck et lint:boundaries exit 0.
- Reserves reportees a L5-2 (K) : le verdict « remis avec extremite » doit livrer lien et `link_ends` ensemble (sinon `foreign_key_check` refuserait l'etat reduit) ; `DependencyEnd.nature?: 'replacement'` (D8 contrat) attend L5-4 (fichiers COORD/K).
- En cours : `c66760a1` (L2-c), `bd2bafff` (L4.1-4.3).

### MC102 — L2-c : realignement de la copie integre (`94062ce3`)

- Livraison `6e26eb18` (agent `c66760a1`, branche K, base `9b29ba23`) : 13 fichiers, +1704/-67, perimetre K respecte.
- Coeur : `realign.ts` (683 lignes) — etat reduit `GET /v1/snapshot?reduced=1` (en-tete `x-pos-reduced` **exige**, refus sinon), espace ferme, copie preparee **jamais ouverte** dans le dossier voisin, report transactionnel (journal renumere, `pending` dont tous les objets sont de portee perdue -> `local`/`out-of-scope` jamais envoyees ; receptions/copies verbatim ; conflits et divergences des projets perdus retires ; tables propres filtrees par projet ; historique propre ajoute en fin d'`events`, plage `realign` via `sync.0013`), orphelines FK retirees aux seules tables propres (rupture ailleurs = refus), audit de portee `rowVerdict` avant echange, echange par renommages meme volume avec repli, reouverture, reapplication ordonnee (`at-return` en echec, exception de la regle de saut, marque effacee a la reception reussie).
- Fusion : meme conflit trivial d'empreintes resolu (`hosting.0002`, `core.0010_link_ends`, `sync.0013` toutes gardees ; `sync.0013` a aussi son empreinte « lectures » — migration conditionnelle lisant `sqlite_master`).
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
- Reste : L4.4 (replication/capture + remise des copies — **desormais debloque** par L2-c et le port `guestsOf`), L4.5 (tables de copies + libelles coordination), L4.8 (lecture des copies) ; libelles d'historique « copie recue/retiree » = coordination (arbitrage 7).

### Revue CTRL n7 (`rapport-revue-7.txt`) : MC101 CONFORME, MC102 CONFORME AVEC RESERVE — correctifs `d5aa2f13`

- Quatre ecarts bornes trouves sur le realignement, aucune perte silencieuse demontree sur les chemins testes :
  - **D1 (moyenne)** : pas de serialisation `syncNow`/realignement (chemins fixes, `workspace.open` ferme tout autre espace) — fail-closed mais integrite par l'ordre interne seul → **integre a l'arbitrage L2-g** (`REP-20261008-1930-K-L2g.md`, point 1 : garde en memoire, refus propre d'un second cycle).
  - **D2** : `JSON.parse(r.params)` non protege dans `reapplyAfterRealign` + echec global absorbe en zeros → des `pending` non marquees seraient sautees au retour (perte silencieuse possible). **Corrige** : try/catch par operation (parse + rejeu), marque `at-return` par echec, et a l'echec global toutes les `pending` restantes sont marquees `at-return` dans la copie echangee.
  - **D3** : `stationFileOwner` LIKE sans `ESCAPE` + `LIMIT 1` sans ordre → mauvaise attribution possible. **Corrige** : nom echappe (`%`/`_`/`\`), `ESCAPE '\\'`, `ORDER BY` (le premier essai avait un `ESCAPE ''` produit par le gabarit — attrape par le rejeu des tests, corrigé).
  - **D4** : double echec de renommage laissait la copie dans `.realign-ancien` sans le dire. **Corrige** : le message nomme le dossier a remettre en place.
  - **D5 (nits)** : `at-return` effacee au rejeu reussi ; `sync.realigned.data` completee (`stationFiles`, `contentsCarried`). `__rid` inutile conserve (nit, sans effet).
- Reserves consignees pour L2-g/L5-2 : `unscoped` non refuse (borne CTRL6) ; verdict `link` exigeant les deux extremites refuse un lien pose avec `link_ends` (L5-2 doit primer `link_ends` — **bloquant pour servir des extremites**) ; parite `readableProjectsNow`/point a mesurer ; asymetrie « non prouve -> garde » assume.
- Rejeu des fichiers touches : sync-realign + realign-report + protocole-negocie **14/14 verts**, typecheck 0. Commit `d5aa2f13`.

### Controle des chevauchements : invocation locale corrigee

- Un lancement sans option a produit 4502 faux signalements : la base par defaut de l'outil est la branche COORD du registre (`claude/cool-curie-c6snmd`, ancetre de la preparation) — `rev-list base..branche` compte alors toutes les livraisons deja integrees comme « non integrees » sur chaque branche `devin/*`. **Pour la vague locale, l'invocation correcte est `node scripts/controle/check-overlaps.mjs --base devin/preparation-locale`** — verdict : aucun chevauchement (0 bloquant nouveau, 0 connu).
- Question a trancher ensuite : mettre a jour la branche COORD du registre vers `devin/preparation-locale` (fichier du registre, demande « Demandes au coordinateur ») ou documenter le `--base` dans la procedure — a reporter au proprietaire ou en EC suivant.

### MC104 — L2 d/e/f : hors-portee au journal, copies recues, documents de copie (`af5f9b19`)

- Livraison `1dc9469a` (agent `32ddfe12`, branche `devin/k-l2def`, base `6e26eb18` = L2-c) : 15 fichiers, perimetre K respecte (essais `hosting`/`point-package` alignes sur l'annonce `/2` — meme motif qu'a L2-a/b).
- **d** : garde d'envoi `sync_journal` — operation `pending` dont tous les objets designes sont hors portee servie (aucun prouvable garde) → `local`/`out-of-scope`, jamais renvoyee ; `resend` refuse `out-of-scope`, n'autorise que `old-node`/`not-registered` ; conservatrice (objet non resolu ou a portee espace/compte → envoyee, le point reste autorite) ; idempotence P31-10 preservee (operation deja appliquee au point exempte).
- **e** : `auditIntegrity` exclut desormais les plages `realign` des trous d'historique (retouche coordination d'`audit.ts`, message fourni par l'agent) ; details du realignement visibles au journal et a l'ecran (`SyncJournal.realigned`, `SyncRunResult.realigned`, compteurs + motifs).
- **f** : copies recues (`sync_content_copies` + lignes recues) filtrees a la presence de la ligne de partage dans l'etat servi reduit ; copie orpheline retiree au lieu d'etre conservee silencieusement ; **protocole 2** : `sync.0014_copy_documents` (station) + `applyCopyDocuments` — `copyDocument` remplace par `(kind,id)`, `withdraw` retire, idempotent ; le point n'emet encore rien (`copies: []` — L4.4 le servira).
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
- e2e : 105 reussis, 1 ignore, **1 echec** — `team-setup.spec.ts:396` attendait « Le point refuse de fournir son etat » pour le jeton revoque ; depuis MC98 (porte de sante lue avant la jonction), le jeton est refuse plus tot par `index.ts:374` (« Le point refuse ce jeton : verifiez son adresse et sa valeur. ») — refus lisible et plus precis, pas une regression. Attente alignee sur le nouveau message ; spec rejouee **verte** (E2E-EXIT=0). Commit `872ab03f`.
- Dette doc consignee pour S : `docs/guide/13-comptes-equipe.md:138` cite encore l'ancien message et la capture `team-setup-04` le montre — a regenerer quand le guide sera retouche.

### MC105 — L4.4/4.5 : copies de reunion servies au tirage v2, lecture des copies (`b4b130a5`)

- Livraison `b4b130a5` (agent `7360c057`, branche `devin/k-l4-45`, base `15ed58c3`, fusion directe) : 10 fichiers, +628/-55.
- **L4.4** : `replication` declaree sur le module meetings (7 tables `meeting_*`, `meeting_attachments` en `managedFiles`) ; `addAttachment` reste non captee (motif « chemin local » `sourcePath`, jamais rejouee — choix sain) ; 5x `newId()` → `newEntityId()` pour les identifiants imposes au rejeu.
- **Emission au point** (`authority.ts`) : `meetingCopies` relevee a chaque tirage v2 avec noeud attribue — port `guestsOf` (repli SQL equivalent), exclusion du compte qui lit le projet (`accountReadsProject`), `guestDocument` construit au point, empreinte hors `computedAt`, memoire durable `sync_state.meeting_copies:<noeud>` liee au compte (meme discipline que `served_scope`), retrait seulement pour remises connues, borne 1000/reponse avec non-emis non notes « servis », effacement au `leave` (garde CTRL6 etendue).
- **L4.5** : `listInvited`/`getGuestCopy` lisent `sync_copy_documents` (kind `meeting`), validation `guestMeetingDocumentSchema` a la lecture (fail-closed `INTERNAL` sur ligne corrompue/cle incoherente), bornes `from`/`to` sur la date, ordre date→id, `NOT_FOUND` propre.
- **Ecarts de perimetre ratifies par la coordination** : `core/access/catalog.ts` modifie par l'agent (REP demandait de signaler) — entrees `always` correctes et **necessaires** (les methodes du contrat L4.1 n'avaient aucune entree ; lecture seule par construction, donnees propres au poste) ; `modules/sync/service.ts` touche en commentaires seulement (fichier de L2-g en cours — risque de conflit borne accepte).
- Controle sur l'assemblage : meetings-copies 2/2 (rejeu a horloge fixe + chaine E2E poste→point→poste), meetings-guests 7/7, portees-declarees 1/1, sync-replication 4/4, access-reach, meetings unit **37/37** ; typecheck + lint:boundaries exit 0.
- Limite consignee : copies `item`/`project` toujours vides (autres lots) ; remise des fichiers geres = declaration seule (canal C5/FileRef) ; un poste qui perd son jeton garde ses documents de copie (comportement L2-f).

### Vague 8 bis — agents relances apres annulation

| Agent | Mission | Branche / worktree |
|---|---|---|
| `36d5fefb` | **L2-g** (relance de `a9a5d1a3`, annule) | `devin/k-l2g` / `k-afef7f9ea98c` |
| `7360c057` | **L4.4+4.5** (relance de `5d9e6e7c`, annule) — **livre, integre** | `devin/k-l4-45` / `s-afef7f9ea98c` |

### MC106 — L2-g : serialisation, reprise des reliquats, idempotence, concordance bornee (`f55f660b`)

- Livraison `d770b486` (agent `36d5fefb`, branche `devin/k-l2g`, base `15ed58c3`) : 9 fichiers, +926/-21, perimetre K `modules/sync/**` respecte.
- **D1 corrige** : garde en memoire `syncCycles` par dossier d'espace, partagee entre les instances du service (la session est remplacee pendant l'echange) ; second `syncNow` = `syncBusyResult` lisible, jamais de cycle concurrent ; meme refus au gestionnaire quand la session est absente (fenetre d'echange).
- **Reprise** : scan au demarrage (`createSyncHandlers`) des reliquats `.<nom>.preparation-pos`/`.realign-ancien` sur les espaces connus + parents + dossier par defaut ; `onSessionOpen` pour un espace present ; `recoverRealignResidues` : espace present → reliquats retires ; espace absent + copie mise de cote → **remise en place** ; preparation marquee complete (`realign_prepared` pose en dernier du report, apres les fichiers) → promue (pending → `at-return`) ; incomplète → retiree. `realignDirsInProgress` empeche la reprise pendant un echange en cours.
- **Idempotence** : second `syncNow` apres realignement sans nouveau `scopeChanged` ; marque `at-return` effacee sur le chemin « deja present » (exception P31-10) ; point qui avance pendant l'echange non masque (`last_seq` n'occulte pas le signal suivant).
- **Concordance bornee** : `replicatedFingerprintsInScope` (meme verdict `rowVerdict` que l'etat reduit) — la concordance plein-tableau ne joue qu'a l'inscription (`last_seq === null`) ; pas de fausse divergence post-realignement.
- **Mesure** : bilan `en 0,3 s (etat recu 34,7 Ko, copie preparee 1,1 Mo)` — consignee dans le message du cycle et le journal.
- Controle sur l'assemblage : sync-realign 15/15, realign-reprise 8/8, concordance-portee 5/5, protocole 5/5, meetings-copies 2/2 — **39/39** ; typecheck + lint:boundaries exit 0. Agent : suite complete 3002/0 echec, e2e 105/1 (l'echec = l'attente `team-setup` deja corrigee par `872ab03f` — non reprise, fichier d'un autre chantier).
- Conflit de fusion : `K-collaboration.md` (deux entrees datees au meme endroit) resolu en gardant les deux ; `service.ts` fusionne sans conflit (regions disjointes MC105/L2-g).

### Vague 9 — L5-2 livré et intégré (MC107)

| Agent | Mission | Branche / worktree |
|---|---|---|
| `2b349777` | **L5-2** : extrémités de remplacement servies avec leur lien — bloquant CTRL n7 **levé** | `devin/k-l5-2` / `k-afef7f9ea98c` |

- Arbitrage : `REP-20261008-2130-K-L5-2.md` (gel `REP-20261008-1715` applique, capacite annoncee au tirage precisee).

### MC107 — L5-2 : « remis avec extrémité » (`a6eef74b`)

- Livraison `c6c77da7` (agent `2b349777`, base `06750a34`, fusion directe) : 14 fichiers, +922/-38, perimetre K respecte (`types.ts` additif `LinkEndPorts` autorise par le REP, consigne).
- **Verdict** : `rowVerdict` inchange ; `linkServedWithEnd` (decision au point : premiere extremite en vue, cible resolvable hors vue) + `linkEndStatus` (`with-end`/`incomplete` dans la copie servie) ; `reduceToScope` pose les `link_ends` par ecriture directe (charge D8 du point), orphelines enlevees, **completude D1 controlee avant `foreign_key_check`** — un lien garde sans cible ni extremite refuse l'etat. Meme regle a l'audit du realignement.
- **Tirage v2** : capacite `link-end` annoncee par en-tete `x-pos-caps` (additif, point ancien = jamais servi, limite T1 assumee) ; `linkEndCopies` apres les copies de reunion dans la meme borne 1000 ; memoire `link_ends_served:<noeud>` liee au compte, semee par `snap_scope`/realignement, effacee au `leave`.
- **Poste** : `link-end` route vers `sync_state.pending_link_ends` (jamais `sync_copy_documents` — contrainte `sync.0014` gelee) ; pose directe non captee a la fin du tirage (cles FK tenues : projet du lien + objet source) ; `withdraw` purge la file et retire `links` (CASCADE emporte l'extremite).
- Attentes durcies : `sync-etat-reduit`/`sync-join-reduit` — le lien Alpha→Beta est desormais remis **avec** extremite (T1 depasse).
- Controle assemblage : **115/116** (1 ignore attendu — link-ends-remise 4/4, etat-reduit, join-reduit, realign 15/15, reprise, concordance, portees, meetings-copies, empreintes) ; typecheck + lint:boundaries exit 0.
- Limite consignee : la memoire marque « servi » a l'emission — un document perdu en vol n'est pas re-servi seul (le realignement recouvre, meme discipline que `meeting_copies`).

### Revue CTRL nº8 (MC103–MC107) — conforme avec réserves, corrections `2e9a7c8a`

- Rapport : `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-8.txt`. Verdicts : MC105, MC107 **conformes** ; MC103, MC104 conformes avec réserve moyenne ; MC106 réserve mineure. Relecture ligne à ligne, méthode identique aux nº6/7.
- **MC103-1 (moyen) — corrigé** : la permission dérivée « invité » accordait toute lecture dont la cible résolvait à la réunion — `meetings.get` (identifiants de comptes, `itemId` + titres réels des objets liés, `absolutePath` des pièces jointes), `meetings.preparation` (dossier de tout le projet), `meetings.checkProposal` (titres voisins). Correction : liste positive `GUEST_READ_METHODS` dans `access/reach.ts` — seules les lectures rendant **l'objet lui-même** (`items.get`, `items.availableTransitions`, `history.list`, `documents.*` de la production/pièce jointe, `shell.openPath`) restent dérivables ; la surface invité de la réunion est la copie reçue (`listInvited`/`getGuestCopy`, capacités `always`). Essais durcis : unit `access-reach` + intégration `meetings-guests` (meetings.* désormais FORBIDDEN pour l'invité).
- **MC104-1 (moyen) — corrigé** : le report verbatim de `sync_state` faisait traverser `pending_link_ends` au réalignement (extrémité périmée capable d'écraser une ligne plus fraîche / recréer un lien retiré). Correction : `pending_link_ends` et `realign_prepared` exclus du report — l'état servi fait foi pour `link_ends`, une extrémité encore justifiée est re-servie au prochain tirage.
- **MC106-1 (mineur) — corrigé** : `preparedCopyComplete` consommait la marque `realign_prepared` **avant** le renommage de promotion — un échec persistant du renommage aurait ensuite retiré une copie complète promouvable. Correction : lecture seule de la marque, puis `markPromotedCopy` (pending→`at-return` + consommation) **après** le renommage ; `onSessionOpen` garde le filet déjà en place. Régression ajoutée : renommage bloqué (base ouverte) → marque gardée, copie intacte, promotion reprise au déverrouillage.
- Contrôle : unit `access-reach` 8/8, `access-reach` intégration 2/2, `meetings-guests` 7/7, `sync-realign` 17/17 (2 essais ajoutés), meetings-copies/link-ends-remise/sync-etat-reduit 8/8 ; typecheck + lint:boundaries exit 0.
- Décision d'arbitrage consignée (F1) : surface invité = l'objet lui-même + copies reçues ; un `meetings.get` masqué reste un travail possible (décision produit).
- Guide : `docs/guide/13-comptes-equipe.md` aligné sur le nouveau refus de jeton ; capture `team-setup-04` **à régénérer** (humain).

### Contre-revue CTRL des corrections (`79c6456b`)

- Agent `6e8b7a4f` (lecture seule) sur `2e9a7c8a` : **F2 CONFORME** (clause bornée, aucun autre chemin, mémoire `link_ends_served` réécrite au report — ré-émission justifiée au prochain tirage), **F3 CONFORME** (marque lue seule, consommée après renommage dans la copie promue, filet `onSessionOpen` intact, aucune fenêtre de `pending` non marqués).
- **F1 ÉCART mineur résiduel** : trois méthodes de la liste dépassaient encore la surface invité — `history.list` (événements : `actor_id`/`accountId`, titres réels des objets liés, noms+empreintes des pièces), `documents.divergences` (résout les objets courants du projet), `shell.openPath` (`files/recordings/<réunion>/…` résout la réunion → audio sans passer par `recordings.*`/accords R-31). **Resserré `79c6456b`** : les trois retirées de `GUEST_READ_METHODS` ; la remise des pièces aux invités n'étant pas construite, aucune perte côté poste invité.
- Attentes complémentaires corrigées : `sync-pull-filtre` (le lien Alpha→Beta est désormais remis avec extrémité `link_ends` — L5-2, T1 dépassée) ; borne `always` 44→46 dans `access.test.ts` (les deux capacités `always` de MC105).
- Verify complet relancé sur l'assemblage corrigé avec les outils Git for Windows au PATH (openssl/unzip — absents de la session, cause des 3 échecs `ENOENT` du run précédent) ; journal `verify-final.log`.

### Verify complet final sur l'assemblage corrigé (`79c6456b`) — VERT

- Journaux : `.git/devin-local/verify-final.log` + `e2e-final.log` (lancés avec les outils Git for Windows au PATH et `ELECTRON_RUN_AS_NODE` retiré — les deux causes environnementales des échecs du run précédent).
- `check` : typecheck + lint:boundaries + lint:overlaps + vitest — **3 012 réussis, 72 ignorés, 0 échec** (426 s).
- `test:e2e` : **106 réussis, 1 ignoré (attendu), 0 échec** (6,5 min) — `team-setup` verte avec l'attente corrigée.
- Couvre MC98 → MC107, correctifs `d5aa2f13`/`872ab03f`/`edf7969b`, corrections CTRL nº8 `2e9a7c8a` + resserrement `79c6456b`.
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
| `e2e54474` | L3.3 + L5-5 : rejeu recu « le point fait foi » (portee transmise) + non-masquage des extremites | `devin/k-l33-l55` / `k-retrait` |
| `ff1bfb23` | L3.4 ecrans : reach par projet affiche, « partie/invite : lecture seule », invitations listees | `devin/u-l3-4` / `u-l34` (worktree neuf, npm ci requis) |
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

- Reception par projet affichee avant synchronisation : badge « Partie en lecture seule » / « Invite : lecture seule » / « Non recu par ce poste » sur les cartes (`ProjectsPage`, donnee `access.myPermissions.reach` — methode `always`, aucun refus inscrit) ; libelle `guest` corrige dans `PermissionsTable` ; bloc « Reunions ou ce compte est invite » dans `MineTab` via `meetings.listInvited` (copies recues du compte courant).
- Aucun contrat ni backend touche ; aucun nom masque affiche (consequences en nombres seulement conservees).
- Fusion : conflit de fin de journal K resolu (entrees L3.3+L5-5 puis L3.4 gardees, ordre chronologique).
- Controle assemblage : e2e `access-consequences-reach` **2/2** (dont remise reelle d'une copie a un second poste via un vrai point sync v2) ; typecheck + lint:boundaries exit 0.
- Limites consignees : le bloc invitations n'apparait que pour le compte courant ; `GuestMeetingSummary` n'a pas d'etat « non lu ».

### MC110 — L4.6 integre (`4186f1b0`, agent `fc43e6bd`, worktree s-afef7f9ea98c)

- Fusion du brouillon de compte rendu a trois points **par section** (`src/core/meetings/merge.ts`, node-diff3, pure/deterministe) ; base = texte memorise a `baseRev` (Map session, 8 rev./reunion, evincee → CONFLICT) ; recouvrement ou structure changee → CONFLICT + rechargement ; sections non chevauchantes fusionnent.
- Rejeu deterministe (MA48-9) : `mergedSections` + `rev`/`baseRev` re-ancres ecrits dans les params valides avant capture — le rejeu pose, jamais de re-fusion ; divergeant → CONFLICT puis realignement C4.
- Comportement modifie assume : ecriture a revision depassee SANS modification = no-op (plus de CONFLICT) ; ecriture depassee avec modifs non recouvertes = fusion (avant : CONFLICT sec).
- Fusion : conflit de fin de journal resolu (entree L4.6 apres L3.4). Revue du diff levee (perimetre tenu ; seule la region saveMinutesDraft dans service.ts).
- Controle assemblage : **41/41** (meetings-merge unit 11 + integration 8, meetings, guests, copies, capture-declarations) ; typecheck + lint:boundaries exit 0. Agent : suite complete 3026 verts (3 echecs `ENOENT` environnementaux rejoues verts avec le PATH Git).
- Limite : memoire des bases en session — reouverture du poste entre l'edition et l'enregistrement → CONFLICT + rechargement (jamais d'ecrasement).
- **Relance dans la vague** : agent `c44bca6d` — **L5-4** historique/portefeuille et extremites (`devin/k-l5-4` / `u-l34`) ; dependance L5-3 levee par arbitrage : resolution des extremites en lecture directe de `link_ends`, raccordement du port de copies reporte a l'integration (`REP-20261009-1030-K-L54`). L4.8 deja couvert par MC105 (`meetingsR48Params` fondu dans `meetingsParams`).

### MC111 — L5-3 integre (`d98b837b`, agent `b2ff772b`, worktree k-afef7f9ea98c)

- Port `stationCopies` additif (`types.ts`, autorise) fourni par `modules/sync/copies.ts` : documents `item`/`project` de `sync_copy_documents` relus et valides par les schemas du protocole 2 + accord cle/document — ligne corrompue = `INTERNAL` (fail-closed), jamais d'absence silencieuse.
- Noyau : `projects.get/list`, `items.get/list` replient sur la copie quand le reel est absent (le reel prime toujours) ; `items.availableTransitions` = `[]` sur copie ; `links.list`/`history.list` inchanges (L5-1/2 couvrent `toEnd`).
- **Lecture seule verrouillee** : garde `write()` dans `handlers.ts` — toute ecriture visant une copie = `FORBIDDEN` « copie recue, en lecture seule » (items, projects, phases, baselines, links, proposals).
- Fusion : conflit de fin de journal resolu ; `types.ts` auto-fusionne (ajouts disjoints).
- Controle assemblage : **53/53** (copies-lecture 20/20, link-ends, remise, realign 17/17, etat-reduit, pull-filtre, meetings-copies, capture-declarations) ; typecheck + lint:boundaries exit 0.
- Signale : `sync_ops` en file visant une ligne devenue copie → `FORBIDDEN` au rejeu (coherent, a observer aux realignements) ; lectures hors contrat du lot (`projects.columnValues`, `phases.overview`…) gardent `NOT_FOUND` — le port suffit pour L5-4 (`portfolio`/`history` le consommeront).

### MC112 — S captures + EC-61 (`4fa04c64`, agent `8bc9d59d`, worktree ctrl-afef7f9ea98c)

- **10 captures regenerees** dont `team-setup-04` (sous Windows la jonction inscrit le poste : la capture montre « Point de synchronisation » / « poste inscrit » — legende et paragraphe du guide reecrits en consequence) ; methode probante : deux passages e2e identiques + distance pixel croisee avec la variance de passage — les fichiers conserves le sont **avec preuve**.
- **EC-61** : deja ecrite au chapitre 2 (encadre « Contenu complet » : export JSON et sauvegarde contiennent toutes les donnees de l'espace, y compris celles des autres comptes) — verifiee, conservee.
- e2e complet par l'agent : 106/1 ignore ; `verifier-guide.mjs` vert (114 images citees) ; Chrome du poste employe pour la conversion WebP (Chromium Playwright non telecharge — meme code canvas que `reduire-captures.mjs`, consigne).
- Reste : revue visuelle humaine des 10 images.

### MC113 — L5-4 integre (`87905a54`, agent `c44bca6d`, worktree u-l34)

- **Contrat additif** : `DependencyEnd.nature` (`'real' | 'replacement' | 'masked'` ; absent = `real`).
- **Portefeuille** : `replacementEnd(LinkEnd)` borne a la charge D8 (reference, titre, etat, categorie, « supprime » — jamais projet, type ni dates) ; `buildEdges` construit l'arete sur `Link.toEnd` quand `to` est absent (le reel prime, D4) ; libelle .vsdx = charge + « hors de la copie detenue » ; `maskEnd` pose `nature: 'masked'`, `isMaskedEnd` admet marque + triplet neutre.
- **Historique** : `withEnd` joint `data.toEnd` a la lecture (ajout seul preserve) ; `describeEvent` du portefeuille resout les deux extremites (reel puis charge marquee) ; renderer : `EndCell` sans bouton (`data-replacement-end`), `linkEventDetail` pour propres + entrants (EC-14).
- **Complement de coordination** : carte « Dernieres modifications » du cockpit — `history-text.ts` decrit desormais un evenement lien avec `data.toEnd` marquee (le fichier appartient a la coordination, le lot l'avait signale hors portee).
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

### CTRL nº9 — traitement des écarts (revue `f7dcf14d`, rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-9.txt`)

- Verdicts : MC108, MC109, MC110, MC113, MC114 conformes ; **MC111** deux écarts majeurs.
- **Corrigés en coordination (`fa8255a4`)** :
  - **M110-1** (mineur) : journal `meetings.minutes_edited` déterministe — au rejeu nominal, données de fusion relues des paramètres ré-ancrés (`service.ts`) ; assertion de concordance ajoutée à `meetings-merge.test.ts`.
  - **M109-1** (mineur) : `meetings.listInvited`/`getGuestCopy` n'attribuent les copies qu'au compte titulaire du jeton (`sync_state.token_account`) ; régression ajoutée à `meetings-copies.test.ts`. 17/17 + typecheck/frontières 0.
- **M114-2 — décision** : borne transport 128 Mio conservée (canal `/v1/contents` générique, pas spécifique aux pièces jointes) ; la borne métier 100 Mio des pièces jointes reste au module — pas de changement.
- **Confiés au lot L5-3b** (arbitrage `REP-20261009-1330-K-L5-3B`, agent `652fea06`, branche `devin/k-l5-3b`) :
  - **M111-1** : émetteur au point des copies partielles `item`/`project` (protocole et récepteur prêts, production absente — compte à portée `partial` hors de `readableProjects`).
  - **M111-2** : garde d'accès résolvant la cible dans les copies (`sync_copy_documents`) — lectures seules, réel toujours prioritaire.
  - **M114-1** : balayage des contenus gérés orphelins de pièces jointes.

### MC116 — L5-3b intégré (`88bb7c8f`, agent `652fea06`, fusion `e4249d98`) — écarts majeurs CTRL nº9 levés

- **M111-1 — émetteur au point** (`authority.ts` `partialCopies`, ~l.1158) : documents `project`/`item` servis au tirage v2 (après réunions et extrémités, même borne de 1000) pour les projets `accountReach === 'partial'` du compte du jeton ; décision par objet via `access.accountReadsItem` (règle `items.get` évaluée sur les valeurs, mêmes règles que l'API). Projet sans objet lisible jamais émis (existence/nom non révélés) ; projet lu entier jamais copié (le réel prime — promotion → `withdraw`). Mémoire `sync_state.partial_copies:<nœud>` liée au compte, empreintes, non émis non notés servis, effacée au `leave`.
- **M111-2 — accès lecture des copies** (`access/reach.ts` `copyReadGranted` + `COPY_READ_METHODS`, `service.ts` `check`/`filterResult`) : permission dérivée, liste positive de lectures seules ; jamais une cible résolue (le réel prime), jamais une écriture (`FORBIDDEN` « copie reçue, en lecture seule » gardé) ; port `stationCopies` seul chemin, fail-closed.
- **M114-1 — balayage des contenus gérés** : `sweepCandidates` étendu (lignes `managedFiles` + couples du magasin soumis par l'appelant) ; `sweepContents` marque les orphelins à un passage et les retire au suivant (délai de grâce : le dépôt précède la déclaration) ; marques réécrites, jamais de marque morte ; un contenu référencé n'est jamais retiré.
- Contrôle assemblage : **31/31** (copies-partielles 2/2, acces-copies 6/6, point-balayage 1/1, copies-lecture, meetings-copies) + typecheck/frontières/diff-check 0. Agent : 265 vitest verts sur 26 fichiers.
- Limites : point en boucle locale ; la copie partielle ne transporte pas les fichiers joints ; `history.list`/`links.list` ne rendent d'une copie que ce que les tables portent ; pas d'écran (chantier U).

### MC117 — L4.7b intégré (`1166106b` + `20c1fb0c`, fusion `5aac9c15`) ; régression M109-1 levée (`441e6761`) ; verify final vert

- Arbitrage `REP-20261009-1920-K-L4-7B` (examen de coordination après MC116) : trois gels définitifs de la synchronisation des pièces jointes, **reproduits avant correction** (`.git/devin-parallel/l47b-repro-avant.log`) — D1 pièce ajoutée puis retirée avant l'envoi (tirage des lecteurs figé), D2 orphelin balayé au point (lecteur en retard figé ; ouvert par le balayage M114-1 de MC116), D3 contenu perdu des deux côtés (file d'envoi figée).
- Correctif : dépôt couvrant les références des opérations en attente ; verdict « introuvable » (`filesMissing`) pour `404 unknown_content`/`410` sans contenu local ; `blocksSend` limité à l'attente passagère ; `ensureForOp` ne retient plus sur une absence définitive ; bilan qui le dit. Revue : déduplication inopérante (`!seen.add`) corrigée avec essai.
- Régression : `fa8255a4` (M109-1) masquait les invitations tant qu'aucun compte n'était choisi (e2e `access-consequences-reach.spec.ts:198` rouge au verify post-MC116) → filtre limité au choix d'un **autre** compte de l'espace ; essai ajouté ; spec 2/2.
- Verify post-MC116 : passage 1 = échec d'environnement (`openssl`/`unzip` hors PATH) ; passage 2 = 1 e2e rouge (régression ci-dessus). **Verify final `5aac9c15`** (`verify-mc117.log`/`.exit`) : sortie 0, **3 097 vitest réussis / 72 ignorés / 0 échec ; 108 e2e réussis / 1 ignoré / 0 échec**.

### MC118-MC121 — Vague « défauts et limites » lancée (mission du 2026-10-09, soir)

- **MC118 — K v2** (branche `devin/k-v2`, worktree `k-retrait`, arbitrages `REP-20261009-2100-K-BALAYAGE-DUREE`, `REP-20261009-2100-K-TRANSPORT-FLUX`, `REP-20261009-2230-K-COPIES-PJ-HISTORIQUE`) : balayage des contenus en durée réelle ; transport des fichiers gérés en flux ; capacité `partial-v2` (état des éléments en copie) ; `GET /v1/history` filtré par compte ; `sync.fetchContent` / `sync.fetchCopyAttachment`. Reste non commité du lot durée sauvegardé : `.git/devin-local/k-retrait-reste.patch`.
- **MC119 — U vue partielle** (branche `devin/u-vue-partielle`, worktree `u-l34`, arbitrage `REP-20261009-2200-K-U-VUE-PARTIELLE`) : écran d'un projet tenu en copie (marqueur `copy` ajouté par la coordination, `34eedc40`).
- **MC120 — C pièce jointe indisponible** (branche `devin/c-pj-ui`, worktree `s-afef7f9ea98c`, arbitrage `REP-20261009-2130-C-PJ-INDISPONIBLE`) : disponibilité du fichier à l'écran + récupération (réelles et invitées).
- **MC121 — G validations** (branche `devin/g-validations`, worktree `q-afef7f9ea98c`) : contrôle automatique des 10 captures du guide ; recette deux PC ; recette Windows automatisée au possible.
- Audits en parallèle (lecture seule) : les 126 clauses ouvertes extraites de `STATUS.md` (`.git/devin-local/audit-status-clauses.md`) ; marqueurs TODO/FIXME du dépôt.
- **MC121 (G) — intégré** (`a29f6918`, revue bornée : 4 fichiers nouveaux, docs+script seulement) : `check-captures.mjs` rejoué sur l'assemblage — **10/10 PASS** (WebP 900×552, citées, sans doublon) ; `CAPTURES_A_RELIRE.md` (10 points précis de relecture) ; `VERIFICATION_DEUX_PC.md` (13 étapes, HTTPS+épinglage obligatoire — le point refuse tout HTTP hors boucle ; constat produit noté : l'invitation à une réunion n'a pas d'écran dédié, contournement console) ; `VERIFICATION_WINDOWS_CHECKLIST.md` (automatisable vs humain).
- **MC119 (U) — intégré** (`504fa294`, fusion `e587b64f`, moment C : HORS_ATTRIBUTION levés par attribution de mission dans la fiche U + transfert `ProjectHistory.tsx` de R vers U tracé) : bandeau « Copie partielle — lecture seule », onglets réduits aux lectures utiles, aucune écriture rendue, champs neutres, « aucun élément visible dans votre périmètre », historique local distingué + « Récupérer auprès du point » (défensif : `sync.remoteHistory` peut manquer → « non disponible »). Essais : 16 unit-web nouveaux + e2e réel deux postes + point (`copie-partielle.spec.ts` 1/1). Correctif de coordination : `copies-lecture.test.ts` attendait l'objet strict sans le marqueur `copy` (cassé par `34eedc40`) — attendu ajouté.
- **MC122 (coordination) — lancé** (branche `devin/coord-exports-ec51`, worktree `ctrl-afef7f9ea98c`) : migration des 5 exports restants vers l'aide R-41 (`backup.exportData`, `backup.auditExportCsv`, `imports.exportReport`, `packs.export`, archive d'extension) — clause ouverte EC-51 de l'audit STATUS.
- Audit STATUS (2 agents) : A = 40 résolus/14 ouverts ; B = 38 résolus/3 remplacés/21 ouverts/9 humains. Synthèse exploitée : trou de confidentialité `snapshot()` sans `reduced` (correction après MC118), EC-51 → MC122, partage R-35 sans écran (vrai chantier restant), UC-42 à récrire.

- **Adaptations de coordination post-MC119 (`4b5be44b`)** : � Mon travail � agr�ge les �l�ments des copies en totaux d''allure globale ? note `role="status"` : les nombres ne couvrent que le p�rim�tre du compte (`MyWorkPage.tsx`, essai `ux-mon-travail-copie.test.ts` 2/2). Commentaires p�rim�s retir�s : `sync-etat-reduit.test.ts` (r�alignement L2 � � faire � ? livr� `realign.ts`) et `contracts/api/sync.ts` `needsRealign` (idem). `recordingShares.ts:26` v�rifi� : invariant conditionnel exact, non p�rim�.

- **MC120 (C) � int�gr�** (`70a0fb9d`, fusion `859f5bb7`, doublon fixture lev� `6e57b5bf`) : `Attachment.file` relev� par `lstatSync` � chaque lecture (lien jamais suivi ? `inaccessible`, taille ? ? `modified`, ENOENT ? `missing`), jamais stock� ni synchronis� ; `meetings.restoreAttachmentFile` repose le contenu du magasin (`files.materialize`, jamais d''�crasement, non capt�e, `sync.fetchContent` tent�e une fois par `invoke` d�fensif) ; Tenue : badge + message exact par ligne, � Ouvrir � jamais actif sans fichier, � R�tablir � si `restorable`, � R�essayer �, `sync.status` paresseux ; copies invit�es : section � R�unions o� je suis invit� � + `GuestCopyPanel` (m�tadonn�es seules, � R�cup�rer � via `sync.fetchCopyAttachment` d�fensif, aucun chemin local). CH-50 r�solu. Contr�le : typecheck + 64 essais cibl�s verts. En attente de K : `sync.fetchContent`/`fetchCopyAttachment` non branch�s (consommation d�fensive d�j� en place).

- **MC122 (COORD) � int�gr�** (`6b090bab`, fusion au-dessus de `daaca14`) : les cinq derniers exports passent par l''aide commune R-41 (`prepareExportTarget` + `writeExportFile`/`copyExportFile`) � `backup.exportData`, `backup.auditExportCsv`, `imports.exportReport`, `packs.export`, `extensions.create` (archive construite et valid�e dans le temp priv� puis publi�e en flux). `overwrite?` confirm� par `shell.chooseSaveTarget` ; omis/faux ? `CONFLICT`, jamais de remplacement implicite ; `replaced` rendu et trac� dans l''historique ; jamais d''export dans l''espace ouvert ; �crans migr�s (bo�te de remplacement maison retir�e de `LibraryPage`). Contr�le COORD : 0 bloquant ; typecheck + 96 essais cibl�s verts. Clause EC-51 de l''audit STATUS : **r�solue**.

- **MC118a (K) — intégré** (fusion `80944fcd`, commits `af6975a8` balayage + `26d65ba5` transport/magasin v2 + `99d7e56a` registre + fiches `e0dffabe`/`84a9263a`) : délai de grâce en durée réelle (marques horodatées v2 dans `sync_state.sweep_orphans`, 168 h par défaut, `POS_SYNC_SWEEP_GRACE_HOURS` 1–8760, horloge reculée ramenée à maintenant, ancien format migré, passage horaire `unref()`) ; transport en flux (`boundedFetch` : `bodyStream`/`bodyLength`/`sink`, `duplex: half`, boucle locale via `https.request`, PUT du point en temporaire haché — 413/400, temporaires retirés à l'échec) ; magasin du point v2 : octets en fichiers par empreinte dans `contenus-du-point` hors de l'espace et des sauvegardes, dédupliqués entre projets, migration v1 reprenable. Mémoire mesurée : ~10–68 Mio à 99 Mio contre ~400 Mio avant. Contrôle overlap : 0 bloquant (CH-51 reliquat `k-limites` documenté). **Reste MC118b en vol** : partial-v2, `fetchContent`, `fetchCopyAttachment`, `/v1/history` filtré (agent `48bca143` sur `devin/k-v2`).
- **Correctif coordination post-MC118a (`5179b491`)** : trou de confidentialité de l'état initial — `snapshot()` servait l'archive complète à tout jeton sans `?reduced=1`, y compris à un compte restreint (audit marqueurs + audit B). Désormais la réduction est déduite de la portée réelle du compte (`readableProjectsOf` = tous les projets lus entièrement → état complet, sinon réduit — le drapeau ne lève jamais une réduction). Essais : `sync-etat-reduit.test.ts` réécrit (Lou sans paramètre → réduit ; Camille → complet), `sync-join-reduit.test.ts` : les deux scénarios « ancien point » rejoués en administrateur (la simulation par retrait du paramètre ne reproduit plus un vieux point pour un compte restreint — désormais réduit par conception). Typecheck + 6/6 essais verts. Note UC-42 de STATUS mise à jour.
- **MC118b intégré (`e5185ee4` + `dd7cd790`, fusion ort sans conflit)** : prise en charge par la coordination après l'inactivité de l'agent `48bca143` (son patch résiduel non commité, retrouvé dans le worktree après le commit, a été consolidé — garde du titulaire `requireTokenHolder`, segments de cache `safeCacheSegment`, dont deux défauts réels corrigés : traversée possible par identifiant et purge comparée à un segment tronqué). Contenu : `partial-v2` (clé `state` des éléments en copie gâtée par capacité `x-pos-caps`, forme L5-3 conservée sinon, `itemFromCopy` la rend) ; `GET /v1/history` au point filtré par compte (`AccessService.filterHistory` factorisé) + `sync.remoteHistory` (`{source:'point',fetchedAt,events}` ou `{source:'unavailable'}` — point ancien 404, injoignable, corps non-JSON ; jamais persisté) ; `sync.fetchContent` (GET /v1/contents en flux, taille+empreinte vérifiées, `present`/`fetched`) ; `sync.fetchCopyAttachment` (pièce **listée** d'une copie de réunion détenue → cache `files/.copies/meeting-<id>/<pièce>-<nom>`, FORBIDDEN pour non-titulaire M109-1b, noms hostiles assainis, purge au retrait/remplacement/renommage, hors ligne sert le cache, `{absolutePath}`). Essais : `tests/integration/copies-v2.test.ts` (4 essais) + `copies-partielles`/`copies-lecture` alignés (caps du nœud simulé, marqueur `copy`). Porte sur l'assemblage : typecheck vert, 119/119 essais du périmètre (11 fichiers, 1 ignoré). UC-42 STATUS et LIVRAISONS à jour.
- **Régression e2e trouvée par le verify et corrigée (`f27250af`)** : l'onglet « Propositions » d'un projet réel n'apparaissait plus depuis MC119 (`e587b64f`) — la requête conditionnée par `detail.data` n'avait pour dépendance que `detail.data?.project.copy`, indéfini pour un projet réel : jamais relancée après l'arrivée du détail, onglet absent sur tout projet réel (e2e `proposals.spec.ts` rouge, reproductible). Dépendance sur `detail.data` ; spec de nouveau verte (1,4 s). Revue du motif dans la livraison : seul ce site était défectueux.
- **Verify de fin de vague** : vitest complet = **3166 réussis / 72 ignorés / 1 échec de mesure** (322 fichiers verts, 5 ignorés) : `sync-flux-memoire` a dépassé sa borne `arrayBuffers` (97,5 Mio &gt; 64 Mio) **sous charge parallèle seulement** — 3/3 verts en isolation (réception 53,2 Mio sur ~99 Mio, mesure nominale). Échec de mesure intermittent documenté, pas une régression produit. ; e2e = 110 réussis / 1 ignoré / 0 échec (`proposals.spec.ts` corrigé par `f27250af`).
- **Écran d'invitation à une réunion (COORD, CH-53)** — constat MC121 levé : `meetings.addParticipant(accountId)` existait sans écran (contournement console dans la recette deux-PC). `Participants` extrait de `SessionPanel` en composant partagé rendu en « Préparation » **et** « Tenue » ; en espace d'équipe : sélecteur des comptes actifs non encore invités (`access.accounts`, droit lu par `callIfAllowed`), invitation d'un compte (badge « Membre », copie invitée à la prochaine synchronisation L4.4+/L4.5), « Retirer l'invitation » (`updateParticipant accountId:null`) ; hors équipe ou sans droit : nom libre seul, aucun sélecteur. Recette `VERIFICATION_DEUX_PC.md` : parcours écran remplace le contournement console. Branche `devin/coord-invite-reunion` (`7d31b2b`), fusion `feed562b`. Contrôle des chevauchements : CH-53 (écrans réunions à U) couvre l'adaptation ; CH-54 absorbe le conflit de fusion à blanc attendu du reliquat `k-limites` — **verdict « aucun chevauchement trouvé »**. Porte sur l'assemblage : typecheck vert, e2e `meetings-invite` 2/2 + réunions 4/4 (6/6 en 29 s), unit/intégration réunions 22/22. Reste : validation humaine deux PC réels du parcours d'invitation.
- **Écrans du partage de transcriptions (R-35, COORD, CH-55)** — dernier reste fonctionnel majeur de la vague : la responsabilité `UC42.partage-enregistrements-module` de M incluait les écrans, jamais livrés avant sa clôture (R-32) ; aucun appel `recordingShares.` dans `src/renderer` sur aucune branche (vérifié). Contrat (16 méthodes) et gestionnaires de M inchangés. Nouveau `RecordingShares.tsx` : `ShareBlock` dans la fiche de l'enregistrement (aperçu — refus explicites par cause, publication avec conservation portée : durée + justification, échéance depuis le partage, jamais automatique tant que le gestionnaire la refuse ; demande d'autorisation ; arrêts/suppressions) ; `SharesSection` sur la page Enregistrements (autorisation du responsable par portées avec dates d'effet `authorizationSinces`, demandes avec décision, partages du projet, copies reçues et lecture du texte) ; hors équipe : mention, aucune commande. Branche `devin/coord-partage-transcriptions` (`6ffe62a4`), fusion `1d1f9df4`. Contrôle chevauchements : CH-55 couvre la zone de M — verdict « aucun chevauchement trouvé ». Porte sur l'assemblage : typecheck vert, e2e `recordings-shares` 2/2 + régressions enregistrements 3/3 (5/5 en 24 s), unit-web partages 8/8, périmètre unit/intégration 123/123 (dont la preuve deux postes du partage). Limite : transcription réelle impossible en e2e (coffre absent, même limite documentée que `recordings.spec.ts`) — la publication et la réception restent prouvées par l'intégration. Reste : recette deux PC réels de la remise de copie.
- **Verify e2e complet post-intégrations (invitation + R-35)** — 113 réussis / 1 ignoré / 1 échec d'environnement : `team-setup.spec.ts` « passer en équipe… rejoindre » a échoué sur `spawnSync sh ENOENT` (session sans `D:\Git\usr\bin` au PATH — exigence documentée) ; rejoué vert en 9,9 s avec l'environnement correct. Bilan réel : **114 essais exécutés verts / 1 ignoré / 0 échec produit**. Typecheck : 0 erreur. Contrôle chevauchements : « aucun chevauchement trouvé ».

### Chantiers restants CH-L / CH-P / CH-T / CH-V (branche `devin/coord-limites-partage2`, 2026-10-10)

- **CH-L — limites connues (`b025e4a5`)** : pagination `remoteHistory` au-delà de 500 (curseur `before`/`nextBefore`, écran), quota du dossier `files/.copies` (borne + éviction LRU) ; MC11-N-3 re-vérifié (trace des accords propres au poste inerte pour un autre nœud). CH-56 résolu.
- **CH-P — partage des enregistrements** : `retention.automatic` (`cdcd4608`, CH-P3 : réglage responsable répliqué, `retire` produit en file à l''échéance, `retireNow`) ; `recordingShares.publishProposals` (`a9032d82`, CH-P1 / EC-54 : extraction équipe = brouillons propres au poste, publication captée une transaction, identifiants imposés au rejeu) ; sorte `audio` (`3015511f`, CH-P2 : enveloppe v2 sans base64, borne 96 Mio, intégrité SHA-256 à l''origine, `copyFile` matérialise la copie reçue, écran complet). CH-57 résolu. Verify complet : 3 191 vitest / 114 e2e / 0 échec.
- **CH-T — moteur de transcription local (`14d224ce`, CH-58 résolu)** : descripteur `transcription-local` / protocole `local-sherpa` (auth none, « ce poste — aucune donnée envoyée ») ; worker isolé `src/backend/stt-worker.ts` par `child_process.fork` (aucun réseau, JSON ligne à ligne, erreurs lisibles) ; sherpa-onnx-node 1.13.8 + sherpa-onnx-win-x64 embarqués ; Whisper small int8 + VAD Silero dans `build/engine` via `scripts/fetch-local-stt.mjs` (sha256 épinglés) ; empaqueté `resources/engine/` (extraResources) ; auto-test exigé avant activation ; WAV décodé confiné `.local-stt` toujours effacé ; jeton de transcription à usage unique. Correctifs du worker : lecture WAV en JavaScript (tampons externes refusés sous Electron), `Vad.front(false)`. Tests : unit 6/6, intégration 16/16 (stub, pannes, concurrence, timeout), e2e `local-stt.spec` sous Electron réel. Vérifié depuis les ressources empaquetées (`Project OS.exe` en `ELECTRON_RUN_AS_NODE`) : auto-test OK, `0.wav` transcrit conforme à `trans.txt`, WAV 8 kHz refusé lisiblement.
- **Harnais** : cloisonnement du temporaire par worker vitest (`tests/setup-tmpdir.ts` — `sync-flux` mesurait les reliquats `pos-managed-*` dans le temporaire système partagé ; un temporaire en vol d''un autre worker l''avait fait échouer une fois ; rejoué vert isolément avant le cloisonnement).
- **CH-V — protocole de validation humaine (CH-59 résolu)** : `VERIFICATION_DEUX_PC.md` porté à **18 étapes** (moteur local hors ligne depuis l''installateur, partages transcription/audio, conservation portée et arrêts, propositions publiées) ; grille PASS/FAIL et pièces à recueillir ; **jamais exécutée entre deux machines** — prête, non validée.
- **Vérification d''ensemble** : typecheck 0 ; vitest **3 207 réussis / 72 ignorés / 0 échec** ; e2e **115 réussis / 1 ignoré** ; `dist:win` construit + inspection conforme (aucun fichier d''essai, racine asar limitée) ; lint:overlaps « aucun chevauchement trouvé ».
- **CH-L3 clôture consignée** : `extensions-station.test.ts` rejoué vert **12/12** sur l''assemblage `14d224ce` ; ligne UC-38 de STATUS close (MC11-N-3 retiré des restes). Branches non intégrées examinées : `origin/claude/recette-windows` (historique séparé de rapports de recette nocturne, sans base commune) et `origin/devin/1791574159-campagne-complementaire-linux` (manifeste de campagne Linux sur base ancienne `fdf2c1a4`) — aucune ne touche la zone du lot ; aucune fusion automatique.
- **Reste, humain uniquement** : mesure R-34 en français sur poste représentatif (~8 Go, sans GPU ; conditionne le choix du modèle, réversible) ; exécution de la recette deux-PC (18 étapes) ; micro réel, fournisseurs réels, parcours enchaîné, signature installateur (EC-18), décisions EC-51/EC-23/EC-12.
- **Point d'intégration** : la fusion de `devin/coord-limites-partage2` dans `devin/preparation-locale` posée en `- [!]` puis **autorisée par le propriétaire le 2026-10-10** (« s'il y a aucune perte tu peux fusionner ») — fusion réalisée avec contrôle de perte (3 conflits documentaires équivalents, aucune ligne perdue).
- **2026-10-10 (session)** : fusion de `devin/coord-limites-partage2` autorisée par le propriétaire et réalisée sans perte (`617e888b` — 3 conflits documentaires équivalents résolus). Revue des écarts : **EC-51 résolu** (aide `export-target.ts` + les cinq derniers exports migrés à MC122 ; fenêtre brute absente de tout export ; essais unitaires, intégration par export et e2e existants) ; **EC-63 résolu** (`devin/ctrl-checkoverlaps-devin` fusionnée) ; **EC-52 : réserve MC11-O-1 levée** (relance de O `3d1d87f6` : état initial dans les réglages du poste, ancien emplacement jamais relu ni sauvegardé). **EC-23 : choix de copie déjà implémenté** — recommandation d'adoption remise au propriétaire. Chantiers ouverts : CH-60 (EC-58), CH-61 (EC-59), CH-62 (EC-60), CH-63 (EC-61), CH-64 (EC-49), CH-65 (EC-19), CH-66 (EC-12 validé par le propriétaire). Question EC-61 posée (export sans données des autres comptes ?).

- **2026-10-10 (session, suite)** : chantiers EC-12/EC-19/EC-58/EC-60 confiés à quatre agents en parallèle (worktrees `project-os-wt/ec-12`, `ec-19`, `ec-58`, `ec-60`, branches `devin/ec-*` depuis `13aacb37`). Livrés en direct sur `devin/preparation-locale` (`31e39847`) : **CH-61 (EC-59)** — essai « libellé selon le genre » ajouté au CSV du journal et vert 3/3 (`journalActionText` résout le genre avant le libellé générique ; preuve de bout en bout via `backup.auditExportCsv` sur des entrées `recording_share*` réelles) ; **CH-63 (EC-61)** — limite écrite partout : carte « Sauvegarder » de l'écran Sauvegarde et guide 14 (sauvegarde, export JSON et CSV contiennent les données de tous les comptes ; l'avertissement existait déjà sur la carte « Exporter » et au guide 02 — question de l'export filtré posée au propriétaire) ; **CH-64 (EC-49)** — vérification : la limite « parties binaires comptées dans le budget de nœuds » est déjà écrite dans `docs/formats/MATRICE.md` ; restes M2R6-L-5/L-7 levés → EC-49 closable. Registre : CH-61/CH-63/CH-64 → résolu.

- **2026-10-10 (session, suite 2 — agent du lot EC-60, worktree `project-os-wt/ec-60`)** : **CH-62 (EC-60) livré**, commit `c1f2a388` sur `devin/ec-60-chemins` (6 fichiers, zone seule) — création refusée nettoyée de bout en bout (`createIn` : racine rendue par `mkdirSync` récursif retirée, ou artefacts seuls dans un dossier préexistant — MC66-CO-4) ; code libuv `UNKNOWN` admis dans `systemCode` → expliqué, jamais `INTERNAL` (MC66-CO-5) ; restauration : longueur constatée en tête quand le refus (`ENOENT`/`ENAMETOOLONG`/`SQLITE_CANTOPEN`/`IOERR`) porte le dossier choisi via `err.path` — l'`ENOENT` de l'archive n'est plus imputé au dossier (MC80-CO-5) ; sauvegarde préalable : verbe neutre « n'a pas pu être menée » + longueur dite avant la cause pour une cause de chemin (MC79-B-2, MC80-CO-5) ; essais : fichier dédié de nettoyage borné (2/2), UNKNOWN, `SQLITE_READONLY`→`INTERNAL` (MC79-B-4), branches Windows `ENOENT` (MC80-CO-1), intitulés neutres (MC80-CO-3), message du défaut exigé (MC80-CO-4). Preuves : `tsc -p tsconfig.node.json` 0 ; vitest zone 65/68 (3 sauts Windows attendus) ; fichiers adjacents 21/21 ; `check-boundaries` conforme. **Reste : intégration (moment C, revue indépendante + fusion non automatique) ; revérification W2 Windows humaine** ; `docs/RECETTE_WINDOWS_AGENT.md:128` cite l'ancien libellé de la sauvegarde préalable — attendu à ajuster à la recette.
- **Relance 5/5 — moment A appliqué avant CH-60** : `check-overlaps --chantier COORD --base devin/preparation-locale --branche COORD=devin/ec-58-bornes --branche COORD=devin/ec-60-chemins` → **aucun chevauchement nouveau sur les zones** ; 4 `REGISTRE_ETAT` (« actif » hors vocabulaire des écarts connus) corrigés dans le registre (CH-60/65/66 → `accepté`, CH-62 → `corrigé sur branche`) ; à examiner consignés : `FICHIER_ATTRIBUE_AILLEURS·CH-60` (`imports/**` entre COORD `TECH.capture-operations` et R), `FICHIER_PARTAGE·CH-62` (`archive.ts` cité par UC03 A et COORD), `SYMBOLE_DOUBLE_ASSEMBLAGE` (homonymies préexistantes). Revue indépendante non exécutée (agent de lot unique) — à rejouer au moment C.
- **Branches non intégrées examinées (P-8)** : `devin/ec-58-bornes` à sa base `13aacb37` + **travail non commité en cours de l'agent CH-60** (écritures observées 22:31-22:33 : bornes `readSheet`/`parseCsv`/`parseMpx`, `countSheetRows`/`sheetRowsBefore`, `approximateColumnIssues`, essais en rédaction) ; `devin/ec-19-perf` actif (`indicators.ts` modifié 22:35, agent CH-65) ; `devin/ec-12-exemples` en avance (`94f5acfd`, agent CH-66) ; `devin/ec-60-chemins` = ma livraison `c1f2a388`. La vague parallèle de quatre agents (entrée précédente) couvre tous les lots restants de la file : **FILE_ATTENTE annoté « confié, ne pas réattribuer » sur CH-60/65/66** — la file séquentielle proposerait sinon un lot déjà pris en charge. Un `git checkout` par mégarde de ma part sur le registre d'ec-58 a été absorbé par l'écriture suivante de l'agent (état rétabli constaté).
### CH-66 (EC-12) livré — `devin/ec-12-exemples`, commit `63ee636a` (2026-10-10)

- **Contenu** : `docs/ergonomie/ECHELLES.md` créé (proposition documentaire neutre : probabilité et impact à 4 niveaux, criticité = probabilité × impact de 1 à 16 avec lectures « Possible × Fort = 6 », seuil d'alerte 90 % tel qu'implémenté — avertissement quand engagé/réalisé ≥ 90 % du prévu —, cycle d'achat Demandée → Commandée → Réceptionnée → Payée, cycle documentaire, « rien n'est une règle de votre organisation »). Descriptions des champs des trois configurations d'exemple enrichies d'exemples neutres entre guillemets (`risks/recommended.ts` : type + 8 champs ; `finance/recommended.ts` : enveloppe, type, catégorie, 3 montants, reste à engager, charge ; `documents/recommended.ts` : type + 3 champs). Aucun libellé ni aucune règle métier codée ; `module-blocks.ts` inchangé ; pas de nouvelle version de méthode fournie.
- **Vérifications** : `tsc -p tsconfig.web.json` et `tsc -p tsconfig.node.json` : 0 erreur ; `vitest run` sur 17 fichiers de la zone (studio-2, risks, finance, documents, dashboard, view-columns, studio-simulation/pack-editing/form-layout, forms, builtin-frozen, packs, workflow-models, meetings, project-form ; unit-web studio-garde-sortie, module-panels) : **234/234 réussis**. Aucun gel de test sur les descriptions (les gels portent des libellés inchangés).
- **Limites** : ECHELLES.md non relié depuis un écran (lot UI futur) ; la description du type d'objet ne s'affiche que dans le visualiseur de méthode du Studio, jamais à l'exécution ; `FieldInput.tsx:26` pose un `aria-describedby` vers un id inexistant (préexistant, à signaler au responsable UI).

- **2026-10-10 (session, suite 3 — clôture de coordination après la vague EC)** : trois livraisons de la vague relues et **fusionnées par la coordination avec revue** — CH-60 `f8af5208` → fusion `40acf1bb` (EC-58 : bornes de lecture de tableaux ; revue « zone respectée », tsc 0, unitaires 121 + intégration 178 verts, attaque CSV > 5 M de valeurs refusée en ~1,8 s, MPX 50 Mio en ~0,4 s) ; **CH-62 `c1f2a388` → fusion `3ea18725`** (EC-60, chemins longs — la livraison de cet agent ; revue « zone respectée », 65/68 essais de la zone verts) ; CH-66 `63ee636a` → fusion `ebb47453` (EC-12). FILE_ATTENTE : CH-60/62/66 cochés avec les fusions ; CH-65 (EC-19) reste `- [ ]` **confié — agent toujours en écriture** (non commité dans `project-os-wt/ec-19` : `service.ts`, `indicators.ts`, `workload.ts`, `portfolio-bench.test.ts`, branche à `13aacb37`) : ne pas réattribuer.
- **Registre réparé (défaut préexistant)** : les états des chantiers **C** et **G** de la table des chantiers étaient vides depuis `13aacb37` (fusion « revue des écarts ») — `actif` à `9bf59081`, restaurés à `actif` (C : MC120 rouverte ; G : mission suivante annoncée) ; `check-overlaps` rejoué : **0 bloquant, verdict « aucun chevauchement trouvé »**. Artefact de collage `devin/ec-12-exemples` retiré en fin de ce fichier et de `FILE_ATTENTE.md`.

## SEC-01 corrections � int�gration CH-78/79/81/82/83 (`8170c89d`)

- **CH-78** `devin/sec-main` `f1608de5` ? fusion `a17bf96a` : `PROJECT_OS_DEV_URL`/origines/vars ignor�s en empaquet�, confiance d'origine exacte (file: confin� � l'app, dev = origine exacte), garde-fous fen�tre principale (redirect/frame-navigate/download/device-perms/dragdrop/safeDialogs/WebRTC), `showItemInFolder` confin� (espace + aper�us), borne IPC ~448 Mio, `copySecret` =4 Kio, drapeaux affaiblissants relev�s, devTools off en prod, preload extensions sous userData 0700. Tests : `main-trust`+`main-shell` 15 unitaires, `securite-ipc.spec.ts` 3 e2e � **avant : module absent/�checs ; apr�s : verts**.
- **CH-79** `devin/sec-procs` `a2732692` ? fusion `5c8f1133` : `appIsPackaged()` (`versions.electron`+`!defaultApp`, m�me source qu'`app.isPackaged`) ; `POS_STT_*`/`POS_POINT_ENTRY`/`PROJECT_OS_CONVERTER` ignor�s en empaquet� ; repli cwd interdit en prod ; env worker en liste blanche + `execArgv:[]` ; `settings.json` 0600 ; manifeste via `writeFileAtomic`+fsync ; espace 0700 (POSIX). `packaged-env` 12/12, `workspace-droits` 2/2 ; r�gressions 51+31+23 verts.
- **CH-81** `devin/sec-formats` `a9124977` ? fusion `c8cb10c5` : `partXml` (budget �l�ments/profondeur) sur parties compagnons XLSX ; `BACKUP_MAX_ENTRIES=200000` ; bornes r�siduelles contrats API (`jsonDocumentSchema`, fieldValues, shell, sync, imports, extensions). TDD : avant 15 �checs/6 verts ? apr�s 30/30 ; suite compl�te 3358/2 (les 2 = flaky extensions-schedule + borne 5?10 Mio r�align�e, rev�rifi� 58/58).
- **CH-82** `devin/sec-point` `f5e58862` ? fusion `9f4012d0` : `accountOfToken` try/catch?500 + filets processus ; n�uds plafond 16/compte ; snapshot en flux + borne 1 Gio ; timeouts explicites ; POSIX 0700/0600 ; port valid� ; `delete opts.token` ; `quoteIdent` sur les SELECT dynamiques d'autorit� (D-1 zone sync-server). 19 essais nouveaux ; 324 verts rejou�s.
- **CH-83** `devin/sec-divers` `4ff8aae0` ? fusion `8170c89d` : `providers.setKey`/`connectors.setSecret` `min(4)` (mailSetSecret d�j� � 4 c�t� service � motif d�di� pr�serv�) ; jetons hosting oubli�s apr�s 60 s (minuterie injectable + e2e Electron r�el). �cart justifi� : `mailSetSecret` garde `min(1)` contrat (plancher service �prouv�). Reste signal� : `PromoteWizard.tsx` retient aussi un jeton affich� � m�me classe que C-6, hors zone CH-83.

**Assemblage** : tsc node+web 0 ; vitest cibl� 75/76 (1 skip POSIX) ; build OK ; e2e `securite-ipc` 3/3 + `hosting` 1/1 + `documents-pdf` 1/1 + `extensions-host` fail-closed attendu sous Windows.

## SEC-01 � CH-84 int�gr� (`sec-pipeline` ? fusion)

- `7a3e8c34` : garde extraResources dans `check-package.mjs` � pr�sence exig�e (mod�les whisper-small, vad, stt-worker, sherpa-onnx sous Windows), absences refus�es (`dl/`, archives brutes, m�dias d'essai), borne 1 Gio ; 3 cas factices ex�cut�s (refus sans sherpa / avec dl/ / acceptation compl�te), 15/15 tests unitaires.
- `e05d093e` : Electron **44.7.0** �pingl� exact (�tait `^44.4.5`), lockfile resynchronis� (`sherpa` `^1.13.8`?`1.13.8`), `DEPENDENCIES.md` revue consign�e. `npx electron --version` = v44.7.0 sur le poste.
- Limite : garde v�rifi�e sur arborescences factices � � exercer sur le `win-unpacked` r�el du prochain `dist:win`.

## SEC-01 � CH-86 int�gr� (`sec-ia` `81fa33e4` ? fusion `dbeaf5b7`)

- SEC-G-1 corrig� : accord `network.hosts` en vigueur (h�tes non vides) ? `applyByPolicy` renvoie `pending: confirmation_required` avec note au journal ; relu en base � chaque appel (couvre accord donn�/retir� en cours d'ex�cution, versions install�es avant la r�gle, insertions directes).
- Constat `apply_network` d�sormais **bloquant** � l'inspection (�tait avertissement) : `data.apply` + `network.hosts` = installation refus�e ; `checkGrant` refuse aussi `data.apply` si la version d�clare le r�seau.
- Textes r�align�s (permissions, sensitive, CodePanel, AppliedWrites : les �critures affich�es ont eu lieu � en dehors de la p�riode d'acc�s �).
- Validation humaine consign�e : `proposals.accept` enregistre le compte qui autorise � aucune d�cision simul�e.
- Preuves : 195/195 tests extensions (15 fichiers), 51/51 cibl�s relus ici, e2e 5/5 apr�s r�alignement des 2 specs obsol�tes (`extensions-apply` = refus d'installation, `extensions-applied` = extension locale).
- Limite : commentaire de contrat `ExtensionAppliedWrites.networkOrigins` (s�mantique ancienne) laiss� au responsable N � signal� au registre.

### CH-80 (SEC-01) livré — `devin/sec-db`, commit `98bfbede` (2026-10-11)

- **Contenu** : les neuf constats confiés à SEC-DB corrigés — **D-1** `quoteIdent()` partagé sur tout identifiant interpolé (sync/service, realign, reduced, concordance, scopes, station, contents ; authority ; backup export/anonymize/archive ; meetings/access) + validation `via` à l’emploi ; **D-2** `backup/schema.ts` : catalogue d’objets de schéma **dérivé des migrations** (rejeu en mémoire de l’ensemble déclaré appliqué), restauration/inspection refusent objet inattendu, corps modifié sous nom attendu ou objet attendu absent ; `audit.integrity()` vérifie le SQL exact des déclencheurs du journal ; **D-3** `BACKUP_MAX_TOTAL_BYTES` (256 Gio, borne de produit écrite) refuse le total déclaré avant extraction, espace disque illisible = choix explicite consigné ; **D-6** `util/ancestry.ts` extrait du magasin (frontière respectée) + `requireConfinedPath()` : `writeFileAtomic`/`copyFileAtomic`/`createAppendWriter`/`publishWithoutReplace` refusent lien/jonction à la racine, dans les ancêtres et à la cible ; **D-10** transactions imbriquées en `SAVEPOINT` unique (release / rollback-to), `session.tx` tronque les notifications de la savepoint annulée ; **E-4** copie audio de partage via `writeFileAtomic` confinée sous `files/` ; **C-5** `internalErrorData()` : `INTERNAL` rend générique + `systemCode` seul, jamais message natif ni chemin ; **B-17** `sync.journal` filtré par compte choisi (`sync_ops` par `account_id`, `sync_received` par `account_name` — limitation de schéma écrite), lignes opérationnelles conservées ; **B-18** `session.actor`/`historyActor` tiennent le compte de service (`call-context`), `journalCallEnd` n’écrase plus le compte inscrit par la transaction.
- **Essais** : 10 fichiers de régression nouveaux (34 cas : sqlite-savepoints, sync-identifiants-sql, files-ancetres, dispatcher-erreurs, backup-taille-max, sec-d2-objets-schema, sec-d10-transactions, sec-e4-copie-partage, sec-b17-journal-compte, sec-b18-attribution-service) ; 3 existants adaptés (sync-retrait-declencheurs, sync-review-m3, collaboration-l7-preuve — contrat B-17). Corrections en cours de route : migration figée `recordings.0003` rétablie (garde `migrations-frozen`), fixture ZIP du test D-3 corrigée.
- **Vérifications** : `tsc` 0 erreur ; `lint:boundaries` conforme ; `lint:overlaps` « aucun chevauchement trouvé » ; `vitest run` complet : **3 386 réussis / 3 échecs initiaux tous corrigés et revérifiés / 72 ignorés** (sauts plateforme). e2e non joués dans ce worktree.
- **Limites** : `sync_received` ne porte pas d’`account_id` — deux comptes de même nom partageraient leurs lignes (schéma) ; sous Windows la marche d’ascendance POSIX est éteinte (relevé `lstat` refuse les jonctions, contrôle de propriété absent — limite écrite du chantier K reprise) ; archives saines antérieures aux migrations actuelles : le catalogue suit l’ensemble `applied` de l’archive, pas la version du logiciel.
- **Reste** : intégration par la coordination (moment C, revue indépendante + fusion non automatique) ; ligne CH-80 cochée dans FILE_ATTENTE.

## SEC-01 � verify complet sur l'assemblage post-CH-80/86 (log `.git/devin-local/verify-post-sec01.log`)

- Unitaires+int�gration : **362 fichiers / 3470 r�ussis**, 73 ignor�s (plateforme), 0 �chec.
- e2e : **122 r�ussis / 2 �chou�s / 1 ignor�** au premier passage ; les deux �checs diagnostiqu�s et r�solus :
  - `team-setup` : **vraie r�gression produit** � `useRef`/`useEffect` plac�s apr�s le retour anticip� de `PromoteWizard` (introduit par `3f9fda0c`) ? React #310, �cran � Mise en place de l'�quipe � enti�rement en panne. Corrig� en d�pla�ant `closeIssued`+hooks avant le retour (`ef245a6b`) ; rejou� vert.
  - `studio` : toast d'erreur **persistant par conception** recouvrant le bouton � Nouvelle version � ; spec r�align�e � fermeture explicite apr�s assertion (rejou� vert 3/3).
- Bilan corrig� : **e2e 124/124** (122 + 2 r�par�s) + 1 ignor�.
### CH-85 (SEC-01) livré — `devin/sec-enc`, commit `50c0ba23` (2026-11-10)

- **Contenu** : chiffrement **obligatoire** des données qui quittent l'espace — enveloppe **POSENC v1** (`src/backend/modules/backup/crypto.ts` + `docs/formats/POSENC.md`) : première ligne JSON en clair (format, `v`, `kind`, paramètres scrypt `N/r/p` + sel, AES-256-GCM `chunkBytes` + préfixe de nonce, `keyId` optionnel, documentation tierce), corps en blocs `[longueur][chiffré+étiquette GCM]` authentifiés séparément (AAD = en-tête + index + dernier bloc), lecture **positionnelle** sans tout déchiffrer, erreurs normalisées `VALIDATION` uniques pour mot de passe faux / troncature / corruption ; bornes anti-hostiles (en-tête ≤ 64 Kio, `N ≤ 2^20`, mémoire KDF ≤ 512 Mio, sel 16–64, bloc ≤ 64 Mio) vérifiées avant toute dérivation. `.posbackup` manuelles, export JSON (`backup.exportData`), export CSV (`backup.auditExportCsv`) et sauvegardes automatiques avant migration **toujours chiffrés au fil de l'écriture** (`PosencSink` — jamais de ZIP en clair sur disque, même temporaire) ; la relecture de contrôle déchiffre l'enveloppe écrite. Lecteur ZIP en flux (`stream-zip.ts`, 256 Kio, ZIP64, descripteurs de données) sur `ZipSource` — fichier ou contenu POSENC ; restauration/inspection des archives héritées en clair inchangées. Sauvegardes automatiques : clé d'espace de 32 octets tirée au sort, gardée dans le coffre du poste sous `backup/auto-<id>` (`BeforeMigrateInput.secrets`, vue scopée), `keyId` seul dans l'en-tête ; `listAutomatic` liste chiffrées et héritées, « clé absente » rend `encrypted: true, valid: false`. Extension `.posbackup` **réservée au chiffré** : `backup.create` sans mot de passe vers `*.posbackup` refusé (`VALIDATION`) ; les instantanés internes (état servi par un point, archive initiale `etat-initial-*.zip` dans les réglages) restent en clair sous `.zip` — transport interne hors périmètre, restaurable sans clé. Interface : mot de passe + confirmation à la création et aux exports, invite à l'inspection/restauration, état « chiffrée (POSENC v1) » affiché, mention « aucune récupération possible ».
- **Essais** : `tests/unit/backup-posenc.test.ts` (25 cas : aller-retour, mot de passe faux, troncature, corruption, en-tête falsifiée, bornes KDF, `keyId`, hérité en clair) ; intégration migrée (backup, backup-interruptions avec arrêt brutal SIGKILL pendant écriture chiffrée, audit, providers, connectors, hosting, sec-d2, access-review-m2 déchiffre avant scan `unzip`) ; e2e resilience/team-setup (mot de passe), opening-progress (sauvegarde automatique chiffrée de 30 000 fichiers), tous réalignés.
- **Corrections en cours de route** : `PromoteWizard` — crochets React avant le retour anticipé (erreur #310) ; formulaire CSV renommé (`aria-label` distinct — ambiguïté Playwright) ; descripteurs d'archives fermés partout (`point-admin/archive.ts`, lecteurs `StreamZipReader` dans hosting/sync-flux — EPERM Windows au remplacement) ; `tests/helpers/backend.ts` inchangé : chaque application garde son coffre propre (« autre poste, autre coffre » — R1-M-1/R2-M-2 restaurés).
- **Vérifications** (environnement `D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré) : `tsc` 0 erreur ; `lint:boundaries` conforme ; `lint:overlaps` « aucun chevauchement » ; `vitest run` complet : **3 495 réussis / 0 échec / 73 ignorés** (sauts plateforme, 363 fichiers) ; e2e joués : **11/11 verts** (opening-progress 1,2 min, resilience, team-setup, hosting, migration, sync, copie-partielle, access-consequences-reach ×2).
- **Limites** : poste sans coffre chiffré (Linux sans trousseau — `safeStorage` `basic_text`/absent) : la sauvegarde automatique reste produite **en clair** sous `files/backup/auto/` (repli documenté — l'archive ne quitte pas l'espace ; ouverture jamais bloquée) ; exports JSON/CSV matérialisent le document en mémoire (comme avant, +1 tampon chiffré — le flux borné vaut pour les archives) ; un `.posbackup` hérité en clair forgé à la main reste accepté (compatibilité, contrôles du format hérité inchangés).
- **Reste** : intégration par la coordination (moment C, revue indépendante + fusion non automatique) ; décision à acter : le repli « clair » des sauvegardes automatiques sans coffre est-il acceptable ou faut-il échouer fermé (bloquerait l'ouverture des espaces à migrer sur ces postes) ? → **résolu par CH-87** : le repli en clair n'existe plus que sous acceptation explicite et tracée du risque ; sinon échec explicite.

### CH-87 (SEC-01) livré — `devin/sec-vault`, worktree `sec-vault` (2026-11-11)

- **Décision propriétaire appliquée** : « un coffre chiffré pour chaque système d'exploitation » — trousseau du système (`safeStorage`, `secrets.json`, repli `basic_text` toujours refusé) quand elle existe ; sinon — **ou par choix** — un **coffre applicatif** `.posvault` (enveloppe POSENC `kind: 'vault'` ajoutée, scrypt + AES-256-GCM par blocs authentifiés, contenu JSON `{version:1,secrets}` borné 4 Mio/5000 clés, écriture atomique 0o600, mot de passe en mémoire seul, erreur normalisée sans oracle, jamais lu comme vide ni réécrit) ; l'utilisateur peut **déclarer/incorporer un coffre existant** (fichier `.posvault` choisi, chemin dans `vault.json` 0o600) et **changer de coffre en session** (`DelegatingSecretStore` injecté en racine : les vues scoppées des modules suivent le coffre actif sans recâblage). Sans solution : **acceptation explicite du risque** « sans coffre chiffré » — secrets gardés non chiffrés (`secrets.plaintext.json` 0o600) et sauvegardes automatiques en clair, tracée dans les réglages du poste (`vault.json`) **et** le journal de l'espace (`security.vault.risk_accepted`/`risk_revoked` ; sans espace ouvert, inscrite au premier espace ouvert ensuite), **révocable** avec migration des secrets en clair vers le coffre ou suppression.
- **Repli en clair des sauvegardes automatiques conditionné** (`BeforeMigrateInput.vault` : `usable`/`locked`/`riskAccepted` calculé par `VaultManager.state()` au moment de l'appel) : chiffré par clé d'espace quand un coffre chiffré est prêt ; `vaultRequired` (VALIDATION) sans coffre ni acceptation — aucune écriture en clair silencieuse ; erreur dédiée `details.vaultLocked` quand le coffre applicatif est verrouillé — **jamais** le repli ; archive en clair produite seulement sous acceptation et **journalisée** (`security.vault.cleartext_backup` à l'ouverture).
- **API** : `vault.status/create/declare/unlock/lock/forget/acceptRisk/revokeRisk` — méthodes du poste (jamais captées ni rejouées, `STATION_METHOD_PATTERNS` ; `password`/`path` exclus par les règles communes), aucune valeur de secret ne traverse ; catalogue d'accès + libellés de journal centralisés.
- **Interface** : section « Coffre des secrets » + action d'accueil + `VaultGate` (bannière persistante des états verrouillé/absent/risque accepté, panneau complet : créer à l'emplacement choisi, déclarer, déverrouiller, verrouiller, retirer la déclaration, accepter/retirer le risque) ; **déverrouillage paresseux** — toute erreur `details.vaultLocked` ouvre l'invite mot de passe puis l'appel est rejoué (`api/client.ts`) ; message `ProviderDialog` réaligné ; aiguillage de développement `PROJECT_OS_NO_KEYRING=1` (jamais en empaqueté) pour éprouver un poste sans trousseau.
- **Essais** : `tests/unit/appvault.test.ts` (9), `tests/unit/vault-manager.test.ts` (12), `tests/integration/vault.test.ts` (8 : API réelle, journal, gating sauvegarde verrouillé/requis/accepté), `tests/unit-web/vault-deverrouillage.test.ts` (5 : rejeu paresseux, jamais sur `vault.*`, refus remonté).
- **Vérifications** (environnement `D:\Git\usr\bin` dans PATH, `ELECTRON_RUN_AS_NODE` retiré) : `tsc` node+web 0 erreur ; `lint:boundaries` conforme ; `lint:overlaps` aucun chevauchement ; vitest ciblé 33+8+5+80 verts (regressions : check-boundaries, contrats SEC-D-7, capture, secrets-context, api-guard, backup 80/80 dont 2 ignorés plateforme) ; `vitest run` complet : **3 531 réussis / 0 échec / 73 ignorés** (sauts plateforme, 372 fichiers) ; `scripts/build.mjs` OK (`dist/`, 26 paquets) ; **suite e2e complète : 125 réussis / 1 ignoré / 0 échec — `LASTEXITCODE=0`** (stderr redirigé : seul bruit Rolldown `[PLUGIN_TIMINGS]`, le code 1 des passages `2>&1` était le NativeCommandError PowerShell, pas un échec produit) dont `tests/e2e/vault.spec.ts` (poste sans trousseau via `PROJECT_OS_NO_KEYRING=1` : risque accepté tracé → coffre créé → verrouillé/déverrouillé, relance vérifiée).
- **Corrections en cours de route** : borne du catalogue « always » relevée 49 → 57 (`tests/unit/access.test.ts`, motif CH-87 consigné : les huit `vault.*` sont des réglages du poste, jamais les données de l'espace) ; ambiguïté de localisateur e2e — le bouton de sortie du panneau renommé « Fermer le panneau » (le × de la modale porte déjà `aria-label="Fermer"`).
- **Limites** : `secrets.json` existant n'est pas migré automatiquement vers un coffre applicatif (le trousseau OS reste prioritaire quand utilisable ; bascule possible par « retirer la déclaration » côté coffre applicatif — les secrets OS restent dans le fichier d'origine, coexistence assumée par `activeStore()`) ; `docs/securite/REGISTRE_CONSTATS.md` : ligne SEC-C à ajouter par la coordination si un constat est rattaché.
- **Reste** : revue indépendante + fusion par la coordination ; ligne CH-87 de FILE_ATTENTE cochée.

### CH-87 (SEC-01) intégré — coffre applicatif + acceptation de risque tracée (fusion en avance directe)

- **Moment C** : branche `devin/sec-vault` en avance sur `devin/preparation-locale` → fusion sans conflit de contenu ; typecheck 0 ; tests coffre sur l'arbre fusionné : **66/66** (vault unit+intégration+posenc+access).
- **Preuve de branche** (arbre identique au fusionné) : 3 531 réussis / 0 échec / 73 ignorés ; e2e **125/125 + 1 ignoré** dont `vault.spec.ts` (poste sans trousseau simulé via `PROJECT_OS_NO_KEYRING=1` : risque accepté tracé → coffre créé → verrouillage/déverrouillage → relance).
- **Paquet distribué** (`dist-win-sec01-b.log`) : `Project-OS-Setup-0.8.0.exe` (309,4 Mio) construit ; `check-package` passé (asar conforme, aucun fichier d'essai, engine sous la borne après filtre `dl/` ajouté dans `electron-builder.yml` — le premier paquet avait été **refusé** pour le cache de téléchargement embarqué, preuve d'efficacité de la garde SEC-H-3). Signature propre : `signAndEditExecutable:false` — décision H-10 ouverte (documentée).
- **REGISTRE_CONSTATS** : ligne SEC-C-9 ajoutée (coffre applicatif / déclaré / acceptation tracée).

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
