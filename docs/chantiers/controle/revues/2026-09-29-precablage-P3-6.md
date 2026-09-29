# Revue indépendante du pré-câblage P3-6 (propositions de modification et de transition)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule),
  reproduit par la coordination sans modification de fond. Le traitement des constats par la coordination est en fin
  de document (section « Traitement des constats »).

- Date : 2026-09-29
- Commit revu : `614bc8e` sur `origin/claude/cool-curie-c6snmd` (diff `7fae8b0..614bc8e`)
- Relecteur : revue indépendante, en lecture seule. Le dépôt principal n'a pas été modifié : il est toujours sur `claude/cool-curie-c6snmd` à `614bc8e`, sans changement local. Le worktree jetable a été supprimé.

**Verdict : à corriger avant usage par N (bloquants listés).** Il n'y a qu'un bloquant, P36-3, qui se corrige en une ligne et un test. Une fois P36-3 corrigé, le pré-câblage est utilisable sous les réserves P36-1, P36-2, P36-4 et P36-5. La partie « application par politique » du point 4 de N doit attendre P36-5.

## 1. Commandes exécutées et résultats (faits vérifiés)

Toutes les commandes ont tourné dans le worktree jetable `wt-revue-P36`, au commit `614bc8e`.

| Commande | Résultat |
|---|---|
| `npx vitest run tests/integration/proposals-kinds.test.ts tests/unit/meetings.test.ts tests/integration/meetings.test.ts tests/integration/providers-simulated.test.ts` | 4 fichiers, **51 tests réussis** (6,9 s) |
| `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/proposals.spec.ts` | **1 réussi** (2,2 s) |
| `npm run typecheck` | 0 erreur |
| `npx vitest run` (suite complète) | 133 fichiers réussis, 1 ignoré ; **1 544 tests réussis**, 4 ignorés (118,6 s) |
| `git merge-tree --write-tree 614bc8e origin/claude/chantier-{n-extensions-code,m-fournisseurs,k-collaboration}` | **Aucun conflit** (arbres `19e9198`, `87c180a`, `36cf3a4`) |
| Arbres fusionnés extraits (`git archive`) : `tsc` node et web | N, M et K : 0 erreur |
| Arbres fusionnés : tests qui touchent les propositions, l'accès, la capture et la synchronisation | N : 25 fichiers, 254 tests réussis ; M : 25 fichiers, 256 tests ; K : 26 fichiers, 255 tests |
| Essais de la revue (8 tests jetables, fichier gardé dans le scratchpad : `p36-essais.test.ts.txt`) | Résultats cités ci-dessous : E3 à E9 (données), A1 à A3 (accès), M1 (migration) |
| 12 mutations ciblées (`p36-mutations.py`) | 8 détectées, 4 survivent (voir §4) |

## 2. Réponses aux questions

**Q1 — Contrat**
- **Appelants :** les appelants actuels restent compatibles (fait vérifié).
  - Ce sont les réunions (`meetings/service.ts:778`), l'assistant de M (`providers/service.ts:764`) et le courtier de N (`broker.ts:377`). Tous créent une proposition de création sans `kind`. L'import ne crée pas de propositions.
  - `tsc` et les tests passent sur les trois branches fusionnées.
- **Contrôle d'accès de K :** aucune introspection des schémas zod n'existe (recherche de `.shape`, `ZodObject`, `_zod.def` : rien trouvé). L'union ne casse donc rien techniquement. En revanche, la règle de cible de `proposals.create` suppose une création : voir P36-1.
- **Messages d'erreur :** en partie illisibles (voir P36-9). Une transition sans `to`, ou un `kind` inconnu, donne à la racine `invalid_union` « Invalid input », sans nommer le champ fautif.

**Q2 — Sûreté des données** (faits vérifiés)
- Ce qui est correct :
  - La révision de base est exigée à la proposition (`CONFLICT`) et à l'acceptation (garde « périmée », puis `rev: p.baseRev`).
  - Les valeurs attendues sont lues par le noyau. `strictObject` refuse tout `expected` fourni par l'appelant.
  - Seuls les champs réellement modifiés sont proposés.
  - L'acceptation passe par `items.update` et `items.transition`. Règles, champs obligatoires et champs calculés sont refusés à l'acceptation, et un projet clos est refusé (`FORBIDDEN`) (essais E4, E5, E9).
  - Une proposition périmée n'est jamais acceptée, y compris si l'objet a été supprimé (E9).
  - Un objet d'un autre projet et une transition inexistante sont refusés. Une transition ne s'accepte pas avec modification.
