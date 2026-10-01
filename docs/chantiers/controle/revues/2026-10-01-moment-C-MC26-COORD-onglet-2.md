# Vérification de levée : correctifs de la coordination b094591 et bd7a425

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-01, de 23:37 à 23:55 (UTC).
- Objet : deux commits de la branche locale `coord-mc26-onglet`, après `9103970`. `9103970` n'a pas été relu ici : un autre relecteur s'en charge.
  - `b094591` (23:33:51) : « MC26-COORD-6 à -8 : libellés d'historique, une seule table et garde-fou élargi ».
  - `bd7a425` (23:35:44) : « MC26-COORD-1 : barre latérale relue au changement de compte ».
- Constats d'origine : `rev-COORD-onglet.md` (MC26-COORD-1, -6, -7, -8).
- Worktree jetable `$SP/rv27-onglet2`, détaché sur `bd7a425`, retiré à la fin.
- Environnement : `HOME`, `XDG_*`, `TMPDIR` et `npm_config_cache` redirigés sous `$SP/gen/mc28/`.
- Parcours e2e : dossier temporaire par défaut, parce que le chemin du socket était trop long au moment précédent. Il ne reste aucun `/tmp/pos-e2e-run-*` (vérifié).

## Commandes et résultats exacts

| N° | Commande (dans `$SP/rv27-onglet2`) | Résultat |
|---|---|---|
| 1 | `git show b094591` ; `git show bd7a425` | `b094591` : 4 fichiers, +151 −111. Nouveau fichier `src/renderer/features/projects/action-labels.ts` ; `JournalPage.tsx` −96 lignes ; `history-text.ts` +10 ; test `history-libelles.test.ts`. `bd7a425` : `WorkspaceLayout.tsx` (+8 −1) et un e2e `tests/e2e/barre-laterale-compte.spec.ts` (69 lignes) |
| 2 | `npm run -s lint:boundaries` | « Frontières d’architecture : conformes. », exit 0 |
| 3 | `npm run -s typecheck` | exit 0 |
| 4 | `npx vitest run --no-cache --reporter=verbose tests/unit-web/` | exit 0, **17/17**, dont `history-libelles.test.ts` 4/4 |
| 5 | Essai `tests/unit-web/zz-essai-libelles.test.ts` (non suivi ; copie `$SP/gen/mc28/essais-COORD-onglet-2.test.ts.txt`). Il compare les copies d'avant, tirées de `b094591^` = `9103970` (`actionText` exporté pour l'essai), à la version d'après | exit 0, 3/3. **Journal : 146 actions comparées, 4 différences** (attendues). **Historique : 19 libellés propres inchangés, 47 différences.** Garde-fou : 35 actions lues sur 88 trouvées par une lecture large. Journal de l'essai : `$SP/gen/mc28/O/logs/essai2-2.log` |
| 6 | 3 mutations du garde-fou (`sed` puis `git checkout --`) | L1 détectée, L2 et L3 non détectées. `git status --short` vide après chacune |
| 7 | `node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/barre-laterale-compte.spec.ts tests/e2e/zz-barre-essai.spec.ts` (essai non suivi ; copie `$SP/gen/mc28/essais-COORD-onglet-2.spec.ts.txt`) | build exit 0. e2e : **2 passed (7.4s)**. Sortie de l'essai : `$SP/gen/mc28/O/e2e-barre-out.txt` |
| 8 | Mutation B1 : prédicat de `WorkspaceLayout.tsx` remis à `x.entityKind === 'project'` seul, nouveau build, puis `run-e2e.mjs tests/e2e/barre-laterale-compte.spec.ts` | **1 failed**. Message : « Expected substring: not "Bêta confidentiel" ». La barre latérale de Lou contient encore « Bêta confidentiel ». Fichier restauré, `dist/` et `test-results/` retirés |

## Points de la relance

### b094591 (MC26-COORD-6, -7, -8)

