# Revue du correctif de la coordination : MC20-K-2 côté onglet (445c327)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-01, de 23:15 à 23:30 (UTC).
- Objet : `445c327` (« MC20-K-2 côté onglet : extrémité masquée sans bouton ni projet », 23:14:28), parent `6584967` (assemblage poussé). Complément demandé en cours de revue : `e0495ff` (« MC18-R-3 : libellés… », 23:23:47), voir la section « e0495ff ». Les deux commits intermédiaires `1e49d57` et `42c122b` n'ont pas été relus.
- Worktree jetable : `$SP/rv27-onglet` (détaché sur `445c327`, puis sur `e0495ff` pour le complément), retiré à la fin. Environnement : `HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés sous `$SP/gen/mc28/O/` et `$SP/gen/mc28/tmp`. Le seul parcours e2e a dû garder le dossier temporaire par défaut (chemin du socket trop long, voir la commande 8). `/tmp/pos-e2e-run-*` a été retiré par le script (0 restant, vérifié).
- Recouvrement avec l'assemblage d'essai `mc28-essai` (`21367ae`) : [V] `git diff 6584967 21367ae --stat` sur `src/core/access/masking.ts`, `src/renderer/features/portfolio/`, `src/core/portfolio/dependency-graph.ts` et `tests/unit-web/` ne donne rien. La relance de K (`95d4c62`) ne touche aucun de ces fichiers. Le correctif s'applique donc sans conflit.

## Commandes et résultats exacts

| N° | Commande (dans `$SP/rv27-onglet`) | Résultat |
|---|---|---|
| 1 | `git show 445c327` | 3 fichiers, +123 −2 : `shared.tsx` (+10), `dependency-graph.ts` (±2), nouveau test `tests/unit-web/portfolio-extremite-masquee.test.ts` (111 lignes) |
| 2 | `npx vitest run --no-cache --reporter=verbose tests/unit-web/ tests/unit/portfolio-dependency-graph.test.ts tests/integration/portfolio-export-vsdx-droits.test.ts tests/integration/portfolio-export-vsdx.test.ts tests/integration/access-portfolio-export.test.ts tests/integration/portfolio.test.ts` | exit 0 ; **8 fichiers, 48 tests réussis** : access-portfolio-export 15, portfolio-export-vsdx-droits 3, portfolio-export-vsdx 5, portfolio 8, module-panels 4, **portfolio-extremite-masquee 6**, welcome-actions 3, portfolio-dependency-graph 4 |
| 3 | `npm run -s typecheck` (sans fichier d'essai dans l'arbre) | exit 0 (deux fois : avant les essais, puis après les avoir sortis de l'arbre) |
| 4 | `git show 6584967:…/shared.tsx > …/shared.parent.tsx` ; `git show 6584967:…/dependency-graph.ts > …/dependency-graph.parent.ts` (copies non suivies, pour comparer avant / après) | — |
| 5 | Essais `tests/integration/zz-essai-onglet.test.ts` (non suivi ; copie : `$SP/gen/mc28/essais-COORD-onglet.test.ts.txt`) : `npx vitest run --no-cache --silent=false --reporter=verbose …` | exit 0, **4/4** : E1 « 101 extrémités, 202 liens, 12 rendus comparés, identiques » ; E1b rendu d'une extrémité masquée avant / après ; E2 graphe `.vsdx` identique avant / après ; E3 parcours backend réel en mode équipe (journal : `$SP/gen/mc28/O/logs/essai-5.log`) |
| 6 | Script de mutations `$SP/gen/mc28/O/mut/mut.py` (6 mutations, `git checkout --` après chacune) | voir « Mutations » ; `git status --short --untracked-files=no` vide après chaque restauration |
| 7 | `node scripts/build.mjs` | exit 0 (« Build terminé : dist/ ») |
| 8 | `node scripts/run-e2e.mjs tests/e2e/zz-onglet-masque.spec.ts` (essai non suivi ; copie : `$SP/gen/mc28/essais-COORD-onglet.spec.ts.txt`) | 1er passage, `TMPDIR` sous `$SP` : échec au lancement, « Socket path too long » (règle de COMMUN.md : rejoué). 2e passage, `TMPDIR` par défaut : échec **utile**, « page (onglet) : BetaZ » dans la barre latérale, voir MC26-COORD-1. 3e passage, avec un rechargement de la page après le changement de compte pour isoler ce point : **1 passed (3.3s)**. Sortie : `$SP/gen/mc28/O/e2e-onglet-out.txt` |
| 9 | `git checkout --detach e0495ff` puis `npx vitest run --no-cache --reporter=verbose tests/unit-web/` | exit 0, **15/15**, dont `history-libelles.test.ts` 2/2 |
| 10 | `npm run -s typecheck` à `e0495ff` | exit 0 |
| 11 | Analyse de couverture de la regex du garde-fou (script Python en ligne, sources `src/backend/**/*.ts` et tables `ACTION_LABELS`) | 31 actions captées. **20 actions positionnelles non captées**, dont 3 sans libellé au Journal : `proposed`, `send_failed`, `sent`. 16 actions captées sans libellé dans l'historique du projet. Voir MC26-COORD-6 et 7 |
| 12 | 2 mutations du garde-fou (`sed` puis `git checkout --`) | H1 détectée, H2 non détectée ; `git status --short` vide |

## Points vérifiés

| Point | État | Preuve |
|---|---|---|
| 1. Rendu `EndCell` (`shared.tsx`) : aucune fuite d'une extrémité masquée dans l'onglet ni dans le portefeuille | **fait** | [V lecture] `shared.tsx:43-49` : si `isMaskedEnd(end)`, rendu `<div class="portfolio-end" data-masked-end=""><span class="muted">{end.title}</span></div>`. Pas de bouton, pas d'`aria-label`, pas de `title`. Ni projet, ni statut, ni type, ni état, ni dates, ni « supprimé ».<br>Les attributs de ligne (`DependencyTable`) restent : `data-link` (identifiant opaque du lien) et `data-dependency="A-1->—"` (référence « — » posée par K). Voir MC26-COORD-4.<br>[V essai E3, backend réel en mode équipe] Comptes : Lou (lecture et écriture sur Alpha seulement), Max (groupe portefeuille sur l'espace + lecture d'Alpha) et le propriétaire. Objets de « BetaZ » : amont, aval entrant, et un amont supprimé. L'onglet `DependenciesTab` complet a été rendu depuis les **réponses réelles** de `portfolio.dependencies` et de `portfolio.targets`. Aucune des chaînes suivantes n'y figure : « SECRET », « BetaZ », les identifiants de Beta et de ses trois objets, `>supprimé<`, « Projet projet », « (clôturé) », « (archivé) ». On y trouve 3 `data-masked-end`. Le portefeuille de Max est sans fuite de même ; le propriétaire voit tout en clair.<br>[V e2e, application Electron assemblée] Onglet d'Alpha pour Lou :<br>- lignes : 2 dans « Dépend de », 1 dans « Nécessaire à » ;<br>- `[data-masked-end]` : 3, texte exact « élément d’un projet non accessible » ;<br>- `td:has([data-masked-end]) button` : **0** ;<br>- HTML de l'onglet et de la page entière (après rechargement) : sans fuite ;<br>- noms accessibles de tous les boutons de l'onglet (`aria-label`, `title`, texte) : sans fuite. Par exemple « Retirer la dépendance A-1 dépend de — » ;<br>- **message après « Retirer »** sur une ligne masquée : « Dépendance retirée : A-1 → — ».<br>Portefeuille de Max : 2 lignes, 2 extrémités masquées, aucun bouton dans leurs cellules ; les deux boutons « Ouvrir le projet Alpha sur ses dépendances » sont présents ; sans fuite. Témoin propriétaire : 0 extrémité masquée, « Aval SECRETY », bouton « Ouvrir le projet BetaZ sur ses dépendances ».<br>[V essai E1b] Rendu d'avant (`6584967`) de la même extrémité masquée : bouton `aria-label="Ouvrir le projet projet non accessible sur ses dépendances (— élément d’un projet non accessible)"` et ligne « Projet projet non accessible · ». Après : le seul libellé. Le résidu MC20-K-2 côté onglet est levé |
| 1b. Liste des cibles (`DependenciesTab.tsx:73-79`) : objet ou projet illisible ? | **aucun** | [V lecture] Le filtre de K `AccessService.filterResult`, cas `portfolio.targets` (`access/service.ts:473-475`, R1-K-6), ne garde que les cibles dont le projet est lisible (`projects.get`).<br>[V E3] Pour Lou, `portfolio.targets` d'Alpha renvoie Alpha seul ; avec la recherche « SECRET » ou « BetaZ » : `[]`.<br>[V e2e] Options : « — Choisir — » et « A-1 Action Alpha (Action, À faire) ». Avec les recherches « SECRET », « BetaZ » et « Amont » : « Aucun élément trouvé ».<br>Écart sans fuite avec la règle de masquage : MC26-COORD-5 |
| 1c. Une extrémité lisible garde-t-elle exactement son rendu d'avant ? | **oui** | [V essai E1] HTML de `DependencyTable` d'avant (copie de `6584967`) et d'après comparés à la chaîne près : **identiques**.<br>Les variantes couvrent 101 extrémités et 202 liens :<br>- projet courant ou autre projet, supprimé ou non ;<br>- statut du projet actif, clôturé ou archivé ;<br>- état présent ou absent, 4 combinaisons de dates ;<br>- 5 extrémités « presque masquées » (une ou deux des trois valeurs du masque).<br>Les 12 configurations de `DependencyTable` : `currentProjectId` Alpha, Gamma ou null × `onItem` présent ou non × colonne d'actions présente ou non |
| 2. Règles des crochets React | **fait** | [V lecture] `shared.tsx:40` : `const open = useOpenProject();` est appelé **avant** le retour anticipé de la ligne 43, donc un seul appel de crochet dans les deux branches. `useOpenProject` appelle `useNavigation` (`useContext`, `navigation.tsx`).<br>[V e2e] Console du rendu : aucune erreur ni aucun avertissement pendant tout le parcours (section CONSOLE vide).<br>Aucun test ni outil n'en garde l'ordre : mutation M4 non détectée, voir MC26-COORD-2 |
| 3. `dependency-graph.ts` : même comportement | **fait** | [V lecture] La condition retirée (`6584967`, ligne 21) est `end.ref === '—' && end.title === MASKED_ITEM_LABEL && end.projectName === MASKED_PROJECT_LABEL`. Elle est identique, caractère pour caractère, au corps de `isMaskedEnd` (`masking.ts`).<br>`MASKED_PROJECT_LABEL` n'est plus importé, et le typage est vert.<br>[V essai E2] `JSON.stringify(dependencyGraph(o))` est identique avant / après sur 56 liens. Les 8 extrémités couvrent : lisible ; « — » seul ; titre masqué seul ; deux valeurs sur trois ; masquée ; masquée avec « supprimé » et projet clôturé ; titre de 200 caractères ; et 3 sous-ensembles (avec ou sans plusieurs projets).<br>[V] Commande 2 : `portfolio-dependency-graph` 4/4, `portfolio-export-vsdx-droits` 3/3, `portfolio-export-vsdx` 5/5, `access-portfolio-export` 15/15 |
| 4. Test `portfolio-extremite-masquee.test.ts` : solide ? | **oui, avec des limites** | [V lecture] Le masquage vient de la logique réelle de K (`maskDependencyOverview`), pas d'un objet écrit à la main, et la défense en profondeur est testée à part.<br>Découpe `cell()` : coupe sur `<td>` à partir de `<tbody>`. Elle est juste pour un seul lien par rendu (cas de tous les tests), car `DependencyTable` émet des `<td>` sans attribut.<br>Les listes de fuites portent sur tout le HTML (`B-7`, `secret`, `Beta`, `p-beta`, `i-b7`), attributs compris. Elles sont complétées sur la cellule par la regex `Projet |clôturé|archivé|supprimé|Jalon|Terminé|échéance|début`.<br>Limites : ni `DependenciesTab` (« Retirer », cibles, message), ni comparaison complète du rendu lisible (seuls le bouton et « Projet Gamma (clôturé) » sont vérifiés), ni ordre des crochets. Mes essais E1, E3 et l'e2e couvrent ces trois manques (MC26-COORD-3).<br>[V] 5 mutations sur 6 détectées (voir « Mutations ») |
| 5. Parcours réel en mode équipe | **fait** | [V] Commande 8 : e2e ciblé, application Electron construite depuis `445c327`. Mise en place : espace créé par l'interface ; projets, objets, liens, suppression et comptes, rôles, attributions par le pont `projectOs.invoke`. Changements de compte par l'interface (« Membres et rôles »). Captures : `zz-onglet-lou.png`, `zz-portefeuille-max.png` (supprimées avec `test-results/`). Ce parcours a aussi révélé MC26-COORD-1 (hors du correctif) |

## Constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC26-COORD-1 | **mineur** (hors du correctif, préexistant, écran de l'enveloppe) | **Après un changement de compte, la barre latérale garde la liste des projets du compte précédent.**<br>[V e2e, 2e passage] Le propriétaire passe à Lou. La page contient alors `<button class="nav-sub">BetaZ</button>`. Pourtant `projects.list` pour Lou renvoie « Alpha » seul.<br>Sortie gardée : « BARRE LATERALE apres changement de compte (avant rechargement) : BetaZAlpha / projects.list (Lou) : Alpha / BARRE LATERALE apres rechargement : Alpha ».<br>[V lecture] `src/renderer/shell/WorkspaceLayout.tsx:21` : la requête `projects.list` ne se recharge que sur un avis `entityKind === 'project'`. La requête `access.status` de la ligne 20 se recharge, elle, sur `access_*`.<br>Le nom d'un projet illisible reste donc visible au compte suivant jusqu'au rechargement ou à la prochaine écriture de projet. Aucun titre d'objet n'apparaît. Sans lien avec `445c327` (fichier non modifié) | [P] À `WorkspaceLayout.tsx:21`, recharger aussi sur `x.entityKind.startsWith('access_') \|\| x.entityKind === 'workspace'`, comme à la ligne 20. Test : e2e de changement de compte avec un projet non lisible. Responsable à désigner par la coordination (enveloppe) |
| MC26-COORD-2 | mineur | **L'ordre des crochets d'`EndCell` n'est gardé par rien.** La mutation M4 (appel de `useOpenProject()` déplacé après le retour anticipé) n'est détectée ni par les tests (6/6) ni par le typage (exit 0). Le dépôt n'a pas `eslint-plugin-react-hooks`.<br>Les tests passent par `react-dom/server`, qui ne fait qu'un rendu : il ne peut pas voir un changement d'ordre entre deux rendus.<br>Le code actuel est conforme (point 2) | [P] Garder l'appel en tête, avec un commentaire « crochet avant le retour anticipé ». Ou ajouter la règle `react-hooks/rules-of-hooks` à un contrôle statique, quand le projet en adoptera un |
| MC26-COORD-3 | information | **Le test du correctif ne rend pas l'onglet `DependenciesTab`** (« Retirer », message, cibles) et ne compare pas tout le rendu lisible. Mes essais le font : E1 (101 extrémités, rendu identique), E3 (onglet complet depuis les réponses réelles, `useQuery` simulé) et l'e2e. Ils sont gardés dans `$SP/gen/mc28/essais-COORD-onglet.test.ts.txt` et `….spec.ts.txt` | [P] Facultatif : reprendre E3 (rendu de l'onglet depuis les réponses réelles en mode équipe) dans les tests du dépôt |
| MC26-COORD-4 | information | **Résidus visibles d'une extrémité masquée, tous sans nom ni contenu.** [V e2e] Il reste :<br>- `data-link` : identifiant opaque du lien, y compris d'un lien qui appartient à Beta dans « Nécessaire à » ;<br>- `data-dependency="—->A-1"` ;<br>- l'indicateur « entre projets », redondant avec le libellé ;<br>- l'existence d'un conflit : « ⚠ Conflit », avec le texte neutre « Conflit de dépendance avec un élément d’un projet non accessible. ».<br>Ces résidus sont conformes à la règle écrite de K (identifiants opaques gardés ; genre du conflit gardé, MC21-K-4) et au contrat | Aucune |
| MC26-COORD-5 | information | **Les cibles de dépendance sont filtrées plus strictement que le masquage.** Le filtre de `portfolio.targets` ne retient que `projects.get` (`access/service.ts:473-475`). La règle définitive du masquage ajoute (a) `items.get` de l'objet et (c) « Lire les dépendances » sans condition sur le projet.<br>Un objet en clair dans le tableau par (a) ou par (c) ne peut donc pas être choisi comme cible. Aucune fuite | Aucune pour ce correctif ; à noter pour K si la coordination veut aligner les deux règles |

## Mutations

Six mutations du code changé par `445c327`. Restauration par `git checkout --` après chacune ; `git status --short --untracked-files=no` vide à chaque fois. Journaux : `$SP/gen/mc28/O/mut/M*.log`.

| N° | Mutation | Test du correctif (6) | Mes essais (4) | Bilan |
|---|---|---|---|---|
| M1 | `shared.tsx` : branche masquée désactivée (`if (false && isMaskedEnd(end))`) | 4 échecs | 1 échec | détectée |
| M2 | `shared.tsx` : la branche masquée rend un bouton « Ouvrir le projet {projectName} » | 4 échecs | 1 échec | détectée |
| M3 | `shared.tsx` : la branche masquée affiche « supprimé » et « clôturé » / « archivé » | 1 échec (défense en profondeur) | 0 (K neutralise déjà ces valeurs) | détectée |
| M4 | `shared.tsx` : `useOpenProject()` déplacé après le retour anticipé | 0 échec ; typage exit 0 | 0 | **non détectée** (MC26-COORD-2) |
| M5 | `dependency-graph.ts` : `if (false && isMaskedEnd(end))` | 2 échecs sur 27 (tests du graphe et de l'export) | 1 échec | détectée |
| M6 | `shared.tsx` : condition élargie (`isMaskedEnd(end) \|\| end.projectStatus !== 'active'`), qui masquerait une extrémité lisible | 1 échec | 1 échec | détectée |

## Verdict : intégrable

Raisons :
- [V] aucune fuite d'une extrémité masquée dans le HTML, les noms accessibles, les cibles ni le message, dans l'onglet comme dans le portefeuille, en backend réel et dans l'application assemblée en mode équipe ;
- [V] le rendu d'une extrémité lisible est identique à l'octet près ;
- [V] le graphe `.vsdx` est inchangé ;
- [V] le typage et les 48 tests voisins sont verts ;
- [V] 5 mutations sur 6 sont détectées.

Restent deux mineurs. MC26-COORD-1 (barre latérale non rechargée au changement de compte) est préexistant et hors du correctif ; il est à confier. MC26-COORD-2 (ordre des crochets non gardé) ne touche pas le code actuel, qui est conforme.

## Complément : e0495ff (MC18-R-3, libellés d'historique)

Objet : `git show e0495ff`. Changements :
- `JournalPage.tsx` et `history-text.ts` : `reset_from_point` → « Décision remise en attente (décision reçue du point) » (minuscule à l'historique du projet), et `role_assigned` → « Attribution de rôle » ;
- nouveau test `tests/unit-web/history-libelles.test.ts`, qui lit `src/backend/**/*.ts` par `import.meta.glob` et la regex `/\baction: '([a-z_]+)'/g`, en sautant les lignes qui contiennent `checkServiceWrite`.

### Points vérifiés

| Point | État | Preuve |
|---|---|---|
| Libellé de `reset_from_point` exact et cohérent avec l'événement | **fait** | [V lecture] `proposals.ts:495-516` (`resetReplicatedDecision`) : la proposition repasse « en attente ». L'événement `entityKind: 'proposal'` porte `data.replaced` (statut remplacé), et l'auteur est « … — décision reçue du point ».<br>Deux appelants dans `sync/service.ts` :<br>- ligne 883 : acceptation de ce poste refusée par le point ;<br>- ligne 1141 : rejet local remplacé par l'acceptation du point, puis rejeu.<br>Le Journal affiche « Proposition · <sujet> » puis le libellé (`JournalPage.tsx:114,331-333`) : la ligne se lit bien. Le libellé est celui que R a proposé (`docs/chantiers/R-noyau.md:162`) et que demande la revue MC18-R (ligne 105) |
| Libellé de `role_assigned` exact et cohérent | **fait, avec un mineur** | [V lecture] `phases.ts:188-219` (`assignRole`) : rôle **de projet** (ADR-R7, information seulement, aucun droit). L'action sert aussi au **retrait** : `person: null`, résumé « Rôle « X » : attribution retirée ». Voir MC26-COORD-8 |
| Test : libellés exacts | **fait** | [V] commande 9 : 2/2. Le premier test fixe les quatre libellés et `actionLabel` |
| Garde-fou : juste ? | **en partie** | [V] commande 11.<br>Faux positifs : aucun aujourd'hui. Les seuls `action: 'update'` et `'delete'` sont des appels `checkServiceWrite` sur une ligne (`imports/service.ts:741,745`), bien sautés. Un appel écrit sur plusieurs lignes ferait échouer le test bruyamment, sans rien laisser passer.<br>Faux négatifs : la regex ne voit pas les actions passées **en argument** aux méthodes `record(…)` des modules fournisseurs, enregistrements et messagerie (20 actions). Elle ne voit pas non plus les ternaires, les variables ni les gabarits ; les actions préfixées (`meetings.*`, `documents.*`) se replient sur le libellé du module, ce qui est correct.<br>Trois actions réelles sont **aujourd'hui sans libellé** : MC26-COORD-6. Le garde-fou ne vérifie pas non plus la table de l'historique du projet : MC26-COORD-7 |
| Typage | **fait** | [V] commande 10 : exit 0 |

### Constats (e0495ff)

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC26-COORD-6 | mineur (préexistant ; le message du commit en dit plus que le test) | **Le garde-fou ne voit pas les actions passées en argument à `record(…)`.** Trois actions de projet s'affichent sous leur nom technique au Journal et à l'historique du projet : `proposed`, `send_failed` et `sent`, inscrites par `connectors/mail-service.ts:282,382,388` avec `projectId: r.project_id` (ligne 138).<br>[V] Mutation H2 (`'tested'` → `'tested_x'` dans `providers/service.ts:564`) : **non détectée**.<br>Le message du commit annonce « toute action littérale inscrite à l'historique » : c'est vrai des seules propriétés `action: '…'` | [P] Ajouter les libellés de ces trois actions (par exemple « Message proposé », « Échec d'envoi », « Message envoyé »). Étendre la lecture aux appels `this.record(…, '…'` des modules qui passent l'action en argument, ou faire déclarer leurs actions par ces modules. Sinon, écrire la limite dans le test |
| MC26-COORD-7 | mineur | **L'historique du projet (`history-text.ts`) n'est pas couvert par le garde-fou**, qui ne lit que la table du Journal. [V] Commande 11 : 16 actions captées n'ont pas de libellé à l'historique du projet. Celles d'un projet : `policy_set`, `secret_set` (`connectors/service.ts:377,415`, `projectId: r.project_id`), plus les trois de MC26-COORD-6. `MODULE_LABELS` de l'historique n'a pas `extensions` (le Journal l'a) | [P] Même contrôle pour la table de l'historique du projet, restreint aux actions inscrites avec un `projectId`. Ou écrire la limite |
| MC26-COORD-8 | mineur (libellé) | **« Attribution de rôle » couvre aussi le retrait**, et prête à confusion avec les rôles d'accès (`access.assigned` → « Comptes et droits »). [V lecture] `phases.ts:209-217` : même action pour « attribué à » et « attribution retirée » ; le résumé détaille | [P] « Rôle du projet attribué ou retiré » (Journal) et « rôle du projet (attribution) » (historique), ou garder et laisser le résumé préciser. Choix de libellé laissé à la coordination |
| MC26-COORD-9 | information | Le libellé de `reset_from_point` est conforme et cohérent avec ses deux appelants (voir les points vérifiés). Après le rejeu de la ligne 1141, le Journal montre « Décision remise en attente… » puis « Proposition acceptée » : la suite est lisible | Aucune |

### Mutations (e0495ff)

| N° | Mutation | Résultat |
|---|---|---|
| H1 | `phases.ts` : `action: 'role_assigned'` → `'role_changed'` (action littérale sans libellé) | **détectée** : « role_changed (../../src/backend/modules/core/phases.ts) », 1 échec sur 2 |
| H2 | `providers/service.ts:564` : `this.record(id, 'tested', …)` → `'tested_x'` (action en argument sans libellé) | **non détectée** (2/2) : MC26-COORD-6 |

Restauration par `git checkout --` ; `git status --short` vide.

### Verdict e0495ff : intégrable sous réserves

Raisons :
- [V] les deux libellés sont exacts et cohérents avec les événements ;
- [V] le test passe et le typage est vert ;
- [V] le garde-fou détecte une action littérale sans libellé (H1).

Réserves (mineures) : le garde-fou est plus étroit que ce qu'annonce le commit. Il ne voit ni les actions passées en argument (trois actions de la messagerie sont aujourd'hui sans libellé, MC26-COORD-6), ni la table de l'historique du projet (MC26-COORD-7). Le libellé « Attribution de rôle » couvre aussi le retrait (MC26-COORD-8). Il faut corriger ces points ou en écrire les limites.

## Suites données par la coordination (2026-10-01)

- **445c327** (MC20-K-2 côté onglet, « intégrable ») : intégré.
- **e0495ff** (MC18-R-3, « intégrable sous réserves ») : MC26-COORD-6, -7, -8 corrigés (`b094591` : une seule table des libellés dans `src/renderer/features/projects/action-labels.ts`, historique d'un projet qui s'y rabat, garde-fou étendu aux aides des modules, libellés de la messagerie, « Rôle de projet (attribution ou retrait) »), vérifiés (`2026-10-01-moment-C-MC26-COORD-onglet-2.md`) ; intégré.
- **MC26-COORD-1** (mineur, préexistant) : corrigé (`bd7a425` : barre latérale relue au changement de compte ou de droits ; e2e `tests/e2e/barre-laterale-compte.spec.ts`, en échec sans le correctif), vérifié (levée).
- **MC26-COORD-2** (ordre des crochets non protégé) : noté ; la règle de lint `react-hooks` demanderait une nouvelle dépendance de développement (évaluation de licence) : point ouvert de la coordination, non traité dans ce moment C. MC26-COORD-3 à -5, -9 : notés.
