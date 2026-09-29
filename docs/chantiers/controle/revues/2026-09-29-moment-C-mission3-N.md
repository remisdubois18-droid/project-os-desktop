# Revue du moment C : mission 3 du chantier N (points 1, 3 et 4)

- Publication : ce rapport est celui du relecteur (agent indépendant de la coordination, en lecture seule). La coordination le reproduit sans modification de fond. Les suites qu'elle donne figurent en fin de document.

**Date : 2026-09-29.** La revue s'est faite en lecture seule sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture de fichier. Les seuls effets sur `.git` sont les suivants :
- trois worktrees jetables, `rev-n`, `rev-n-head` et `rev-n-k`, créés puis retirés (`git worktree remove --force`, puis `git worktree prune`) ;
- un `git fetch -q origin` en fin de revue, pour relire les têtes.

**Têtes vérifiées**

| Moment | Branche N (`origin/claude/chantier-n-extensions-code`) | Branche de la coordination (`origin/claude/cool-curie-c6snmd`) |
|---|---|---|
| Début (vers 12:05Z) | `dc6cd4b`, 11 commits non intégrés, base commune `1637dce` | base de la revue : `f18a215` ; vue à `28b9a00` au premier contrôle des chevauchements (commit de suivi : une ligne dans `revue-2026-09-29-moment-A-missions3.md`, sans effet sur N) |
| Fin (12:38Z) | `dc6cd4b`, inchangée | `28b9a00`, égale à la tête du dépôt principal |

L'assemblage de la coordination (`wt-mc`) est à `af58459` : `f18a215` plus L, G, M, K et N à `dc6cd4b` (fusion `e4c9947`, parents `987be37` et `dc6cd4b`).

**Fusions à blanc**
- **`f18a215` + N** (worktree `rev-n`) :
  - fusion automatique sans conflit, commit local `fa0ce0d` jamais poussé ;
  - 27 fichiers, +2 638 / −68 lignes.