| Point | État | Preuve |
|---|---|---|
| Le Journal rend exactement les mêmes libellés qu'avant pour toutes les autres actions | **fait** | [V essai 5] `journalActionText` (après) comparé à `actionText` de `JournalPage.tsx` à `9103970` (avant). 146 actions comparées : toutes les clés des quatre tables, une action fictive par préfixe de module, les actions lues dans le backend, une action inconnue et une action fictive `x.y`. **Seules 4 différences**, toutes voulues :<br>- `role_assigned` : « Attribution de rôle » → « Rôle de projet (attribution ou retrait) » ;<br>- `proposed` : « proposed » → « Message proposé » ;<br>- `sent` : « sent » → « Message envoyé » ;<br>- `send_failed` : « send_failed » → « Envoi de message en échec ».<br>`MODULE_ACTION_LABELS` et la règle de repli sont inchangés (lecture du diff) |
| Le repli de l'historique ne change rien pour une action qui avait déjà un libellé | **fait** | [V essai 5] Les 19 libellés propres de `history-text.ts` (hors `role_assigned`, changé à dessein) sont **inchangés** : la table propre reste lue en premier (`history-text.ts:76`).<br>47 actions changent :<br>- 43 passaient sous leur nom technique (`secret_set`, `policy_set`, `tested`, `renamed`, `lock_taken_over`…) et ont désormais un libellé ;<br>- `role_assigned` change à dessein ;<br>- **2 avaient déjà un libellé de repli par module et changent** : `backup.restored_as_copy` (« sauvegarde » → « restauration comme copie ») et `data.exported` (« données » → « export des données »), voir MC26-COORD-10.<br>La mise en minuscule de la première lettre est correcte pour toutes les entrées de la table : aucune ne commence par un nom propre ni un sigle (lecture) |
| Le garde-fou trouve-t-il les trois actions de la messagerie ? | **fait** | [V] Le test exige `sent`, `send_failed`, `proposed` et `tested` parmi les actions lues (`history-libelles.test.ts:58`).<br>[V] Mutation L1 (libellé de `send_failed` retiré de `action-labels.ts`) : **détectée**, « send_failed (../../src/backend/modules/connectors/mail-service.ts) » |
| Le garde-fou couvre l'historique du projet (MC26-COORD-7) | **fait** | [V lecture] `missing` exige aussi `actionLabel(event(a)) !== a` (`history-libelles.test.ts:59`).<br>[V] Le test 2 vérifie `secret_set`, `policy_set`, `created` et `meetings.agenda_added` |
| Libellé du rôle de projet (MC26-COORD-8) | **fait** | [V] « Rôle de projet (attribution ou retrait) » au Journal, et « rôle de projet (attribution ou retrait) » à l'historique. Le libellé couvre le retrait et se distingue des rôles d'accès (« Comptes et droits ») |
| Frontières, typage, tests | **fait** | [V] Commandes 2 à 4. `history` importe `projects/action-labels`, ce qui est conforme. Plus aucun module n'importait `ACTION_LABELS` de `JournalPage` (`grep`) |
| Reste-t-il des formes non lues ? | **oui** | [V essai 5] Le garde-fou lit 35 actions ; une lecture large (sur plusieurs lignes, 4ᵉ argument, ternaires) en trouve 88. Les formes non lues sont détaillées après ce tableau ; voir MC26-COORD-11 |

Formes que le garde-fou ne lit toujours pas :
- **(a) Aide appelée avec un premier argument qui n'est pas un identifiant simple.** La regex est `this\.record\(\w+, '…'` :
  - fournisseurs, `this.record(r.id, 'key_set' | 'key_cleared' | 'enabled' | 'disabled', …)` (`providers/service.ts:443,450,586,597`) ;
  - messagerie, `this.record(this.row(id), 'created', …)` (`mail-service.ts:172`).
  
  [V] Mutation L2 (`'key_set'` → `'key_set_x'`, ligne 443) : **non détectée**.
- **(b) Appels écrits sur plusieurs lignes** : la lecture se fait ligne à ligne (`providers/service.ts:391`, `recordings/service.ts:282,334,401`).
- **(c) Aide dont l'action est le 4ᵉ argument** : enregistrements, `this.record(projectId, ENTITY, id, 'started', …)`. Douze actions non lues : `notice_set`, `auto_disabled`, `rule_set`, `auto_enabled`, `started`, `discarded`, `paused`, `resumed`, `interrupted`, `send_granted`, `failed`, `actions_extracted`.

  [V] Mutation L3 (`'started'` → `'started_x'`, `recordings/service.ts:699`) : **non détectée**.
