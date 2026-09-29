# Vérification ciblée de levée : relance 2 de la mission 3 du chantier N (extensions qui exécutent du code)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Aucun commit, push, checkout ni écriture dans le dépôt principal. Tout a été fait dans un worktree jetable (`lev5-N`), retiré à la fin.

Détail des effets sur le dépôt principal :
- `.git` : deux `git fetch origin` ; le worktree `lev5-N` ajouté puis retiré (`git worktree remove --force`, puis `git worktree prune`).
- Fin de la vérification : `git status` vide.
- La tête locale vaut `421b544` : c'est la coordination qui l'a avancée pendant la vérification, pas le relecteur.
- Les worktrees `lev5-G`, `lev5-K`, `lev5-K-M`, `lev5-L`, `lev5-M`, `lev5-kit`, `wt-ec25` et `wt-mc5` appartiennent à d'autres travaux. Ils sont intacts.

**Têtes vérifiées**

| Moment | Branche N (`origin/claude/chantier-n-extensions-code`) | Assemblage (`origin/claude/cool-curie-c6snmd`) |
|---|---|---|
| Début (22:20Z) | `de386b2`. Deux commits non intégrés sur la base `03da945` :<br>• `9b75f88` (16:11:47Z) : accusé de réception, avance rapide sur `09e08ea` ;<br>• `de386b2` (16:22:50Z) : relance 2 | `03da945` |
| Fin (22:47Z) | `de386b2`, inchangée | `421b544` (22:20:47Z) |