- Écarts :
  - Commentaire obligatoire contourné à l'acceptation : **P36-3**.
  - Titre non borné lors d'une acceptation avec modification : P36-7.
  - Contrôles faits seulement à l'acceptation : P36-6.
  - La conversion du `CONFLICT` de révision en « périmée » est un chemin mort. Tout se passe dans une transaction synchrone, et la garde `p.stale` intercepte avant. La mutation MU5 survit. **Hypothèse** : aucune course n'est possible dans un même processus.

**Q3 — Traçabilité**
- Ce qui est tracé (fait vérifié, E9) :
  - événements `created` et `accepted` de la proposition ;
  - événement `updated` ou `transitioned` de l'objet, avec `correlationId` égal à l'identifiant de la proposition ;
  - `decidedBy`, `decidedAt`, `decisionNote`, et `resultItemId` égal à l'objet modifié.
- `origin` de l'objet reste `manual`. C'est acceptable : `Provenance` décrit l'origine de la création, et la chaîne événement → proposition → source existe.
- Mais cette chaîne n'est pas lisible dans l'interface : seul le journal affiche « Corrélation <uuid> » (P36-14).

**Q4 — Migration** (fait vérifié, M1)
- Un espace créé par le code de `7fae8b0`, avec une proposition en attente et une acceptée, s'ouvre sans erreur.
- Les propositions existantes sont lues avec `kind: 'create'`, et les nouveaux champs à `null` avec `stale: false`. L'acceptation fonctionne.
- `PRAGMA foreign_key_check` ne renvoie rien. La clé étrangère `target_item_id → items(id)` est présente. La contrainte `CHECK` sur `kind` est active (une mise à jour avec `'delete'` est refusée). Aucun `DELETE FROM items` n'existe dans le code.
- Sauvegarde, restauration et export : `backup.test.ts` passe sur toutes les fusions. L'export JSON inclut les nouveaux champs, et `stale` y est calculé à l'export. Le libellé de `backup/export.ts:26` n'a pas été mis à jour (mineur).

**Q5 — Écritures de service (P3-2)**
- `authorizeServiceWrite('propose', 'proposals.create', …)` transmet bien l'objet visé dans `objectId` (vérifié, A3). C'est cohérent avec la portée « objet » de l'accord `data.write` demandée par N.
- Le sujet transmis est faux (P36-4) : pour une modification, `state: null` et seuls les champs changés ; pour une transition, `fields: {}`.
- La documentation de `ServiceWriteTarget.objectId` (`types.ts:199`, « proposition : source ») n'a pas été mise à jour.

**Q6 — Interface**
- Ce qui est vérifié :
  - Tout le texte est rendu par React : aucun `dangerouslySetInnerHTML`.
  - L'avant/après affiche les libellés d'options et les dates au format jj/mm/aaaa.
  - Les états de départ et visé sont affichés par leur libellé.
  - Une proposition périmée n'a pas de bouton « Accepter » (e2e et mutation MU11 détectée).
  - Sur un projet clos, aucune action n'est proposée (`status === 'active'`).
  - L'onglet n'est affiché que s'il existe des propositions.
  - La liste se recharge après une écriture et à chaque notification du projet.
- Défauts : P36-8 (renvoi par `sourceKind` sans tenir compte de `kind`), P36-10 (accessibilité, écart non affiché), P36-11 (source).
- **RC-01 :** la source affichée (badge « extension » et extrait « Extension « nom » version (exécution …) ») est un minimum acceptable, mais pas suffisant. L'identité de l'extension est écrite par le courtier dans le même texte libre que celui fourni par l'extension. L'accord `data.write` sous lequel la proposition a été faite n'est pas affiché.