- **(d) Variables** :
  - `this.record(…, status, …)` (`recordings/service.ts:650`) ;
  - `action: origin` (`packs/service.ts:126`) ;
  - paramètre `action` de `setStatus` (`phases.ts:424`) ;
  - `traceInterruption(id, action, …)` (`extensions/service.ts:1117`).
- **(e) Ternaires** : `action: d.policy ? 'policy_applied' : 'accepted'` (`proposals.ts:392,475`) et `extensions.run_completed` / `extensions.run_failed`.
- **(f) Actions préfixées** `module.action`, littérales ou construites par gabarit (`meetings.${action}`, `documents.${action}`). Elles se replient sur le libellé du module : c'est voulu, mais un nouveau préfixe absent de `MODULE_ACTION_LABELS` ne serait pas signalé.

- **(g) Insertion SQL directe dans `events`** : `backup.restored_as_copy` (`backup/archive.ts:597`, `INSERT … VALUES (…, 'backup.restored_as_copy', …)`).

Toutes ces actions ont **aujourd'hui** un libellé [V essai : aucune « SANS LIBELLÉ » hors faux positifs de la lecture large]. Les faux positifs sont `update` et `delete`, qui viennent d'appels `checkServiceWrite`.

### bd7a425 (MC26-COORD-1)

| Point | État | Preuve |
|---|---|---|
| Rejouer l'e2e du correctif | **fait** | [V] Commande 7 : `barre-laterale-compte.spec.ts` réussi (1,5 s) |
| L'e2e détecte-t-il le défaut ? | **oui** | [V] Commande 8 : sans le correctif, échec sur « Bêta confidentiel » visible pour Lou |
| Mon essai : Lou ne voit plus « BetaZ » sans rechargement | **fait** | [V] Commande 7, essai. Le propriétaire voit « BetaZAlpha » ; après « Utiliser ce compte », Lou voit « Alpha » sans rechargement de la fenêtre. `page.content()` ne contient pas « BetaZ ». De retour au propriétaire, « BetaZAlpha » revient |
| Effet de bord : relectures en trop | **acceptable** | [V lecture] Le prédicat recharge `projects.list` sur tout avis `project`, `access_*` ou `workspace`. Il est identique à celui de `access.status` (ligne 20), déjà en place.<br>Chaque écriture d'administration des droits (rôle, attribution) et **chaque refus inscrit** (`access_denial`) coûtent donc une lecture de plus. `recordDenial` regroupe les refus identiques sur 60 s (`access/service.ts:71,406-412`), ce qui borne l'enchaînement.<br>[V essai] Sans compte choisi (`access.leaveAccount`, 3 s d'attente), un seul refus « Lister les projets » est inscrit, sur 6 refus au total : **aucune boucle** |
| Effet de bord : perte d'état du menu | **aucune** | [V lecture] `useQuery` garde `data` pendant le rechargement ; la route est un état de `WorkspaceLayout`, non touché.<br>[V essai] Lou est sur Alpha et un avis d'accès arrive (`access.selectAccount`) : la page Alpha reste ouverte et le bouton « Alpha » garde `aria-current="page"`. Console : 0 avertissement et 0 erreur |
| Effet de bord : liste gardée après un refus | **constat** | [V essai] Après « quitter le compte », la barre latérale affiche encore « Alpha », la liste de Lou : `projects.list` est refusé, mais `useQuery` garde les données précédentes en cas d'erreur (`api/hooks.ts`, la branche d'erreur ne vide pas `data`). Voir MC26-COORD-12 |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC26-COORD-10 | information | **Deux actions qui avaient un libellé de repli par module changent dans l'historique du projet** : `backup.restored_as_copy` (« sauvegarde » → « restauration comme copie ») et `data.exported` (« données » → « export des données »). [V essai 5] C'est une amélioration (le Journal les nommait déjà ainsi), mais pas un « rien ne change » strict. Les deux actions ne portent pas sur un projet en pratique (`projectId` NULL : `backup/index.ts:176` pour `data.exported`, insertion SQL directe `backup/archive.ts:597` pour `backup.restored_as_copy`) | Aucune |
| MC26-COORD-11 | mineur | **Le garde-fou reste plus étroit que ce qu'il annonce**, et ne lit pas les formes (a) à (g) décrites plus haut. [V] Mutations L2 (`r.id` en premier argument) et L3 (4ᵉ argument des enregistrements) non détectées. Aucune action n'est aujourd'hui sans libellé | [P] Lecture sur le texte entier, pas ligne à ligne. Regex du premier argument élargie à `[^,]+`, et lecture du 4ᵉ argument pour `recordings`. Ou bien écrire la limite dans l'en-tête du test (« appels sur une ligne, premier argument identifiant simple, action en 2ᵉ position »). Facultatif : faire déclarer leurs actions par les modules |
| MC26-COORD-12 | mineur (même famille que MC26-COORD-1) | **Après « quitter le compte », la barre latérale garde la liste du compte précédent.** `projects.list` est refusé sans compte choisi, et `useQuery` conserve `data` en cas d'erreur. [V essai] « sans compte (3 s) : barre latérale Alpha » (liste de Lou).<br>[H, par lecture] Quand c'est le propriétaire qui quitte, tous ses projets resteraient affichés jusqu'au choix d'un compte. Ce sont des noms seulement : tout clic est refusé | [P] Dans `WorkspaceLayout.tsx`, ne pas afficher la sous-liste quand `projects.error` est posé. Ou vider `data` sur une erreur `FORBIDDEN` dans ce seul appel. Ajouter une étape « quitter le compte » à `barre-laterale-compte.spec.ts` |