Précisions sur les têtes :
- `421b544` ne touche que 9 fichiers de `docs/` : décisions R-35 à R-37, `ECARTS.md` et le registre.
- `git merge-tree --write-tree 421b544 de386b2` : la fusion se fait sans conflit.
- Fusion à blanc `03da945` + N : fusion automatique, 7 fichiers, +280 / −23.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git diff --stat 03da945 HEAD`, comparé à la section « Fichiers attribués » de la fiche de N | `lev5-N` | [V] 7 fichiers, **tous attribués à N** :<br>• `broker.ts`, `service.ts` et `src/core/extensions/permissions.ts` ;<br>• `extensions-writes.test.ts`, `extensions-schedule.test.ts`, `tests/e2e/extensions-apply.spec.ts` (nouveau) ;<br>• la fiche.<br>Aucun contrat, aucune migration. Ni `main.ts`, ni `src/preload/**`, ni `src/main/extension-host/**` |
| `npx vitest run` sur les 7 fichiers de N (1er passage, charge moyenne 10) | `lev5-N` | 105 réussis, **1 échec par délai dépassé** (20 s) : « épuisement : exécution planifiée arrêtée à la limite… », essai inchangé par la relance (LN4-7) |
| `npx vitest run tests/integration/extensions-schedule.test.ts` seul | `lev5-N` | 12 réussis |
| `npx vitest run` sur les 7 fichiers de N (2e passage) | `lev5-N` | **7 fichiers, 106 tests réussis** |
| `npx vitest list` sur `extensions-writes` et `extensions-schedule` | `lev5-N` | 19 et 12 tests |
| `npx vitest run` sur 9 fichiers de non-régression :<br>• `extensions` (intégration et unitaire), `extensions-code` (unitaire) ;<br>• `extensions-x3-securite`, `extension-active-content`, `extensions-formats` ;<br>• `migrations-frozen`, `proposals-kinds`, `sensitive-operations` | `lev5-N` | **160 réussis, 1 ignoré** |
| `npm run typecheck` | `lev5-N` | sortie 0 (node et web) |
| `npm run lint:boundaries` | `lev5-N` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --chantier N` | `lev5-N` | Mode complet. 0 bloquant nouveau, 0 bloquant connu, 0 à examiner, 0 information : **« aucun chevauchement trouvé »** |
| Essais du relecteur `tests/integration/zz-lev5-n.test.ts` (V1 à V5, dont V1b et V3a à V3d) | `lev5-N` | **9 réussis** (voir ci-dessous). Copie : `$SP/essais-mc5-N.test.ts.txt` |
| `python3 $SP/mut-lev5-n.py` : NM1 à NM20 contre les 7 fichiers de N | `lev5-N` | **16 détectées sur 20**. `git status` propre après chacune. Journaux : `mut-lev5-n.log`, `mut-lev5-n.json` |
| `python3 $SP/mut-lev5-n.py --essais NM10 NM13 NM14 NM20` | `lev5-N` | 3 détectées sur 4. NM20 (texte de la description) survit. Journal : `mut-lev5-n-essais.log` |
| NM21 (bandeau retiré, LM22 rejouée) : `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/extensions-apply.spec.ts`, puis restauration | `lev5-N` | build : sortie 0. **E2e en échec : mutation détectée** (« element(s) not found » sur `getByRole('note')`). Source restaurée, `git status` propre |
| Même build et même e2e, sans mutation | `lev5-N` | build : sortie 0. **1 e2e réussi** |
| `id tester` | poste | « no such user » |
| Journal `$SP/mc5-verify.log` de la coordination | lecture | Voir le détail ci-dessous |

**Journal `$SP/mc5-verify.log` : `npm run verify` de la coordination.**
- Assemblage `mc-essai-5` = `0261250`, sur les cinq branches. Il contient N à `de386b2` : second parent de `bacfd45`.
- Ligne finale : **`exit=0`**.
- Vitest : 155 fichiers réussis, 1 ignoré ; **1 840 réussis, 7 ignorés**.
- E2e : **72 réussis, 1 ignoré**. L'ignoré est le n° 20, hôte non root. `extensions-apply.spec.ts` (n° 17) a réussi.

**Essais du relecteur, résultats [V]**

- **V1 (LN3-1).** Extension avec `data.write` seul sur le projet P1, sans `data.read`. Onze appels `proposals.create` :
  - objet absent ;
  - vraie révision ;
  - titre inchangé (le noyau aurait répondu « ne change rien ») ;
  - révision fausse, révision 999999 ;
  - transition vers l'état courant, vers un état valide, vers un état inconnu ;
  - objet supprimé ;
  - objet d'un projet hors accord ;
  - transition d'une décision.

  Résultat :
  - chaque réponse vaut **exactement** `{ok:false, error:{code:'unavailable', message:'Donnée introuvable ou hors du périmètre accordé : l'appel est refusé.'}}` (`toEqual`) ;
  - espion sur `app.call` et `runServiceOperation` : **0 appel `proposals.create`, 0 opération de service** ;
  - aucune proposition dans P1 ni P2 ;
  - journal : seulement les traces du courtier (« révision de base non remise… », « objet absent », « objet hors de la portée de l'accord data.write »), aucun CONFLICT ni VALIDATION.
- **V1b (LN3-1 avec le module `access` réel).** Mode équipe. Bob a `extensions.run` et `proposals.create` sur P1, sans droit de lecture. L'extension a `data.read` sur l'espace et `data.write` sur P1.
  - `items.get` et `items.list` refusés par K : rien n'est servi.
  - `update` et `transition` : réponse identique à l'objet absent, aucune création.
  - La création reste possible : seul appel au noyau.
- **V2 (limite écrite).** L'objet est lu à la révision 1, puis une personne met la priorité à « haute » (révision 2).
  - Propositions sur la révision 1 : valeur juste (« haute »), valeur fausse, transition.
  - Proposition sur la révision 2, jamais servie.
  - Les quatre donnent la même réponse que l'objet absent, et rien n'est créé.
  - Journal : `CONFLICT` pour les trois propositions sur la révision 1 ; le noyau vérifie la révision (`targetOf`) avant de comparer les valeurs.
  - Aucune valeur de la nouvelle révision n'est apprise. Seul le changement est apparent, comme l'écrit l'ADR-N9.
- **V3a (LN3-2, autre chemin : mise à jour non signée).** La v1 non signée a `data.apply`. La v2 non signée déclare `relaysAiOutput`. La personne reconduit **tous** les accords (`keepGrants`).
  - Inspection : `grantsNeedReconfirmation = true`, constat `ai_output_apply_revoked` présent.
  - `data.apply` est quand même retiré, avec le motif « version qui déclare relayer la sortie d'un assistant (IA) … (D-08, EC-53) ».
  - `grantsKept` de l'événement `extensions.installed` : `data.read` et `data.write` seulement.
  - L'exécution suivante : proposition en attente, objet inchangé.
- **V3b (accord donné après l'inspection).** `data.apply` est accordé à la v1 **après** l'inspection de la v2.
  - Il est retiré à l'installation, avec le motif : l'état est lu au moment de la transaction.
  - Refusés ensuite (`VALIDATION`) : `extensions.grant` de `data.apply` ; réinstallation du paquet v2 identique avec `data.apply` demandé ; réinstallation de la v1, plus ancienne (rétrogradation bloquante).
- **V3c (exécution en cours de la v1 pendant la mise à jour).**
  - Installation acceptée. Exécution `stopped` avec le message « accord « Appliquer sans confirmation » retiré (sortie d'IA relayée) ».
  - L'appel suivant est refusé (`token`). Rien n'est appliqué, aucune proposition.
- **V3d (réinstallation).** Un accord `data.apply` est posé en base sur une version qui relaie une IA, comme dans un espace créé avant la relance.
  - Le courtier répond `pending` avec `confirmation_required`, objet inchangé.
  - La réinstallation du paquet identique annonce `ai_output_apply_revoked` et retire l'accord avec son motif.
- **V4 (création, information).** Extension avec `data.write` sur l'espace :
  - dans un projet actif : proposition créée ;
  - dans un projet clos (état posé en base) : `unavailable` ;
  - dans un projet inexistant, ou avec un type inconnu : `unavailable`.

  Voir LN4-4.
- **V5 (texte interne).** Extension avec `data.read` et `data.write`. Propositions sur un objet servi : titre inchangé, transition inconnue. Proposition sur un objet non servi.
  - Toutes les erreurs portent le texte unique.
  - Aucune réponse ne contient CONFLICT, VALIDATION, « relisez », « révision », « supprim », « Bob », « RH », etc.
  - L'application par politique d'une révision servie rend `accepted`.
- **Code isolé.** `src/main/extension-host/**` n'est pas modifié. Toute réponse au code passe par `RunBroker.handle`, qui rend `Refusal.message` : le texte fixe `UNAVAILABLE` pour toute `PosError`. Les traces restent au journal des appels (`broker.ts`, `catch` de `handle`).

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LN3-1 (réserve) | **levé** | [V] `broker.ts:494-496`.<br>• Pour `update` et `transition`, `itemId:baseRev ∈ served` est exigé **avant** `runServiceOperation` et `app.call('proposals.create')`. Sinon, le courtier lève `unavailable(trace)`.<br>• `served` n'est rempli que par `items.get` et `items.list`, après le contrôle `coveredBy` et la trace.<br>• Réponse identique pour un objet absent, non servi, supprimé ou hors accord : V1, V1b, V5.<br>• Aucun appel au noyau (espion V1) ; rien de créé.<br>• Plus d'oracle sur la révision, la valeur ou l'état ; une révision périmée n'apprend que le changement (V2).<br>• Tests L3a, L3d, L3b et L3e de N. NM1 à NM7 détectées par les tests de N.<br>• Limite écrite dans l'ADR-N9 (fiche, puce « Révision servie exigée avant le noyau (LN3-1) »).<br>• La description de `data.write` dit ce qui est vérifié : « … n'est proposé que sur la révision de l'objet lue par l'extension pendant l'exécution (il faut donc aussi « Lire des données »…) ». Ce texte n'est couvert par aucun test (NM20, LN4-5). |
| LN3-2 (mineur) | **levé** | [V] `service.ts:477-485` (inspection) et `:776-782`, `:834` (installation).<br>• Accords `data.apply` en vigueur **au moment de la transaction** retirés avec un motif tracé (`extensions.permission_revoked`), exclus de `grantsKept`, exécutions arrêtées.<br>• Chemins vérifiés :<br>  – mise à jour de même clé (L6a de N) ;<br>  – mise à jour non signée avec reconduction explicite (V3a) ;<br>  – accord donné après l'inspection (V3b) ;<br>  – réinstallation du paquet identique (V3d) ;<br>  – rétrogradation et accord ultérieur refusés (V3b).<br>• Aucun autre chemin n'écrit `extension_grants` ni `current_version` : recherche `grep` dans `src/`. L'export de sauvegarde est en lecture seule, et `extensions.create` produit un paquet sans code.<br>• NM8, NM9, NM11, NM12 et NM15 détectées par N. NM10, NM13 et NM14 seulement par les essais du relecteur (LN4-1). |
| LN3-3 (mineur) | **levé** | [V] Mutations rejouées :<br>• L3b et L3e : NM3, NM6 (= LM7) et NM7 (= LM6) détectées ;<br>• L4c : NM18 (= LM11) détectée ;<br>• L6a et défense du courtier : NM16 (= LM19) et NM17 (= LM20) détectées ;<br>• e2e du bandeau `extensions-apply.spec.ts` : NM21 (= LM22) détectée après rebuild.<br>L3a et L3d sont aussi repris. |
| LN3-4 (information) | **levé** | [V] Phrase « Répartition (LN3-4) » dans l'ADR-N9 : `refused` pour une transition vers un état terminé ou qui exige un commentaire ; `confirmation_required` ne vient que du courtier. Conforme au code (`applyByPolicy`). |
| LN3-5 (information) | inchangé | Gardé en mémoire par la coordination ; hors périmètre de la relance. Non rejoué. |
| LN3-6 (information) | en partie | [V] `docs/conception/EXTENSIONS_CODE.md` (fichier de la coordination) ne mentionne toujours ni `baseRev`, ni `relaysAiOutput`, ni `pendingReason` (`grep`). Suite de la coordination, pas de N. |
| Point 5 (accord propre au poste) | en attente, conforme | [V] Fiche, compte rendu, « En attente » : après l'inscription d'un poste par K. |
| D-08 | respecté | [V] Une extension qui déclare `relaysAiOutput` n'a d'application par politique par aucun chemin essayé. Trois barrières :<br>• accord refusé (NM19 = LM18 détectée) ;<br>• accord antérieur retiré à l'installation (V3a à V3d) ;<br>• courtier (`confirmation_required`, NM16 et NM17 détectées).<br>Pour une extension qui ne déclare rien, décision R-36 du propriétaire : hors du périmètre vérifié. |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LN4-1 | mineur | **Trois gardes de LN3-2 ne sont exercées par aucun test de N.** Elles survivent aux 106 tests de N [V] :<br>• NM10 : un accord reconduit explicitement (`keepGrants`, mise à jour non signée) échappe au retrait ;<br>• NM13 : exécutions en cours non arrêtées au retrait ;<br>• NM14 : l'événement `extensions.installed` annonce `data.apply` dans `grantsKept`.<br>Les trois sont détectées par V3a et V3c.<br>NM13 ne rompt pas D-08 : le courtier relit les accords à chaque appel. Elle contredit le compte rendu (« exécutions en cours arrêtées ») et la règle R2-N-2. | Reprendre V3a (reconduction explicite et `grantsKept`) et V3c (exécution en cours arrêtée) dans `extensions-writes.test.ts`. |
| LN4-2 | mineur | **L'écran propose de reconduire un accord qui sera retiré.** Cas : mise à jour sans identité commune vers une version qui déclare `relaysAiOutput`.<br>• `InstallDialog.tsx:150-160` affiche « Reconduire « data.apply » » pour chaque accord existant, sans exception.<br>• Le serveur le retire quand même, avec son motif (V3a).<br>• Le constat `ai_output_apply_revoked` de l'inspection l'annonce, mais la case cochée ne produit aucun effet visible avant la fiche de l'extension.<br>[V] par lecture du code et par V3a. Non rejoué en e2e. | Pour `data.apply` quand le manifeste déclare `relaysAiOutput` : case désactivée ou mention « sera retiré (sortie d'IA relayée) ». |
| LN4-3 | mineur | **Commentaires de code périmés depuis LN3-1.**<br>• `broker.ts:170-176` (champ `served`) et `src/core/extensions/sensitive.ts:22-24` disent encore qu'une révision non remise « attend une personne ». Elle est désormais refusée avant la création.<br>• La doc de `EXTENSION_PENDING_REASONS` (`sensitive.ts:54`) ne dit pas que `not_read` est devenu une défense en profondeur inatteignable. L'ADR-N9 de la fiche, elle, le dit.<br>[V] lecture. | Mettre ces trois commentaires en accord avec l'ADR-N9. |
| LN4-4 | information | **Création : un oracle subsiste sur un projet couvert par `data.write`**, hors du périmètre de LN3-1 (`update` et `transition`).<br>• Sans `data.read`, la réponse distingue un projet actif (proposition créée) d'un projet clos ou archivé, d'un type inconnu ou de valeurs invalides (`unavailable`) [V] V4.<br>• Portée faible : l'identifiant du projet doit être connu (il n'est pas énumérable sans `data.read`), et l'accord `data.write` doit le couvrir.<br>• Inhérent à la création : une proposition ne peut pas être créée dans un projet clos. | Écrire cette limite dans l'ADR-N9 (coordination ou N) ; aucune correction de code. |
| LN4-5 | information | **Textes et bornes non vérifiés par les tests.**<br>• NM20 : la description de `data.write`, revenue à l'ancien texte, survit à tous les tests, y compris ceux du relecteur.<br>• L'essai « épuisement : limite d'appels atteinte, exécution arrêtée, propositions bornées » (`extensions-writes`) : depuis LN3-1, avec `data.write` seul, les 600 `update` sont refusés avant le noyau. Aucune proposition n'est créée, donc `toBeLessThanOrEqual(500)` ne vérifie plus rien. La limite d'appels reste exercée (`stopped`).<br>[V] lecture du test ; V1 montre qu'aucune proposition n'est créée sans lecture. | Facultatif :<br>• ajouter `data.read` et une lecture en tête de cet essai (ou des créations), pour borner réellement les propositions ;<br>• vérifier la description dans un test unitaire. |
| LN4-6 | information | **Accord `data.apply` antérieur à la relance, sur une version qui relaie déjà une IA** (espace créé avec `09e08ea`, avant LN3-2).<br>• Il reste affiché « en vigueur » jusqu'à la prochaine installation. Aucune migration de rattrapage.<br>• Il est inerte : le courtier répond `confirmation_required` [V] V3d.<br>• Une réinstallation du paquet identique le retire avec son motif [V] V3d.<br>[H] Aucun espace de ce type n'a été distribué. | Aucune, sauf si des espaces de recette existent : réinstaller l'extension. |
| LN4-7 | information | **Essai sensible à la charge.** « épuisement : exécution planifiée arrêtée à la limite… » (`extensions-schedule.test.ts:142`, 600 appels tracés) a dépassé 20 s quand cinq relecteurs tournaient en même temps (charge moyenne 10).<br>Il réussit seul, au 2e passage et dans `mc5-verify.log`. Il n'a pas été modifié par la relance [V]. | Coordination : surveiller ; délai propre à l'essai si cela se répète. |

## Mutations

Chaque mutation est un remplacement unique (trois pour NM7), suivi des tests puis de la restauration ; `git status` est propre après chacune.
- Colonne « Tests de N » : les 7 fichiers de N, et l'e2e `extensions-apply.spec.ts` pour NM21.
- Colonne « Essais » : `zz-lev5-n.test.ts`, lancé seulement sur les survivantes.

| Mutation | Fichier | Tests de N | Essais du relecteur |
|---|---|---|---|
| NM1 : révision servie non exigée avant le noyau | `broker.ts` | détectée (L3a/L3d, L3b/L3e, révision non remise) | — |
| NM2 : exigée pour `update` seulement | `broker.ts` | détectée (L3a/L3d) | — |
| NM3 : révision servie de n'importe quel objet acceptée | `broker.ts` | détectée (L3b/L3e) | — |
| NM4 : code distinct (`not_read`) pour « non servi » | `broker.ts` | détectée | — |
| NM5 : trace du journal rendue au code | `broker.ts` | détectée (L3a/L3d) | — |
| NM6 (LM7) : `items.list` sert aussi les objets retenus | `broker.ts` | détectée (L3b/L3e) | — |
| NM7 (LM6) : clé sans l'objet, aux trois endroits | `broker.ts` | détectée (L3b/L3e) | — |
| NM8 : accords `data.apply` non retirés à l'installation | `service.ts` | détectée (L6a) | — |
| NM9 : retrait calculé mais non appliqué | `service.ts` | détectée (L6a) | — |
| NM10 : accord reconduit explicitement gardé | `service.ts` | **survit** | détectée (V3a) |
| NM11 : inspection sans constat ni `granted=false` | `service.ts` | détectée (L6a) | — |
| NM12 : inspection affiche `data.apply` « déjà accordée » | `service.ts` | détectée (L6a) | — |
| NM13 : exécutions en cours non arrêtées | `service.ts` | **survit** | détectée (V3c) |
| NM14 : `grantsKept` annonce `data.apply` | `service.ts` | **survit** | détectée (V3a) |
| NM15 : motif du retrait non tracé | `service.ts` | détectée (L6a) | — |
| NM16 (LM19) : le courtier applique pour une extension qui relaie une IA | `broker.ts` | détectée (défense en profondeur) | — |
| NM17 (LM20) : déclaration non transmise au courtier | `service.ts` | détectée (défense en profondeur) | — |
| NM18 (LM11) : exécution planifiée créée non notée au marqueur | `service.ts` | détectée (L4c) | — |
| NM19 (LM18) : accord `data.apply` permis à une extension qui relaie une IA | `service.ts` | détectée | — |
| NM20 : description de `data.write` revenue à l'ancienne | `permissions.ts` | **survit** | survit (texte, LN4-5) |
| NM21 (LM22) : bandeau de la fenêtre d'accord retiré | `CodePanel.tsx` | détectée (e2e `extensions-apply.spec.ts`, après rebuild) | — |

**Total : 17 détectées sur 21 par les tests de N (16 sur 20 en vitest, 1 sur 1 en e2e). Avec les essais du relecteur : 20 sur 21.** La seule survivante, NM20, est un texte d'aide sans comportement.

## Vérité du compte rendu

**Conforme [V]**

- **Fichiers annoncés** : `broker.ts`, `service.ts`, `permissions.ts`, les deux fichiers d'essais, l'e2e nouveau et la fiche. C'est exactement le diff. Aucune dépendance, aucune migration, aucun fichier d'un autre responsable.
- **Décomptes par fichier** :
  - `extensions-writes` : « 19 essais, +4 et 4 adaptés ». `vitest list` donne 19 ; le diff montre 4 essais ajoutés et 4 adaptés (révision périmée, révision non remise, `data.apply` retiré, `data.write` retiré pendant l'exécution) ;
  - `extensions-schedule` : « 12, +1 », vérifié par `vitest list`.
- **Décompte global** : « 1813 tests réussis, 7 ignorés (153 fichiers, 1 ignoré) », conforme **par calcul**.
  - `$SP/verify-mc3b.log` (16:08Z, juste avant la publication de `09e08ea` [H]) : 1 808 réussis, 7 ignorés, 153 fichiers.
  - N ajoute +5 tests et aucun fichier vitest.
- **E2e** : « 72 e2e réussis, 1 ignoré » donne 71 + 1 nouvel e2e. Même décompte dans `mc5-verify.log`, sur l'assemblage qui contient `de386b2`.
- **Contenu** :
  - « L3a/L3d : 10 appels tracés « révision de base non remise », aucun texte du noyau au journal, aucune proposition » : vrai (test de N ; V1) ;
  - « L6a : accord `data.apply` retiré, motif tracé, rien appliqué » : vrai ;
  - « exécutions en cours arrêtées » : vrai (V3c), mais non testé par N (LN4-1).
- **Limites écrites** : ADR-N9 et compte rendu (révision périmée ; EC-53 repose sur la déclaration de l'éditeur).
- **Horodatages du journal de la fiche** : 16:12Z et 16:22Z, pour des commits à 16:11:47Z et 16:22:50Z. Ils concordent à l'arrondi près.
- **`check-overlaps`** : « 0 bloquant » ; le relecteur obtient « aucun chevauchement trouvé ».

**Inexact ou incomplet**
- Le compte rendu ne signale pas trois points :
  - l'essai « épuisement … propositions bornées » ne borne plus rien (LN4-5) ;
  - les commentaires de `broker.ts` et `sensitive.ts` sont restés à l'ancienne règle (LN4-3) ;
  - les trois gardes de LN3-2 ne sont pas testées (LN4-1).
- **Non vérifiable ici** : « `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis (l'utilisateur `tester` existe sur ce poste) », car `id tester` donne « no such user » sur ce poste. Le journal de la coordination montre ce test ignoré (n° 20).
- **Non vérifiable ici** : « aucun dossier `/tmp/pos-host-*` restant », qui concerne le poste de N.

## Verdict

**Levée.**

- LN3-1 est levé : pour `update` et `transition`, la révision servie est exigée avant tout appel au noyau. Un objet non servi reçoit une réponse identique à un objet absent, rien n'est créé, aucun appel au noyau n'a lieu, et aucune valeur n'est apprise.
- LN3-2 est levé : l'accord `data.apply` est retiré avec son motif par tous les chemins d'installation essayés, et D-08 tient.
- LN3-3 et LN3-4 sont levés.
- Aucune régression : typecheck, frontières, chevauchements et tests ciblés sont verts, et le `verify` de la coordination sur l'assemblage qui contient `de386b2` sort à 0.

Les nouveaux constats sont mineurs ou d'information, à reprendre dans une relance ultérieure :
- LN4-1 : tests des gardes de LN3-2 ;
- LN4-2 : case « Reconduire » ;
- LN4-3 : commentaires ;
- LN4-4 à LN4-7 : limites et informations.

Fichiers utiles (scratchpad `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/`) :
- `essais-mc5-N.test.ts.txt` ;
- `mut-lev5-n.py`, `mut-lev5-n.log`, `mut-lev5-n.json`, `mut-lev5-n-essais.log`, `mut-lev5-n-essais-sel.json` ;
- `lev5-n-cible.log`, `lev5-n-cible2.log`, `lev5-n-sched.log`, `lev5-n-nonreg.log`, `lev5-n-essais.log` ;
- `lev5-n-typecheck.log`, `lev5-n-bound.log`, `lev5-n-overlaps.log` ;
- `lev5-n-build.log`, `lev5-n-e2e.log`, `lev5-n-build-nm21.log`, `lev5-n-e2e-nm21.log`.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance 2 de N (`de386b2`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  vérification, avec K, M, L et G ; `npm run verify` sur l’assemblage final (cinq branches, libellés du journal, version 0.7.0) : vitest 1 840 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 72 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0. Aucune migration nouvelle.
- **Décision R-36 du propriétaire** (REP-20260929-2215-R-36, après cette vérification) : `data.apply` avec
  `network.hosts` **n'est pas interdit** ; l'utilisateur est averti **au moment des écritures**. À N : compte rendu
  visible de chaque exécution qui a appliqué des écritures sans confirmation (nombre, objets, lien vers l'historique),
  avec rappel quand l'extension accède aussi au réseau ; rien n'est bloqué ; tests (affiché après une exécution qui
  applique, absent sinon, rappel réseau) et e2e. EC-53 se ferme à son intégration.
- **Recette Windows (option B)** : constat de la préparation de la recette 0.7.0 (lecture du code) : sous Windows, le
  message d'échec d'une extension à code est « Exécution impossible : » suivi de la raison de `PLATFORM_ACTIVATION.win32`,
  sans « aucun repli » ; `extensions-code.spec.ts` (l. 82) et `extensions-host.spec.ts` (`expectExplicitFailure`)
  l'attendent : le script `verifier-windows.ps1` s'arrêterait avant de construire l'installateur. À N, en priorité :
  ajouter « aucun repli » aux raisons Windows et macOS (ou rendre ces assertions propres à la plateforme).
- **Relance suivante (mineurs)** : LN4-1 (essais V3a et V3c repris), LN4-2 (case « Reconduire » de `data.apply`
  désactivée ou annotée quand la version déclare `relaysAiOutput`), LN4-3 (commentaires), LN4-4 (limite écrite dans
  l'ADR-N9), LN4-5 (facultatif). LN4-6, LN4-7 : information. `docs/conception/EXTENSIONS_CODE.md` : à compléter par
  la coordination (LN3-6).
