# Chiffrage des tranches ouvertes par la revue du 2026-10-20 (session SD, 2026-10-23)

> **Statut (v18.7, 2026-10-25) : validé par le propriétaire** par ses réponses à **D-CH-1 à D-CH-5**, toutes à l'option
> recommandée (`docs/DECISIONS.md`, section « Chiffrages et grille (questions de la coordination, 2026-10-25) », l. 359-376
> à `db2dc845` ; « Chiffrage de SD […] **validé** par ces réponses (plan de reprise, (e) 4) ») ; réponses citées mot pour
> mot et effets à la section « Décisions du propriétaire du 2026-10-25 » ci-dessous (comparaison par script). **D-CH-3 :
> kit d'installation seul** : `sd-HEBERGE` réduite au kit (§3.1). Totaux refaits par script
> (`python3 -I <scratchpad>/sd/v18-7/scripts/totaux_v187.py`) : **avant la sortie, options retenues : 117,5 à 183,5**
> cycles [H] (inchangé : ce total comptait déjà les options recommandées, D-CH-3 (1) seule comprise) ; **après la sortie :
> 51 à 72** (47 à 65 de D-CH-2, plus `sd-ECRIT-COPIE-d`, 4 à 7, D-CH-1) ; §8 : **49,5 à 82,5** (D-CH-4). Mise à jour faite
> par la session SD avec la v18.7 de la fiche `sync-documents.md` ; le texte qui suit garde l'historique du chiffrage, les
> marques « (v18.7) » disent ce qui a changé.
>
> *Statut d'avant la validation (historique) :* **proposition de la session SD [P]**, pour la coordination (étape 3 du plan de reprise,
> `docs/revue/PLAN_REPRISE_2026-10-20.md`, (d) SD point 3). Le propriétaire valide ce chiffrage avant toute construction
> de `sd-SRV-VERIF` et de `sd-ECRIT-COPIE` (plan, (e) 4). **Aucun code écrit, aucune décision prise, aucune question
> posée.** **Relu par la session SD le 2026-10-24** (relecture hostile légère, avec la v18.2 de la fiche
> `sync-documents.md`, qui l'intègre par renvoi : §3.1, §4.4, §6, §3.5 demande 20) ; corrections ci-dessous et dans le
> texte, marquées « (corrigé le 2026-10-24) ». **Relecture hostile d'architecte** (agent distinct, 2026-10-24, version
> de `930fc86`) : **refusé** (un majeur B1, mineurs B2 à B4 ; texte complet en annexe de la fiche, après la section
> 18 ter) ; **corrigé par la v18.3** de la fiche (2026-10-24), marques « (v18.3) » ; **relu, approuvé, finitions
> faites** : relecture hostile d'architecte de la version de `8c6f6b5f` (agent distinct, 2026-10-24 au soir) :
> **approuvé**, deux minor B'1 et B'2, corrigés par la v18.5 de la fiche, marques « (v18.5) » (texte complet en annexe de
> la fiche, après la section 18 quinquies) ; **non validé** par le propriétaire ; à livrer à la coordination (fiche,
> §3.5 demande 20).

**Décisions du propriétaire du 2026-10-25 (v18.7)** [D] : « Posées par la coordination le 2026-10-25 vers 07:40Z, options
recommandées en premier ; réponses du propriétaire reprises telles qu'il les a choisies. » (`docs/DECISIONS.md:361-362` à
`db2dc845`). Colonnes « Réponse » et « Effet » recopiées **mot pour mot** de `docs/DECISIONS.md:368-372` (comparaison par
script, `…/sd/v18-7/scripts/decisions_v187.py`) ; la dernière colonne est de ce chiffrage [P].

| Id | Réponse du propriétaire, mot pour mot | Effet (`DECISIONS.md`) | Effet dans ce chiffrage [P] |
|---|---|---|---|
| **D-CH-1** | « Ses éléments et réunions (Recommandé) » | `sd-ECRIT-COPIE-a`, `-b`, `-c` (dépôt d'un document lié compris) ; créer ou supprimer depuis une copie après la v1. 19 à 30 cycles. | option (1) du §7 : `-a`, `-b`, `-c` avant la sortie (19 à 30) ; `sd-ECRIT-COPIE-d` (4 à 7) après la première version, compté « après la sortie » (§7, fin) |
| **D-CH-2** | « Version allégée (Recommandé) » | 77 à 117 cycles avant la sortie ; gros fichiers, modèles qui voyagent, packs, présence, coédition après (47 à 65). | option (1) du §7 (§3.4) ; deux dépendances de l'ordre à régler, faites dans la fiche (v18.7, §3.1 T3e et T10, §3.2) : T3e attendait T3d (reprise), T10 portait un essai de T3d ; chiffres inchangés [H] |
| **D-CH-3** | « Kit d'installation (Recommandé) » (seul choix coché) | `sd-HEBERGE` avec le kit seul ; ni installation du service par le logiciel, ni démarrage à l'ouverture de session. 6 à 9 cycles. | `sd-HEBERGE` réduite au kit (§3.1 : contenu, risque, essai (6), « Varie ») ; **chiffre inchangé** : 6 à 9 était déjà le coût du kit seul (§3.1, v18.3 ; §7, « (1) 8–13 ») ; le plafond « les trois façons » (9 à 13 pour `sd-HEBERGE`, 11 à 17 avec `sd-CERT`) disparaît |
| **D-CH-4** | « Admin et la personne (Recommandé) » | L'administrateur, et la personne pour ses propres PC (`sd-JETON-PC`, 4,5 à 7 cycles). | `sd-JETON-PC` à 4,5 à 7 au §3.2 et au §8 (v18.5 : 4 à 6, plus 0,5 à 1 à part) ; essai (9) |
| **D-CH-5** | « Oui, comme les autres champs (Recommandé) » | « Faire avancer » comprend les personnes nommées ; avertissement à l'écran ; historique gardé ; aucun droit par champ. | compris dans `sd-SRV-VERIF-c` et la grille (0 cycle) ; essai (8) du §1.5 |

« à recalculer par SD avec D-CH-3 réduit au kit » (`DECISIONS.md:374-376`) : **recalculé par script, rien ne baisse** [V,
`totaux_v187.py`] : le total « avant la sortie » (§7, fin) comptait déjà la seule option (1) de D-CH-3 (6 à 9 pour
`sd-HEBERGE`, 2 à 4 pour `sd-CERT`) ; les options (2) et (3) n'y entraient que comme ajouts possibles (« +2 à +3 »,
« +1 »). Totaux de la v18.7 : **avant la sortie, options retenues : 117,5 à 183,5** (socle 25–39, documents gardés 52–78,
serveur qui vérifie tout 7–13, écriture depuis une copie 19–30, PC d'un collègue 2–3,5, jetons 4,5–7, hébergement et
certificat 8–13, Carla et le nom d'un autre 0) ; **après la sortie : 51 à 72** (T3d, T4, T4p, T7, T9, T11, T13 : 47–65 ;
`sd-ECRIT-COPIE-d` : 4–7) ; **chantier entier : 168,5 à 255,5** (§6 de la fiche, 122–178, plus les tranches chiffrées,
46,5–77,5) ; §8 : **49,5 à 82,5** sur 14 lignes, **46,5 à 77,5** pour les 13 tranches nouvelles ; sans `-d` : 45,5 à 75,5
et 42,5 à 70,5.

**Finitions de la v18.5** (relecture hostile de la version de `8c6f6b5f`, approuvée avec deux minor ; totaux refaits par
script : `python3 -I <scratchpad>/sd/v18-5/scripts/totaux_v185.py`, qui lit ce document et le §6 de la fiche) :
- **B'1, T1c comptée alors que livrée puis intégrée** (`bf4ba3da`, dans `9cb46cde`) : T1c à 0 ; socle d'équipe **25 à
  39** (v18.3 : 32 à 48) ; documents en équipe avant la sortie **77 à 117** (84 à 126) ; D-CH-2 (2), tout D-SD-0 avant
  la sortie, **124 à 182** (131 à 191) ; **avant la sortie, tout compris : 117,5 à 183,5** (124,5 à 192,5) ; §6 de la
  fiche : **122 à 178** (129 à 187). Les tranches chiffrées (§8 : 49 à 81,5) ne changent pas ; T1c, prérequis de
  plusieurs d'entre elles, est faite.
- **B'2, D-CH-1 dite « seule question qui décide du dépôt de Carla »** alors que ses trois options le comprennent :
  présentation corrigée (§0, §2.7, §3.4, §7, §8) : le dépôt est **compris dans chaque option** (consigne de la
  coordination : l'inclure ou dire qu'il en est exclu, `docs/revue/domaine-D-2026-10-20.md:423-424` ; REV-DR-6,
  REV-DR-10) ; une option sans lui (ses éléments et ses réunions, `-a` et `-b` : 16 à 25 cycles [H]) est écrite pour la
  coordination, qui peut la proposer (§7).
- Observation de la relecture (§6, rangée de l'archive) : la ligne 608 du registre ne nomme que `backup/index.ts` et
  `contracts/api/backup.ts` ; `backup/archive.ts`, en zone SAV, n'a pas de file propre : rangée précisée.

**Corrections de la v18.3** (relecture hostile de la version de `930fc86` ; totaux refaits par script :
`python3 -I <scratchpad>/sd/v18-3/scripts/totaux.py`, qui lit ce document et le §6 de la fiche) :
- **B1 (majeur), D-CH-1 et D-CH-2 se recouvraient** : le dépôt d'un document lié par Carla (`sd-ECRIT-COPIE-c`) était dans
  l'option recommandée de D-CH-1 **et** dans les options de D-CH-2. **Rendues exclusives** : D-CH-1 est la seule question
  sur l'écriture depuis une copie (dépôt de Carla compris) ; D-CH-2 ne porte plus que sur la découpe des documents en
  équipe (§3.4, §7). Le chiffre « avant la sortie » donné au propriétaire était **partiel** (87 à 130 : ni les prérequis
  du dépôt de Carla, ni le serveur qui vérifie tout, décidé « en priorité ») : **tableau unique « avant la sortie »**, par
  bloc et par option, sans double compte (§7, fin) : **124,5 à 192,5 cycles** [H] avec les options recommandées ; les
  prérequis du dépôt de Carla sont écrits à côté de son coût (D-CH-1).
- **B2** : files du §6 reprises du registre à la tête de l'intégration (`34932a51`, identique au registre de la branche SD
  à `0a75f449`), lignes ancrées (l. 594, 596, 598, 602, 608) ; passages oubliés ajoutés (`SAV-2`, `sec-SEC-2a-cat`,
  `pil-PIL-CR-2` sur `catalog.ts` ; `pil-PIL-V` et la correction de `history.list` sur `access/service.ts`) ; passage de
  `sd-FUITE-PC` sur `recovery-fields.ts` (fiche v18.3, minor A3).
- **B3** : `sd-HEBERGE` dépend d'une archive d'état initial sans données du poste qu'aucune tranche de SAV ne porte, et
  SAV-1b réserve l'archive en clair aux appels imbriqués et au processus du point : risque, essai et demande à la
  coordination écrits (§3.1, §9 point 8) ; rencontre de `sd-PC-COLLEGUE` et de `sd-FUITE-PC` sur un PC d'équipe : écrite,
  essai (8), +0,5 au haut de la fourchette de `sd-PC-COLLEGUE` (§4).