## Mutations

| N° | Commit | Mutation | Résultat |
|---|---|---|---|
| L1 | b094591 | Libellé de `send_failed` retiré de `action-labels.ts` | **détectée** (1 échec sur 4 : « send_failed (…/mail-service.ts) ») |
| L2 | b094591 | `providers/service.ts:443` : `this.record(r.id, 'key_set', …)` → `'key_set_x'` | **non détectée** (4/4), MC26-COORD-11 |
| L3 | b094591 | `recordings/service.ts:699` : 4ᵉ argument `'started'` → `'started_x'` | **non détectée** (4/4), MC26-COORD-11 |
| B1 | bd7a425 | Prédicat de rechargement remis à `entityKind === 'project'` seul | **détectée** par `barre-laterale-compte.spec.ts` |

Après chaque mutation : `git checkout -- <fichier>`, puis `git status --short` vide (seuls les essais non suivis restaient, retirés avant la suppression du worktree).

## Vérité du compte rendu

Les messages des commits sont exacts :
- « tests unit-web 17/17 » [V commande 4] ;
- « frontières conformes » [V commande 2] ;
- « sans lui, échoue sur « Bêta confidentiel » visible pour Lou » [V commande 8] ;
- les trois libellés de la messagerie [V essai 5].

Une formule va trop loin : l'en-tête du test annonce que « toute action inscrite à l'historique par le backend » est lue. C'est vrai des seules formes lues (MC26-COORD-11).

## Verdict

- **b094591 : levée sous réserves.**
  - MC26-COORD-6, -7 et -8 sont faits [V] : mêmes libellés au Journal pour toutes les autres actions, aucune perte dans l'historique, les trois actions de la messagerie lues et libellées, garde-fou étendu à l'historique du projet.
  - Réserve mineure MC26-COORD-11 : le garde-fou ne lit toujours pas certaines formes (deux mutations non détectées). Aucune action n'est aujourd'hui sans libellé.
- **bd7a425 : levée.**
  - MC26-COORD-1 est corrigé et prouvé par l'e2e du correctif, qui détecte la régression, et par mon essai. Les relectures en plus sont bornées, il n'y a pas de boucle et l'état du menu est gardé.
  - Reste un mineur de la même famille : la liste est gardée après « quitter le compte » (MC26-COORD-12). Il ne bloque pas la levée.

## Vérification de levée : d693ff3 et caadcc9

- Date : 2026-10-01, de 23:57 à 00:10 (UTC).
- Commits relus :
  - `d693ff3` (23:42:35) : « MC26-COORD-12 : barre latérale vide quand la lecture des projets est refusée » ;
  - `caadcc9` (23:43:15) : « MC26-COORD-11 : garde-fou des libellés, aide à premier argument composé ».