**Q7 — Application par politique**
- Le contrat ne suffit pas encore (P36-5).
- `proposals.accept` exécuté dans `runServiceOperation` fonctionne : l'écriture interne est contrôlée pour l'objet (A3).
- Mais la trace est **identique à une validation humaine** (`decidedBy` égal au nom de l'acteur, événement `accepted` sans mode). Rien n'empêche non plus d'appliquer une proposition `ai`, et le commentaire par défaut (P36-3) contourne les transitions à justification obligatoire.
- `overwrite_both_sides` est bien couvert : une proposition périmée est refusée.
- `terminal_state_decision` peut être calculé par N à partir de la catégorie de l'état visé (`done` ou `cancelled`) dans la définition de méthode.

**Q8 — Tests :** voir §1 et §4.

## 3. Constats

| Id | Gravité | Constat | Preuve | Correction proposée |
|---|---|---|---|---|
| **P36-3** | **bloquant** | Sans note, une transition acceptée reçoit le commentaire « Proposition acceptée (extension) ». Une transition dont le workflow exige un commentaire passe donc sans justification. Cela contredit l'en-tête du fichier (« règles, workflow ») et RC-04 (« sans contourner aucune condition de transition »). | `proposals.ts:261`. Essai E3 : `items.transition` direct décision `a_instruire → abandonnee` sans commentaire → `TRANSITION_BLOCKED` ; la même via proposition, acceptée sans note → OK, historique `comment: "Proposition acceptée (extension)"`. | Passer seulement `...(params.note?.trim() ? { comment: params.note.trim() } : {})`. Dans `ProposalsTab`, signaler la note obligatoire (`commentRequired` de `items.availableTransitions`) et désactiver « Accepter » tant qu'elle est vide. Ajouter un test : refus sans note, proposition restée en attente, commentaire égal à la note avec note. |
| P36-1 | réserve (K, mode équipe) | Au dispatcher, la règle de cible de `proposals.create` est `newItem` (`targetTypeKey`, `payload.*`). Pour une modification ou une transition : (a) une permission limitée à un type ou à un objet refuse toujours ; (b) une règle de rôle est évaluée sur les **valeurs proposées**, si bien qu'on peut proposer de modifier l'objet d'autrui en s'y nommant responsable ; (c) une transition échoue toujours sur une règle portant sur des champs. | `catalog.ts:165`, `targets.ts:149-165`. Essai A1 : `type-update` et `objet-update` → FORBIDDEN ; `regle-update-objet-dautrui-en-se-nommant` → OK ; `regle-transition-son-objet` → FORBIDDEN. | Demander à K (RC-03, K seul) : `{ kind: 'firstOf', rules: [item('itemId'), newItem(…)] }`, la règle étant évaluée sur l'objet courant. |
| P36-2 | réserve (K, point ouvert) | L'acceptation d'une modification ou d'une transition n'est contrôlée que par `proposals.accept`, au niveau du projet (cible `entity` résolue par l'historique). L'écriture interne n'est pas contrôlée pour un appel direct. Une restriction de `items.update` par objet ou par règle est donc contournée. Or l'ADR-N9 demande « contrôle d'accès de K sur le compte qui valide ». | `catalog.ts:166`, `session.ts:237-240`. Essai A2 : préréglage Valideur → `items.update` direct FORBIDDEN, acceptation d'une proposition de modification → OK. | K tranche : résoudre la cible d'une proposition vers l'objet visé (crochet du noyau), et/ou exiger `items.update`/`items.transition` sur l'objet à l'acceptation. Question ouverte : « accepter » vaut-il « écrire » ? |
| P36-4 | réserve (coordination) | Le sujet transmis à la décision d'écriture de service est faux ou partiel. La sémantique de `objectId` change (source pour une création, objet visé sinon) sans que K puisse distinguer les deux cas. | `proposals.ts:162-167`. Essai A3 : modification `state: null, fields: {priorite}` ; transition `fields: {}`. `types.ts:199`. | Modification : `{ title, state: target.state, fields: patched.values }`. Transition : `{ title, state: toState, fields: target.fields }`. Mettre à jour la documentation de `objectId`, voire ajouter la nature de la proposition à la cible. |
| P36-5 | réserve (préalable à la partie « politique » du point 4 de N) | Le noyau ne sait pas distinguer une application par politique d'une validation humaine (D-08, RC-01, RC-04 : « provenance et compte enregistrés »). | Essai A3 : acceptation sous `runServiceOperation` → `decidedBy: "Testeur"`, événement `accepted` sans mode. | Complément du noyau (ou demande explicite de N) : mode de décision `human`/`policy` avec la référence de la politique ou de l'accord et l'opération (colonnes additives) ; événement distinct ; libellé dans l'interface ; refus pour `sourceKind: 'ai'` (D-08) ; aucun commentaire par défaut. |
| P36-6 | mineur | Les champs calculés, les obligatoires vidés, les règles violées et les transitions bloquées sont acceptés **à la proposition**. Ils n'échouent qu'à l'acceptation, avec « Certaines valeurs sont invalides. », et le message d'erreur n'affiche pas le détail. | Essais E4, E4b, E5, E6. `ProposalsTab.tsx:100` (message seul). | Contrôle à blanc à la proposition (au minimum les champs calculés, les références et la transition permise). Afficher `details` dans le message d'erreur. |
| P36-7 | mineur | Un titre modifié à l'acceptation est accepté même si la proposition ne portait que sur des champs. `modified` peut aussi valoir vrai quand le titre saisi n'est que des espaces. | Essai E7. `proposals.ts:241-247`. | Borner le titre modifiable à `expected.title !== undefined`. Calculer `modified` sur le titre après `trim`. |
| P36-8 | mineur | Les autres écrans ne tiennent pas compte de `kind`. Une transition en attente déclenche une alerte « Doublon possible » dans une réunion. `AssistantsTab` afficherait une modification `ai` comme une création, et `ProposalsTab` renvoie toute proposition `meeting`/`ai` vers ces écrans. | Essai E8 (`duplicate_proposal`). `similarity.ts:112-121`, `AssistantsTab.tsx:29-45`, `ProposalsTab.tsx:105`. | `own = p.kind === 'create' ? OWN_SCREEN[…] : undefined`. Filtrer `kind === 'create'` dans `proposalAlerts` et dans les écrans des réunions et des assistants. |
| P36-9 | mineur | Erreurs de validation de l'union : `invalid_union` « Invalid input » à la racine. | Essai de schéma (`to` absent, `kind: 'delete'`). | `z.discriminatedUnion('kind', …)` : vérifié avec zod 4.6.5, fonctionne avec un `kind` facultatif pour la création et donne des messages précis. |
| P36-10 | mineur (interface) | Une proposition périmée n'affiche pas l'écart : « Avant » est la valeur attendue, pas la valeur actuelle (l'ADR-N9 demande « écart affiché »). Autres points : champs de type référence affichés en identifiant brut ; noms accessibles identiques d'une ligne à l'autre (« Note de décision », « Accepter », « Rejeter ») ; renvoi vers la réunion sans lien ; titre en gras égal au nouveau titre ; infobulle « Périmée » portée seulement par `title` ; appel `proposals.list` à chaque ouverture de projet, qui trace un refus pour un rôle sans cette lecture. | Lecture de `ProposalsTab.tsx` et `ProjectPage.tsx:62`. | Colonne « Actuel » quand la proposition est périmée ; résolution des références (réf. « titre ») ; `aria-label` incluant le titre de la proposition ; lien vers la réunion ou l'assistant. |
| P36-11 | mineur (RC-01, N et coordination) | L'identité de l'extension est dans `sourceExcerpt`, qui mélange le préfixe écrit par le courtier et le texte de l'extension. `sourceId` n'accepte qu'un objet du projet. | `proposals.ts:115-118`, courtier N `broker.ts` (`who` suivi de l'extrait). | Champ additif `sourceLabel`, rempli par le module appelant et jamais par l'extension, affiché hors de l'extrait, avec la portée de l'accord. |
| P36-12 | mineur (tests) | Quatre mutations survivent. Le transition directe sans workflow n'est pas vue ; le refus sur projet clos à la proposition n'est pas testé ; le renvoi vers la réunion n'est pas testé alors que l'en-tête de l'e2e l'annonce ; la conversion du `CONFLICT` est du code mort. | §4 | Tester l'événement `transitioned` avec `correlationId`, une transition bloquée à l'acceptation, un projet clos, et une proposition de réunion dans l'e2e. Supprimer ou tester la conversion. |
| P36-13 | information (K, synchronisation) | Selon `capture.ts:13`, K tire `baseRevs` du paramètre `rev`. Or `proposals.create` porte `baseRev`/`itemId`, et `proposals.accept` modifie un objet sans aucun `rev` dans ses paramètres. | Lecture | À signaler à K (C4). Hypothèse : le rejeu refusera prudemment (`CONFLICT`) si la révision diffère. |
| P36-14 | mineur (traçabilité) | L'historique de l'objet ne montre pas qu'une modification vient d'une proposition, ni de quelle source, ni qui l'a validée. | `JournalPage.tsx:377` (seul usage de `correlationId`) | Afficher « via la proposition … (extension …), validée par … ». |

## 4. Mutations

Les mutations backend ont été testées contre 6 fichiers (70 tests). Les mutations d'interface ont été testées par build puis e2e.

| Mutation | Résultat |
|---|---|
| MU1 révision de base non vérifiée à l'acceptation | **détectée** |
| MU2 valeurs attendues prises des paramètres | **détectée** |
| MU3 péremption non calculée | **détectée** |
| MU4 contrôle d'écriture de service retiré | **détectée** |
| MU5 conversion `CONFLICT` → « périmée » retirée | **survit** (chemin mort) |
| MU6 `assertWritable` retiré à la proposition | **survit** |
| MU7 tous les champs du patch proposés | **détectée** |
| MU8 acceptation avec modification non bornée | **détectée** |
| MU9 objet d'un autre projet accepté | **détectée** |
| MU10 transition acceptée par écriture directe de l'état, sans workflow ni historique | **survit** |
| MU11 bouton « Accepter » affiché pour une proposition périmée (e2e) | **détectée** |
| MU12 réunion et assistant non renvoyés à leur écran (e2e) | **survit** |

## 5. Ce que N doit savoir avant son point 4

1. **Forme de l'appel :** `{ kind: 'update', itemId, baseRev, payload: { title?, fields? } }` et `{ kind: 'transition', itemId, baseRev, to }`. Titre et champs sont sous `payload`, contrairement à l'ADR-N9. Les valeurs attendues et l'état de départ sont lus par le noyau (`expected`) : le courtier ne doit pas les fournir, `strictObject` les refuse.
2. **`baseRev` doit être la révision lue par l'extension**, pas la révision courante au moment de la proposition. Sinon, des valeurs calculées sur une lecture ancienne passent pour à jour, ce qui annule `overwrite_both_sides` en application par politique. Aujourd'hui, `itemView` du courtier n'expose pas `rev` (`broker.ts:133-135` sur la branche N).
3. **Retours à prévoir :**
   - `CONFLICT` quand la révision a changé ou quand la proposition est périmée ;
   - `VALIDATION` pour un objet d'un autre projet ou supprimé, une transition inexistante, ou une proposition qui ne change rien ;
   - une proposition peut être créée puis rester impossible à accepter (P36-6).
4. **Mode équipe :** tant que P36-1 n'est pas traité par K, un compte dont `proposals.create` est limité à un type ou à un objet est refusé pour une modification ou une transition. Le refus vient de K et non du courtier.
5. **Application par politique :** ne pas l'implémenter sur `proposals.accept` en l'état (P36-3 et P36-5). La trace se confondrait avec une validation humaine, et une transition à justification obligatoire passerait sans justification. Pour les catégories sensibles : `terminal_state_decision` se déduit de la catégorie de l'état visé ; `deletion` ne s'applique pas ; `overwrite_both_sides` est couvert par le refus des propositions périmées.
6. **Interface :** les propositions `extension` se valident dans l'onglet « Suivi › Propositions ». Aucun autre écran de validation ne doit être créé dans le module Extensions (D2-8).

## 6. Séparation des natures

- **Faits vérifiés :** §1, essais E3 à E9, A1 à A3 et M1, mutations du §4, compatibilité des trois branches (fusion sans conflit, `tsc`, tests).
- **Hypothèses :**
  - aucune course entre lecture et écriture dans un même processus (transaction synchrone) ;
  - le rejeu de K refusera une révision divergente ;
  - la future décision de K évaluera les règles sur `subject` (le `WriteAuthorizer` n'est encore installé nulle part).
- **Propositions :** les colonnes « Correction » du tableau et le complément P36-5. Aucune n'est une décision.
- **Points ouverts :**
  - P36-2 : « accepter » vaut-il « écrire » ? À trancher par K, éventuellement par le propriétaire.
  - P36-5 : forme de la trace d'une application par politique.

Fichiers utiles (scratchpad) : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/p36-essais.test.ts.txt`, `p36-mutations.py`, `p36-mut-backend.log`, `p36-mut-ui.log`, `vitest-full.log`, `e2e-base.log`.

## Traitement des constats (coordination, 2026-09-29)

Corrections faites sur `claude/cool-curie-c6snmd` dans le commit qui publie cette revue (message « Pré-câblage P3-6
corrigé après revue indépendante »). Une **vérification ciblée de levée** est demandée avant la livraison du point 4 à N.

| Constat | Traitement | Preuve (tests) |
|---|---|---|
| **P36-3** (bloquant) | Aucune justification par défaut : la note de décision est le seul commentaire d'une transition acceptée ; une transition à commentaire obligatoire est refusée sans note (`TRANSITION_BLOCKED`, proposition restée en attente). Onglet : note signalée obligatoire, « Accepter » inactif tant qu'elle est vide (`items.availableTransitions`) ; blocage actuel affiché | `proposals-kinds` « P36-3 » ; e2e `proposals.spec.ts` (note exigée) |
| P36-1 | Transmis à K (règle de cible de `proposals.create` pour une modification ou une transition : objet visé, règle évaluée sur l'objet courant) | — (K) |
| P36-2 | Point ouvert transmis à K (« accepter » vaut-il « écrire » ?) ; l'application par politique contrôle déjà l'écriture interne pour l'objet (opération de service) | — (K) |
| P36-4 | Sujet transmis = objet tel qu'il serait après acceptation (modification : état actuel et toutes les valeurs après ; transition : état visé et valeurs actuelles) ; `ServiceWriteTarget.proposalKind` ; documentation de `objectId` à jour | `proposals-kinds` « P36-4 » |
| P36-5 | `ProposalService.applyByPolicy({ id, policyRef, note? })` : réservé au module qui l'exécute (aucune méthode d'API), dans une opération de service ; refusé pour une proposition d'IA ou un assistant (D-08) et pour une transition vers un état terminé (catégorie « Décision arrivant dans un état terminé ») ; tracé : `decisionMode: 'policy'`, `decisionRef`, `decisionOperationId`, `decidedBy` = compte de l'opération, événement `policy_applied` ; onglet : « Appliquée par la politique … (compte …) » ; migration `core.0008_proposal_decision` | `proposals-kinds` « P36-5 » |
| P36-6 | Champ calculé refusé dès la proposition ; message d'erreur de l'onglet avec le détail (problèmes, raisons) ; transition bloquée par ses conditions : affichée dans l'onglet, refusée à l'acceptation (les conditions peuvent changer d'ici là : non refusée à la proposition) | `proposals-kinds` « P36-6 et P36-7 » |
| P36-7 | Titre modifiable à l'acceptation seulement s'il est proposé ; `modified` calculé après `trim` | idem |
| P36-8 | Renvoi à l'écran de la réunion ou de l'assistant seulement pour une **création** ; `proposalAlerts` ignore les modifications et transitions en attente ; onglet Assistants (M) : information transmise à M | `meetings.test.ts` (transition en attente, aucun doublon) ; e2e (réunion renvoyée) |
| P36-9 | `z.discriminatedUnion('kind', …)` (création sans `kind` acceptée) | `proposals-kinds` « P36-9 et P36-12 » |
| P36-10 | Colonne « Actuel » pour une modification périmée, état actuel pour une transition périmée ; références affichées par leur référence et leur titre ; noms accessibles avec le titre de la proposition ; explication visible d'une proposition périmée ; en-tête = objet visé. Non fait : lien vers la réunion ou l'assistant ; requête `proposals.list` à chaque ouverture de projet (inchangée) | e2e `proposals.spec.ts` |
| P36-11 | `Proposal.sourceLabel` pris de l'opération de service (`ServiceOperation.label`, écrit par le module qui l'ouvre), jamais d'un paramètre de l'API ; affiché hors de l'extrait | `proposals-kinds` « P36-11 » |
| P36-12 | Tests ajoutés : événement `transitioned` avec corrélation, projet clos refusé à la proposition, proposition de réunion dans l'e2e ; conversion morte du `CONFLICT` supprimée (lecture et écriture dans la même transaction synchrone) | tests ci-dessus |
| P36-13 | Documenté dans le contrat de capture (`CapturedCall`) ; transmis à K | — (K) |
| P36-14 | Limite écrite : l'historique de l'objet porte la corrélation vers la proposition (journal), sans libellé « via la proposition … » | — |

Mutations rejouées après correction (`proposals-kinds`, `meetings` unitaires et d'intégration) : une par correction
(P36-3, P36-4 ×2, P36-5 ×5, P36-6, P36-7, P36-8, P36-11) et MU6 : **13 sur 13 détectées**. MU5 n'a plus d'objet (code
supprimé) ; MU10 est couverte par le test de l'événement `transitioned` ; MU12 par l'e2e.