- **Essai E3-bis** : un worktree jetable sur l'assemblage `af58459` (K intégré), sans aucune autre fusion.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git log f18a215..origin/claude/chantier-n-extensions-code` ; `git diff --stat f18a215...origin/claude/chantier-n-extensions-code` | `rev-n` | 11 commits (de 08:26:58Z à 11:53:28Z), 27 fichiers |
| `git diff --name-only …` filtré sur les fichiers attribués à N (fiche, section « Fichiers attribués ») | `rev-n` | **aucun fichier hors attribution** ; ni `main.ts`, ni `src/preload/**`, ni un fichier du noyau ou de K |
| `npx vitest run` sur les 7 fichiers de N (`extensions-writes`, `extensions-panel` en intégration et en unitaire, `extensions-schedule`, `extensions-x3`, `extensions-prelude`, `extensions-code`) | `rev-n` | 7 fichiers, **92 tests réussis** |
| `npx vitest run` sur 10 autres fichiers : `extensions` (unitaire et intégration), `extensions-code` (unitaire), `extensions-x3-securite`, `extensions-formats`, `extension-active-content`, `migrations-frozen`, `sensitive-operations`, `proposals-kinds`, `unit-web/module-panels` | `rev-n` | 160 réussis, 1 ignoré ; `extensions.0001` à `0003` inchangées |
| `npm run typecheck` | `rev-n` | 0 erreur (node et web) |
| `npm run lint:boundaries` | `rev-n` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --chantier N` | `rev-n` | mode complet, assemblage `28b9a00` : 0 bloquant nouveau, 0 bloquant connu, 0 à examiner, 0 information ; « aucun chevauchement trouvé » |
| Essais du relecteur `zz-revue-mc-n.test.ts` (E1 à E10) et `zz-revue-mc-n2.test.ts` (E11, E12) | `rev-n` | 12 réussis (essais d'observation, constats ci-dessous) ; copie dans `$SP/essais-mc2-N.test.ts.txt` |
| Essai `zz-revue-mc-n3.test.ts` (E3-bis : module `access` réel, mode équipe) | worktree jetable `af58459` | 1 réussi ; le texte de K est remis au code isolé (M3-N-1) ; copié dans le même fichier |
| `python3 $SP/mut-mc-n.py` : 26 mutations, contre les 7 fichiers de tests de N | `rev-n` | **21 détectées sur 26** ; `git status` propre après chacune (seuls les essais non suivis apparaissent) ; journaux `$SP/mut-mc-n.log` et `mut-mc-n.json` |
| `python3 $SP/mut-mc-n-essais.py MN1 MN2 MN18 MN26` : mutations survivantes, contre les essais du relecteur | `rev-n` | MN1 et MN2 détectées ; MN18 et MN26 survivent |
| `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/extensions-panel.spec.ts tests/e2e/extensions-schedule.spec.ts tests/e2e/extensions-host.spec.ts` | `rev-n`, en root | build : sortie 0 ; e2e : 3 réussis, 1 ignoré. Le parcours non root n'a pas été rejoué : `id tester` indique que l'utilisateur n'existe pas |
| Comptage des `test(` dans `tests/e2e` | `git show` | 69 à `dc6cd4b`, 67 à `1637dce` : cohérent avec « 68 e2e réussis, 1 ignoré » |
| `npx vitest list --json` | worktree jetable `dc6cd4b` | 1 457 tests listés dans 139 fichiers (143 fichiers suivis, 4 non listés). Une liste n'est pas un décompte d'exécution : « 1 679 » n'est **pas vérifié** (suite complète non lancée, selon la consigne) |
| Journal `$SP/verify-mc-1215.log` (coordination, assemblage `af58459`, terminé à 12:15:10Z) | lecture | `exit=1`. Vitest : 150 fichiers réussis et 1 ignoré ; 1 751 tests réussis et 7 ignorés. E2e : 69 réussis, **1 échoué** (`tests/e2e/meetings.spec.ts:17`), 1 ignoré. Les e2e des extensions (n° 16 à 24) et de `permissions.spec.ts` (n° 45 à 47) ont réussi |

## Tableau des constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| M3-N-1 | **bloquant** | **Le texte du refus de K (et du noyau) est remis au code isolé par `pendingReason`.** C'est contraire à la règle posée par R1-N-1 : « ne jamais transmettre au code isolé le texte de K ».<br>• `broker.ts:540` : `return { pending: `${e.message} (validation par une personne)` }` pour tout `CONFLICT`, `FORBIDDEN` ou `VALIDATION` d'`applyByPolicy` ; la valeur est rendue au code à `broker.ts:517`.<br>• [V] Essai E3 : décision simulée par le crochet P3-2, texte reçu tel quel.<br>• [V] **Essai E3-bis, sur l'assemblage `af58459` avec le module `access` réel en mode équipe.** Le code reçoit : « Écriture refusée pendant l'exécution d'une extension : le compte « Bob » n'a pas la permission « Accepter une proposition » (proposals.accept) sur le projet « (projet non visible) » (type « action ») — accordée seulement sur le projet « Projet confidentiel RH ». … »<br>• Le code apprend donc le nom du compte, la portée de ses rôles et le nom d'un projet hors de tout accord de l'extension. Il peut l'envoyer ailleurs par `network.hosts`.<br>• Sur `f18a215` + N seul, aucune décision de K n'est installée : le chemin est atteint à l'intégration avec K.<br>• L'ADR-N9 prévoit elle-même ce comportement : « motif rendu au code (`pendingReason`) ». | • `pendingReason` réduit à une liste fermée de codes, par exemple `confirmation_required` et `refused`, sans texte.<br>• Texte exact gardé au seul journal des appels.<br>• Test avec le module `access` réel en mode équipe, comme pour R1-N-1.<br>• ADR-N9 corrigée. |
| M3-N-2 | réserve | **Un refus non rattrapé pendant l'application par politique rend une trace fausse.** Si le noyau refuse avec un autre code que `CONFLICT`, `FORBIDDEN` ou `VALIDATION` (par exemple `TRANSITION_BLOCKED` pour une règle bloquante, `IMMUTABLE`, `NOT_FOUND`), l'erreur remonte :<br>• le code reçoit `unavailable` ;<br>• l'appel est tracé comme **refusé** (`allowed = false`) ;<br>• pourtant la proposition a été **créée** et reste en attente, car l'opération de service n'est pas transactionnelle (`session.ts:251`).<br>[V] Essai E1 : action dont l'échéance précède le début (règle `echeance_apres_debut`), transition vers `en_cours` proposée. Réponse : `unavailable`. Journal : « … [TRANSITION_BLOCKED : L'échéance ne peut pas précéder la date de début.] ». Propositions : `[transition, pending]`.<br>Un code qui réessaie crée des doublons. | • Rattraper toute `PosError` d'`applyByPolicy` : proposition laissée en attente, avec un motif fermé (voir M3-N-1).<br>• Tracer l'appel comme « accepté, application refusée : <texte> ».<br>• Ajouter un test (règle bloquante, transition à conditions). |
| M3-N-3 | réserve | **`baseRev` n'est pas liée à une révision que l'extension a lue.** Le courtier accepte n'importe quelle révision fournie par le code.<br>[V] Essai E2 :<br>• l'extension a `data.write` et `data.apply` sur P1, **sans `data.read`** (`items.get` répond `permission`) ;<br>• une personne modifie deux fois l'objet (révision 3) ;<br>• le code essaie `baseRev` 1 puis 2 (`unavailable`), puis 3 : `accepted`, le titre est écrasé par politique.<br>`sensitive.ts:21` affirme que « `overwrite_both_sides` ne peut pas se produire », et l'ADR-N9 dit de même. Les deux reposent sur « `baseRev` = révision lue par l'extension » (consigne de LIV-20260929-1135-N), mais rien ne l'impose. Le code apprend aussi le nombre de révisions d'objets qu'il ne peut pas lire. | • Le courtier retient les révisions servies pendant l'exécution (`items.get`, `items.list`).<br>• Il n'applique par politique que si `baseRev` en fait partie ; sinon, la proposition reste en attente.<br>• Autre possibilité : exiger un accord `data.read` qui couvre l'objet.<br>• Écrire la limite : une extension qui relit puis écrit décide seule de l'écrasement. |
| M3-N-4 | mineur | **Deux gardes ne sont pas testées.**<br>• MN1 survit : version exécutée sans `data.apply` (`broker.ts:530`).<br>• MN2 survit : plafond appliqué à `data.apply` (`broker.ts:328`).<br>• Le titre du test « … ; version sans data.apply : en attente » annonce un cas que son corps ne teste pas.<br>[V] Essai E11 : après une mise à jour signée par la même clé vers une version sans `data.apply`, l'accord `data.apply` reste en vigueur ; la garde laisse bien la proposition en attente, et E11 détecte MN1.<br>[V] Essai E7 (plafond sans `data.apply`) : proposition en attente ; E7 détecte MN2. | • Reprendre E11 et E7 dans les tests de N.<br>• Corriger le titre du test. |
| M3-N-5 | mineur | **Course entre une échéance et un lancement manuel.** Le déclencheur est noté par un indicateur par extension, `scheduledPending` (`service.ts:1402`, `:1411`, `:1460`).<br>[V] Essai E12 : clic sur « Exécuter » et échéance au même instant. Résultats :<br>• l'exécution **manuelle** est enregistrée avec `trigger: 'schedule'` ;<br>• son `files.choose` est refusé comme en exécution planifiée, alors qu'une personne l'a lancée ;<br>• l'échéance est perdue sans report tracé (`started: [id]`, aucun événement `schedule_skipped`).<br>L'effet va dans le sens prudent, mais la trace est inexacte. | • Porter le déclencheur par l'appel lui-même (marqueur propre à l'échéance et à l'accord), et non par un indicateur par extension.<br>• Ajouter un test. |
| M3-N-6 | mineur | **Déclencheur faux au journal pour les panneaux.** L'événement `extensions.run_completed` d'une exécution lancée depuis un panneau porte `trigger: 'manual'` (`service.ts:1742`), alors que `ExtensionRunRecord.trigger` vaut `panel`. [V] Essai E5. | Reprendre la colonne `trigger` de l'exécution. |
| M3-N-7 | mineur | **Lien vers un objet supprimé accepté par `ui.render`.**<br>• `peekItem` ne lit pas `deleted_at` (`broker.ts:339`, `:446-449`) : un lien vers un objet supprimé couvert par `data.read` est accepté.<br>• Pourtant `items.get` sur cet objet, et un lien vers un identifiant absent, rendent `unavailable`. Le code peut donc distinguer « supprimé » d'« absent ».<br>• La description est ensuite écartée à la lecture, sans issue affichée : la personne voit un panneau vide sans explication.<br>[V] Essai E4 : `["unavailable","unavailable","ok"]`, description `null`, aucune issue. | • Appliquer au rendu la règle d'`items.get` (objet supprimé : `unavailable`).<br>• Afficher une issue quand une description est écartée à la lecture. |
| M3-N-8 | mineur | **Le test statique T16 laisse passer un attribut non listé.** Le texte de l'extension placé dans `title` n'est pas détecté : MN24 survit. La liste d'attributs contrôlés est celle de l'ADRN8-13. [V] | Pour les attributs JSX d'`ExtensionPanels.tsx`, n'autoriser que des expressions connues, ou ajouter `title`, `placeholder`, `alt` et `value`. |
| M3-N-9 | information | **Défenses redondantes, non exercées par les tests.** [V]<br>• MN18 survit : la revérification des liens sur `data.read` à la lecture (`service.ts:1607`) n'est pas exercée, car tout retrait passe déjà par `stopRuns` puis `clearPanels`. Le test T3 passe par ce retrait, pas par la revérification.<br>• MN26 est équivalente : `panel` vaut `null` hors d'une exécution de panneau. | Garder les deux défenses ; en tester une si un chemin sans `clearPanels` apparaît. |
| M3-N-10 | information | **Texte de CH-39 dépassé au registre.** CH-39 dit que N ne consomme la liste commune qu'« après cette adoption » par M. Or N l'importe déjà (`sensitive.ts:9-13`) alors que l'adoption de M n'est pas intégrée : seule la branche de M l'importe dans `policy.ts`. Cet usage est explicitement autorisé par LIV-20260929-1135-N. [V] | Coordination : mettre à jour CH-39 à l'intégration. |
| M3-N-11 | information (point ouvert, hors N) | **Extension qui relaierait une sortie d'IA.** RC-01 et RC-04 réservent l'application par politique aux extensions « non IA ». Rien ne permet de déclarer ni de refuser qu'une extension relaie une sortie d'IA, par exemple par `network.hosts`, avant de l'appliquer par `data.apply`. [H] D-08 pourrait être contournée ainsi. Ce relecteur ne tranche pas. | Coordination, et le propriétaire si une règle est voulue : déclaration au manifeste, ou avertissement à l'accord de `data.apply`. |
| M3-N-12 | information | **Un e2e échoue dans le journal de la coordination** (`af58459`) : `meetings.spec.ts:17`. Le texte attendu « aucun enregistrement audio ni transcription » est absent ; l'écran affiche une section « Enregistrement ». [V] Aucun fichier de N ne touche aux réunions. [H] L'origine est chez M. | Coordination : faire attribuer et corriger l'échec avant d'intégrer l'assemblage. |
| M3-N-13 | information | **Suites d'intégration.** [V]<br>• N-8 (précisions d'accès des panneaux ; règle par défaut de K en attendant) et P36-1 : en attente de K.<br>• Migration `extensions.0004_schedule` à figer.<br>• Journal des contrats à compléter :<br>&nbsp;&nbsp;– accords : `grant.schedule`, `ExtensionGrant.schedule`, permission `data.apply`, `ui.panel` à portée ;<br>&nbsp;&nbsp;– exécutions : `ExtensionRunRecord.trigger` avec la valeur `panel` ;<br>&nbsp;&nbsp;– événements : `schedule_skipped`, `panel_published` ;<br>&nbsp;&nbsp;– méthodes et courtier : `extensions.panels`, `extensions.panelAction`, union de `proposals.create`, `rev` rendue au code.<br>• Parcours positif non root de l'hôte isolé : non rejoué dans cette revue. | Coordination. |

## Mutations

Tests lancés à chaque mutation : les 7 fichiers de N. Il y a 26 mutations : MN17 a été fusionnée avec MN16.

| Mutation | Fichier | Résultat |
|---|---|---|
| MN1 : garde « version exécutée sans `data.apply` » retirée | `broker.ts` | **survit** (détectée par E11) |
| MN2 : plafond ignoré pour `data.apply` | `broker.ts` | **survit** (détectée par E7) |
| MN3 : portée de `data.apply` ignorée | `broker.ts` | détectée |
| MN4 : `extensionWriteAppliable` rend toujours vrai | `sensitive.ts` | détectée |
| MN5 : portée de `data.write` non vérifiée pour une modification ou une transition | `broker.ts` | détectée |
| MN6 : refus `CONFLICT` et `FORBIDDEN` du noyau non rattrapés | `broker.ts` | détectée |
| MN7 : aucune opération de service | `broker.ts` | détectée |
| MN8 : `rev` absente des objets rendus | `broker.ts` | détectée |
| MN9 : `files.choose` permis en exécution planifiée | `broker.ts` | détectée |
| MN10 : borne des rendus portée de 5 à 50 | `broker.ts` | détectée |
| MN11 : liens d'un panneau de projet non limités au projet | `broker.ts` | détectée |
| MN12 : plafond ignoré pour la planification | `service.ts` | détectée |
| MN13 : compte de la planification non vérifié | `service.ts` | détectée |
| MN14 : rattrapage des échéances manquées | `service.ts` | détectée |
| MN15 : exécution planifiée notée comme manuelle | `service.ts` | détectée |
| MN16 : publication hors de l'issue `completed` (deux gardes retirées) | `service.ts` | détectée |
| MN18 : liens non revérifiés sur `data.read` à la lecture | `service.ts` | **survit** (redondante : voir M3-N-9) |
| MN19 : descriptions d'un autre compte non oubliées | `service.ts` | détectée |
| MN20 : panneau rendu pour un projet illisible | `service.ts` | détectée |
| MN21 : instance périmée acceptée | `service.ts` | détectée |
| MN22 : forme NFC non exigée | `panel.ts` | détectée |
| MN23 : caractères bidirectionnels admis | `panel.ts` | détectée |
| MN24 : texte de l'extension dans l'attribut `title` | `ExtensionPanels.tsx` | **survit** (M3-N-8) |
| MN25 : texte de l'extension dans `className` | `ExtensionPanels.tsx` | détectée |
| MN26 : `ui.render` accepté sans vérifier le déclencheur | `broker.ts` | **survit** (équivalente) |
| MN27 : préfixe « Code illisible » retiré (point 1, cas V14) | `sandbox-page.ts` | détectée |

**Total : 21 détectées sur 26.** Sans les deux mutations équivalentes ou redondantes (MN18 et MN26), on obtient 21 sur 24. En ajoutant les essais du relecteur, on atteint 23 sur 26.

## Vérité du compte rendu

**Conforme [V]**
- **Point 1 (M2R6-N-2)** : 4 essais ajoutés à `extensions-prelude.test.ts` (de 8 à 12). J'ai rejoué une seule des mutations annoncées (V14, sous le nom MN27) : elle est détectée. V4, V9, V15 et V16 n'ont pas été rejouées.
- **Nombres d'essais par fichier** : `extensions-writes` 9, `extensions-panel` (intégration) 11, `extensions-schedule` 10, `extensions-panel` (unitaire) 4. Ils correspondent aux nombres annoncés.
- **Fichiers modifiés** : tous dans l'attribution de N ; le contrat P3-6 est utilisé tel quel.
- **Migrations** : aucune migration nouvelle au point 4. `extensions.0004` a été modifiée entre `b33cf76` et `fabc521` (contrainte `CHECK` étendue à `panel`) ; c'est annoncé, et permis par REP-N-7 (3). Les migrations 0001 à 0003 sont figées et intactes.
- **Horodatages** : les entrées du journal de la fiche (08:27Z, 08:43Z, 09:16Z, 09:33Z, 11:35Z, 11:53Z) concordent avec les commits.
- **e2e** : 69 tests déclarés, cohérent avec « 68 réussis, 1 ignoré ».

**ADRN8-1 et ADRN8-2** — les corrections annoncées « reprises telles quelles » sont bien implémentées [V] :
- déclenchement par une personne seulement ;
- publication à l'issue `completed`, stockage en mémoire seulement (le test relit toutes les tables) ;
- revérification à chaque lecture : version, compte, accord `ui.panel` et plafond, politique, liens ;
- retraits (arrêt, accord, plafond, politique, installation, compte, fermeture de l'espace) ;
- liaison au compte, refus d'une instance périmée, projet lisible par `projects.get`, tests en mode équipe ;
- contexte P3-7 minimal : seuls `placement`, `projectId` et `openItem` sont utilisés.

La clé du stockage ne contient ni la version ni l'exécution : les deux sont gardées dans l'entrée et la version est vérifiée à la lecture. C'est équivalent.

**Autres points à risque vérifiés conformes [V]**
- **Modification et transition hors portée** : l'objet absent, hors accord, supprimé, d'un autre type ou d'un autre objet (portée « objet ») reçoit la réponse unique, sans appel au noyau (E8, E9, MN5).
- **Paramètres interdits** : `expected`, `sourceLabel` et `projectId` fournis par le code sont refusés (`malformed`).
- **Création sous une portée « objet »** : refusée.
- **États protégés** : la transition vers un état terminé (`done` ou `cancelled`, voir E9) ou à commentaire exigé reste en attente.
- **Trace de la politique** : mode `policy` et référence `extension:<id>:accord:<accord>`.
- **Retraits** : `data.apply` retiré pendant l'exécution arrête l'exécution, l'appel suivant est refusé (`token`) et rien n'est appliqué (E6). Plafond sans `data.apply` : en attente (E7).
- **Planification** : échéance consommée sans rattrapage après une désactivation (E10) ; `files.choose` et `ui.render` refusés en exécution planifiée.

**Inexact ou incomplet**
- Le titre d'un test annonce un cas non testé (M3-N-4).
- « `overwrite_both_sides` ne peut pas se produire » n'est pas garanti (M3-N-3).
- ADR-N9 : « refus du noyau : réponse unique au code, texte exact au journal » est vrai pour la création d'une proposition (E9), mais faux pour l'application, où le motif est rendu au code (M3-N-1).
- Les limites écrites (N-8, P36-1, pas d'essai de l'hôte réel pour les modifications et transitions, pas d'arrêt d'office) sont présentes. Les constats M3-N-1 à M3-N-7 ne figurent pas dans les limites.
- Le chiffre « 1 679 tests réussis, 7 ignorés » n'est pas vérifié par le relecteur. L'assemblage à cinq branches donne 1 751 réussis et 7 ignorés.

## Verdict

**À corriger avant intégration.** Un constat est bloquant : M3-N-1. Sur l'assemblage avec K, le texte du refus de K, avec le nom du compte, la portée de ses rôles et le nom d'un projet hors accord, est remis au code isolé par `pendingReason`. La correction est courte : un motif fermé et un test en mode équipe réel. M3-N-2 et M3-N-3 sont des réserves pour la même relance ; les autres constats sont mineurs ou d'information.

Fichiers utiles (scratchpad) :
- `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/essais-mc2-N.test.ts.txt`
- `mut-mc-n.py`, `mut-mc-n-essais.py`, `mut-mc-n.log`, `mut-mc-n.json`
- `vlist-n-head.json`
- `rev-n-build.log`

## Suites données par la coordination (2026-09-29)

- **Non intégré** à ce moment C (verdict « à corriger avant intégration », bloquant M3-N-1). K, L, M et G sont intégrés
  sans N ; `npm run verify` sur cet assemblage : sortie 0.
- **Relance 1 de la mission 3 de N** : M3-N-1 (bloquant : `pendingReason` réduit à une liste fermée de codes, texte
  exact au seul journal des appels, test avec le module `access` réel en mode équipe, ADR-N9 corrigée), M3-N-2 et
  M3-N-3 (réserves), M3-N-4 à M3-N-8 (mineurs). Intégration après une **vérification ciblée de levée**.
- **M3-N-10** : CH-39 mis à jour par la coordination (adoption de la liste commune par M intégrée).
- **M3-N-11** (point ouvert) : choix réversible de la coordination, dans le cadre de D-08 (aucune règle métier
  nouvelle) : une extension qui relaie une sortie d'IA doit le déclarer ; une extension déclarée ainsi n'obtient pas
  `data.apply` ; à l'accord de `data.apply` à une extension qui a aussi `network.hosts`, un avertissement dit que tout
  ce qu'elle reçoit du réseau (IA comprise) sera appliqué sans confirmation. Une règle plus stricte (interdire la
  combinaison) reste au propriétaire.
- **M3-N-13** : journal des contrats et empreinte de `extensions.0004_schedule` à l'intégration.