- `8f684bf`, intermédiaire, n'a pas été relu.
- Worktree jetable `$SP/rv27-onglet3`, détaché sur `caadcc9`, retiré à la fin. Mêmes redirections que plus haut. Parcours e2e avec le dossier temporaire par défaut ; il ne reste aucun `/tmp/pos-e2e-run-*`.

### Commandes et résultats exacts

| N° | Commande (dans `$SP/rv27-onglet3`) | Résultat |
|---|---|---|
| 1 | `git show d693ff3` ; `git show caadcc9` | `d693ff3` : `WorkspaceLayout.tsx` (+2 −1 : `!projects.error && …` devant la sous-liste) et e2e `barre-laterale-compte.spec.ts` (+8 −1 : étape « Quitter ce compte »). `caadcc9` : `history-libelles.test.ts` (+7 −6) |
| 2 | `npx vitest run --no-cache tests/unit-web/history-libelles.test.ts` | 4/4 |
| 3 | `npm run -s typecheck` | exit 0 |
| 4 | Lecture des appels `this.record(` des aides qui transmettent l'action telle quelle, avec la regex de `caadcc9` reprise en Python | fournisseurs : **8 appels lus sur 8**, dont celui écrit sur plusieurs lignes (`'updated'`, ligne 391) et ceux dont le premier argument est `r.id`. Messagerie : 5 sur 6, **ligne 172 non lue** (`this.record(this.row(id), 'created', …)`). Enregistrements : 0 sur 24 (action en 4ᵉ argument, limite écrite) |
| 5 | 3 mutations (`sed` puis `git checkout --`) | M1 détectée, M2 et M3 non détectées. `git status --short` vide après chacune |
| 6 | `node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/barre-laterale-compte.spec.ts tests/e2e/zz-barre-essai.spec.ts` (essai mis à jour ; copie `$SP/gen/mc28/essais-COORD-onglet-3.spec.ts.txt`) | build exit 0. **2 passed (7.8s)**. Sortie de l'essai : `$SP/gen/mc28/O/e2e-barre-out-3.txt` |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| e2e du correctif rejoué | **fait** | [V] Commande 6 : `barre-laterale-compte.spec.ts` réussi (1,7 s), avec l'étape « Quitter ce compte » : ni « Bêta confidentiel » ni « Alpha » |
| Mon essai : Lou, compte quitté, propriétaire | **fait** | [V] Commande 6, dans cet ordre :<br>- propriétaire : « BetaZAlpha » ;<br>- Lou, sans rechargement : « Alpha » ;<br>- route projet conservée après un avis d'accès ;<br>- `access.leaveAccount` : `.sidebar-sub` absente (`toHaveCount(0)`), toujours absente après 3 s ;<br>- **retour à Lou après l'erreur** : « Alpha » revient ;<br>- retour au propriétaire : « BetaZAlpha ».<br>6 refus inscrits, dont un seul « Lister les projets » : pas de boucle. Console : 0 avertissement et 0 erreur |
| Le correctif masque-t-il la liste à tort dans un cas normal ? | **non pour un rechargement ; oui, brièvement, après une erreur passagère** | [V lecture] `useQuery` (`api/hooks.ts`) ne remet pas `error` à `null` au début d'un rechargement, seulement à son succès ; `data` est gardé pendant le chargement. Un rechargement normal, sans erreur avant, ne masque donc rien. Après une lecture refusée puis un compte choisi, la liste revient dès le succès [V essai].<br>[V lecture] En revanche, **toute** erreur de `projects.list` masque la liste, pas seulement un refus. Et la requête ne se relit que sur un avis `project`, `access_*` ou `workspace` (`deps` vide : pas de relecture à la navigation). Une erreur passagère (base occupée, espace en cours de fermeture) laisserait donc la sous-liste vide jusqu'à la prochaine écriture de ce genre. Le bouton « Projets » et la page des projets restent utilisables.<br>[H] Cas rare ; non reproduit (pas de moyen simple de provoquer une erreur passagère de `projects.list` en e2e). Voir MC26-COORD-14 |
| Mutation `key_set` | **détectée** | [V] M1 : `providers/service.ts:443` `'key_set'` → `'key_set_x'`, 1 échec sur 4 (« key_set: expected false to be true »). L'action est désormais lue (commande 4), et `key_set` figure dans la liste exigée par le test |
| Mutation `started` | **hors du garde-fou, limite écrite** | [V] M2 : `recordings/service.ts:699` 4ᵉ argument `'started'` → `'started_x'`, 4/4, non détectée. La limite est écrite dans le test (`history-libelles.test.ts`, commentaire : « Restent non lus : action en variable, en ternaire, en 4ᵉ argument ou insérée en SQL ») |
| Formes restées non lues, non écrites dans les limites | **constat** | [V] M3 : `mail-service.ts:172`, `this.record(this.row(id), 'created', …)` → `'created_x'`, 4/4, **non détectée**. Le premier argument est un appel avec parenthèses, ce que `[\w.]+` ne couvre pas, et la limite écrite ne le dit pas. Le préfixe de module absent de `MODULE_ACTION_LABELS` (forme (f)) n'est pas écrit non plus. Voir MC26-COORD-13 |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC26-COORD-13 | mineur | **La limite écrite du garde-fou est incomplète.** Un premier argument qui contient un appel (`this.row(id)`) n'est pas lu : M3 non détectée, `mail-service.ts:172`. Un nouveau préfixe de module sans libellé de module n'est pas signalé non plus. Aucune action n'est aujourd'hui sans libellé | [P] Premier argument `[^,]+?` (au lieu de `[\w.]+`), ou ajouter ces deux formes au commentaire des limites |
| MC26-COORD-14 | information | **Toute erreur de `projects.list`, pas seulement un refus, vide la sous-liste** jusqu'à la prochaine écriture d'un projet, d'un compte ou de l'espace (lecture du code, non reproduit) | [P] Facultatif : ne masquer que sur `projects.error?.code === 'FORBIDDEN'`, ou relire aussi à la navigation |