- **B4** : D-CH-3 devient une question à choix multiple (« lesquels proposer », REV-EQ-2 : « laisser le choix selon
  l'infrastructure »), coût de chaque ajout ; la lecture [P] « Carla peut mettre le nom d'un autre » devient la question
  **D-CH-5**, préparée, **non posée** (§7).
- Fait nouveau de la fiche (v18.3) : `sd-FUITE-PC` à **3 à 5** (v18.2 : 3 à 4 ; marque bornée, entrée de
  `recovery-fields.ts`, essais de la relecture) ; totaux du §8 : **49 à 81,5** (14 lignes), 46 à 76,5 pour les 13
  tranches nouvelles.
- Réponse de la coordination [V, `docs/coordination/reponses/REP-20261024-INTEGRATION-STU-SAV-PIL.md`, §3, branche
  d'intégration à `34932a51`] : « la coordination demande d'abord une relecture hostile par la session SD ; il sera
  présenté au propriétaire ensuite, avec celui de SAV (SAV-2 à SAV-5) » : la relecture est faite (refusée), la v18.3 la
  corrige ; une relecture de la v18.3 précède la présentation.

**Relecture du 2026-10-24** (historique : relecture légère de la session SD, v18.2 de la fiche ; code relu par `sed -n` à `4a7e33c3`, identique à `b258c5e`
pour `src/` ; `git fetch --all --prune` fait : intégration à `70102898`, UC08 à `1dd06a78`) :
- **Corrigé** : (1) §1.1 point 9 : `partial-write.ts` n'est pas « sans appelant » : ses fonctions n'en ont pas, mais sa
  constante `EXTRACTION_SEND` est lue par `src/backend/modules/providers/service.ts:26` et `:830` [V] ; même nuance au
  §6 (« caducs ») ; (2) renvois à la fiche UC08 : les lignes citées (l. 78, 81, 847-895, 849-867) et deux chiffres
  (« cinq fichiers et 28 cas », « 3,3 s ») ne se retrouvent ni à `4fd1e604` ni à `1dd06a78` ; « lire pour modifier » est
  le §3.1 de la fiche UC08 v18 (`1dd06a78`, l. 510-575) ; elle compte **un seul** essai existant rougi (l. 564-568) ;
  « 28 cas existants » est RO-2 (l. 927) ; « 3,3 s » est retiré [N] ; (3) `docs/DECISIONS.md:257-258` et `:316` étaient
  justes à `b258c5e` ; à `4a7e33c3`, Q-SD-24 est insérée à la l. 209 : `:258-259` et `:317` ; (4) `contracts/api/sync.ts:495-497`
  est la ligne de la branche SD (contrat de T1c) : `:415-417` à `976bcdce` et `70102898` ; (5) `sd-FUITE-PC` n'est plus
  « rien de changé » : la v18.2 de la fiche la reconçoit selon Q-SD-24 (3 à 4 cycles) ; d'où les totaux refaits par
  script (`<scratchpad>/sd/v18-2/scripts/totaux.py`, qui recalcule aussi la version allégée depuis le §6 de la fiche) :
  **49 à 80** (14 lignes), 46 à 76 pour les 13 tranches nouvelles, 45 à 73 sans `sd-ECRIT-COPIE-d` ; version allégée
  avant la sortie **87 à 130**, après 47 à 65 ; D-CH-2 : 87 à 130, 84 à 125, 134 à 195.
- **Relu, conforme** [V, `sed -n`] : `authority.ts:746`, `:853-863`, `:1118`, `:1287-1299`, `:1779-1800`, `:2032-2075`,
  `:2404-2406`, `:2465-2483`, `:68-111`, `:120` ; `dispatcher.ts:207-209`, `:276-285` ; `access/service.ts:569-571`,
  `:589-593`, `:701-715`, `:758`, `:767`, `:2393` ; `decision.ts:205-245` ; `catalog.ts:190`, `:192` (branche SD) ;
  `protocol.ts:168-180` ; `contracts/api/sync.ts:224` ; `conflicts.ts:368` ; `copies.ts:1-18` ; `handlers.ts:113-124` ;
  `access/index.ts:95`, `:111` ; `recovery.ts:52-60` (T1c, branche SD) ; `providers/contexts/project.ts:1-15` ;
  `hosting/service.ts:283-300`, `:346`, `:471`, `:551` ; `launcher.ts:9-12` ; `POINT_SYNCHRONISATION.md:12-29`,
  `:157-162` ; `sync/service.ts:100-130`, `:838-852`, `:1699-1705`, `:2676`, `:3137` (branche SD) ; `server.ts:222-223` ;
  `PromoteWizard.tsx:184-199` ; `sync-jetons-b16.test.ts:244` ; `certificate.ts:10-38` ; `HostingPage.tsx:211-218` ;
  `cli.ts:6-8` ; `types.ts:742` (seul `access` fournit `guardApi`, `access/index.ts:116`) ; `DocumentView.tsx:189`,
  `:222-224`, `:262-275` ; `office-export.ts:37`, `:66` ; `contracts/api/documents.ts:694` ;
  `equipe-2026-10-20.md:79-82`, `:316-317`, `:331` ; `droits-themes-2026-10-20.md:208`, `:290`, `:299` ;
  `domaine-D-2026-10-20.md:423-424`.
- **Décisions repérées** D-CH-1 à D-CH-4 (§7) : préparées, non posées, en langage simple, avec un exemple, des options et
  une recommandation [V, lecture] ; reprises par renvoi au §4.4 de la fiche. Lectures de REV-EQ-2 à REV-EQ-4 encore « à
  confirmer » (plan, (e) 2 ; fiche §4.3 point 34) : condition de `sd-JETON-PC` et `sd-HEBERGE`.
- **Limites de cette relecture** : estimations [H] non rejouées ; références distantes relues seulement pour src-b
  (fiche, T13) ; aucun essai des tranches chiffrées.

Marques (celles de la fiche) : **[V]** vérifié (code relu par `sed -n` à la tête citée, ou commande) ; **[D]** décision du
propriétaire ; **[C]** choix ou lecture de la coordination ; **[H]** hypothèse, dont toutes les estimations ; **[P]**
proposition de ce chiffrage ; **[O]** point ouvert ; **[N]** non vérifié.

**Base relue** [V, `git log -1`, `git worktree list`, `git diff --stat`] :
- branche `claude/chantier-sd-documents` à `b258c5e` (fiche v18.1). Elle porte le travail partiel de `sd-T1c` : les numéros
  de ligne cités ici sont ceux de `b258c5e` ; `src/core/access/catalog.ts` y a 13 lignes de plus qu'à l'intégration ;
- intégration `origin/claude/cool-curie-c6snmd` à `976bcdce` ; construction reprise de `sd-T1c` dans
  `.claude/worktrees/agent-aa2b131d81e7d744b` à `b76f36a7` (dossier de récupération, `sync/recovery*.ts`) ;
- **recherche dans les branches non intégrées** (procédure P-8, CTRL-5) : `git diff --name-only
  origin/claude/cool-curie-c6snmd...origin/claude/chantier-<session>` pour UC08, SEC, AP, CF, SAV, STU, PIL sur
  `sync-server/**`, `modules/sync/**`, `modules/access/**`, `core/access/**`, `hosting/**`, `point-admin/**`,
  `documents/**`, `contracts/api/{sync,hosting}.ts`, `features/{hosting,sync,documents}/**` : **aucun fichier** ; seule la
  branche SD (T1c) touche `sync/**`, `catalog.ts`, `contracts/api/sync.ts` [V]. Les références distantes n'ont pas été
  rafraîchies (pas de `git fetch` ici ; têtes datées du 2026-10-23). La règle « lire pour modifier » est **conçue** par
  UC08 (`uc08-LIRE`), pas construite [V, fiche UC08 sur `origin/claude/chantier-uc08-visibilite` ; (corrigé le
  2026-10-24) §3.1 « LIRE », l. 510-575 à `1dd06a78` ; la v1 de ce chiffrage citait l. 847-895, introuvables].

**Unité** : le **cycle**, unité de R-48 et du §6 de la fiche (128 à 185 cycles avant ce chiffrage, refait par script
ici : 27 lignes). UC08 chiffre en heures : les deux unités ne s'additionnent pas.

---

## 0. En bref

- **v18.7 (décisions du 2026-10-25)** : chiffrage **validé** (D-CH-1 à D-CH-5, options recommandées) ; total du §8 :
  **49,5 à 82,5** (D-CH-4 : `sd-JETON-PC` 4,5 à 7), dont **46,5 à 77,5** pour les 13 tranches nouvelles ; avant la sortie,
  options retenues : **117,5 à 183,5** (inchangé) ; après la sortie : **51 à 72** (`sd-ECRIT-COPIE-d` compris) ; texte
  ci-dessous : historique de la v18.5.
- **Total du chiffrage : 49 à 81,5 cycles [H]** (14 lignes, somme refaite par script au §8 ; v18.3 : `sd-FUITE-PC` et
  `sd-PC-COLLEGUE` ; corrigé le 2026-10-24 : 49 à 80 ; v1 : 48 à 79), dont **46 à 76,5** pour les 13 tranches nouvelles
  et **`sd-FUITE-PC` 3 à 5** (v18.2 : 3 à 4 ; v1 : 2 à 3), chiffrée au §6 de la fiche (rappel ; reconçue par la v18.2
  selon Q-SD-24, marque bornée par la v18.3). Le serveur qui vérifie tout : **7 à 13** ; modifier depuis sa copie :
  **23 à 37** (dont 4 à 7 pour une part que le propriétaire peut reporter, D-CH-1) ; un jeton par PC : **4 à 6** ;
  hébergements : **6 à 9** ; certificat : **2 à 4** ; PC d'un collègue : **2 à 3,5** (v18.3 : 2 à 3) ; écran Documents :
  **2 à 4**.
- **Avant la sortie, tout compris** (v18.3, relecture hostile, majeur B1 ; tableau unique au §7, fin) : **117,5 à 183,5
  cycles** [H] (v18.5 : T1c intégrée, comptée 0 ; v18.3 : 124,5 à 192,5) avec les options recommandées (socle d'équipe, documents allégés, écran Documents, serveur qui vérifie tout,
  écriture depuis une copie selon D-CH-1, PC d'un collègue, jetons selon D-CH-4, hébergement et certificat selon D-CH-3),
  sans double compte ; après la sortie : **47 à 65**.
- **Ce qui fait varier le plus** : la forme du contrat de la grille (coordination), la date d'intégration de
  `uc08-LIRE` (UC08), la réutilisation du mécanisme « en attente du point » de T0j pour l'écriture sur une copie, et la
  réponse à D-CH-1 (portée de l'écriture depuis une copie en v1).
- **Première version allégée des documents en équipe** (REV-EQ-5 (c)) : socle d'équipe 25 à 39 (v18.5 : T1c intégrée ;
  v18.3 : 32 à 48), documents allégés et écran Documents 52 à 78 : **77 à 117 cycles** avant la sortie (v18.3 : 84 à 126 ;
  sans le dépôt de Carla, qui relève de D-CH-1 ;
  la v18.2 écrivait « 87 à 130, dépôt de Carla compris ») ; après la sortie **47 à 65 cycles** (gros fichiers, modèles
  synchronisés, packs, interface, présence, connecteur de coédition) ; D-SD-0 reste la cible (§4.4).
- **Décisions du propriétaire repérées** (formulées au §7 ; **v18.7 : posées par la coordination et répondues le
  2026-10-25, toutes à l'option recommandée**, section « Décisions du propriétaire du 2026-10-25 » ; v18.5 : non posées) : **D-CH-1** portée de « modifier depuis son PC »
  en v1, **dépôt de Carla compris dans chaque option** (v18.5 ; la v18.3 la disait « seule question qui le règle ») ; **D-CH-2** découpe des documents en équipe
  (sans le dépôt de Carla, v18.3) ; **D-CH-3** façons de démarrer le serveur commun sans le logiciel, à choix multiple
  (v18.3) ; **D-CH-4** qui peut retirer un PC ; **D-CH-5** (v18.3, relecture hostile, minor B4) Carla peut-elle mettre le
  nom d'un autre sur une action qu'elle fait avancer. Plus la validation de ce chiffrage (plan, (e) 4). (v18.2 : « un point
  qui semblait une question […] est déjà réglé par REV-DR-12 (h) selon la lecture [P] du §1.2 » : retiré, c'est D-CH-5.)
- **Lecture du point 31 de la fiche (§4.3)** confirmée par la conception [P] : une écriture faite sur une copie n'est
  **appliquée ni au point ni à la copie** avant l'acceptation du serveur ; la valeur saisie est seulement **montrée « en
  attente du serveur »** ; un refus va au dossier de récupération avec son motif. Aucune question au propriétaire.
- **Ordre proposé** (§6) : `uc08-LIRE` (UC08) → `sd-SRV-VERIF-a`, `-b` → `sd-PC-COLLEGUE` → `sd-JETON-PC` ; en parallèle,
  après l'attribution de `hosting/**` (demande 19 de la fiche), `sd-CERT` → `sd-HEBERGE` (et l'archive sans données du
  poste rattachée à SAV, v18.3) ; après la grille, `sd-SRV-VERIF-c` puis `sd-ECRIT-COPIE-a` ; `sd-ECRIT-COPIE-b` après
  T0m ; `-c` et `sd-SRV-VERIF-d` après T3, T3v et T5.

---

## 1. Sujet 1 — Le serveur commun vérifie tout, en priorité (REV-DR-7, REV-DR-8 ; `sd-SRV-VERIF`)

Décisions [D] : REV-DR-7 « Oui, en priorité (Recommandé) » ; REV-DR-8 « Oui, partout (Recommandé) » (grille,
personnalisation, serveur commun, génération de documents, envoi à l'IA) ; REV-DO-3 (a) « Générer exige de tout voir (PC
et serveur, priorité) » (`docs/revue/REVUE_2026-10-20.md`, `docs/DECISIONS.md:257-258`, `:316` à `b258c5e` ; `:258-259`,
`:317` à `4a7e33c3`, corrigé le 2026-10-24).

### 1.1 État réel vérifié

1. **Le point rejoue chaque écriture sous le compte du jeton** : `port.replay({ … accountId: account.accountId,
   accountName: account.accountName, at: op.at, source: 'point' })` [V, `src/backend/sync-server/authority.ts:746`]. Le
   rejeu passe par les contrôles d'accès du dispatcher avant le gestionnaire [V, `src/backend/api/dispatcher.ts:276-285`] ;
   une méthode non captée est refusée « Opération non rejouable » [V, `dispatcher.ts:207-209`] ; pendant un rejeu, le
   compte qui décide est l'auteur de l'opération [V, `src/backend/modules/access/service.ts:569-571`].
2. **Avant le rejeu, le point ne contrôle que l'identité** : compte de l'opération égal au compte du jeton, nœud attribué
   à ce compte, horodatage et heure lisibles [V, `authority.ts:1287-1299`].
3. **Le contrôle décide la seule capacité appelée** : `decide({ rule, target, account, … })` [V,
   `access/service.ts:767`] ; `decide` cherche les permissions qui couvrent cette capacité sur cette cible, sans jamais
   demander la lecture [V, `src/core/access/decision.ts:205-245`]. Lire et modifier sont deux capacités séparées, sur la
   même cible (`items.get`, `items.update`) [V, `src/core/access/catalog.ts:190`, `:192`]. C'est la cause du constat de la
   revue : une écriture envoyée avec le jeton de Carla sur une décision qu'elle ne voit pas est acceptée [V de la
   coordination, `docs/revue/equipe-2026-10-20.md:79-82`, `droits-themes-2026-10-20.md:299`].
4. **Un poste qui reçoit ne refait pas la vérification** quand la portée transmise couvre la cible (« le point fait
   foi ») [V, `access/service.ts:589-593`, `:758`] : tout repose sur le point.
5. **« Lire pour modifier » est conçu par UC08** (`uc08-LIRE`, décision UC08-E1-LIRE) dans `check()` et
   `authorizeServiceWrite` : toute écriture dont la cible est un élément enregistré exige la lecture de cet élément, pour
   tout compte, « jamais au rejeu reçu », donc **aussi au rejeu du point** ; hors de sa règle : la création, `links.delete`,
   `meetings.acceptProposal`, les cibles d'espace [V, lecture ; (corrigé le 2026-10-24) fiche UC08 v18, `1dd06a78`,
   l. 534-536 : hors de la règle, « la création […], les cibles d'espace et de projet sans objet, les entités qui ne sont
   pas des éléments (lien, connexion, lot d'import, attribution) » ; l'acceptation d'une proposition relève d'ACCEPT] ;
   non construite [V, P-8].
6. **Un refus `FORBIDDEN` au point devient « droit retiré »**, avec le projet de l'élément, même quand le compte n'a
   jamais eu ce droit [V, `authority.ts:1118`]. Un genre de conflit inconnu d'un poste plus ancien est ignoré sans casser
   la synchronisation, le refus restant au journal [V, `src/core/sync/protocol.ts:168-180`].
7. **Dépôt d'un contenu** (`PUT`) : accepté si le compte a une permission d'écriture qui peut toucher le projet, règle
   non évaluée (sur-approximation voulue de T3a) [V, `access/service.ts:701-715`] ; aucune lecture exigée.
8. **Conflits par nœud** [V, `authority.ts:853-863`] et contrôles d'état des modules au rejeu du point (R-ECR-7a, fiche
   §2.2) : existants. Les valeurs calculées à l'origine et portées (prérequis vus d'une décision, sections d'un compte
   rendu) peuvent être forgées par un auteur qui écrit : limite écrite (fiche §2.14).
9. **Règle de partie partielle sans appelant** : les fonctions de `partial-write.ts` (lecture seule du compte partiel,
   D-UC08-2) et de `designation.ts` n'ont aucun appelant [V, `src/core/access/partial-write.ts:7-11`, `designation.ts:2-5`,
   `grep`] ; (corrigé le 2026-10-24) la constante `EXTRACTION_SEND` de `partial-write.ts` est lue par
   `src/backend/modules/providers/service.ts:26`, `:830` [V] ; D-UC08-2 est remplacée par REV-DR-9 : ces fonctions ne
   servent pas au serveur.