### Mutations

| N° | Commit | Mutation | Résultat |
|---|---|---|---|
| M1 | caadcc9 | `providers/service.ts:443` `this.record(r.id, 'key_set', …)` → `'key_set_x'` | **détectée** |
| M2 | caadcc9 | `recordings/service.ts:699` 4ᵉ argument `'started'` → `'started_x'` | non détectée, conforme à la limite écrite |
| M3 | caadcc9 | `mail-service.ts:172` `this.record(this.row(id), 'created', …)` → `'created_x'` | **non détectée**, hors de la limite écrite (MC26-COORD-13) |

Pour `d693ff3`, la mutation « sans le correctif » annoncée dans le commit n'a pas été rejouée (limite de trois parcours e2e). Mon essai prouve le comportement corrigé ; l'échec sans le correctif est attendu par lecture, puisque `useQuery` garde `data` en cas d'erreur (constat MC26-COORD-12 d'origine).

### Verdicts

- **d693ff3 (MC26-COORD-12) : levée.**
  - [V] Sans compte choisi, la barre latérale n'affiche plus rien de la liste précédente.
  - [V] La liste revient au choix d'un compte, et aucun rechargement normal ne la masque.
  - Reste l'information MC26-COORD-14 (erreur passagère).
- **caadcc9 (MC26-COORD-11) : levée sous réserves.**
  - [V] `key_set` et les appels écrits sur plusieurs lignes sont désormais lus.
  - [V] La limite de l'action en 4ᵉ argument est écrite.
  - Réserve mineure MC26-COORD-13 : un premier argument qui contient un appel n'est ni lu ni écrit dans les limites.

## Suites données par la coordination (2026-10-01)

- **b094591** (« levée sous réserves »), **bd7a425** (« levée »), **d693ff3** (MC26-COORD-12, « levée ») : intégrés.
- **caadcc9** (MC26-COORD-11, « levée sous réserves ») : MC26-COORD-13 corrigé par la coordination après cette vérification (`47b2402` : premier argument appel, `this.record(this.row(id), 'created', …)` de la messagerie lu ; limites restantes écrites dans le test et dans `STATUS.md`) ; preuve : l'appel est trouvé par le garde-fou, test 4/4, typage vert ; intégré.
- **Informations** : MC26-COORD-10 (repli par module remplacé par le libellé exact : amélioration) ; MC26-COORD-14 (toute erreur de `projects.list`, pas seulement un refus, vide la sous-liste jusqu'à la prochaine écriture : sens sûr, gardé ; masquer seulement sur un refus reste possible plus tard).