### 1.2 Ce qui manque

- (a) **« voir pour modifier » au point** pour les éléments : fermé par `uc08-LIRE` une fois intégrée (responsable UC08,
  CTRL-5) ; la **preuve au point** manque (aucun essai n'envoie une écriture forgée à un vrai point pour chaque méthode).
- (b) un **inventaire exhaustif** des méthodes captées, tiré du catalogue et des déclarations `replication`, qui dit pour
  chacune qui la vérifie au point (LIRE, grille, exception écrite) : sans lui, « tout » n'est pas vérifiable.
- (c) un **refus bien nommé et sans fuite** : « vous ne voyez pas cet élément », pas « droit retiré » ; projet masqué s'il
  n'est pas dans la liste du compte.
- (d) les **règles de la grille au point** : « seulement ce qui le concerne » = faire avancer **sans créer ni supprimer**
  (REV-DR-10) ; « Modifier comprend Voir » pour les cibles hors de LIRE (création dans un domaine, liens, propositions de
  réunion, capacités, projet). Le serveur juge la règle sur l'élément **tel qu'il était** (avant l'écriture). Question
  **D-CH-5** (§7 ; v18.3, relecture hostile, minor B4 : la v18.2 en faisait une lecture [P] « Carla peut retirer son nom
  d'une action ou y mettre celui d'un autre », laissée au jugement de la coordination ; confier une action à autrui est
  une règle métier) : Carla peut-elle mettre le nom d'un autre sur une action qu'elle fait avancer ? **v18.7 : répondue**
  (« Oui, comme les autres champs (Recommandé) ») : « Faire avancer » comprend les personnes nommées ; avertissement à
  l'écran ; historique gardé ; aucun droit par champ ; `sd-SRV-VERIF-c` l'applique (essai (8) du §1.5).
- (e) **dépôt d'un contenu** : exiger au moins une lecture dans le projet (portée `partial` ou `entire`,
  `accountReach`, `access/service.ts:2393`), sans toucher `access/service.ts`.
- (f) **génération au serveur** (REV-DO-3 (a)) : sans objet tant que les documents ne passent pas par le point ; avec T3,
  le point refuse une version générée par un compte qui ne voit pas tout ce que le modèle reprend (même prédicat que
  `uc08-REGEN` sur le PC).

### 1.3 Découpage en tranches

| Tranche | Contenu | Fichiers | Contrats partagés | Dépend de |
|---|---|---|---|---|
| **`sd-SRV-VERIF-a`** — preuve et inventaire au point (K, zone SD) | essai de bout en bout avec un point réel : pour chaque méthode captée, une opération forgée d'un compte qui écrit sans lire la cible est refusée, rien n'est appliqué ni distribué ; inventaire généré (méthode, vérifiée par, statut) ; rouge si une méthode captée manque à la liste | `tests/integration/point-verifie-tout.test.ts`, `tests/integration/point-verifie-tout-inventaire.ts` (nouveaux) ; aucun fichier de `src/` attendu (un trou trouvé va en `-b`, `-c` ou chez son responsable) | aucun | `uc08-LIRE` intégrée |
| **`sd-SRV-VERIF-b`** — refus « ne voit pas » au point | genre de conflit `not-readable` quand le refus porte `readRequired` (détail posé par LIRE) ; message sans titre ni valeur ; projet masqué hors de la liste ; versé au dossier de récupération (T1c) | `sync-server/authority.ts` (`conflictOfRefusal`) ; `sync/service.ts` (présentation) | `core/sync/protocol.ts:169`, `contracts/api/sync.ts:224`, `core/sync/conflicts.ts:368` (un genre de plus, toléré par les postes anciens) : commit de contrat de COORD | `-a`, T1c |
| **`sd-SRV-VERIF-c`** — règles de la grille au point | « seulement ce qui le concerne » sans créer ni supprimer ; « Modifier comprend Voir » hors de LIRE ; dépôt `PUT` avec une lecture dans le projet | `authority.ts` (dépôt) ; la règle elle-même est dans `access/service.ts` **par la tranche de la grille** (UC08) : SD n'y écrit pas, son essai la prouve au point | contrat de la grille (COORD, `catalog.ts`, `presets.ts`) | contrat et construction de la grille ; `-a` |
| **`sd-SRV-VERIF-d`** — génération au serveur | le point refuse l'opération désignée d'une version générée par qui ne voit pas tout ce que le modèle reprend | `authority.ts` ou port des documents (selon T3) ; essai | aucun de plus que T3 | T3, `uc08-REGEN` |

### 1.4 Risques

- **Fausse complétude** : un inventaire écrit à la main oublie la méthode ajoutée demain. Parade : liste générée du
  catalogue et des déclarations de capture, essai rouge sur une méthode absente.
- **Essais existants rougis par LIRE** (corrigé le 2026-10-24 : **un seul cas** selon la fiche UC08 v18, `1dd06a78`,
  l. 564-568 ; la v1 écrivait « cinq fichiers et 28 cas », chiffre de RO-2, l. 927) : à la charge d'UC08 ; `-a` ne
  commence qu'après.
- **Fuite par le refus** (titre, projet, valeurs dans le message ou le conflit) ; **coût au point** : une décision de
  lecture de plus par écriture (fiche UC08 v18, `1dd06a78`, l. 893 : « LIRE au plus deux décisions par écriture » ; la
  mesure « 3,3 s » de la v1 n'est pas retrouvée : retirée, [N]).
- **Changement du contrat de la grille** pendant la construction de `-c`.

### 1.5 Essais clés capables d'échouer

1. Carla (lit les actions qui la nomment, écrit les actions) : `items.update` forgé sur la décision D qu'elle ne lit pas,
   envoyé à un vrai point avec son jeton → refusé, D inchangée au point, rien servi au tirage de Bruno ; **rouge à la
   tête** (constat de la revue), vert avec LIRE.
2. Wil (écrit les réunions sans les lire) : `meetings.updateNotes` forgé → refusé au point.
3. Inventaire : une méthode captée retirée de la liste → essai rouge ; une méthode non captée forgée (`sync.setToken`) →
   « non rejouable » (garde existante).
4. Garde : Bruno (lit tout le projet) : mêmes opérations acceptées ; Léa reçoit et applique (« le point fait foi »).
5. `-b` : conflit `not-readable`, message sans « SECRET » de l'élément ; un poste de la version précédente garde le refus
   au journal sans erreur de tirage.
6. `-c` : Carla (« seulement ce qui la concerne ») : `items.create` et `items.delete` forgés → refusés ; dépôt `PUT` d'un
   compte qui ne lit rien du projet → 403 ; **rouges à la tête**.
7. `-d` : version générée forgée par un compte qui ne voit pas toutes les actions reprises → refusée au point.
8. (v18.7, D-CH-5) `-c` : Carla (« seulement ce qui la concerne ») met le nom de Bruno à la place du sien sur « Relancer
   le fournisseur » : accepté à l'appel et au point ; l'écran l'a prévenue que l'action quitte sa copie ; l'historique dit
   que c'est Carla qui l'a confiée ; aucune règle propre au champ (rouge si une règle par champ refuse).
Mutations : clause LIRE retirée (1 et 2 rouges) ; ligne d'inventaire retirée (3 rouge) ; genre `not-readable` rendu
« droit retiré » (5 rouge).

### 1.6 Estimation [H]

| Tranche | Cycles | Ce qui la fait varier |
|---|---|---|
| `sd-SRV-VERIF-a` | 3–5 | nombre de méthodes captées sans jeu d'essai réutilisable (le harnais du point existe : `tests/integration/sync-sec-autorite.test.ts`) ; trous trouvés |
| `sd-SRV-VERIF-b` | 1–2 | écran du conflit à adapter ou non |
| `sd-SRV-VERIF-c` | 2–4 | forme du contrat de la grille ; règle « seulement ce qui le concerne » écrite en données ou en condition |
| `sd-SRV-VERIF-d` | 1–2 | peut être rangée dans T3 si la coordination le préfère |

### 1.7 Décision du propriétaire

Aucune nouvelle : REV-DR-7, REV-DR-8 et REV-DO-3 (a) suffisent. Le propriétaire **valide ce chiffrage** (plan, (e) 4) :
**fait le 2026-10-25** (v18.7 ; D-CH-1 à D-CH-5). D-CH-5, répondue, s'applique dans `-c` (essai 8).

---

## 2. Sujet 2 — Écrire depuis sa copie, depuis son PC (REV-DR-6, REV-DR-9, REV-DR-10 ; REV-EQ-5 (e) ; `sd-ECRIT-COPIE`)

Décisions [D] : REV-DR-6 « Depuis son propre PC (Recommandé) » ; REV-DR-9 « La grille fait foi partout (Recommandé) »
(« en v1, l'IA ne travaille pas sur une copie partielle ; coût à chiffrer ») ; REV-DR-10 « Ses éléments, réunions,
documents liés (Recommandé) » (« faire avancer sans créer ni supprimer ») ; REV-DO-3 (b) (Carla dépose sans régénérer ni
archiver) ; REV-EQ-5 (e) : « Ce que Carla modifie sur son PC et que le serveur refuse ensuite […] va dans son dossier de
récupération, avec le motif ; rien n'est appliqué sans le serveur, rien n'est perdu » (`equipe-2026-10-20.md:316-317`).

### 2.1 État réel vérifié

1. **La copie partielle est faite de documents JSON, pas de lignes réelles** : le point sert, pour un projet lu « en
   partie », un document `project` et un document par élément lisible (identifiant, type, titre, champs, état) [V,
   `authority.ts:2032-2075`] ; rien d'autre (ni réunions, ni documents, ni capacités) ; le poste les garde dans
   `sync_copy_documents` et le port `stationCopies` ne les rend qu'au titulaire du jeton [V,
   `src/backend/modules/sync/copies.ts:1-18`].
2. **Toute écriture sur une copie est refusée** : `FORBIDDEN` « Cet élément n'existe sur ce poste que comme copie reçue,
   en lecture seule » [V, `src/backend/modules/core/handlers.ts:113-124`].
3. **Copies de réunion seulement pour les invités** : `meetingCopies` ne sert que les comptes invités d'une réunion qui ne
   lisent pas le projet [V, `authority.ts:1779-1800`] ; Rémi (Secrétaire de comité) n'a donc aujourd'hui que l'élément
   « réunion » en copie, sans ordre du jour ni brouillon.
4. **Les droits sont présents sur le PC de Carla** : comptes, rôles et attributions sont à portée « espace » [V,
   `src/backend/modules/access/index.ts:95`, `:111`] : la décision peut se prendre sur le PC, sur la valeur de la copie.
5. **Dossier de récupération** : en construction (T1c, `sync/recovery.ts`, sortes `operation`, `refused-value`…) [V,
   `recovery.ts:1-25`, `:52-60`] ; il ne reçoit aujourd'hui que ce qu'un réalignement retirerait.
6. **Mécanisme « en attente du point »** : conçu pour les lignes figées (T0j, `core_pending_writes`, une ligne propre au
   poste suffit à capter l'opération ; fiche §2.2 R-ECR-5) ; non construit.
7. **L'assistant de projet n'est pas construit** (bouchon `UNSUPPORTED`) [V,
   `src/backend/modules/providers/contexts/project.ts:1-15`] : la règle « pas d'IA sur une copie partielle » (REV-DR-9) est
   à poser par AP dans son moteur.

### 2.2 Ce qui manque et conception sommaire [P]

- **Écriture sur copie, de classe α** (fiche §2.2, R-ECR-7b) : à l'appel, contrôles complets sur la valeur de la copie
  (schéma, décision de la grille, état) ; **rien n'est écrit dans la copie** ; une ligne propre au poste « en attente du
  serveur » garde la valeur saisie et suffit à capter l'opération (même schéma que T0j) ; l'écran montre la valeur
  saisie marquée « en attente du serveur ». Au point : rejeu ordinaire sur la vraie ligne (le point la détient), avec
  `sd-SRV-VERIF`. Au retour accepté : la copie est resservie par le point (empreinte changée) et la ligne en attente
  retirée. Au refus : entrée au dossier de récupération **avec le motif du point**, ligne en attente retirée, copie
  intacte : « rien n'est appliqué sans le serveur, rien n'est perdu ». Conflit sur le même champ (Léa avant Carla) :
  présenté à Carla (sa valeur, celle du serveur) ; « garder la mienne » refait l'écriture sur la nouvelle valeur ;
  « prendre acte » la verse au dossier.
- Alternative écartée [P] : servir des **lignes réelles partielles** au lieu de documents de copie : refonte de la
  réplication par objet de K (contraintes, liens, réalignement), bien plus lourde.
- **Réunions de Rémi** : copies de réunion (ordre du jour, notes, participants, brouillon du compte rendu, propositions)
  pour un lecteur partiel qui a « Réunions : Voir » ou « Modifier », puis les mêmes écritures α ; publication hors ligne
  « en attente du serveur », numéro donné au retour (D-SD-16, T0m-p).
- **Dépôt d'un document lié** (Carla, devis) : demande les documents en équipe (T3, T3v) et le fichier remis à la demande
  (T5) ; dépôt du contenu (`PUT`, T3a) puis opération α.
- **Créer ou supprimer depuis une copie** (ligne « Modifier » entière, par exemple Rémi crée la réunion d'avril), liens et
  capacités : même mécanisme, plus les créations en attente et les opérations qui en dépendent.
- **IA** : message « l'assistant ne travaille pas sur une copie partielle » et garde dans le moteur : **AP** (hors SD).

### 2.3 Découpage en tranches

| Tranche | Contenu | Fichiers probables | Contrats partagés | Dépend de |
|---|---|---|---|---|
| **`sd-ECRIT-COPIE-a`** — faire avancer ses éléments depuis sa copie (Carla) | `items.update`, `items.transition` sur une copie ; ligne en attente, retour, refus au dossier, conflit ; écran de l'élément en copie (aujourd'hui lecture seule) | K : `sync/{copies,service,index}.ts`, migration `sync` ; COORD : `core/handlers.ts` (branche « copie ») ; écrans : `features/projects/ItemEditor.tsx`, `features/sync/**` ; essais `copie-ecriture-*.test.ts` | `modules/types.ts` (`StationCopiesPorts` : écriture en attente), `contracts/api/sync.ts` (état « en attente » d'une copie), éventuellement `contracts/entities` ; un commit de contrat de COORD | `sd-SRV-VERIF-a`, `-b`, T1c, contrat de la grille (sémantique), validation du chiffrage |
| **`sd-ECRIT-COPIE-b`** — réunions depuis sa copie (Rémi) | copies de réunion pour un lecteur partiel ; écritures des réunions en α ; fusion du brouillon par parties ; publication en attente ; rejet d'une proposition | K : `authority.ts` (`meetingCopies` élargi), `sync/**` ; C ou K : `meetings/**` ; écrans des réunions | `types.ts` (port de copie de réunion), `contracts/api/meetings.ts` | `-a`, T0m (T0m-p), T0r |
| **`sd-ECRIT-COPIE-c`** — déposer une version d'un document lié depuis sa copie | dépôt du contenu puis opération α ; ni régénérer ni archiver (REV-DO-3 (b)) ; refus au dossier avec le fichier | FORMATS : `documents/**`, `features/documents/**` ; K : `sync/**` | `contracts/api/documents.ts` | `-a`, T3, T3v, T5, `sd-SRV-VERIF-d` |
| **`sd-ECRIT-COPIE-d`** — créer ou supprimer depuis une copie, liens, capacités | créations en attente et opérations dépendantes ; `links.*`, `finance.setCapacity` sur copie | K, COORD (noyau), `finance/**` | `types.ts`, `contracts/api/sync.ts` | `-a`, `-b` ; selon D-CH-1 |

Pour mémoire, hors SD : message et garde de l'assistant (AP, environ 0,5 à 1 cycle [H], non compté ici).

### 2.4 Risques

- **Cohérence de la valeur en attente** avec la copie resservie, avec un réalignement, avec un retrait du droit pendant
  l'attente (la copie disparaît : la saisie va au dossier, jamais effacée).
- **Coût du tirage** : les copies partielles sont recalculées pour tous les projets à chaque tirage
  (`authority.ts:2038-2075`) ; plus de comptes partiels qui écrivent = plus de copies resservies.
- **Contrats partagés lourds** (port de copie, état « en attente ») : à stabiliser avant tout (CLAUDE.md, §2.12 de la
  fiche).
- **Preuve limitée** : PC simulés seulement ; l'essai à deux vrais PC est reporté (REV-EQ-5 (b)) : UC-42 non « vérifié ».
- **Mélange avec la grille** : `-a` peut se construire sur les rôles d'aujourd'hui (règle « @moi ») ; la grille change la
  source de la décision, pas le mécanisme [P].

### 2.5 Essais clés capables d'échouer

1. Carla change l'échéance de « Relancer le fournisseur » depuis sa copie : valeur « en attente » sur son PC, acceptée au
   point, reçue par Léa, copie de Carla à jour au tirage ; **rouge à la tête** (`FORBIDDEN`, `handlers.ts:120`).
2. Même chose pour un changement d'état (`items.transition`).
3. REV-EQ-5 (e), de bout en bout : Carla modifie hors ligne, Marc lui retire le droit, elle se reconnecte : entrée au
   dossier avec le motif « droit retiré », rien au point, copie à la valeur du point, saisie intacte au dossier.
4. Action supprimée entre-temps : même résultat, motif dit.
5. Léa change le même champ avant : conflit présenté à Carla ; « garder la mienne » aboutit ; « prendre acte » verse au
   dossier.
6. Carla tente de supprimer ou de créer depuis sa copie : refus à l'appel (« seulement ce qui la concerne ») ; forgé :
   refus au point (`sd-SRV-VERIF-c`).
7. La valeur en attente et la copie ne sont jamais montrées à un autre compte du PC, ni envoyées à l'IA (essai commun
   avec AP quand son moteur existe).
8. `-b` : Rémi rédige le brouillon et publie hors ligne : « en attente », numéro au retour ; il ne peut ni ouvrir ni
   accepter l'action proposée.
9. `-c` : Carla dépose la v3 du devis : Léa reçoit la v3 ; « Régénérer » et « Archiver » absents et refusés.
Mutations : ligne en attente non écrite (1 rouge) ; refus non versé au dossier (3 rouge) ; valeur écrite dans la copie
avant l'acceptation (3 rouge : la copie garderait la valeur refusée).

### 2.6 Estimation [H]

| Tranche | Cycles | Ce qui la fait varier |
|---|---|---|
| `sd-ECRIT-COPIE-a` | 7–11 | réutilisation du schéma de T0j (−1) ; « garder la mienne » sur une copie (+2) ; forme du contrat |
| `sd-ECRIT-COPIE-b` | 9–14 | réemploi des copies de réunion des invités (−2) ; partage d'une transcription faite sur la copie (+2) |
| `sd-ECRIT-COPIE-c` | 3–5 | gros fichiers exclus (T3d) ; reste à la mesure de T3 et T5 |
| `sd-ECRIT-COPIE-d` | 4–7 | nombre de genres créés ou supprimés depuis une copie |

### 2.7 Décision du propriétaire

**D-CH-1** (§7), **répondue le 2026-10-25** (v18.7) : « Ses éléments et réunions (Recommandé) » ; effet écrit par la
coordination : « `sd-ECRIT-COPIE-a`, `-b`, `-c` (dépôt d'un document lié compris) ; créer ou supprimer depuis une copie
après la v1. 19 à 30 cycles. » ; `-d` vient après la première version. Le dépôt de Carla (`sd-ECRIT-COPIE-c`) est compris dans chacune de ses options (v18.5 ; la v18.3
la disait « seule question qui décide du dépôt de Carla », relecture de la v18.3, minor B'2). La lecture « rien
n'est appliqué sans le serveur » ne demande pas de question (§0).

---

## 3. Sujet 3 — Points REV-EQ

### 3.1 Poste du serveur commun et démarrage sans le logiciel ; serveur physique, VM, cloud, VPS (REV-EQ-2, REV-EQ-3 ; `sd-HEBERGE`)

Décisions [D] : REV-EQ-2 « Avoir les deux cas ou c'est un serveur ou ordinateur spécifique qui reste allumé tout le temps
ou alors PC de qqn qui voit tout, ou PC réservé il faut laissé le choix selon l'infrastructure » (remplace R-48 Q-17) ;
REV-EQ-3 « renseigner un serveur physique, une vm ou un serveur du cloud, ou encore un vps » ; D-26 (aucun hébergeur
imposé).

**État réel vérifié**
1. Le lancement est refusé quand le compte du PC a ouvert un autre exemplaire du même espace (lecture stricte de
   R-48 Q-17) [V, `src/backend/modules/hosting/service.ts:283-300`, appelé à la création `:346` et au démarrage `:471`].
2. Le point lancé par l'application s'arrête avec elle (fermeture de l'entrée standard) [V, `hosting/service.ts:551`,
   `src/backend/point-admin/launcher.ts:9-10`] ; **lancé seul** (conteneur, systemd, service Windows), il ignore l'entrée
   standard [V, `launcher.ts:12`] : le démarrage sans le logiciel existe techniquement.
3. Exemples fournis, non vérifiés : `deploy/point/{Containerfile,compose.example.yaml,project-os-point.service,windows/}`
   [V, `ls`] ; état « non vérifié » écrit [V, `docs/exploitation/POINT_SYNCHRONISATION.md:12-29`] ; premier démarrage à
   la main avec une archive qui contient aussi les données propres au poste [V, même document l. 157-162].
4. Trois profils d'hébergement, tous « conçu » [V, `src/backend/modules/sync/service.ts:100-130`].
5. Jonction d'un point distant par adresse et empreinte : existante (épinglage, K) [V, même document §6].

**Ce qui manque** : (a) la règle « PC d'un compte qui voit tout, ou PC déclaré réservé » à la place du refus actuel ;
(b) un moyen, depuis le logiciel, de préparer un serveur commun pour une machine dédiée, une VM, un cloud ou un VPS
(fichiers, réglages, certificat, instructions) ; (c) un état initial **sans les données propres au poste** ; (d) un écran
qui présente les hébergements et dit « conçu, jamais essayé » tant qu'aucune recette réelle n'existe (D-26 : rien promis
sans essai). **v18.7 (D-CH-3 : « Kit d'installation (Recommandé) », seul choix coché)** : pour une machine dédiée, le
logiciel **prépare le kit** (b) et rien d'autre : il n'installe pas le service, ne crée aucun démarrage à l'ouverture de
la session Windows et ne demande aucun droit d'administrateur ; le service informatique installe le kit selon ses
instructions (service sous Windows, `systemd`, conteneur ; exemples de `deploy/point/**`). (a), (c) et (d) restent.

**Découpage** : une tranche `sd-HEBERGE` (zone O, `hosting/**` suspendue : attribution demandée, demande 19 de la fiche).
Fichiers : `src/backend/modules/hosting/**`, `src/backend/point-admin/{cli,archive}.ts`,
`src/renderer/features/hosting/HostingPage.tsx`, `deploy/point/**`, `docs/exploitation/POINT_SYNCHRONISATION.md`,
migration `hosting` (marque « PC réservé »), essais `hosting-*.test.ts`. Contrats : `contracts/api/hosting.ts` (préparer
le kit, déclarer le PC réservé) ; deux lignes de `catalog.ts` (file du registre) ; `HOSTING_PROFILES` (K, `sync/service.ts`,
texte). Dépend de : `sd-CERT` (le kit porte le certificat) ; **SAV** pour l'archive sans données du poste
(`backup/**`) ; D-CH-3. **v18.3** (relecture hostile, minor B3) : cette archive n'est portée par **aucune tranche de
SAV** [V, fiche SAV à `34932a51` : ni demande de SD, ni « données du poste »] ; or le premier démarrage d'un serveur
dédié passe par une archive déposée (`docs/exploitation/POINT_SYNCHRONISATION.md:157-162` : « une sauvegarde d'espace
contient aussi les données propres au poste […] le fichier déposé les contient » ; `src/backend/sync-server/main.ts:45`,
`openPointWorkspace(app, dataDir, env.POS_SYNC_ARCHIVE)`) ; le point les écarte au chargement (`restoreWithoutStationData`,
`authority.ts:2499`), pas le fichier. Et **SAV-1b** (« sauvegarde toujours chiffrée », ligne
`UC03.sauvegarde-toujours-chiffree`, « prévu », registre l. 325) réserve l'archive en clair aux appels imbriqués
(`hosting.createLocal`, `hosting.createPoint`) et au processus du point (`docs/chantiers/SAV-sauvegarde-export.md:207-214`,
`:334`) : un kit qui demanderait une sauvegarde en clair depuis l'écran serait refusé. Le kit produit donc son état
initial par un appel imbriqué de `hosting.*` (comme `hosting.createPoint`), sans les données du poste ; il faut pour cela
une option « sans données du poste » de l'archive (`backup/archive.ts`, zone SAV, file de `backup/index.ts` du registre
l. 608). Demande à la coordination (§9 point 8 ; fiche §3.5 demande 22) : la rattacher à une tranche de SAV, ou donner à
`sd-HEBERGE` un passage C-3 sur `backup/archive.ts` après SAV-1b.

**Risques** : droits d'administrateur sous Windows (service) (v18.7, D-CH-3 : ils sont à la charge du service
informatique qui installe le kit, jamais demandés par le logiciel ; les instructions du kit le disent) ; WinSW non
distribué par le projet (le kit dit où le prendre) ; aucune recette réelle
possible sans le matériel ni l'accord de dépense du propriétaire (REV-EQ-5 (b)) : la tranche finit « conçu, testé sous
Linux » ; jeton d'amorçage à ne jamais écrire dans un fichier lisible par d'autres ; **archive d'état initial** (v18.3) :
sans tranche de SAV ni passage, le kit ne peut produire qu'une sauvegarde complète, qui porte les données du poste
(enregistrements, transcriptions, choix locaux) et que SAV-1b refusera en clair depuis l'écran.

**Essais clés** : (1) un compte qui voit tout lance le point même avec un autre exemplaire de l'espace ; un compte qui ne
voit pas tout, sur un PC non déclaré réservé, est refusé avec un message ; **rouge à la tête** (règle actuelle) ;
(2) le kit produit les fichiers attendus, sans jeton d'amorçage en clair ni donnée propre au poste dans l'état initial
(v18.3 : y compris après SAV-1b : l'état initial est produit par un appel imbriqué, jamais par une sauvegarde en clair
demandée depuis l'écran ; rouge si l'archive déposée contient une table de `stationTables`) ;
(3) le kit démarre seul par Node sous Linux et un poste le rejoint par adresse et empreinte (comme
`point-package.test.ts`) ; (4) fermer l'application ne l'arrête pas ; (5) l'écran ne dit jamais « vérifié » sans recette ;
(6) (v18.7, D-CH-3) aucune action de l'écran d'hébergement ni de `point-admin` n'installe un service, ne demande
d'élévation de droits, ni n'écrit un démarrage à l'ouverture de session (tâche planifiée, clé de démarrage, dossier de
démarrage) : garde, rouge si l'une apparaît.

**Estimation [H] : 6 à 9 cycles** (option (1) de D-CH-3, seule recommandée ; **v18.7 : seule retenue**, kit seul : chiffre
inchangé, c'était déjà celui du kit), dont environ 1 pour l'archive sans données du
poste faite par `sd-HEBERGE` en passage C-3 sur `backup/archive.ts` (v18.3 ; à défaut d'une tranche de SAV). Varie :
archive fournie par une tranche de SAV −1 (hors de ce chiffrage, chez SAV ; v18.7 : transmise à SAV le 2026-10-25,
`REP-20261025-INTEGRATION-NUIT.md` §3, point 22, tranche non inscrite dans la fiche SAV à `db2dc845` [V, `grep`] [O]).
(Historique, v18.5 : « ajout de l'option (2) de D-CH-3 (service installé par le logiciel) +2 à +3 ; ajout de l'option
(3) (démarrage à l'ouverture de session) +1 » ; v18.7 : non retenues, ces ajouts ne sont plus possibles.)

**Décision** : **D-CH-3** (§7) ; **répondue le 2026-10-25** (v18.7) : « Kit d'installation (Recommandé) » (seul choix
coché).

### 3.2 Un jeton par PC, retirable (REV-EQ-4 ; `sd-JETON-PC`)

Décision [D] : REV-EQ-4 « Plusieurs PC par personne » ; lecture de la coordination : un jeton par PC, chacun retirable ;
remplace « un jeton par compte » (CH-97, jamais inscrite au registre).

**État réel vérifié**
1. Émettre un jeton révoque tous les autres jetons du compte [V, `authority.ts:2404-2406`] ; la révocation vise tout le
   compte [V, `authority.ts:2465-2483`] ; routes `/v1/tokens`, `/v1/tokens/revoke` réservées au jeton d'amorçage [V,
   `src/backend/sync-server/server.ts:222-223`].
2. Un jeton ne porte ni nom ni PC ; les nœuds sont rattachés au compte, pas au jeton [V, `authority.ts:68-111`] ; plafond
   de 16 nœuds par compte [V, `authority.ts:120`].
3. Les conflits se jugent **par nœud** : deux PC d'un même compte se voient déjà comme deux postes [V,
   `authority.ts:853-863`].
4. Écran : émission et révocation par compte dans l'assistant de mise en place (zone P) [V,
   `src/renderer/features/team-setup/PromoteWizard.tsx:184-199`] ; contrats `sync.issueAccountToken`,
   `sync.revokeAccountToken` [V, `src/core/contracts/api/sync.ts:495-497` sur la branche SD ; `:415-417` à `976bcdce` et
   `70102898`, corrigé le 2026-10-24].
5. Essai qui fige l'ancienne règle : « émission administrative : le jeton sortant en grâce est révoqué sur-le-champ » [V,
   `tests/integration/sync-jetons-b16.test.ts:244`].

**Ce qui manque** : jeton nommé (« portable de Léa »), émis sans couper les autres ; liste des PC d'un compte (nom,
émission, échéance, dernière synchronisation) ; retrait d'un seul PC ; nœud lié au jeton qui l'a inscrit (un PC retiré ne
peut pas être repris par un autre jeton du même compte) [P] ; essais à deux PC d'un même compte.

**Découpage** : une tranche `sd-JETON-PC` (K, zone SD ; écran en zone P par C-3). Fichiers : `sync-server/{authority,server}.ts`,
`sync/service.ts` (nom du PC à l'inscription), `features/team-setup/PromoteWizard.tsx` et l'écran des membres,
`sync-jetons-b16.test.ts` (réécrit), essai nouveau `sync-jetons-par-pc.test.ts`. Contrats : `contracts/api/sync.ts`
(nom à l'émission, identifiant de jeton au retrait, liste) ; `core/sync/protocol.ts` (routes) ; une ligne de `catalog.ts`
pour la liste (file du registre). Format du fichier des jetons : champs additifs (un point ancien les ignore). Dépend de :
validation du chiffrage ; rang sur `authority.ts` après `sd-SRV-VERIF-b`.

**Risques** : régression de sécurité (un jeton qu'on croit coupé reste valable) ; lecture des fichiers de jetons des
versions précédentes ; liaison nœud ↔ jeton qui couperait une installation existante (grand-père à prévoir).

**Essais clés** : (1) Léa reçoit un jeton pour le bureau puis un pour le portable : les deux synchronisent ; **rouge à la
tête** ; (2) retirer le portable : il est refusé avec un message, le bureau continue ; (3) le nœud du portable retiré
n'est pas utilisable par le jeton du bureau ; (4) même champ changé hors ligne sur ses deux PC : conflit présenté au
second ; (5) rotation et grâce de 30 s par PC ; (6) compte désactivé : tous ses PC refusés ; (7) fichier de jetons
ancien lu, PC « sans nom » ; (8) plafond de 16 PC gardé.

**Estimation [H] : 4,5 à 7 cycles** (v18.7 : D-CH-4 répondue, option 1 : retrait par la personne elle-même compris, +0,5
à +1, route authentifiée par son propre jeton ; v18.5 : 4 à 6, l'ajout compté à part). Varie : écran de la zone P.
Essai ajouté (v18.7) : (9) Léa retire son portable depuis son PC de bureau, avec son propre jeton : le portable est
refusé, le bureau continue ; elle ne peut pas retirer le PC d'un autre compte (refus) ; l'administrateur retire tout PC.

**Décision** : **D-CH-4** (§7) ; **répondue le 2026-10-25** (v18.7) : « Admin et la personne (Recommandé) ».

### 3.3 Certificat créé depuis le logiciel (REV-EQ-5 (d) ; `sd-CERT`)

Décision [D] : REV-EQ-5 (d), acté : « Marc clique « Créer le certificat », l'empreinte s'affiche » ; « la licence du
composant utilisé est évaluée avant ».

**État réel vérifié** : le logiciel **lit** un certificat et vérifie sa clé, et calcule l'empreinte [V,
`src/backend/point-admin/certificate.ts:10-38`] ; il ne sait pas en **créer** : l'écran demande les chemins d'un
certificat et d'une clé [V, `HostingPage.tsx:211-218`] ; la fabrication passe par OpenSSL
(`deploy/point/generer-certificat.sh`) [V] ; aucune bibliothèque X.509 dans les dépendances [V, `package.json`] ;
`point-admin` sait `empreinte`, pas `certificat` [V, `point-admin/cli.ts:6-8`].

**Conception [P]** : un petit encodeur interne du certificat autosigné (structure ASN.1 et DER, clé et signature par
`node:crypto`, nom DNS ou adresse IP, usage serveur), **sans dépendance** donc sans question de licence ; à défaut, une
bibliothèque à évaluer avant adoption (licence, activité, sécurité) [N : aucune évaluée ici]. Bouton « Créer le
certificat » dans l'écran d'hébergement, empreinte affichée et copiable ; commande `point-admin certificat <nom>` pour un
serveur sans l'application ; clé en droits restreints (0600 ; ACL sous Windows, CH-102) ; validité longue, l'épinglage
n'en dépend pas (`POINT_SYNCHRONISATION.md` §6).

**Découpage** : une tranche `sd-CERT` (zone O, demande 19). Fichiers : `point-admin/{certificate,cli}.ts`,
`hosting/service.ts`, `HostingPage.tsx`, essai nouveau `hosting-certificat-cree.test.ts`. Contrats :
`contracts/api/hosting.ts` (créer le certificat) ; une ligne de `catalog.ts`. Dépend de : attribution de `hosting/**`.

**Risques** : erreur d'encodage (parade : relu par `X509Certificate`, `checkPrivateKey`, OpenSSL quand il est présent,
et une vraie connexion TLS) ; clé laissée lisible ; nouvelle empreinte à ressaisir sur chaque PC si l'on recrée le
certificat.

**Essais clés** : (1) certificat et clé créés sans OpenSSL ; `checkCertificatePair` les accepte ; empreinte affichée
égale à `certificateSha256` ; **rouge à la tête** (aucune fonction) ; (2) point en HTTPS avec ce certificat : bonne
empreinte → inscription, mauvaise → refus, rien envoyé ; (3) nom DNS et adresse IP présents ; (4) clé jamais dans
l'espace ni dans une sauvegarde d'espace ; (5) `point-admin certificat` donne le même résultat.

**Estimation [H] : 2 à 4 cycles.** Varie : bibliothèque au lieu de l'encodeur interne (+1, évaluation de licence).
**Décision** : aucune (le composant interne n'appelle pas d'avis de licence).

**Refus du serveur au dossier de récupération** (REV-EQ-5 (e)) : traité au sujet 2 (`sd-ECRIT-COPIE-a`, essai 3) et par
T1c (réalignement) ; aucune tranche de plus.

### 3.4 Première version allégée et chiffrée des documents en équipe (REV-EQ-5 (c)), avec le dépôt par l'intervenante (REV-DR-10)

Décision [D] : REV-EQ-5 (c), acté : « la coordination vous présente une première version allégée et chiffrée (ce qui
pourrait venir après la sortie) ; D-SD-0 reste la cible et rien n'est retiré sans votre accord ». Demande de la
coordination : dire si le dépôt d'un document lié par l'intervenante depuis son PC en fait partie
(`domaine-D-2026-10-20.md:423-424`).

**Découpe proposée [P]** (valeurs du §6 de la fiche, sommes refaites par script ; **v18.3** (relecture hostile, majeur
B1) : le dépôt de Carla n'est plus dans cette découpe : il relève de D-CH-1 seule ; le coût « avant la sortie » tout
compris est au §7, fin) :

| Bloc | Tranches | Cycles [H] |
|---|---|---|
| Socle d'équipe (sert aussi aux réunions, jalons, refus ; non documentaire) | T1c (intégrée, 0), T1d, T0, T0k, T0p, T0r, T0n, T0j, T0m, T6r | 25–39 (v18.5 : T1c intégrée ; v18.3 : 32–48) |
| Documents allégés, avant la sortie (fiche) | `sd-FUITE-PC`, T2, T3, T3v, T3b, T3c, T3e, T5, T8, T10 | 50–74 (v18.3 : `sd-FUITE-PC` 3–5 ; v18.2 : 50–73 ; v1 : 49–72) |
| Documents allégés, avant la sortie (nouveau) | `sd-DOC-ECRAN` | 2–4 (v18.3 ; v18.2 : 5–9 avec `sd-ECRIT-COPIE-c`) |
| **Total avant la sortie (documents en équipe)** | | **77–117** (v18.5 : T1c à 0 ; v18.3 : 84–126 ; v18.2 : 87–130, dépôt de Carla compris ; v1 : 86–129) |
| Après la sortie (D-SD-0 reste la cible) | T3d, T4, T4p, T7, T9, T11, T13 | 47–65 |

Ce qu'on attend en différant (limites écrites) : **T3d** — un fichier de plus de 128 Mio reste sur son PC avec un message
(déjà la règle d'attente de D-SD-5) ; **T4, T4p** — les modèles restent sur le PC qui les a importés : on y génère, les
autres reçoivent les versions générées ; **T7** — packs d'éléments propres à chaque PC ; **T9** — disposition de l'écran
propre à chaque PC ; **T11** — pas d'affichage « Léa modifie ce document », deux versions faites en même temps restent
signalées (T3) ; **T13** — pas de connecteur de coédition (il attend aussi l'avis juridique). Gardés avant la sortie :
**T3e** (sans lui, un espace de plus d'environ 1 Gio de documents ne peut plus accueillir un PC) et **T8** (sans lui, un
import fait sur un PC n'arrive pas chez les autres) ; **T3b** et **T3c** (avertissement des macros, D-SD-6 ; travail non
accepté, D-SD-9). **Le dépôt de Carla** (sans lui, REV-DR-6 et REV-DR-10 ne s'appliquent pas aux documents liés : Carla
devrait passer par un PC qui détient le document, ce que `sd-PC-COLLEGUE` interdit) est réglé par **D-CH-1** (v18.3 ;
v18.5 : il est compris dans chacune de ses options, la v18.3 la disait « la seule question qui en décide » ; ses
prérequis y sont écrits).

**Décision** : **D-CH-2** (§7), sans le dépôt de Carla (v18.3) ; **répondue le 2026-10-25** (v18.7) : « Version allégée
(Recommandé) ». **Ordre** (v18.7 ; fiche §3.1 et §3.2) : T3e, gardée, « dépend de T3d (reprise) » et T3d passe après la
sortie : T3e lit chaque fichier entier (borne actuelle de 128 Mio) et reprend **au fichier** après une coupure ou un
redémarrage ; la reprise à l'octet vient avec T3d [P] ; T10 (preuve d'assemblage) avant la sortie sans le transfert de
500 Mio avec coupure, qui passe à la preuve de l'après-sortie ; T5 passe avant T4 sur `authority.ts` (seule la file du
fichier les liait) ; chiffres inchangés [H].

---

## 4. Sujet 4 — Message clair sur le PC d'un collègue (REV-DR-12 (b) ; `sd-PC-COLLEGUE`)

Décision [D] : REV-DR-12 (b), acté : « Carla ouvre son compte sur le PC de Marc : elle voit ses actions, ne modifie rien,
et lit un message clair (« faites-le depuis votre PC ») » (`equipe-2026-10-20.md:331`).

**État réel vérifié**
1. Sur un PC d'équipe, les envois ne partent que pour le **titulaire confirmé du jeton** : `sendingHolder` [V,
   `src/backend/modules/sync/service.ts:838-852`] ; `const mine = rows.filter((r) => sender !== null && r.account_id ===
   sender)` [V, `sync/service.ts:2676`]. Les écritures d'un autre compte restent « en attente (autre compte ou ancien
   nœud) » [V, `sync/service.ts:3137`].
2. **Rien ne les refuse à l'appel** : seul le module des droits fournit un contrôle d'appel (`guardApi`) [V,
   `src/backend/modules/types.ts:742`, `grep`] et il ne regarde pas le titulaire du jeton. D'où le constat : la saisie de
   Carla est acceptée et ne part jamais [V de la coordination, `droits-themes-2026-10-20.md:208`, `:290`].
3. Les copies partielles ne sont déjà rendues qu'au titulaire [V, `sync/copies.ts:9-18`] ; les lectures à la demande
   auprès du point aussi (`requireTokenHolder`) [V, `sync/service.ts:1699-1705`].
4. Les écritures des documents ne sont pas captées (module sans réplication) : elles restent sur le PC où elles sont
   faites ; le risque d'auteur sur un PC partagé est `sd-FUITE-PC` (fiche §3.1).
5. **Rencontre avec `sd-FUITE-PC`** (v18.3, relecture hostile, minor B3) : `sd-FUITE-PC` décide « peut écrire » sur les
   seuls droits (fiche §3.1, (a)) et rend alors à Carla, sur le PC de Marc, la copie de travail et la marque
   d'ouverture ; `sd-PC-COLLEGUE` refusera ensuite tout dépôt de Carla sur ce PC (essai (6)) : elle ne pourrait jamais
   déposer son travail, seul Marc le pourrait, à son nom, avec la mention.

**Ce qui manque [P]** : en mode équipe, quand le titulaire du jeton est confirmé et que le compte choisi est un autre,
**refus à l'appel** de toute écriture des données de l'espace (nature écriture ou administration, hors méthodes
« toujours » et propres au poste, jamais pour un rejeu), avec le message « Ce PC est relié au serveur commun par le
compte « Marc » : vos modifications n'en partiraient pas. Faites-les depuis votre PC. » ; bandeau à l'écran ; boutons de
modification absents ; les écritures déjà en attente d'un autre compte restent présentées et versables au dossier par la
personne. Titulaire non confirmé, mode individuel, compte titulaire : inchangés. **v18.3** : sur ce PC, « Ouvrir pour
modifier » rend à Carla la **consultation** (dernière version en lecture seule, raison `cannot-write`), jamais la copie de
travail ni la marque : « peut écrire » de `pathToOpen` (`sd-FUITE-PC`, (a)) comprend la règle de cette tranche.

**Découpage** : une tranche `sd-PC-COLLEGUE` (K, zone SD). Fichiers : `sync/{index,service}.ts` (contrôle d'appel du
module `sync`, par le contrat `guardApi` existant), un écran de `features/sync/**` (bandeau), essai nouveau
`sync-pc-collegue.test.ts` ; v18.3 : `documents/service.ts` (`pathToOpen`, lecture du titulaire confirmé du jeton par
un port ou en SQL, au choix du constructeur), à son tour dans la file de ce fichier, après `sd-FUITE-PC`. Contrats : aucun si `guardApi` suffit ; sinon un champ additif de `SyncStatus` pour le
bandeau (`contracts/api/sync.ts`, COORD) — point de contrat à voir avec la coordination, comme le dit la fiche. Dépend
de : T1c (même `sync/service.ts`) ; **pas** de `sd-JETON-PC` : le titulaire par PC existe déjà [V, point 1].

**Risques** : bloquer un chemin légitime (rejeu reçu, dossier de récupération, réglages du poste) ; PC qui héberge le
serveur commun utilisé par d'autres comptes ; message mal compris.

**Essais clés** : (1) PC de Marc, Carla choisie : `items.update` refusé avec le message ; **rouge à la tête** (accepté,
jamais envoyé) ; (2) Carla lit ses actions ; (3) réglages du poste et dossier de récupération permis ; (4) une écriture
de Carla faite sur son PC et reçue du point s'applique sur le PC de Marc ; (5) Marc, mode individuel, titulaire non
confirmé : inchangés ; (6) une écriture de document par Carla sur ce PC est refusée aussi ; (7) bandeau et boutons
absents (essai d'écran) ; (8) (v18.3) PC de Marc, Carla choisie, document qu'elle peut modifier : « Ouvrir pour
modifier » rend la consultation, aucune marque écrite ; rouge si `pathToOpen` ne lit que les droits. Mutation : garde des
rejeux retirée → (4) rouge ; lecture du titulaire retirée de `pathToOpen` → (8) rouge.

**Estimation [H] : 2 à 3,5 cycles** (v18.3 : +0,5 au haut de la fourchette pour `pathToOpen` et l'essai (8) ; v18.2 : 2 à
3). Varie : +1 si la coordination veut ce refus dans `access/service.ts` (file d'UC08) plutôt que dans le module `sync`.
**Décision** : aucune.

---

## 5. Rappels : `sd-FUITE-PC` et `sd-DOC-ECRAN` (même écran)

- **`sd-FUITE-PC`** (REV-DO-3 (d)) : conçue et chiffrée par la fiche (§3.1) ; cause vérifiée [V, relu ici :
  `documents/service.ts:2201-2229` rend la copie de travail avec `readOnly: false` sans regarder le droit ; la version
  est inscrite au nom du compte qui relève, `:1627`]. (Corrigé le 2026-10-24) **reconçue par la v18.2 de la fiche selon
  Q-SD-24** (relecture de la v18.1 refusée sur sa correction) ; **v18.3** : marque d'ouverture bornée (relecture de la
  v18.2, majeur A1), entrée de `sync/recovery-fields.ts` (minor A3) : S, **3 à 5 cycles** [H] (v18.2 : 3 à 4 ; v1 : 2
  à 3).
- **`sd-DOC-ECRAN`** (REV-DO-3 (e), (f), (g)) : (e) boutons de modification absents pour qui ne peut pas modifier
  (aujourd'hui selon l'état du projet seulement [V, `src/renderer/features/documents/DocumentView.tsx:189`, `:222-224`,
  `:262-275`] ; même moyen que `ItemEditor.tsx:102-106`, `permissionFor`) ; (f) copie temporaire restée après un export
  ou un aperçu signalée (seul l'export XLSB porte `warnings` [V, `documents/office-export.ts:37`, `:66`,
  `contracts/api/documents.ts:694`]) ; (g) OneNote illisible sous Windows signalé sur demande, liste « Modifié hors
  application ». Fichiers : FORMATS, `features/documents/**`, `documents/**`, `contracts/api/documents.ts` (`warnings`
  additif, COORD). Dépend de `sd-FUITE-PC` (même écran, même passage de `documents/service.ts`). Essais : Olga ne voit que
  « Consulter » ; Carla ne voit ni « Régénérer » ni « Archiver » ; avertissement après un export PDF qui laisse une copie
  temporaire ; OneNote : un seul message, sur demande. **Estimation [H] : 2 à 4 cycles.** Décision : aucune.

---

## 6. Ordre de passage et files du registre

Règle du registre (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`, « Fichiers partagés entre sessions ») : une
tranche ne commence sur un fichier de la table qu'après l'intégration de la précédente. Propositions [P], à inscrire par
la coordination au moment A de chaque tranche. **v18.3** (relecture hostile, minor B2) : files reprises du registre à la
tête de l'intégration, **`34932a51`** (identique au registre de la branche SD à `0a75f449`, `diff` vide) ; numéros de
ligne de ce commit ; la v18.2 citait les lignes de `976bcdce` (l. 574, 576, 578, 582) sans commit et omettait des
passages inscrits depuis.

**v18.7 (registre à `db2dc845`, `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`)** [V, lecture] : `documents/service.ts`
(l. 600) : `uc08-REGEN` (**intégrée** `c0e0344e`) → `uc08-REGEN-f` (**intégrée** `4b6057c5`, l. 792) → `sd-FUITE-PC` (en
construction, fiche §3.5) → « les autres tranches de SD dans l'ordre de sa fiche » (`sd-PC-COLLEGUE`, `sd-DOC-ECRAN`,
T2…) ; `uc08-REGEN-P` à son tour, après PIL-V ; `recovery-fields.ts` (l. 599) : `sd-T1c` (intégrée) → `sd-FUITE-PC` →
`cf-CF-Tb` (DT-1) → `ap-T15` → `ap-T14` ; `catalog.ts` (l. 595) : `ap-T17`, `sd-T1c` (intégrées) → `cf-CF-Tb` → `uc08-RJ`,
puis « à leur tour » : les lignes de `sd-JETON-PC`, `sd-CERT` et `sd-HEBERGE` s'y inscrivent à leur moment A, après le
contrat de la grille ; `uc08-LIRE`, prérequis de `sd-SRV-VERIF-a`, n'est pas intégrée (l. 773). Les rangées ci-dessous
restent celles de `34932a51` (historique) ; l'ordre de la session est au §3.3 de la fiche (v18.7).

| Fichier | File actuelle (registre ou fiche) | Rang proposé pour les tranches chiffrées |
|---|---|---|
| `src/backend/sync-server/authority.ts` (zone SD) | T6b, T3a intégrées → T0r → T0n → T3 → … (fiche §3.2) ; registre à `34932a51`, l. 602 : `uc08-FIP-a` (`documents/{index,managed}.ts`) et `uc08-FIP-b` (`authority.ts`) « y prennent leur tour, attribution C-3 avec SD […] leur rang est inscrit ici au moment A de chacune » | `sd-SRV-VERIF-b` → `sd-JETON-PC` → (T0r…) ; `sd-SRV-VERIF-c` après la grille ; `sd-ECRIT-COPIE-b` après T0m ; `sd-SRV-VERIF-d` avec ou après T3 ; `uc08-FIP-b` rangée au moment A, une à la fois |
| `src/backend/sync-server/server.ts`, `core/sync/protocol.ts` | K | `sd-SRV-VERIF-b` (genre de conflit) → `sd-JETON-PC` (routes) |
| `src/backend/modules/access/service.ts` | registre à `34932a51`, l. 596 : `uc08-FRR` → `uc08-FIP-a` → `uc08-RO-2` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-FIP-b` (si elle touche ce fichier) → `uc08-T2a` ; puis `sd-T4` à son moment A ; **2026-10-23** : après `uc08-RO-2`, `pil-PIL-V` (« fonction unique « lit chaque élément vivant du projet » », port pour REGEN) et la correction de `history.list` (D-SEC-5, attribuée à UC08) « à leur tour » ; `uc08-LIRE` à inscrire (fiche UC08) | aucune tranche chiffrée n'y écrit [P] ; `sd-SRV-VERIF-a` attend `uc08-LIRE` ; la règle de la grille y est posée par UC08 |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` | registre à `34932a51`, l. 594 : `ap-T17` (intégrée) → `sd-T1c` (v18.5 : **intégrée** `bf4ba3da`, l. 594 à `9cb46cde`) → `uc08-RJ` ; puis « à leur tour » les tranches d'UC08 et d'AP ; **2026-10-23** : `SAV-2`, `sec-SEC-2a-cat` (après `SEC-2a`) et `pil-PIL-CR-2` « à leur tour », dans l'ordre de leur moment A | `sd-JETON-PC`, `sd-CERT`, `sd-HEBERGE` (une ligne chacune) à leur moment A, après le **contrat de la grille** (qui réécrit ce fichier), à leur tour parmi ces tranches |
| `src/backend/modules/sync/service.ts` | T3a-f (intégrée) → T1c (intégrée `bf4ba3da`, v18.5) → (T1s) → T0 → … | `sd-PC-COLLEGUE` après T1c (et T1s si elle existe) ; `sd-ECRIT-COPIE-a` après T0j si elle réemploie son schéma |
| `src/backend/modules/core/handlers.ts` (COORD) | — | `sd-ECRIT-COPIE-a` (branche « copie », C-3) |
| `src/backend/modules/types.ts`, `src/core/contracts/api/sync.ts` (COORD, commit de contrat) | T1c (contrat `5c63a0f`, intégré par `bf4ba3da`), T0… | `sd-SRV-VERIF-b`, `sd-JETON-PC`, `sd-ECRIT-COPIE-a`, `-b`, `-d` : un commit de contrat en tête de chacune (§2.12 de la fiche) |
| `src/backend/modules/documents/service.ts`, `DocumentView.tsx`, `DocumentsTab.tsx` | aucune rangée au registre à `34932a51` (cession demandée, fiche §3.5 demande 13 ; v18.5 : REGEN intégrée `c0e0344e`, toujours aucune rangée à `9cb46cde`) ; fiche §3.2 : `uc08-REGEN` (poussée `5b62df41`, finitions `-f`) → `sd-FUITE-PC` → `sd-DOC-ECRAN` → T2 → T3 … | inchangé ; `sd-PC-COLLEGUE` (`pathToOpen`, v18.3) après `sd-FUITE-PC` ; `sd-ECRIT-COPIE-c` après T5 |
| `src/backend/modules/hosting/**`, `HostingPage.tsx`, `point-admin/**`, `deploy/point/**` (zone O, suspendue) | T3d (O) | attribution (demande 19), puis `sd-CERT` → `sd-HEBERGE` ; T3d ensuite |
| `src/renderer/features/team-setup/**` (zone P) | — | `sd-JETON-PC` (C-3 avec P) |
| `tests/unit/migrations-frozen.test.ts` (COORD) | une intégration à la fois | entrées de `sd-HEBERGE` (marque « PC réservé ») et `sd-ECRIT-COPIE-a` (table en attente) |
| `src/backend/modules/sync/recovery-fields.ts` | registre à `34932a51`, l. 598 : `sd-T1c` (v18.5 : **intégrée** `bf4ba3da`) → `ap-T15` → `ap-T14` (R-INV) ; « les tranches de SD qui y ajoutent leurs champs après `sd-T1c` […] s'inscrivent ici à leur moment A, à leur rang » | v18.3 : **`sd-FUITE-PC`** (une entrée « sans effet répliqué » pour `documents.pathToOpen`, fiche §3.1 (g bis)) après `sd-T1c`, à son rang (fiche §3.5 demande 21) ; `sd-ECRIT-COPIE-a` et `-b` s'y inscrivent si elles classent des méthodes ou des champs de plus |
| `src/backend/modules/backup/archive.ts`, `backup/index.ts` (zone SAV) | registre à `34932a51`, l. 608 (qui nomme `backup/index.ts` et `contracts/api/backup.ts` ; v18.5 : `backup/archive.ts`, en zone SAV, n'a pas de file propre au registre) : `SAV-1` → `SAV-1b` → `SAV-2` → … | v18.3 : option « sans données du poste » de l'archive pour `sd-HEBERGE` : tranche de SAV, ou passage C-3 de `sd-HEBERGE` après `SAV-1b` (demande ; §9 point 8) |

**Dépendances avec les autres sessions** : **UC08** — `uc08-LIRE` (prérequis de `sd-SRV-VERIF-a`), `uc08-REGEN` (avant
`sd-FUITE-PC`), la construction de la grille (prérequis de `sd-SRV-VERIF-c`), `uc08-FIP-b` (rang sur `authority.ts`) ;
la règle de `partial-write.ts` et RO-2 deviennent caduques avec REV-DR-9 (révision de leur fiche ; la fiche UC08 v18 retire
la règle et garde `EXTRACTION_SEND`, `1dd06a78`, l. 457 ; corrigé le 2026-10-24). **AP** — garde et message « pas d'IA
sur une copie partielle » dans le moteur ; essai commun avec `sd-ECRIT-COPIE-a`. **CF** — les écritures des connecteurs
passeront par le point (D-CF-6, CF8) : l'inventaire de `sd-SRV-VERIF-a` les classe « en attente de capture » jusque-là.
**SEC** — import d'un dossier par domaine (REV-DR-11) et correctif d'`importFile` sur `documents/service.ts` (rang à
leur moment A) ; Journal de l'espace (hors de ce chiffrage). **SAV** — archive d'état initial sans données du poste pour
`sd-HEBERGE`, qu'aucune tranche de SAV ne porte (v18.3, §9 point 8). **COORD** — contrat de la grille, commits de
contrat, entrées de migration, rangs du registre, demande 19.

Lignes de fonctions proposées au registre (reprises du §3.4 de la fiche) : `UC42.serveur-verifie-tout` (K,
`sd-SRV-VERIF`), `UC42.ecriture-depuis-copie` (K, FORMATS, `sd-ECRIT-COPIE`), `UC42.pc-collegue` (K, `sd-PC-COLLEGUE`),
`UC42.jeton-par-pc` (K, `sd-JETON-PC`), `UC42.hebergements-choix` et `UC42.certificat-logiciel` (selon la demande 19),
`UC26.ecran-documents-droits` (FORMATS, `sd-DOC-ECRAN`).

---

## 7. Décisions du propriétaire repérées (formulées ; **v18.7 : posées et répondues le 2026-10-25**)

**v18.7** : posées par la coordination le 2026-10-25 ; chaque réponse est recopiée mot pour mot sous sa question (section
« Décisions du propriétaire du 2026-10-25 », en tête). Le texte des questions est celui qui a été préparé (historique) ;
`DECISIONS.md:368-372` en garde une forme abrégée (colonne « Question (abrégée) »).

À présenter par la coordination, après validation de ce chiffrage. Chaque question est écrite pour être lue telle quelle.

**D-CH-1 — Quand on ne voit qu'une partie d'un projet, que peut-on modifier depuis son propre PC dès la première
version ?** (suite de REV-DR-9, « coût à chiffrer » ; ce qui n'est pas retenu vient après la première version ;
**v18.5** (relecture de la v18.3, minor B'2) : **le dépôt de Carla est compris dans chaque option** (consigne de la
coordination : l'inclure ou dire qu'il en est exclu, `docs/revue/domaine-D-2026-10-20.md:423-424` ; REV-DR-6, REV-DR-10) ;
la v18.3 la disait « seule question sur le dépôt de Carla »)
- *Exemple* : Carla fait avancer « Relancer le fournisseur » ; Rémi rédige et publie le compte rendu du comité du
  12 mars ; Carla dépose la nouvelle version du devis ; Rémi voudrait aussi créer la réunion d'avril.
1. **Ses éléments, ses réunions et le dépôt d'un document lié ; créer ou supprimer depuis une copie viendra après la
   première version (recommandé).** Rémi demande à Léa de créer la réunion d'avril, puis il la prépare depuis son PC.
   Coût : `sd-ECRIT-COPIE-a`, `-b`, `-c` : **19 à 30 cycles** [H].
2. **Tout ce que la grille marque « Modifier », création et suppression comprises** (REV-DR-9 à la lettre). Rémi crée la
   réunion d'avril depuis son PC. Coût : **23 à 37 cycles** [H] (`-d` en plus).
3. **Ses éléments et le dépôt d'un document lié seulement ; les réunions de Rémi après la première version.** Rémi
   rédige le compte rendu depuis un PC qui voit tout le projet. Coût : **10 à 16 cycles** [H].
- *Ce que coûte le dépôt de Carla, avec ce qu'il demande* (v18.3, relecture hostile, majeur B1) : le dépôt lui-même
  (`sd-ECRIT-COPIE-c`) coûte 3 à 5 cycles, mais il ne se construit qu'avec ses prérequis : faire avancer ses éléments
  depuis sa copie (`sd-ECRIT-COPIE-a`, 7 à 11, compris dans les options 1 à 3), le serveur qui vérifie tout
  (`sd-SRV-VERIF-a`, `-b`, `-d`, 5 à 9, comptés au tableau ci-dessous, bloc « serveur ») et les documents en équipe (T3,
  T3v, T5, comptés dans D-CH-2) ; prérequis hors des documents en équipe : **12 à 20 cycles** ; dépôt et prérequis :
  **15 à 25**.
- *Sans le dépôt de Carla* (v18.5, pour la coordination ; non proposé tel quel au propriétaire) : ses éléments et ses
  réunions, le dépôt après la première version (`sd-ECRIT-COPIE-a` et `-b`) : **16 à 25 cycles** [H] ; la coordination
  peut l'ajouter comme option (4) si elle veut laisser au propriétaire le choix d'exclure le dépôt.
- **Réponse du propriétaire (2026-10-25)**, mot pour mot : « Ses éléments et réunions (Recommandé) » ; effet écrit par la
  coordination : « `sd-ECRIT-COPIE-a`, `-b`, `-c` (dépôt d'un document lié compris) ; créer ou supprimer depuis une copie
  après la v1. 19 à 30 cycles. »

**D-CH-2 — Documents en équipe : que garde-t-on pour la sortie ?** (REV-EQ-5 (c) ; rien n'est retiré sans votre accord ;
v18.3 : le dépôt de Carla n'est plus dans cette question ; v18.5 : il est dans chaque option de D-CH-1)
- *Exemple* : Léa importe le modèle du CDC sur son PC ; avec la version allégée, Bruno reçoit le CDC généré par Léa,
  l'ouvre et dépose sa version 2, mais il ne peut pas régénérer le CDC sur son propre PC tant que les modèles ne
  voyagent pas.
1. **Version allégée (recommandé)** : socle d'équipe, documents synchronisés et validation, copie de travail, macros
   signalées, travail non accepté, espaces de plus de 1 Gio, fichier remis à la demande, imports, écran Documents selon les
   droits. Avant la sortie : **77 à 117 cycles** (v18.5 : T1c intégrée ; v18.3 : 84 à 126) ; après : gros fichiers, modèles qui voyagent, packs, disposition de
   l'écran, « Léa modifie ce document », connecteur de coédition (**47 à 65 cycles**).
2. **Tout D-SD-0 avant la sortie** : **124 à 182 cycles** (fiche, plus l'écran Documents ; v18.3 : 131 à 191).
(v18.2, historique : options « dépôt de Carla compris » 87 à 130, « sans le dépôt de Carla » 84 à 125, « tout D-SD-0 »
134 à 195 ; recouvrement avec D-CH-1 relevé par la relecture hostile, majeur B1.)
- **Réponse du propriétaire (2026-10-25)**, mot pour mot : « Version allégée (Recommandé) » ; effet écrit par la
  coordination : « 77 à 117 cycles avant la sortie ; gros fichiers, modèles qui voyagent, packs, présence, coédition après
  (47 à 65). »

**D-CH-3 — Sur une machine dédiée allumée en permanence, quelles façons de démarrer le serveur commun sans le logiciel
faut-il proposer ?** (REV-EQ-2 : « il faut laissé le choix selon l'infrastructure » ; REV-EQ-3 ; **v18.3** (relecture
hostile, minor B4) : **plusieurs réponses possibles** ; chaque façon retenue est proposée à l'administrateur, qui choisit
selon son infrastructure ; la v18.2 se lisait comme un choix unique)
- *Exemple* : la mairie installe le serveur commun sur une machine virtuelle du service informatique ; personne n'ouvre
  Project OS dessus. Une petite association, elle, garde allumé un vieux PC sous Windows, sans service informatique.
- Dans tous les cas, l'administrateur peut aussi faire tourner le serveur sur le PC d'un compte qui voit tout, ou sur un
  PC réservé (REV-EQ-2) : c'est le socle de `sd-HEBERGE`, compté dans chaque coût ci-dessous.
1. **Un « kit d'installation » préparé par le logiciel** (fichiers du serveur, réglages, certificat, instructions pas à
   pas), que le service informatique installe comme service, sur un serveur physique, une machine virtuelle, un serveur
   en ligne ou un VPS ; le logiciel ne demande aucun droit d'administrateur (**recommandé**, toujours proposé). Coût :
   **6 à 9 cycles** [H] (socle compris).
2. **En plus, l'installation du service par le logiciel sur ce PC Windows** : un administrateur du PC est nécessaire à
   l'installation et à chaque mise à jour. Coût de l'ajout : **+2 à +3 cycles** [H].
3. **En plus, le démarrage à l'ouverture de la session Windows** (sans administrateur) : la machine doit rester allumée,
   session ouverte. Coût de l'ajout : **+1 cycle** [H].
- *Recommandation* [P] : (1) ; (2) et (3) peuvent s'y ajouter, chacune avec son coût ; les trois ensemble : 9 à 13 cycles.
  (v18.2, historique : coûts écrits comme des totaux exclusifs, 6 à 9, 8 à 12, 7 à 10.)
- **Réponse du propriétaire (2026-10-25)**, mot pour mot : « Kit d'installation (Recommandé) » (seul choix coché) ; effet
  écrit par la coordination : « `sd-HEBERGE` avec le kit seul ; ni installation du service par le logiciel, ni démarrage à
  l'ouverture de session. 6 à 9 cycles. » (v18.7 : §3.1.)

**D-CH-4 — Qui peut retirer un PC de l'équipe ?** (REV-EQ-4)
- *Exemple* : Léa perd son portable un dimanche.
1. **L'administrateur, et la personne elle-même pour ses propres PC (recommandé)** : Léa retire le portable depuis son PC
   de bureau, sans attendre Marc. Coût : **4,5 à 7 cycles** [H] (`sd-JETON-PC` compris).
2. **L'administrateur seul**, comme aujourd'hui : Léa appelle Marc lundi. Coût : **4 à 6 cycles** [H].
- **Réponse du propriétaire (2026-10-25)**, mot pour mot : « Admin et la personne (Recommandé) » ; effet écrit par la
  coordination : « L'administrateur, et la personne pour ses propres PC (`sd-JETON-PC`, 4,5 à 7 cycles). » (v18.7 : §3.2,
  §8.)

**D-CH-5 — Carla peut-elle confier à quelqu'un d'autre une action qu'elle fait avancer ?** (v18.3, relecture hostile,
minor B4 : la v18.2 en faisait une lecture [P] laissée à la coordination ; c'est une règle métier ; REV-DR-10 : « faire
avancer sans créer ni supprimer » ; REV-DR-12 (h) : pas de droits par champ)
- *Exemple* : Carla ne voit que ce qui la concerne. Elle est nommée sur « Relancer le fournisseur » ; avant ses congés,
  elle voudrait y mettre le nom de Bruno à la place du sien.
1. **Oui, comme les autres champs (recommandé)** : « faire avancer » comprend changer les personnes nommées ; l'écran la
   prévient que l'action ne sera plus sur son PC si elle n'y est plus nommée ; l'historique garde que c'est Carla qui l'a
   confiée. Coût : compris (`sd-SRV-VERIF-c` et la grille).
2. **Elle peut retirer son nom, pas mettre celui d'un autre** : une règle propre à ce champ (exception à « pas de droits
   par champ »). Coût : **+1 à +2 cycles** [H] (règle à l'appel et au serveur, essais).
3. **Non** : changer les personnes nommées demande « Modifier » sur tout le projet ; Carla demande à Léa. Coût : **+1 à +2
   cycles** [H] (même règle, dans l'autre sens).
- *Recommandation* [P] : (1) : c'est la règle sans exception (REV-DR-12 (h)), et l'action reste tracée ; (2) et (3)
  ajoutent un droit par champ, que la revue a écarté.
- **Réponse du propriétaire (2026-10-25)**, mot pour mot : « Oui, comme les autres champs (Recommandé) » ; effet écrit
  par la coordination : « « Faire avancer » comprend les personnes nommées ; avertissement à l'écran ; historique gardé ;
  aucun droit par champ. » (v18.7 : §1.2 (d), §1.5 essai 8.)

**Coût « avant la sortie », tout compris, sans double compte** (v18.3 ; relecture hostile, majeur B1 : la v18.2 donnait
87 à 130, sans les prérequis du dépôt de Carla ni le serveur qui vérifie tout ; sommes refaites par script,
`<scratchpad>/sd/v18-3/scripts/totaux.py` ; **v18.5** : T1c, intégrée, comptée 0, `<scratchpad>/sd/v18-5/scripts/totaux_v185.py` ;
**v18.7** : options recommandées **retenues** par le propriétaire (D-CH-1 à D-CH-5) ; D-CH-3 (1) seule ; `sd-ECRIT-COPIE-d`
après la sortie ; `<scratchpad>/sd/v18-7/scripts/totaux_v187.py`) :

| Bloc | Tranches | Réglé par | Option recommandée | Autres options |
|---|---|---|---|---|
| Socle d'équipe | T1c (intégrée, 0), T1d, T0, T0k, T0p, T0r, T0n, T0j, T0m, T6r | décidé (D-SD-0) | 25–39 (v18.3 : 32–48) | — |
| Documents en équipe, partie gardée | `sd-FUITE-PC`, T2, T3, T3v, T3b, T3c, T3e, T5, T8, T10, `sd-DOC-ECRAN` | D-CH-2 | (1) 52–78 | (2) tout D-SD-0 : 99–143 |
| Serveur qui vérifie tout | `sd-SRV-VERIF-a`, `-b`, `-c`, `-d` | décidé (REV-DR-7 « en priorité », REV-DR-8, REV-DO-3 (a)) | 7–13 | — |
| Écrire depuis sa copie (dépôt de Carla compris dans chaque option) | `sd-ECRIT-COPIE-a`, `-b`, `-c` (et `-d`) | D-CH-1 | (1) 19–30 | (2) 23–37 ; (3) 10–16 |
| PC d'un collègue | `sd-PC-COLLEGUE` | décidé (REV-DR-12 (b)) | 2–3,5 | — |
| Un jeton par PC | `sd-JETON-PC` | D-CH-4 | (1) 4,5–7 | (2) 4–6 |
| Hébergements et certificat | `sd-HEBERGE`, `sd-CERT` | D-CH-3 | (1) 8–13 (v18.7 : kit seul, retenue) | (2) et (3) : non retenues (v18.5 : + (2) : +2 à +3 ; + (3) : +1) |
| Carla et le nom d'un autre | (dans `sd-SRV-VERIF-c`) | D-CH-5 | (1) 0 | (2) ou (3) : +1 à +2 |
| **Total avant la sortie** | | | **117,5–183,5** (v18.3 : 124,5–192,5) | |
| Après la sortie (D-SD-0 reste la cible) | T3d, T4, T4p, T7, T9, T11, T13 | D-CH-2 | 47–65 | (2) : 0 |
| Après la première version (v18.7) | `sd-ECRIT-COPIE-d` | D-CH-1 | 4–7 | (2) : 0 (avant la sortie) |
| **Total après la sortie** (v18.7) | | | **51–72** | |

Chaque tranche n'est comptée qu'une fois : `sd-FUITE-PC` et `sd-DOC-ECRAN` dans les documents, `sd-ECRIT-COPIE-c` dans
l'écriture depuis une copie, `sd-SRV-VERIF-d` dans le serveur, `sd-ECRIT-COPIE-d` après la sortie (v18.7). **Chantier
entier** (v18.7) : avant 117,5–183,5 et après 51–72, soit **168,5 à 255,5** = §6 de la fiche (122–178) + tranches chiffrées
(46,5–77,5, §8). Le reste du chantier des documents (§6 de la fiche,
**122 à 178** ; v18.3 : 129 à 187) est la somme du socle, des documents gardés sans `sd-DOC-ECRAN` et de l'après-sortie. Hors total :
`uc08-LIRE` (UC08, en heures), le message de l'assistant (AP), T13m, T1s, la recette Windows et l'essai à deux vrais PC.

---

## 8. Récapitulatif

| Tranche | Cycles bas–haut [H] | Prérequis | Décision propriétaire ? |
|---|---|---|---|
| `sd-SRV-VERIF-a` | 3–5 | `uc08-LIRE` intégrée ; validation du chiffrage | non (validation) |
| `sd-SRV-VERIF-b` | 1–2 | `-a`, T1c (intégrée) ; commit de contrat (COORD) | non |
| `sd-SRV-VERIF-c` | 2–4 | contrat et construction de la grille ; `-a` | non |
| `sd-SRV-VERIF-d` | 1–2 | T3, `uc08-REGEN` | non |
| `sd-ECRIT-COPIE-a` | 7–11 | `sd-SRV-VERIF-a`, `-b`, T1c (intégrée), contrat de la grille ; validation du chiffrage (faite, v18.7) | D-CH-1, répondue (v18.7) : avant la sortie |
| `sd-ECRIT-COPIE-b` | 9–14 | `-a`, T0m, T0r | D-CH-1, répondue : avant la sortie |
| `sd-ECRIT-COPIE-c` | 3–5 | `-a`, T3, T3v, T5, `sd-SRV-VERIF-d` | D-CH-1, répondue : avant la sortie (compris dans chacune de ses options, v18.5 ; la v18.2 ajoutait D-CH-2) |
| `sd-ECRIT-COPIE-d` | 4–7 | `-a`, `-b` | D-CH-1, répondue : **après la première version** |
| `sd-PC-COLLEGUE` | 2–3,5 | T1c (intégrée ; même `sync/service.ts`) ; `sd-FUITE-PC` (`pathToOpen`, v18.3) | non |
| `sd-JETON-PC` | 4,5–7 | validation du chiffrage (faite) ; rang sur `authority.ts` ; C-3 zone P | D-CH-4, répondue (v18.7) : option 1 (v18.5 : 4–6) |
| `sd-HEBERGE` | 6–9 | attribution de `hosting/**` (demande 19) ; `sd-CERT` ; SAV (archive sans données du poste : tranche ou passage à demander, §9 point 8) | D-CH-3, répondue (v18.7) : kit seul |
| `sd-CERT` | 2–4 | attribution de `hosting/**` | non |
| `sd-DOC-ECRAN` | 2–4 | `sd-FUITE-PC` | non |
| `sd-FUITE-PC` (rappel, fiche) | 3–5 | `uc08-REGEN` sur `documents/service.ts` ; `sd-T1c` sur `recovery-fields.ts` (v18.3) ; v18.7 : `uc08-REGEN-f` intégrée, en construction | non (Q-SD-24 répondue ; D-FUITE-1 répondue, Q-SD-25, v18.7) |

**v18.7 (D-CH-1 à D-CH-5 répondues)** : total refait par script (`totaux_v187.py`) : **49,5 à 82,5** sur 14 lignes, dont
**46,5 à 77,5** pour les 13 tranches nouvelles ; options retenues avant la sortie (sans `sd-ECRIT-COPIE-d`, après la
première version) : **45,5 à 75,5** sur 13 lignes, 42,5 à 70,5 pour les tranches nouvelles seules ; D-CH-3 et D-CH-5 :
aucun ajout. Texte de la v18.5 (historique) : **Total refait par script** (colonne « Cycles bas–haut » de ce tableau) : **49 à 81,5 cycles** sur 14 lignes (v18.3 ;
corrigé le 2026-10-24 : 49 à 80 ; v1 : 48 à 79), dont **46 à 76,5** pour les 13 tranches nouvelles (sans `sd-FUITE-PC`,
déjà au §6 de la fiche). Selon D-CH-1 (option recommandée), `sd-ECRIT-COPIE-d` (4 à 7) sort de la première version :
**45 à 74,5** sur 13 lignes (v18.2 : 45 à 73 ; v1 : 44 à 72) ; 42 à 69,5 pour les tranches nouvelles seules. D-CH-3 : l'ajout
de l'option (2) coûte 2 à 3 cycles, celui de l'option (3), 1 ; l'option 1 de D-CH-4, 0,5 à 1 ; les options (2) et (3)
de D-CH-5, 1 à 2. **Avant la sortie, tout compris** (options recommandées) : **117,5 à 183,5** (§7, fin ; v18.5 : T1c
à 0 ; v18.3 : 124,5 à 192,5). Hors total :
`uc08-LIRE` (UC08, chiffrée en heures), le message de l'assistant (AP), la recette Windows et l'essai à deux vrais PC
(REV-EQ-5 (b), reporté).

Script de contrôle : `python3 -I <scratchpad>/sd/chiffrage/somme.py docs/conception/propositions-2026-10-17/sync-documents-chiffrage-2026-10-23.md`
(lit le tableau ci-dessus, somme les bornes basses et hautes ; scratchpad de la session, non conservé). Relecture du
2026-10-24 : `python3 -I <scratchpad>/sd/v18-2/scripts/totaux.py <fiche> <ce chiffrage>` (même somme, plus le §6 de la
fiche et la version allégée recalculée depuis ce §6). **v18.3** : `python3 -I <scratchpad>/sd/v18-3/scripts/totaux.py`
(lit ce tableau, le §6 de la fiche et le tableau « avant la sortie » du §7 ; recalcule chaque bloc et chaque option et
les compare au texte). **v18.5** : `python3 -I <scratchpad>/sd/v18-5/scripts/totaux_v185.py` (mêmes lectures, T1c à 0,
option sans le dépôt de Carla ; tables lues jusqu'à leur fin).

---

## 9. Points ouverts pour la coordination (sans question au propriétaire)

1. **Responsable de « voir pour modifier »** : `uc08-LIRE` (UC08) pour les éléments ; la règle de la grille pour les
   autres cibles (UC08, contrat COORD) ; `sd-SRV-VERIF` ne fait que la preuve au point et ce qui est propre au point
   (CTRL-5). Si `uc08-LIRE` tarde, la coordination dit qui la construit.
2. **Rang de `uc08-LIRE`** dans la file d'`access/service.ts` (proposé par UC08 : après FRR) : à inscrire.
3. **Demande 19** de la fiche (attribution de `hosting/**`, zone O suspendue) : condition de `sd-CERT` et `sd-HEBERGE`.
4. **Contrat de la grille** : condition de `sd-SRV-VERIF-c` et de la sémantique de `sd-ECRIT-COPIE` ; les lignes nouvelles
   de `catalog.ts` des tranches chiffrées attendent qu'il soit posé.
5. **Point 31 de la fiche** (§4.3) : lecture confirmée par la conception (§0) ; la fiche peut le clore.
6. **Valeurs portées forgeables** (prérequis vus, sections d'un compte rendu) : limite écrite gardée (fiche §2.14) ;
   l'inventaire de `sd-SRV-VERIF-a` les classe « exception, raison écrite ».
7. **Version suivante de la fiche** : reporter ces tranches au §3.1, leurs rangs au §3.2, leurs chiffres au §6 (hors
   total jusqu'à la validation du propriétaire). **Fait par la v18.2** (2026-10-24), par renvoi à ce document ; v18.3 :
   chiffres et questions mis à jour.
8. **Archive d'état initial sans données du poste** (v18.3, relecture hostile, minor B3) : condition de `sd-HEBERGE`
   (kit de D-CH-3) ; aucune tranche de SAV ne la porte, et SAV-1b réserve l'archive en clair aux appels imbriqués et au
   processus du point (§3.1). Demandé : la rattacher à une tranche de SAV (archive « sans données du poste », claire par
   appel imbriqué ou chiffrée), ou donner à `sd-HEBERGE` un passage C-3 sur `backup/archive.ts` après SAV-1b, et la
   compter dans `sd-HEBERGE` (1 cycle compris dans 6 à 9). **v18.7** : transmise à SAV par la coordination
   (`REP-20261025-INTEGRATION-NUIT.md` §3, point 22 : « tranche à inscrire dans sa fiche ») ; non inscrite dans
   `docs/chantiers/SAV-sauvegarde-export.md` à `db2dc845` [V, `grep`] : le cycle reste compté dans `sd-HEBERGE` [O].
9. **Rangs sur `recovery-fields.ts` et `documents/service.ts`** (v18.3) : `sd-FUITE-PC` après `sd-T1c` sur
   `recovery-fields.ts` ; `sd-PC-COLLEGUE` après `sd-FUITE-PC` sur `documents/service.ts` (fiche §3.5, demandes 13 et
   21).
